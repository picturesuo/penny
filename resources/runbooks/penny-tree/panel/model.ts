/**
 * The idea tree's rules, with no imports: the panel's frame, its card and the
 * core's `idea_tree` tool (penny/tree/) all read the tree through this one
 * file, so a row means the same thing wherever it is read or written
 * (docs/idea-tree.md).
 */

export const LEVELS = ["world", "secret", "who", "need", "part", "piece"] as const;
export type Level = (typeof LEVELS)[number];

/** `reviewed` is the captain's own mark, which no agent write can set. */
export type Review = "reviewed" | "unreviewed" | "changed";

export const UNDO = ["easy", "medium", "hard"] as const;
export type Undo = (typeof UNDO)[number];

export const REACH = ["you", "contributors", "everyone"] as const;
export type Reach = (typeof REACH)[number];

/** Question, Delete, Simplify, Speed up, Automate, in that order. */
export const STEP_COUNT = 5;
const AUTOMATE = 4;

export const OPTIONS_MAX = 5;
export const TITLE_MAX = 120;
/** A typed idea is one line of the card, so it is cut shorter than a written row. */
export const TYPED_TITLE_MAX = 80;
/** An owner, or the task that made a choice. */
export const NAME_MAX = 40;
/** Where a row came from and the reason given there, in the person's own words. */
export const SOURCE_MAX = 120;
export const WHY_MAX = 240;
/** A replaced source with the owner who gave it, as `owner · source`. */
const WORDS_MAX = NAME_MAX + 3 + SOURCE_MAX;
/** How many rows one row can name as those it relies on. */
export const RELIES_MAX = 20;
/** The most leaves a search for what feels off answers. */
export const FOUND_MAX = 3;
/** One line of what feels off, as a person types it. */
export const SAID_MAX = 200;

/** Names the World row of the tree a card opens on. */
export const TOP_KEY = "top";
export const VIEW_KEY = "view";
/** The captain's newest presses, for U. */
export const PRESSES_KEY = "presses";
export const ROW_PREFIX = "row:";
export const CHOICE_PREFIX = "choice:";
/** What a person says feels off, one key an ask: a card writes it, the home adds its answer and the card takes it away. */
export const OFF_PREFIX = "off:";

export type Row = {
  id: string;
  parent: string | null;
  /** Its place among its parent's rows, smallest first; ties fall back to the id. */
  order: number;
  level: Level;
  title: string;
  owner?: string;
  source?: string;
  review: Review;
  /** What `review` was before a Reverse turned the row yellow, for Undo. */
  before?: Review;
  /** `back` is a row that was cut and then added back: both count in the add-back meter. */
  cut?: "cut" | "back";
  options?: string[];
  steps?: boolean[];
  mark?: "picked" | "said";
  /** On a World row, the id of the project the tree belongs to; none for an idea with no project. */
  project?: string;
  /** On a Piece, the key of the task it became, such as `PENN-12`. */
  task?: string;
  /** On a Piece with no task yet: milliseconds since the epoch, when the captain asked for one. */
  asked?: number;
  /** What the first mate's rewording replaced, oldest first: a title the captain typed, or a reason. */
  words?: string[];
  /** The rows this one relies on, by id: a change to one of them can change this row too. */
  relies?: string[];
  later?: Later;
};

/** Saved fields this version does not know, a newer one's: each write puts them back as they were. */
type Later = SavedRecord;

export type Choice = {
  id: string;
  row: string;
  what: string;
  why: string;
  undo: Undo;
  reach: Reach;
  task?: string;
  /** Milliseconds since the epoch, when it was recorded. */
  at: number;
  state?: "kept" | "reversed";
  /** Milliseconds since the epoch, when the captain kept or reversed it. */
  answeredAt?: number;
  /** The crew has undone a reversed choice. */
  undone?: boolean;
  later?: Later;
};

export type View = {
  focus: string | null;
  sel: string | null;
  /** Rows whose open state is not their default: a cut row starts closed, every other row open. */
  flipped: string[];
};

export const EMPTY_VIEW: View = { focus: null, sel: null, flipped: [] };

type Json = Record<string, unknown>;

