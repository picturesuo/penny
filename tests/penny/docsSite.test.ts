import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { pages } from "../../penny/docs-site/stage";
import { docsPage, PRIVACY_POLICY_PAGE } from "../../src/shared/sitePages";

// Penny's docs site describes Penny, not Infinitary, and stays true through each weekly pull (penny/README.md,
// "The docs site"). It reads the project's real pages; an edit whose words Infinitary changed throws in `pages`.

const site = new Map([...pages()].map(([file, text]) => [file.replace(/\.mdx?$/, ""), text]));

/** A heading's id, as Starlight writes it: lowercase, no punctuation, a hyphen for each space. */
const idOf = (heading: string) =>
  heading
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M} _-]/gu, "")
    .replaceAll(" ", "-");
const headings = (text: string) =>
  new Set(
    [...text.replace(/```[\s\S]*?```/g, "").matchAll(/^#{2,6} (.+)$/gm)].map(([, heading]) =>
      idOf(heading ?? ""),
    ),
  );

describe("Penny's docs site", () => {
  it("leads every link to a page, a section and a file it has", () => {
    const broken: string[] = [];
    for (const [name, text] of site) {
      const prose = text.replace(/```[\s\S]*?```|`[^`\n]*`/g, "");
      for (const [, link = ""] of prose.matchAll(/\]\(([/#][^)\s]*)\)/g)) {
        const [path = "", section] = link.split("#");
        if (path.startsWith("/policy/")) {
          if (!existsSync(resolve("docs-site/public", path.slice(1))))
            broken.push(`${name}: ${link}`);
          continue;
        }
        const target = site.get(path === "" ? name : path.replaceAll("/", "") || "index");
        if (target === undefined || (section && !headings(target).has(section)))
          broken.push(`${name}: ${link}`);
      }
    }
    expect(broken).toEqual([]);
  });

  it("names Infinitary only where Penny credits it, uses its services or keeps its identifiers", () => {
    const allowed = new Set(["index", "install", "privacy"]);
    const left = [...site].flatMap(([name, text]) =>
      allowed.has(name)
        ? []
        : text
            .replace(
              /```[\s\S]*?```|`[^`\n]*`|\]\([^)]*\)|https?:\/\/\S+|Infinitary Labs|\.infinitary/g,
              "",
            )
            .split("\n")
            .filter((line) => /infinitary/i.test(line))
            .map((line) => `${name}: ${line}`),
    );
    expect(left).toEqual([]);
  });

  it("sends nobody to Infinitary's site, downloads or chat", () => {
    const theirs =
      /(?:docs\.|downloads\.|help@)?getinfinitary\.com[^\s)`"]*|discord\.gg|x\.com\/getinfinitary/g;
    const found = [...site].flatMap(([name, text]) =>
      [...text.matchAll(theirs)].map(([link]) => `${name}: ${link}`),
    );
    // Infinitary Labs still runs card links and phone alerts, and the project-file schemas keep its address.
    const kept = (line: string) =>
      line === "privacy: getinfinitary.com/privacy" ||
      line.startsWith("project-files: docs.getinfinitary.com/schemas/");
    expect(found.filter((line) => !kept(line))).toEqual([]);
  });

  // PENN-72: the app's privacy link and its English help links open pages this site has.
  it("has every page and section the app opens", () => {
    const opened = [
      PRIVACY_POLICY_PAGE ?? "",
      docsPage("project-files", "settings", "en"),
      docsPage("project-files", "automations", "en"),
      docsPage("subscriptions-and-quota", "claude-code-access-through-a-hub", "en"),
    ];
    const missing = opened.filter((link) => {
      const [, page = "", section] =
        /^https:\/\/picturesuo\.github\.io\/penny\/([a-z-]+)\/(?:#(.+))?$/.exec(link) ?? [];
      const text = site.get(page);
      return text === undefined || (section !== undefined && !headings(text).has(section));
    });
    expect(missing).toEqual([]);
  });
});
