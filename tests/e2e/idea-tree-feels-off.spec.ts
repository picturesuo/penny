import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { expect, type Locator, type Page, test } from "@playwright/test";
import * as m from "../../resources/runbooks/penny-tree/panel/messages.generated";
import { DECISION_USES_WORDS } from "../../src/renderer/src/settings/modelsWords";
import { DECISION_APPROVAL_VERSION } from "../../src/shared/decisionUses";
import * as words from "../../src/shared/i18n/messages.generated";
import { scratchDir } from "../helpers/scratchDirs";
import { seedAccountAuth, seedAccountRegistry, seedAccountStore } from "./accountFixtures";
import {
  feelsOff,
  ideaField,
  leafAlso,
  leafFrom,
  leaves,
  offNote,
  pressIn,
  rows as rowList,
  rowTitle,
  savedTree,
  selectedRow,
  setTouchScreen,
  tree,
} from "./ideaTree";
import { evidenceDir, key, openTree, picture, seedPlanner } from "./ideaTreePlanner";
import { launchApp } from "./launch";
import { MOCK_MODEL_ID, MOCK_PROVIDER_ID } from "./mockModels";
import { modelsSection } from "./modelsBoard";
import { heroShot, regionShot } from "./pictures";
import { seedQuotaFixture } from "./quotaFixtures";
import { whatsOff } from "./scenarios/whatsOff";
import { shownEntry } from "./stack";
import { PLANNER, WEEK_REASON } from "./weekPlanner";
import { pressKey, typeInto, untilFocused } from "./windowKeys";

/**
 * What feels off (docs/idea-tree.md): a person types it on the card and gets
 * the leaves that could cause it, each with who asked, why, and what else
 * changes with it.
 */

const HARD_TO_TELL = "I cannot tell which person has which colour";

const say = async (page: Page, words: string) => {
  await typeInto(ideaField(page), words);
  await pressKey(ideaField(page), "Enter");
};
const leafTitles = (page: Page) => rowTitle(leaves(page)).allTextContents();
const settingsPicture = async (region: Locator, name: string) => {
  const evidence = evidenceDir();
  if (evidence) await regionShot(region, join(evidence, `idea-tree-${name}.png`));
};
const list = (page: Page) => tree(page).locator("[data-penny-off]");

test("typing what feels off answers the leaves that could cause it, each with who asked, why and what else changes, and Enter opens one in the tree", async () => {
  const userDataDir = scratchDir("infinitary-idea-tree-off-");
  seedPlanner(userDataDir, { relies: true });
  const launched = await launchApp({ userDataDir, withMockProvider: true });
  try {
    const { page } = launched;
    await openTree(launched);
    const rows = savedTree(userDataDir).rows;

    await test.step("F has the field take what feels off, and F again takes it back", async () => {
      await key(page, "f");
      await untilFocused(ideaField(page));
      await expect(ideaField(page)).toHaveAttribute("placeholder", m.pennyPanelOffAsk());
      await picture(page, "off-asking");
      await pressIn(feelsOff(page));
      await expect(ideaField(page)).toHaveAttribute("placeholder", m.pennyPanelTell());
    });

    await test.step("the likeliest leaf stands first, with the Need's owner and reason, and all that relies on it", async () => {
      await pressIn(feelsOff(page));
      await say(page, HARD_TO_TELL);
      const first = leaves(page).first();
      await expect(rowTitle(first)).toHaveText(PLANNER.colour);
      await expect(leafFrom(first)).toHaveText(`${WEEK_REASON.owner} · ${WEEK_REASON.source}`);
      await expect(leafAlso(first)).toHaveText(
        m.pennyPanelOffAlso({ titles: [PLANNER.print, PLANNER.tablet].join(" · ") }),
      );
      await expect(list(page)).toBeFocused();
      await picture(page, "off-found");
      if (evidenceDir()) {
        await heroShot(launched.app, page, {
          region: shownEntry(page),
          name: "idea-tree-feels-off",
        });
      }
    });

    await test.step("Enter opens the leaf in the tree, and nothing in the trees changed", async () => {
      await pressKey(list(page), "Enter");
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.colour);
      await expect(ideaField(page)).toHaveAttribute("placeholder", m.pennyPanelTell());
      expect(savedTree(userDataDir).rows).toEqual(rows);
    });

    await test.step("words that match nothing get one question, and its answer is searched with them", async () => {
      await key(page, "f");
      await say(page, "it gets on everyone's nerves");
      await expect(offNote(page)).toHaveText(m.pennyPanelOffWhere());
      await expect(ideaField(page)).toHaveAttribute("placeholder", m.pennyPanelOffWhere());
      await picture(page, "off-question");
      await say(page, "when I drag something");
      await expect.poll(() => leafTitles(page)).toEqual([PLANNER.drag]);
    });

    await test.step("a second miss says so and asks no more", async () => {
      await pressKey(list(page), "f");
      await untilFocused(rowList(page));
      await key(page, "f");
      await say(page, "it gets on everyone's nerves");
      await expect(offNote(page)).toHaveText(m.pennyPanelOffWhere());
      await say(page, "honestly, everywhere");
      await expect(offNote(page)).toHaveText(m.pennyPanelOffNothing());
      await expect(ideaField(page)).toHaveAttribute("placeholder", m.pennyPanelOffAsk());
      await picture(page, "off-nothing");
    });

    await test.step("on a touch screen a tap asks and a tap opens the leaf", async () => {
      await pressIn(feelsOff(page));
      await setTouchScreen(page, true);
      await pressIn(feelsOff(page));
      await say(page, HARD_TO_TELL);
      await pressIn(leaves(page).first());
      await expect(rowTitle(selectedRow(page))).toHaveText(PLANNER.colour);
    });
  } finally {
    await launched.close();
  }
});

