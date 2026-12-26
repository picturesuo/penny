import { expect, type Page, test } from "@playwright/test";
import { IDEA_TREE_PANEL } from "../../penny/tree/ideaTree";
import { ROW_PREFIX, type Row, rowValue } from "../../penny/tree/model";
import german from "../../src/shared/i18n/messages/de/penny.json" with { type: "json" };
import * as m from "../../src/shared/i18n/messages.generated";
import { scratchDir } from "../helpers/scratchDirs";
import { chooseSize } from "./captureMarkers";
import {
  act,
  branchName,
  branchNames,
  everyRow,
  expectReading,
  field,
  heading,
  leaf,
  leaves,
  litLeaves,
  meter,
  mode,
  OPEN_IDEA_TREE,
  overlaps,
  pick,
  picks,
  pointAt,
  pressOn,
  reading,
  reasons,
  row,
  rows,
  savedTree,
  selectedRow,
  steps,
  titles,
  total,
  tree,
  treeHoldsKeys,
} from "./ideaTree";
import {
  evidenceDir,
  FINISHED_PIECE,
  GROVE,
  key,
  LONG_OPTIONS,
  MERGE_TASK,
  mergeCard,
  openTree,
  PLANNER_ROWS,
  picture,
  seedGrove,
  seedPlanner,
  WINDOW,
} from "./ideaTreePlanner";
import { askFirstmate } from "./lastTurn";
import { launchApp } from "./launch";
import { resizeWindow } from "./layout";
import { heroShot } from "./pictures";
import { promptInput } from "./prompt";
import { recordCard } from "./rails";
import {
  BAKERY,
  BAKERY_PROMPT_MARKER,
  bakeryTree,
  IDEA_TREE_PROMPT_MARKER,
  ideaTree,
  MERGE_AS_CHOICE,
  MISSING_ROW,
  PIECE_TASK_GOAL,
  pieceTask,
  TYPED_IDEA,
  TYPED_IDEA_PROMPT_MARKER,
  typedIdeaReason,
  WHOLE_TREE_PROMPT_MARKER,
  wholeTree,
} from "./scenarios/ideaTree";
import { shownCard, shownEntry } from "./stack";
import { BOARD_OPTIONS, CHOICES, PLANNER, WEEK_REASON } from "./weekPlanner";
import { commandSearch, focusOn, pressKey, pressWindowKey, typeInto } from "./windowKeys";

/**
 * The idea tree as Penny's window (docs/idea-tree.md, "The window"), in the
 * built app over the real store: the whole tree drawn, one place to read, its
 * keys and its presses, and the first mate filling it through its `idea_tree`
 * tool.
 *
 * The tree is a week planner for small shops, written before the app starts
 * through the tool's own writers (`penny/tree/ideaTree.ts`), so each test owns
 * the tree it reads; the first test has the stand-in first mate write it.
 */

/** The planner's rows in its window, World row first; its cut rows wait behind one line. */
const DRAWN = [
  PLANNER.world,
  ...PLANNER_ROWS.filter((title) => !(PLANNER.cut as readonly string[]).includes(title)),
];
const LEAVES = [PLANNER.drag, PLANNER.colour, PLANNER.print, PLANNER.tablet].sort();

const leafTitles = async (page: Page) =>
  (
    await leaves(page).evaluateAll((all) => all.map((one) => one.getAttribute("data-title") ?? ""))
  ).sort();

const saved = (userDataDir: string, title: string) =>
  savedTree(userDataDir).rows.find((entry) => entry.title === title);

/**
 * Opens the Week board row, two branches down, as a hand does: Escape out to
 * the whole tree, each branch's name, then its title. `reads` is what the
 * window says there, the row itself or a choice that waits on it.
 */
async function openBoard(page: Page, reads: string = PLANNER.board): Promise<void> {
  for (let out = 0; out < 4; out++)
    if ((await branchName(page, PLANNER.week).count()) === 0) await key(page, "Escape");
  await pressOn(page, branchName(page, PLANNER.week));
  await pressOn(page, branchName(page, PLANNER.board));
  await pressOn(page, act(page, "row"));
  await expect(heading(page)).toHaveText(reads);
}

/** Writes a row as another window does, which this one hears of from the store. */
const writeRow = (page: Page, one: Row): Promise<void> =>
  page.evaluate(
    async ([extensionId, at, value]) => {
      await window.infinitary.plugins.db.request({
        op: "set",
        extensionId,
        key: at,
        value: JSON.parse(value),
      });
    },
    [IDEA_TREE_PANEL, `${ROW_PREFIX}${one.id}`, JSON.stringify(rowValue(one))] as const,
  );

async function say(page: Page, words: string): Promise<void> {
  await focusOn(field(page));
  await typeInto(field(page), words);
  await pressKey(field(page), "Enter");
}

test("told what the person is building, the first mate fills the tree, which grows in the window whole, and a merge it records as a choice is refused", async () => {
  const launched = await launchApp({ withMockProvider: true, scenarios: [ideaTree] });
  try {
    const { page, userDataDir, mockProvider } = launched;
    await expect(tree(page)).toHaveCount(0);
    await askFirstmate(page, `Penny, ${IDEA_TREE_PROMPT_MARKER}`);

    await test.step("every leaf it wrote is drawn, and no cut one", async () => {
      await expect(tree(page)).toBeVisible();
      await expect(leaves(page)).toHaveCount(LEAVES.length);
      expect(await leafTitles(page)).toEqual(LEAVES);
      expect(await titles(page)).toEqual(DRAWN);
      await picture(page, "filled-by-first-mate");
    });

    await test.step("the choice that ranks first is what the window reads, and the options it gave are on their row", async () => {
      await expect(heading(page)).toHaveText(CHOICES.print.what);
      await expect(act(page, "next")).toHaveText(m.pennyTreeToTriage({ count: 3 }));
      await openBoard(page, CHOICES.storage.what);
      await pressOn(page, pick(page, 1));
      await openBoard(page);
      expect(await picks(page).evaluateAll((all) => all.map((one) => one.dataset.title))).toEqual([
        ...BOARD_OPTIONS,
      ]);
    });

    await test.step("the merge recorded as a choice and the rows under a missing row were refused in words, and wrote nothing", async () => {
      const served = (mockProvider?.requestBodies() ?? []).join("\n");
      expect(served).toContain("A merge is never a choice card");
      expect(served).toContain(`No row has the id ${MISSING_ROW}.`);
      const kept = savedTree(userDataDir);
      expect(kept.choices.map((choice) => choice.what).sort()).toEqual(
        Object.values(CHOICES)
          .map((choice) => choice.what)
          .sort(),
      );
      expect(kept.choices.map((choice) => choice.what)).not.toContain(MERGE_AS_CHOICE);
      expect(kept.rows).toHaveLength(PLANNER_ROWS.length + 1);
    });
  } finally {
    await launched.close();
  }
});

