import { rmSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { createIdeaTreeTool, ideaTreeDelegate } from "../../penny/tree/ideaTreeTool";
import { startCore } from "../../src/core/index";
import { PersonalStore } from "../../src/core/personal/personalStore";
import { catalogRefreshesSettled } from "../../src/core/pi/modelRuntime";
import { seedTask } from "../../src/core/tasks/seedTask";
import { fakeHost } from "../helpers/bootedCore";
import { scratchDir } from "../helpers/scratchDirs";

/**
 * The bug (docs/idea-tree.md, "Saved data"): Settings' Purge task data says
 * projects and settings stay, yet it deleted every idea tree in every project.
 */
it("keeps every idea tree through Purge task data, while tasks and other panels' data go", async () => {
  vi.stubEnv("PI_OFFLINE", "1");
  const userData = scratchDir("idea-tree-purge-");
  const core = await startCore(fakeHost(userData).host);
  try {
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
    const before = await ideaTree("read", {});
    expect(before).toContain("Most ideas die between steps");
    expect(before).toContain("Every home cook plans a week in a minute");
    personalStore.set("reading", "items", ["The Mom Test"]);
    seedTask(tasks, { id: "t-rivets", title: "Count the rivets", status: "cancelled" });

    await core.dispatch("inf:retention:purge", []);

    expect(await ideaTree("read", {})).toBe(before);
    expect(personalStore.get("reading", "items")).toBeUndefined();
    expect(tasks.list()).toEqual([]);
  } finally {
    await core.dispose();
    await catalogRefreshesSettled();
    vi.unstubAllEnvs();
    rmSync(userData, { recursive: true, force: true });
  }
}, 30_000);
