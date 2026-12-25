import { expect, type FrameLocator, type Locator, type Page } from "@playwright/test";
import { IDEA_TREE_PANEL } from "../../penny/tree/ideaTree";
import {
  CHOICE_PREFIX,
  type Choice,
  choiceOf,
  ROW_PREFIX,
  type Row,
  rowOf,
  TOP_KEY,
  VIEW_KEY,
  type View,
  viewOf,
} from "../../resources/runbooks/penny-tree/panel/model";
import { drawnFrame, drawnFrameIn } from "./frames";
import { readSavedData } from "./savedData";
import { SHOWN_ENTRY } from "./stack";
import { focusOn } from "./windowKeys";

/**
 * The idea tree's card (docs/idea-tree.md, "The card"), drawn in a page of
 * its own like any panel's card and read inside that page by its stable
 * hooks: a row by the title its fixture gave it, everything else by its
 * `data-penny-*` name, never by the app's words. Every spec that reads the
 * card goes through here.
 */

/** Its one command: puts the idea tree up at the front with the keyboard on its rows. */
export const OPEN_IDEA_TREE = `panel:${IDEA_TREE_PANEL}/open`;

const cardSelector = `[data-panel-card="${IDEA_TREE_PANEL}/tree"]`;

export function treeCard(page: Page): Locator {
  return page.locator(`${SHOWN_ENTRY} ${cardSelector}`);
}

/** The Idea tree panel on the rails: one row, shown once the tree has its World row. */
export function treePanel(page: Page): Locator {
  return page.locator(`[data-side-panel="${IDEA_TREE_PANEL}"]`);
}

/** What that row says, in the panel's own page. */
export function railRow(page: Page): Locator {
  return drawnFrame(page, `[data-side-panel="${IDEA_TREE_PANEL}"] iframe`).locator("body");
}

export function treePage(page: Page): FrameLocator {
  return drawnFrame(page, `${SHOWN_ENTRY} ${cardSelector} iframe`);
}

export function tree(page: Page): Locator {
  return treePage(page).locator("[data-penny-tree]");
}

/** The rows' one Tab stop: the card's keys are pressed here. */
export function rows(page: Page): Locator {
  return tree(page).locator("[data-penny-rows]");
}

export function everyRow(page: Page): Locator {
  return tree(page).locator("[data-penny-row]");
}

/** A row by its whole title, which the journey's own fixture wrote. */
export function row(page: Page, title: string): Locator {
  const whole = new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
  return everyRow(page).filter({
    has: treePage(page).locator("[data-penny-title]", { hasText: whole }),
  });
}

export const rowTitle = (target: Locator) => target.locator("[data-penny-title]");

/** A row's level tag: its hook's value is the level, its text the level's word. */
export const rowLevel = (target: Locator) => target.locator("[data-penny-level]");

/** Where a row came from, at its end: owner and source, or what the row lacks. */
export const rowSource = (target: Locator) => target.locator("[data-penny-source]");

/** The rank badges of the choices that hang on a row. */
export const rowBadges = (target: Locator) => target.locator("[data-penny-badge]");

export function selectedRow(page: Page): Locator {
  return tree(page).locator("[data-penny-row][data-selected]");
}

/** The titles of the rows drawn, top to bottom. */
export function titles(page: Page): Promise<string[]> {
  return tree(page).locator("[data-penny-row] [data-penny-title]").allTextContents();
}

/** The branch at the top of the view: its row's id is the hook's value. */
export function focusHead(page: Page): Locator {
  return tree(page).locator("[data-penny-focus]");
}

/** The rank badges of the choices that hang on the row at the top of the view. */
export const headBadges = (page: Page) => focusHead(page).locator("[data-penny-badge]");

/** The top line's press that names the tree shown and lists the others. */
export function switchButton(page: Page): Locator {
  return tree(page).locator("[data-penny-switch]");
}

/** The list of trees, in the rows' place while it is up. */
export function treeList(page: Page): Locator {
  return tree(page).locator("[data-penny-list]");
}

