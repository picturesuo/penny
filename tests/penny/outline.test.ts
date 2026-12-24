import { describe, expect, it } from "vitest";
import { outlineLine, parseOutline } from "../../penny/tree/outline";

/**
 * The outline a tree is written and read in (docs/idea-tree.md, "The
 * outline"): the tree stays plain text a person can read and rewrite
 * (STRATEGY.md, "The idea tree").
 */
describe("the idea tree's outline", () => {
  it("reads levels from the indent, and a row with no level as the next one down", () => {
    expect(
      parseOutline(
        [
          "Need: Works with no connection  [you · message of Dec 22]",
          "  Offline cache",
          "    Piece: Cache the last tree",
          "  + Part: Sync later  [first mate ·]",
          "  x Part: Live cursors  [launch talk]",
        ].join("\n"),
        "who",
      ),
    ).toEqual({
      rows: [
        {
          depth: 0,
          level: "need",
          title: "Works with no connection",
          owner: "you",
          source: "message of Dec 22",
        },
        { depth: 1, level: "part", title: "Offline cache" },
        { depth: 2, level: "piece", title: "Cache the last tree" },
        { depth: 1, level: "part", title: "Sync later", owner: "first mate", cut: "back" },
        { depth: 1, level: "part", title: "Live cursors", source: "launch talk", cut: "cut" },
      ],
    });
  });

  it("writes a row back as the line it was read from", () => {
    const lines = [
      "Need: Works with no connection  [you · message of Dec 22]",
      "x Part: Live cursors  [launch talk]",
      "+ Part: Sync later  [first mate ·]",
      "Piece: Cache the last tree",
    ];
    for (const line of lines) {
      const parsed = parseOutline(
        line,
        line.includes("Need") ? "who" : line.includes("Piece") ? "part" : "need",
      );
      if ("error" in parsed) throw new Error(parsed.error);
      const [row] = parsed.rows;
      if (!row) throw new Error("no row");
      expect(outlineLine({ id: "r", parent: null, order: 0, review: "unreviewed", ...row })).toBe(
        line,
      );
    }
  });

  // docs/idea-tree.md, "The outline": a row with no level keeps a leading mark as part of its title.
  it("takes a mark only before a named level, so a title may begin with one", () => {
    expect(
      parseOutline(["x ray scanner support", "+ one more export format"].join("\n"), "need"),
    ).toEqual({
      rows: [
        { depth: 0, level: "part", title: "x ray scanner support" },
        { depth: 0, level: "part", title: "+ one more export format" },
      ],
    });
  });

  // PENN-37's smaller fault 1: each of these lines was saved with the bracket or the dash in its title.
  it("refuses a line whose bracket or bullet would land in the title, naming the line", () => {
    const bracket =
      'Line 2 would keep a bracket in its title: end the line with two spaces and [owner · source], with no "[" or "]" inside it.';
    for (const slip of [
      "Need: Counting is quick [Marcus · Dec 9 call: five minutes]",
      "Need: Counting is quick [Dec 9 call]",
      "Need: Counting is quick  [Marcus · Dec 9 call: five [5] minutes]",
      "Need: Counting is quick  [Marcus · Dec 9 call: five 5] minutes]",
      "Need: Counting is quick  [Marcus · Dec 9 call",
      "Need: Counting is quick [Marcus · Dec 9 call].",
      `Need: Counting is quick [Marcus · ${"any longer and nobody will do it ".repeat(4)}]`,
    ]) {
      expect(parseOutline(`Need: Works offline\n${slip}`, "who")).toEqual({ error: bracket });
    }
    const bullet =
      "Line 2 would keep a bullet in its title: indent it two spaces a level and start it with its level or its title.";
    for (const slip of [
      "- Need: Counting is quick  [Marcus · Dec 9 call]",
      "* Counting is quick",
      "Need: - Counting is quick",
      "- x Need: Counting is quick",
    ]) {
      expect(parseOutline(`Need: Works offline\n${slip}`, "who")).toEqual({ error: bullet });
    }
  });

  it("takes a dash or a bracket that is the title's own", () => {
    const titles = [
      "Sign-in - one page",
      "-5 degrees reads as cold",
      "Show [beta] beside new parts",
      "Read items[0] first",
    ];
    const parsed = parseOutline(titles.map((title) => `Part: ${title}`).join("\n"), "need");
    if ("error" in parsed) throw new Error(parsed.error);
    expect(parsed.rows.map((row) => row.title)).toEqual(titles);
  });

  it("lets a piece break into pieces", () => {
    expect(parseOutline("Piece: Smaller piece", "piece")).toEqual({
      rows: [{ depth: 0, level: "piece", title: "Smaller piece" }],
    });
  });

  it("refuses an outline in words that name the line", () => {
    expect(parseOutline("Secret: Ideas die between steps", null)).toEqual({
      error:
        "Line 1 is the top row, which is the World row: one line saying the change the idea makes in the world.",
    });
    expect(parseOutline("Ideas die between steps", null)).toEqual({
      error:
        "Line 1 is the top row, which is the World row: one line saying the change the idea makes in the world.",
    });
    expect(parseOutline("World: One\nWorld: Two", null)).toEqual({
      error: "Line 2 is a second top row: a tree has one World row.",
    });
    expect(parseOutline("Part: One\n    Piece: Too deep", "need")).toEqual({
      error: "Line 2 is indented more than one level under the row above it.",
    });
    expect(parseOutline("Part: One\n Piece: Odd", "need")).toEqual({
      error: "Line 2 is indented 1 spaces: use two spaces a level.",
    });
    expect(parseOutline("  \n", "need")).toEqual({ error: "The outline has no rows." });
  });
});
