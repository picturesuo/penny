import { expect, type Page, test } from "@playwright/test";
import { scratchDir } from "../helpers/scratchDirs";
import {
  act,
  branchName,
  field,
  heading,
  mode,
  pressOn,
  savedTree,
  selectedRow,
  treeHoldsKeys,
  waitingCard,
} from "./ideaTree";
import { key, mergeCard, openTree, picture, seedPlanner } from "./ideaTreePlanner";
import { launchApp } from "./launch";
import { promptInput } from "./prompt";
import { pushCards, SHOWN_ENTRY, shownCard, shownEntry } from "./stack";
import { CHOICES, PLANNER } from "./weekPlanner";
import { focusOn, typeInto } from "./windowKeys";

type Watched = { entriesSeen?: number };

/** Counts every card brought up from now on, since one that goes again is gone before a check can look. */
const watchEntries = (page: Page) =>
  page.evaluate((entry) => {
    const watched = window as Watched;
    watched.entriesSeen = 0;
    new MutationObserver(() => {
      if (document.querySelector(entry)) watched.entriesSeen = (watched.entriesSeen ?? 0) + 1;
    }).observe(document.body, { childList: true, subtree: true, attributes: true });
  }, SHOWN_ENTRY);
const entriesSeen = (page: Page) => page.evaluate(() => (window as Watched).entriesSeen);

/**
 * A card that arrives while the keyboard is in the idea tree takes no key
 * meant for the tree (docs/idea-tree.md, "A card that arrives"). Its default
 * action is a merge, so a key that slipped through would do the most harm.
 */
test("a merge card arriving between two keys waits as one line, each key still acts on the tree, and leaving the tree brings the card up", async () => {
  const userDataDir = scratchDir("infinitary-idea-tree-arrival-");
  seedPlanner(userDataDir, { choices: true, waitingMerge: true });
  const launched = await launchApp({ userDataDir, withMockProvider: true });
  const { app, page } = launched;
  const { keyboard } = page;
  const first = mergeCard();
  const cards = () => page.evaluate(() => window.infinitary.cards.list());
  const kept = () => savedTree(userDataDir).choices.filter(({ state }) => state === "kept").length;
  try {
    await openTree(launched);
    // The tree starts with no card: the window is told of none until one arrives.
    const [saved] = await cards();
    if (!saved) throw new Error("The fixture has no card");
    await pushCards(app, []);
    await expect(waitingCard(page)).toHaveCount(0);

    await test.step("the arrows go on along the tree when a card arrives between two of them", async () => {
      await key(page, "ArrowUp");
      const before = await selectedRow(page).getAttribute("data-title");
      await pushCards(app, [saved]);
      await expect(waitingCard(page)).toContainText(first.title);
      await expect(shownEntry(page)).toHaveCount(0);
      expect(await treeHoldsKeys(page)).toBe(true);
      await keyboard.press("ArrowUp");
      await expect(selectedRow(page)).not.toHaveAttribute("data-title", before ?? "");
      await picture(page, "card-waits");
    });

    await test.step("Escape goes back in the tree, and 1 keeps the tree's choice rather than merge", async () => {
      await keyboard.press("Escape");
      expect(await mode(page)).toBe("whole");
      await expect(heading(page)).toHaveText(CHOICES.print.what);
      await pushCards(app, []);
      await pushCards(app, [saved]);
      await keyboard.press("1");
      await expect.poll(kept).toBe(1);
      await expect(shownEntry(page)).toHaveCount(0);
      expect(await treeHoldsKeys(page)).toBe(true);
    });

    await test.step("a press on the tree's own words or on a branch's name never brings the card up, even for one frame", async () => {
      await watchEntries(page);
      await pressOn(page, heading(page));
      expect(await treeHoldsKeys(page)).toBe(true);
      await pressOn(page, branchName(page, PLANNER.week));
      await expect(branchName(page, PLANNER.board)).toBeVisible();
      expect(await treeHoldsKeys(page)).toBe(true);
      expect(await entriesSeen(page)).toBe(0);
      await keyboard.press("Escape");
      await expect(branchName(page, PLANNER.week)).toBeVisible();
    });

    await test.step("words being typed in the tree's own field stay there", async () => {
      await pushCards(app, []);
      await focusOn(field(page));
      await typeInto(field(page), "the week looks wro");
      await pushCards(app, [saved]);
      await expect(waitingCard(page)).toContainText(first.title);
      await keyboard.press("n");
      await keyboard.press("g");
      await expect(field(page)).toHaveValue("the week looks wrong");
      await expect(shownEntry(page)).toHaveCount(0);
    });

    await test.step("leaving the tree brings the card up, and nothing answered it", async () => {
      await focusOn(promptInput(page));
      await expect(shownCard(page, first.title)).toBeVisible();
      expect((await cards()).find(({ id }) => id === first.id)?.status).toBe("ready");
    });

    await test.step("the tree's command puts it behind the tree again, and Open on its line lets it through", async () => {
      await openTree(launched);
      await expect(shownEntry(page)).toHaveCount(0);
      await expect(waitingCard(page)).toContainText(first.title);
      await focusOn(act(page, "open-card"));
      await keyboard.press("Enter");
      await expect(shownCard(page, first.title)).toBeVisible();
      expect((await cards()).find(({ id }) => id === first.id)?.status).toBe("ready");
    });
  } finally {
    await launched.close();
  }
});
