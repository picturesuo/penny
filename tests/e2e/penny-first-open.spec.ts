import { expect, type Page, test } from "@playwright/test";
import {
  authDecisionCard,
  FIRSTMATE_SIGN_IN_CARD_ID,
  PROVIDER_SIGN_IN_TITLE,
} from "../../src/core/orchestrator/hostCards";
import { CardStore } from "../../src/core/storage/cardStore";
import { openDatabase } from "../../src/core/storage/db";
import { FIRSTMATE_RECIPIENT, WAKE_COALESCE_MS } from "../../src/core/storage/inboxStore";
import * as m from "../../src/shared/i18n/messages.generated";
import { scratchDir } from "../helpers/scratchDirs";
import { waitForFirstmateIdle } from "./crew";
import { askFirstmate } from "./lastTurn";
import { type LaunchedApp, launchApp } from "./launch";
import { minimumWindowSize, resizeWindow, within } from "./layout";
import { MOCK_KEY_PROVIDER_ID, mockProviderOverrideModelsJson } from "./mockModels";
import {
  ANSWER_PROMPT_MARKER,
  MOCK_ANSWER_TITLE,
  type MockProviderServer,
  startMockProvider,
} from "./mockProvider";
import { windowShot } from "./pictures";
import { promptInput } from "./prompt";
import { readSavedData } from "./savedData";
import { settingRow } from "./settings";
import { cardLeave, shownCard, shownCardFrame, stageAtRest } from "./stack";
import { focusOn, pressKey, typeInto } from "./windowKeys";

/**
 * Penny's own home, as the approved drawing of its first window shows it
 * (penny/README.md, "Penny's own home"): an app nobody has signed in to opens
 * on Penny's icon, one box for the idea and one example; sign-in is asked
 * under the idea, which is kept through it; until then nothing the app does
 * by itself takes that first open away (docs/first-launch.md, "Before anyone
 * signs in"); and the home it opens draws the icon, never Infinitary's cube
 * face or crew. Penny's colors are the look it starts in, and a look someone
 * saved stays.
 *
 * Data: a fresh profile per test and a key signed in to the stand-in provider.
 */
const IDEA = "a website for my bakery";
const PENNY_ACCENT = "#204fda";
const DARK_ACCENT = "#7fdcff";

const picture = (name: string) => test.info().outputPath(`${name}.png`);
const idea = (page: Page) => page.locator("[data-penny-idea]");
const mark = (page: Page) => page.locator("[data-penny-mark]");
const signIn = (page: Page) => page.locator('[data-gate-choice="here"]');
const chip = (page: Page) => page.locator(`[data-connect-provider="${MOCK_KEY_PROVIDER_ID}"]`);
const accent = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.body).getPropertyValue("--accent").trim());
const cardAccent = (page: Page) =>
  shownCardFrame(page)
    .locator("body")
    .evaluate((body) => getComputedStyle(body).getPropertyValue("--accent").trim());

let launched: LaunchedApp;
let provider: MockProviderServer | undefined;

/** Opens an app nobody has signed in to, whose key sign-in reaches the stand-in. */
async function openFirst(
  options: { userDataDir?: string; homeDir?: string; env?: Record<string, string> } = {},
): Promise<Page> {
  provider ??= await startMockProvider();
  launched = await launchApp({
    ...options,
    reuseMockProvider: provider,
    modelsJson: mockProviderOverrideModelsJson,
  });
  return launched.page;
}

/** The app's own notice to its first mate that the disk is filling up, from its save until it is handled. */
const diskNotice = () =>
  readSavedData(
    launched.userDataDir,
    (db) =>
      db
        .prepare(
          `SELECT created_at AS at, delivered_at AS read,
             json_extract(payload, '$.facts.warningId') AS warning FROM inbox
           WHERE recipient = ? AND json_extract(payload, '$.facts.kind') = 'disk-filling'`,
        )
        .get(FIRSTMATE_RECIPIENT) as
        | { at: number; read: number | null; warning: string }
        | undefined,
  );

