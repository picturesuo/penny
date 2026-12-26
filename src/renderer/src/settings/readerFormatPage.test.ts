import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readerFormatPage } from "./AllowanceReaderSheet";

/**
 * The allowance reader sheet links the section on the JSON a reader prints,
 * in the person's language: English on Penny's docs site, every other language
 * on the page Penny's own project keeps (PENN-72).
 * Each language's page must keep the section: a translated heading names its id as `{#id}`, and an English
 * heading's id is its words in lowercase joined by hyphens.
 */

const LANGUAGES = ["en", "ar", "de", "es", "fr", "ja", "ko", "pt-BR", "zh-Hans", "zh-Hant"];

describe("the reader sheet's docs link", () => {
  it("names the page in the person's language", () => {
    expect(readerFormatPage("en")).toBe(
      "https://picturesuo.github.io/penny/subscriptions-and-quota/#claude-code-access-through-a-hub",
    );
    expect(readerFormatPage("zh-Hans")).toBe(
      "https://github.com/picturesuo/penny/blob/main/docs-site/src/content/docs/zh-hans/subscriptions-and-quota.md#claude-code-access-through-a-hub",
    );
  });

  it.each(LANGUAGES)("lands on a section the %s page has, which shows the JSON", (language) => {
    const address = new URL(readerFormatPage(language));
    // Penny's site is built from the English pages, so both addresses lead to a file here.
    const path = address.pathname
      .replace("/picturesuo/penny/blob/main/", "")
      .replace(/^\/penny\/([a-z-]+)\/$/, "docs-site/src/content/docs/$1.md");
    const page = readFileSync(new URL(`../../../../${path}`, import.meta.url), "utf8");
    const id = address.hash.slice(1);
    const headings = page.split("\n").filter((line) => line.startsWith("#"));
    const heading = headings.find(
      (line) =>
        line.endsWith(`{#${id}}`) ||
        line
          .replace(/^#+\s*/, "")
          .toLowerCase()
          .replace(/\s+/g, "-") === id,
    );
    expect(heading).toBeDefined();
    const section = page.slice(page.indexOf(heading as string));
    const next = section.slice(1).search(/\n#{1,3} /);
    expect(section.slice(0, next).includes('"left_percent"')).toBe(true);
  });
});
