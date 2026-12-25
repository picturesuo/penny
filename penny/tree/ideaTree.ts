import {
  CHOICE_PREFIX,
  type Choice,
  choiceOf,
  choiceValue,
  lastOrder,
  lastWorld,
  meterOf,
  NAME_MAX,
  OPTIONS_MAX,
  type Project,
  pathTo,
  RELIES_MAX,
  type Reach,
  ROW_PREFIX,
  type Row,
  ranked,
  rowOf,
  rowValue,
  stepsOf,
  TITLE_MAX,
  TOP_KEY,
  type Tree,
  TYPED_TITLE_MAX,
  treeOf,
  type Undo,
  under,
  unshown,
  VIEW_KEY,
  viewOf,
  WHY_MAX,
  whyMissing,
  worldOf,
} from "../../resources/runbooks/penny-tree/panel/model";
import type { StoreSlice } from "../../src/core/personal/personalStore";
import { levelName, outlineLine, parseOutline, tooLong } from "./outline";

/**
 * What the first mate may do to the idea trees (docs/idea-tree.md, "What the
 * first mate writes"): read one as an outline, start one for a project or for
 * an idea with none, add rows, edit a row, record a
 * choice the crew made alone, and mark a reversed choice undone. It writes
 * the idea tree panel's own slice of the panel store, the same rows the card
 * draws, so the card follows each write as it lands.
 *
 * Two rules live here and nowhere else. No write of an agent's marks a row
 * reviewed: that mark is the captain's own key. And a merge, a payment, a
 * sign-in or a public post is never recorded as a choice: each keeps the
 * card the app already asks the captain on, so keeping a choice card can
 * never stand in for one of those answers.
 */

export const IDEA_TREE_RUNBOOK = "penny-tree";

/** The panel whose slice of the store holds the tree: the runbook's `panel` folder. */
export const IDEA_TREE_PANEL = `${IDEA_TREE_RUNBOOK}-panel`;

/**
 * Whether a panel's saved data holds idea trees, so that Purge task data keeps it. A copy of the
 * runbook once saved under a name of its own, and one added from elsewhere still does; its folder
 * may be edited, broken or gone by the time of a purge, so the saved rows say it, not the runbook.
 * A level may be any word, since a copy can rename the levels.
 */
export function holdsIdeaTree(panel: string, slice: StoreSlice): boolean {
  if (panel === IDEA_TREE_PANEL) return true;
  return slice
    .list(ROW_PREFIX)
    .some(
      ({ value }) =>
        typeof value === "object" &&
        value !== null &&
        !Array.isArray(value) &&
        typeof value.level === "string" &&
        typeof value.title === "string",
    );
}

/** What a recorded choice was. Only `ordinary` becomes a card. */
export const CHOICE_KINDS = ["ordinary", "merge", "payment", "sign-in", "public-post"] as const;
export type ChoiceKind = (typeof CHOICE_KINDS)[number];

const HELD: Record<Exclude<ChoiceKind, "ordinary">, string> = {
  merge: "A merge",
  payment: "A payment",
  "sign-in": "A sign-in",
  "public-post": "A public post",
};

export type TreeAnswer = { ok: boolean; text: string };

/** The five steps as the first mate reads them, in `stepsOf`'s order. */
const STEP_NAMES = ["question", "delete", "simplify", "speed up", "automate"] as const;

type Loaded = { tree: Tree; rows: Row[]; choices: Choice[]; unshown: number };

export function load(slice: StoreSlice): Loaded {
  const saved = slice.list(ROW_PREFIX);
  const rows = saved
    .map((entry) => rowOf(entry.key.slice(ROW_PREFIX.length), entry.value))
    .filter((row): row is Row => row !== null);
  const top = slice.get(TOP_KEY);
  const choices = slice
    .list(CHOICE_PREFIX)
    .map((entry) => choiceOf(entry.key.slice(CHOICE_PREFIX.length), entry.value))
    .filter((choice): choice is Choice => choice !== null);
  const tree = treeOf(rows, typeof top === "string" ? top : null);
  const unread = saved.length - rows.length;
  return { tree, rows, choices, unshown: unshown({ rows, unread }, tree) };
}