/** Opens an app whose first mate can answer. */
async function openHome(folders: { userDataDir?: string; homeDir?: string } = {}): Promise<Page> {
  launched = await launchApp({ ...folders, withMockProvider: true });
  await expect(promptInput(launched.page)).toBeEnabled({ timeout: 20_000 });
  return launched.page;
}

/** Gives the open sign-in step a key, which closes the first open. */
async function signInWithKey(page: Page): Promise<void> {
  await chip(page).click();
  await page.locator("[data-connect-method]").getByRole("button", { name: "API key" }).click();
  const aside = page.locator("[data-connect-aside]");
  await aside.locator("input[type='password']").fill("sk-penny-first-open");
  await aside.getByRole("button", { name: "Submit" }).click();
  await expect(page.locator("[data-first-run-gate]")).toHaveCount(0);
}

test.afterEach(async () => {
  await launched.close();
  await provider?.close();
  provider = undefined;
});

test("the first open shows only the icon, one box, one example and one small link", async () => {
  const page = await openFirst();
  const { app } = launched;
  for (const size of [{ width: 1200, height: 800 }, await minimumWindowSize(app)]) {
    await resizeWindow(app, page, size);
    await expect(idea(page)).toBeFocused();
    await expect(idea(page)).toHaveAttribute("placeholder", m.pennyOpenAsk());
    const shown = [
      mark(page),
      idea(page),
      page.getByRole("button", { name: m.pennyOpenExample(), exact: true }),
      page.getByRole("button", { name: m.pennyOpenElsewhere(), exact: true }),
    ];
    const window = await page.evaluate(() => ({
      x: 0,
      y: 0,
      width: innerWidth,
      height: innerHeight,
    }));
    for (const part of shown) {
      await expect(part).toBeVisible();
      const box = await part.boundingBox();
      if (!box) throw new Error("A part of the first open has no box");
      expect(within(box, window)).toEqual([]);
    }
    for (const hidden of ["[data-rail]", "[data-prompt-dock]"])
      await expect(page.locator(hidden).filter({ visible: true })).toHaveCount(0);
    await expect(page.locator("[data-crew-formation], [data-mac-choice]")).toHaveCount(0);
    await windowShot(page, picture(`first-open-${size.width}`));
  }
  expect(
    await mark(page)
      .locator("img")
      .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0),
  ).toBe(true);
  expect(await accent(page)).toBe(PENNY_ACCENT);
  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(
    /^(system-ui|-apple-system)/,
  );
});

test("the idea is kept through sign-in and waits unsent in the message box", async () => {
  const page = await openFirst();
  await expect(idea(page)).toBeFocused();
  // A box with nothing in it goes nowhere.
  await page.keyboard.press("Enter");
  await expect(idea(page)).toBeVisible();

  await typeInto(idea(page), IDEA);
  await page.keyboard.press("Enter");
  const heading = page.locator("[data-gate-title]");
  await expect(heading).toHaveText(IDEA);
  await expect(signIn(page)).toHaveText(m.pennyOpenSignIn());
  await windowShot(page, picture("sign-in"));

  await page.getByRole("button", { name: m.pennyOpenEdit(), exact: true }).click();
  await expect(idea(page)).toHaveValue(IDEA);
  await typeInto(idea(page), " and cafe");
  await page.keyboard.press("Enter");
  await expect(heading).toHaveText(`${IDEA} and cafe`);

  await signIn(page).click();
  await expect(heading).toHaveText(`${IDEA} and cafe`);
  // A provider's step opened and left alone drops nothing, and the idea holds its place over it.
  const top = async () => (await heading.boundingBox())?.y;
  const stood = await top();
  expect(stood).toBeGreaterThan(0);
  await chip(page).click();
  await expect(page.locator("[data-first-run-gate][data-sign-in-step]")).toBeVisible();
  await expect.poll(top).toBe(stood);
  await page.locator("[data-connect-method]").getByRole("button", { name: "API key" }).click();
  await page.locator("[data-connect-aside]").getByRole("button", { name: "Cancel" }).click();
  await expect(heading).toHaveText(`${IDEA} and cafe`);
  await windowShot(page, picture("providers"));
  await signInWithKey(page);

  await expect(promptInput(page)).toBeFocused();
  await expect(promptInput(page)).toHaveValue(`${IDEA} and cafe`);
  expect(await promptInput(page).evaluate((box: HTMLTextAreaElement) => box.selectionStart)).toBe(
    `${IDEA} and cafe`.length,
  );
  expect(launched.mockProvider?.requests()).toBe(0);
  await windowShot(page, picture("home-with-idea"));

  // A draft the app starts later goes in front of the idea, never over it.
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("tab", { name: "Appearance", exact: true }).click();
  await settingRow(page, "theme")
    .getByRole("button", { name: m.settingsAppearanceThemeOwnDescribe(), exact: true })
    .click();
  await expect(promptInput(page)).toHaveValue(
    `${m.settingsAppearanceThemeOwnDraft()}${IDEA} and cafe`,
  );
});

