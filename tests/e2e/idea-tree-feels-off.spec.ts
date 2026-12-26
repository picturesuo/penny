import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { DECISION_USES_WORDS } from "../../src/renderer/src/settings/modelsWords";
import { DECISION_APPROVAL_VERSION } from "../../src/shared/decisionUses";
import * as m from "../../src/shared/i18n/messages.generated";
import { scratchDir } from "../helpers/scratchDirs";
import { seedAccountAuth, seedAccountRegistry, seedAccountStore } from "./accountFixtures";
import {
  expectReading,
  field,
  heading,
  litLeaves,
  mode,
  note,
  pick,
  picks,
  pressOn,
  reasons,
  savedTree,
  selectedRow,
  total,
  treeHoldsKeys,
} from "./ideaTree";
import { evidenceDir, key, openTree, picture, seedPlanner } from "./ideaTreePlanner";
import { launchApp } from "./launch";
import { MOCK_MODEL_ID, MOCK_PROVIDER_ID } from "./mockModels";
import { modelsSection } from "./modelsBoard";
import { regionShot } from "./pictures";
import { seedQuotaFixture } from "./quotaFixtures";
import { whatsOff } from "./scenarios/whatsOff";
import { BOARD_OPTIONS, PLANNER, WEEK_REASON } from "./weekPlanner";
import { focusOn, pressKey, typeInto, untilFocused } from "./windowKeys";

/**
 * What feels off (docs/idea-tree.md): a person types it in the window's field
 * and the leaves that could cause it light up, each with who asked, why, what
 * else changes with it, and what they can do about it.
 */

const HARD_TO_TELL = "I cannot tell which person has which colour";

const say = async (page: Page, words: string) => {
  await focusOn(field(page));
  await typeInto(field(page), words);
  await pressKey(field(page), "Enter");
};
const found = (page: Page) =>
  picks(page).evaluateAll((all) => all.map((one) => one.getAttribute("data-title") ?? ""));
const settingsPicture = async (region: Locator, name: string) => {
  const evidence = evidenceDir();
  if (evidence) await regionShot(region, join(evidence, `idea-tree-${name}.png`));
};

test("saying what feels off lights the leaves that could cause it, picking one shows who asked, why and what else changes, and an option taken there comes back with Undo", async () => {
  const userDataDir = scratchDir("infinitary-idea-tree-off-");
  seedPlanner(userDataDir, { relies: true });
  const launched = await launchApp({ userDataDir, withMockProvider: true });
  try {
    const { page } = launched;
    await openTree(launched);
    const rows = savedTree(userDataDir).rows;

    await test.step("F puts the keyboard in the field, and Escape gives it back to the tree", async () => {
      await key(page, "f");
      await untilFocused(field(page));
      await expect(field(page)).toHaveAttribute("placeholder", m.pennyTreeOffAsk());
      await page.keyboard.press("Escape");
      expect(await treeHoldsKeys(page)).toBe(true);
    });

    await test.step("every leaf found lights in the tree, the likeliest first in the list", async () => {
      await say(page, HARD_TO_TELL);
      await expect(pick(page, 1)).toHaveAttribute("data-title", PLANNER.colour);
      const titles = await found(page);
      await expect(total(page)).toHaveText(String(titles.length));
      expect(await litLeaves(page)).toEqual([...titles].sort());
      expect(await treeHoldsKeys(page)).toBe(true);
      await picture(page, "off-found");
    });

    await test.step("a digit opens one, with the Need's owner and reason, and all that relies on it; nothing changed yet", async () => {
      await key(page, "1");
      await expectReading(page, PLANNER.colour);
      await expect(reasons(page)).toHaveText([
        `${WEEK_REASON.owner} · ${WEEK_REASON.source}`,
        PLANNER.week,
        m.pennyTreeOffAlso({ titles: [PLANNER.print, PLANNER.tablet].join(" · ") }),
      ]);
      await picture(page, "off-leaf");
      expect(savedTree(userDataDir).rows).toEqual(rows);
      await key(page, "Escape");
      expect(await mode(page)).toBe("found");
      await expect(selectedRow(page)).toHaveAttribute("data-title", PLANNER.colour);
    });

    await test.step("the person's own words on it say how many leaves change, and Undo puts the tree back", async () => {
      await key(page, "Enter");
      await say(page, BOARD_OPTIONS[3]);
      // The leaf itself and the two that rely on it.
      await expect(total(page)).toHaveText("3");
      // Its new leaf stands for the one it was typed on, which is a branch now.
      expect(await litLeaves(page)).toEqual(
        [BOARD_OPTIONS[3], PLANNER.print, PLANNER.tablet].sort(),
      );
      await picture(page, "off-changed");
      await key(page, "u");
      await expect.poll(() => savedTree(userDataDir).rows).toEqual(rows);
    });

    await test.step("words that match nothing get one question, and its answer is searched with them", async () => {
      await say(page, "it gets on everyone's nerves");
      await expect(note(page)).toHaveText(m.pennyTreeOffWhere());
      await expect(field(page)).toHaveAttribute("placeholder", m.pennyTreeOffWhere());
      await picture(page, "off-question");
      await say(page, "when I drag something");
      await expect.poll(() => found(page)).toEqual([PLANNER.drag]);
    });

    await test.step("a second miss says so and asks no more", async () => {
      await key(page, "Escape");
      await say(page, "it gets on everyone's nerves");
      await expect(note(page)).toHaveText(m.pennyTreeOffWhere());
      await say(page, "honestly, everywhere");
      await expect(note(page)).toHaveText(m.pennyTreeOffNothing());
      await expect(field(page)).toHaveAttribute("placeholder", m.pennyTreeOffAsk());
      await picture(page, "off-nothing");
    });

    await test.step("a press asks and a press opens the leaf", async () => {
      await pressOn(page, field(page));
      await say(page, HARD_TO_TELL);
      await pressOn(page, pick(page, 1));
      await expect(heading(page)).toHaveText(PLANNER.colour);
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
      await expect(picks(page)).not.toHaveCount(0);
      return found(page);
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
    await expect(dialog).toContainText(m.pennyDecisionOffShared());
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
      await key(page, "Escape");
      expect(await searched()).toEqual(picked);
      expect(asked).toHaveLength(1);
    });
  } finally {
    await launched.close();
    await new Promise<void>((resolve) => model.close(() => resolve()));
  }
});
