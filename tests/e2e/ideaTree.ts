import { expect, type Locator, type Page } from "@playwright/test";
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
} from "../../penny/tree/model";
import { readSavedData } from "./savedData";

/**
 * The idea tree's window (docs/idea-tree.md, "The window"), read by its stable
 * `data-penny-*` hooks: a leaf by the title its fixture gave it, everything
 * else by its hook, never by the app's words. Every spec that reads the window
 * goes through here.
 */

/** Its one command: brings the tree up with the keyboard in it. */
export const OPEN_IDEA_TREE = "tree.open";

export const tree = (page: Page): Locator => page.locator("[data-penny-tree]");

/** The plain list of the rows drawn, which holds the keyboard and serves screen readers. */
export const rows = (page: Page): Locator => tree(page).locator("[data-penny-rows]");
export const everyRow = (page: Page): Locator => rows(page).locator("[data-penny-row]");

/** The titles of the rows in the plain list, top down. */
export const titles = (page: Page): Promise<string[]> =>
  everyRow(page).evaluateAll((all) => all.map((row) => row.getAttribute("data-title") ?? ""));

const titled = (title: string) => `[data-title="${title.replace(/["\\]/g, "\\$&")}"]`;

/** A row in the plain list by its whole title. */
export const row = (page: Page, title: string): Locator =>
  rows(page).locator(`[data-penny-row]${titled(title)}`);
export const selectedRow = (page: Page): Locator => rows(page).locator('[aria-selected="true"]');

/** The dots drawn, one a leaf or one a folded part. */
export const leaves = (page: Page): Locator => tree(page).locator("[data-penny-leaf]");
export const leaf = (page: Page, title: string): Locator =>
  tree(page).locator(`[data-penny-leaf]${titled(title)}`);
export const litLeaves = (page: Page): Promise<string[]> =>
  tree(page)
    .locator("[data-penny-leaf][data-on]")
    .evaluateAll((all) => all.map((one) => one.getAttribute("data-title") ?? "").sort());
export const branchName = (page: Page, title: string): Locator =>
  tree(page).locator(`[data-penny-name]${titled(title)}`);
export const branchNames = (page: Page): Locator => tree(page).locator("[data-penny-name]");

/** The one place to read, at the end side of the window. */
export const reading = (page: Page): Locator => tree(page).locator("[data-penny-say]");
export const heading = (page: Page): Locator => reading(page).locator("[data-penny-title]");
export const reasons = (page: Page): Locator => reading(page).locator("[data-penny-why] li");
export const total = (page: Page): Locator => reading(page).locator("[data-penny-total]");
export const picks = (page: Page): Locator => reading(page).locator("[data-penny-pick]");
export const pick = (page: Page, digit: number): Locator =>
  reading(page).locator(`[data-penny-pick="${digit}"]`);
export const act = (page: Page, name: string): Locator =>
  tree(page).locator(`[data-penny-act="${name}"]`);
export const steps = (page: Page): Locator => reading(page).locator("[data-penny-step]");
export const meter = (page: Page): Locator => reading(page).locator("[data-penny-meter]");
export const waitingCard = (page: Page): Locator => reading(page).locator("[data-penny-waiting]");
export const note = (page: Page): Locator => reading(page).locator("[data-penny-note]");
/** The field under the reading column: what feels off, or a person's own words for the leaf they are on. */
export const field = (page: Page): Locator => tree(page).locator("[data-penny-field]");

export const mode = (page: Page): Promise<string | null> =>
  tree(page).getAttribute("data-penny-tree");

type SavedTree = { top: string | null; rows: Row[]; choices: Choice[]; view: View };

/** The trees as the store holds them, read from the data folder. */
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

/** Whether the keyboard is in the tree: its plain list, its field or a button. */
export const treeHoldsKeys = (page: Page): Promise<boolean> =>
  tree(page).evaluate((window) => window.contains(document.activeElement));

/** Rests the pointer on what is drawn, as a hand does, at its middle. */
export async function pointAt(page: Page, target: Locator): Promise<void> {
  await expect(target).toBeVisible();
  const box = await target.boundingBox();
  if (!box) throw new Error("Nothing is drawn to point at");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 3 });
}

export async function pressOn(page: Page, target: Locator): Promise<void> {
  await pointAt(page, target);
  await page.mouse.down();
  await page.mouse.up();
}

/** Every pair of the window's words that covers one another, and every leaf a branch's name covers. */
export async function overlaps(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    // What the reading column scrolls out of sight covers nothing.
    const shown = (one: Element) => {
      const own = one.getBoundingClientRect();
      const column = one.parentElement?.closest("[data-penny-say]")?.getBoundingClientRect();
      return {
        left: own.left,
        right: own.right,
        top: Math.max(own.top, column?.top ?? own.top),
        bottom: Math.min(own.bottom, column?.bottom ?? own.bottom),
      };
    };
    const root = document.querySelector("[data-penny-tree]");
    const drawn = [
      ...(root?.querySelectorAll(
        "[data-penny-name], [data-penny-say] > *, [data-penny-field], [data-penny-idea]",
      ) ?? []),
      ...document.querySelectorAll("[data-prompt-dock]"),
    ].filter((one) => {
      const style = getComputedStyle(one);
      return (
        style.visibility !== "hidden" && style.opacity !== "0" && one.getClientRects().length > 0
      );
    });
    const found: string[] = [];
    for (const [at, a] of drawn.entries())
      for (const b of drawn.slice(at + 1)) {
        if (a.contains(b) || b.contains(a)) continue;
        const [x, y] = [shown(a), shown(b)];
        const wide = Math.min(x.right, y.right) - Math.max(x.left, y.left);
        const tall = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top);
        if (wide > 1 && tall > 1) found.push(`${a.textContent} / ${b.textContent}`);
      }
    for (const name of drawn.filter((one) => one.matches("[data-penny-name]"))) {
      const box = name.getBoundingClientRect();
      for (const dot of root?.querySelectorAll("[data-penny-leaf]") ?? []) {
        const at = dot.getBoundingClientRect();
        const x = (at.left + at.right) / 2;
        const y = (at.top + at.bottom) / 2;
        const far = Math.hypot(
          Math.max(box.left - x, 0, x - box.right),
          Math.max(box.top - y, 0, y - box.bottom),
        );
        if (far < at.width / 2)
          found.push(`${name.textContent} / leaf ${dot.getAttribute("data-title")}`);
      }
    }
    return found;
  });
}

/** A color token of the window as the browser resolves it. */
export function tokenColor(page: Page, token: string): Promise<string> {
  return tree(page).evaluate((root, name) => {
    const probe = document.createElement("span");
    probe.style.color = `var(${name})`;
    root.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }, token);
}

export async function expectReading(page: Page, title: string): Promise<void> {
  await expect(heading(page)).toHaveText(title);
}