type Growth = { grew: number; totals: string[]; moved: boolean };

/** Notes from now on how often the tree grows, each total it shows while it does, and whether anything in it moves. */
const watchGrowth = (page: Page) =>
  page.evaluate(() => {
    const growth: Growth = { grew: 0, totals: [], moved: false };
    (window as { growth?: Growth }).growth = growth;
    let growing = false;
    const look = () => {
      const picture = document.querySelector("[data-penny-tree] [data-grow]");
      if (picture && !growing) growth.grew += 1;
      growing = picture !== null;
      if (!picture) return;
      const total = document.querySelector("[data-penny-total]")?.textContent ?? "";
      if (growth.totals.at(-1) !== total) growth.totals.push(total);
      if (picture.getAnimations({ subtree: true }).some((one) => one instanceof CSSAnimation))
        growth.moved = true;
    };
    look();
    new MutationObserver(look).observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
    });
  });
const growthOf = (page: Page) =>
  page.evaluate(() => (window as { growth?: Growth }).growth as Growth);

// Point 9 of the approved plan: the tree grows one level at a time when first made, and reduced motion draws it at once.
test("a tree the first mate makes grows one level at a time with its count, never again after an edit or a restart, and under reduced motion it draws at once", async () => {
  const userDataDir = scratchDir("infinitary-idea-tree-grows-");
  let launched = await launchApp({ userDataDir, withMockProvider: true, scenarios: [wholeTree] });
  const grown = String(LEAVES.length);
  try {
    await test.step("the count climbs with the levels: the tablet, then the print view, then the board's two", async () => {
      const { page } = launched;
      await watchGrowth(page);
      await askFirstmate(page, `Penny, ${WHOLE_TREE_PROMPT_MARKER}`);
      await expect(total(page)).toHaveText(grown);
      expect(await growthOf(page)).toEqual({
        grew: 1,
        totals: ["0", "1", "2", grown],
        moved: true,
      });
    });

    await test.step("a leaf cut later draws the tree again without growing it", async () => {
      const { page } = launched;
      await expect(tree(page).locator("[data-grow]")).toHaveCount(0);
      await pressOn(page, leaf(page, PLANNER.print));
      await key(page, "d");
      await expect(leaf(page, PLANNER.print)).toHaveCount(0);
      expect((await growthOf(page)).grew).toBe(1);
    });

    await launched.close();
    launched = await launchApp({ userDataDir, withMockProvider: true });

    await test.step("after a restart it is there whole at once", async () => {
      const { page } = launched;
      await watchGrowth(page);
      await expect(leaves(page)).toHaveCount(LEAVES.length - 1);
      await expect(total(page)).toHaveText(String(LEAVES.length - 1));
      expect((await growthOf(page)).grew).toBe(0);
    });
  } finally {
    await launched.close();
  }

  const calm = await launchApp({ withMockProvider: true, scenarios: [wholeTree] });
  try {
    await calm.page.emulateMedia({ reducedMotion: "reduce" });
    await watchGrowth(calm.page);
    await askFirstmate(calm.page, `Penny, ${WHOLE_TREE_PROMPT_MARKER}`);
    await expect(leaves(calm.page)).toHaveCount(LEAVES.length);
    expect(await growthOf(calm.page)).toEqual({ grew: 1, totals: [grown], moved: false });
  } finally {
    await calm.close();
  }
});

