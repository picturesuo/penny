import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  addRows,
  IDEA_TREE_PANEL,
  recordChoice,
  setRow,
  type TreeAnswer,
} from "../../penny/tree/ideaTree";
import * as m from "../../resources/runbooks/penny-tree/panel/messages.generated";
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
import type { Card } from "../../src/shared/cards";
import german from "../../src/shared/i18n/messages/de/penny.json" with { type: "json" };
import { scratchDir } from "../helpers/scratchDirs";
import { seedDelivery } from "../helpers/taskDelivery";
import {
  askForOptions,
  badges,
  choiceCard,
  clickButton,
  crumbs,
  cutButton,
  cutOptions,
  cutTitles,
  drawsRing,
  everyRow,
  fillOver,
  focusHead,
  headBadges,
  holdKey,
  ideaField,
  keepButton,
  meter,
  meterTrack,
  OPEN_IDEA_TREE,
  openMark,
  optionStrip,
  options,
  pressAt,
  pressIn,
  railRow,
  reasonLine,
  replacedWords,
  reverseButton,
  reviewBar,
  reviewButton,
  row,
  rowBadges,
  rowLevel,
  rowSource,
  rows,
  rowsHoldKeys,
  rowTitle,
  savedTree,
  selectedRow,
  setCardSize,
  setTouchScreen,
  slotCount,
  slotWords,
  step,
  switchButton,
  taskButton,
  titles,
  tokenColor,
  tree,
  treeCard,
  treeList,
  treePanel,
  treeSlot,
  triageCount,
  undoLast,
  unshownCount,
  waitingCount,
} from "./ideaTree";
import { askFirstmate } from "./lastTurn";
import { type LaunchedApp, launchApp } from "./launch";
import { resizeWindow } from "./layout";
import { MOCK_MODEL_ID, MOCK_PROVIDER_ID } from "./mockModels";
import { heroShot, regionShot } from "./pictures";
import { seedProject } from "./projectSeed";
import { promptInput } from "./prompt";
import { recordCard } from "./rails";
import {
  BAKERY,
  BAKERY_PROMPT_MARKER,
  BOARD_OPTIONS,
  bakeryTree,
  CHOICES,
  IDEA_TREE_PROMPT_MARKER,
  ideaTree,
  MERGE_AS_CHOICE,
  MISSING_ROW,
  PIECE_TASK_GOAL,
  PLANNER,
  PLANNER_OUTLINE,
  pieceTask,
  TIDIED,
  TIDY_PROMPT_MARKER,
  TYPED_IDEA,
  TYPED_IDEA_PROMPT_MARKER,
  tidyWords,
  typedIdeaReason,
  WEEK_REASON,
} from "./scenarios/ideaTree";
import { shownEntry } from "./stack";
import {
  focusOn,
  pressKey,
  pressWindowKey,
  runFromSearch,
  typeInto,
  untilFocused,
} from "./windowKeys";

/**
 * The idea tree (docs/idea-tree.md; STRATEGY.md, "The idea tree"), in the
 * built app over the real panel store: the card's rows and what each says,
 * its keys, its touch controls, the five steps of a branch, the add-back
 * meter, options and typed ideas, the choices the crew made alone with Keep and Reverse, and
 * the first mate filling the open tree through its `idea_tree` tool.
 *
 * The tree is a week planner for small shops, written before the app starts
 * through the tool's own writers (`penny/tree/ideaTree.ts`), so each test
 * owns the tree it reads; the first test has the stand-in first mate write
 * it instead.
 */

/** #f2d45c and #b08a00, the yellow of a row whose ground changed (src/renderer/src/design/review.css). */
const YELLOW_DARK = "rgb(242, 212, 92)";
const YELLOW_LIGHT = "rgb(176, 138, 0)";

/** Two fills this far apart, of 255, are told apart at a glance. */
const SEEN = 12;

/** Tall enough that a choice card opens under its row with the rows above it still whole. */
const WINDOW = { width: 1280, height: 900 };

const MERGE_TASK = "task-week-board";
const MERGE_TITLE = "The week board is ready to merge";

