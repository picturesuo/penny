import * as m from "@shared/i18n/messages.generated";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { layoutOf, NO_LAYOUT, type Spot, spotOf, stepFrom } from "../../../../../penny/tree/layout";
import {
  addAct,
  answerAct,
  type Choice,
  canBecomeTask,
  changedFields,
  changesWith,
  childLevel,
  cutToggled,
  editAct,
  firstOrder,
  HIDDEN_KEY,
  lastWorld,
  leavesOf,
  nextChoice,
  type Project,
  pathTo,
  type Row,
  ranked,
  SAID_MAX,
  type Slot,
  slotsOf,
  stepsAfterPress,
  stepsOf,
  TOP_KEY,
  type Tree,
  TYPED_TITLE_MAX,
  takeBack,
  treeOf,
  uncutFrom,
  under,
  undoAct,
  unshown,
  VIEW_KEY,
  worldOf,
} from "../../../../../penny/tree/model";
import { mainMessageRefusal } from "../../app/composer";
import { useShellStore } from "../../app/store";
import { openTask } from "../../plugins/point/openTask";
import { treeHold } from "./hold";
import { useWhatIsOff } from "./off";
import { followRead, treeStore } from "./reach";
import { useSaved } from "./saved";
import { type LinkedTask, useLinkedTasks } from "./tasks";

/** What the window shows: the tree whole, one leaf opened, or one of three short lists beside the tree. */
export type Mode = "whole" | "leaf" | "found" | "cut" | "trees";

/** One line of a list beside the tree. */
export type Item = { id: string; title: string; small?: string; press: () => void };

/** What the last press changed, until the person moves on. */
type Done = { row: string; count: number };

export type LeafState = "built" | "doing" | "open";

/** The digits that pick a line of a list. */
const DIGITS = 9;

const newId = () => crypto.randomUUID().slice(0, 8);

/** The row a branch opens as the whole tree: one with something under it, in the tree shown; else the tree itself. */
function focusIn(tree: Tree, id: string | null): Row | null {
  const row = id ? uncutFrom(tree, id) : null;
  for (const above of row ? pathTo(tree, row.id).reverse() : [])
    if (tree.kids(above.id).some((kid) => kid.cut !== "cut")) {
      return worldOf(tree, above.id)?.id === tree.top?.id ? above : tree.top;
    }
  return tree.top;
}

/** Where going out from a branch leads: a row with only one under it draws the same tree, so it is passed by. */
function outFrom(tree: Tree, from: Row): Row | null {
  let up = from.parent ? tree.byId.get(from.parent) : undefined;
  while (up?.parent && tree.kids(up.id).filter((kid) => kid.cut !== "cut").length < 2)
    up = tree.byId.get(up.parent);
  return up ?? null;
}

function useHidden(): boolean {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const read = () =>
      void treeStore.get(HIDDEN_KEY).then(
        (value) => setHidden(value === true),
        () => {},
      );
    read();
    return treeStore.subscribe((key) => {
      if (key === HIDDEN_KEY) read();
    });
  }, []);
  return hidden;
}