test("the whole tree is in the window, pointing at a leaf shows why it is there, a branch opens as the tree, and the keys walk it all", async () => {
  const userDataDir = scratchDir("infinitary-idea-tree-window-");
  seedPlanner(userDataDir);
  const launched = await launchApp({ userDataDir, withMockProvider: true });
  try {
    const { app, page } = launched;
    await resizeWindow(app, page, WINDOW);

    await test.step("the window draws every leaf at once, counts them, and says no owner or source until one is pointed at", async () => {
      await expect(leaves(page)).toHaveCount(LEAVES.length);
      expect(await leafTitles(page)).toEqual(LEAVES);
      await expect(total(page)).toHaveText(String(LEAVES.length));
      await expect(reading(page)).not.toContainText(WEEK_REASON.owner);
      await expect(branchName(page, PLANNER.week)).toBeVisible();
      await picture(page, "whole");
      if (evidenceDir()) {
        await heroShot(app, page, { region: tree(page), name: "idea-tree-window" });
      }
    });

    await test.step("pointing at a leaf lights it and shows who asked, why and the need it serves", async () => {
      await pointAt(page, leaf(page, PLANNER.colour));
      await expectReading(page, PLANNER.colour);
      await expect(reasons(page)).toHaveText([
        `${WEEK_REASON.owner} · ${WEEK_REASON.source}`,
        PLANNER.week,
      ]);
      expect(await litLeaves(page)).toEqual([PLANNER.colour]);
      await picture(page, "leaf-pointed");
      await pointAt(page, leaf(page, PLANNER.tablet));
      await expect(reasons(page).first()).toHaveText(m.pennyTreeWhyMissing());
    });

    await test.step("its key puts the keyboard on the plain list, which says each row's level, state and reason", async () => {
      await page.mouse.move(2, 200);
      await pressWindowKey(app, "t", ["meta"]);
      await expect.poll(() => treeHoldsKeys(page)).toBe(true);
      await expect(rows(page)).toHaveRole("listbox");
      expect(await titles(page)).toEqual(DRAWN);
      for (const [title, words] of [
        [PLANNER.world, m.pennyTreeLevelWorld()],
        [PLANNER.week, m.pennyTreeLevelNeed()],
        // The board's two and the print view, though no dot of its own stands for the Need.
        [PLANNER.week, m.pennyTreeLeavesCount({ count: 3, built: "0" })],
        [PLANNER.drag, m.pennyTreeLevelPiece()],
        [PLANNER.drag, m.pennyTreeToBuild()],
        [PLANNER.colour, WEEK_REASON.source],
        [PLANNER.tablet, m.pennyTreeWhyMissing()],
      ] as const)
        await expect(row(page, title)).toContainText(words);
    });

    await test.step("the arrows walk the tree, and the list names the row they are on", async () => {
      await key(page, "ArrowUp");
      await expect(selectedRow(page)).toHaveAttribute("data-title", PLANNER.who);
      await key(page, "ArrowUp");
      await expect(selectedRow(page)).toHaveAttribute("data-title", PLANNER.tablet);
      await expect(rows(page)).toHaveAttribute(
        "aria-activedescendant",
        (await selectedRow(page).getAttribute("id")) ?? "",
      );
      await key(page, "ArrowRight");
      await expect(selectedRow(page)).toHaveAttribute("data-title", PLANNER.week);
      await expectReading(page, PLANNER.week);
      await key(page, "ArrowDown");
      await expect(selectedRow(page)).toHaveAttribute("data-title", PLANNER.who);
      await key(page, "ArrowUp");
    });

    await test.step("Enter opens a branch as the whole tree, Escape goes back out, and the last Escape leaves the key to the app", async () => {
      await key(page, "ArrowRight");
      await key(page, "Enter");
      await expect(total(page)).toHaveText("3");
      await expectReading(page, PLANNER.week);
      expect(await titles(page)).toEqual([
        PLANNER.week,
        PLANNER.board,
        PLANNER.drag,
        PLANNER.colour,
        PLANNER.print,
      ]);
      await picture(page, "branch-opened");
      await key(page, "Escape");
      await expect(total(page)).toHaveText(String(LEAVES.length));
    });

    await test.step("a leaf opens on Enter with a way back, and a branch by its name", async () => {
      await key(page, "ArrowUp");
      await key(page, "ArrowUp");
      await key(page, "Enter");
      expect(await mode(page)).toBe("leaf");
      await expectReading(page, PLANNER.tablet);
      await key(page, "Escape");
      expect(await mode(page)).toBe("whole");
      await pressOn(page, branchName(page, PLANNER.week));
      await expect(total(page)).toHaveText("3");
      await pressOn(page, act(page, "whole"));
      await expect(total(page)).toHaveText(String(LEAVES.length));
    });

    // The app's window is never narrower than 960, so 700 is that window at a larger Size.
    await test.step("at 1000 and at 700 pixels wide nothing covers anything else", async () => {
      for (const [width, size] of [
        [1280, 100],
        [1000, 100],
        [700, 150],
      ] as const) {
        if (size !== 100) await chooseSize(app, page, size);
        await resizeWindow(app, page, { width: (width * size) / 100, height: (760 * size) / 100 });
        await expect.poll(() => overlaps(page), { message: `${width} wide, at rest` }).toEqual([]);
        await picture(page, `whole-${width}`);
        await openBoard(page);
        await expect.poll(() => overlaps(page), { message: `${width} wide, a leaf` }).toEqual([]);
        await picture(page, `leaf-${width}`);
        await key(page, "Escape");
        await pressOn(page, act(page, "whole"));
      }
    });
  } finally {
    await launched.close();
  }
});

// Points 9 and 10 of the approved plan: past 150 leaves each part draws as one dot sized by its count.
test("a tree of more than 150 leaves draws each part as one dot sized by its count, the counts add up, and a branch opens to its leaves", async () => {
  const userDataDir = scratchDir("infinitary-idea-tree-large-");
  seedGrove(userDataDir);
  const launched = await launchApp({ userDataDir, withMockProvider: true });
  const { needs, parts, pieces } = GROVE;
  try {
    const { app, page } = launched;
    await openTree(launched);
    const dots = () =>
      leaves(page).evaluateAll((all) =>
        all.map((one) => ({
          count: Number(one.getAttribute("data-count")),
          size: Number(one.getAttribute("r")),
        })),
      );
    await expect(total(page)).toHaveText(String(needs * parts * pieces + GROVE.lone));
    const drawn = await dots();
    expect(drawn.reduce((sum, { count }) => sum + count, 0)).toBe(
      needs * parts * pieces + GROVE.lone,
    );
    const one = drawn.find(({ count }) => count === 1);
    const many = drawn.find(({ count }) => count === pieces);
    expect(many?.size).toBeGreaterThan(one?.size ?? Number.POSITIVE_INFINITY);
    await picture(page, "large");
    for (const width of [1000, 960]) {
      await resizeWindow(app, page, { width, height: 760 });
      await expect.poll(() => overlaps(page), { message: `${width} wide` }).toEqual([]);
    }
    await resizeWindow(app, page, WINDOW);
    await pressOn(page, branchNames(page).first());
    await expect(leaves(page)).toHaveCount(parts * pieces);
    expect((await dots()).every(({ count }) => count === 1)).toBe(true);
    await expect.poll(() => overlaps(page), { message: "a branch opened" }).toEqual([]);
    await picture(page, "large-branch");
    for (const width of [1000, 960]) {
      await resizeWindow(app, page, { width, height: 760 });
      await expect.poll(() => overlaps(page), { message: `a branch, ${width} wide` }).toEqual([]);
    }
  } finally {
    await launched.close();
  }
});

