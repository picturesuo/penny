import { expect, test } from "@playwright/test";
import * as m from "../../src/shared/i18n/messages.generated";
import { scratchDir } from "../helpers/scratchDirs";
import {
  act,
  branchName,
  field,
  leaf,
  leaves,
  pressOn,
  reading,
  reasons,
  savedTree,
  tree,
} from "./ideaTree";
import {
  DROPPED_PIECE,
  giveNewerLevel,
  key,
  openTree,
  PLANNER_ROWS,
  picture,
  seedPlanner,
} from "./ideaTreePlanner";
import { askFirstmate } from "./lastTurn";
import { launchApp } from "./launch";
import { pieceTask, TIDIED, TIDY_PROMPT_MARKER, TYPED_IDEA, tidyWords } from "./scenarios/ideaTree";
import { PLANNER, WEEK_REASON } from "./weekPlanner";
import { focusOn, pressKey, typeInto } from "./windowKeys";

/**
 * What the idea tree keeps (docs/idea-tree.md): the words a person typed, a
 * Piece whose task was dropped, and rows that no tree can draw.
 */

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
    const first = task();
    await pressOn(page, leaf(page, DROPPED_PIECE));
    await expect(reasons(page)).toContainText([`${first} · ${m.pennyTreeTaskDropped()}`]);
    await picture(page, "piece-dropped");
    await expect(act(page, "task")).toHaveText(m.pennyTreeMakeTask());

    await key(page, "t");
    await expect(reasons(page)).toContainText([new RegExp(` · ${m.pennyTreeTaskWaits()}$`)]);
    expect(task()).not.toBe(first);
    await expect(reasons(page)).toContainText([`${task()} · ${m.pennyTreeTaskWaits()}`]);
    await picture(page, "piece-asked-again");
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
    const openWeek = async () => {
      await pressOn(page, branchName(page, PLANNER.week));
      await pressOn(page, act(page, "row"));
    };
    await openWeek();
    await expect(reasons(page)).toHaveText([`${WEEK_REASON.owner} · ${WEEK_REASON.source}`]);
    await focusOn(field(page));
    await typeInto(field(page), TYPED_IDEA.title);
    await pressKey(field(page), "Enter");
    await expect(leaf(page, TYPED_IDEA.title)).toHaveCount(1);

    await askFirstmate(page, `Penny, ${TIDY_PROMPT_MARKER}`);
    await pressOn(page, leaf(page, TIDIED.title));
    await expect(reasons(page)).toContainText([m.pennyTreeBefore({ words: TYPED_IDEA.title })]);
    await picture(page, "reworded-idea");

    await pressOn(page, act(page, "leave"));
    await pressOn(page, act(page, "row"));
    await expect(reasons(page)).toHaveText([
      `${TIDIED.owner} · ${TIDIED.source}`,
      m.pennyTreeBefore({ words: `${WEEK_REASON.owner} · ${WEEK_REASON.source}` }),
    ]);
    await picture(page, "reworded-reason");
  } finally {
    await launched.close();
  }
});

// docs/idea-tree.md, "The window": rows no tree could draw vanished without a word.
test("saved rows the window cannot draw are counted in it, and a tree whose World row cannot be read is not shown as an empty one", async () => {
  const userDataDir = scratchDir("infinitary-idea-tree-unshown-");
  seedPlanner(userDataDir);
  giveNewerLevel(userDataDir, PLANNER.tablet);
  const unshown = "[data-penny-unshown]";
  let launched = await launchApp({ userDataDir, withMockProvider: true });
  try {
    await test.step("one unreadable row is counted, and the rest of the tree draws", async () => {
      const { page } = launched;
      await openTree(launched);
      await expect(leaves(page)).toHaveCount(3);
      await expect(reading(page).locator(unshown)).toHaveText(m.pennyTreeUnshown({ count: 1 }));
      await picture(page, "unshown-row");
    });

    await launched.close();
    giveNewerLevel(userDataDir, PLANNER.world);
    launched = await launchApp({ userDataDir, withMockProvider: true });

    await test.step("without its World row the window still says every row is saved", async () => {
      const { page } = launched;
      await expect(tree(page)).toBeVisible();
      await expect(leaves(page)).toHaveCount(0);
      await expect(reading(page).locator(unshown)).toHaveAttribute(
        "data-penny-unshown",
        String(PLANNER_ROWS.length + 1),
      );
      await picture(page, "unshown-tree");
    });
  } finally {
    await launched.close();
  }
});