/** The rows under the World row as the first mate wrote them, top down. */
const PLANNER_ROWS = [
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

/** A merge the app asks the captain about on a card of its own. */
function mergeCard(): Card {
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
 * `longOptions` gives the tablet need options of the longest kind, and `full`
 * leaves the store no room for one more row.
 */
function seedPlanner(
  userDataDir: string,
  {
    choices = false,
    waitingMerge = false,
    projects = [],
    finished = false,
    dropped = false,
    longOptions = false,
    full = false,
  }: {
    choices?: boolean;
    waitingMerge?: boolean;
    projects?: readonly string[];
    finished?: boolean;
    dropped?: boolean;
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
      const { id, key } = seedTask(tasks, {
        id: "task-dropped-piece",
        title: DROPPED_PIECE,
        status: "open",
      });
      tasks.close(id, { status: "dropped", reason: "cancelled", actor: "host" });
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

const FINISHED_PIECE = "Fit a week on one page";
const DROPPED_PIECE = "Print only the days that changed";

/** Gives a saved row a level this version does not know, as a newer version could, while the app is stopped. */
function giveNewerLevel(userDataDir: string, title: string): void {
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

const key = (page: Page, name: string) => pressKey(rows(page), name);

/** The World row of the saved tree a card opens on. */
const savedOpenTree = (userDataDir: string) => {
  const saved = savedTree(userDataDir);
  return saved.rows.find((entry) => entry.id === saved.top)?.title;
};

/** A row's review mark as the store holds it, by its title: what a restart will find. */
const savedReview = (userDataDir: string, title: string) =>
  savedTree(userDataDir).rows.find((saved) => saved.title === title)?.review;

async function expectBar(target: Locator, color: string): Promise<void> {
  await expect.poll(() => reviewBar(target)).toEqual({ color, width: "3px" });
}

/** Where a task keeps its evidence, on a run's first round alone. */
const evidenceDir = () =>
  test.info().repeatEachIndex === 0 ? process.env.INFINITARY_TASK_EVIDENCE_DIR : undefined;

/** A picture of the whole card for the change's story, taken only where a task keeps evidence. */
async function picture(page: Page, name: string): Promise<void> {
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
async function handKeysBack(page: Page): Promise<void> {
  const hasRows = (await rows(page).count()) > 0;
  await focusOn(promptInput(page));
  await focusOn(hasRows ? rows(page) : ideaField(page));
  if (hasRows) await expect.poll(() => drawsRing(page)).toBe(true);
}

async function openTree(launched: LaunchedApp): Promise<void> {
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

test("told what the captain is building, the first mate fills the open idea tree, and a merge it records as a choice is refused", async () => {
  const launched = await launchApp({ withMockProvider: true, scenarios: [ideaTree] });
  try {
    const { page, userDataDir, mockProvider } = launched;
    await openTree(launched);
    await expect(ideaField(page)).toBeVisible();
    await expect(everyRow(page)).toHaveCount(0);
    // The card's own root, marked: a card put up again would draw a new one.
    await tree(page).evaluate((root) => root.setAttribute("data-journey-mark", "open"));

    await askFirstmate(page, `Penny, ${IDEA_TREE_PROMPT_MARKER}`);

    await test.step("the rows the first mate wrote draw in the card that was already open", async () => {
      await expect(everyRow(page)).toHaveCount(PLANNER_ROWS.length);
      expect(await titles(page)).toEqual(PLANNER_ROWS);
      await expect(tree(page)).toHaveAttribute("data-journey-mark", "open");
      await expect(focusHead(page)).toContainText(PLANNER.world);
      // Nobody reviewed what the first mate wrote: every row's bar is the accent blue.
      const blue = await tokenColor(page, "--accent");
      await expectBar(row(page, PLANNER.secret), blue);
      await expectBar(row(page, PLANNER.board), blue);
      await expect(treePanel(page)).toHaveJSProperty("hidden", false);
    });

    await test.step("the row it gave five options shows them, and each choice it recorded hangs on its row by rank", async () => {
      await pressIn(row(page, PLANNER.board));
      await expect(options(page).locator("span")).toHaveText([...BOARD_OPTIONS]);
      await expect(triageCount(page)).toHaveAttribute("data-penny-triage", "3");
      // Hard to undo and reaching everyone first, then medium, then easy.
      await expect(rowBadges(row(page, PLANNER.print))).toHaveText(["1"]);
      await expect(rowBadges(row(page, PLANNER.colour))).toHaveText(["2"]);
      await expect(rowBadges(row(page, PLANNER.board))).toHaveText(["3"]);
      await picture(page, "filled-by-first-mate");
    });

    await test.step("the merge recorded as a choice and the rows under a missing row were refused in words, and wrote nothing", async () => {
      const served = (mockProvider?.requestBodies() ?? []).join("\n");
      expect(served).toContain("A merge is never a choice card");
      expect(served).toContain(`No row has the id ${MISSING_ROW}.`);
      const saved = savedTree(userDataDir);
      expect(saved.choices.map((choice) => choice.what).sort()).toEqual(
        Object.values(CHOICES)
          .map((choice) => choice.what)
          .sort(),
      );
      expect(saved.choices.map((choice) => choice.what)).not.toContain(MERGE_AS_CHOICE);
      expect(saved.rows).toHaveLength(PLANNER_ROWS.length + 1);
    });
  } finally {
    await launched.close();
  }
});

test("a row is one line that says its level, its title, where it came from and who stands behind it, and the keys walk the tree", async () => {
  const userDataDir = scratchDir("infinitary-idea-tree-rows-");
  seedPlanner(userDataDir);
  const launched = await launchApp({ userDataDir, withMockProvider: true });
  try {
    const { app, page } = launched;
    await resizeWindow(app, page, WINDOW);

    await test.step("its key puts the tree up with the keyboard on its rows", async () => {
      await pressWindowKey(app, "t", ["meta"]);
      await expect(treeCard(page)).toBeVisible();
      await expect(everyRow(page)).toHaveCount(PLANNER_ROWS.length);
      await untilFocused(rows(page));
      await handKeysBack(page);
      expect(await titles(page)).toEqual(PLANNER_ROWS);
      await expect(focusHead(page)).toContainText(m.pennyPanelLevelWorld());
      await expect(focusHead(page)).toContainText(PLANNER.world);
    });

    await test.step("each row says its level, and a need says its owner and source or that its reason is missing", async () => {
      for (const [title, level, word] of [
        [PLANNER.secret, "secret", m.pennyPanelLevelSecret()],
        [PLANNER.who, "who", m.pennyPanelLevelWho()],
        [PLANNER.week, "need", m.pennyPanelLevelNeed()],
        [PLANNER.board, "part", m.pennyPanelLevelPart()],
        [PLANNER.drag, "piece", m.pennyPanelLevelPiece()],
      ] as const) {
        await expect(rowLevel(row(page, title))).toHaveAttribute("data-penny-level", level);
        await expect(rowLevel(row(page, title))).toHaveText(word);
      }
      const reason = rowSource(row(page, PLANNER.week));
      await expect(reason).toHaveText(`${WEEK_REASON.owner} · ${WEEK_REASON.source}`);
      await expect(reason).toHaveCSS("font-family", /JetBrains Mono/);
      const missing = rowSource(row(page, PLANNER.tablet));
      await expect(missing).toHaveText(m.pennyPanelWhyMissing());
      await expect(missing).toHaveCSS("color", await tokenColor(page, "--warn"));
      await expect(rowSource(row(page, PLANNER.board))).toHaveCount(0);
    });

    await test.step("a cut row stays in the tree struck through, and every row keeps one line", async () => {
      const cut = row(page, PLANNER.cut[1]);
      await expect(cut).toHaveAttribute("data-cut", "");
      await expect(rowTitle(cut)).toHaveCSS("text-decoration-line", "line-through");
      await expectBar(cut, await tokenColor(page, "--idle"));
      await expect(rowTitle(row(page, PLANNER.board))).toHaveCSS("text-decoration-line", "none");
      // The longest title and the shortest draw at one height: no row wraps.
      const heights = await everyRow(page).evaluateAll((drawn) =>
        drawn.map((element) => element.getBoundingClientRect().height),
      );
      expect(new Set(heights).size).toBe(1);
      await picture(page, "top");
    });

    await test.step("the arrows move the selection, and close and open a row", async () => {
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.secret);
      await key(page, "ArrowDown");
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.who);
      await key(page, "ArrowDown");
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.week);
      await key(page, "ArrowUp");
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.who);
      await key(page, "ArrowDown");
      await key(page, "ArrowLeft");
      expect(await titles(page)).toEqual([
        PLANNER.secret,
        PLANNER.who,
        PLANNER.week,
        PLANNER.tablet,
      ]);
      await key(page, "ArrowRight");
      await expect(everyRow(page)).toHaveCount(PLANNER_ROWS.length);
    });

    await test.step("Enter makes the selected row the top of the view, and Backspace goes back up with it selected", async () => {
      await key(page, "Enter");
      await expect(focusHead(page)).toContainText(PLANNER.week);
      await expect(crumbs(page)).toHaveCount(4);
      expect(await titles(page)).toEqual([
        PLANNER.board,
        PLANNER.drag,
        PLANNER.colour,
        PLANNER.print,
        ...PLANNER.cut,
      ]);
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.board);
      await picture(page, "focused-branch");
      await key(page, "Backspace");
      await expect(focusHead(page)).toContainText(PLANNER.who);
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.week);
      await key(page, "Backspace");
      await key(page, "Backspace");
      await expect(focusHead(page)).toContainText(PLANNER.world);
      await expect(crumbs(page)).toHaveCount(0);
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.secret);
      // At the top of the tree there is nowhere to go.
      await key(page, "Backspace");
      await expect(focusHead(page)).toContainText(PLANNER.world);
      await expect(everyRow(page)).toHaveCount(PLANNER_ROWS.length);
    });

    // docs/idea-tree.md, "Keys": with rows under it the World row stands at the top of the view,
    // where no key reached it, so one the first mate wrote stayed blue for good.
    await test.step("the up arrow goes on from the first row to the World row, where W marks it reviewed and D and the left arrow do nothing", async () => {
      const world = focusHead(page);
      await expect(world).toHaveAttribute("data-review", "unreviewed");
      await key(page, "ArrowUp");
      await expect(world).toHaveAttribute("data-selected", "");
      await expect(selectedRow(page)).toHaveCount(0);
      await expect(rows(page)).toHaveAttribute(
        "aria-activedescendant",
        (await world.getAttribute("id")) ?? "",
      );
      await key(page, "w");
      await expectBar(world, await tokenColor(page, "--fg-1"));
      await expect.poll(() => savedReview(userDataDir, PLANNER.world)).toBe("reviewed");
      expect(savedReview(userDataDir, PLANNER.secret)).toBe("unreviewed");
      await key(page, "d");
      await key(page, "ArrowLeft");
      await expect(world).not.toHaveAttribute("data-cut");
      await expect(everyRow(page)).toHaveCount(PLANNER_ROWS.length);
      await picture(page, "world-row-reviewed");
      await key(page, "ArrowDown");
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.secret);
      await expect(world).not.toHaveAttribute("data-selected");
    });

    await test.step("on a branch's own row at the top of the view, the left arrow goes up a level", async () => {
      await key(page, "Enter");
      await expect(focusHead(page)).toContainText(PLANNER.secret);
      await key(page, "ArrowUp");
      await expect(focusHead(page)).toHaveAttribute("data-selected", "");
      await key(page, "ArrowLeft");
      await expect(focusHead(page)).toContainText(PLANNER.world);
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.secret);
      await expect(everyRow(page)).toHaveCount(PLANNER_ROWS.length);
    });

    await test.step("a row with nothing under it is never the top, by Enter or by a second click", async () => {
      await pressIn(row(page, PLANNER.tablet));
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.tablet);
      await key(page, "Enter");
      await pressIn(row(page, PLANNER.tablet));
      await expect(focusHead(page)).toContainText(PLANNER.world);
    });

    await test.step("a second click on a row makes it the top, and the path goes back up", async () => {
      await pressIn(row(page, PLANNER.board));
      await expect(focusHead(page)).toContainText(PLANNER.world);
      await pressIn(row(page, PLANNER.board));
      await expect(focusHead(page)).toContainText(PLANNER.board);
      expect(await titles(page)).toEqual([PLANNER.drag, PLANNER.colour]);
      await expect(crumbs(page)).toHaveCount(5);
      // World, Secret, Who: the third step of the path.
      await pressKey(crumbs(page).nth(2), "Enter");
      await expect(focusHead(page)).toContainText(PLANNER.who);
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.week);
    });

    // STRATEGY.md, "The idea tree": every requirement keeps a named owner and a sourced reason.
    await test.step("the selected row's whole reason reads above its options, cut or not, and a need without one says so", async () => {
      const whole = `${WEEK_REASON.owner} · ${WEEK_REASON.source}`;
      await expect(reasonLine(page)).toHaveText(whole);
      await expect(askForOptions(page)).toHaveCount(1);
      await picture(page, "whole-reason");
      await key(page, "d");
      await expect(row(page, PLANNER.week)).toHaveAttribute("data-cut", "");
      await expect(reasonLine(page)).toHaveText(whole);
      await expect(askForOptions(page)).toHaveCount(0);
      await pressIn(row(page, PLANNER.tablet));
      await expect(reasonLine(page)).toHaveText(m.pennyPanelWhyMissing());
    });
  } finally {
    await launched.close();
  }
});