test("a branch keeps its own five steps with only Automate locked, cut leaves wait behind one line, and the meter shows from ten cut rows and warns under 10%", async () => {
  const userDataDir = scratchDir("infinitary-idea-tree-branch-");
  seedPlanner(userDataDir);
  const launched = await launchApp({ userDataDir, withMockProvider: true });
  try {
    const { page } = launched;
    await openTree(launched);
    await expect(steps(page)).toHaveCount(0);
    await pressOn(page, branchName(page, PLANNER.week));
    const step = (index: number) => steps(page).nth(index);
    const pressed = async (expected: readonly boolean[]) => {
      for (const [index, on] of expected.entries())
        await expect(step(index)).toHaveAttribute("aria-pressed", String(on));
    };

    await test.step("the four steps before Automate turn on in any order, and Automate opens only after all four", async () => {
      await expect(step(4)).toHaveAttribute("aria-disabled", "true");
      await pressOn(page, step(4));
      await pressed([false, false, false, false, false]);
      await pressOn(page, step(2));
      await pressKey(step(0), "Enter");
      await pressed([true, false, true, false, false]);
      await pressOn(page, step(3));
      await pressOn(page, step(1));
      await expect(step(4)).not.toHaveAttribute("aria-disabled");
      await pressOn(page, step(4));
      await pressed([true, true, true, true, true]);
    });

    await test.step("undoing one of the four undoes Automate, and another branch's steps do not move", async () => {
      await pressOn(page, step(1));
      await pressed([true, false, true, true, false]);
      await pressOn(page, branchName(page, PLANNER.board));
      await pressed([false, false, false, false, false]);
      await key(page, "Escape");
      await pressed([true, false, true, true, false]);
    });

    const meterReads = async (counts: string, warns: boolean) => {
      await expect(meter(page)).toHaveAttribute("data-penny-meter", counts);
      const [back = "", cut = ""] = counts.split("/");
      await expect(meter(page)).toContainText(m.pennyTreeAddedBack({ back, cut }));
      if (warns) await expect(meter(page)).toHaveAttribute("data-warn", "");
      else await expect(meter(page)).not.toHaveAttribute("data-warn");
    };

    await test.step("ten parts cut and none added back warns, and the cut ones are one line away", async () => {
      await meterReads("0/10", true);
      await expect(meter(page)).toContainText(m.pennyTreeCutMore({ percent: "0" }));
      await expect(act(page, "cut-list")).toHaveText(m.pennyTreeCutCount({ count: 10 }));
      await picture(page, "meter-under-10");
      await pressOn(page, act(page, "cut-list"));
      await expect(picks(page)).toHaveCount(10);
      await picture(page, "cut-list");
    });

    await test.step("a cut row comes back by its line, and one of ten is enough", async () => {
      await pressOn(page, pick(page, 1));
      await expect(picks(page)).toHaveCount(9);
      await key(page, "Escape");
      await meterReads("1/10", false);
      await expect(leaf(page, PLANNER.cut[0])).toHaveCount(1);
    });

    await test.step("cutting a leaf takes it off the tree, 1 of 11 warns again, and the meter blocks nothing", async () => {
      await pressOn(page, leaf(page, PLANNER.print));
      await pressOn(page, act(page, "cut"));
      await expect(leaf(page, PLANNER.print)).toHaveCount(0);
      await expect(total(page)).toHaveText("1");
      await key(page, "Escape");
      await meterReads("1/11", true);
      await expect(act(page, "cut-list")).toHaveText(m.pennyTreeCutCount({ count: 10 }));
    });
  } finally {
    await launched.close();
  }

  // Under ten cut rows there is no meter to read.
  const few = scratchDir("infinitary-idea-tree-few-cut-");
  seedGrove(few);
  const calm = await launchApp({ userDataDir: few, withMockProvider: true });
  try {
    await openTree(calm);
    await expect(act(calm.page, "cut-list")).toHaveText(m.pennyTreeCutCount({ count: GROVE.cut }));
    await expect(meter(calm.page)).toHaveCount(0);
  } finally {
    await calm.close();
  }
});