/** One signed-in account: Settings lists Decisions only where a model can be placed. */
const seedAccount = (userDataDir: string) => {
  const id = "acct_codex_off";
  const provider = "openai-codex";
  seedAccountStore(userDataDir, provider, id, { recursive: true, mode: 0o700 });
  const expires = Date.now() + 30 * 24 * 3600 * 1000;
  seedAccountAuth(
    userDataDir,
    provider,
    id,
    { [provider]: { type: "oauth", access: "fake-access", refresh: "fake-refresh", expires } },
    { mode: 0o600 },
  );
  seedAccountRegistry(
    userDataDir,
    [
      {
        id,
        providerId: provider,
        label: "Personal",
        kind: "subscription_oauth",
        createdAt: Date.now(),
        enabled: true,
      },
    ],
    {},
    { mode: 0o600 },
  );
};

/** That account's reading. */
const accountReading = () =>
  seedQuotaFixture(scratchDir("infinitary-idea-tree-off-quota-"), {
    generatedAt: new Date().toISOString(),
    providers: [
      {
        provider: "codex",
        label: "Codex",
        accountId: "acct_codex_off",
        accountLabel: "Personal",
        status: "ok",
        stale: false,
        windows: [{ id: "weekly", label: "weekly", percentRemaining: 62 }],
      },
    ],
  });

// The question sends leaf names to a model, so it waits for the person's own yes.
test("the names of leaves reach a model only after the person agrees in Settings, and the pick of a decision model or of a chat model then stands first", async () => {
  const asked: { state: Record<string, unknown>; criteria: Record<string, string> }[] = [];
  const model = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      const { state, questions } = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      const criteria: Record<string, string> = questions.likeliest?.criteria ?? {};
      if (questions.likeliest) asked.push({ state, criteria });
      const choice = Object.keys(criteria).at(-1) ?? "";
      response.writeHead(200, { "content-type": "application/json" });
      response.end(
        JSON.stringify({
          model: "jev-1.13.0",
          answers: {
            likeliest: {
              type: "choice",
              choice,
              confidence: 0.9,
              probabilities: { [choice]: 0.9 },
            },
          },
          usage: { input_tokens: 200, output_tokens: 0 },
        }),
      );
    });
  });
  await new Promise<void>((resolve) => model.listen(0, "127.0.0.1", resolve));
  const { port } = model.address() as AddressInfo;
  const userDataDir = scratchDir("infinitary-idea-tree-off-model-");
  seedPlanner(userDataDir);
  seedAccount(userDataDir);
  const launched = await launchApp({
    userDataDir,
    withMockProvider: true,
    scenarios: [whatsOff],
    env: {
      INFINITARY_JEV_URL: `http://127.0.0.1:${port}/v1/systemone`,
      INFINITARY_QUOTA_FIXTURE_DIR: accountReading(),
    },
  });
  try {
    const { page } = launched;
    await page.evaluate(async (consentedVersion) => {
      await window.infinitary.models.setDecisionKey("jev", "ts-live-e2e-0000000000");
      await window.infinitary.models.setDecisions({
        version: 1,
        answerer: { kind: "native", id: "jev" },
        egress: { jev: { enabled: true, consentedVersion } },
      });
    }, DECISION_APPROVAL_VERSION);
    const searched = async () => {
      await openTree(launched);
      await key(page, "f");
      await say(page, "the week on a page, a colour for each person");
      await expect(leaves(page)).not.toHaveCount(0);
      return leafTitles(page);
    };
    const byWords = await searched();
    expect(byWords.length).toBeGreaterThan(1);
    expect(asked).toEqual([]);

    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("tab", { name: "Intelligence" }).click();
    const head = modelsSection(page).getByRole("button", { name: /^Models/ });
    if ((await head.getAttribute("aria-expanded")) !== "true") await head.click();
    const use = page.locator('[data-decision-use="whats-off"]');
    await use.getByRole("switch").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText(words.pennyDecisionOffShared());
    await settingsPicture(dialog, "off-consent");
    await dialog.getByRole("button", { name: DECISION_USES_WORDS.turnOn, exact: true }).click();
    await expect(use.getByRole("switch")).toHaveAttribute("aria-checked", "true");
    await settingsPicture(use, "off-use");

    const picked = await searched();
    expect(asked).toHaveLength(1);
    expect(asked[0]?.state).toEqual({
      what_feels_off: "the week on a page, a colour for each person",
    });
    expect(Object.values(asked[0]?.criteria ?? {}).at(-1)).toContain(picked[0]);
    expect(picked[0]).not.toBe(byWords[0]);

    await test.step("a chat model, the answerer where no decision model is set up, has its pick read too", async () => {
      await page.evaluate(
        (offering) =>
          window.infinitary.models.setDecisions({
            version: 1,
            answerer: { kind: "adapted", offering },
            egress: {},
          }),
        `${MOCK_PROVIDER_ID}/${MOCK_MODEL_ID}`,
      );
      // Back to the tree, since a new search starts from its rows.
      await pressKey(list(page), "f");
      await untilFocused(rowList(page));
      expect(await searched()).toEqual(picked);
      expect(asked).toHaveLength(1);
    });
  } finally {
    await launched.close();
    await new Promise<void>((resolve) => model.close(() => resolve()));
  }
});