/** The lines of the list of trees; one with no tree yet holds a new idea's words for a title. */
export function treeSlots(page: Page): Locator {
  return treeList(page).locator("[data-penny-slot]");
}

/** A line of the list of trees by its project's name and its title. */
export function treeSlot(page: Page, owner: string, title: string): Locator {
  const inside = treePage(page);
  return treeSlots(page)
    .filter({ has: inside.locator("[data-penny-owner]", { hasText: owner }) })
    .filter({ has: inside.locator("[data-penny-title]", { hasText: title }) });
}

/** Each line of the list of trees as its project's name and its title, top down. */
export function slotWords(page: Page): Promise<string[][]> {
  return treeSlots(page).evaluateAll((drawn) =>
    drawn.map((slot) =>
      ["[data-penny-owner]", "[data-penny-title]"].map(
        (part) => slot.querySelector(part)?.textContent ?? "",
      ),
    ),
  );
}

/** How many choices wait in a listed tree. */
export const slotCount = (slot: Locator) => slot.locator("[data-penny-count]");

export function crumbs(page: Page): Locator {
  return tree(page).locator("[data-penny-crumb]");
}

export function step(page: Page, index: number): Locator {
  return tree(page).locator(`[data-penny-step="${index}"]`);
}

/** The meter's whole bar, under the part it fills. */
export const meterTrack = (page: Page) => meter(page).locator("[data-penny-track]");

/** The add-back meter: its hook reads `<added back>/<cut>`, and `data-warn` is set under 10%. */
export function meter(page: Page): Locator {
  return tree(page).locator("[data-penny-meter]");
}

export function options(page: Page): Locator {
  return tree(page).locator("[data-penny-option]");
}

/** The strip under the rows: the selected row's reason, then its options or the button that asks for them. */
export function optionStrip(page: Page): Locator {
  return tree(page).locator("[data-penny-options]");
}

/** The selected row's whole owner and source, on the strip's first line. */
export function reasonLine(page: Page): Locator {
  return optionStrip(page).locator("[data-penny-reason]");
}

/** What the selected row said before the first mate changed it, a line each, oldest first. */
export function replacedWords(page: Page): Locator {
  return optionStrip(page).locator("[data-penny-words]");
}

/** The top line's count of saved rows no tree can draw. */
export function unshownCount(page: Page): Locator {
  return tree(page).locator("[data-penny-unshown]");
}

export function askForOptions(page: Page): Locator {
  return tree(page).locator("[data-penny-ask]");
}

/** The mark at a row's start that closes or opens it, on a row with rows under it. */
export const openMark = (target: Locator) => target.locator("[data-penny-mark]");

/** The selected row's Cut, or Add back once it is cut: drawn on a touch screen alone. */
export function cutButton(page: Page): Locator {
  return optionStrip(page).locator("[data-penny-cut]");
}

/** The selected row's Reviewed: drawn on a touch screen alone. */
export function reviewButton(page: Page): Locator {
  return optionStrip(page).locator("[data-penny-review]");
}

/** The selected Piece's press that asks for a task, or opens the one it became. */
export function taskButton(page: Page): Locator {
  return optionStrip(page).locator("[data-penny-task]");
}

/** The field every typed idea goes in. */
export function ideaField(page: Page): Locator {
  return tree(page).locator("#fm-penny-tree-say");
}

/** The top line's press that has the field take what feels off. */
export function feelsOff(page: Page): Locator {
  return tree(page).locator("[data-penny-feels-off]");
}

/** What became of a search that answers no leaf: under way, the question back, or nothing. */
export const offNote = (page: Page) => tree(page).locator("[data-penny-off-note]");

/** The leaves that could cause what feels off, likeliest first. */
export const leaves = (page: Page) => tree(page).locator("[data-penny-leaf]");
export const leafFrom = (leaf: Locator) => leaf.locator("[data-penny-from]");
export const leafAlso = (leaf: Locator) => leaf.locator("[data-penny-also]");