test("a branch keeps its own five steps with only Automate locked, its meter warns under 10% and blocks nothing, and options and typed ideas become rows", async () => {
  const userDataDir = scratchDir("infinitary-idea-tree-branch-");
  seedPlanner(userDataDir);
  const launched = await launchApp({ userDataDir, withMockProvider: true });
  try {
    const { page } = launched;
    await openTree(launched);
    await key(page, "ArrowDown");
    await key(page, "ArrowDown");
    await key(page, "Enter");
    await expect(focusHead(page)).toContainText(PLANNER.week);

    const pressed = async (expected: readonly boolean[]) => {
      for (const [index, on] of expected.entries()) {
        await expect(step(page, index)).toHaveAttribute("aria-pressed", String(on));
      }
    };
    const pressStep = (index: number) => pressKey(step(page, index), "Enter");

    await test.step("the four steps before Automate turn on in any order, and Automate opens only after all four", async () => {
      await pressed([false, false, false, false, false]);
      await expect(step(page, 4)).toHaveAttribute("data-locked", "");
      await pressStep(4);
      await pressed([false, false, false, false, false]);
      await pressStep(2);
      await pressStep(0);
      await pressed([true, false, true, false, false]);
      await expect(step(page, 4)).toHaveAttribute("data-locked", "");
      await pressStep(3);
      await pressStep(1);
      await expect(step(page, 4)).not.toHaveAttribute("data-locked");
      await pressStep(4);
      await pressed([true, true, true, true, true]);
    });

    await test.step("undoing one of the four undoes Automate, and another branch's steps do not move", async () => {
      await pressStep(1);
      await pressed([true, false, true, true, false]);
      await expect(step(page, 4)).toHaveAttribute("data-locked", "");
      await key(page, "Backspace");
      await expect(focusHead(page)).toContainText(PLANNER.who);
      await pressed([false, false, false, false, false]);
      await key(page, "Enter");
      await expect(focusHead(page)).toContainText(PLANNER.week);
      await pressed([true, false, true, true, false]);
    });

    const ember = await tokenColor(page, "--warn");
    const meterReads = async (counts: string, percent: number, warns: boolean) => {
      await expect(meter(page)).toHaveAttribute("data-penny-meter", counts);
      const [back, cut] = counts.split("/") as [string, string];
      await expect(meter(page)).toContainText(m.pennyPanelAddedBack({ back, cut }));
      if (warns) {
        await expect(meter(page)).toHaveAttribute("data-warn", "");
        await expect(meter(page)).toContainText(m.pennyPanelCutMore({ percent: String(percent) }));
        await expect(meter(page)).toHaveCSS("color", ember);
      } else {
        await expect(meter(page)).not.toHaveAttribute("data-warn");
        await expect(meter(page)).toContainText(m.pennyPanelPercent({ percent: String(percent) }));
      }
    };

    await test.step("with ten parts cut and none added back the meter is ember and says to cut more, and a pick still lands", async () => {
      await meterReads("0/10", 0, true);
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.board);
      await expect(options(page).locator("span")).toHaveText([...BOARD_OPTIONS]);
      await expect(askForOptions(page)).toHaveCount(0);
      await picture(page, "meter-under-10");
      await key(page, "2");
      const picked = row(page, BOARD_OPTIONS[1]);
      await expect(rowLevel(picked)).toHaveAttribute("data-penny-level", "piece");
      await expect(rowSource(picked)).toHaveText(m.pennyPanelYouPicked());
      await expect(picked).toHaveAttribute("data-review", "reviewed");
      await expectBar(picked, await tokenColor(page, "--fg-1"));
    });

    const TYPED = "Undo the last move";

    await test.step("an idea typed in the field becomes a blue row under the selected row, and an empty field adds nothing", async () => {
      await focusOn(ideaField(page));
      await typeInto(ideaField(page), TYPED);
      await pressKey(ideaField(page), "Enter");
      const said = row(page, TYPED);
      await expect(rowLevel(said)).toHaveAttribute("data-penny-level", "piece");
      await expect(rowSource(said)).toHaveText(m.pennyPanelYouSaid());
      await expect(said).toHaveAttribute("data-review", "unreviewed");
      await expectBar(said, await tokenColor(page, "--accent"));
      await expect(ideaField(page)).toHaveValue("");
      await pressKey(ideaField(page), "Enter");
      expect(await titles(page)).toEqual([
        PLANNER.board,
        TYPED,
        BOARD_OPTIONS[1],
        PLANNER.drag,
        PLANNER.colour,
        PLANNER.print,
        ...PLANNER.cut,
      ]);
    });

    await test.step("a digit adds nothing on a row with no options, where one button drafts the ask to the first mate", async () => {
      await pressIn(row(page, PLANNER.drag));
      await expect(options(page)).toHaveCount(0);
      await key(page, "1");
      await expect(everyRow(page)).toHaveCount(16);
      await pressIn(askForOptions(page));
      await expect(promptInput(page)).toHaveValue(m.pennyPanelAskOptions({ title: PLANNER.drag }));
    });

    await test.step("D cuts a row, which closes it and takes its options away, and D again adds it back", async () => {
      await pressIn(row(page, PLANNER.board));
      await key(page, "d");
      await expect(row(page, PLANNER.board)).toHaveAttribute("data-cut", "");
      await expect(rowTitle(row(page, PLANNER.board))).toHaveCSS(
        "text-decoration-line",
        "line-through",
      );
      await expect(row(page, PLANNER.drag)).toHaveCount(0);
      await expect(optionStrip(page)).toHaveCount(0);
      await meterReads("0/11", 0, true);
      await key(page, "3");
      await key(page, "d");
      await expect(row(page, PLANNER.board)).not.toHaveAttribute("data-cut");
      await expect(row(page, PLANNER.drag)).toHaveCount(1);
      await expect(row(page, BOARD_OPTIONS[2])).toHaveCount(0);
      // 1 of 11 is 9%: still under the line.
      await meterReads("1/11", 9, true);
    });

    await test.step("adding back a part the first mate cut takes the branch past 10%, and the warning goes", async () => {
      await pressIn(row(page, PLANNER.cut[0]));
      await key(page, "d");
      await expect(row(page, PLANNER.cut[0])).not.toHaveAttribute("data-cut");
      await meterReads("2/11", 18, false);
      await picture(page, "meter-past-10");
    });

    await test.step("W marks a blue row reviewed, which turns its bar white", async () => {
      await pressIn(row(page, PLANNER.print));
      await expectBar(row(page, PLANNER.print), await tokenColor(page, "--accent"));
      await key(page, "w");
      await expect(row(page, PLANNER.print)).toHaveAttribute("data-review", "reviewed");
      await expectBar(row(page, PLANNER.print), await tokenColor(page, "--fg-1"));
    });

    // docs/keyboard.md: a held key presses a control once.
    await test.step("a held key acts once, and only a held arrow keeps walking the rows", async () => {
      await pressIn(row(page, PLANNER.board));
      await holdKey(rows(page), "ArrowDown");
      await expect(rowTitle(selectedRow(page))).toHaveText(BOARD_OPTIONS[1]);
      await pressIn(row(page, PLANNER.board));
      await holdKey(rows(page), "4");
      await expect(row(page, BOARD_OPTIONS[3])).toHaveCount(1);
      await holdKey(step(page, 1), "Enter");
      await expect(step(page, 1)).toHaveAttribute("aria-pressed", "true");
    });
  } finally {
    await launched.close();
  }
});

/**
 * docs/idea-tree.md, "Touch": cutting a row, adding it back, marking it
 * reviewed and closing it had keys only, so a phone could do none of them.
 */