test("a leaf takes one of its options or the person's own words, says how many leaves change, and U or Undo takes each press back, newest first", async () => {
  const userDataDir = scratchDir("infinitary-idea-tree-picks-");
  seedPlanner(userDataDir, { longOptions: true });
  let launched = await launchApp({ userDataDir, withMockProvider: true });
  const IDEA = "Scan the barcode instead";
  const parentOf = (title: string) => {
    const { rows: all } = savedTree(userDataDir);
    const parent = all.find((entry) => entry.title === title)?.parent;
    return all.find((entry) => entry.id === parent)?.title;
  };
  try {
    const { page } = launched;
    await openTree(launched);

    await test.step("a digit takes that option once, and says what changed with Undo beside it", async () => {
      await openBoard(page);
      await expect(picks(page)).toHaveCount(BOARD_OPTIONS.length);
      await picture(page, "options");
      await key(page, "2");
      await expect(total(page)).toHaveText("1");
      await expect
        .poll(() => saved(userDataDir, BOARD_OPTIONS[1]))
        .toMatchObject({
          level: "piece",
          mark: "picked",
          review: "reviewed",
        });
      expect(await litLeaves(page)).toEqual([BOARD_OPTIONS[1]]);
      await picture(page, "picked");
      await pressOn(page, act(page, "undo"));
      await expect.poll(() => saved(userDataDir, BOARD_OPTIONS[1])).toBeUndefined();
    });

    await test.step("a second pick of an option already in the tree opens its leaf and adds nothing", async () => {
      await openBoard(page);
      await key(page, "1");
      await expect(leaf(page, BOARD_OPTIONS[0])).toHaveCount(1);
      await openBoardAgain(page);
      await key(page, "1");
      await expectReading(page, BOARD_OPTIONS[0]);
      await expect(reasons(page)).toContainText([m.pennyTreeYouPicked()]);
      expect(
        savedTree(userDataDir).rows.filter(({ title }) => title === BOARD_OPTIONS[0]),
      ).toHaveLength(1);
      await key(page, "u");
      await expect(leaf(page, BOARD_OPTIONS[0])).toHaveCount(0);
      // Undo stays in the branch it was pressed in.
      await key(page, "Escape");
      await pressOn(page, act(page, "whole"));
    });

    await test.step("words typed on a leaf go under it as the person said them, and an empty field adds nothing", async () => {
      await pressOn(page, leaf(page, PLANNER.print));
      const before = savedTree(userDataDir).rows.length;
      await focusOn(field(page));
      await expect(field(page)).toHaveAttribute("placeholder", m.pennyTreeOwnWords());
      await pressKey(field(page), "Enter");
      expect(savedTree(userDataDir).rows).toHaveLength(before);
      await say(page, IDEA);
      await expect.poll(() => parentOf(IDEA)).toBe(PLANNER.print);
      expect(saved(userDataDir, IDEA)).toMatchObject({ mark: "said", review: "unreviewed" });
      await expect(field(page)).toHaveValue("");
    });

    await test.step("D cuts, W reviews, and U takes back the review, the cut, then the idea", async () => {
      await pressOn(page, leaf(page, PLANNER.colour));
      await key(page, "d");
      await expect(leaf(page, PLANNER.colour)).toHaveCount(0);
      await pressOn(page, leaf(page, PLANNER.drag));
      await key(page, "w");
      await expect.poll(() => saved(userDataDir, PLANNER.drag)?.review).toBe("reviewed");
      await key(page, "u");
      await expect.poll(() => saved(userDataDir, PLANNER.drag)?.review).toBe("unreviewed");
      await key(page, "u");
      await expect(leaf(page, PLANNER.colour)).toHaveCount(1);
      // Taken back, not added back: the meter counts neither.
      expect(saved(userDataDir, PLANNER.colour)?.cut).toBeUndefined();
      await key(page, "u");
      await expect.poll(() => parentOf(IDEA)).toBeUndefined();
      await expect(act(page, "undo")).toHaveCount(0);
    });

    await test.step("D does nothing on the World row, which is its tree", async () => {
      for (const down of [PLANNER.week, PLANNER.who, PLANNER.secret, PLANNER.world]) {
        await key(page, "ArrowDown");
        await expect(selectedRow(page)).toHaveAttribute("data-title", down);
      }
      await key(page, "d");
      await key(page, "Enter");
      await expectReading(page, PLANNER.world);
      await key(page, "d");
      await expect(act(page, "cut")).toHaveCount(0);
      expect(await titles(page)).toEqual(DRAWN);
      await expect(act(page, "undo")).toHaveCount(0);
      expect(saved(userDataDir, PLANNER.world)?.cut).toBeUndefined();
      await key(page, "Escape");
    });

    await test.step("an idea typed on a leaf whose branch was cut meanwhile goes under the nearest row above that is not cut, and shows", async () => {
      const board = saved(userDataDir, PLANNER.board);
      if (!board) throw new Error("The fixture has no Week board");
      await pressOn(page, leaf(page, PLANNER.colour));
      await writeRow(page, { ...board, cut: "cut" });
      await expect(leaf(page, PLANNER.colour)).toHaveCount(0);
      await expectReading(page, PLANNER.colour);
      await say(page, IDEA);
      await expect.poll(() => parentOf(IDEA)).toBe(PLANNER.week);
      await expect(leaf(page, IDEA)).toBeVisible();
      await key(page, "u");
      await expect.poll(() => parentOf(IDEA)).toBeUndefined();
      await writeRow(page, board);
      await expect(leaf(page, PLANNER.colour)).toHaveCount(1);
      await key(page, "Escape");
    });

    // docs/keyboard.md: a held key presses a control once.
    await test.step("a held digit picks once", async () => {
      await openBoard(page);
      await focusOn(rows(page));
      await page.keyboard.down("4");
      await page.keyboard.down("4");
      await page.keyboard.down("4");
      await page.keyboard.up("4");
      await expect(leaf(page, BOARD_OPTIONS[3])).toHaveCount(1);
      expect(await mode(page)).toBe("whole");
      await key(page, "Escape");
    });

    await test.step("options of about 80 characters show whole in the narrowest window", async () => {
      await resizeWindow(launched.app, page, { width: 960, height: 760 });
      await pressOn(page, act(page, "whole"));
      await pressOn(page, leaf(page, PLANNER.tablet));
      await expect(picks(page)).toHaveText(LONG_OPTIONS.map((title, at) => `${at + 1}${title}`));
      const cutShort = await picks(page).evaluateAll((all) =>
        all.filter((one) => one.scrollWidth > one.clientWidth).map((one) => one.textContent),
      );
      expect(cutShort).toEqual([]);
      await picks(page).last().scrollIntoViewIfNeeded();
      await picture(page, "long-options");
      await key(page, "w");
      await expect.poll(() => saved(userDataDir, PLANNER.tablet)?.review).toBe("reviewed");
    });

    await test.step("a digit adds nothing on a leaf with no options, where one press drafts the ask for five", async () => {
      await key(page, "Escape");
      await pressOn(page, leaf(page, PLANNER.drag));
      await expect(picks(page)).toHaveCount(0);
      const before = savedTree(userDataDir).rows;
      await key(page, "1");
      await expectReading(page, PLANNER.drag);
      await pressOn(page, act(page, "ask-options"));
      await expect(promptInput(page)).toHaveValue(m.pennyTreeAskOptions({ title: PLANNER.drag }));
      expect(savedTree(userDataDir).rows).toEqual(before);
    });

    await launched.close();
    launched = await launchApp({ userDataDir, withMockProvider: true });

    await test.step("after a restart U takes back the last press before it", async () => {
      await openTree(launched);
      await key(launched.page, "u");
      await expect.poll(() => saved(userDataDir, PLANNER.tablet)?.review).toBe("unreviewed");
    });
  } finally {
    await launched.close();
  }
});

/** The Week board's own row once it is the branch shown. */
async function openBoardAgain(page: Page): Promise<void> {
  await key(page, "Escape");
  await pressOn(page, act(page, "row"));
  await expect(heading(page)).toHaveText(PLANNER.board);
}