const refuse = (text: string): TreeAnswer => ({ ok: false, text });
const done = (text: string): TreeAnswer => ({ ok: true, text });

const madeIn = (choice: Choice) => (choice.task ? `, made in task ${choice.task}` : "");

/** What became of a choice, as the first mate reads it. */
function answerTo(choice: Choice): string {
  if (choice.state === "kept") return "The captain kept it.";
  if (choice.state !== "reversed") return "It waits for the captain's triage.";
  return choice.undone
    ? "The captain reversed it, and it is undone."
    : "The captain reversed it: undo it, then mark it undone.";
}

function unknownRow(id: string): TreeAnswer {
  return refuse(`No row has the id ${id}. Read the tree for its rows' ids.`);
}

/** The project a call names, by its name, task key or id, or the refusal that lists the names. */
export function namedProject(
  projects: readonly KeyedProject[],
  name: string,
): KeyedProject | TreeAnswer {
  const wanted = name.trim().toLowerCase();
  const live = projects.filter((project) => !project.archived);
  const found = live.find((project) =>
    [project.name, project.key, project.id].some((word) => word.toLowerCase() === wanted),
  );
  if (found) return found;
  return refuse(
    live.length > 0
      ? `No project is named ${name}. The projects are ${live.map((project) => project.name).join(", ")}.`
      : `No project is named ${name}, and there is no project yet: leave project out for an idea with none.`,
  );
}

/** A project with the key its tasks carry, which the first mate may name it by. */
export type KeyedProject = Project & { key: string };

const worldFor = (tree: Tree, project: string) =>
  tree.worlds.find((world) => world.project === project);

/** What is said of the rows no tree draws, so none is taken for lost and written again. */
const unshownNote = (count: number) =>
  `${count} saved ${count === 1 ? "row is" : "rows are"} in no tree, since a row cannot be read or the one above it is gone. They are kept: tell the captain, and add none of them again.`;

/**
 * A tree as the first mate reads it: the outline with each row's id after
 * `#`, then what is waiting and each choice recorded on the rows it reads. It
 * is the tree of the row or the project named, or the one the captain has
 * open, which also lists each other tree in a line, as a project's lists any
 * other of its own. Read from the top, a cut
 * row's own rows are counted, not listed, so the cut parts of a large tree
 * cost one line each; reading that row lists them.
 */