test("a press on a row's open mark closes it, and on a touch screen the selected row is cut, added back and reviewed without a key", async () => {
  const userDataDir = scratchDir("infinitary-idea-tree-touch-");
  seedPlanner(userDataDir);
  const launched = await launchApp({ userDataDir, withMockProvider: true });
  try {
    const { page } = launched;
    await openTree(launched);
    const board = row(page, PLANNER.board);
    const print = row(page, PLANNER.print);

    await test.step("a click on the open mark closes and opens its row and never makes it the top", async () => {
      await pressIn(openMark(board));
      await expect(row(page, PLANNER.drag)).toHaveCount(0);
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.board);
      await pressIn(openMark(board));
      await expect(row(page, PLANNER.drag)).toHaveCount(1);
      await expect(focusHead(page)).toContainText(PLANNER.world);
      await expect(openMark(print)).toHaveCount(0);
    });

    await test.step("with no touch screen the selected row has its options alone", async () => {
      await expect(options(page)).toHaveCount(BOARD_OPTIONS.length);
      await expect(cutButton(page)).toHaveCount(0);
      await expect(reviewButton(page)).toHaveCount(0);
    });

    await setTouchScreen(page, true);

    await test.step("a finger that lands 40 px in, near the row's foot, still closes and opens it", async () => {
      await pressAt(board, 40, 40);
      await expect(row(page, PLANNER.drag)).toHaveCount(0);
      await expect(board).toHaveAttribute("aria-expanded", "false");
      await picture(page, "touch-closed");
      await pressAt(board, 40, 40);
      await expect(row(page, PLANNER.drag)).toHaveCount(1);
      await expect(focusHead(page)).toContainText(PLANNER.world);
    });

    await test.step("Cut strikes the selected row through and reads Add back, which brings the row back", async () => {
      await picture(page, "touch-selected");
      const evidence = evidenceDir();
      if (evidence) {
        await heroShot(launched.app, page, { region: shownEntry(page), name: "idea-tree-touch" });
      }
      await expect(cutButton(page)).toHaveText(m.pennyPanelCut());
      await pressIn(cutButton(page));
      await expect(board).toHaveAttribute("data-cut", "");
      await expect(meter(page)).toHaveAttribute("data-penny-meter", "0/11");
      await expect(cutButton(page)).toHaveText(m.pennyPanelAddBack());
      await expect(options(page)).toHaveCount(0);
      await expect(reviewButton(page)).toHaveCount(0);
      await picture(page, "touch-cut");
      await pressIn(cutButton(page));
      await expect(board).not.toHaveAttribute("data-cut");
      await expect(meter(page)).toHaveAttribute("data-penny-meter", "1/11");
      await expect(cutButton(page)).toHaveText(m.pennyPanelCut());
    });

    await test.step("Reviewed turns the row's bar white, stays lit and is saved", async () => {
      await pressIn(print);
      await expect(reviewButton(page)).toHaveText(m.pennyPanelReviewed());
      await expect(reviewButton(page)).not.toHaveAttribute("aria-disabled");
      await pressIn(reviewButton(page));
      await expect(print).toHaveAttribute("data-review", "reviewed");
      await expect(reviewButton(page)).toHaveAttribute("aria-disabled", "true");
      await picture(page, "touch-reviewed");
      await expect.poll(() => savedReview(userDataDir, PLANNER.print)).toBe("reviewed");
    });

    // docs/idea-tree.md, "Touch": a press on the World row did nothing while it had rows under it.
    await test.step("a finger on the World row selects it with Reviewed alone, which marks it", async () => {
      const world = focusHead(page);
      // Near its foot, 40 px down, as a finger lands.
      await pressAt(world, 120, 40);
      await expect(world).toHaveAttribute("data-selected", "");
      await expect(selectedRow(page)).toHaveCount(0);
      await expect(cutButton(page)).toHaveCount(0);
      await expect(world).toHaveAttribute("data-review", "unreviewed");
      await pressIn(reviewButton(page));
      await expectBar(world, await tokenColor(page, "--fg-1"));
      await expect(reviewButton(page)).toHaveAttribute("aria-disabled", "true");
      await picture(page, "touch-world-row-reviewed");
      await expect.poll(() => savedReview(userDataDir, PLANNER.world)).toBe("reviewed");
    });

    // docs/idea-tree.md, "On a phone": beside its owner and source a need read "See the ...".
    await test.step("on a phone every row shows its whole title, with no owner or source beside it", async () => {
      // What a 411 by 914 Android phone leaves the card's page.
      await setCardSize(page, 348, 610);
      await pressIn(board);
      expect(await titles(page)).toEqual(PLANNER_ROWS);
      expect(await cutTitles(page)).toEqual([]);
      await expect(rowSource(row(page, PLANNER.week))).toBeHidden();
      await expect(rowSource(row(page, PLANNER.tablet))).toBeVisible();
      await picture(page, "touch-phone");
    });

    await test.step("on a small phone, where the card is shorter than what stands around its rows, a pressed row shows with its reason and its buttons, cut or not", async () => {
      const week = row(page, PLANNER.week);
      const inView = async () => {
        for (const part of [week, reasonLine(page), cutButton(page)]) {
          await expect(part).toBeInViewport({ ratio: 0.99 });
        }
      };
      // What a 320 by 640 Android phone leaves the card's page.
      await setCardSize(page, 256, 335);
      await pressIn(week);
      await inView();
      await expect(reviewButton(page)).toBeInViewport({ ratio: 0.99 });
      await picture(page, "touch-small-phone");
      await pressIn(cutButton(page));
      await expect(cutButton(page)).toHaveText(m.pennyPanelAddBack());
      await inView();
    });
  } finally {
    await launched.close();
  }
});

test("choices open by rank, Keep and Reverse answer only the tree while a merge card keeps waiting, and a restart brings the tree back as it was", async () => {
  const userDataDir = scratchDir("infinitary-idea-tree-choices-");
  seedPlanner(userDataDir, { choices: true, waitingMerge: true });
  const mergeWaits = async (page: Page) => {
    const card = await page.evaluate(
      async (id) => (await window.infinitary.cards.list()).find((entry) => entry.id === id),
      mergeCard().id,
    );
    return { status: card?.status, minimized: card?.minimized ?? false };
  };
  const taskRecord = (page: Page) =>
    page.evaluate(async (id) => {
      const board = await window.infinitary.tasks.board();
      const task = board.tasks.find((entry) => entry.id === id);
      return {
        tasks: board.tasks.length,
        status: task?.status,
        waitingCardId: task?.waitingCardId,
      };
    }, MERGE_TASK);

  let launched = await launchApp({ userDataDir, withMockProvider: true });
  try {
    const { page } = launched;
    await openTree(launched);
    const recordBefore = await taskRecord(page);

    await test.step("each choice hangs on its row by rank, and the app's own waiting card is counted apart", async () => {
      await expect(triageCount(page)).toHaveAttribute("data-penny-triage", "3");
      await expect(waitingCount(page)).toHaveAttribute("data-penny-waiting", "1");
      await expect(rowBadges(row(page, PLANNER.print))).toHaveText(["1"]);
      await expect(rowBadges(row(page, PLANNER.colour))).toHaveText(["2"]);
      await expect(rowBadges(row(page, PLANNER.board))).toHaveText(["3"]);
      const violet = await tokenColor(page, "--captain");
      await expect(rowBadges(row(page, PLANNER.print))).toHaveCSS("color", violet);
    });

    await test.step("K and R answer nothing while no choice is open, and K moves up", async () => {
      await key(page, "k");
      await expect(focusHead(page)).toHaveAttribute("data-selected", "");
      await key(page, "r");
      await expect(triageCount(page)).toHaveAttribute("data-penny-triage", "3");
      await expect(choiceCard(page)).toHaveCount(0);
      await expect(undoLast(page)).toHaveCount(0);
      await key(page, "j");
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.secret);
    });

    await test.step("N opens the first by rank under its row, bringing the view to it, and goes round the rest", async () => {
      await key(page, "ArrowDown");
      await key(page, "ArrowDown");
      await key(page, "ArrowDown");
      await key(page, "Enter");
      await expect(focusHead(page)).toContainText(PLANNER.board);
      await key(page, "n");
      await expect(focusHead(page)).toContainText(PLANNER.week);
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.print);
      const card = choiceCard(page);
      await expect(card).toContainText(CHOICES.print.what);
      await expect(card).toContainText(CHOICES.print.why);
      await expect(card).toContainText(m.pennyPanelUndoTag({ how: m.pennyPanelUndoHard() }));
      await expect(card).toContainText(m.pennyPanelReachTag({ who: m.pennyPanelReachEveryone() }));
      await expect(card.getByRole("button", { name: PLANNER.print })).toBeVisible();
      await expect(keepButton(page)).toHaveText(new RegExp(m.pennyPanelKeep()));
      await expect(reverseButton(page)).toHaveText(new RegExp(m.pennyPanelReverse()));
      await picture(page, "choice-card-open");
      if (evidenceDir()) {
        await heroShot(launched.app, page, { region: shownEntry(page), name: "idea-tree" });
      }
      await key(page, "n");
      await expect(card).toContainText(CHOICES.colours.what);
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.colour);
      await key(page, "n");
      await expect(card).toContainText(CHOICES.storage.what);
      await key(page, "n");
      await expect(card).toContainText(CHOICES.print.what);
    });

    // A fault this change fixed: the list went back to the open choice on every
    // arrow press, so the selection left the view.
    await test.step("the arrows carry the selection into view while a choice stays open", async () => {
      for (const _ of PLANNER.cut) await key(page, "ArrowDown");
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.cut.at(-1) ?? "");
      await expect(selectedRow(page)).toBeInViewport({ ratio: 0.9 });
      await expect(choiceCard(page)).toContainText(CHOICES.print.what);
    });

    // docs/idea-tree.md, "The tree" and "Choice cards": the row at the top of the view
    // keeps its bar and its choices, and K and R answer only a choice whose card is drawn.
    await test.step("the row at the top of the view keeps its bar and its choice, and K and R answer only a card that is drawn", async () => {
      await pressIn(row(page, PLANNER.board));
      await key(page, "Enter");
      await expect(focusHead(page)).toContainText(PLANNER.board);
      await expectBar(focusHead(page), await tokenColor(page, "--accent"));
      await expect(choiceCard(page)).toHaveCount(0);
      await key(page, "k");
      await key(page, "r");
      await expect(triageCount(page)).toHaveAttribute("data-penny-triage", "3");
      await expect(undoLast(page)).toHaveCount(0);
      await expect(headBadges(page)).toHaveText(["3"]);
      await pressIn(headBadges(page));
      await expect(choiceCard(page)).toContainText(CHOICES.storage.what);
      await picture(page, "choice-on-top-row");
      await key(page, "k");
      await expect(triageCount(page)).toHaveAttribute("data-penny-triage", "2");
      await key(page, "u");
      await expect(triageCount(page)).toHaveAttribute("data-penny-triage", "3");
      await expect(choiceCard(page)).toContainText(CHOICES.storage.what);
      await key(page, "n");
      await expect(choiceCard(page)).toContainText(CHOICES.print.what);
    });

    await test.step("K keeps the open choice and R reverses the next, which turns its row yellow", async () => {
      await key(page, "k");
      await expect(triageCount(page)).toHaveAttribute("data-penny-triage", "2");
      await expect(rowBadges(row(page, PLANNER.print))).toHaveCount(0);
      await expect(choiceCard(page)).toContainText(CHOICES.colours.what);
      await expect(rowBadges(row(page, PLANNER.colour))).toHaveText(["1"]);
      await key(page, "r");
      await expect(row(page, PLANNER.colour)).toHaveAttribute("data-review", "changed");
      await expectBar(row(page, PLANNER.colour), YELLOW_DARK);
      await expect(triageCount(page)).toHaveAttribute("data-penny-triage", "1");
      await expect(choiceCard(page)).toContainText(CHOICES.storage.what);
      await picture(page, "choice-reversed-next-open");
    });

    await test.step("U takes back the newest answer, and the row its reversal turned yellow is blue again", async () => {
      await key(page, "u");
      await expect(row(page, PLANNER.colour)).toHaveAttribute("data-review", "unreviewed");
      await expect(triageCount(page)).toHaveAttribute("data-penny-triage", "2");
      await expect(choiceCard(page)).toContainText(CHOICES.colours.what);
      await key(page, "u");
      await expect(triageCount(page)).toHaveAttribute("data-penny-triage", "3");
      await expect(choiceCard(page)).toContainText(CHOICES.print.what);
      await expect(undoLast(page)).toHaveCount(0);
    });

    await test.step("every choice answered, by its buttons and its keys, the merge card still waits and no task moved", async () => {
      await pressIn(keepButton(page));
      await expect(choiceCard(page)).toContainText(CHOICES.colours.what);
      await pressIn(reverseButton(page));
      await expect(choiceCard(page)).toContainText(CHOICES.storage.what);
      await key(page, "k");
      await expect(triageCount(page)).toHaveAttribute("data-penny-triage", "0");
      await expect(choiceCard(page)).toHaveCount(0);
      await expect(badges(page)).toHaveCount(0);
      await expect(waitingCount(page)).toHaveAttribute("data-penny-waiting", "1");
      await picture(page, "choices-answered-row-yellow");
      expect(await mergeWaits(page)).toEqual({ status: "ready", minimized: false });
      expect(await taskRecord(page)).toEqual(recordBefore);
      await expect
        .poll(() =>
          Object.fromEntries(
            savedTree(userDataDir).choices.map((choice) => [choice.what, choice.state]),
          ),
        )
        .toEqual({
          [CHOICES.print.what]: "kept",
          [CHOICES.colours.what]: "reversed",
          [CHOICES.storage.what]: "kept",
        });
    });

    await test.step("a step, a review mark and a part added back are saved with the place in the tree", async () => {
      await pressKey(step(page, 0), "Enter");
      await pressIn(row(page, PLANNER.print));
      await key(page, "w");
      await pressIn(row(page, PLANNER.cut[4]));
      await key(page, "d");
      await expect(meter(page)).toHaveAttribute("data-penny-meter", "1/10");
      await expect
        .poll(() => {
          const saved = savedTree(userDataDir);
          const titleOf = (id: string | null) =>
            saved.rows.find((entry) => entry.id === id)?.title ?? null;
          return { focus: titleOf(saved.view.focus), selected: titleOf(saved.view.sel) };
        })
        .toEqual({ focus: PLANNER.week, selected: PLANNER.cut[4] });
    });

    await launched.close();
    launched = await launchApp({ userDataDir, withMockProvider: true });

    await test.step("after a restart the same branch is on top with the same rows, colors, steps and answers", async () => {
      const again = launched.page;
      await openTree(launched);
      await expect(focusHead(again)).toContainText(PLANNER.week);
      await expect(rowTitle(selectedRow(again))).toHaveText(PLANNER.cut[4]);
      await expect(step(again, 0)).toHaveAttribute("aria-pressed", "true");
      await expect(step(again, 1)).toHaveAttribute("aria-pressed", "false");
      await expect(row(again, PLANNER.print)).toHaveAttribute("data-review", "reviewed");
      await expectBar(row(again, PLANNER.colour), YELLOW_DARK);
      await expect(row(again, PLANNER.cut[4])).not.toHaveAttribute("data-cut");
      await expect(row(again, PLANNER.cut[3])).toHaveAttribute("data-cut", "");
      await expect(meter(again)).toHaveAttribute("data-penny-meter", "1/10");
      await expect(triageCount(again)).toHaveAttribute("data-penny-triage", "0");
      await expect(undoLast(again)).toBeVisible();
      await expect(waitingCount(again)).toHaveAttribute("data-penny-waiting", "1");
      expect(await mergeWaits(again)).toEqual({ status: "ready", minimized: false });
    });
  } finally {
    await launched.close();
  }
});

