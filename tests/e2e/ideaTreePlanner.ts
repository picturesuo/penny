import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import {
  addRows,
  IDEA_TREE_PANEL,
  recordChoice,
  setRow,
  type TreeAnswer,
} from "../../penny/tree/ideaTree";
import { ROW_PREFIX, rowOf } from "../../penny/tree/model";
import {
  PersonalStore,
  PersonalStoreError,
  type StoreSlice,
} from "../../src/core/personal/personalStore";
import { CardStore } from "../../src/core/storage/cardStore";
import { openDatabase } from "../../src/core/storage/db";
import { seedTask } from "../../src/core/tasks/seedTask";
import { TaskService } from "../../src/core/tasks/taskService";
import { seedDelivery } from "../helpers/taskDelivery";
import { OPEN_IDEA_TREE, rows, tree, treeHoldsKeys } from "./ideaTree";
import type { LaunchedApp } from "./launch";
import { resizeWindow } from "./layout";
import { MOCK_MODEL_ID, MOCK_PROVIDER_ID } from "./mockModels";
import { regionShot } from "./pictures";
import { seedProject } from "./projectSeed";
import { BOARD_OPTIONS, CHOICES, PLANNER, PLANNER_OUTLINE } from "./weekPlanner";
import { pressKey, runFromSearch } from "./windowKeys";

/**
 * The week planner's tree for small shops, which the idea tree's journeys
 * read (docs/idea-tree.md): its fixture, written before the app starts, and
 * the window opened on it.
 */

export const WINDOW = { width: 1280, height: 900 };

export const MERGE_TASK = "task-week-board";
/** A card of the same task that was answered before the merge card came. */
export const PAST_CARD = "card-shift-rows";
const MERGE_TITLE = "The week board is ready to merge";

/** The rows under the World row as the first mate wrote them, top down. */
export const PLANNER_ROWS = [
  PLANNER.secret,
  PLANNER.who,
  PLANNER.week,
  PLANNER.board,
  PLANNER.drag,
  PLANNER.colour,
  PLANNER.print,
  ...PLANNER.cut,
  PLANNER.tablet,
];

function must(answer: TreeAnswer): void {
  if (!answer.ok) throw new Error(`The idea tree refused the fixture: ${answer.text}`);
}

/**
 * A merge the app asks the captain about on a card of its own. Typed through the store: a fixture that
 * imports `shared/cards` makes the journey chooser count each journey it serves as a reader of cards.
 */
export function mergeCard(): Parameters<CardStore["upsert"]>[0] {
  return {
    id: "card-week-board",
    taskId: MERGE_TASK,
    author: "crewmate",
    meta: "crewmate",
    priority: 30,
    title: MERGE_TITLE,
    body: "<h2>Why</h2><p>The week board draws a shift on the wrong day.</p>",
    status: "ready",
    createdAt: Date.now(),
    actions: [
      {
        id: "merge",
        label: "Merge the pull request",
        default: true,
        effect: { kind: "merge", after: "close" },
      },
      { id: "discard", label: "Discard", effect: { kind: "settle", mode: "discard" } },
    ],
  };
}

/**
 * The planner's tree, written before the app starts as the first mate writes
 * it: the outline, five options on the Week board row, and with `choices`
 * the three choices the crew made alone. `waitingMerge` adds a finished task
 * whose merge card waits for the captain after an answered one, and `projects` adds a project of
 * each name, none with a tree of its own. `finished` puts a Piece under the
 * Print view row whose task was done a month ago, past the task board's week,
 * and `dropped` one whose task was dropped.
 * `relies` has the tablet need rely on the Print view row, and that on the colours.
 * `longOptions` gives the tablet need options of the longest kind, and `full`
 * leaves the store no room for one more row.
 *
 * @journey-area src/core/personal/personalStore.ts
 */
