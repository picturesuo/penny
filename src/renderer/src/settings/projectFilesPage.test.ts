import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { projectFilesPage } from "./ProjectFilesLink";

/**
 * Learn more, beside a setting or an automation that comes from a
 * repository's `.infinitary` folder, opens the Project files page at the
 * section that explains it, in the person's language (the ask: "do we
 * not have any documentation that explains to users how to use the shared
 * config files in .infinitary?"). English opens Penny's docs site and every
 * other language the page Penny's own project keeps (PENN-72).
 * A translated heading names its id as `{#id}`; an English heading's id is
 * its words in lowercase joined by hyphens.
 */

const LANGUAGES = [
  "en",
  "ar",
  "de",
  "es",
  "fr",
  "ja",
  "ko",
  "pt-BR",
  "ru",
  "vi",
  "zh-Hans",
  "zh-Hant",
];

function sectionOf(address: URL): string | undefined {
  // Penny's site is built from the English pages, so both addresses lead to a file here.
  const path = address.pathname
    .replace("/picturesuo/penny/blob/main/", "")
    .replace(/^\/penny\/([a-z-]+)\/$/, "docs-site/src/content/docs/$1.md");
  const page = readFileSync(new URL(`../../../../${path}`, import.meta.url), "utf8");
  const id = address.hash.slice(1);
  const heading = page.split("\n").find(
    (line) =>
      line.startsWith("## ") &&
      (line.endsWith(`{#${id}}`) ||
        line
          .replace(/^#+\s*/, "")
          .toLowerCase()
          .replace(/\s+/g, "-") === id),
  );
  if (!heading) return undefined;
  const section = page.slice(page.indexOf(heading));
  const next = section.slice(1).search(/\n## /);
  return next < 0 ? section : section.slice(0, next + 1);
}

describe("the project files Learn more link", () => {
  it("names the page in the person's language", () => {
    expect(projectFilesPage("settings", "en")).toBe(
      "https://picturesuo.github.io/penny/project-files/#settings",
    );
    expect(projectFilesPage("automations", "fr")).toBe(
      "https://github.com/picturesuo/penny/blob/main/docs-site/src/content/docs/fr/project-files.md#automations",
    );
  });

  it.each(LANGUAGES)("lands in %s on the section that shows each file", (language) => {
    expect(sectionOf(new URL(projectFilesPage("settings", language)))).toContain(
      '"requireChecks": true',
    );
    expect(sectionOf(new URL(projectFilesPage("automations", language)))).toContain(
      "project-rule.schema.json",
    );
  });
});
