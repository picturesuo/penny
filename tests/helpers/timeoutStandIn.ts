import { join } from "node:path";
import { hostEnv } from "../../src/core/hostEnv";
import { writeNodeStandIn } from "./nodeStandIn";
import { scratchDir } from "./scratchDirs";

// Takes the forms the scripts under test call: an optional --kill-after, a
// limit in seconds or minutes, then the command.
const TIMEOUT = String.raw`
const { spawn } = require("node:child_process");
const { constants } = require("node:os");
const words = process.argv.slice(2);
if (words[0].startsWith("--kill-after=")) words.shift();
const [, count, unit] = /^([\d.]+)([sm]?)$/.exec(words.shift());
const child = spawn(words[0], words.slice(1), { stdio: "inherit", detached: true });
let ended = false;
setTimeout(() => {
  ended = true;
  process.kill(-child.pid, "SIGTERM");
}, count * (unit === "m" ? 60_000 : 1000));
child.on("exit", (code, signal) => {
  process.exit(ended ? 124 : (code ?? 128 + constants.signals[signal]));
});
`;

/**
 * The host's PATH for a test whose script calls `timeout`, which macOS does
 * not ship. A stand-in sits last on it, so a computer that has the real
 * command still runs that one. As the real one does, the stand-in runs the
 * command in a process group of its own, ends that group with SIGTERM once the
 * limit passes and exits 124, and otherwise exits with the command's status.
 * It never follows with the SIGKILL that --kill-after asks for.
 */
export function pathWithTimeout(): string {
  const bin = scratchDir("inf-timeout-");
  writeNodeStandIn(join(bin, "timeout"), TIMEOUT);
  return `${hostEnv().PATH}:${bin}`;
}