export function seedPlanner(
  userDataDir: string,
  {
    choices = false,
    waitingMerge = false,
    projects = [],
    finished = false,
    dropped = false,
    relies = false,
    longOptions = false,
    full = false,
  }: {
    choices?: boolean;
    waitingMerge?: boolean;
    projects?: readonly string[];
    finished?: boolean;
    dropped?: boolean;
    relies?: boolean;
    longOptions?: boolean;
    full?: boolean;
  } = {},
): void {
  const db = openDatabase(userDataDir);
  try {
    const slice = new PersonalStore(db).forExtension(IDEA_TREE_PANEL);
    let made = 0;
    const newId = () => `p${++made}`;
    must(addRows(slice, undefined, PLANNER_OUTLINE, newId));
    const idOf = (title: string) => {
      const saved = slice
        .list(ROW_PREFIX)
        .map((entry) => rowOf(entry.key.slice(ROW_PREFIX.length), entry.value))
        .find((entry) => entry?.title === title);
      if (!saved) throw new Error(`The fixture has no row titled ${title}`);
      return saved.id;
    };
    must(setRow(slice, idOf(PLANNER.board), { options: [...BOARD_OPTIONS] }));
    if (longOptions) must(setRow(slice, idOf(PLANNER.tablet), { options: LONG_OPTIONS }));
    if (relies) {
      must(setRow(slice, idOf(PLANNER.print), { relies: [idOf(PLANNER.colour)] }));
      must(setRow(slice, idOf(PLANNER.tablet), { relies: [idOf(PLANNER.print)] }));
    }
    if (choices) {
      for (const { on, ...choice } of Object.values(CHOICES)) {
        must(
          recordChoice(slice, { row: idOf(on), kind: "ordinary", ...choice }, newId, Date.now()),
        );
      }
    }
    for (const [index, name] of projects.entries()) {
      const path = join(userDataDir, "projects", name);
      mkdirSync(path, { recursive: true });
      seedProject(db, { id: `repo-${name}`, name, path, addedAt: index + 1 });
    }
    if (finished) {
      const monthAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
      const tasks = new TaskService({ db, now: () => monthAgo });
      const { id, key } = seedTask(tasks, {
        id: "task-one-page",
        title: FINISHED_PIECE,
        status: "completed",
      });
      tasks.close(id, { status: "done", reason: "finished", actor: "host" });
      must(addRows(slice, idOf(PLANNER.print), `Piece: ${FINISHED_PIECE}`, newId));
      must(setRow(slice, idOf(FINISHED_PIECE), { task: key }));
    }
    if (dropped) {
      const tasks = new TaskService({ db });
      const { key } = seedTask(tasks, {
        id: "task-dropped-piece",
        title: DROPPED_PIECE,
        status: "cancelled",
      });
      must(addRows(slice, idOf(PLANNER.print), `Piece: ${DROPPED_PIECE}`, newId));
      must(setRow(slice, idOf(DROPPED_PIECE), { task: key }));
    }
    if (waitingMerge) {
      const tasks = new TaskService({ db });
      const worktreeDir = join(userDataDir, "worktrees", MERGE_TASK);
      mkdirSync(worktreeDir, { recursive: true });
      seedTask(tasks, {
        id: MERGE_TASK,
        title: "Fix the week board",
        status: "completed",
        worktreeDir,
        model: { provider: MOCK_PROVIDER_ID, id: MOCK_MODEL_ID },
      });
      seedDelivery(tasks, MERGE_TASK, {
        mode: "direct-pr",
        prNumber: 12,
        prUrl: "https://github.com/octo/weekplanner/pull/12",
        ci: "green",
      });
      const cards = new CardStore(db);
      cards.upsert({
        ...mergeCard(),
        id: PAST_CARD,
        title: "How a shift is saved",
        actions: [{ id: "keep", label: "Keep it" }],
      });
      cards.resolve(PAST_CARD, "keep");
      cards.upsert(mergeCard());
    }
    if (full) fillStore(slice);
  } finally {
    db.close();
  }
}

/**
 * Fills the tree's store to its cap with rows whose parent is gone, which are
 * kept and never drawn (docs/saved-data-compatibility.md, "The idea tree").
 */
function fillStore(slice: StoreSlice): void {
  const value = (text: string) => ({ parent: "gone", level: "part", title: "Old part", text });
  for (const size of [60_000, 1_000, 1]) {
    try {
      for (let at = 0; ; at++) {
        slice.set(`${ROW_PREFIX}old-${size}-${at}`, value("-".repeat(size)));
      }
    } catch (caught) {
      if (!(caught instanceof PersonalStoreError)) throw caught;
    }
  }
}

