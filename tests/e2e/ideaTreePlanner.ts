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
import { ROW_PREFIX, rowOf } from "../../resources/runbooks/penny-tree/panel/model";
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
import { drawsRing, ideaField, OPEN_IDEA_TREE, rows, tree, treeCard } from "./ideaTree";
import type { LaunchedApp } from "./launch";
import { resizeWindow } from "./layout";
import { MOCK_MODEL_ID, MOCK_PROVIDER_ID } from "./mockModels";
import { regionShot } from "./pictures";
import { seedProject } from "./projectSeed";
import { promptInput } from "./prompt";
import { shownEntry } from "./stack";
import { BOARD_OPTIONS, CHOICES, PLANNER, PLANNER_OUTLINE } from "./weekPlanner";
import { focusOn, pressKey, runFromSearch } from "./windowKeys";

/**
 * The week planner's tree for small shops, which the idea tree's journeys
 * read (docs/idea-tree.md): its fixture, written before the app starts, and
 * the card opened on it.
 */

/** Tall enough that a choice card opens under its row with the rows above it still whole. */
export const WINDOW = { width: 1280, height: 900 };

export const MERGE_TASK = "task-week-board";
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
 * whose merge card waits for the captain, and `projects` adds a project of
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
      new CardStore(db).upsert(mergeCard());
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

/** A picture of the whole card for the change's story, taken only where a task keeps evidence. */
export async function picture(page: Page, name: string): Promise<void> {
  const evidence = evidenceDir();
  if (evidence) await regionShot(shownEntry(page), join(evidence, `idea-tree-${name}.png`));
}

/** Waits until the card's rows, or its idea field while the tree is empty, hold the keyboard. */
const untilTreeHoldsKeys = (page: Page) =>
  expect
    .poll(() => tree(page).evaluate((root) => root.contains(root.ownerDocument.activeElement)))
    .toBe(true);

/**
 * Hands the keyboard from the card to the message box and back, and checks the ring. The launch emulates
 * the window's focus in a card's page (`emulateFocusInFrames`). When that lands after the window gave the
 * page its focus, Chromium says the page has focus but matches no `:focus` in it, so the selected row
 * draws no ring until focus leaves the page and returns. A person's window has real focus, never this.
 */
export async function handKeysBack(page: Page): Promise<void> {
  const hasRows = (await rows(page).count()) > 0;
  await focusOn(promptInput(page));
  await focusOn(hasRows ? rows(page) : ideaField(page));
  if (hasRows) await expect.poll(() => drawsRing(page)).toBe(true);
}

export async function openTree(launched: LaunchedApp): Promise<void> {
  await resizeWindow(launched.app, launched.page, WINDOW);
  await runFromSearch(launched.app, launched.page, OPEN_IDEA_TREE);
  await expect(treeCard(launched.page)).toBeVisible();
  // Playwright's first key once a card's page holds the focus takes the focus back to the window for a
  // moment, and on Linux the key can then miss the rows. A person's window has its focus already, so a
  // Shift, which the tree has no use for, takes that turn.
  await untilTreeHoldsKeys(launched.page);
  await handKeysBack(launched.page);
  await launched.page.keyboard.press("Shift");
  await untilTreeHoldsKeys(launched.page);
}

/** Five options near the most an option may be, 80 characters, which a phone draws on two lines or more. */
export const LONG_OPTIONS = [
  "Show the whole week in one column a day, with each shift as tall as it is long",
  "Keep the last week the tablet loaded, so the shop can read it with no connection",
  "Turn the screen with the tablet, and keep the day you were reading in the middle",
  "Make every shift big enough to press with a floury thumb, at forty four pixels",
  "Dim the screen after ten minutes on the counter, and wake it when touched again",
];