/** The store's value shape, restated because this file imports nothing: the core and the panel both read it. */
type Saved = null | boolean | number | string | Saved[] | { [key: string]: Saved };
type SavedRecord = { [key: string]: Saved };

function isJson(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

function oneOf<const T extends readonly string[]>(list: T, value: unknown): T[number] | undefined {
  return typeof value === "string" && list.includes(value) ? value : undefined;
}

const ROW_FIELDS: Record<Exclude<keyof Row, "id" | "later">, true> = {
  parent: true,
  order: true,
  level: true,
  title: true,
  owner: true,
  source: true,
  review: true,
  before: true,
  cut: true,
  options: true,
  steps: true,
  mark: true,
  project: true,
  task: true,
  asked: true,
  words: true,
  relies: true,
};

const CHOICE_FIELDS: Record<Exclude<keyof Choice, "id" | "later">, true> = {
  row: true,
  what: true,
  why: true,
  undo: true,
  reach: true,
  task: true,
  at: true,
  state: true,
  answeredAt: true,
  undone: true,
};

function laterOf(value: Json, known: object): { later?: Later } {
  const later = Object.entries(value).filter(([field]) => !Object.hasOwn(known, field));
  return later.length > 0 ? { later: Object.fromEntries(later) as Later } : {};
}

/** The distinct lines of a saved list. */
function linesOf(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.flatMap((line) => text(line, max) ?? []))];
}

/** A saved row read back, or null when the value is not one: a damaged row is left out, never drawn wrong. */
export function rowOf(id: string, value: unknown): Row | null {
  if (!isJson(value)) return null;
  const level = oneOf(LEVELS, value.level);
  const title = text(value.title, TITLE_MAX);
  if (!level || !title) return null;
  const parent = typeof value.parent === "string" ? value.parent : null;
  const owner = text(value.owner, NAME_MAX);
  const source = text(value.source, SOURCE_MAX);
  const before = oneOf(["reviewed", "unreviewed", "changed"] as const, value.before);
  const cut = oneOf(["cut", "back"] as const, value.cut);
  const mark = oneOf(["picked", "said"] as const, value.mark);
  const project = level === "world" && typeof value.project === "string" ? value.project : "";
  const task = level === "piece" ? text(value.task, NAME_MAX) : undefined;
  const asked =
    level === "piece" && !task && typeof value.asked === "number" && Number.isFinite(value.asked)
      ? value.asked
      : undefined;
  const options = linesOf(value.options, TYPED_TITLE_MAX).slice(0, OPTIONS_MAX);
  const words = linesOf(value.words, WORDS_MAX);
  const relies = linesOf(value.relies, NAME_MAX).slice(0, RELIES_MAX);
  const steps = Array.isArray(value.steps) ? stepsFrom(value.steps) : undefined;
  return {
    id,
    parent,
    order: typeof value.order === "number" && Number.isFinite(value.order) ? value.order : 0,
    level,
    title,
    review: oneOf(["reviewed", "unreviewed", "changed"] as const, value.review) ?? "unreviewed",
    ...(owner ? { owner } : {}),
    ...(source ? { source } : {}),
    ...(before ? { before } : {}),
    ...(cut ? { cut } : {}),
    ...(options.length > 0 ? { options } : {}),
    ...(steps?.some(Boolean) ? { steps } : {}),
    ...(mark ? { mark } : {}),
    ...(project ? { project } : {}),
    ...(task ? { task } : {}),
    ...(asked === undefined ? {} : { asked }),
    ...(words.length > 0 ? { words } : {}),
    ...(relies.length > 0 ? { relies } : {}),
    ...laterOf(value, ROW_FIELDS),
  };
}

/** The nearest row, `id` itself or one above it, with no cut row on its path: what is added under a cut row is read by nobody. */
export function uncutFrom(tree: Tree, id: string): Row | null {
  const path = pathTo(tree, id);
  const cutAt = path.findIndex((row) => row.cut === "cut");
  return (cutAt < 0 ? path.at(-1) : path[Math.max(0, cutAt - 1)]) ?? null;
}

/** What a row is saved as: everything but its id, which is its key. */
export function rowValue(row: Row): SavedRecord {
  const { id: _id, later, ...value } = row;
  return { ...later, ...value };
}

