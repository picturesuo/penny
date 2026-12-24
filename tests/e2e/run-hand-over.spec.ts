import { type ChildProcess, spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { openDatabase } from "../../src/core/storage/db";
import { isProfileRetired } from "../../src/core/storage/retiredProfile";
import { seedTask } from "../../src/core/tasks/seedTask";
import { TaskService } from "../../src/core/tasks/taskService";
import { RUN_WORDS } from "../../src/main/runCommand";
import { userDataFolderOf } from "../../src/shared/userDataFolders";
import { scratchDir } from "../helpers/scratchDirs";
import { endCommands, run, runEnv } from "./commandRun";
import { readSavedData } from "./savedData";

/**
 * Penny started by a command beside Firstmate 3000 (docs/saved-data-compatibility.md,
 * "The one-time move"; the maintainer's ask that Penny never acts on another
 * app's work): the built app as `<app> run` starts from its own folder and
 * leaves Firstmate 3000's folder, and the run holding it, as they were. Data: a
 * hermetic HOME (`runEnv`) whose Firstmate 3000 folder holds a
 * freshly made record with one task, and a stand-in older run - Node,
 * started under the older Linux program's name - that holds the folder by
 * Chromium's lock and saves and exits on the ordinary stop. The run has no
 * isolated folder, since only this build's own folder of its flavor could
 * wake a move.
 */

// A full start whose folder is not isolated reads a Mac's own Keychain, which
// no journey may reach; Linux has none, and its run starts on Xvfb.
test.skip(process.platform !== "linux", "a run that is not isolated reads a Mac's own Keychain");

/** The stand-in older run: holds the folder by Chromium's lock, and saves and exits on the ordinary stop. */
const OLDER_RUN = `
const { appendFileSync, rmSync, symlinkSync } = require("node:fs");
const { hostname } = require("node:os");
const { join } = require("node:path");
const [from, log] = process.argv.slice(2);
const lock = join(from, "SingletonLock");
symlinkSync(hostname() + "-" + process.pid, lock);
process.on("SIGTERM", () => {
  appendFileSync(log, "asked to stop\\n");
  rmSync(lock, { force: true });
  appendFileSync(log, "saved\\n");
  process.exit(0);
});
appendFileSync(log, "holding\\n");
setInterval(() => {}, 1000);
`;

const olderRuns: ChildProcess[] = [];

test.afterEach(() => {
  endCommands();
  for (const child of olderRuns.splice(0))
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
});

/** Starts the older run under Firstmate 3000's Linux program name, and waits until it holds the folder. */
async function olderRun(from: string) {
  const dir = scratchDir("infinitary-run-hand-over-older-");
  const script = join(dir, "older-run.cjs");
  const log = join(dir, "older-run.log");
  writeFileSync(script, OLDER_RUN);
  writeFileSync(log, "");
  const child = spawn(process.execPath, [script, from, log, "run"], {
    // The name the program check reads (`/proc/<pid>/cmdline`, src/core/folderMove/takeOver.ts).
    argv0: join(dir, "firstmate-3000"),
    stdio: "ignore",
  });
  olderRuns.push(child);
  const said = () => readFileSync(log, "utf8").split("\n").filter(Boolean);
  await expect.poll(said).toContain("holding");
  return { child, said };
}

test("a run starts from its own folder and leaves Firstmate 3000's work and run alone", async () => {
  const env = await runEnv(scratchDir("infinitary-run-hand-over-"));
  delete env.INFINITARY_USER_DATA_DIR;
  // Electron's app data on Linux follows XDG_CONFIG_HOME, which runEnv points into its throwaway HOME.
  const appData = env.XDG_CONFIG_HOME;
  if (!appData) throw new Error("runEnv should name XDG_CONFIG_HOME inside its HOME.");
  // A run from source with nothing isolating it opens the person's own folders, the release's.
  const from = join(appData, userDataFolderOf("fm", "release"));
  const to = join(appData, userDataFolderOf("inf", "release"));
  const db = openDatabase(from);
  seedTask(new TaskService({ db, strict: true }), {
    id: "older-task",
    title: "Write the release notes",
    status: "completed",
  });
  db.close();
  const older = await olderRun(from);

  const ran = run(env);
  await ran.started();
  ran.child.kill("SIGTERM");
  expect(await ran.exited, ran.error()).toBe(0);

  expect(ran.lines().slice(-2)).toEqual([RUN_WORDS.started, RUN_WORDS.stopped]);
  // The older run was never asked to stop, and still holds its folder.
  expect(older.said()).toEqual(["holding"]);
  expect(older.child.exitCode).toBeNull();
  expect(isProfileRetired(from)).toBe(false);
  const titles = "SELECT id, title FROM tasks";
  expect(readSavedData(from, (saved) => saved.prepare(titles).all())).toEqual([
    { id: "older-task", title: "Write the release notes" },
  ]);
  expect(readSavedData(to, (saved) => saved.prepare(titles).all())).toEqual([]);
});