function useProjects(): Project[] {
  const [projects, setProjects] = useState<Project[]>([]);
  useEffect(
    () =>
      followRead("tasks.board", { closed: false }, (board) => {
        // Scratch, the one with no repository, holds loose tasks and is no project of its own.
        const next = board.projects
          .filter((project) => project.repo !== null)
          .map(({ id, name, archived }) => ({ id, name, archived }));
        // The board is pushed on every task's change; the window draws again only for a project's.
        setProjects((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
      }),
    [],
  );
  return projects;
}

/** The idea tree's window as state and presses, apart from how it is drawn (docs/idea-tree.md, "The window"). */
export function useIdeaTree(away: boolean) {
  const { saved, refused, change } = useSaved(treeStore);
  const hidden = useHidden();
  const projects = useProjects();
  const tasks = useLinkedTasks(saved?.rows);
  const [mode, setMode] = useState<Mode>("whole");
  /** The leaf opened, or the line selected in a list. */
  const [at, setAt] = useState<string | null>(null);
  /** The branch drawn as the whole tree; undefined until the person opens one, when the saved place stands. */
  const [branch, setBranch] = useState<string | null | undefined>(undefined);
  /** The World row of the tree shown, once the person picked one here. */
  const [world, setWorld] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [choiceId, setChoiceId] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [words, setWords] = useState("");
  const [cameFrom, setCameFrom] = useState<Mode>("whole");

  const tree = useMemo(
    () => treeOf(saved?.rows ?? [], world ?? saved?.top ?? null),
    [saved, world],
  );
  const wanted = branch === undefined ? (saved?.view.focus ?? null) : branch;
  const focus = useMemo(() => focusIn(tree, wanted), [tree, wanted]);
  const layout = useMemo(() => (focus ? layoutOf(tree, focus) : NO_LAYOUT), [tree, focus]);
  const whatIsOff = useWhatIsOff(tree);
  const { found } = whatIsOff;
  const slots = useMemo(() => slotsOf(tree, projects), [tree, projects]);
  // A choice whose row is gone has nowhere to hang, so it is not counted.
  const order = useMemo(
    () => ranked((saved?.choices ?? []).filter((choice) => tree.byId.has(choice.row))),
    [saved, tree],
  );
  const branchOpen = focus !== null && focus.id !== tree.top?.id && outFrom(tree, focus) !== null;
  // At rest the whole tree asks its own first choice; a branch opened, or another tree's choice, waits for N.
  const choice =
    order.find((entry) => entry.id === choiceId) ??
    (branchOpen
      ? null
      : (order.find((entry) => worldOf(tree, entry.row)?.id === tree.top?.id) ?? null));
  const undoable = useMemo(
    () => (saved ? takeBack(tree, saved.choices, saved.presses) : null),
    [saved, tree],
  );
  const cutRows = useMemo(
    () =>
      focus
        ? under(tree, focus.id).filter(
            (row) =>
              row.cut === "cut" &&
              !pathTo(tree, row.id)
                .slice(0, -1)
                .some((up) => up.cut === "cut"),
          )
        : [],
    [tree, focus],
  );

  const stateOf = useCallback(
    (row: Row): LeafState => {
      const task = row.task ? tasks.get(row.task) : undefined;
      if (row.review === "changed" || task?.state === "runs") return "doing";
      return task?.state === "done" ? "built" : "open";
    },
    [tasks],
  );
  const builtUnder = (id: string) =>
    leavesOf(tree, id).filter((leaf) => stateOf(leaf) === "built").length;

  /** The leaf opened, which the tree may have lost to another window since. */
  const leaf = mode === "leaf" && at ? (tree.byId.get(at) ?? null) : null;
  const drawn = (id: string | null) => layout.spots.find((spot) => spot.row.id === id) ?? null;
  const pointed = mode === "whole" ? (drawn(hover) ?? drawn(sel)) : null;

  // --- moving about ---------------------------------------------------------

  const go = (next: Mode, id: string | null = null) => {
    setMode(next);
    setAt(id);
    setHover(null);
    setDone(null);
    setWords("");
    if (next !== "leaf") setCameFrom("whole");
    if (next !== "found" && next !== "leaf") whatIsOff.clear();
  };

  /** Shows the tree a row is in, and the branch it is drawn in. */
  const reveal = (row: Row) => {
    const top = worldOf(tree, row.id);
    if (top && top.id !== tree.top?.id) {
      setWorld(top.id);
      setBranch(top.id);
    } else if (!spotOf(tree, layout, row.id)) setBranch(top?.id ?? null);
    setSel(row.id);
  };

  const openLeaf = (row: Row, from: Mode = "whole") => {
    reveal(row);
    go("leaf", row.id);
    setCameFrom(from);
  };

  /** A branch opens as the whole tree; a leaf, or a row on the trunk, opens on its own. */
  const press = (spot: Spot) => {
    const { row } = spot;
    const holds = tree.kids(row.id).some((kid) => kid.cut !== "cut");
    if (!holds || spot.depth === 0) return openLeaf(row);
    go("whole");
    setBranch(row.id);
    setSel(null);
  };

  /** Escape: one step back, or false where there is none, which leaves the key to the app. */
  const back = (): boolean => {
    if (mode === "leaf" && cameFrom === "found" && found.length > 0) {
      go("found", at);
      return true;
    }
    if (mode !== "whole" || done || sel || words) {
      go("whole");
      setSel(null);
      return true;
    }
    const out = focus && outFrom(tree, focus);
    if (!out) return false;
    setBranch(out.id);
    return true;
  };

  const point = (spot: Spot | null) => {
    if (mode === "whole" && !done) setHover(spot?.row.id ?? null);
  };

  const step = (key: Parameters<typeof stepFrom>[2]) => {
    const next = stepFrom(layout, sel ? (spotOf(tree, layout, sel)?.row.id ?? null) : null, key);
    go("whole");
    setSel(next?.row.id ?? null);
  };

  // --- what a press writes --------------------------------------------------

  /** A press that edits a row; one that changes nothing is no press to take back. */
  const edit = (row: Row) => {
    const before = tree.byId.get(row.id);
    const changed = before && changedFields(before, row);
    if (changed) void change(editAct({ row: row.id, ...changed }));
  };

  const settled = (row: string, from: string, own = 1) => {
    go("whole");
    setSel(null);
    setDone({ row, count: own + changesWith(tree, from).length });
  };

  const addUnder = (parent: Row, title: string, mark: "picked" | "said") => {
    const row: Row = {
      id: newId(),
      parent: parent.id,
      order: firstOrder(tree, parent.id),
      level: childLevel(parent.level),
      title,
      review: mark === "picked" ? "reviewed" : "unreviewed",
      mark,
    };
    settled(row.id, parent.id);
    return change(addAct(row), row);
  };

  const answer = (picked: Choice, state: "kept" | "reversed") => {
    void change(answerAct(picked.id, state, Date.now()));
    setChoiceId(null);
    if (state === "reversed") settled(picked.row, picked.row);
    else {
      go("whole");
      setSel(null);
    }
  };

  const cut = (row: Row) => {
    // A World row is its tree, so only one the first mate cut changes here.
    if (row.parent === null && row.cut !== "cut") return;
    edit(cutToggled(row));
    if (row.cut === "cut") return;
    // A row opened as the whole tree is cut from the tree above it.
    if (focus && pathTo(tree, focus.id).some((up) => up.id === row.id)) setBranch(row.parent);
    settled(row.id, row.id, leavesOf(tree, row.id).length);
  };

  const review = (row: Row) => {
    const { before: _before, ...rest } = row;
    edit({ ...rest, review: "reviewed" });
  };

  const pressStep = (row: Row, index: number) => {
    const { steps: _steps, ...rest } = row;
    const steps = stepsAfterPress(stepsOf(row), index);
    edit(steps.some(Boolean) ? { ...rest, steps } : rest);
  };

  const linkOf = (row: Row): LinkedTask | undefined => (row.task ? tasks.get(row.task) : undefined);
  const canAsk = (row: Row) => canBecomeTask(row, linkOf(row)?.state);
  const toTask = (row: Row) => {
    const linked = linkOf(row);
    if (canAsk(row)) {
      const { task: _dropped, ...rest } = row;
      edit({ ...rest, asked: Date.now() });
    } else if (linked) void openTask({ taskId: linked.id }).catch(() => {});
  };

  const askOptions = (row: Row) => {
    const shell = useShellStore.getState();
    if (mainMessageRefusal(shell) === null)
      shell.beginDraft(m.pennyTreeAskOptions({ title: row.title }));
  };

  const undo = () => {
    if (!undoable || !saved) return;
    const { row, gone, choice: again } = undoable;
    const last = saved.presses.at(-1);
    void change(undoAct(last));
    go("whole");
    setSel(null);
    if (again) setChoiceId(again.id);
    if (gone && gone.parent === null) {
      setWorld(last?.top ?? null);
      setBranch(null);
    } else if (row ?? gone) reveal((row ?? tree.byId.get(gone?.parent ?? "") ?? gone) as Row);
    // The choice is what waits again, so it is read rather than its row.
    if (again) setSel(null);
  };

  // --- the lists beside the tree --------------------------------------------

  const openSlot = (slot: Slot) => {
    if (!slot.world) return setAt(slot.id);
    go("whole");
    setWorld(slot.world.id);
    setBranch(slot.world.id);
    setSel(null);
  };

  const slotName = (slot: Slot) => slot.project?.name ?? m.pennyTreeNoProject();
  const items: Item[] =
    mode === "found"
      ? found.map((row) => ({
          id: row.id,
          title: row.title,
          press: () => openLeaf(row, "found"),
        }))
      : mode === "cut"
        ? cutRows.map((row) => ({
            id: row.id,
            title: row.title,
            small: m.pennyTreeAddBack(),
            press: () => cut(row),
          }))
        : mode === "trees"
          ? slots.map((slot) => ({
              id: slot.id,
              title: slot.world?.title ?? m.pennyTreeNewIdea(),
              small: slotName(slot),
              press: () => openSlot(slot),
            }))
          : [];
  const item = items.find((entry) => entry.id === at) ?? items[0] ?? null;

  const walk = (by: number) => {
    const next = items[Math.max(0, Math.min(items.length - 1, items.indexOf(item as Item) + by))];
    if (next) setAt(next.id);
  };

  /** The slot whose idea the field takes; null while it takes something else. */
  const emptySlot =
    mode === "trees" ? (slots.find((slot) => slot.id === item?.id && !slot.world) ?? null) : null;

  const start = (title: string, project: Project | null) => {
    const id = newId();
    const row: Row = {
      id,
      parent: null,
      order: lastWorld(tree),
      level: "world",
      title,
      review: "unreviewed",
      mark: "said",
      ...(project ? { project: project.id } : {}),
    };
    go("whole");
    setWorld(id);
    setBranch(id);
    setSel(null);
    return change(addAct(row), row);
  };

  const send = () => {
    const text = words.trim();
    if (!text) return;
    const title = text.slice(0, TYPED_TITLE_MAX);
    const parent = leaf && uncutFrom(tree, leaf.id);
    if (!parent && mode !== "trees") {
      setMode("found");
      setAt(null);
      setSel(null);
      setDone(null);
      setWords("");
      whatIsOff.say(text.slice(0, SAID_MAX));
      return;
    }
    const kept = parent
      ? addUnder(parent, title, "said")
      : start(title, emptySlot?.project ?? null);
    void kept.then((stays) => {
      if (stays) return;
      // Refused by the store: the words go back where they were typed, unless new ones are there.
      setDone(null);
      setMode(mode);
      setAt(at);
      setWords((now) => now || words);
    });
  };

  // --- picks: what the digits do, which is always what is drawn -------------

  const options = leaf?.cut === "cut" ? [] : (leaf?.options ?? []);
  const leafChoice = leaf ? (order.find((entry) => entry.row === leaf.id) ?? null) : null;
  const resting = mode === "whole" && !pointed && !done;
  const asked = leafChoice ?? (resting ? choice : null);
  const picks: Item[] = asked
    ? [
        { id: "keep", title: m.pennyTreeKeep(), press: () => answer(asked, "kept") },
        { id: "reverse", title: m.pennyTreeReverse(), press: () => answer(asked, "reversed") },
      ]
    : leaf
      ? options.map((title) => {
          const there = tree.kids(leaf.id).find((kid) => kid.title === title);
          return {
            id: title,
            title,
            press: () => {
              if (there) openLeaf(there);
              else void addUnder(leaf, title, "picked");
            },
          };
        })
      : items.slice(0, DIGITS);

  const next = () => {
    const after = nextChoice(order, resting ? (choice?.id ?? null) : null);
    const row = after && tree.byId.get(after.row);
    if (!after || !row) return;
    go("whole");
    reveal(row);
    setSel(null);
    setChoiceId(after.id);
  };

  // --- what follows the store -----------------------------------------------

  // The place is saved a moment after it settles, so holding an arrow key writes once. The first
  // mate reads the selected row from it.
  const topId = tree.top?.id ?? null;
  const focusId = focus?.id ?? null;
  const selected = leaf?.id ?? sel;
  const touched = branch !== undefined || sel !== null || mode === "leaf";
  // biome-ignore lint/correctness/useExhaustiveDependencies: follows the place alone, never what the store holds
  useEffect(() => {
    if (!touched || !focusId) return;
    const timer = setTimeout(() => {
      const flipped = saved?.view.flipped ?? [];
      void treeStore.set(VIEW_KEY, { focus: focusId, sel: selected, flipped }).catch(() => {});
      if (topId && topId !== saved?.top) void treeStore.set(TOP_KEY, topId).catch(() => {});
    }, 300);
    return () => clearTimeout(timer);
  }, [touched, focusId, selected, topId]);

  // The leaves found can be in another tree than the one shown.
  const first = mode === "found" ? found[0]?.id : undefined;
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per answer
  useLayoutEffect(() => {
    if (!first) return;
    const top = worldOf(tree, first);
    if (top && top.id !== tree.top?.id) setWorld(top.id);
    setBranch(top?.id ?? null);
    setSel(null);
  }, [first]);

  const growing = useGrowth(saved ? tree : null, away || hidden, world, setWorld);

  const lost = saved ? unshown(saved, tree) : 0;
  const doneRow = done ? tree.byId.get(done.row) : undefined;
  const lit =
    mode === "found" ? found : leaf ? [leaf] : doneRow ? [doneRow] : pointed ? [pointed.row] : [];
  const ties = leaf ? changesWith(tree, leaf.id) : [];

  return {
    // Rows with no World row that can be read are still counted, never taken for no tree at all.
    ready: saved !== null && !hidden && (tree.top !== null || lost > 0),
    mode,
    tree,
    focus,
    layout,
    whatIsOff,
    order,
    asked,
    leaf,
    pointed,
    done,
    lit,
    ties,
    sel: mode === "whole" ? (sel ? (spotOf(tree, layout, sel)?.row.id ?? null) : null) : null,
    items,
    item,
    picks,
    cutRows,
    growing,
    canUndo: undoable !== null,
    canGoOut: branchOpen,
    lost,
    refused,
    words,
    setWords,
    emptySlot,
    /** Opens a branch's own row, for its reason, its options and what can be done with it. */
    openRow: (row: Row) => openLeaf(row),
    project: slots.find((slot) => slot.world?.id === topId)?.project ?? null,
    stateOf,
    builtUnder,
    linkOf,
    canAsk,
    press,
    point,
    step,
    walk,
    back,
    next,
    undo,
    cut,
    review,
    pressStep,
    toTask,
    askOptions,
    send,
    list: (which: "cut" | "trees") =>
      go(mode === which ? "whole" : which, which === "trees" ? topId : null),
    whole: () => {
      go("whole");
      setSel(null);
      setBranch(tree.top?.id ?? null);
    },
  };
}

export type IdeaTree = ReturnType<typeof useIdeaTree>;

/** How long the last branches take to draw, after which nothing about the tree moves again. */
const GROWN_AFTER = 3_200;

/**
 * Whether the tree is growing: true from the first time this window sees a
 * tree made after it opened, until its last rows are drawn. A tree that was
 * there already draws at once.
 */
function useGrowth(
  tree: Tree | null,
  away: boolean,
  picked: string | null,
  show: (world: string) => void,
): boolean {
  const known = useRef<Set<string> | null>(null);
  const shown = useRef<string | null>(null);
  const [growing, setGrowing] = useState<string | null>(null);
  const rows = growing && tree ? under(tree, growing).length : 0;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the setter is the caller's own state's
  useLayoutEffect(() => {
    if (!tree) return;
    const seen = known.current;
    if (!seen) {
      known.current = new Set(tree.worlds.map((world) => world.id));
      shown.current = tree.top?.id ?? null;
      return;
    }
    if (away) return;
    const made = tree.worlds.filter((world) => !seen.has(world.id));
    for (const world of made) seen.add(world.id);
    const newest = made.at(-1);
    const before = shown.current;
    shown.current = tree.top?.id ?? null;
    // One the person typed here is shown already, and is one row, with nothing to grow yet.
    if (!newest || newest.id === picked) return;
    // While the keyboard is in the tree, the tree under it stays when the first mate starts another.
    if (before && treeHold.on()) return show(before);
    show(newest.id);
    setGrowing(newest.id);
  }, [tree, away]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: each row that arrives starts the wait again
  useEffect(() => {
    if (!growing) return;
    const timer = setTimeout(() => setGrowing(null), GROWN_AFTER);
    return () => clearTimeout(timer);
  }, [growing, rows]);
  return growing !== null;
}