/**
 * docs/idea-tree.md, "The trees" (the captain's pick of Dec 24: a tree for
 * each project). The planner is saved as every tree was before there was more
 * than one: a World row that names no project.
 */
test("each project has its own tree beside one with no project, and the captain switches by keys and by touch while the first mate writes to the project it names", async () => {
  const userDataDir = scratchDir("infinitary-idea-trees-");
  seedPlanner(userDataDir, { choices: true, projects: [BAKERY.project, "florist"] });
  let launched = await launchApp({
    userDataDir,
    withMockProvider: true,
    scenarios: [bakeryTree],
  });
  const FLORIST_WORLD = "Every bouquet lasts a week";
  const none = m.pennyPanelNoProject();
  const fresh = m.pennyPanelNewIdea();
  try {
    const { page } = launched;
    await openTree(launched);

    await test.step("the first mate starts the tree of the project it names, and the open card stays on its own tree", async () => {
      await expect(switchButton(page)).toContainText(none);
      await key(page, "w");
      await expect.poll(() => savedReview(userDataDir, PLANNER.secret)).toBe("reviewed");
      await askFirstmate(page, `Penny, ${BAKERY_PROMPT_MARKER}`);
      await expect
        .poll(() => savedTree(userDataDir).rows.find((saved) => saved.title === BAKERY.secret))
        .toBeDefined();
      const world = savedTree(userDataDir).rows.find((saved) => saved.title === BAKERY.world);
      expect(world?.project).toBeTruthy();
      await expect(focusHead(page)).toContainText(PLANNER.world);
      expect(await titles(page)).toEqual(PLANNER_ROWS);
    });

    await test.step("P lists the trees one line each, the one shown selected, with what waits in each", async () => {
      await focusOn(rows(page));
      await key(page, "p");
      await expect(treeList(page)).toBeFocused();
      const words = await slotWords(page);
      expect(words.slice(0, 2)).toEqual([
        [BAKERY.project, BAKERY.world],
        [none, PLANNER.world],
      ]);
      expect(words).toContainEqual(["florist", fresh]);
      expect(words.at(-1)).toEqual([none, fresh]);
      const planner = treeSlot(page, none, PLANNER.world);
      await expect(planner).toHaveAttribute("data-selected", "");
      await expect(slotCount(planner)).toHaveAttribute("data-penny-count", "3");
      await expect(slotCount(treeSlot(page, BAKERY.project, BAKERY.world))).toHaveCount(0);
      await expect(everyRow(page)).toHaveCount(0);
      await picture(page, "trees");
      if (evidenceDir()) {
        await heroShot(launched.app, page, {
          region: shownEntry(page),
          name: "idea-trees-per-project",
        });
      }
    });

    const listKey = (name: string) => pressKey(treeList(page), name);

    await test.step("P again goes back, and an arrow and Enter open another project's tree, which the rail then names", async () => {
      await listKey("p");
      await expect(focusHead(page)).toContainText(PLANNER.world);
      await expect(rows(page)).toBeFocused();
      await key(page, "p");
      await listKey("ArrowUp");
      await listKey("Enter");
      await expect(focusHead(page)).toContainText(BAKERY.world);
      expect(await titles(page)).toEqual([BAKERY.secret]);
      await expect(switchButton(page)).toContainText(BAKERY.project);
      await expect(rows(page)).toBeFocused();
      await expect(railRow(page)).toContainText(BAKERY.world);
      await picture(page, "project-tree");
    });

    await test.step("Enter on a project with no tree takes the next idea typed as its World row", async () => {
      await key(page, "p");
      while (
        !(await treeSlot(page, "florist", fresh).getAttribute("aria-selected"))?.includes("true")
      ) {
        await listKey("ArrowDown");
      }
      await listKey("Enter");
      await expect(ideaField(page)).toBeFocused();
      await typeInto(ideaField(page), FLORIST_WORLD);
      await pressKey(ideaField(page), "Enter");
      await expect(focusHead(page)).toContainText(FLORIST_WORLD);
      await expect(switchButton(page)).toContainText("florist");
      await expect
        .poll(() => {
          const saved = savedTree(userDataDir);
          const world = saved.rows.find((entry) => entry.title === FLORIST_WORLD);
          return { ownProject: Boolean(world?.project), opensHere: saved.top === world?.id };
        })
        .toEqual({ ownProject: true, opensHere: true });
    });

    await test.step("N opens the next choice whatever tree it hangs in", async () => {
      await key(page, "n");
      await expect(choiceCard(page)).toContainText(CHOICES.print.what);
      await expect(focusHead(page)).toContainText(PLANNER.week);
      await expect(switchButton(page)).toContainText(none);
    });

    await test.step("by touch, one press lists the trees and one opens a tree", async () => {
      await setTouchScreen(page, true);
      await pressIn(switchButton(page));
      const bakery = treeSlot(page, BAKERY.project, BAKERY.world);
      await picture(page, "trees-touch");
      // What a 411 by 914 Android phone leaves the card's page.
      await setCardSize(page, 348, 610);
      await picture(page, "trees-phone");
      await pressIn(bakery);
      await expect(focusHead(page)).toContainText(BAKERY.world);
      await expect.poll(() => savedOpenTree(userDataDir)).toBe(BAKERY.world);
    });

    await launched.close();
    launched = await launchApp({ userDataDir, withMockProvider: true });

    await test.step("after a restart the card opens on the last tree shown, and the planner keeps its rows and its review colors", async () => {
      const again = launched.page;
      await openTree(launched);
      await expect(focusHead(again)).toContainText(BAKERY.world);
      await key(again, "p");
      await pressIn(treeSlot(again, none, PLANNER.world));
      await expect(focusHead(again)).toContainText(PLANNER.world);
      expect(await titles(again)).toEqual(PLANNER_ROWS);
      await expectBar(row(again, PLANNER.secret), await tokenColor(again, "--fg-1"));
      await expectBar(row(again, PLANNER.board), await tokenColor(again, "--accent"));
    });
  } finally {
    await launched.close();
  }
});

