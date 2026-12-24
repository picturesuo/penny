import { describe, expect, it } from "vitest";
import { STARTED } from "./helpers/prCheckJobs";
import { loadYamlFile, workflowValue } from "./helpers/releaseWorkflows";

// INF-4960 kept outside pull requests off the project's runners by skipping
// them; the captain's choice on INF-5002, "Contributors run on GitHub; you
// approve each", runs them on GitHub's own machines instead (docs/public-ci.md,
// "Outside contributors"). The workflow contract is checked here; the owner's
// approval of each outside run is the host's gate.
describe("public CI admission", () => {
  const repository = "infinitary-labs/infinitary-apps";
  const contributor = "contributor/infinitary-apps";
  const paths = [".github/workflows/ci.yml", ".github/workflows/batch-pull-request.yml"];
  type Job = {
    if?: string;
    needs?: string;
    "runs-on"?: string;
    strategy?: { matrix?: Record<string, unknown> | string };
    uses?: string;
    with?: Record<string, unknown>;
  };
  const jobsOf = (path: string) => loadYamlFile(path).jobs as Record<string, Job>;
  const pullRequest = (headRepo: string, branch: string) => ({
    event_name: "pull_request",
    repository,
    head_ref: branch,
    base_ref: "main",
    sha: "a".repeat(40),
    ref: "refs/pull/1/merge",
    run_attempt: "1",
    event: {
      repository: { default_branch: "main" },
      pull_request: { head: { repo: { full_name: headRepo } } },
    },
  });
  /** The jobs a pull request starts on its own, before any job's outputs. */
  function admitted(headRepo: string, branch: string) {
    const github = pullRequest(headRepo, branch);
    return paths.map((path) => {
      const jobs = jobsOf(path);
      return Object.keys(jobs).filter((name) => {
        const job = jobs[name];
        if (job?.needs) return false;
        return !job?.if || workflowValue(job.if, { github, inputs: { sweep: false } });
      });
    });
  }
  // Every routing variable naming one of the project's own machines.
  const ownMachines = {
    LINUX_RUNNER: "shell-pc-linux",
    LINUX_QUEUES: JSON.stringify(
      Object.fromEntries(
        ["light", "light_gate", "ci", "gate", "checks", "typecheck"].map((kind) => [
          kind,
          `q-${kind}`,
        ]),
      ),
    ),
    MAC_RUNNER: "mini-mac-any",
    MAC_QUEUES: '{"journeys":"q-journeys","split":"q-split","light":"q-light","native":"q-native"}',
    WINDOWS_RUNNER: "shell-pc-windows",
    WINDOWS_CLEAN_RUNNER: "shell-pc-win11",
  };
  const hostedLabel = /^(ubuntu-2\d\.04|macos-\d+|windows-20\d\d)$/;

  it("starts an outside pull request's checks, never the batch, even on a batch-like branch", () => {
    for (const branch of ["inf/ordinary", "infinitary-batch/reviewed"])
      expect(admitted(contributor, branch), branch).toEqual([STARTED, []]);
  });

  it("runs every job an outside pull request reaches on GitHub's own machines", () => {
    const github = pullRequest(contributor, "inf/ordinary");
    const ci = jobsOf(".github/workflows/ci.yml");
    for (const id of STARTED) {
      const value = ci[id]?.["runs-on"] ?? "";
      const label = value.includes("${{")
        ? workflowValue(value, { github, inputs: { sweep: false }, vars: ownMachines, matrix: {} })
        : value;
      expect(label, id).toMatch(hostedLabel);
    }
  });

  it("keeps the ordinary and swept internal PR routes", () => {
    expect(admitted(repository, "inf/ordinary")).toEqual([STARTED, []]);
    expect(admitted(repository, "infinitary-batch/reviewed")).toEqual([[], ["checks"]]);
  });
});
