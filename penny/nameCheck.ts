/**
 * Refuses a line that calls this app Infinitary where a person, or a model
 * working for them, reads it (penny/README.md, "The app's name in its words").
 * It reads the words typed in code (string literals, template pieces and JSX
 * text, never comments) and the text files the app ships. The language files
 * need no check: `pennysMessage` in names.ts renames them as they compile.
 *
 *   node penny/nameCheck.ts                    exits 1 naming each line that says the wrong name
 *   node penny/nameCheck.ts --write            renames those lines
 *   node penny/nameCheck.ts --write <file>...  renames them in these files alone, tests included
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { saysPenny } from "./names.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Where the app's own words are. The phone apps' hand-typed names are not read here yet. */
const PLACES = [
  "src",
  "resources",
  "packaging/linux/launcher",
  "packaging/linux/polkit",
  "packaging/linux/updater",
  "scripts/mac-app-launcher.m",
];

/** Not the app's own words: names.ts renames the first, and the rest are records or another app's page. */
const LEFT_OUT = [
  /^src\/shared\/i18n\/messages\//,
  /\/(?:contract-changes|contract-revisions|fixtures|testing)\//,
  /\/\.architecture\.json$/,
  // Infinitary Labs serves the page a shared link opens until Penny has a share service.
  /^src\/share-page\//,
  /\.(?:test|spec|check)\.[a-z.]+$/,
];

const CODE = /\.(?:tsx?|mts|cts|m?js)$/;
/** Programs with no extension, each a shell script. */
const SHELL = /^(?:resources\/axi-bin|packaging\/linux\/(?:launcher|updater))\/[^.]+$/;
const TEXT = /\.(?:md|json|html|policy|cmd|m)$/;

/** A name that stays Infinitary's: `words` may stand in `path`, and nothing else there may name it. */
export type Kept = { path: string; words: string; why: string };

const PUBLISHED_FILE = "the published build's file name, as electron-builder.yml writes it";
const POLICY =
  "where an organization's administrator keeps one policy, and how its address is asked";
const JOB = "the name of a Windows job object, read by the program that made it";
const CONTRACT = "the client contract Infinitary publishes, which each phone app is built from";
const OLD_PROMPT = "the opening of a prompt an older version saved, so it is still taken out";

export const KEPT: readonly Kept[] = [
  { path: "src/core/devices/publishedBuilds.ts", words: "`Infinitary-", why: PUBLISHED_FILE },
  {
    path: "src/core/devices/publishedBuilds.ts",
    words: "Infinitary-setup.exe",
    why: PUBLISHED_FILE,
  },
  { path: "src/core/devices/publishedBuilds.ts", words: "Infinitary.zip", why: PUBLISHED_FILE },
  { path: "src/core/helper/update.ts", words: "Infinitary.zip", why: PUBLISHED_FILE },
  { path: "src/core/helper/windowsCopy.ts", words: "Infinitary.exe", why: PUBLISHED_FILE },
  { path: "src/core/update/releaseFeeds.ts", words: "`Infinitary-", why: PUBLISHED_FILE },
  { path: "src/core/placed/windowsProcesses.ts", words: "Infinitary-group-", why: JOB },
  { path: "src/core/placed/windowsProcesses.ts", words: "Infinitary-crew-", why: JOB },
  { path: "src/core/policy/readPolicy.ts", words: "Policies\\\\Infinitary", why: POLICY },
  { path: "src/core/policy/readPolicy.ts", words: "Application Support/Infinitary", why: POLICY },
  { path: "src/core/policy/readPolicy.ts", words: '"Infinitary"', why: POLICY },
  { path: "src/core/policy/managedPolicy.ts", words: '"Infinitary"', why: POLICY },
  { path: "src/core/policy/policyAddress.ts", words: '"Infinitary"', why: POLICY },
  { path: "src/core/policy/policyAddress.ts", words: "`Infinitary/", why: POLICY },
  { path: "src/shared/publishedContract.ts", words: "Infinitary client contract", why: CONTRACT },
  { path: "src/shared/publishedContract.ts", words: "The request for Infinitary", why: CONTRACT },
  { path: "src/shared/publishedContract.ts", words: "The refusal of Infinitary", why: CONTRACT },
  { path: "src/core/observe/redact.ts", words: "first mate aboard Infinitary", why: OLD_PROMPT },
  { path: "src/core/observe/redact.ts", words: "worker aboard Infinitary", why: OLD_PROMPT },
  {
    path: "src/core/devices/joinCommand.ts",
    words: "v#Infinitary ",
    why: "how an older copy opens its answer to work version",
  },
  {
    path: "src/core/telemetry.ts",
    words: '"Infinitary"',
    why: "the series a phone's diagnostics go under, which Penny never sends",
  },
  {
    path: "src/core/releaseNotes/catalog.ts",
    words: "Infinitary-Outside-Pull-Request",
    why: "the commit trailer Infinitary's own history carries",
  },
  {
    path: "src/core/update/activeMark.ts",
    words: "Infinitary-Active",
    why: "a header its server reads",
  },
  {
    path: "packaging/linux/updater/infinitary-allow-updates",
    words: "# Infinitary: updates",
    why: "the mark packaging/linux/scripts/after-remove.tpl finds its rule by",
  },
  {
    path: "src/shared/plugins/frameScript.ts",
    words: "before the Infinitary rename",
    why: "a comment inside the frame's script",
  },
];

type Wrong = { line: number; from: number; to: number; says: string; instead: string };

