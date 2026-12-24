import { rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { IDEA_TREE_PANEL, IDEA_TREE_RUNBOOK } from "../../penny/tree/ideaTree";
import { createIdeaTreeTool, ideaTreeDelegate } from "../../penny/tree/ideaTreeTool";
import { type Core, startCore } from "../../src/core/index";
import { PersonalStore } from "../../src/core/personal/personalStore";
import { catalogRefreshesSettled } from "../../src/core/pi/modelRuntime";
import { seedTask } from "../../src/core/tasks/seedTask";
import type { StoreValue } from "../../src/shared/personal/contracts";
import { fakeHost } from "../helpers/bootedCore";
import { scratchDir } from "../helpers/scratchDirs";

let core: Core;
let userData: string;

beforeEach(async () => {
  vi.stubEnv("PI_OFFLINE", "1");
  userData = scratchDir("idea-tree-purge-");
  core = await startCore(fakeHost(userData).host);
}, 30_000);

afterEach(async () => {
  await core.dispose();
  await catalogRefreshesSettled();
  vi.unstubAllEnvs();
  rmSync(userData, { recursive: true, force: true });
});

/**
 * The bug (docs/idea-tree.md, "Saved data"): Settings' Purge task data says
 * projects and settings stay, yet it deleted every idea tree in every project.
 */
it("keeps every idea tree through Purge task data, while tasks and other panels' data go", async () => {
  const { recordDatabase, runbooks, tasks } = core.services;
  const personalStore = new PersonalStore(recordDatabase);
  const tool = createIdeaTreeTool(ideaTreeDelegate(personalStore, runbooks, tasks));
  const ideaTree = async (action: string, fields: object) =>
    (await tool.run({ action, fields })).text;
  await ideaTree("add", {
    outline:
      "World: Anyone can build what they can explain\n  Secret: Most ideas die between steps",
  });
  await ideaTree("add", { outline: "World: Every home cook plans a week in a minute" });
  // A read lists only the open tree's rows, so the saved rows show the other tree whole.
  const read = await ideaTree("read", {});
  const saved = personalStore.list(IDEA_TREE_PANEL);
  expect(read).toContain("Anyone can build what they can explain");
  expect(read).toContain("Every home cook plans a week in a minute");
  expect(JSON.stringify(saved)).toContain("Most ideas die between steps");
  personalStore.set("reading", "items", ["The Mom Test"]);
  seedTask(tasks, { id: "t-rivets", title: "Count the rivets", status: "cancelled" });

  await core.dispatch("inf:retention:purge", []);

  expect(await ideaTree("read", {})).toBe(read);
  expect(personalStore.list(IDEA_TREE_PANEL)).toEqual(saved);
  expect(personalStore.get("reading", "items")).toBeUndefined();
  expect(tasks.list().map((task) => task.title)).not.toContain("Count the rivets");
}, 30_000);

/**
 * The same bug for a person who made the Idea tree runbook their own: the
 * copy's card saves apart from the built-in's, and the purge deleted that.
 */
it("keeps the trees each copy of the Idea tree runbook saved, on or deleted, while another runbook's data goes", async () => {
  /** Turns a copy on as Settings does, and answers the save calls its card makes. */
  const open = async (builtin: string, copyId: string) => {
    await core.dispatch("inf:settings:runbooks:set", [copyId, true]);
    await core.services.personal.refresh();
    const panel = core.services.personal
      .snapshot()
      .extensions.find((extension) => extension.runbook === copyId);
    expect(panel?.id).toBe(`${builtin}-panel`);
    const extensionId = `${builtin}-panel`;
    return {
      save: async (entries: Record<string, StoreValue>) => {
        for (const [key, value] of Object.entries(entries))
          await core.dispatch("inf:plugins:db", [{ op: "set", extensionId, key, value }]);
      },
      saved: async () =>
        Object.fromEntries(
          (
            (await core.dispatch("inf:plugins:db", [{ op: "list", extensionId }])).entries ?? []
          ).map(({ key, value }) => [key, value]),
        ),
    };
  };
  const copy = (builtin: string, copyId: string, name: string) =>
    core.dispatch("inf:settings:runbooks:copy", [builtin, copyId, name]);
  const row = (level: string, title: string, parent: string | null = null) => ({
    level,
    title,
    parent,
    order: 0,
    review: "unreviewed",
    mark: "said",
  });
  const cooking = {
    top: "a1b2c3d4",
    "row:a1b2c3d4": row("world", "Every home cook plans a week in a minute"),
    "row:b2c3d4e5": row("secret", "People cook what they can already see", "a1b2c3d4"),
  };
  // A person who renamed the levels in their copy saves names the built-in does not know.
  const garden = {
    top: "c3d4e5f6",
    "row:c3d4e5f6": row("dream", "Every balcony grows a dinner"),
  };
  await copy("batches", "my-batches", "My batches");
  await (await open("batches", "my-batches")).save({ seen: ["batch-12"] });
  await copy(IDEA_TREE_RUNBOOK, "my-garden", "My garden");
  await (await open(IDEA_TREE_RUNBOOK, "my-garden")).save(garden);
  await core.dispatch("inf:settings:runbooks:set", ["my-garden", false]);
  rmSync(join(core.services.runbooks.personalFolder(), "my-garden"), { recursive: true });
  await copy(IDEA_TREE_RUNBOOK, "my-tree", "My tree");
  const myTree = await open(IDEA_TREE_RUNBOOK, "my-tree");
  await myTree.save(cooking);

  await core.dispatch("inf:retention:purge", []);

  expect(await myTree.saved()).toEqual(cooking);
  await core.dispatch("inf:settings:runbooks:set", ["my-tree", false]);
  await copy(IDEA_TREE_RUNBOOK, "my-garden", "My garden");
  expect(await (await open(IDEA_TREE_RUNBOOK, "my-garden")).saved()).toEqual(garden);
  expect(await (await open("batches", "my-batches")).saved()).toEqual({});
}, 60_000);
