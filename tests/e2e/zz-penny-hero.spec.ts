import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { scratchDir } from "../helpers/scratchDirs";
import { launchApp } from "./launch";
import { resizeWindow } from "./layout";
import { heroShot, windowShot } from "./pictures";
import { setThemeViaSettings } from "./theme";

const OUT = process.env.PENN_PICTURES as string;
for (const scale of [2])
  for (const width of [960, 1000])
    test(`hero at ${scale}, ${width}`, async () => {
      test.setTimeout(180_000);
      const dir = join(OUT, `scale-${scale}-${width}`);
      mkdirSync(dir, { recursive: true });
      const { app, page } = await launchApp({
        userDataDir: scratchDir("infinitary-penny-hero-"),
        withMockProvider: true,
        ...(scale === 2 ? { deviceScaleFactor: 2 } : {}),
      });
      try {
        await resizeWindow(app, page, { width, height: 760 });
        await setThemeViaSettings(page, "light", { close: false });
        await page.getByRole("tab", { name: "General", exact: true }).click();
        const line = page.getByText("Reset Penny", { exact: true }).first();
        const says = page.getByText("Takes Penny on this computer back to how it was just installed.", { exact: true });
        const press = page.getByRole("button", { name: "Reset", exact: true }).first();
        await expect(line).toBeVisible();
        await line.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" as ScrollBehavior }));
        await page.mouse.move(width - 200, 26);
        await windowShot(page, join(dir, "window.png"));
        await heroShot(app, page, { region: line, anchors: [says, press], name: "penny-says-its-name", dir });
      } finally {
        await app.close();
      }
    });
