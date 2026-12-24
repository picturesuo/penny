import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { changeSizes, SIZE_WARNING_LINE, sizeHeadroom, treeSizes } from "../scripts/file-sizes";
import { scratchDir } from "./helpers/scratchDirs";

/**
 * The size check's reading of the whole tree, which `pnpm check` runs through
 * real git over the project's own files; the rules it applies to what it reads
 * are in `tests/file-sizes.test.ts`.
 */
describe("the size check's reading of the tree", () => {
  // The bug a merge batch's checks found: its changes together took the
  // project's list of tracked paths past the 1 MiB that execFileSync buffers
  // by default, and reading the tree ended the size check with ENOBUFS.
  it("reads the project's whole tree once its list of tracked paths passes 1 MiB", () => {
    const listed = execFileSync("git", ["ls-files", "-z"], {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
    expect(
      Buffer.byteLength(listed),
      "the tracked paths no longer pass the default buffer",
    ).toBeGreaterThan(1024 * 1024);
    const sizes = treeSizes(process.cwd());
    const waits = "scripts/main-thread-waits.ts";
    expect(sizes[waits]).toBe(readFileSync(waits, "utf8").match(/\n/g)?.length);
    expect(sizes["pnpm-lock.yaml"]).toBeUndefined();
  });
});

/**
 * Penny's weekly pull (penny/README.md, "The weekly pull from Infinitary"):
 * the first one was refused for two files that Infinitary itself had grown
 * past the line. A scratch origin holds Penny's `main` and a branch that
 * merged Infinitary's newer `main`.
 */
describe("the headroom on a pull from Infinitary", () => {
  const VIEW = "src/main/view/viewBackend.ts";
  const lines = (count: number) => "export {};\n".repeat(count);

  function pull() {
    const root = scratchDir("penny-pull-headroom-");
    const gitIn =
      (cwd: string) =>
      (...args: string[]) =>
        execFileSync(
          "git",
          ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args],
          { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
        ).trim();
    const work = join(root, "work");
    mkdirSync(work);
    const git = gitIn(work);
    const commit = (file: string, text: string) => {
      mkdirSync(dirname(join(work, file)), { recursive: true });
      writeFileSync(join(work, file), text);
      git("add", "--all");
      git("commit", "-q", "-m", `chore: write ${file}`);
    };
    git("init", "-q", "-b", "infinitary");
    commit(VIEW, lines(1745));
    git("switch", "-q", "-c", "main");
    commit("penny/README.md", "Penny\n");
    commit(VIEW, `import {};\n${lines(1745)}`);
    git("switch", "-q", "infinitary");
    commit(VIEW, `${lines(1745)}${"export type {};\n".repeat(67)}`);
    git("switch", "-q", "-c", "pull", "main");
    git("merge", "-q", "--no-edit", "infinitary");
    return { root, work, git, commit, gitIn };
  }

  it("passes the lines Infinitary added, and refuses a line the branch adds itself", () => {
    const { work, git, commit } = pull();
    const refusals = () => {
      const { before, after, pulled } = changeSizes(work, "main");
      return sizeHeadroom(before, after, pulled);
    };
    expect(readFileSync(join(work, VIEW), "utf8").split("\n").length - 1).toBe(1813);
    expect(SIZE_WARNING_LINE).toBeLessThan(1813);
    expect(refusals()).toEqual([]);

    commit(VIEW, `${readFileSync(join(work, VIEW), "utf8")}export {};\n`);
    expect(refusals()).toHaveLength(1);
    expect(refusals()[0]).toContain(
      `${VIEW}: 1746 lines at the change's base, 67 more pulled from Infinitary, 1814 now`,
    );

    // Penny's own main, merged into a branch, is never read as Infinitary's.
    git("switch", "-q", "-c", "own", "main~1");
    commit("penny/notes.md", "notes\n");
    git("merge", "-q", "--no-edit", "pull");
    const { pulled } = changeSizes(work, "main~1");
    expect(pulled[VIEW]).toBe(67);
  });

  it("finds the pull from a pull request's two-commit checkout", () => {
    const { root, work, git, gitIn } = pull();
    git("switch", "-q", "--detach", "main");
    git("merge", "-q", "--no-ff", "--no-edit", "pull");
    git("branch", "merged");
    git("config", "uploadpack.allowFilter", "true");
    git("config", "uploadpack.allowAnySHA1InWant", "true");
    const checkout = join(root, "checkout");
    gitIn(root)("clone", "-q", "--depth", "2", "-b", "merged", `file://${work}`, checkout);
    const { before, after, pulled } = changeSizes(checkout, "HEAD^1");
    expect(sizeHeadroom(before, after)).toHaveLength(1);
    expect(sizeHeadroom(before, after, pulled)).toEqual([]);
  });
});