/** How many choices wait for triage, as the top line counts them. */
export function triageCount(page: Page): Locator {
  return tree(page).locator("[data-penny-triage]");
}

/** How many of the app's own cards wait for the captain, as the top line counts them. */
export function waitingCount(page: Page): Locator {
  return tree(page).locator("[data-penny-waiting]");
}

export function undoLast(page: Page): Locator {
  return tree(page).locator("[data-penny-undo]");
}

export function badges(page: Page): Locator {
  return tree(page).locator("[data-penny-badge]");
}

/** The one choice card open under its row. */
export function choiceCard(page: Page): Locator {
  return tree(page).locator("[data-penny-choice]");
}

export const keepButton = (page: Page) => choiceCard(page).locator("[data-penny-keep]");
export const reverseButton = (page: Page) => choiceCard(page).locator("[data-penny-reverse]");

export type SavedTree = { top: string | null; rows: Row[]; choices: Choice[]; view: View };

/**
 * The idea tree as the panel store holds it while the app runs
 * (docs/saved-data-compatibility.md, "The idea tree"), read as the card
 * reads it: what a press wrote, and what a restart will find.
 */
export function savedTree(userDataDir: string): SavedTree {
  const entries = readSavedData(
    userDataDir,
    (db) =>
      db
        .prepare("SELECT key, value FROM plugin_kv WHERE extension_id = ? ORDER BY key")
        .all(IDEA_TREE_PANEL) as { key: string; value: string }[],
  ).map(({ key, value }) => ({ key, value: JSON.parse(value) as unknown }));
  const under = (prefix: string) => entries.filter((entry) => entry.key.startsWith(prefix));
  const top = entries.find((entry) => entry.key === TOP_KEY)?.value;
  return {
    top: typeof top === "string" ? top : null,
    rows: under(ROW_PREFIX)
      .map((entry) => rowOf(entry.key.slice(ROW_PREFIX.length), entry.value))
      .filter((saved): saved is Row => saved !== null),
    choices: under(CHOICE_PREFIX)
      .map((entry) => choiceOf(entry.key.slice(CHOICE_PREFIX.length), entry.value))
      .filter((saved): saved is Choice => saved !== null),
    view: viewOf(entries.find((entry) => entry.key === VIEW_KEY)?.value),
  };
}

/**
 * A press on a control inside the card's page, dispatched in the page
 * itself: Chromium hands a hidden window's native pointer to a sandboxed
 * frame unreliably (docs/architecture.md, sharp edges).
 */
export async function pressIn(control: Locator): Promise<void> {
  await control.evaluate((element) => (element as HTMLElement).click());
}

/**
 * A mouse click on a button of the card: the press gives it the keyboard, as
 * a real pointer's does in Chromium, before the click acts.
 */
export async function clickButton(button: Locator): Promise<void> {
  await focusOn(button);
  await pressIn(button);
}

/** Whether the keyboard is on the rows, asked in the card's own page. */
export const rowsHoldKeys = (page: Page): Promise<boolean> =>
  rows(page).evaluate((list) => list.ownerDocument.activeElement === list);

/**
 * Gives the card's page a touch screen, or takes it away, as Chromium tells
 * a page which pointers its computer has, and answers once the card has
 * redrawn for it, since its rows change height. A card's frame can be a
 * process of its own, which has its own debugger session; one in the
 * window's process shares the window's.
 */
export async function setTouchScreen(page: Page, enabled: boolean): Promise<void> {
  const element = await tree(page).elementHandle();
  const frame = await element?.ownerFrame();
  await element?.dispose();
  if (!frame) throw new Error("The idea tree's card is not drawn");
  const context = page.context();
  const session = await context.newCDPSession(frame).catch(() => context.newCDPSession(page));
  await session.send("Emulation.setTouchEmulationEnabled", { enabled });
  const touch = expect(tree(page));
  await (enabled ? touch : touch.not).toHaveAttribute("data-touch");
}

