import { expect, test } from "@playwright/test";
import * as m from "../../resources/runbooks/penny-tree/panel/messages.generated";
import { scratchDir } from "../helpers/scratchDirs";
import {
  everyRow,
  ideaField,
  pressIn,
  railRow,
  reasonLine,
  replacedWords,
  row,
  rowSource,
  savedTree,
  taskButton,
  treePanel,
  unshownCount,
} from "./ideaTree";
import {
  DROPPED_PIECE,
  evidenceDir,
  giveNewerLevel,
  key,
  openTree,
  PLANNER_ROWS,
  picture,
  seedPlanner,
} from "./ideaTreePlanner";
import { askFirstmate } from "./lastTurn";
import { launchApp } from "./launch";
import { heroShot } from "./pictures";
import { pieceTask, TIDIED, TIDY_PROMPT_MARKER, TYPED_IDEA, tidyWords } from "./scenarios/ideaTree";
import { shownEntry } from "./stack";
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