/**
 * The approved plan's part (docs/idea-tree.md, "From a Piece to a task"): one
 * key or one touch hands a Piece to the first mate, who files it as a task
 * with the row's need, and the row keeps the task's key and says whether it
 * waits, runs or is done. Filing starts nothing.
 */
test("T or one touch hands a Piece to the first mate as a task that starts nothing, and its row says the task waits, runs or is done", async () => {
  const userDataDir = scratchDir("infinitary-idea-tree-task-");
  seedPlanner(userDataDir, { finished: true });
  let launched = await launchApp({ userDataDir, withMockProvider: true, scenarios: [pieceTask] });
  const waits = m.pennyPanelTaskWaits();
  const taskOf = (title: string) =>
    savedTree(userDataDir).rows.find((saved) => saved.title === title)?.task;
  const onBoard = (page: Page) =>
    page.evaluate(async () =>
      (await window.infinitary.tasks.board()).tasks.map(({ id, key, title, status }) => ({
        id,
        key,
        title,
        status,
      })),
    );
  try {
    const { page } = launched;
    await openTree(launched);
    const drag = row(page, PLANNER.drag);
    const colour = row(page, PLANNER.colour);

    await test.step("only a Piece has the press, and one done past the board's week still says so", async () => {
      await pressIn(row(page, PLANNER.board));
      await expect(taskButton(page)).toHaveCount(0);
      await key(page, "t");
      expect(savedTree(userDataDir).rows.filter((saved) => saved.asked)).toEqual([]);
      const done = row(page, FINISHED_PIECE);
      await expect(rowSource(done)).toHaveText(
        `${taskOf(FINISHED_PIECE)} · ${m.pennyPanelTaskDone()}`,
      );
      await pressIn(drag);
      await expect(taskButton(page)).toContainText(m.pennyPanelMakeTask());
      await picture(page, "piece-selected");
    });

    await test.step("T has the first mate file one task with the need, which waits and starts nothing", async () => {
      await key(page, "t");
      await expect(rowSource(drag)).toHaveText(new RegExp(` · ${waits}$`));
      const task = taskOf(PLANNER.drag);
      await expect(rowSource(drag)).toHaveText(`${task} · ${waits}`);
      await expect(taskButton(page)).toContainText(m.pennyPanelOpenTask({ key: String(task) }));
      const board = await onBoard(page);
      expect(board).toEqual([
        { id: expect.any(String), key: task, title: PLANNER.drag, status: "open" },
      ]);
      const filed = await page.evaluate(
        (id) => window.infinitary.tasks.detail(id),
        board[0]?.id ?? "",
      );
      expect(filed.goal).toBe(`${PIECE_TASK_GOAL}: ${PLANNER.drag}.`);
      expect(filed.startPolicy).toBe("on-request");
      expect(JSON.stringify(filed.intent)).toContain(PLANNER.week);
      expect(filed.events.map((event) => event.kind)).not.toContain("dispatched");
      await picture(page, "piece-waits");
    });

    await test.step("by touch, one press does the same for another Piece", async () => {
      await setTouchScreen(page, true);
      const [width = 0, height = 0] = await tree(page).evaluate(() => [
        window.innerWidth,
        window.innerHeight,
      ]);
      // What a 411 by 914 Android phone leaves the card's page.
      await setCardSize(page, 348, 610);
      await pressIn(colour);
      await expect(colour).toBeInViewport({ ratio: 0.99 });
      await pressIn(taskButton(page));
      await expect(rowSource(colour)).toHaveText(new RegExp(` · ${waits}$`));
      expect(taskOf(PLANNER.colour)).not.toBe(taskOf(PLANNER.drag));
      expect(await onBoard(page)).toHaveLength(2);
      await expect(taskButton(page)).not.toHaveAttribute("aria-disabled");
      for (const part of [colour, taskButton(page)]) {
        await expect(part).toBeInViewport({ ratio: 0.99 });
      }
      await picture(page, "piece-phone");
      await setCardSize(page, width, height);
      await picture(page, "piece-touch");
    });

    await launched.close();
    launched = await launchApp({ userDataDir, withMockProvider: true, scenarios: [pieceTask] });

    await test.step("after a restart the row keeps its key, and says the task runs once the captain starts it", async () => {
      const again = launched.page;
      await openTree(launched);
      const kept = row(again, PLANNER.drag);
      await expect(rowSource(kept)).toHaveText(`${taskOf(PLANNER.drag)} · ${waits}`);
      const id = (await onBoard(again)).find((task) => task.title === PLANNER.drag)?.id ?? "";
      const started = await again.evaluate(
        (taskId) => window.infinitary.task.run(taskId, "start-task"),
        id,
      );
      expect(started.ok).toBe(true);
      await expect(rowSource(kept)).toHaveText(
        `${taskOf(PLANNER.drag)} · ${m.pennyPanelTaskRuns()}`,
      );
      await pressIn(kept);
      await picture(again, "piece-runs");
      if (evidenceDir()) {
        await heroShot(launched.app, again, {
          region: shownEntry(again),
          name: "idea-tree-piece-to-task",
        });
      }
    });

    await test.step("T on a Piece with a task opens the task", async () => {
      await key(launched.page, "t");
      await expect(recordCard(launched.page)).toContainText(String(taskOf(PLANNER.drag)));
    });
  } finally {
    await launched.close();
  }
});

// docs/idea-tree.md, "From a Piece to a task": a dropped task left its Piece with no way to ask again.
test("a Piece whose task was dropped can ask for another, and the first mate files it", async () => {
  const userDataDir = scratchDir("infinitary-idea-tree-dropped-");
  seedPlanner(userDataDir, { dropped: true });
  const launched = await launchApp({ userDataDir, withMockProvider: true, scenarios: [pieceTask] });
  const task = () =>
    savedTree(userDataDir).rows.find((saved) => saved.title === DROPPED_PIECE)?.task;
  try {
    const { page } = launched;
    await openTree(launched);
    const piece = row(page, DROPPED_PIECE);
    const first = task();
    await pressIn(piece);
    await expect(rowSource(piece)).toHaveText(`${first} · ${m.pennyPanelTaskDropped()}`);
    await picture(page, "piece-dropped");
    await expect(taskButton(page)).toContainText(m.pennyPanelMakeTask());

    await key(page, "t");
    await expect(rowSource(piece)).toHaveText(new RegExp(` · ${m.pennyPanelTaskWaits()}$`));
    expect(task()).not.toBe(first);
    await expect(rowSource(piece)).toHaveText(`${task()} · ${m.pennyPanelTaskWaits()}`);
    await picture(page, "piece-asked-again");
  } finally {
    await launched.close();
  }
});

/** Five options near the most an option may be, 80 characters, which a phone draws on two lines or more. */
const LONG_OPTIONS = [
  "Show the whole week in one column a day, with each shift as tall as it is long",
  "Keep the last week the tablet loaded, so the shop can read it with no connection",
  "Turn the screen with the tablet, and keep the day you were reading in the middle",
  "Make every shift big enough to press with a floury thumb, at forty four pixels",
  "Dim the screen after ten minutes on the counter, and wake it when touched again",
];

/**
 * docs/idea-tree.md, "Keys", from the hunt for faults a person would hit: K
 * kept choices nobody meant to keep, and a click could stop the keys. Under
 * Vim's keys, which a new Penny starts with, the app has uses of its own for
 * J and K, so the journey runs under them.
 */