test("choices come by rank, Keep and Reverse answer only the tree while a merge card keeps waiting, and a restart brings the tree back as it was", async () => {
  const userDataDir = scratchDir("infinitary-idea-tree-choices-");
  seedPlanner(userDataDir, { choices: true, waitingMerge: true });
  const mergeWaits = (page: Page) =>
    page.evaluate(
      async (id) => (await window.infinitary.cards.list()).find((entry) => entry.id === id)?.status,
      mergeCard().id,
    );
  const taskRecord = (page: Page) =>
    page.evaluate(async (id) => {
      const { tasks } = await window.infinitary.tasks.board();
      const task = tasks.find((entry) => entry.id === id);
      return { tasks: tasks.length, status: task?.status, waitingCardId: task?.waitingCardId };
    }, MERGE_TASK);
  const answers = () =>
    Object.fromEntries(
      savedTree(userDataDir).choices.map(({ what, state }) => [what, state ?? "open"]),
    );

  let launched = await launchApp({ userDataDir, withMockProvider: true });
  try {
    const { page } = launched;
    await openTree(launched);
    const recordBefore = await taskRecord(page);

    await test.step("the hardest to undo comes first with its reason, and N goes round the rest", async () => {
      await expectReading(page, CHOICES.print.what);
      await expect(reasons(page)).toContainText([CHOICES.print.why, PLANNER.print]);
      await expect(reading(page)).toContainText(m.pennyTreeUndoTag({ how: m.pennyTreeUndoHard() }));
      await expect(reading(page)).toContainText(
        m.pennyTreeReachTag({ who: m.pennyTreeReachEveryone() }),
      );
      await picture(page, "choice");
      await key(page, "n");
      await expectReading(page, CHOICES.colours.what);
      await key(page, "n");
      await expectReading(page, CHOICES.storage.what);
      await key(page, "n");
      await expectReading(page, CHOICES.print.what);
    });

    await test.step("while another leaf is what the window reads, 1 and 2 answer no choice", async () => {
      await key(page, "ArrowUp");
      await key(page, "ArrowUp");
      await expectReading(page, PLANNER.tablet);
      await key(page, "1");
      await key(page, "2");
      expect(Object.values(answers())).toEqual(["open", "open", "open"]);
      await key(page, "Escape");
    });

    await test.step("1 keeps, 2 reverses, U takes back, and a press on each does the same", async () => {
      await key(page, "1");
      await expectReading(page, CHOICES.colours.what);
      await key(page, "2");
      await expect.poll(() => saved(userDataDir, PLANNER.colour)?.review).toBe("changed");
      await expect(leaf(page, PLANNER.colour)).toHaveAttribute("data-state", "doing");
      await expect(total(page)).toHaveText("1");
      await picture(page, "reversed");
      await key(page, "u");
      await expect.poll(() => saved(userDataDir, PLANNER.colour)?.review).toBe("unreviewed");
      await expectReading(page, CHOICES.colours.what);
      await pressOn(page, pick(page, 2));
      await key(page, "Escape");
      await expectReading(page, CHOICES.storage.what);
      await pressOn(page, pick(page, 1));
      await expect(act(page, "next")).toHaveCount(0);
      await expect(total(page)).toHaveText(String(LEAVES.length));
      await expect.poll(answers).toEqual({
        [CHOICES.print.what]: "kept",
        [CHOICES.colours.what]: "reversed",
        [CHOICES.storage.what]: "kept",
      });
    });

    await test.step("the merge card still waits, and no task moved", async () => {
      expect(await mergeWaits(page)).toBe("ready");
      expect(await taskRecord(page)).toEqual(recordBefore);
    });

    await test.step("the branch opened is saved with the tree", async () => {
      await pressOn(page, branchName(page, PLANNER.week));
      await pressOn(page, steps(page).first());
      await expect
        .poll(() => savedTree(userDataDir).view.focus)
        .toBe(saved(userDataDir, PLANNER.week)?.id);
    });

    await launched.close();
    launched = await launchApp({ userDataDir, withMockProvider: true });

    await test.step("after a restart the merge card is up first, and behind it the same branch, step and answers", async () => {
      const again = launched.page;
      await expect(shownCard(again, mergeCard().title)).toBeVisible();
      await openTree(launched);
      await expect(shownEntry(again)).toHaveCount(0);
      await expectReading(again, PLANNER.week);
      await expect(steps(again).first()).toHaveAttribute("aria-pressed", "true");
      await expect(leaf(again, PLANNER.colour)).toHaveAttribute("data-state", "doing");
      await expect(act(again, "next")).toHaveCount(0);
      expect(await mergeWaits(again)).toBe("ready");
    });
  } finally {
    await launched.close();
  }
});