// Source: the user's ask that Penny opens on its own first open until someone signs in, also after
// a memory, disk or other notice reached the first mate. The notice is the app's own, from the
// stand-in free space a nearly full computer has (docs/e2e-contracts.md).
test("a disk notice before sign-in leaves the first open up, and is read once someone signs in", async () => {
  const env = { INFINITARY_DISK_FREE_GIB: "6" };
  let page = await openFirst({ env });
  await typeInto(idea(page), IDEA);
  await expect.poll(diskNotice, { timeout: 45_000 }).toMatchObject({ read: null });
  // The first mate takes a notice up once its siblings had this long to join it.
  await expect
    .poll(() => Date.now() - (diskNotice()?.at ?? Date.now()), { timeout: 10_000 })
    .toBeGreaterThan(WAKE_COALESCE_MS);
  await expect(idea(page)).toHaveValue(IDEA);
  await expect(idea(page)).toBeFocused();

  // A notice this old is taken up as the app starts.
  const { userDataDir, homeDir } = launched;
  await launched.close();
  page = await openFirst({ userDataDir, homeDir, env });
  await expect(idea(page)).toBeFocused();
  await typeInto(idea(page), IDEA);
  await page.keyboard.press("Enter");
  await signIn(page).click();
  const notice = diskNotice();
  expect(notice).toMatchObject({ read: null, warning: expect.stringContaining("disk-warning:") });
  const asked = () => provider?.requestBodies() ?? [];
  expect(asked()).toEqual([]);
  await windowShot(page, picture("sign-in-after-notice"));
  await signInWithKey(page);
  await expect(promptInput(page)).toHaveValue(IDEA);
  await expect
    .poll(() => asked().some((body) => body.includes(notice?.warning ?? "")), { timeout: 30_000 })
    .toBe(true);
  expect(
    readSavedData(userDataDir, (db) =>
      db.prepare("SELECT title FROM cards WHERE id = ?").all(FIRSTMATE_SIGN_IN_CARD_ID),
    ),
  ).toEqual([]);
});

test("a sign-in card an earlier version left up is put away for the first open", async () => {
  const userDataDir = scratchDir("penny-left-card-");
  const db = openDatabase(userDataDir);
  new CardStore(db).upsert({
    ...authDecisionCard(
      FIRSTMATE_SIGN_IN_CARD_ID,
      "firstmate",
      "Your first mate needs a signed-in subscription to answer.",
    ),
    createdAt: Date.now(),
  });
  db.close();
  const page = await openFirst({ userDataDir });
  await expect(idea(page)).toBeFocused();
  await expect(mark(page)).toBeVisible();
  await expect(shownCard(page, PROVIDER_SIGN_IN_TITLE)).toHaveCount(0);
  await windowShot(page, picture("first-open-after-left-card"));
});

