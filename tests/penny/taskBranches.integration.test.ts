import { join } from "node:path";
import { expect, it } from "vitest";
import type { CrewCore } from "../../src/core/orchestrator/crewCore";
import { retireLeftoverBranches } from "../../src/core/orchestrator/leftoverBranches";
import { appPathsFor } from "../../src/core/paths";
import { git } from "../../src/core/workspace/git";
import { markTaskBranch } from "../../src/core/workspace/taskBranches";
import { WorkspaceService } from "../../src/core/workspace/workspaceService";
import { scratchDir } from "../helpers/scratchDirs";

// PENN-44, "shared names … changed only where one app can act on the other": a start deletes each branch marked as a
// task's whose task it does not know. With one mark for both apps, Penny's start deleted the branches of Infinitary's
// tasks in a project both have.
it("retires its own leftover branch at a start and leaves Infinitary's where it was", async () => {
  const repo = scratchDir("penny-task-branches-repo-");
  await git(repo, ["init", "--quiet", "--initial-branch=main"]);
  await git(repo, ["config", "user.name", "Task Branches Test"]);
  await git(repo, ["config", "user.email", "task-branches@test"]);
  await git(repo, ["commit", "--quiet", "--allow-empty", "-m", "init"]);
  // Infinitary's branch holds a commit that never landed, as an open task's does.
  await git(repo, ["switch", "--quiet", "-c", "inf/their-open-work-ab12"]);
  await git(repo, ["commit", "--quiet", "--allow-empty", "-m", "their work"]);
  await git(repo, ["config", "branch.inf/their-open-work-ab12.infinitaryTask", "ab12cd34"]);
  const theirs = await git(repo, ["rev-parse", "HEAD"]);
  await git(repo, ["switch", "--quiet", "main"]);
  await git(repo, ["branch", "inf/own-leftover-ef56"]);
  await markTaskBranch(repo, "inf/own-leftover-ef56", "ef56ab78");

  const paths = appPathsFor(scratchDir("penny-task-branches-home-"));
  const kept = await retireLeftoverBranches({
    options: {
      paths: { ...paths, defaultWorkspaceDir: join(paths.defaultWorkspaceDir, "none") },
      repos: { list: () => [{ path: repo, name: "shared" }] },
      tasks: { get: () => undefined },
      workspace: new WorkspaceService(paths, { pool: false }),
    },
  } as unknown as CrewCore);

  expect(kept).toEqual([]);
  expect(
    await git(repo, ["for-each-ref", "--format=%(refname:short) %(objectname)", "refs/heads"]),
  ).toBe(`inf/their-open-work-ab12 ${theirs}\nmain ${await git(repo, ["rev-parse", "main"])}`);
  expect(await git(repo, ["config", "branch.inf/their-open-work-ab12.infinitaryTask"])).toBe(
    "ab12cd34",
  );
});