export const FINISHED_PIECE = "Fit a week on one page";
export const DROPPED_PIECE = "Print only the days that changed";

/** Gives a saved row a level this version does not know, as a newer version could, while the app is stopped. */
export function giveNewerLevel(userDataDir: string, title: string): void {
  const db = openDatabase(userDataDir);
  try {
    const slice = new PersonalStore(db).forExtension(IDEA_TREE_PANEL);
    const entry = slice
      .list(ROW_PREFIX)
      .find(({ key: at, value }) => rowOf(at.slice(ROW_PREFIX.length), value)?.title === title);
    if (!entry) throw new Error(`The fixture has no row titled ${title}`);
    slice.set(entry.key, { ...(entry.value as object), level: "theme" });
  } finally {
    db.close();
  }
}

export const key = (page: Page, name: string) => pressKey(rows(page), name);

/** Where a task keeps its evidence, on a run's first round alone. */
export const evidenceDir = () =>
  test.info().repeatEachIndex === 0 ? process.env.INFINITARY_TASK_EVIDENCE_DIR : undefined;

/** A picture of the tree window for the change's story, taken only where a task keeps evidence. */
export async function picture(page: Page, name: string): Promise<void> {
  const evidence = evidenceDir();
  if (!evidence) return;
  await regionShot(tree(page), join(evidence, `idea-tree-${name}.png`));
}

/** Brings the tree up by its command, with the keyboard in its rows. */
export async function openTree({ app, page }: LaunchedApp): Promise<void> {
  await resizeWindow(app, page, WINDOW);
  await runFromSearch(app, page, OPEN_IDEA_TREE);
  await expect(tree(page)).toBeVisible();
  await expect(page.locator("[data-command-search-backdrop]")).toHaveCount(0);
  await expect.poll(() => treeHoldsKeys(page)).toBe(true);
}

/** A tree past the size its leaves are each drawn at: every need holds the same parts, every part the same pieces, and one part none. */
const NEEDS = ["Plan the week", "Swap shifts", "Pay on time", "Hand over the shop"];
const PARTS = ["Phone screen", "Shop tablet", "Printed sheet", "Text message", "Web page"];
const PIECES = [
  "Show today first",
  "Show who is off",
  "Colour by person",
  "Warn on a gap",
  "Warn on a double shift",
  "Work with no connection",
  "Read out loud",
  "Large type",
];
const CUT = ["Gantt chart", "Team chat", "Budget report"];
export const GROVE = {
  needs: NEEDS.length,
  parts: PARTS.length,
  pieces: PIECES.length,
  lone: 1,
  cut: CUT.length,
};

export function seedGrove(userDataDir: string): void {
  const db = openDatabase(userDataDir);
  try {
    const slice = new PersonalStore(db).forExtension(IDEA_TREE_PANEL);
    let made = 0;
    const newId = () => `g${++made}`;
    must(
      addRows(
        slice,
        undefined,
        [`World: ${PLANNER.world}`, `  Secret: ${PLANNER.secret}`, `    Who: ${PLANNER.who}`].join(
          "\n",
        ),
        newId,
      ),
    );
    for (const need of NEEDS) {
      const parts = PARTS.map((part) =>
        [`  Part: ${part}`, ...PIECES.map((piece) => `    Piece: ${piece}`)].join("\n"),
      );
      must(addRows(slice, "g3", [`Need: ${need}`, ...parts].join("\n"), newId));
    }
    must(
      addRows(
        slice,
        "g3",
        [`Need: ${PLANNER.tablet}`, ...CUT.map((title) => `x Need: ${title}`)].join("\n"),
        newId,
      ),
    );
  } finally {
    db.close();
  }
}

/** Five options near the most an option may be, 80 characters, which a phone draws on two lines or more. */
export const LONG_OPTIONS = [
  "Show the whole week in one column a day, with each shift as tall as it is long",
  "Keep the last week the tablet loaded, so the shop can read it with no connection",
  "Turn the screen with the tablet, and keep the day you were reading in the middle",
  "Make every shift big enough to press with a floury thumb, at forty four pixels",
  "Dim the screen after ten minutes on the counter, and wake it when touched again",
];
