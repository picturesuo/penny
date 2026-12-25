import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { scratchDir } from "../helpers/scratchDirs";
import { launchApp } from "./launch";
import { resizeWindow } from "./layout";
import { heroShot, windowShot } from "./pictures";
import { setThemeViaSettings } from "./theme";

const OUT = process.env.PENN_PICTURES as string;

/** The bordered box a line of words sits in. */
async function box(page: Page, words: string, name: string): Promise<Locator> {
  const line = page.getByText(words, { exact: true }).first();
  await expect(line).toBeVisible();
  await line.evaluate((start, mark) => {
    let at: HTMLElement | null = start as HTMLElement;
    while (at && (parseFloat(getComputedStyle(at).borderTopWidth) === 0 || at.getBoundingClientRect().width < 500)) at = at.parentElement;
    at?.setAttribute("data-hero", mark);
  }, name);
  return page.locator(`[data-hero="${name}"]`);
}

test("hero of the reset row, its neighbours whole", async () => {
  test.setTimeout(180_000);
  const dir = join(OUT, "reset");
  mkdirSync(dir, { recursive: true });
  const { app, page } = await launchApp({
    userDataDir: scratchDir("infinitary-penny-hero-"),
    withMockProvider: true,
    deviceScaleFactor: 2,
  });
  try {
    await resizeWindow(app, page, { width: 960, height: 760 });
    await setThemeViaSettings(page, "light", { close: false });
    await page.getByRole("tab", { name: "General", exact: true }).click();
    const first = await box(page, "Keep a closed task's working files", "first");
    const last = await box(page, "Reset Penny", "last");
    await box(page, "Purge task data", "middle");
    await page
      .locator('[data-hero="middle"]')
      .evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" as ScrollBehavior }));
    await page.mouse.move(760, 26);
    const top = await first.boundingBox();
    const bottom = await last.boundingBox();
    if (!top || !bottom) throw new Error("A row is not on screen");
    // Where the picture goes: down to the gap above SHARING, up into the empty edge of the box above.
    await page.evaluate(
      (at) => {
        const mark = document.createElement("div");
        mark.id = "hero-place";
        Object.assign(mark.style, {
          position: "fixed", pointerEvents: "none", visibility: "hidden",
          left: `${at.left}px`, top: `${at.top}px`, width: `${at.width}px`, height: `${at.height}px`,
        });
        document.body.append(mark);
      },
      { left: top.x, top: top.y - 15, width: top.width, height: bottom.y + bottom.height + 19 - top.y + 15 },
    );
    await windowShot(page, join(dir, "window.png"));
    await heroShot(app, page, { region: page.locator("#hero-place"), name: "penny-says-its-name", dir });
  } finally {
    await app.close();
  }
});
