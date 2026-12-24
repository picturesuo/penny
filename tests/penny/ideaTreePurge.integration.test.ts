import { rmSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { IDEA_TREE_PANEL } from "../../penny/tree/ideaTree";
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
  } finally {
    await core.dispose();
    await catalogRefreshesSettled();
    vi.unstubAllEnvs();
    rmSync(userData, { recursive: true, force: true });
  }
}, 30_000);