/** docs/idea-tree.md, "The trees": a tree for each project, and one for ideas with none. */
test("each project has its own tree, the words at the root list them all, and the first mate writes to the project it names without moving the tree being read", async () => {
  const userDataDir = scratchDir("infinitary-idea-trees-");
  seedPlanner(userDataDir, { choices: true, projects: [BAKERY.project, "florist"] });
  let launched = await launchApp({ userDataDir, withMockProvider: true, scenarios: [bakeryTree] });
  const FLORIST_WORLD = "Every bouquet lasts a week";
  const idea = (page: Page) => tree(page).locator("[data-penny-idea]");
  const listed = (page: Page) =>
    picks(page).evaluateAll((all) =>
      all.map((one) => [one.querySelector("[data-penny-small]")?.textContent, one.dataset.title]),
    );
  const slot = (page: Page, title: string) =>
    reading(page).locator(`[data-penny-pick][data-title="${title}"]`);
  try {
    const { page } = launched;
    await openTree(launched);

    await test.step("a tree the first mate starts while the keyboard is in this one leaves this one shown", async () => {
      await page.evaluate(
        (words) => window.infinitary.conversation.send(words),
        `Penny, ${BAKERY_PROMPT_MARKER}`,
      );
      await expect.poll(() => saved(userDataDir, BAKERY.secret)).toBeDefined();
      expect(saved(userDataDir, BAKERY.world)?.project).toBeTruthy();
      await expect(idea(page)).toContainText(PLANNER.world);
      expect(await treeHoldsKeys(page)).toBe(true);
    });

    await test.step("P lists every tree with its project, and P again goes back", async () => {
      await key(page, "p");
      expect(await mode(page)).toBe("trees");
      const words = await listed(page);
      expect(words).toContainEqual([BAKERY.project, BAKERY.world]);
      expect(words).toContainEqual([m.pennyTreeNoProject(), PLANNER.world]);
      expect(words).toContainEqual(["florist", m.pennyTreeNewIdea()]);
      expect(words.at(-1)).toEqual([m.pennyTreeNoProject(), m.pennyTreeNewIdea()]);
      await picture(page, "trees");
      await key(page, "p");
      expect(await mode(page)).toBe("whole");
      // The list has shown that the window knows of the new tree by now.
      await expect(idea(page)).toContainText(PLANNER.world);
    });

    await test.step("an arrow and Enter open another project's tree, and a press on the words at the root lists them again", async () => {
      await key(page, "p");
      await key(page, "ArrowUp");
      await expect(selectedRow(page)).toHaveAttribute("data-title", BAKERY.world);
      await key(page, "Enter");
      await expect(idea(page)).toContainText(BAKERY.world);
      await expect(total(page)).toHaveText("1");
      await pressOn(page, idea(page));
      expect(await mode(page)).toBe("trees");
    });

    await test.step("a project with no tree takes the next idea typed as its World row", async () => {
      const florist = picks(page).filter({ hasText: "florist" });
      await pressOn(page, florist);
      await expect(field(page)).toBeFocused();
      await say(page, FLORIST_WORLD);
      await expect(idea(page)).toContainText(FLORIST_WORLD);
      await expect
        .poll(() => {
          const world = saved(userDataDir, FLORIST_WORLD);
          return {
            ownProject: Boolean(world?.project),
            opensHere: savedTree(userDataDir).top === world?.id,
          };
        })
        .toEqual({ ownProject: true, opensHere: true });
    });

    await test.step("N opens the next choice whatever tree it hangs in", async () => {
      await key(page, "n");
      await expect(heading(page)).toHaveText(CHOICES.print.what);
      await expect(idea(page)).toContainText(PLANNER.world);
    });

    await launched.close();
    launched = await launchApp({ userDataDir, withMockProvider: true });

    await test.step("after a restart the window opens on the last tree shown, and the planner keeps its rows", async () => {
      const again = launched.page;
      await openTree(launched);
      await expect(idea(again)).toContainText(FLORIST_WORLD);
      await key(again, "p");
      await pressOn(again, slot(again, PLANNER.world));
      await expect(idea(again)).toContainText(PLANNER.world);
      expect(await titles(again)).toEqual(DRAWN);
    });
  } finally {
    await launched.close();
  }
});

