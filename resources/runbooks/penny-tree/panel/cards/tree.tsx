import type { PanelProps } from "@infinitary/contracts";
import { Button, focusWithRing, Input } from "@infinitary/ui";
import {
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import * as m from "../messages.generated";
import {
  addAct,
  answerAct,
  automateOpen,
  type Choice,
  canBecomeTask,
  changedFields,
  childLevel,
  cutToggled,
  editAct,
  firstOrder,
  isOpen,
  type Level,
  lastWorld,
  meterOf,
  NEW_SLOT,
  nextChoice,
  type Press,
  type Project,
  pathTo,
  type Row,
  ranked,
  SAID_MAX,
  type Slot,
  slotsOf,
  stepsAfterPress,
  stepsOf,
  type TaskState,
  TOP_KEY,
  type Tree,
  TYPED_TITLE_MAX,
  takeBack,
  taskStateOf,
  treeOf,
  uncutFrom,
  under,
  undoAct,
  unshown,
  VIEW_KEY,
  type View,
  viewOf,
  visible,
  whyMissing,
  worldOf,
} from "../model";
import { OffRows, offRowId, useWhatIsOff } from "../off";
import styles from "../panel.css";
import { useSaved } from "../saved";
import { type LinkedTask, useLinkedTasks } from "../tasks";

/**
 * The idea tree's card (docs/idea-tree.md, "The card"): the whole front end.
 * One line a row, the branch the captain focused on at the top, the five
 * steps and the add-back meter of that branch above its rows, the selected
 * row's whole reason and five options under them and one field to type an
 * idea. P, or a press on the project's name on the top line, puts the list of
 * trees in the rows' place, one line a tree, and a pick there opens one.
 * F, or a press on the top line, has the field take what feels off instead, and
 * the leaves that could cause it stand in the rows' place (../off.tsx).
 * A choice the crew made alone hangs on its row as a numbered badge and
 * opens under it.
 * On a touch screen the selected row's cut and review marks are buttons
 * before its options; anywhere else D and W alone do them.
 * T, or the first button under a Piece, asks the first mate to file the Piece
 * as a task; the row then says the task's key and whether it waits, runs or
 * is done, and the same press opens it, or asks again once it was dropped.
 *
 * Every press writes only the tree's own rows and choices. Keep and Reverse
 * answer nothing else: a merge, a payment, a sign-in or a public post is
 * never a choice here, and keeps the card the app asks the captain on.
 */

const LEVEL_WORDS: Record<Level, () => string> = {
  world: m.pennyPanelLevelWorld,
  secret: m.pennyPanelLevelSecret,
  who: m.pennyPanelLevelWho,
  need: m.pennyPanelLevelNeed,
  part: m.pennyPanelLevelPart,
  piece: m.pennyPanelLevelPiece,
};

/**
 * The longest level word in the language shown, in letters: the level column is as
 * wide as that word, so a long translation neither wraps nor runs into the title.
 */
const LEVEL_CHARS = () =>
  Math.max(...Object.values(LEVEL_WORDS).map((word) => Array.from(word()).length));

const STEPS = [
  { id: "question", word: m.pennyPanelStepQuestion },
  { id: "delete", word: m.pennyPanelStepDelete },
  { id: "simplify", word: m.pennyPanelStepSimplify },
  { id: "speed-up", word: m.pennyPanelStepSpeedUp },
  { id: "automate", word: m.pennyPanelStepAutomate },
];

const UNDO_WORDS = {
  easy: m.pennyPanelUndoEasy,
  medium: m.pennyPanelUndoMedium,
  hard: m.pennyPanelUndoHard,
};

const REACH_WORDS = {
  you: m.pennyPanelReachYou,
  contributors: m.pennyPanelReachContributors,
  everyone: m.pennyPanelReachEveryone,
};

const TASK_WORDS: Record<TaskState, () => string> = {
  waits: m.pennyPanelTaskWaits,
  runs: m.pennyPanelTaskRuns,
  done: m.pennyPanelTaskDone,
  dropped: m.pennyPanelTaskDropped,
};

type Kept = { view: View; open: string | null; answered: number };

function keptOf(value: unknown): Kept | null {
  if (typeof value !== "object" || value === null) return null;
  const kept = value as { view?: unknown; open?: unknown; answered?: unknown };
  return {
    view: viewOf(kept.view),
    open: typeof kept.open === "string" ? kept.open : null,
    answered: typeof kept.answered === "number" ? kept.answered : 0,
  };
}

/** The saved place, while it is in the tree a card opens on, or that tree's World row. */
function placeIn(tree: Tree, saved: View): View {
  return tree.top && worldOf(tree, saved.focus)?.id !== tree.top.id
    ? { ...saved, focus: tree.top.id, sel: null }
    : saved;
}

function newId(): string {
  return crypto.randomUUID().slice(0, 8);
}

/** What a Piece says of its task: that one was asked for, or its key and state, or its key alone while the state is not read. */
function taskNote(row: Row, task: LinkedTask | undefined): string | null {
  if (row.task) return task ? `${row.task} · ${TASK_WORDS[task.state]()}` : row.task;
  return row.asked === undefined ? null : m.pennyPanelTaskAsked();
}

/** `reason` is the row's own owner and source, which the selected row's line shows whole; the rest are short notes. */
function provenance(
  row: Row,
  task: LinkedTask | undefined,
): { text: string; kind: "missing" | "note" | "reason" } | null {
  const note = taskNote(row, task);
  if (note) return { text: note, kind: "note" };
  if (whyMissing(row)) return { text: m.pennyPanelWhyMissing(), kind: "missing" };
  if (row.mark === "picked") return { text: m.pennyPanelYouPicked(), kind: "note" };
  if (row.mark === "said") return { text: m.pennyPanelYouSaid(), kind: "note" };
  const text = wholeReason(row)?.from;
  return text ? { text, kind: "reason" } : null;
}

/** All a row says of where it came from: its row cuts this to fit, the selected row's line never does. */
function wholeReason(row: Row): { from: string; missing: boolean } | null {
  const from = [row.owner, row.source].filter(Boolean).join(" · ");
  const missing = whyMissing(row);
  return from || missing ? { from, missing } : null;
}

/** What stands in the name column of the list of trees, and before the counts of the top line. */
const ownerOf = (slot: Slot | undefined) => slot?.project?.name ?? m.pennyPanelNoProject();

const SAY_ID = "fm-penny-tree-say";
const idField = () => document.getElementById(SAY_ID);
const rowDomId = (id: string) => `fm-penny-row-${id}`;

/** Any touch screen, so a laptop that has one beside its keys and pointer counts too. */
const TOUCH = "(any-pointer: coarse)";
const hasTouch = () => matchMedia(TOUCH).matches;
function onTouchChange(changed: () => void): () => void {
  const screen = matchMedia(TOUCH);
  screen.addEventListener("change", changed);
  return () => screen.removeEventListener("change", changed);
}

/**
 * Focuses what `find` names once this page may take focus: the app gives the
 * card's page focus a moment after a key put the card up, and until then a
 * page's own script cannot take it. Tried each frame for up to two seconds;
 * a card a pointer press put up is given no focus, so focus stays where it was.
 */
function focusWhenAble(find: () => HTMLElement | null, frames = 120): void {
  const element = find();
  if (element) {
    focusWithRing(element);
    if (document.activeElement === element) return;
  }
  if (frames > 0) requestAnimationFrame(() => focusWhenAble(find, frames - 1));
}

export default function IdeaTree({ store, reads, point, card }: PanelProps) {
  const { saved, refused, change } = useSaved(store);
  const born = useMemo(() => keptOf(card?.kept), [card?.kept]);
  const [view, setView] = useState<View | null>(born?.view ?? null);
  const [open, setOpen] = useState<string | null>(born?.open ?? null);
  const [waiting, setWaiting] = useState(0);
  const [projects, setProjects] = useState<Project[]>([]);
  /** The slot selected in the list of trees; null while a tree is drawn. */
  const [at, setAt] = useState<string | null>(null);
  const [idea, setIdea] = useState("");
  const touch = useSyncExternalStore(onTouchChange, hasTouch);
  const rowsRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const answered = useRef(born?.answered ?? 0);

  useEffect(
    () =>
      reads.subscribe("tasks.board", { closed: false }, (board) => {
        setWaiting(board.projects.reduce((sum, project) => sum + project.counts.waitingOnYou, 0));
        // Scratch, the one with no repository, holds loose tasks and is no project of its own.
        const next = board.projects
          .filter((project) => project.repo !== null)
          .map(({ id, name, archived }) => ({ id, name, archived }));
        // The board is pushed on every task's change; the card draws again only for a project's.
        setProjects((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
      }),
    [reads],
  );

  const tasks = useLinkedTasks(reads, saved?.rows);
  const tree = useMemo(() => treeOf(saved?.rows ?? [], saved?.top ?? null), [saved]);
  // A card born again starts from the place it kept; a card put up fresh
  // starts from the place last saved, which the first mate reads the selected
  // row from, or at the World row of a tree started since.
  const place = view ?? (saved ? placeIn(tree, saved.view) : null);
  const flipped = useMemo(() => new Set(place?.flipped ?? []), [place?.flipped]);
  const focusRow = (place?.focus ? tree.byId.get(place.focus) : undefined) ?? tree.top ?? undefined;
  const lines = useMemo(
    () => (focusRow ? visible(tree, focusRow.id, flipped) : []),
    [tree, focusRow, flipped],
  );
  const selId =
    place?.sel && (place.sel === focusRow?.id || lines.some((line) => line.row.id === place.sel))
      ? place.sel
      : (lines[0]?.row.id ?? focusRow?.id ?? null);
  const selRow = selId ? tree.byId.get(selId) : undefined;
  const world = worldOf(tree, focusRow?.id ?? null);
  const slots = useMemo(() => slotsOf(tree, projects), [tree, projects]);
  const whatIsOff = useWhatIsOff(store, tree);
  const [leafId, setLeafId] = useState<string | null>(null);
  const leaf = whatIsOff.found.find((row) => row.id === leafId) ?? whatIsOff.found[0];
  const answersOff = whatIsOff.asking && whatIsOff.off !== null;
  const listing = at !== null;
  const slot = slots.find((entry) => entry.id === (at ?? world?.id ?? NEW_SLOT));
  const onTop = selRow !== undefined && selRow.id === focusRow?.id;
  // A choice whose row is gone has nowhere to hang, so it is not counted.
  const order = useMemo(
    () => ranked((saved?.choices ?? []).filter((choice) => tree.byId.has(choice.row))),
    [saved, tree],
  );
  const openChoice = order.find((choice) => choice.id === open) ?? null;
  // The open choice's card hangs under its row, so it is on the card only while
  // that row is the top of the view or drawn under it.
  const shownChoice =
    openChoice &&
    !listing &&
    !answersOff &&
    (openChoice.row === focusRow?.id || lines.some((line) => line.row.id === openChoice.row))
      ? openChoice
      : null;
  // K and R answer it while its own row is selected; on any other row K moves up and R is the app's key.
  const answering = shownChoice?.row === selId ? shownChoice : null;
  const undoable = useMemo(
    () => (saved ? takeBack(tree, saved.choices, saved.presses) : null),
    [saved, tree],
  );
  // D cuts every row but a World row, which is its tree; one the first mate cut can be added back.
  const canCut = selRow !== undefined && (selRow.parent !== null || selRow.cut === "cut");

  const show = (next: View) => {
    setAt(null);
    if (whatIsOff.asking) whatIsOff.setAsking(false);
    setView(next);
  };

  // An open card stays on its tree when the first mate starts another.
  const top = tree.top;
  // biome-ignore lint/correctness/useExhaustiveDependencies: settles once, when the first tree draws
  useEffect(() => {
    if (!view && top && place) setView(place);
  }, [view, top]);

  // The place is kept on the card for a page born again, and saved with the
  // tree a moment after it settles, so holding an arrow key writes once.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the kept place follows the view and the open card alone
  useEffect(() => {
    if (!view) return;
    card?.keep({ view, open, answered: answered.current });
    const timer = setTimeout(() => {
      void store.set(VIEW_KEY, view).catch(() => {});
      if (world && world.id !== saved?.top) void store.set(TOP_KEY, world.id).catch(() => {});
    }, 300);
    return () => clearTimeout(timer);
  }, [view, open]);

  // Each time the card is put up, the keyboard lands once: on the rows, or on
  // the idea field while the tree is empty.
  const revision = card?.revision ?? 0;
  // biome-ignore lint/correctness/useExhaustiveDependencies: answered once per time the card is put up, when the tree has drawn
  useEffect(() => {
    if (!saved || revision <= answered.current) return;
    answered.current = revision;
    card?.keep({ view: place ?? viewOf(null), open, answered: revision });
    const hasRows = tree.top !== null;
    focusWhenAble(() => (hasRows ? rowsRef.current : idField()));
  }, [saved, revision]);

  // The list follows the selection wherever the keys take it, and a choice
  // that opens is brought into view after its row, so both show. In this
  // order: opening a choice also selects its row. Neither runs on a live
  // update, so rows the first mate adds never move the list under a reader.
  // Where the card is too short for the row and what it can do, the first press
  // under the rows comes into view with it.
  const focusId = focusRow?.id ?? null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: follows the selection and the branch alone
  useLayoutEffect(() => {
    const selected = selId ? document.getElementById(rowDomId(selId)) : null;
    if (!selected) return;
    selected.scrollIntoView({ block: "nearest" });
    stripRef.current?.querySelector("button")?.scrollIntoView({ block: "nearest" });
  }, [selId, focusId]);
  useLayoutEffect(() => {
    if (at) document.getElementById(rowDomId(at))?.scrollIntoView({ block: "nearest" });
  }, [at]);
  // The leaves found take the keyboard, so the arrows walk them at once.
  const foundOff = whatIsOff.found.length > 0;
  useLayoutEffect(() => {
    if (foundOff) focusWithRing(rowsRef.current ?? document.body);
  }, [foundOff]);
  useLayoutEffect(() => {
    if (leaf) document.getElementById(offRowId(leaf.id))?.scrollIntoView({ block: "nearest" });
  }, [leaf]);
  // The list and the tree draw rows of their own, so the keyboard goes along;
  // an idea being typed keeps it.
  const listed = useRef(listing);
  useLayoutEffect(() => {
    if (listed.current === listing) return;
    listed.current = listing;
    if (document.activeElement !== idField()) rowsRef.current?.focus();
  }, [listing]);
  useLayoutEffect(() => {
    if (!open) return;
    rowsRef.current
      ?.querySelector<HTMLElement>("[data-penny-choice]")
      ?.scrollIntoView({ block: "nearest" });
  }, [open]);

  // A new row is brought into view: an idea typed after a cut can land above the selection.
  const fresh = useRef<string | null>(null);
  useLayoutEffect(() => {
    const drawn = fresh.current && document.getElementById(rowDomId(fresh.current));
    if (!drawn) return;
    fresh.current = null;
    drawn.scrollIntoView({ block: "nearest" });
  });
  // A press can take its own button away, as Keep does, and the keyboard would go with it: the rows take it.
  const held = useRef<Element | null>(null);
  useLayoutEffect(() => {
    if (!held.current || held.current.isConnected) return;
    held.current = null;
    if (document.hasFocus() && document.activeElement === document.body) {
      (rowsRef.current ?? idField())?.focus();
    }
  });

  if (!saved) return <style>{styles}</style>;

  /** A press that edits a row; one that changes nothing is no press to take back. */
  const edit = (row: Row, more: Pick<Press, "open"> = {}) => {
    const before = tree.byId.get(row.id);
    const changed = before && changedFields(before, row);
    if (changed) void change(editAct({ row: row.id, ...changed, ...more }));
  };

  const here = (): View => ({
    focus: focusRow?.id ?? null,
    sel: selId,
    flipped: place?.flipped ?? [],
  });

  const setOpenRow = (row: Row, wanted: boolean, from = here()): View => {
    const flips = new Set(from.flipped);
    if (isOpen(row, flips) === wanted) return from;
    if (flips.has(row.id)) flips.delete(row.id);
    else flips.add(row.id);
    return { ...from, flipped: [...flips] };
  };

  const focusOn = (id: string) => {
    const first = tree.kids(id)[0];
    show({ ...here(), focus: id, sel: first?.id ?? id });
  };

  const up = () => {
    if (!focusRow?.parent) return;
    show({ ...here(), focus: focusRow.parent, sel: focusRow.id });
  };

  // Going up by the breadcrumb keeps the way back selected, as Backspace does.
  const upTo = (id: string) => {
    if (!focusRow || id === focusRow.id) return;
    const path = pathTo(tree, focusRow.id);
    const below = path[path.findIndex((row) => row.id === id) + 1];
    show({ ...here(), focus: id, sel: below?.id ?? id });
  };

  // A tree opens; a slot with none yet takes the idea typed next.
  const choose = (picked: Slot | undefined) => {
    if (!picked) return;
    if (picked.world) return focusOn(picked.world.id);
    setAt(picked.id);
    idField()?.focus();
  };

  const switchTree = () => {
    if (whatIsOff.asking) whatIsOff.setAsking(false);
    setAt(listing ? null : (slot?.id ?? NEW_SLOT));
  };

  const askOff = () => {
    if (!tree.top) return;
    setAt(null);
    whatIsOff.setAsking(!whatIsOff.asking);
    if (!whatIsOff.asking) idField()?.focus();
  };

  const moveLeaf = (by: number) => {
    const { found } = whatIsOff;
    const index = found.findIndex((row) => row.id === leaf?.id) + by;
    const next = found[Math.max(0, Math.min(found.length - 1, index))];
    if (next) setLeafId(next.id);
  };

  const openLeaf = (row: Row | undefined) => {
    if (row) show(reveal(row));
  };

  const moveSlot = (by: number) => {
    const index = slots.findIndex((entry) => entry.id === slot?.id) + by;
    const next = slots[Math.max(0, Math.min(slots.length - 1, index))];
    if (next) setAt(next.id);
  };

  // The row at the top of the view stands before the first line, at -1.
  const move = (by: number) => {
    const at = lines.findIndex((line) => line.row.id === selId) + by;
    const next = at < 0 ? focusRow : lines[Math.min(lines.length - 1, at)]?.row;
    if (next) show({ ...here(), sel: next.id });
  };

  const pressStep = (index: number) => {
    if (!focusRow) return;
    const steps = stepsAfterPress(stepsOf(focusRow), index);
    const { steps: _steps, ...rest } = focusRow;
    edit(steps.some(Boolean) ? { ...rest, steps } : rest);
  };

  const cut = () => {
    if (!selRow || !canCut) return;
    const next = cutToggled(selRow);
    edit(next, { open: isOpen(selRow, flipped) });
    // A cut row stands closed and an added back one open, whatever it was before.
    show(setOpenRow(next, next.cut !== "cut"));
  };

  const review = () => {
    if (!selRow) return;
    const { before: _before, ...rest } = selRow;
    edit({ ...rest, review: "reviewed" });
  };

  const addUnder = (parent: Row, title: string, mine: "picked" | "said", from = here()) => {
    const row: Row = {
      id: newId(),
      parent: parent.id,
      order: firstOrder(tree, parent.id),
      level: childLevel(parent.level),
      title,
      review: mine === "picked" ? "reviewed" : "unreviewed",
      mark: mine,
    };
    fresh.current = row.id;
    show(setOpenRow(parent, true, from));
    return change(addAct(row), row);
  };

  const pick = (index: number) => {
    const option = selRow?.options?.[index];
    if (!selRow || !option || selRow.cut === "cut") return;
    const there = tree.kids(selRow.id).find((kid) => kid.title === option);
    if (there) {
      fresh.current = there.id;
      show(setOpenRow(selRow, true));
      return;
    }
    void addUnder(selRow, option, "picked");
  };

  const say = () => {
    if (whatIsOff.asking) {
      const words = idea.trim();
      if (!words) return;
      setIdea("");
      setLeafId(null);
      whatIsOff.say(words);
      return;
    }
    const title = idea.trim().slice(0, TYPED_TITLE_MAX);
    if (!title) return;
    setIdea("");
    void addIdea(title).then((kept) => {
      if (kept) return;
      // Refused by the store: the words go back in the field, unless new ones are there, on the line they were typed for.
      setIdea((now) => now || idea);
      setAt(at);
      setView(view);
    });
  };

  /** Puts a typed idea in the tree; answers whether the store kept it. */
  const addIdea = (title: string): Promise<boolean> => {
    if (listing && slot?.world) {
      const { id } = slot.world;
      return addUnder(slot.world, title, "said", { ...here(), focus: id, sel: id });
    }
    const parent = !listing && selRow && uncutFrom(tree, selRow.id);
    if (parent) {
      const from = here();
      const drawn = parent.id === focusRow?.id || lines.some((line) => line.row.id === parent.id);
      return addUnder(parent, title, "said", drawn ? from : { ...from, focus: parent.id });
    }
    const id = newId();
    const started: Row = {
      id,
      parent: null,
      order: lastWorld(tree),
      level: "world",
      title,
      review: "unreviewed",
      mark: "said",
      ...(slot?.project ? { project: slot.project.id } : {}),
    };
    show({ ...here(), focus: id, sel: id });
    return change(addAct(started), started);
  };

  /** The place with a row selected and in sight, in its own tree. */
  const reveal = (row: Row): View => {
    let next = here();
    const inFocus = focusRow && under(tree, focusRow.id).some((entry) => entry.id === row.id);
    if (!inFocus && focusRow?.id !== row.id) next = { ...next, focus: row.parent ?? row.id };
    for (const above of pathTo(tree, row.id).slice(0, -1)) next = setOpenRow(above, true, next);
    return { ...next, sel: row.id };
  };

  const openCard = (choice: Choice) => {
    const row = tree.byId.get(choice.row);
    setOpen(choice.id);
    if (row) show(reveal(row));
  };

  const next = () => {
    const choice = nextChoice(order, open);
    if (choice) openCard(choice);
  };

  const resolve = (choice: Choice, state: "kept" | "reversed") => {
    void change(answerAct(choice.id, state, Date.now()));
    const left = order.filter((entry) => entry.id !== choice.id);
    const first = left[0];
    if (first) openCard(first);
    else setOpen(null);
  };

  const undo = () => {
    if (!undoable) return;
    const { row, gone, choice } = undoable;
    const press = saved.presses.at(-1);
    void change(undoAct(press));
    if (choice) return openCard(choice);
    const seen = row ?? tree.byId.get(gone?.parent ?? press?.top ?? "");
    if (!seen) return show({ ...here(), focus: null, sel: null });
    const back = reveal(seen);
    show(press?.open === undefined ? back : setOpenRow(seen, press.open, back));
  };

  const askOptions = () => {
    if (!selRow) return;
    void point.draft(m.pennyPanelAskOptions({ title: selRow.title })).catch(() => false);
  };

  const linked = selRow?.task ? tasks.get(selRow.task) : undefined;
  const canAsk = selRow !== undefined && canBecomeTask(selRow, linked?.state);
  const toTask = () => {
    if (canAsk) {
      const { task: _dropped, ...rest } = selRow;
      edit({ ...rest, asked: Date.now() });
    } else if (linked) void point.openTask(linked.id).catch(() => false);
  };

  // The card's keys work wherever its focus is, as the tree's own, except
  // in the idea field, which keeps every key, and on a button, which keeps
  // Enter and Space for its own press. A held key acts once
  // (docs/keyboard.md): only the keys that walk the rows repeat, so a held K
  // stops at a choice's own row, and a repeat that does nothing is still kept
  // from the app.
  const onKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.nativeEvent.isComposing) return;
    const target = event.target as HTMLElement;
    if (target.closest("input, textarea")) return;
    if (target.closest("button") && (event.key === "Enter" || event.key === " ")) {
      // Enter clicks a button again on every repeat; Space clicks once, when let go.
      if (event.repeat && event.key === "Enter") event.preventDefault();
      return;
    }
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const anywhere: [string, () => void][] = [
      ["n", next],
      ["u", undo],
      ["p", switchTree],
      ["f", askOff],
    ];
    const inList: [string, () => void][] = [
      ["ArrowDown", () => moveSlot(1)],
      ["ArrowUp", () => moveSlot(-1)],
      ["j", () => moveSlot(1)],
      ["k", () => moveSlot(-1)],
      ["Enter", () => choose(slot)],
    ];
    const inAnswers: [string, () => void][] = [
      ["ArrowDown", () => moveLeaf(1)],
      ["ArrowUp", () => moveLeaf(-1)],
      ["j", () => moveLeaf(1)],
      ["k", () => moveLeaf(-1)],
      ["Enter", () => openLeaf(leaf)],
      ["Backspace", askOff],
    ];
    const inTree: [string, () => void][] = [
      ["ArrowDown", () => move(1)],
      ["ArrowUp", () => move(-1)],
      // Left to the app, Vim's J and K would start its text cursor in the card and never walk the rows.
      ["j", () => move(1)],
      ["k", () => move(-1)],
      ["ArrowRight", () => selRow && show(setOpenRow(selRow, true))],
      [
        "ArrowLeft",
        () => {
          if (selRow && !onTop && tree.kids(selRow.id).length > 0 && isOpen(selRow, flipped)) {
            show(setOpenRow(selRow, false));
          } else up();
        },
      ],
      ["Enter", () => selRow && tree.kids(selRow.id).length > 0 && focusOn(selRow.id)],
      ["Backspace", up],
      ["d", cut],
      ["w", review],
      ["t", toTask],
      ...(answering
        ? ([
            ["k", () => resolve(answering, "kept")],
            ["r", () => resolve(answering, "reversed")],
          ] satisfies [string, () => void][])
        : []),
    ];
    const acts = new Map([...anywhere, ...(answersOff ? inAnswers : listing ? inList : inTree)]);
    const act = !listing && !answersOff && /^[1-5]$/.test(key) ? () => pick(Number(key) - 1) : acts.get(key);
    if (!act) return;
    const walks =
      key.startsWith("Arrow") || key === "j" || (key === "k" && (listing || answersOff || !answering));
    if (!event.repeat || walks) act();
    event.preventDefault();
    // An act that went to the idea field, as a pick of an empty slot does, leaves the keyboard there.
    const focused = document.activeElement;
    if (rowsRef.current && focused !== rowsRef.current && focused !== idField()) {
      focusWithRing(rowsRef.current);
    }
  };

  const badgesOf = (row: Row) =>
    order
      .filter((choice) => choice.row === row.id)
      .map((choice) => {
        const rank = order.indexOf(choice) + 1;
        return (
          <button
            type="button"
            key={choice.id}
            className="fm-penny-tree-badge"
            data-penny-badge={choice.id}
            aria-label={m.pennyPanelChoiceCard({ rank: String(rank) })}
            aria-expanded={choice.id === open}
            tabIndex={-1}
            onClick={(event) => {
              event.stopPropagation();
              if (choice.id === open) setOpen(null);
              else openCard(choice);
            }}
          >
            {rank}
          </button>
        );
      });

  const cardOf = (row: Row) =>
    openChoice && openChoice.row === row.id ? (
      // biome-ignore lint/a11y/useSemanticElements: a group inside the tree's one Tab stop, not a form's fieldset
      <div
        className="fm-penny-tree-choice"
        data-penny-choice={openChoice.id}
        role="group"
        aria-label={m.pennyPanelChoiceCard({
          rank: String(order.indexOf(openChoice) + 1),
        })}
      >
        <div className="fm-penny-tree-choice-what">
          <span className="fm-penny-tree-badge">{order.indexOf(openChoice) + 1}</span>
          <b>{openChoice.what}</b>
        </div>
        <div className="fm-penny-tree-choice-why">{openChoice.why}</div>
        <div className="fm-penny-tree-tags">
          <span data-hard={openChoice.undo === "hard" ? "" : undefined}>
            {m.pennyPanelUndoTag({ how: UNDO_WORDS[openChoice.undo]() })}
          </span>
          <span>{m.pennyPanelReachTag({ who: REACH_WORDS[openChoice.reach]() })}</span>
          <button type="button" tabIndex={-1} onClick={() => openCard(openChoice)}>
            {"\u2192"} {row.title}
          </button>
        </div>
        <div className="fm-penny-tree-acts">
          <Button
            variant="primary"
            size="sm"
            {...(answering ? { keys: "K" } : {})}
            data-penny-keep=""
            onClick={() => resolve(openChoice, "kept")}
          >
            {m.pennyPanelKeep()}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            {...(answering ? { keys: "R" } : {})}
            data-penny-reverse=""
            onClick={() => resolve(openChoice, "reversed")}
          >
            {m.pennyPanelReverse()}
          </Button>
        </div>
      </div>
    ) : null;

  const steps = focusRow ? stepsOf(focusRow) : [];
  const meter = focusRow ? meterOf(tree, focusRow.id) : null;
  const crumbs = focusRow?.parent ? pathTo(tree, focusRow.id) : [];
  const selCut = selRow?.cut === "cut";
  const owner = ownerOf(slot);
  const options = selRow && !selCut ? (selRow.options ?? []) : [];
  const reason = selRow ? wholeReason(selRow) : null;
  const replaced = selRow?.words ?? [];
  const lost = unshown(saved, tree);
  // It keeps its place, dimmed, while a task is asked for: a strip that lost a line and got it
  // back when the first mate set the key would push the row out of a phone's view.
  const taskPress =
    selRow?.task && !canAsk
      ? m.pennyPanelOpenTask({ key: selRow.task })
      : selRow?.level === "piece" && !selCut
        ? m.pennyPanelMakeTask()
        : null;
  const taskReady = linked !== undefined || canAsk;
  const asks = whatIsOff.askedBack
    ? m.pennyPanelOffWhere()
    : whatIsOff.asking
      ? m.pennyPanelOffAsk()
      : m.pennyPanelTell();
  const headNote = focusRow ? taskNote(focusRow, tasks.get(focusRow.task ?? "")) : null;

  const topLine = (
    <div className="fm-penny-tree-top" data-penny-top="">
      {projects.length > 0 || tree.worlds.length > 1 ? (
        <button
          type="button"
          className="fm-penny-tree-topkey fm-penny-tree-switch"
          data-penny-switch=""
          aria-expanded={listing}
          aria-label={m.pennyPanelSwitchTree({ name: owner })}
          title={m.pennyPanelSwitchTree({ name: owner })}
          onClick={switchTree}
        >
          <kbd>P</kbd> <span>{owner}</span>
        </button>
      ) : null}
      {tree.top ? (
        <span data-penny-triage={order.length}>
          {m.pennyPanelToTriage({ count: order.length })}
        </span>
      ) : null}
      {order.length > 0 ? (
        <button type="button" className="fm-penny-tree-topkey" onClick={next}>
          <kbd>N</kbd> {m.pennyPanelNext()}
        </button>
      ) : null}
      {undoable ? (
        <button type="button" className="fm-penny-tree-topkey" data-penny-undo="" onClick={undo}>
          <kbd>U</kbd> {m.pennyPanelUndoLast()}
        </button>
      ) : null}
      {tree.top ? (
        <button
          type="button"
          className="fm-penny-tree-topkey"
          data-penny-feels-off=""
          aria-pressed={whatIsOff.asking}
          onClick={askOff}
        >
          <kbd>F</kbd> {m.pennyPanelOffKey()}
        </button>
      ) : null}
      {tree.top ? (
        <span data-penny-waiting={waiting}>{m.pennyPanelWaitForYou({ count: waiting })}</span>
      ) : null}
      {lost > 0 ? (
        <span className="fm-penny-tree-refused" data-penny-unshown={lost}>
          {m.pennyPanelUnshown({ count: lost })}
        </span>
      ) : null}
      {refused ? (
        <span className="fm-penny-tree-refused" role="status">
          {m.pennyPanelNotSaved()}
        </span>
      ) : null}
    </div>
  );

  const list = (
    <div
      className="fm-penny-tree-rows fm-penny-tree-list"
      data-penny-list=""
      ref={rowsRef}
      role="listbox"
      tabIndex={0}
      aria-label={m.pennyPanelTitle()}
      aria-activedescendant={slot ? rowDomId(slot.id) : undefined}
    >
      {slots.map((entry) => {
        const count = entry.world
          ? order.filter((choice) => worldOf(tree, choice.row)?.id === entry.id).length
          : 0;
        return (
          // biome-ignore lint/a11y/useKeyWithClickEvents: the card's own keys move and open it
          <div
            key={entry.id}
            id={rowDomId(entry.id)}
            className="fm-penny-tree-row"
            role="option"
            tabIndex={-1}
            aria-selected={entry.id === slot?.id}
            data-penny-slot={entry.id}
            data-review={entry.world?.review}
            data-selected={entry.id === slot?.id ? "" : undefined}
            onClick={() => choose(entry)}
          >
            <span className="fm-penny-tree-owner" data-penny-owner="">
              {ownerOf(entry)}
            </span>
            <span className="fm-penny-tree-what">
              <span className="fm-penny-tree-title" data-penny-title="">
                {entry.world?.title ?? m.pennyPanelNewIdea()}
              </span>
              {count > 0 ? (
                <span className="fm-penny-tree-source" data-penny-count={count} data-kind="note">
                  {m.pennyPanelToTriage({ count })}
                </span>
              ) : null}
            </span>
          </div>
        );
      })}
    </div>
  );

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the card's keys are heard from wherever its focus is
    <div
      className="fm-penny-tree"
      data-penny-tree=""
      data-empty={focusRow || listing ? undefined : ""}
      data-touch={touch ? "" : undefined}
      onKeyDown={onKey}
      onFocus={(event) => {
        held.current = event.target;
      }}
      style={{ "--penny-level-chars": LEVEL_CHARS() } as CSSProperties}
    >
      <style>{styles}</style>
      {topLine}
      {answersOff ? (
        <OffRows
          tree={tree}
          whatIsOff={whatIsOff}
          selected={leaf}
          rows={rowsRef}
          choose={openLeaf}
        />
      ) : listing ? (
        list
      ) : focusRow ? (
        <>
          {crumbs.length > 0 ? (
            <nav className="fm-penny-tree-crumbs" aria-label={m.pennyPanelCrumbs()}>
              {crumbs.map((row) => (
                <button
                  type="button"
                  key={row.id}
                  data-penny-crumb={row.id}
                  aria-current={row.id === focusRow.id ? "location" : undefined}
                  aria-label={`${LEVEL_WORDS[row.level]()}: ${row.title}`}
                  title={row.title}
                  onClick={() => upTo(row.id)}
                >
                  {LEVEL_WORDS[row.level]()}
                </button>
              ))}
            </nav>
          ) : null}
          {/* biome-ignore lint/a11y/useKeyWithClickEvents: the tree's own keys select it */}
          <div
            id={rowDomId(focusRow.id)}
            className="fm-penny-tree-head"
            role="treeitem"
            tabIndex={-1}
            aria-level={1}
            aria-selected={onTop}
            data-penny-focus={focusRow.id}
            data-review={focusRow.review}
            data-cut={focusRow.cut === "cut" ? "" : undefined}
            data-selected={onTop ? "" : undefined}
            onClick={() => {
              show({ ...here(), sel: focusRow.id });
              rowsRef.current?.focus();
            }}
          >
            <span className="fm-penny-tree-level">{LEVEL_WORDS[focusRow.level]()}</span>
            <span data-penny-title="">{focusRow.title}</span>
            {headNote ? (
              <span className="fm-penny-tree-source" data-penny-source="" data-kind="note">
                {headNote}
              </span>
            ) : null}
            {badgesOf(focusRow)}
          </div>
          {cardOf(focusRow)}
          <div className="fm-penny-tree-steps">
            {STEPS.map(({ id, word }, index) => {
              const locked = index === STEPS.length - 1 && !automateOpen(steps);
              return (
                <button
                  type="button"
                  key={id}
                  className="fm-penny-tree-step"
                  data-penny-step={index}
                  data-on={steps[index] ? "" : undefined}
                  data-locked={locked ? "" : undefined}
                  aria-pressed={steps[index] === true}
                  aria-disabled={locked || undefined}
                  title={locked ? m.pennyPanelAfterSteps() : undefined}
                  onClick={() => pressStep(index)}
                >
                  {index + 1} {word()}
                </button>
              );
            })}
          </div>
          {meter ? (
            <div
              className="fm-penny-tree-meter"
              data-penny-meter={`${meter.back}/${meter.cut}`}
              data-warn={meter.warn ? "" : undefined}
            >
              <span>
                {m.pennyPanelAddedBack({ back: String(meter.back), cut: String(meter.cut) })}
              </span>
              <span className="fm-penny-tree-bar" data-penny-track="" aria-hidden="true">
                <span style={{ inlineSize: `${Math.min(meter.percent, 100)}%` }} />
                <i />
              </span>
              <span>
                {meter.warn
                  ? m.pennyPanelCutMore({ percent: String(meter.percent) })
                  : m.pennyPanelPercent({ percent: String(meter.percent) })}
              </span>
            </div>
          ) : null}
          <div
            className="fm-penny-tree-rows"
            data-penny-rows=""
            ref={rowsRef}
            role="tree"
            tabIndex={0}
            aria-label={m.pennyPanelTitle()}
            aria-owns={rowDomId(focusRow.id)}
            aria-activedescendant={selId ? rowDomId(selId) : undefined}
          >
            {lines.map(({ row, depth }) => {
              const kids = tree.kids(row.id).length > 0;
              const rowOpen = isOpen(row, flipped);
              const from = provenance(row, tasks.get(row.task ?? ""));
              return (
                <div key={row.id}>
                  {/* biome-ignore lint/a11y/useKeyWithClickEvents: the tree's own keys move and focus rows */}
                  <div
                    id={rowDomId(row.id)}
                    className="fm-penny-tree-row"
                    role="treeitem"
                    tabIndex={-1}
                    aria-level={depth + 2}
                    aria-selected={row.id === selId}
                    aria-expanded={kids ? rowOpen : undefined}
                    data-penny-row={row.id}
                    data-review={row.review}
                    data-cut={row.cut === "cut" ? "" : undefined}
                    data-selected={row.id === selId ? "" : undefined}
                    style={{ marginInlineStart: depth * 14 }}
                    onClick={(event) => {
                      const onMark = (event.target as Element).closest("[data-penny-mark]");
                      const chosen = { ...here(), sel: row.id };
                      if (onMark && kids) show(setOpenRow(row, !rowOpen, chosen));
                      else if (row.id === selId && kids) focusOn(row.id);
                      else show(chosen);
                      if (rowsRef.current) rowsRef.current.focus();
                    }}
                  >
                    <span
                      className="fm-penny-tree-twisty"
                      data-penny-mark={kids ? "" : undefined}
                      aria-hidden="true"
                    >
                      {kids ? <i data-open={rowOpen ? "" : undefined}>{"\u203a"}</i> : null}
                    </span>
                    <span className="fm-penny-tree-level" data-penny-level={row.level}>
                      {LEVEL_WORDS[row.level]()}
                    </span>
                    <span className="fm-penny-tree-what">
                      <span className="fm-penny-tree-title" data-penny-title="">
                        {row.title}
                      </span>
                      {from ? (
                        <span
                          className="fm-penny-tree-source"
                          data-penny-source=""
                          data-kind={from.kind}
                        >
                          {from.text}
                        </span>
                      ) : null}
                    </span>
                    {badgesOf(row)}
                  </div>
                  {cardOf(row)}
                </div>
              );
            })}
          </div>
          {selRow && (reason || replaced.length > 0 || taskPress || !selCut || (touch && canCut)) ? (
            <div className="fm-penny-tree-options" data-penny-options="" ref={stripRef}>
              {reason ? (
                <div className="fm-penny-tree-reason" data-penny-reason="">
                  {reason.from}
                  {reason.from && reason.missing ? " · " : null}
                  {reason.missing ? <span>{m.pennyPanelWhyMissing()}</span> : null}
                </div>
              ) : null}
              {replaced.map((words) => (
                <div key={words} className="fm-penny-tree-reason" data-penny-words="">
                  {m.pennyPanelBefore({ words })}
                </div>
              ))}
              {taskPress ? (
                <button
                  type="button"
                  className={`fm-penny-tree-option${touch ? " fm-penny-tree-act" : ""}`}
                  data-penny-task=""
                  aria-keyshortcuts="T"
                  aria-disabled={!taskReady || undefined}
                  onClick={toTask}
                >
                  {touch ? null : <kbd>T</kbd>}
                  <span>{taskPress}</span>
                </button>
              ) : null}
              {touch && canCut ? (
                <button
                  type="button"
                  className="fm-penny-tree-option fm-penny-tree-act"
                  data-penny-cut=""
                  onClick={cut}
                >
                  {selCut ? m.pennyPanelAddBack() : m.pennyPanelCut()}
                </button>
              ) : null}
              {touch && !selCut ? (
                <button
                  type="button"
                  className="fm-penny-tree-option fm-penny-tree-act"
                  data-penny-review=""
                  data-on={selRow.review === "reviewed" ? "" : undefined}
                  aria-disabled={selRow.review === "reviewed" || undefined}
                  onClick={review}
                >
                  {m.pennyPanelReviewed()}
                </button>
              ) : null}
              {selCut ? null : options.length > 0 ? (
                options.map((option, index) => (
                  <button
                    type="button"
                    key={option}
                    className="fm-penny-tree-option"
                    data-penny-option={index}
                    aria-keyshortcuts={String(index + 1)}
                    onClick={() => pick(index)}
                  >
                    <kbd>{index + 1}</kbd>
                    <span>{option}</span>
                  </button>
                ))
              ) : (
                <button
                  type="button"
                  className="fm-penny-tree-option fm-penny-tree-act"
                  data-penny-ask=""
                  onClick={askOptions}
                >
                  <span>{m.pennyPanelAskFirstMate()}</span>
                </button>
              )}
            </div>
          ) : null}
        </>
      ) : null}
      <div className="fm-penny-tree-say">
        <Input
          id={SAY_ID}
          value={idea}
          placeholder={asks}
          aria-label={asks}
          maxLength={whatIsOff.asking ? SAID_MAX : TYPED_TITLE_MAX}
          onChange={(event) => setIdea(event.target.value)}
          onSend={say}
          style={{ blockSize: 36, borderRadius: "var(--radius-pill)", paddingBlock: 0 }}
        />
      </div>
    </div>
  );
}