const HOLD = "\u0000";

/** The words as Penny says them, with `kept` left as they are and each kept entry that stood there noted in `seen`. */
function renamed(words: string, kept: readonly Kept[], seen?: Set<Kept>): string {
  let rest = words;
  const held: string[] = [];
  for (const entry of kept) {
    if (!rest.includes(entry.words)) continue;
    seen?.add(entry);
    rest = rest.replaceAll(entry.words, () => `${HOLD}${held.push(entry.words) - 1}${HOLD}`);
  }
  const said = rest
    // An escape's letter would read as part of the name after it: "\nInfinitary".
    .split(/(\\[nrt])/)
    .map((piece) => saysPenny(piece))
    .join("")
    .replace(COMMAND, "penny-for-your-thoughts ")
    .replaceAll("[infinitary]", "[penny]");
  return said.replace(new RegExp(`${HOLD}(\\d+)${HOLD}`, "g"), (_, at) => held[Number(at)] ?? "");
}

/** The app started by a typed command: `infinitary run`. */
const COMMAND = /\binfinitary (?=(?:run|status|link|start-at-boot|help|reset|work)\b|<command>)/g;

/** Each part of a file that people read, as places in its source. */
function readParts(path: string, source: string): { from: number; to: number }[] {
  if (CODE.test(path)) {
    const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
    const parts: { from: number; to: number }[] = [];
    const visit = (node: ts.Node): void => {
      if (
        ts.isStringLiteralLike(node) ||
        ts.isJsxText(node) ||
        ts.isTemplateHead(node) ||
        ts.isTemplateMiddleOrTemplateTail(node)
      )
        parts.push({ from: node.getStart(file), to: node.getEnd() });
      ts.forEachChild(node, visit);
    };
    visit(file);
    return parts;
  }
  if (path.endsWith(".policy") || path.endsWith(".html"))
    return between(source, /<!--[\s\S]*?-->/g);
  if (path.endsWith(".cmd")) return between(source, /^\s*(?:rem\b|::).*$/gim);
  if (path.endsWith(".m")) return between(source, /^\s*\/\/.*$/gm);
  if (SHELL.test(path)) return between(source, /^\s*#.*$/gm);
  return [{ from: 0, to: source.length }];
}

/** What is left of a file between its comments. */
function between(source: string, comments: RegExp): { from: number; to: number }[] {
  const parts: { from: number; to: number }[] = [];
  let from = 0;
  for (const comment of source.matchAll(comments)) {
    parts.push({ from, to: comment.index });
    from = comment.index + comment[0].length;
  }
  parts.push({ from, to: source.length });
  return parts;
}

/** Each line of a file that names the wrong app. */
export function wrongNames(
  path: string,
  source: string,
  kept: readonly Kept[] = KEPT,
  seen?: Set<Kept>,
): Wrong[] {
  if (!/infinitary/i.test(source)) return [];
  const here = kept.filter((entry) => entry.path === path);
  const wrong: Wrong[] = [];
  for (const { from, to } of readParts(path, source)) {
    const says = source.slice(from, to);
    const instead = renamed(says, here, seen);
    if (instead === says) continue;
    const before = source.slice(0, from).split("\n").length;
    says.split("\n").forEach((line, at) => {
      if (renamed(line, here) !== line)
        wrong.push({ line: before + at, from, to, says: line.trim(), instead });
    });
  }
  return wrong;
}

/** The file with every wrong name in it put right. */
export function putRight(path: string, source: string, kept: readonly Kept[] = KEPT): string {
  const parts = new Map(wrongNames(path, source, kept).map((one) => [one.from, one]));
  return [...parts.values()]
    .sort((a, b) => b.from - a.from)
    .reduce(
      (text, { from, to, instead }) => text.slice(0, from) + instead + text.slice(to),
      source,
    );
}

function appFiles(): string[] {
  return execFileSync("git", ["ls-files", "--", ...PLACES], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  })
    .split("\n")
    .filter((path) => CODE.test(path) || SHELL.test(path) || TEXT.test(path))
    .filter((path) => !LEFT_OUT.some((left) => left.test(path)));
}

function main(args: readonly string[]): number {
  const write = args.includes("--write");
  const asked = args.filter((arg) => arg !== "--write");
  const seen = new Set<Kept>();
  let wrong = 0;
  for (const path of asked.length ? asked : appFiles()) {
    const source = readFileSync(resolve(ROOT, path), "utf8");
    const found = wrongNames(path, source, KEPT, seen);
    if (!found.length) continue;
    wrong += found.length;
    if (write) writeFileSync(resolve(ROOT, path), putRight(path, source));
    else
      for (const { line, says } of found) console.error(`${path}:${line}  ${says.slice(0, 200)}`);
  }
  if (write) {
    console.log(`penny/nameCheck.ts: ${wrong} lines now say Penny`);
    return 0;
  }
  const stale = asked.length ? [] : KEPT.filter((entry) => !seen.has(entry));
  for (const { path, words } of stale)
    console.error(
      `${path} no longer says ${words}: take its entry out of KEPT in penny/nameCheck.ts`,
    );
  if (wrong)
    console.error(
      `\n${wrong} lines call this app Infinitary. Run node penny/nameCheck.ts --write to say Penny.\n` +
        "A line that means Infinitary itself, or a name another program reads, goes in KEPT with its reason.",
    );
  return wrong || stale.length ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  process.exitCode = main(process.argv.slice(2));
