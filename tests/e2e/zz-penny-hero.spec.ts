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

for (const [view, words] of [
  ["reset", ["Purge task data", "Reset Penny"]],
  ["login", ["Start at login", "Notify me when my first mate needs me"]],
] as const)
  for (const width of [900, 960])
    test(`hero of ${view}, ${width}`, async () => {
      test.setTimeout(180_000);
      const dir = join(OUT, `${view}-${width}`);
      mkdirSync(dir, { recursive: true });
      const { app, page } = await launchApp({
        userDataDir: scratchDir("infinitary-penny-hero-"),
        withMockProvider: true,
        deviceScaleFactor: 2,
      });
      try {
        await resizeWindow(app, page, { width, height: 760 });
        await setThemeViaSettings(page, "light", { close: false });
        await page.getByRole("tab", { name: "General", exact: true }).click();
        const first = await box(page, words[0], "first");
        const second = await box(page, words[1], "second");
        await second.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" as ScrollBehavior }));
        await page.mouse.move(width - 200, 26);
        await windowShot(page, join(dir, "window.png"));
        await heroShot(app, page, { region: first, anchors: [second], name: "penny-says-its-name", dir });
      } finally {
        await app.close();
      }
    });
