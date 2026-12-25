// Writes Penny's docs site: Infinitary's English help pages with Penny's name and facts, and Penny's own pages over
// them. `docs-site/` itself stays Infinitary's, so the weekly pull meets no conflict there (penny/README.md).

import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { EDITS, LEFT_OUT, MOVED, MOVED_SECTIONS } from "./facts.ts";

const PROJECT = fileURLToPath(new URL("../../", import.meta.url));
const OWN = join(PROJECT, "penny/docs-site");
const THEIRS = join(PROJECT, "docs-site");

/** Where the site will be published. A new address changes this line alone. */
export const SITE = new URL("https://picturesuo.github.io/penny/");

/** Code, addresses, anything in angle brackets and the company's name stay as Infinitary spells them. */
const KEPT = /```[\s\S]*?```|`[^`\n]*`|https?:\/\/[^\s)"']+|\]\([^)\s]*\)|<[^>]*>|Infinitary Labs/g;

function renamed(text: string): string {
  const rename = (words: string) =>
    words.replace(/\b([Aa])n Infinitary\b/g, "$1 Penny").replaceAll("Infinitary", "Penny");
  let out = "";
  let at = 0;
  for (const kept of text.matchAll(KEPT)) {
    out += rename(text.slice(at, kept.index)) + kept[0];
    at = kept.index + kept[0].length;
  }
  return out + rename(text.slice(at));
}

/** A link inside the site, at the page Penny keeps it on. */
function moved(text: string): string {
  return text
    .replace(/\]\(\/([a-z-]+)\/(?:#([a-z0-9-]+))?\)/g, (_, page: string, section?: string) => {
      const to = MOVED_SECTIONS[section ?? ""] ?? section?.replaceAll("infinitary", "penny");
      return `](/${MOVED[page] ?? page}/${to ? `#${to}` : ""})`;
    })
    .replace(
      /\]\(#([a-z0-9-]+)\)/g,
      (_, section: string) => `](#${section.replaceAll("infinitary", "penny")})`,
    )
    .replaceAll("[What leaves your computer](/privacy/", "[Privacy](/privacy/");
}

/** One of Infinitary's pages as Penny shows it, without its pictures, which show Infinitary's window. */
function pennyPage(name: string, source: string): string {
  let text = source.replace(/<img class="picture-(?:dark|light)"[^>]*\/>\n+/g, "");
  for (const [from, to] of EDITS[name] ?? []) {
    if (text.split(from).length !== 2)
      throw new Error(
        `${name}: Infinitary's page no longer says this once, so check penny/docs-site/facts.ts: ${from}`,
      );
    text = text.replace(from, () => to);
  }
  return moved(renamed(text));
}

/** Every page of the site, by its file name: its whole Markdown, links from the site's root. */
export function pages(): Map<string, string> {
  const own = new Map(
    readdirSync(join(OWN, "pages")).map((file) => [
      file,
      readFileSync(join(OWN, "pages", file), "utf8"),
    ]),
  );
  const all = new Map(own);
  for (const file of readdirSync(join(THEIRS, "src/content/docs"))) {
    const name = file.replace(/\.mdx?$/, "");
    if (name === file || own.has(file) || LEFT_OUT.includes(name)) continue;
    all.set(file, pennyPage(name, readFileSync(join(THEIRS, "src/content/docs", file), "utf8")));
  }
  return all;
}

/** Puts the site's project in `docs-site/.penny/`, beside the packages it builds with; Git ignores the folder. */
export function stage(): string {
  const to = join(THEIRS, ".penny");
  rmSync(to, { recursive: true, force: true });
  mkdirSync(join(to, "src/content/docs"), { recursive: true });
  writeFileSync(join(to, ".gitignore"), "*\n");
  cpSync(join(OWN, "site"), to, { recursive: true });
  const base = SITE.pathname.replace(/\/$/, "");
  for (const [file, text] of pages())
    writeFileSync(
      join(to, "src/content/docs", file),
      text.replace(/(\]\(|(?:src|href)=")\//g, `$1${base}/`),
    );
  cpSync(join(THEIRS, "public/policy"), join(to, "public/policy"), { recursive: true });
  cpSync(join(PROJECT, "penny/assets/app-icon.svg"), join(to, "public/icon.svg"));
  cpSync(
    join(PROJECT, "release-notes/pictures/penny-first-open-light.webp"),
    join(to, "public/pictures/first-open.webp"),
  );
  writeFileSync(join(to, "site.json"), JSON.stringify({ origin: SITE.origin, base }));
  return to;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!existsSync(join(THEIRS, "node_modules")))
    throw new Error("Run pnpm --dir docs-site install first.");
  stage();
}
