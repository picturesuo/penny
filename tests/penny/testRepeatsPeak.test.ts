import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, it, vi } from "vitest";
import { keepLastPeak, lastPeakNeeds, unitRepeatsNeeds } from "../../scripts/heavy-run-place";
import { hostEnv } from "../../src/core/hostEnv";
import { readProcesses } from "../../src/core/placed/processResources";
import type { ResourceObservation } from "../../src/shared/resources";
import { computerLines, repoRoot, start } from "../helpers/heavyRunLine";
import { scratchDir } from "../helpers/scratchDirs";

/**
 * Intent: `pnpm test:repeats` asks its last measured peak plus 50% instead of its fixed size (docs/testing.md,
 * "A local heavy run's place"), so other runs stop waiting behind memory it never uses.
 * Fixture: the real wrapper, task channel and line; the peaks are the 5,373 MiB of a failed run and the 7,418 MiB of a
 * passed one, both 520 files wide, that a 16 GiB Mac measured, the 4,323 MiB of INF-15404's one-file round and the
 * 15.1 GiB of the widest run docs/testing.md records.
 */
// Each run waits on the wrapper's and the line's two-second cadence.
vi.setConfig({ testTimeout: 30_000 });

const MIB = 1024 ** 2;
const module = pathToFileURL(join(repoRoot, "scripts", "heavy-run-place.ts")).href;
// The ordinary-use Mac reading recorded by SCR-380 (src/core/placed/loadLine.integration.test.ts).
const reading: ResourceObservation = {
  epoch: "4f0c2a8e-6b1d-4c3e-9a57-2d8f1e0b7c64",
  sequence: 1,
  status: "sampled",
  sampleMs: 250,
  cpu: { logicalCpus: 10, idleFraction: 0.77 },
  memory: {
    totalBytes: 25_165_824 * 1024,
    freeBytes: 356_672 * 1024,
    purgeableBytes: 335_184 * 1024,
    fileBackedBytes: 6_852_624 * 1024,
  },
};
const computerLine = computerLines();

it("asks the last peak of its size plus 50%, in every working copy, and no less after a failed run", async () => {
  const { line, shell, runs } = await computerLine();
  line.observe(reading, null);
  const copy = scratchDir("test-repeats-peak-");
  const other = join(scratchDir("test-repeats-peak-other-"), "copy");
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: copy, env: hostEnv(), stdio: "ignore" });
  git("init", "-q");
  git(
    "-c",
    "user.name=t",
    "-c",
    "user.email=t@example.com",
    "commit",
    "-q",
    "--allow-empty",
    "-m",
    "start",
  );
  git("worktree", "add", "-q", "--detach", other);
  // The part of `scripts/unit-repeats.ts` that sizes and starts a run, on a computer whose line gives one 14,592 MiB.
  const script = join(scratchDir("test-repeats-peak-script-"), "run.mjs");
  writeFileSync(
    script,
    `import { existsSync } from "node:fs";
import { lastPeakNeeds, takeHeavyRunPlace, thisRun, unitRepeatsNeeds } from ${JSON.stringify(module)};
const [files, status, go] = process.argv.slice(2);
const { needs, peakFile } = lastPeakNeeds(unitRepeatsNeeds(Number(files), undefined, 14592), 14592, process.cwd());
await takeHeavyRunPlace("unit-repeats", { needs, rerun: thisRun(), peakFile });
process.stderr.write("the rounds' own error output, cut off mid-line");
setInterval(() => existsSync(go) && process.exit(Number(status)), 50);
`,
  );

  /** Runs it to its end while the line measures `peakMib` in its group, and returns what it asked the line. */
  const asks = async (cwd: string, files: number, status: number, peakMib: number) => {
    const go = join(scratchDir("test-repeats-peak-go-"), "go");
    const run = start(
      process.execPath,
      [script, `${files}`, `${status}`, go],
      shell("repeats"),
      false,
      cwd,
    );
    try {
      await expect
        .poll(
          async () => {
            // Read only once the run is in line: an earlier list can catch its wrapper before it leads its group,
            // and the line checks the run in that list and refuses it.
            const group = line.forTask("repeats").groups()[0]?.pid;
            if (!group) return run.output();
            const rows = (await readProcesses()) ?? [];
            line.observe(
              reading,
              rows.map((row) =>
                row.group === group
                  ? { ...row, residentBytes: row.pid === group ? peakMib * MIB : 0 }
                  : row,
              ),
            );
            return run.output();
          },
          { timeout: 15_000 },
        )
        .toContain("the rounds' own error output");
      const [asked] = runs();
      writeFileSync(go, "");
      expect(await run.exited).toBe(status);
      expect(run.output()).toContain(`peak memory ${peakMib} MiB measured of`);
      await expect.poll(runs).toEqual([]);
      return (asked?.demand.memoryBytes ?? 0) / MIB;
    } finally {
      run.child.kill("SIGKILL");
    }
  };

  // Unmeasured, it asks its fixed size, and a failed run, which may have ended early, sets no lower one.
  expect(await asks(copy, 520, 1, 5373)).toBe(14_592);
  expect(await asks(copy, 520, 0, 7418)).toBe(14_592);
  // One file is another size, with its own fixed figure and peak.
  expect(await asks(copy, 1, 0, 4323)).toBe(5120);
  // 7,418 plus 50%, in the other working copy too.
  expect(await asks(other, 520, 1, 15_462)).toBe(11_127);
  // A failed run that needed more raises it, never past what the line gives one run, which it would refuse.
  expect(await asks(copy, 520, 0, 7418)).toBe(14_592);
});

// Two in ten runs on GitHub's Mac lost their peak to this line, which only macOS's sh prints and not every time.
it("keeps the peak when macOS's sh prints its ended watch after it", () => {
  const cwd = scratchDir("test-repeats-peak-");
  execFileSync("git", ["init", "-q"], { cwd, env: hostEnv() });
  const next = () => lastPeakNeeds(unitRepeatsNeeds(520, undefined, 14_592), 14_592, cwd);
  const { needs, peakFile } = next();
  keepLastPeak(
    peakFile,
    needs.memoryMib,
    true,
    `peak memory 7418 MiB measured of 14592 MiB declared (summed resident memory of the run's processes, highest of 602 readings, one every 2 seconds)
sh: line 9:  7566 Terminated: 15          ( cat; for group in $(pgrep -P "$run");
do
    kill -HUP "-$group";
done ) 0<&3 3>&- > /dev/null 2>&1
`,
  );
  expect(next().needs.memoryMib).toBe(11_127);
});