export function choiceOf(id: string, value: unknown): Choice | null {
  if (!isJson(value)) return null;
  const what = text(value.what, TITLE_MAX);
  const undo = oneOf(UNDO, value.undo);
  const reach = oneOf(REACH, value.reach);
  if (typeof value.row !== "string" || !what || !undo || !reach) return null;
  const task = text(value.task, NAME_MAX);
  const state = oneOf(["kept", "reversed"] as const, value.state);
  return {
    id,
    row: value.row,
    what,
    why: text(value.why, WHY_MAX) ?? "",
    undo,
    reach,
    at: typeof value.at === "number" && Number.isFinite(value.at) ? value.at : 0,
    ...(task ? { task } : {}),
    ...(state ? { state } : {}),
    ...(state && typeof value.answeredAt === "number" ? { answeredAt: value.answeredAt } : {}),
    ...(state === "reversed" && value.undone === true ? { undone: true } : {}),
    ...laterOf(value, CHOICE_FIELDS),
  };
}

export function choiceValue(choice: Choice): SavedRecord {
  const { id: _id, later, ...value } = choice;
  return { ...later, ...value };
}

export function viewOf(value: unknown): View {
  if (!isJson(value)) return EMPTY_VIEW;
  return {
    focus: typeof value.focus === "string" ? value.focus : null,
    sel: typeof value.sel === "string" ? value.sel : null,
    flipped: Array.isArray(value.flipped)
      ? value.flipped.filter((id): id is string => typeof id === "string")
      : [],
  };
}

/** Every saved tree together: a row's id is its own across them all. */
export type Tree = {
  /** The World row of the tree a card opens on. */
  top: Row | null;
  /** Every tree's World row, oldest first. */
  worlds: readonly Row[];
  byId: ReadonlyMap<string, Row>;
  kids: (id: string) => readonly Row[];
};

/**
 * The trees the saved rows make. Only rows that hang from a World row are in
 * them, so a row whose parent is gone, or a loop a bad write made, is left out.
 */
export function treeOf(rows: readonly Row[], topId: string | null): Tree {
  const children = new Map<string, Row[]>();
  for (const row of rows) {
    if (row.parent === null) continue;
    const list = children.get(row.parent);
    if (list) list.push(row);
    else children.set(row.parent, [row]);
  }
  const byOrder = (a: Row, b: Row) => a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  for (const list of children.values()) list.sort(byOrder);
  const worlds = rows.filter((row) => row.parent === null && row.level === "world").sort(byOrder);
  const byId = new Map<string, Row>();
  const walk = (row: Row) => {
    if (byId.has(row.id)) return;
    byId.set(row.id, row);
    for (const kid of children.get(row.id) ?? []) walk(kid);
  };
  for (const world of worlds) walk(world);
  const none: readonly Row[] = [];
  return {
    top: worlds.find((world) => world.id === topId) ?? worlds[0] ?? null,
    worlds,
    byId,
    kids: (id) => (byId.has(id) ? (children.get(id) ?? none) : none),
  };
}

/** Every row under `id`, top down, without `id` itself. */
export function under(tree: Tree, id: string): Row[] {
  const out: Row[] = [];
  const walk = (parent: string) => {
    for (const kid of tree.kids(parent)) {
      out.push(kid);
      walk(kid.id);
    }
  };
  walk(id);
  return out;
}

/** The rows from the top down to `id`, `id` last; empty when `id` is not in the tree. */
export function pathTo(tree: Tree, id: string): Row[] {
  const path: Row[] = [];
  for (let row = tree.byId.get(id); row; row = row.parent ? tree.byId.get(row.parent) : undefined) {
    path.unshift(row);
  }
  return path;
}

/**
 * The leaves at or under a row: each ends its branch, with nothing uncut under
 * it. A cut row and all under it are out, and a World row is the tree itself.
 */
export function leavesOf(tree: Tree, id: string): Row[] {
  if (pathTo(tree, id).some((row) => row.cut === "cut")) return [];
  const out: Row[] = [];
  const walk = (row: Row) => {
    const kids = tree.kids(row.id).filter((kid) => kid.cut !== "cut");
    if (kids.length === 0 && row.level !== "world") out.push(row);
    for (const kid of kids) walk(kid);
  };
  const start = tree.byId.get(id);
  if (start) walk(start);
  return out;
}