export function readTree(
  slice: StoreSlice,
  from?: string,
  { project, projects = [] }: { project?: Project; projects?: readonly Project[] } = {},
): TreeAnswer {
  const { tree, choices, unshown: lost } = load(slice);
  if (!tree.top) {
    if (lost > 0) return done(`No idea tree can be read. ${unshownNote(lost)}`);
    return done(
      "The idea tree is empty. Add its World row first: action add with a one-line outline, the change the idea makes in the world.",
    );
  }
  const start = from ? tree.byId.get(from) : project ? worldFor(tree, project.id) : tree.top;
  const owner = (world: Row) => {
    const name = projects.find((entry) => entry.id === world.project)?.name;
    return name ? [`project ${name}`] : [];
  };
  const named = (world: Row) =>
    `${outlineLine(world)}  ${[`#${world.id}`, ...owner(world)].join(", ")}`;
  if (!start && project) {
    // A project removed and added again has a new id, and its tree still has the old one.
    const live = new Set(projects.flatMap((entry) => (entry.archived ? [] : [entry.id])));
    const left = tree.worlds.filter((world) => world.project && !live.has(world.project));
    return done(
      [
        `${project.name} has no idea tree yet.`,
        ...left.map((world) => `Tree of a project that is gone: ${named(world)}`),
        ...(left.length > 0
          ? [
              `If one of these is ${project.name}'s from before, give it back: action set with its row and project.`,
            ]
          : []),
        ...(lost > 0 ? [unshownNote(lost)] : []),
        `${left.length + lost > 0 ? "If its tree is not among them, start it" : "Start it"}: action add with project and an outline whose first line is its World row.`,
      ].join(left.length + lost > 0 ? "\n" : " "),
    );
  }
  if (!start) return unknownRow(from ?? "");
  const view = viewOf(slice.get(VIEW_KEY));
  const lines: string[] = [];
  const walk = (row: Row, depth: number) => {
    const kids = tree.kids(row.id);
    const folded = row.cut === "cut" && row.id !== start.id && kids.length > 0;
    const hidden = folded ? under(tree, row.id).length : 0;
    const steps = stepsOf(row).flatMap((ticked, index) => (ticked ? [STEP_NAMES[index]] : []));
    const meter = meterOf(tree, row.id);
    const marks = [
      `#${row.id}`,
      ...owner(row),
      ...(row.review === "reviewed" ? ["reviewed"] : []),
      ...(row.review === "changed" ? ["changed above"] : []),
      ...(whyMissing(row) ? ["why: missing"] : []),
      ...(row.mark === "said" ? ["the captain typed it"] : []),
      ...(row.mark === "picked" ? ["the captain picked it"] : []),
      ...(row.task ? [`task ${row.task}`] : []),
      ...(row.relies ? [`relies on ${row.relies.map((id) => `#${id}`).join(" + ")}`] : []),
      ...(row.asked === undefined ? [] : ["task asked for"]),
      ...(row.options
        ? [`options: ${row.options.map((option, at) => `${at + 1} "${option}"`).join(" + ")}`]
        : []),
      ...(steps.length > 0 ? [`steps done: ${steps.join(" + ")}`] : []),
      ...(kids.length > 0 && meter.cut > 0
        ? [`added back ${meter.back} of ${meter.cut} cut: ${meter.percent}%`]
        : []),
      ...(row.words ?? []).map((words) => `before it was reworded: "${words}"`),
      ...(row.id === view.sel ? ["selected"] : []),
      ...(folded
        ? [`${hidden} ${hidden === 1 ? "row" : "rows"} under it, listed by read with this row`]
        : []),
    ];
    lines.push(`${"  ".repeat(depth)}${outlineLine(row)}  ${marks.join(", ")}`);
    if (!folded) for (const kid of kids) walk(kid, depth + 1);
  };
  walk(start, 0);
  const waiting = ranked(choices);
  const read = new Set([start, ...under(tree, start.id)].map((row) => row.id));
  // A reversal still to undo has its own line below, in whichever tree it is.
  const recorded = choices
    .filter((choice) => read.has(choice.row) && (choice.state !== "reversed" || choice.undone))
    .sort((a, b) => a.at - b.at);
  const reversed = choices.filter((choice) => choice.state === "reversed" && !choice.undone);
  const asked = [...tree.byId.values()].filter((row) => row.asked !== undefined);
  const selected = view.sel ? tree.byId.get(view.sel) : undefined;
  // Two windows can each start a tree for one project, so its other one is named too.
  const others = tree.worlds.filter(
    (world) => !from && world.id !== start.id && (!project || world.project === project.id),
  );
  const notes = [
    ...(lost > 0 ? [unshownNote(lost)] : []),
    ...others.map((world) => `Another tree: ${named(world)}`),
    ...(selected && !selected.options?.length && selected.cut !== "cut"
      ? [`The selected row #${selected.id} has no options yet.`]
      : []),
    ...(waiting.length > 0 ? [`${waiting.length} choices wait for the captain's triage.`] : []),
    ...recorded.map(
      (choice) =>
        `Choice ${choice.id} on row #${choice.row}${madeIn(choice)}: "${choice.what}". ${answerTo(choice)}`,
    ),
    ...reversed.map(
      (choice) =>
        `The captain reversed choice ${choice.id} on row #${choice.row}${madeIn(choice)}: "${choice.what}". Undo it, then mark it undone.`,
    ),
    ...asked.map(
      (row) =>
        `The captain asked for a task from Piece #${row.id}, "${row.title}". File it, then set its key on the row.`,
    ),
  ];
  return done([...lines, ...(notes.length > 0 ? ["", ...notes] : [])].join("\n"));
}

/**
 * Adds an outline's rows under `parent`, or as a new tree: `project`'s, which
 * has one at most, or that of an idea with no project. The card opens on a
 * tree it started. Rows are written parents first, so a write the store refuses part way
 * leaves a whole tree and the answer says how far it got.
 */
export function addRows(
  slice: StoreSlice,
  parent: string | undefined,
  outline: string,
  newId: () => string,
  project?: Project,
): TreeAnswer {
  const { tree, rows: saved } = load(slice);
  const parentRow = parent ? tree.byId.get(parent) : undefined;
  if (parent && !parentRow) return unknownRow(parent);
  const world = project && worldFor(tree, project.id);
  if (!parent && project && world) {
    return refuse(
      `${project.name} has an idea tree already, and a project has one. Add under one of its rows instead: its World row is #${world.id}.`,
    );
  }
  const parsed = parseOutline(outline, parentRow ? parentRow.level : null);
  if ("error" in parsed) {
    const under =
      !parent && tree.top ? " To add to a tree there is, name the row to add under." : "";
    return refuse(`${parsed.error}${under}`);
  }
  const taken = new Set(saved.map((row) => row.id));
  const fresh = () => {
    for (;;) {
      const id = newId();
      if (!taken.has(id)) {
        taken.add(id);
        return id;
      }
    }
  };
  const stack: string[] = [];
  const next = new Map<string, number>();
  const written: Row[] = [];
  try {
    for (const item of parsed.rows) {
      const above = item.depth === 0 ? (parentRow?.id ?? null) : (stack[item.depth - 1] ?? null);
      const id = fresh();
      const order =
        above === null
          ? lastWorld(tree)
          : (next.get(above) ?? (above === parentRow?.id ? lastOrder(tree, above) : 0));
      if (above !== null) next.set(above, order + 1);
      const row: Row = {
        id,
        parent: above,
        order,
        level: item.level,
        title: item.title,
        review: "unreviewed",
        ...(item.owner ? { owner: item.owner } : {}),
        ...(item.source ? { source: item.source } : {}),
        ...(item.cut ? { cut: item.cut } : {}),
        ...(above === null && project ? { project: project.id } : {}),
      };
      slice.set(`${ROW_PREFIX}${id}`, rowValue(row));
      if (above === null) slice.set(TOP_KEY, id);
      written.push(row);
      stack.length = item.depth;
      stack.push(id);
    }
  } catch (caught) {
    const why = caught instanceof Error ? caught.message : String(caught);
    return refuse(
      `${written.length} of ${parsed.rows.length} rows were added before the store refused the next: ${why}.`,
    );
  }
  const first = written[0];
  return done(
    `Added ${written.length} ${written.length === 1 ? "row" : "rows"}${parentRow ? ` under #${parentRow.id}` : project ? ` as ${project.name}'s tree` : ""}, each marked as written by AI and not reviewed. First: ${first ? `#${first.id} ${levelName(first.level)}: ${first.title}` : "none"}.`,
  );
}

export type RowPatch = {
  title?: string;
  owner?: string;
  source?: string;
  options?: string[];
  cut?: "cut" | "back";
  /** The project a World row's tree is given to; null takes it from the one it has. */
  project?: Project | null;
  /** The key of the task a Piece became; empty takes it off, and the ask that led to it. */
  task?: string;
  /** The rows this one relies on, each by its id or its task's key; empty takes them off. */
  relies?: string[];
};

/**
 * Edits one row. A change to what the row says turns it back to not
 * reviewed, and a new title turns each reviewed row under it yellow, since
 * the captain reviewed those under the old words. The row's own `mark` goes
 * with its old title: it says the words are the captain's. The words
 * themselves stay on the row, as a reason that is replaced does.
 */
export function setRow(slice: StoreSlice, id: string, patch: RowPatch): TreeAnswer {
  const { tree } = load(slice);
  const row = tree.byId.get(id);
  if (!row) return unknownRow(id);
  const title = patch.title?.trim();
  if (patch.title !== undefined && !title) return refuse("A row's title cannot be empty.");
  if (title && title.length > TITLE_MAX) {
    return refuse(
      `That title is ${title.length} characters: keep it to ${TITLE_MAX}, and break the rest into rows under it.`,
    );
  }
  const long = tooLong(patch.owner?.trim(), patch.source?.trim());
  if (long) return refuse(`That ${long}`);
  const options = patch.options?.map((option) => option.trim()).filter(Boolean);
  if (options && options.length > OPTIONS_MAX) {
    return refuse(`A row holds ${OPTIONS_MAX} options at most; ${options.length} were sent.`);
  }
  const longOption = options?.find((option) => option.length > TYPED_TITLE_MAX);
  if (longOption) {
    return refuse(
      `An option is one line of at most ${TYPED_TITLE_MAX} characters, and "${longOption.slice(0, 30)}..." is ${longOption.length}.`,
    );
  }
  if (patch.cut === "cut" && row.parent === null) {
    return refuse("The World row cannot be cut: it is the tree. Cut the rows under it.");
  }
  if (patch.cut === "back" && row.cut !== "cut") {
    return refuse("Only a cut row can be added back, and this row is not cut.");
  }
  if (patch.cut === "cut" && row.cut === "cut") return refuse("That row is already cut.");

  if (patch.project !== undefined && row.level !== "world") {
    return refuse(
      `A project belongs to a whole tree: set it on the World row, #${worldOf(tree, id)?.id}.`,
    );
  }
  const taken = patch.project && worldFor(tree, patch.project.id);
  if (patch.project && taken && taken.id !== id) {
    return refuse(
      `${patch.project.name} has an idea tree already, and a project has one: its World row is #${taken.id}.`,
    );
  }

  if (patch.task !== undefined && row.level !== "piece") {
    return refuse(
      `Only a Piece becomes a task, and this row is a ${levelName(row.level)}: break it down to Pieces and set the task on one.`,
    );
  }

  const named = patch.relies && reliedOn(tree, row, patch.relies);
  if (named && "ok" in named) return named;

  const retitled = title !== undefined && title !== row.title;
  const said =
    retitled ||
    patch.cut !== undefined ||
    (patch.owner !== undefined && patch.owner.trim() !== (row.owner ?? "")) ||
    (patch.source !== undefined && patch.source.trim() !== (row.source ?? ""));
  const {
    owner: _owner,
    source: _source,
    options: _options,
    cut: _cut,
    before: _before,
    project: _project,
    task: _task,
    asked: _asked,
    relies: _relies,
    mark,
    ...kept
  } = row;
  const owner = patch.owner !== undefined ? patch.owner.trim() : row.owner;
  const source = patch.source !== undefined ? patch.source.trim() : row.source;
  const cut = patch.cut ?? row.cut;
  const nextOptions = options ?? row.options;
  const reasonKept = !row.source || source?.includes(row.source);
  const words = [
    ...new Set([
      ...(row.words ?? []),
      ...(retitled && mark === "said" ? [row.title] : []),
      ...(reasonKept ? [] : [[row.owner, row.source].filter(Boolean).join(" · ")]),
    ]),
  ];
  const project = patch.project === undefined ? row.project : patch.project?.id;
  const task = patch.task ?? row.task;
  const relies = named ? named.rows : row.relies;
  const asked = patch.task === undefined ? row.asked : undefined;
  const next: Row = {
    ...kept,
    title: title ?? row.title,
    review: said ? "unreviewed" : row.review,
    ...(owner ? { owner } : {}),
    ...(source ? { source } : {}),
    ...(cut ? { cut } : {}),
    ...(mark && !retitled ? { mark } : {}),
    ...(nextOptions?.length ? { options: nextOptions } : {}),
    ...(!said && row.before ? { before: row.before } : {}),
    ...(project ? { project } : {}),
    ...(task ? { task } : {}),
    ...(asked === undefined ? {} : { asked }),
    ...(words.length > 0 ? { words } : {}),
    ...(relies?.length ? { relies } : {}),
  };
  slice.set(`${ROW_PREFIX}${id}`, rowValue(next));
  let stale = 0;
  if (retitled) {
    for (const below of under(tree, id)) {
      if (below.review !== "reviewed") continue;
      slice.set(`${ROW_PREFIX}${below.id}`, rowValue({ ...below, review: "changed" }));
      stale += 1;
    }
  }
  return done(
    `Row #${id} saved${said ? ", marked as written by AI and not reviewed" : ""}${stale > 0 ? `; ${stale} reviewed ${stale === 1 ? "row under it now reads" : "rows under it now read"} as changed above` : ""}.`,
  );
}

/** The rows `row` is said to rely on, or why one of them cannot be. */
function reliedOn(tree: Tree, row: Row, names: readonly string[]): { rows: string[] } | TreeAnswer {
  const rows = new Set<string>();
  for (const name of names.map((entry) => entry.trim().replace(/^#/, "")).filter(Boolean)) {
    const on =
      tree.byId.get(name) ??
      [...tree.byId.values()].find((other) => other.task?.toLowerCase() === name.toLowerCase());
    if (!on) {
      return refuse(
        `No row has the id ${name} or a task with that key. Read the tree for its rows' ids.`,
      );
    }
    if (pathTo(tree, row.id).some((above) => above.id === on.id)) {
      return refuse(
        `Row #${row.id} cannot rely on ${on.id === row.id ? "itself" : `#${on.id}, which it is under`}: name the other rows it needs.`,
      );
    }
    rows.add(on.id);
  }
  if (rows.size > RELIES_MAX) {
    return refuse(`A row relies on ${RELIES_MAX} rows at most; ${rows.size} were sent.`);
  }
  return { rows: [...rows] };
}

export type ChoiceInput = {
  row: string;
  what: string;
  why: string;
  undo: Undo;
  reach: Reach;
  kind: ChoiceKind;
  task?: string;
};

/**
 * Records a choice the crew already made alone, for the captain to keep or
 * reverse afterward. A merge, a payment, a sign-in or a public post is
 * refused: none of them is ever a choice card. So is a choice its row already
 * has in the same words, whichever task reports it and whatever the answer
 * was, so the captain is never asked one twice.
 */
export function recordChoice(
  slice: StoreSlice,
  input: ChoiceInput,
  newId: () => string,
  now: number,
): TreeAnswer {
  if (input.kind !== "ordinary") {
    return refuse(
      `${HELD[input.kind]} is never a choice card: it waits for the captain on the card the app already asks them on, and nothing here answers it. Record only a choice the crew already made that can be undone.`,
    );
  }
  const { tree, choices } = load(slice);
  if (!tree.byId.has(input.row)) return unknownRow(input.row);
  const what = input.what.trim();
  const why = input.why.trim();
  if (!what || !why) return refuse("A choice says what was chosen and why, each in a few words.");
  if (what.length > TITLE_MAX || why.length > WHY_MAX) {
    return refuse(
      `Keep what was chosen to ${TITLE_MAX} characters and why to ${WHY_MAX}: the card shows one line of each.`,
    );
  }
  const same = choices.find((choice) => choice.row === input.row && choice.what === what);
  if (same) {
    return refuse(
      `Row #${input.row} has that choice already: choice ${same.id}${madeIn(same)}. ${answerTo(same)}`,
    );
  }
  const taken = new Set(choices.map((choice) => choice.id));
  let id = newId();
  while (taken.has(id)) id = newId();
  const task = input.task?.trim().slice(0, NAME_MAX);
  const choice: Choice = {
    id,
    row: input.row,
    what,
    why,
    undo: input.undo,
    reach: input.reach,
    at: now,
    ...(task ? { task } : {}),
  };
  slice.set(`${CHOICE_PREFIX}${id}`, choiceValue(choice));
  const order = ranked([...choices, choice]);
  return done(
    `Recorded choice ${id} on row #${input.row}, number ${order.findIndex((entry) => entry.id === id) + 1} of ${order.length} waiting for the captain's triage.`,
  );
}

/** Marks a choice the captain reversed as undone, once the crew has undone it. */
export function markUndone(slice: StoreSlice, id: string): TreeAnswer {
  const choice = load(slice).choices.find((entry) => entry.id === id);
  if (!choice) return refuse(`No choice has the id ${id}. Read the tree for the reversed choices.`);
  if (choice.state !== "reversed") {
    return refuse(
      choice.state === "kept"
        ? "The captain kept that choice, so there is nothing to undo."
        : "The captain has not triaged that choice yet, so there is nothing to undo.",
    );
  }
  if (choice.undone) return done(`Choice ${id} was already marked undone.`);
  slice.set(`${CHOICE_PREFIX}${id}`, choiceValue({ ...choice, undone: true }));
  return done(`Choice ${id} is marked undone.`);
}