test("K moves up until the open choice's row is selected, and the keys go on after a click on Keep, Reverse and World", async () => {
  const userDataDir = scratchDir("infinitary-idea-tree-keys-");
  seedPlanner(userDataDir, { choices: true });
  const launched = await launchApp({ userDataDir, withMockProvider: true, keys: "new-profile" });
  try {
    const { page } = launched;
    await openTree(launched);
    const triage = (count: number) =>
      expect(triageCount(page)).toHaveAttribute("data-penny-triage", String(count));

    await test.step("with a choice open two rows up, K moves up a row and answers nothing, and R answers nothing", async () => {
      await key(page, "n");
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.print);
      await key(page, "ArrowDown");
      await key(page, "ArrowDown");
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.cut[1]);
      await expect(choiceCard(page)).toContainText(CHOICES.print.what);
      await picture(page, "choice-open-selection-elsewhere");
      await key(page, "k");
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.cut[0]);
      await triage(3);
      await key(page, "r");
      await triage(3);
      await expect(choiceCard(page)).toContainText(CHOICES.print.what);
      await key(page, "j");
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.cut[1]);
      await key(page, "k");
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.cut[0]);
    });

    await test.step("on the choice's own row K keeps it", async () => {
      await key(page, "k");
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.print);
      await triage(3);
      await key(page, "k");
      await triage(2);
      await expect(choiceCard(page)).toContainText(CHOICES.colours.what);
    });

    await test.step("after a click on Reverse, whose next choice hangs on another row, N still opens the next", async () => {
      await clickButton(reverseButton(page));
      await expect(choiceCard(page)).toContainText(CHOICES.storage.what);
      await expect.poll(() => rowsHoldKeys(page)).toBe(true);
      await page.keyboard.press("k");
      await triage(0);
      await page.keyboard.press("u");
      await triage(1);
    });

    await test.step("after a click on Keep that leaves no choice, the arrows still walk the rows", async () => {
      await clickButton(keepButton(page));
      await triage(0);
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.board);
      await page.keyboard.press("ArrowDown");
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.drag);
    });

    await test.step("after a click on World in the path, which takes the path away, the arrows still walk the rows", async () => {
      await pressIn(row(page, PLANNER.week));
      await key(page, "Enter");
      await expect(focusHead(page)).toContainText(PLANNER.week);
      await clickButton(crumbs(page).first());
      await expect(focusHead(page)).toContainText(PLANNER.world);
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.secret);
      await page.keyboard.press("ArrowDown");
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.who);
    });
  } finally {
    await launched.close();
  }
});

test("a cut keeps a closed row closed and works at the top of the view, an idea typed after it lands in sight, and U takes back each press, newest first", async () => {
  const userDataDir = scratchDir("infinitary-idea-tree-undo-");
  seedPlanner(userDataDir, { longOptions: true });
  let launched = await launchApp({ userDataDir, withMockProvider: true });
  const IDEA = "Scan the barcode instead";
  const parentOf = (title: string) => {
    const { rows: saved } = savedTree(userDataDir);
    const parent = saved.find((entry) => entry.title === title)?.parent;
    return saved.find((entry) => entry.id === parent)?.title;
  };
  try {
    const { page } = launched;
    await openTree(launched);
    const board = row(page, PLANNER.board);
    const week = row(page, PLANNER.week);

    await test.step("D on a closed row leaves it closed, and U adds it back still closed", async () => {
      await pressIn(board);
      await key(page, "ArrowLeft");
      await expect(row(page, PLANNER.drag)).toHaveCount(0);
      await key(page, "d");
      await expect(board).toHaveAttribute("data-cut", "");
      await expect(row(page, PLANNER.drag)).toHaveCount(0);
      await key(page, "u");
      await expect(board).not.toHaveAttribute("data-cut");
      await expect(row(page, PLANNER.drag)).toHaveCount(0);
      // Taken back, not added back: the add-back meter counts neither.
      await expect(meter(page)).toHaveAttribute("data-penny-meter", "0/10");
      await expect(undoLast(page)).toHaveCount(0);
      await key(page, "ArrowRight");
      await expect(row(page, PLANNER.drag)).toHaveCount(1);
    });

    await test.step("an idea typed after a cut goes under the nearest row above that is not cut, and shows", async () => {
      await pressIn(row(page, PLANNER.drag));
      await key(page, "d");
      await pressIn(board);
      await key(page, "d");
      // A row that is not cut itself, inside the cut branch, once that is opened.
      await key(page, "ArrowRight");
      await pressIn(row(page, PLANNER.colour));
      await focusOn(ideaField(page));
      await typeInto(ideaField(page), IDEA);
      await pressKey(ideaField(page), "Enter");
      await expect(rowLevel(row(page, IDEA))).toHaveAttribute("data-penny-level", "part");
      await expect(row(page, IDEA)).toBeInViewport({ ratio: 0.9 });
      await expect.poll(() => parentOf(IDEA)).toBe(PLANNER.week);
      await picture(page, "idea-after-a-cut");
    });

    await test.step("U takes back the idea, then each cut", async () => {
      await key(page, "u");
      await expect(row(page, IDEA)).toHaveCount(0);
      await expect.poll(() => parentOf(IDEA)).toBeUndefined();
      await key(page, "u");
      await expect(board).not.toHaveAttribute("data-cut");
      await expect(row(page, PLANNER.drag)).toHaveAttribute("data-cut", "");
      await key(page, "u");
      await expect(row(page, PLANNER.drag)).not.toHaveAttribute("data-cut");
      await expect(undoLast(page)).toHaveCount(0);
    });

    await test.step("a picked option is added once however often it is picked, and U takes back it, a review and a step", async () => {
      await pressIn(board);
      await key(page, "1");
      await key(page, "1");
      await expect(row(page, BOARD_OPTIONS[0])).toHaveCount(1);
      await key(page, "w");
      await expect(board).toHaveAttribute("data-review", "reviewed");
      await pressKey(step(page, 0), "Enter");
      await expect(step(page, 0)).toHaveAttribute("aria-pressed", "true");
      await key(page, "u");
      await expect(step(page, 0)).toHaveAttribute("aria-pressed", "false");
      await key(page, "u");
      await expect(board).toHaveAttribute("data-review", "unreviewed");
      await key(page, "u");
      await expect(row(page, BOARD_OPTIONS[0])).toHaveCount(0);
      await expect(undoLast(page)).toHaveCount(0);
    });

    await test.step("a cut row at the top of the view is struck through, and D adds it back and cuts it there", async () => {
      await pressIn(week);
      await key(page, "d");
      await key(page, "Enter");
      const head = focusHead(page);
      await expect(head).toContainText(PLANNER.week);
      const words = head.locator("[data-penny-title]");
      await key(page, "ArrowUp");
      await expect(head).toHaveAttribute("data-selected", "");
      await picture(page, "cut-row-on-top");
      if (evidenceDir()) {
        await heroShot(launched.app, page, {
          region: shownEntry(page),
          name: "idea-tree-lost-presses",
        });
      }
      await expect(words).toHaveCSS("text-decoration-line", "line-through");
      await key(page, "d");
      await expect(head).not.toHaveAttribute("data-cut");
      await expect(words).toHaveCSS("text-decoration-line", "none");
      await key(page, "d");
      await expect(head).toHaveAttribute("data-cut", "");
      await setTouchScreen(page, true);
      await pressIn(cutButton(page));
      await expect(head).not.toHaveAttribute("data-cut");
      await setTouchScreen(page, false);
      await key(page, "Backspace");
    });

    await test.step("on a phone an option of about 80 characters shows whole", async () => {
      await setTouchScreen(page, true);
      // What a 411 by 914 Android phone leaves the card's page.
      await setCardSize(page, 348, 610);
      await pressIn(row(page, PLANNER.tablet));
      await expect(options(page)).toHaveCount(LONG_OPTIONS.length);
      await options(page).last().scrollIntoViewIfNeeded();
      await picture(page, "long-options-phone");
      await expect(options(page).locator("span")).toHaveText(LONG_OPTIONS);
      expect(await cutOptions(page)).toEqual([]);
      await pressIn(reviewButton(page));
      await expect
        .poll(
          () => {
            const { rows: saved, view } = savedTree(userDataDir);
            const selected = saved.find((entry) => entry.id === view.sel);
            return { selected: selected?.title, review: selected?.review };
          },
          { message: "the mark and the place are saved before the quit" },
        )
        .toEqual({ selected: PLANNER.tablet, review: "reviewed" });
    });

    await launched.close();
    launched = await launchApp({ userDataDir, withMockProvider: true });

    await test.step("after a restart U takes back the last press before it", async () => {
      const again = launched.page;
      await openTree(launched);
      const tablet = row(again, PLANNER.tablet);
      await expect(tablet).toHaveAttribute("data-review", "reviewed");
      await key(again, "u");
      await expect(tablet).toHaveAttribute("data-review", "unreviewed");
    });
  } finally {
    await launched.close();
  }
});