/** The row that says who asked for `id` and why: the nearest one with either, up to the Need it serves. */
export function reasonFor(tree: Tree, id: string): Row | null {
  const path = pathTo(tree, id);
  const need = path.findLastIndex((row) => row.level === "need");
  return path.slice(Math.max(0, need)).findLast((row) => row.owner || row.source) ?? null;
}

/**
 * The leaves that can change when `id` does: each that relies on it, on a row
 * above it, or on another leaf that changes with it. Relying on a row means
 * relying on every leaf under it, so naming a Part holds once it is broken down.
 */
export function changesWith(tree: Tree, id: string): Row[] {
  const reliedOnBy = new Map<string, Row[]>();
  for (const row of tree.byId.values())
    for (const on of row.relies ?? []) reliedOnBy.set(on, [...(reliedOnBy.get(on) ?? []), row]);
  const found = new Map<string, Row>();
  const seen = new Set<string>();
  const line = [id];
  for (let next = line.shift(); next !== undefined; next = line.shift()) {
    for (const above of pathTo(tree, next)) {
      if (seen.has(above.id)) continue;
      seen.add(above.id);
      for (const row of reliedOnBy.get(above.id) ?? [])
        for (const leaf of leavesOf(tree, row.id)) {
          if (leaf.id === id || found.has(leaf.id)) continue;
          found.set(leaf.id, leaf);
          line.push(leaf.id);
        }
    }
  }
  return [...found.values()];
}

/** What a person said feels off, and the home's answer once it has one. */
export type Off = {
  /** What they typed: the complaint, then their answer to the one question back. */
  said: string[];
  /** The leaves that could cause it, likeliest first; none when nothing matched. */
  found?: string[];
  /** The search itself did not work. */
  failed?: boolean;
};

export function offOf(value: unknown): Off | null {
  if (!isJson(value)) return null;
  const said = linesOf(value.said, SAID_MAX).slice(0, 2);
  if (said.length === 0) return null;
  return {
    said,
    ...(Array.isArray(value.found)
      ? { found: linesOf(value.found, NAME_MAX).slice(0, FOUND_MAX) }
      : {}),
    ...(value.failed === true ? { failed: true } : {}),
  };
}

/** The World row of the tree `id` is in. */
export function worldOf(tree: Tree, id: string | null): Row | null {
  return (id && pathTo(tree, id)[0]) || null;
}

/** A place after every World row, so the trees keep the order they were started in. */
export function lastWorld(tree: Tree): number {
  return Math.max(-1, ...tree.worlds.map((world) => world.order)) + 1;
}

/** A project as the tree needs it. */
export type Project = { id: string; name: string; archived: boolean };

/** One line of the list of trees: a tree, or a place where the next idea typed starts one. */
export type Slot = { id: string; project: Project | null; world: Row | null };

/** The slot of an idea that has neither a project nor a World row yet. */
export const NEW_SLOT = "new";

/**
 * The list of trees: each project's tree, then the trees with no project,
 * then a slot for each project without one and a slot for a new idea with no
 * project. A tree whose project is gone stands with those that have none.
 */
export function slotsOf(tree: Tree, projects: readonly Project[]): Slot[] {
  const at = (world: Row) => projects.findIndex((project) => project.id === world.project);
  const trees = tree.worlds.map((world) => ({ world, at: at(world) }));
  const owned = trees.filter((entry) => entry.at >= 0).sort((a, b) => a.at - b.at);
  const loose = trees.filter((entry) => entry.at < 0);
  const has = new Set(owned.map((entry) => entry.at));
  return [
    ...[...owned, ...loose].map(({ world, at }) => ({
      id: world.id,
      project: projects[at] ?? null,
      world,
    })),
    ...projects
      .filter((project, index) => !project.archived && !has.has(index))
      .map((project) => ({ id: `${NEW_SLOT}:${project.id}`, project, world: null })),
    { id: NEW_SLOT, project: null, world: null },
  ];
}

export function isOpen(row: Row, flipped: ReadonlySet<string>): boolean {
  return (row.cut !== "cut") !== flipped.has(row.id);
}