/**
 * Gives the card's page the room a phone's card has, in CSS px, and answers once the page has it: a
 * frame's page hears its new size after the frame has it, and a press before then scrolls by the old one.
 */
export async function setCardSize(page: Page, width: number, height: number): Promise<void> {
  await drawnFrameIn(treeCard(page)).evaluate(
    (frame, size) => {
      const { style } = frame as HTMLElement;
      style.setProperty("width", `${size.width}px`, "important");
      style.setProperty("height", `${size.height}px`, "important");
    },
    { width, height },
  );
  await expect
    .poll(() => tree(page).evaluate(() => [window.innerWidth, window.innerHeight]))
    .toEqual([width, height]);
}

/**
 * Presses whatever the card draws at a point of `target`, in px from its
 * start edge and its top, as a finger that lands there does.
 */
export async function pressAt(target: Locator, x: number, y: number): Promise<void> {
  await target.evaluate(
    (element, at) => {
      const box = element.getBoundingClientRect();
      const hit = element.ownerDocument.elementFromPoint(box.left + at.x, box.top + at.y);
      if (!(hit instanceof HTMLElement)) throw new Error("Nothing is drawn at that point");
      hit.click();
    },
    { x, y },
  );
}

/**
 * Holds `key` on `target`: the key goes down, repeats once as a held key
 * does, and comes up.
 */
export async function holdKey(target: Locator, key: string): Promise<void> {
  await focusOn(target);
  const { keyboard } = target.page();
  await keyboard.down(key);
  await keyboard.down(key);
  await keyboard.up(key);
}

/** A color token of the card's page as the browser resolves it, such as `rgb(242, 212, 92)`. */
export function tokenColor(page: Page, token: string): Promise<string> {
  return tree(page).evaluate((root, name) => {
    const probe = root.ownerDocument.createElement("span");
    probe.style.color = `var(${name})`;
    root.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }, token);
}

/** Whether the selected row draws the ring that says the keyboard is in the tree. */
export function drawsRing(page: Page): Promise<boolean> {
  return tree(page).evaluate((root) => {
    const probe = root.ownerDocument.createElement("span");
    probe.style.boxShadow = "var(--focus-ring-inset)";
    root.append(probe);
    const ring = getComputedStyle(probe).boxShadow;
    probe.remove();
    const selected = root.querySelector("[data-selected]");
    return ring !== "none" && selected !== null && getComputedStyle(selected).boxShadow === ring;
  });
}

/** The words of `drawn` that need more room than they are drawn in, so the card cuts them short. */
function cutShort(drawn: Locator): Promise<string[]> {
  return drawn.evaluateAll((all) =>
    all
      .filter((one) => one.scrollWidth > one.clientWidth || one.scrollHeight > one.clientHeight)
      .map((one) => one.textContent ?? ""),
  );
}

export const cutTitles = (page: Page) =>
  cutShort(tree(page).locator("[data-penny-row] [data-penny-title]"));

export const cutOptions = (page: Page) => cutShort(options(page).locator("span"));

/**
 * How far `target`'s fill stands off a card of the color token `ground`, as the browser paints one
 * over the other: the widest difference of red, green or blue, of 255.
 */
export function fillOver(target: Locator, ground: string): Promise<number> {
  return target.evaluate((element, name) => {
    const canvas = element.ownerDocument.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No canvas to paint on");
    const paint = (color: string) => {
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const style = getComputedStyle(element);
    const card = paint(style.getPropertyValue(name).trim());
    const filled = paint(style.backgroundColor);
    return Math.max(...card.map((part, at) => Math.abs(part - (filled[at] ?? 0))));
  }, ground);
}

/** The color and width of a row's review bar, at its start edge. */
export function reviewBar(target: Locator): Promise<{ color: string; width: string }> {
  return target.evaluate((element) => {
    const style = getComputedStyle(element);
    return { color: style.borderInlineStartColor, width: style.borderInlineStartWidth };
  });
}