test("the example becomes the idea, and the link reaches the two other computers", async () => {
  const page = await openFirst();
  await page.locator("[data-penny-example]").click();
  await expect(page.locator("[data-gate-title]")).toHaveText(m.pennyOpenExample());
  await expect(signIn(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(idea(page)).toHaveValue(m.pennyOpenExample());
  await idea(page).fill(IDEA);

  await page.locator("[data-penny-elsewhere]").click();
  await expect(signIn(page)).toHaveCount(0);
  await windowShot(page, picture("other-computer"));
  for (const choice of ["another", "running"]) {
    await page.locator(`[data-gate-choice="${choice}"]`).click();
    await expect(page.locator(`[data-gate-choice="${choice}"]`)).toHaveCount(0);
    await windowShot(page, picture(`other-computer-${choice}`));
    await page.getByRole("button", { name: "Back", exact: true }).click();
  }
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(idea(page)).toHaveValue(IDEA);
});

test("the first open works from the keyboard, step by step and back", async () => {
  const page = await openFirst();
  await expect(idea(page)).toBeFocused();
  await typeInto(idea(page), IDEA);
  await page.keyboard.press("Enter");
  await expect(signIn(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-connect-provider]").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(signIn(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(idea(page)).toBeFocused();
  await expect(idea(page)).toHaveValue(IDEA);
  await focusOn(page.locator("[data-penny-elsewhere]"));
  await pressKey(page.locator("[data-penny-elsewhere]"), "Enter");
  await expect(page.locator('[data-gate-choice="another"]')).toBeFocused();

  // Escape keeps what a join under way was given, and steps back once it is cancelled.
  await pressKey(page.locator('[data-gate-choice="running"]'), "Enter");
  await focusOn(page.locator("[data-join-address-chip]"));
  await pressKey(page.locator("[data-join-address-chip]"), "Enter");
  const join = page.locator('[data-join-another-mac="address"]');
  const address = join.locator("input").first();
  await typeInto(address, "100.86.12.40");
  await page.keyboard.press("Escape");
  await expect(address).toHaveValue("100.86.12.40");
  await pressKey(join.getByRole("button", { name: m.devicesJoinCancel(), exact: true }), "Enter");
  await expect(page.locator("[data-join-address-chip]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-gate-choice="running"]')).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(idea(page)).toHaveValue(IDEA);
});

test("the home draws Penny's icon, which names the state and steps behind a card", async () => {
  const page = await openHome();
  await expect(page.locator("[data-crew-formation]")).toHaveCount(0);
  await windowShot(page, picture("home"));

  await askFirstmate(page, `Where do I start? ${ANSWER_PROMPT_MARKER}`);
  await expect(shownCard(page, MOCK_ANSWER_TITLE)).toBeVisible();
  await expect(mark(page)).toBeHidden();
  // A card is drawn in Penny's colors, in its own frame.
  await expect.poll(() => cardAccent(page)).toBe(PENNY_ACCENT);
  await stageAtRest(page);
  await windowShot(page, picture("home-card"));
  await cardLeave(page).click();
  await expect(mark(page)).toBeVisible();
  // The icon says the first mate's state, as the cube face did.
  await waitForFirstmateIdle(page);
});

test("a saved look stays, and Penny's colors are one theme among the others", async () => {
  const userDataDir = scratchDir("penny-saved-look-");
  const db = openDatabase(userDataDir);
  db.prepare("INSERT INTO settings (key, value) VALUES ('appearance', ?)").run(
    JSON.stringify({ theme: "dark" }),
  );
  db.close();
  let page = await openHome({ userDataDir });
  expect(await accent(page)).toBe(DARK_ACCENT);

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("tab", { name: "Appearance", exact: true }).click();
  await page
    .getByRole("radiogroup", { name: "Theme", exact: true })
    .getByRole("radio", { name: "Penny", exact: true })
    .check();
  await expect.poll(() => accent(page)).toBe(PENNY_ACCENT);
  await windowShot(page, picture("settings"));
  const { homeDir } = launched;
  await launched.close();

  page = await openHome({ userDataDir, homeDir });
  expect(await accent(page)).toBe(PENNY_ACCENT);
});