export type Line = { row: Row; depth: number };

/** The rows drawn under the focused row: its branch, top down, a closed row's own rows left out. */
export function visible(tree: Tree, focus: string, flipped: ReadonlySet<string>): Line[] {
  const out: Line[] = [];
  const walk = (parent: string, depth: number) => {
    for (const kid of tree.kids(parent)) {
      out.push({ row: kid, depth });
      if (isOpen(kid, flipped)) walk(kid.id, depth + 1);
    }
  };
  walk(focus, 0);
  return out;
}

/** The level a row's own rows take: one down, and a piece breaks into pieces. */
export function childLevel(level: Level): Level {
  return LEVELS[Math.min(LEVELS.indexOf(level) + 1, LEVELS.length - 1)] as Level;
}

/** A need with no reason on record: the first mate has to find it. */
export function whyMissing(row: Row): boolean {
  return row.level === "need" && !row.source;
}

/**
 * Only a Piece is small enough to be one task; one that is cut, asked for or
 * filed already is not asked for again, unless its task, in `state`, was dropped.
 */
export function canBecomeTask(row: Row, state?: TaskState): boolean {
  const free = !row.task || state === "dropped";
  return row.level === "piece" && row.cut !== "cut" && free && row.asked === undefined;
}

/** The nearest Need above a row: whose requirement it serves, and why. */
export function needOf(tree: Tree, id: string): Row | null {
  return pathTo(tree, id).findLast((row) => row.level === "need") ?? null;
}

export type TaskState = "waits" | "runs" | "done" | "dropped";

/** A task's state as a row says it: started work whose crewmate has stopped waits, as work not started does. */
export function taskStateOf(task: { status: string; activity: string | null }): TaskState {
  if (task.status === "done" || task.status === "dropped") return task.status;
  const running = task.activity === "starting" || task.activity === "running";
  return task.status === "active" && running ? "runs" : "waits";
}

function stepsFrom(values: readonly unknown[]): boolean[] {
  const steps = Array.from({ length: STEP_COUNT }, (_, index) => values[index] === true);
  if (!automateOpen(steps)) steps[AUTOMATE] = false;
  return steps;
}

export function stepsOf(row: Row): boolean[] {
  return stepsFrom(row.steps ?? []);
}

/** Automate waits until the four steps before it are done on that branch; nothing else waits. */
export function automateOpen(steps: readonly boolean[]): boolean {
  return steps.slice(0, AUTOMATE).every(Boolean);
}

/** The steps after a press on step `index`: undoing one of the first four also undoes Automate. */
export function stepsAfterPress(steps: readonly boolean[], index: number): boolean[] {
  const next = stepsFrom(steps);
  if (index < 0 || index >= STEP_COUNT) return next;
  if (index === AUTOMATE && !automateOpen(next)) return next;
  next[index] = !next[index];
  if (!automateOpen(next)) next[AUTOMATE] = false;
  return next;
}

export type Meter = { cut: number; back: number; percent: number; warn: boolean };

/**
 * The add-back meter of one branch: of the rows ever cut in it, how many came
 * back. Under 10% it warns that too little was cut, and it never blocks.
 */
export function meterOf(tree: Tree, focus: string): Meter {
  const top = tree.byId.get(focus);
  const rows = top ? [top, ...under(tree, focus)] : [];
  const cut = rows.filter((row) => row.cut !== undefined).length;
  const back = rows.filter((row) => row.cut === "back").length;
  // Rounded down, and warned on the counts themselves, so 2 back of 21 cut reads 9% and warns, never "10%".
  const percent = cut > 0 ? Math.floor((back / cut) * 100) : 0;
  return { cut, back, percent, warn: cut > 0 && back * 10 < cut };
}

/** What D does to a row: a cut row comes back, any other row is cut. */
export function cutToggled(row: Row): Row {
  const { cut: _cut, ...rest } = row;
  return { ...rest, cut: row.cut === "cut" ? "back" : "cut" };
}

/** A place before every row `parent` has now, so a new row is its first. */
export function firstOrder(tree: Tree, parent: string): number {
  const kids = tree.kids(parent);
  return kids.length > 0 ? Math.min(...kids.map((kid) => kid.order)) - 1 : 0;
}