/** docs/idea-tree.md, "From a Piece to a task": filing starts nothing, and the leaf says how its task stands. */
test("T or a press hands a Piece to the first mate as a task that starts nothing, and its leaf says the task waits, runs or is done", async () => {
  const userDataDir = scratchDir("infinitary-idea-tree-task-");
  seedPlanner(userDataDir, { finished: true });
  let launched = await launchApp({ userDataDir, withMockProvider: true, scenarios: [pieceTask] });
  const waits = m.pennyTreeTaskWaits();
  const taskOf = (title: string) => saved(userDataDir, title)?.task;
  const onBoard = (page: Page) =>
    page.evaluate(async () =>
      (await window.infinitary.tasks.board()).tasks.map(({ id, key: name, title, status }) => ({
        id,
        key: name,
        title,
        status,
      })),
    );
  try {
    const { page } = launched;
    await openTree(launched);

    await test.step("a Piece done past the board's week is a full dot that still says so, and only a Piece has the press", async () => {
      await expect(leaf(page, FINISHED_PIECE)).toHaveAttribute("data-state", "built");
      await expect(leaf(page, PLANNER.drag)).toHaveAttribute("data-state", "open");
      await pressOn(page, leaf(page, FINISHED_PIECE));
      await expect(reasons(page)).toContainText([
        `${taskOf(FINISHED_PIECE)} · ${m.pennyTreeTaskDone()}`,
      ]);
      await pressOn(page, leaf(page, PLANNER.tablet));
      await expect(act(page, "task")).toHaveCount(0);
      await key(page, "t");
      expect(savedTree(userDataDir).rows.filter((entry) => entry.asked)).toEqual([]);
    });

    await test.step("T has the first mate file one task with the need, which waits and starts nothing", async () => {
      await pressOn(page, leaf(page, PLANNER.drag));
      await expect(act(page, "task")).toHaveText(m.pennyTreeMakeTask());
      await key(page, "t");
      await expect(reasons(page)).toContainText([new RegExp(` · ${waits}$`)]);
      const task = taskOf(PLANNER.drag);
      await expect(act(page, "task")).toHaveText(m.pennyTreeOpenTask({ key: String(task) }));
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

    await test.step("a press on the link does the same for another Piece", async () => {
      await pressOn(page, leaf(page, PLANNER.colour));
      await pressOn(page, act(page, "task"));
      await expect(reasons(page)).toContainText([new RegExp(` · ${waits}$`)]);
      expect(taskOf(PLANNER.colour)).not.toBe(taskOf(PLANNER.drag));
      expect(await onBoard(page)).toHaveLength(2);
    });

    await launched.close();
    launched = await launchApp({ userDataDir, withMockProvider: true, scenarios: [pieceTask] });

    await test.step("after a restart the leaf turns to being built once the task is started", async () => {
      const again = launched.page;
      await openTree(launched);
      await expect(leaf(again, PLANNER.drag)).toHaveAttribute("data-state", "open");
      const id = (await onBoard(again)).find((task) => task.title === PLANNER.drag)?.id ?? "";
      const started = await again.evaluate(
        (taskId) => window.infinitary.task.run(taskId, "start-task"),
        id,
      );
      expect(started.ok).toBe(true);
      await expect(leaf(again, PLANNER.drag)).toHaveAttribute("data-state", "doing");
      await pressOn(again, leaf(again, PLANNER.drag));
      await expect(reasons(again)).toContainText([
        `${taskOf(PLANNER.drag)} · ${m.pennyTreeTaskRuns()}`,
      ]);
      await picture(again, "piece-runs");
    });

    await test.step("T on a Piece with a task opens the task", async () => {
      await key(launched.page, "t");
      await expect(recordCard(launched.page)).toContainText(String(taskOf(PLANNER.drag)));
    });
  } finally {
    await launched.close();
  }
});

/**
 * docs/idea-tree.md, "Keys": a click could stop the keys. Under Vim's keys,
 * which a new Penny starts with, the app has uses of its own for J and K, so
 * the journey runs under them.
 */
test("the keys go on after a click that takes its own button away, and J and K walk the tree and answer nothing", async () => {
  const userDataDir = scratchDir("infinitary-idea-tree-keys-");
  seedPlanner(userDataDir, { choices: true });
  const launched = await launchApp({ userDataDir, withMockProvider: true, keys: "new-profile" });
  const open = () =>
    savedTree(userDataDir).choices.filter(({ state }) => state === undefined).length;
  try {
    const { page } = launched;
    const { keyboard } = page;
    await openTree(launched);
    await key(page, "k");
    await expect(selectedRow(page)).toHaveAttribute("data-title", PLANNER.who);
    await key(page, "k");
    await expect(selectedRow(page)).toHaveAttribute("data-title", PLANNER.tablet);
    await key(page, "l");
    await expect(selectedRow(page)).toHaveAttribute("data-title", PLANNER.week);
    await key(page, "j");
    await expect(selectedRow(page)).toHaveAttribute("data-title", PLANNER.who);
    expect(open()).toBe(3);
    await key(page, "Escape");

    for (const left of [2, 1, 0]) {
      await pressOn(page, pick(page, 1));
      await expect.poll(open).toBe(left);
      await expect.poll(() => treeHoldsKeys(page)).toBe(true);
    }
    await keyboard.press("k");
    await expect(selectedRow(page)).toHaveAttribute("data-title", PLANNER.who);
    await keyboard.press("Escape");
    await pressOn(page, branchName(page, PLANNER.week));
    await pressOn(page, act(page, "whole"));
    await keyboard.press("ArrowUp");
    await expect(selectedRow(page)).toHaveAttribute("data-title", PLANNER.who);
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
    await pressOn(page, branchName(page, PLANNER.week));
    await pressOn(page, act(page, "row"));
    await say(page, title);
    await expect(leaf(page, title)).toHaveCount(1);
    await expect(act(page, "undo")).toHaveCount(1);

    await askFirstmate(page, `Penny, ${TYPED_IDEA_PROMPT_MARKER}`);
    await expect.poll(() => saved(userDataDir, title)?.source).toBe(source);
    await expect(act(page, "undo")).toHaveCount(0);
    await key(page, "u");
    await pressOn(page, leaf(page, title));
    await expect(reasons(page).first()).toContainText(source);
    expect(saved(userDataDir, title)?.source).toBe(source);
  } finally {
    await launched.close();
  }
});

test("an idea the full store refuses is back in its field, with the window saying it is not saved", async () => {
  const userDataDir = scratchDir("infinitary-idea-tree-full-");
  seedPlanner(userDataDir, { full: true });
  const launched = await launchApp({ userDataDir, withMockProvider: true });
  const IDEA = "Swap shifts from the phone";
  try {
    const { page } = launched;
    await openTree(launched);
    await pressOn(page, leaf(page, PLANNER.print));
    await say(page, IDEA);
    await expect(reading(page).locator("[data-penny-refused]")).toHaveText(m.pennyTreeNotSaved());
    await expect(row(page, IDEA)).toHaveCount(0);
    await expect(field(page)).toHaveValue(IDEA);
    await expectReading(page, PLANNER.print);
    await picture(page, "idea-refused");
    expect(saved(userDataDir, IDEA)).toBeUndefined();
  } finally {
    await launched.close();
  }
});

test("with no tree the home keeps its icon and the command says why it is off, and with one the window follows the theme and the language", async () => {
  const empty = await launchApp({ withMockProvider: true });
  try {
    const { app, page } = empty;
    await expect(promptInput(page)).toBeVisible();
    await expect(tree(page)).toHaveCount(0);
    await expect(page.locator("[data-penny-mark]")).toBeVisible();
    await pressWindowKey(app, "t", ["meta"]);
    await expect(tree(page)).toHaveCount(0);
    const search = commandSearch(page);
    await pressWindowKey(app, "k", ["meta"]);
    await expect(search.row(OPEN_IDEA_TREE)).toContainText(m.pennyTreeNone());
  } finally {
    await empty.close();
  }

  const userDataDir = scratchDir("infinitary-idea-tree-look-");
  seedPlanner(userDataDir);
  const launched = await launchApp({ userDataDir, withMockProvider: true });
  try {
    const { page } = launched;
    await openTree(launched);
    await expect(page.locator("[data-penny-mark]")).toBeHidden();
    const wear = (change: object) =>
      page.evaluate(async (next) => {
        const appearance = await window.infinitary.settings.getAppearance();
        await window.infinitary.settings.setAppearance({ ...appearance, ...next });
      }, change);
    const dot = () =>
      leaf(page, PLANNER.drag).evaluate((one) => {
        const style = getComputedStyle(one);
        return { edge: style.stroke, ground: style.fill };
      });
    const light = await dot();
    await wear({ theme: "dark", colorTheme: undefined });
    await expect.poll(dot).not.toEqual(light);
    await expect.poll(() => overlaps(page)).toEqual([]);
    await picture(page, "dark");

    await wear({ language: "de" });
    await expect(page.locator("html")).toHaveAttribute("lang", "de");
    await expect(field(page)).toHaveAttribute("placeholder", german.pennyTreeOffAsk);
    await expect(row(page, PLANNER.world)).toContainText(german.pennyTreeLevelWorld);
    await expect(everyRow(page)).toHaveCount(DRAWN.length);
    await expect.poll(() => overlaps(page)).toEqual([]);
  } finally {
    await launched.close();
  }
});
