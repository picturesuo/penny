import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import electronPath from "electron";
import { scratchDir } from "../helpers/scratchDirs";
import { endCommands, run, runEnv } from "./commandRun";
import { builtAppDir, launchApp } from "./launch";
import { resizeWindow } from "./layout";
import { windowShot as shotNow } from "./pictures";
import { promptInput } from "./prompt";
import { settingRow, settingsSection } from "./settings";
import { pressWindowKey } from "./windowKeys";

const OUT = process.env.PENN_PICTURES as string;
mkdirSync(OUT, { recursive: true });
const LANGUAGES = (process.env.PENN_LANGUAGES ?? "").split(" ").filter(Boolean);
const note = (file: string, line: string) => appendFileSync(join(OUT, file), `${line}\n`);

const windowShot = async (page: Page, path: string) => {
  await page.mouse.move(700, 26);
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            document
              .getAnimations()
              .filter(
                (a) =>
                  a.playState !== "finished" &&
                  a.playState !== "idle" &&
                  a.effect?.getComputedTiming().endTime !== Number.POSITIVE_INFINITY,
              ).length,
        ),
      { timeout: 15_000 },
    )
    .toBe(0);
  await shotNow(page, path);
};

test("settings in eight languages", async () => {
  test.skip(LANGUAGES.length === 0, "another part of this run takes these");
  test.setTimeout(900_000);
  const launched = await launchApp({ withMockProvider: true });
  try {
    const { page, app } = launched;
    await expect(promptInput(page)).toBeEnabled({ timeout: 30_000 });
    await resizeWindow(app, page, { width: 1180, height: 900 });
    await pressWindowKey(app, ",", ["meta"]);
    const tabs = page.locator("[data-settings-tabs] [role='tab']");
    await expect(tabs.first()).toBeVisible();
    await page.waitForTimeout(2000);
    const count = await tabs.count();
    const open = async (id: string) => {
      for (let at = 0; at < count; at++) {
        if (await settingsSection(page, id).isVisible()) return;
        await tabs.nth(at).click();
      }
      if (!(await settingsSection(page, id).isVisible())) throw new Error(`No ${id} tab`);
    };
    for (const language of LANGUAGES) {
      await open("appearance");
      await settingRow(page, "language")
        .locator("select")
        .selectOption(language === "en" ? "" : language);
      await expect(page.locator("html")).toHaveAttribute("lang", language);
      for (let at = 0; at < count; at++) {
        await tabs.nth(at).click();
        const id =
          (await page
            .locator('[role="tabpanel"][data-settings-section]:visible')
            .first()
            .getAttribute("data-settings-section")) ?? String(at);
        const named = settingsSection(page, id).getByText(/Infinitary|Penny/).first();
        if (await named.count())
          await named.evaluate((e) =>
            e.scrollIntoView({ block: "center", behavior: "instant" as ScrollBehavior }),
          );
        await windowShot(page, join(OUT, `${id}-${language}.png`));
        const lines = await settingsSection(page, id).evaluate((el) =>
          (el as HTMLElement).innerText.split("\n").filter((line) => /Infinitary|Penny/.test(line)),
        );
        for (const line of lines) note("settings.txt", `${language} ${id}: ${line}`);
      }
      await open("general");
      const reset = settingRow(page, "reset-infinitary");
      await reset.evaluate((e) =>
        e.scrollIntoView({ block: "center", behavior: "instant" as ScrollBehavior }),
      );
      await windowShot(page, join(OUT, `reset-${language}.png`));
    }
  } finally {
    await launched.close();
  }
});

test("the first open", async () => {
  test.skip(LANGUAGES.length > 0, "another part of this run takes these");
  test.setTimeout(180_000);
  for (const language of ["en", "fr"]) {
    const launched = await launchApp({ env: { INFINITARY_LANGUAGE: language } });
    try {
      const { page, app } = launched;
      await resizeWindow(app, page, { width: 1180, height: 900 });
      await page.waitForTimeout(3000);
      await windowShot(page, join(OUT, `first-open-${language}.png`));
      note("first-open.txt", `--- ${language}\n${await page.evaluate(() => document.body.innerText)}`);
    } finally {
      await launched.close();
    }
  }
});

test("the run commands", async () => {
  test.skip(LANGUAGES.length > 0, "another part of this run takes these");
  test.setTimeout(300_000);
  try {
    const userDataDir = scratchDir("infinitary-names-");
    const env = await runEnv(userDataDir);
    const said = (words: string[]) => {
      const ended = spawnSync(electronPath as unknown as string, [builtAppDir(), ...words], {
        env,
        encoding: "utf8",
        timeout: 60_000,
        cwd: scratchDir("infinitary-names-cwd-"),
      });
      const lines = `${ended.stdout}${ended.stderr}`
        .split("\n")
        .filter((line) => line && !/^\[\d+:|^ERR: /.test(line));
      note("commands.txt", `$ penny ${words.join(" ")}\n${lines.join("\n")}\n(exit ${ended.status})\n`);
    };
    said(["run", "--help"]);
    said(["run", "status"]);
    said(["run", "status", "--help"]);
    said(["start-at-boot", "--help"]);
    said(["start-at-boot"]);
    said(["link"]);
    said(["link", "--help"]);
    said(["work", "--help"]);
    said(["work", "version"]);
    said(["work", "run"]);
    const first = run(env);
    await first.started();
    note("commands.txt", `$ penny run\n${first.lines().join("\n")}\n`);
    said(["run"]);
    said(["run", "status"]);
    first.child.kill("SIGTERM");
    await first.exited;
    note("commands.txt", `(after a stop) ${first.lines().join(" / ")}\n`);
  } finally {
    endCommands();
  }
});