/** A place after every row `parent` has now. */
export function lastOrder(tree: Tree, parent: string): number {
  const kids = tree.kids(parent);
  return kids.length > 0 ? Math.max(...kids.map((kid) => kid.order)) + 1 : 0;
}

/**
 * The choices still to triage, in the order the captain set: hardest to undo
 * first, then the most people affected, then the oldest.
 */
export function ranked(choices: readonly Choice[]): Choice[] {
  return choices
    .filter((choice) => choice.state === undefined)
    .sort(
      (a, b) =>
        UNDO.indexOf(b.undo) - UNDO.indexOf(a.undo) ||
        REACH.indexOf(b.reach) - REACH.indexOf(a.reach) ||
        a.at - b.at ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
}

/** The card N opens: the one after `open` in rank order, round again from the first. */
export function nextChoice(order: readonly Choice[], open: string | null): Choice | null {
  if (order.length === 0) return null;
  const at = open === null ? -1 : order.findIndex((choice) => choice.id === open);
  return order[(at + 1) % order.length] ?? null;
}

/**
 * The captain's newest keep or reverse. A reversal the crew already undid is
 * past taking back.
 */
export function lastAnswered(choices: readonly Choice[]): Choice | null {
  const answered = choices
    .filter((choice) => choice.state !== undefined && !choice.undone)
    .sort((a, b) => (b.answeredAt ?? 0) - (a.answeredAt ?? 0));
  return answered[0] ?? null;
}

/** Some of a row's saved fields; null is one the row does not have. */
type Fields = { [field: string]: Saved };

/**
 * One press of the captain's that changed the tree, as U takes it back: the
 * fields of its row that it changed, so a change somebody else made to the
 * row since stays.
 */
export type Press = {
  row: string;
  /** The press made the row. */
  added?: true;
  was: Fields;
  now: Fields;
  /** Whether the row stood open, for a cut, which closes it. */
  open?: boolean;
  /** The choice it answered. */
  choice?: string;
  /** For a World row it made, the World row of the tree the card opened on before. */
  top?: string;
};

/** How many presses U can take back, one after another. */
export const PRESSES_MAX = 20;

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** What a press changed on a row, or null when it changed nothing there. */
export function changedFields(before: Row, after: Row): Pick<Press, "was" | "now"> | null {
  const [old, next] = [rowValue(before), rowValue(after)];
  const fields = [...new Set([...Object.keys(old), ...Object.keys(next)])].filter(
    (field) => !same(old[field], next[field]),
  );
  const pick = (from: SavedRecord): Fields =>
    Object.fromEntries(fields.map((field) => [field, from[field] ?? null]));
  return fields.length > 0 ? { was: pick(old), now: pick(next) } : null;
}

/** The press that made a row, keeping it whole: U takes it away only while it still reads so. */
export function addedPress(row: Row): Press {
  return { row: row.id, added: true, was: {}, now: rowValue(row) };
}

/** The saved presses read back, oldest first; a damaged one is left out. */
export function pressesOf(value: unknown): Press[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((press): Press[] => {
    if (!isJson(press) || typeof press.row !== "string") return [];
    if (!isJson(press.was) || !isJson(press.now)) return [];
    return [
      {
        row: press.row,
        was: press.was as Fields,
        now: press.now as Fields,
        ...(press.added === true ? { added: true } : {}),
        ...(typeof press.open === "boolean" ? { open: press.open } : {}),
        ...(typeof press.choice === "string" ? { choice: press.choice } : {}),
        ...(typeof press.top === "string" ? { top: press.top } : {}),
      },
    ];
  });
}

/** What U writes: the row and the choice as they were, and the added row it takes away. */
export type TakenBack = { row: Row | null; gone: Row | null; choice: Choice | null };

/**
 * What U does to the newest press, or null once it is past taking back: the
 * crew undid the reversal, something hangs on the added row, or the row no
 * longer says what the press made it say, which for an added row is all of
 * it. An older press is not taken back in its place, since that is not what
 * the captain just did.
 */
export function takeBack(
  tree: Tree,
  choices: readonly Choice[],
  presses: readonly Press[],
): TakenBack | null {
  const press = presses.at(-1);
  if (!press) return oldAnswer(tree, choices);
  const row = tree.byId.get(press.row);
  if (!row) return null;
  if (press.added) {
    const holds = tree.kids(row.id).length > 0 || choices.some((choice) => choice.row === row.id);
    const made = rowOf(row.id, press.now);
    const asMade = made !== null && changedFields(made, row) === null;
    return holds || !asMade ? null : { row: null, gone: row, choice: null };
  }
  const value = rowValue(row);
  const stands = Object.entries(press.now).every(([field, now]) => same(value[field], now));
  const back = stands ? rowOf(row.id, { ...value, ...press.was }) : null;
  if (press.choice === undefined) return back && { row: back, gone: null, choice: null };
  const choice = choices.find((entry) => entry.id === press.choice);
  if (!choice?.state || choice.undone) return null;
  return { row: back, gone: null, choice: waitingAgain(choice) };
}

/** The newest Keep or Reverse of a tree saved before its presses were. */
function oldAnswer(tree: Tree, choices: readonly Choice[]): TakenBack | null {
  const answer = lastAnswered(choices);
  const row = answer && tree.byId.get(answer.row);
  if (!row) return null;
  const alone = !choices.some(
    (choice) => choice.id !== answer.id && choice.row === row.id && choice.state === "reversed",
  );
  return {
    row: answer.state === "reversed" && alone ? restoredRow(row) : null,
    gone: null,
    choice: waitingAgain(answer),
  };
}

/** The trees as the store holds them. */
export type SavedTree = {
  rows: Row[];
  /** How many saved rows this version cannot read. */
  unread: number;
  top: string | null;
  choices: Choice[];
  presses: Press[];
  view: View;
};

/** The part of a panel's store the tree uses. */
type Store = {
  get: (key: string) => Promise<unknown>;
  set: (key: string, value: Saved) => Promise<void>;
  delete: (key: string) => Promise<void>;
  list: (prefix: string) => Promise<{ key: string; value: unknown }[]>;
};

export async function readSaved(store: Omit<Store, "set" | "delete">): Promise<SavedTree> {
  const [saved, choices, top, presses, view] = await Promise.all([
    store.list(ROW_PREFIX),
    store.list(CHOICE_PREFIX),
    store.get(TOP_KEY),
    store.get(PRESSES_KEY),
    store.get(VIEW_KEY),
  ]);
  const rows = saved.flatMap(({ key, value }) => rowOf(key.slice(ROW_PREFIX.length), value) ?? []);
  return {
    rows,
    unread: saved.length - rows.length,
    choices: choices.flatMap(
      ({ key, value }) => choiceOf(key.slice(CHOICE_PREFIX.length), value) ?? [],
    ),
    top: typeof top === "string" ? top : null,
    presses: pressesOf(presses),
    view: viewOf(view),
  };
}

/** How many saved rows no tree draws: each unreadable one, and each whose way up to a World row is broken. */
export function unshown(saved: Pick<SavedTree, "rows" | "unread">, tree: Tree): number {
  return saved.unread + saved.rows.length - tree.byId.size;
}

/** One key to write; no value deletes it. */
type Write = { key: string; value?: Saved };

/**
 * A press of the captain's as a change to the trees, or null where it no
 * longer applies. The card draws it on what it shows and saves it on what the
 * store holds by then (`savePress`), so it never writes back an old row.
 */
export type Act = (now: SavedTree) => { next: SavedTree; writes: Write[] } | null;

function written(
  now: SavedTree,
  { row, gone, choice }: TakenBack,
  presses: Press[],
  top = now.top,
): ReturnType<Act> {
  const others = now.rows.filter((old) => old.id !== gone?.id);
  const isNew = row !== null && !others.some((old) => old.id === row.id);
  return {
    next: {
      ...now,
      top,
      presses,
      rows: isNew ? [...others, row] : others.map((old) => (old.id === row?.id ? row : old)),
      choices: now.choices.map((old) => (old.id === choice?.id ? choice : old)),
    },
    writes: [
      ...(row ? [{ key: `${ROW_PREFIX}${row.id}`, value: rowValue(row) }] : []),
      ...(gone ? [{ key: `${ROW_PREFIX}${gone.id}` }] : []),
      ...(choice ? [{ key: `${CHOICE_PREFIX}${choice.id}`, value: choiceValue(choice) }] : []),
      ...(top === now.top ? [] : [{ key: TOP_KEY, value: top }]),
      { key: PRESSES_KEY, value: presses },
    ],
  };
}

const remember = (now: SavedTree, press: Press) => [...now.presses, press].slice(-PRESSES_MAX);

/**
 * A press that edits a row: only the fields it changed, and none of them once
 * somebody else changed one since the card drew it.
 */
export function editAct(press: Press): Act {
  return (now) => {
    const row = now.rows.find((entry) => entry.id === press.row);
    if (!row) return null;
    const value = rowValue(row);
    const reads = (fields: Fields) =>
      Object.entries(fields).every(([field, held]) => same(value[field], held));
    if (reads(press.now)) return { next: now, writes: [] };
    const edited = reads(press.was) ? rowOf(row.id, { ...value, ...press.now }) : null;
    return edited && written(now, { row: edited, gone: null, choice: null }, remember(now, press));
  };
}

/** A press that adds a row; a World row's tree is the one a card then opens on. */
export function addAct(row: Row): Act {
  return (now) => {
    const before = row.parent === null ? treeOf(now.rows, now.top).top : null;
    const press = addedPress(row);
    // The card sends the row itself ahead (`useSaved`), so the store may hold it already.
    const there = now.rows.some((entry) => entry.id === row.id);
    return written(
      now,
      { row: there ? null : row, gone: null, choice: null },
      remember(now, before && before.id !== row.id ? { ...press, top: before.id } : press),
      row.parent === null ? row.id : now.top,
    );
  };
}

/** Keep or Reverse on a choice, and never on one answered since, on another device. */
export function answerAct(id: string, state: "kept" | "reversed", answeredAt: number): Act {
  return (now) => {
    const choice = now.choices.find((entry) => entry.id === id);
    const row = now.rows.find((entry) => entry.id === choice?.row);
    if (!choice || choice.state || !row) return null;
    const yellow = reversedRow(row);
    const changed = state === "reversed" ? changedFields(row, yellow) : null;
    return written(
      now,
      { row: changed && yellow, gone: null, choice: { ...choice, state, answeredAt } },
      remember(now, { row: row.id, choice: id, ...(changed ?? { was: {}, now: {} }) }),
    );
  };
}

/** U on `press`, the newest the card shows, and never on one made since on another device. */
export function undoAct(press: Press | undefined): Act {
  return (now) => {
    const last = now.presses.at(-1);
    if (!same(pressesOf([last]), pressesOf([press]))) return null;
    const back = takeBack(treeOf(now.rows, now.top), now.choices, now.presses);
    // A World row taken away gives the card back to the tree it opened on before.
    return back && written(now, back, now.presses.slice(0, -1), last?.top);
  };
}

/**
 * Saves a press on the trees as they are now. `kept` says the press itself was
 * kept, `whole` that its place among the presses U takes back was too.
 */
export async function savePress(
  store: Store,
  act: Act,
): Promise<{ kept: boolean; whole: boolean }> {
  const done = await readSaved(store).then(act, () => null);
  if (!done) return { kept: false, whole: false };
  const settled = await Promise.allSettled(
    done.writes.map(({ key, value }) =>
      value === undefined ? store.delete(key) : store.set(key, value),
    ),
  );
  const refused = done.writes.filter((_, index) => settled[index]?.status === "rejected");
  return {
    kept: refused.every((write) => write.key === PRESSES_KEY),
    whole: refused.length === 0,
  };
}

function waitingAgain({ state: _state, answeredAt: _answeredAt, ...choice }: Choice): Choice {
  return choice;
}

/** A row after Reverse on one of its choices: yellow, keeping what it was for Undo. */
export function reversedRow(row: Row): Row {
  if (row.review === "changed") return row;
  return { ...row, before: row.review, review: "changed" };
}

/** A row after Undo of that Reverse. */
export function restoredRow(row: Row): Row {
  const { before, ...rest } = row;
  return before ? { ...rest, review: before } : row;
}
