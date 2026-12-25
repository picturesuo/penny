import { describe, expect, it } from "vitest";
import { type Kept, putRight, wrongNames } from "../../penny/nameCheck";

/**
 * The check that refuses a new line naming the wrong app (the maintainer's
 * ask: "a check refuses a new line that names the wrong app";
 * penny/README.md, "The app's name in its words"). `pnpm check` runs it over
 * the tree; here, what it says of a file whose lines Infinitary's own files
 * have.
 */
describe("the check of the app's name", () => {
  const lines = (path: string, source: string, kept?: readonly Kept[]) =>
    wrongNames(path, source, kept).map((wrong) => wrong.line);

  it("refuses the wrong name in a string, a template, markup and a shipped page", () => {
    expect(
      lines(
        "src/main/new.ts",
        [
          "// Infinitary's own comment stays.",
          'const stopped = "Infinitary stopped.";',
          // biome-ignore lint/suspicious/noTemplateCurlyInString: the source the check reads
          "const failed = `Infinitary could not start on ${name}.\nOpen Infinitary again.`;",
        ].join("\n"),
      ),
    ).toEqual([2, 3, 4]);
    expect(
      lines("src/renderer/src/New.tsx", "export const New = () => (\n  <p>Open Infinitary</p>\n);"),
    ).toEqual([2]);
    expect(lines("resources/skills/new/SKILL.md", "# New\n\nYou run inside Infinitary.\n")).toEqual(
      [3],
    );
  });

  it("refuses a typed command that would start the other app", () => {
    const source = 'const line = "Run infinitary status to see it, or infinitary link.";';
    expect(lines("src/main/new.ts", source)).toEqual([1]);
    expect(putRight("src/main/new.ts", source)).toBe(
      'const line = "Run penny-for-your-thoughts status to see it, or penny-for-your-thoughts link.";',
    );
  });

  it("passes the company, code names, addresses and folders that must name Infinitary", () => {
    expect(
      lines(
        "src/shared/new.ts",
        [
          'import { InfinitaryProviders } from "./infinitary";',
          'const maker = "Infinitary Labs";',
          'const repository = "https://github.com/infinitary-labs/infinitary-apps";',
          'const settings = ".infinitary/settings.json";',
          "const Infinitary = 1;",
        ].join("\n"),
      ),
    ).toEqual([]);
  });

  it("passes a name on its list in that file alone, and still refuses another line beside it", () => {
    const kept = [{ path: "src/core/update.ts", words: "Infinitary.zip", why: "a file's name" }];
    const source = 'const file = "Infinitary.zip";\nconst said = "Infinitary has an update.";';
    expect(lines("src/core/update.ts", source, kept)).toEqual([2]);
    expect(lines("src/core/other.ts", source, kept)).toEqual([1, 2]);
    expect(putRight("src/core/update.ts", source, kept)).toBe(
      'const file = "Infinitary.zip";\nconst said = "Penny has an update.";',
    );
  });

  it("puts the grammar right with the name, and leaves the code around the words alone", () => {
    expect(
      putRight(
        "src/main/new.ts",
        'const Infinitary = open("an Infinitary window\\nInfinitary\'s own");',
      ),
    ).toBe('const Infinitary = open("a Penny window\\nPenny\'s own");');
  });
});