// docs/idea-tree.md, "Taking back a press": what the first mate changed since stays.
test("a typed idea the first mate has since given a reason stays when U is pressed", async () => {
  const userDataDir = scratchDir("infinitary-idea-tree-kept-");
  seedPlanner(userDataDir);
  const launched = await launchApp({
    userDataDir,
    withMockProvider: true,
    scenarios: [typedIdeaReason],
  });
  const { title, source } = TYPED_IDEA;
  try {
    const { page } = launched;
    await openTree(launched);
    await pressIn(row(page, PLANNER.week));
    await focusOn(ideaField(page));
    await typeInto(ideaField(page), title);
    await pressKey(ideaField(page), "Enter");
    await expect(row(page, title)).toHaveCount(1);
    await expect(undoLast(page)).toHaveCount(1);

    await askFirstmate(page, `Penny, ${TYPED_IDEA_PROMPT_MARKER}`);
    await pressIn(row(page, title));
    await expect(reasonLine(page)).toContainText(source);

    await key(page, "u");
    // The next key's answer is drawn after U's, so a row U took away is gone by then.
    await key(page, "ArrowUp");
    await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.week);
    await picture(page, "typed-idea-with-a-reason");
    await expect(row(page, title)).toHaveCount(1);
    await expect(undoLast(page)).toHaveCount(0);
    expect(savedTree(userDataDir).rows.find((saved) => saved.title === title)?.source).toBe(source);
  } finally {
    await launched.close();
  }
});

// docs/idea-tree.md, "The tree": the first mate's rewording lost the person's own words.
test("a row the first mate reworded still shows the words the captain typed and the reason it replaced", async () => {
  const userDataDir = scratchDir("infinitary-idea-tree-words-");
  seedPlanner(userDataDir);
  const launched = await launchApp({ userDataDir, withMockProvider: true, scenarios: [tidyWords] });
  try {
    const { page } = launched;
    await openTree(launched);
    await pressIn(row(page, PLANNER.week));
    await expect(replacedWords(page)).toHaveCount(0);
    await focusOn(ideaField(page));
    await typeInto(ideaField(page), TYPED_IDEA.title);
    await pressKey(ideaField(page), "Enter");
    await expect(row(page, TYPED_IDEA.title)).toHaveCount(1);

    await askFirstmate(page, `Penny, ${TIDY_PROMPT_MARKER}`);
    await pressIn(row(page, TIDIED.title));
    await picture(page, "reworded-idea");
    await expect(replacedWords(page)).toHaveText([m.pennyPanelBefore({ words: TYPED_IDEA.title })]);
    if (evidenceDir()) {
      await heroShot(launched.app, page, {
        region: shownEntry(page),
        name: "idea-tree-keeps-words",
      });
    }

    await pressIn(row(page, PLANNER.week));
    await expect(reasonLine(page)).toContainText(TIDIED.source);
    await picture(page, "reworded-reason");
    await expect(replacedWords(page)).toHaveText([
      m.pennyPanelBefore({ words: `${WEEK_REASON.owner} · ${WEEK_REASON.source}` }),
    ]);
  } finally {
    await launched.close();
  }
});

// docs/idea-tree.md, "The card": rows no tree could draw vanished without a word.
test("saved rows the card cannot draw are counted on it, and a tree whose World row cannot be read is not shown as an empty one", async () => {
  const userDataDir = scratchDir("infinitary-idea-tree-unshown-");
  seedPlanner(userDataDir);
  giveNewerLevel(userDataDir, PLANNER.tablet);
  let launched = await launchApp({ userDataDir, withMockProvider: true });
  try {
    await test.step("one unreadable row is counted, and the rest of the tree draws", async () => {
      const { page } = launched;
      await openTree(launched);
      await expect(everyRow(page)).toHaveCount(PLANNER_ROWS.length - 1);
      await picture(page, "unshown-row");
      await expect(unshownCount(page)).toHaveAttribute("data-penny-unshown", "1");
      await expect(unshownCount(page)).toHaveText(m.pennyPanelUnshown({ count: 1 }));
    });

    await launched.close();
    giveNewerLevel(userDataDir, PLANNER.world);
    launched = await launchApp({ userDataDir, withMockProvider: true });

    await test.step("without its World row the rail row stays, and the card says every row is still saved", async () => {
      const { page } = launched;
      await openTree(launched);
      await expect(everyRow(page)).toHaveCount(0);
      await picture(page, "unshown-tree");
      await expect(unshownCount(page)).toHaveAttribute(
        "data-penny-unshown",
        String(PLANNER_ROWS.length + 1),
      );
      await expect(treePanel(page)).toHaveJSProperty("hidden", false);
      await expect(railRow(page)).toContainText(m.pennyPanelTitle());
    });
  } finally {
    await launched.close();
  }
});

test("an idea the full store refuses is back in its field, with the card saying it is not saved", async () => {
  const userDataDir = scratchDir("infinitary-idea-tree-full-");
  seedPlanner(userDataDir, { full: true });
  const launched = await launchApp({ userDataDir, withMockProvider: true });
  const IDEA = "Swap shifts from the phone";
  try {
    const { page } = launched;
    await openTree(launched);
    await focusOn(ideaField(page));
    await typeInto(ideaField(page), IDEA);
    await pressKey(ideaField(page), "Enter");
    await expect(tree(page).getByRole("status")).toHaveText(m.pennyPanelNotSaved());
    await expect(row(page, IDEA)).toHaveCount(0);
    await expect(ideaField(page)).toHaveValue(IDEA);
    await picture(page, "idea-refused");
    expect(savedTree(userDataDir).rows.map((saved) => saved.title)).not.toContain(IDEA);
  } finally {
    await launched.close();
  }
});

test("an empty tree shows only its field, the first idea typed is the World row, and the card follows the theme and the language", async () => {
  const launched = await launchApp({ withMockProvider: true });
  try {
    const { app, page } = launched;
    await resizeWindow(app, page, WINDOW);
    await pressWindowKey(app, "t", ["meta"]);
    await expect(treeCard(page)).toBeVisible();

    const WORLD = "Every corner shop has fresh bread by seven";
    const SECRET = "Bakers lose the morning to deliveries";

    await test.step("with no row the card is the field alone, with the keyboard in it, and the panel keeps off its rail", async () => {
      await expect(ideaField(page)).toBeVisible();
      await expect(everyRow(page)).toHaveCount(0);
      await expect(focusHead(page)).toHaveCount(0);
      await expect(triageCount(page)).toHaveCount(0);
      await expect(treePanel(page)).toHaveJSProperty("hidden", true);
      await picture(page, "empty");
      await untilFocused(ideaField(page));
      await pressKey(ideaField(page), "Enter");
      await expect(focusHead(page)).toHaveCount(0);
    });

    await test.step("the first idea typed becomes the World row, which D cannot cut", async () => {
      await typeInto(ideaField(page), WORLD);
      await pressKey(ideaField(page), "Enter");
      await expect(focusHead(page)).toContainText(m.pennyPanelLevelWorld());
      await expect(focusHead(page)).toContainText(WORLD);
      await expect(treePanel(page)).toHaveJSProperty("hidden", false);
      await expect(meter(page)).toHaveAttribute("data-penny-meter", "0/0");
      await expect(meter(page)).not.toHaveAttribute("data-warn");
      await key(page, "d");
      await expect(meter(page)).toHaveAttribute("data-penny-meter", "0/0");
      await setTouchScreen(page, true);
      await expect(reviewButton(page)).toBeVisible();
      await expect(cutButton(page)).toHaveCount(0);
      await setTouchScreen(page, false);
      await expect(triageCount(page)).toHaveAttribute("data-penny-triage", "0");
      await expect(waitingCount(page)).toHaveAttribute("data-penny-waiting", "0");
    });

    await test.step("the next idea goes under it, one level down", async () => {
      await focusOn(ideaField(page));
      await typeInto(ideaField(page), SECRET);
      await pressKey(ideaField(page), "Enter");
      await expect(rowLevel(row(page, SECRET))).toHaveAttribute("data-penny-level", "secret");
      await expect(rowSource(row(page, SECRET))).toHaveText(m.pennyPanelYouSaid());
    });

    await test.step("the yellow of a changed row is the dark theme's, then the light theme's", async () => {
      expect(await tokenColor(page, "--review-changed")).toBe(YELLOW_DARK);
      await page.evaluate(async () => {
        const appearance = await window.infinitary.settings.getAppearance();
        await window.infinitary.settings.setAppearance({ ...appearance, theme: "light" });
      });
      await expect.poll(() => tokenColor(page, "--review-changed")).toBe(YELLOW_LIGHT);
      await picture(page, "light");
    });

    // docs/idea-tree.md, "On a phone": an Android phone's card is --bg-3 itself.
    await test.step("in the light theme the selected row's fill and the meter's track show on an Android phone's card", async () => {
      await pressIn(row(page, SECRET));
      for (const part of [row(page, SECRET), meterTrack(page)]) {
        expect(await fillOver(part, "--bg-3")).toBeGreaterThan(SEEN);
      }
    });

    await test.step("in German the card's words are the catalog's German", async () => {
      await page.evaluate(async () => {
        const appearance = await window.infinitary.settings.getAppearance();
        await window.infinitary.settings.setAppearance({ ...appearance, language: "de" });
      });
      await expect(page.locator("html")).toHaveAttribute("lang", "de");
      await expect(ideaField(page)).toHaveAttribute("placeholder", german.pennyPanelTell);
      await expect(focusHead(page)).toContainText(german.pennyPanelLevelWorld);
      await expect(rowLevel(row(page, SECRET))).toHaveText(german.pennyPanelLevelSecret);
      await expect(rowSource(row(page, SECRET))).toHaveText(german.pennyPanelYouSaid);
    });
  } finally {
    await launched.close();
  }
});
