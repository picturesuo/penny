import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { requested, select } from "../../scripts/affected-journeys.ts";

const at = (path: string) => new URL(`../../${path}`, import.meta.url);
const read = (file: string) => {
  try {
    return readFileSync(at(file), "utf8");
  } catch {
    return undefined;
  }
};
const filesIn = (folder: string, name: RegExp) =>
  readdirSync(at(folder), { encoding: "utf8", recursive: true })
    .filter((file) => name.test(file))
    .map((file) => folder + file);

// Only the journeys in question: weighing every journey takes seconds a file.
const journeys = [
  "tests/e2e/idea-tree.spec.ts",
  "tests/e2e/idea-tree-arrival.spec.ts",
  "tests/e2e/idea-tree-kept.spec.ts",
  "tests/e2e/idea-tree-feels-off.spec.ts",
];

// Pull request 22 edited penny/tree/ideaTree.ts and its branch check ran no
// journey. All of penny/'s code counts, not only penny/tree/.
it("requests every idea tree journey for every code file of Penny's idea tree", () => {
  const files = [
    ...filesIn("penny/", /\.tsx?$/),
    ...filesIn("resources/runbooks/penny-tree/", /\.\w+$/),
    ...filesIn("src/renderer/src/penny/tree/", /\.\w+$/),
  ];
  expect(files).toEqual(
    expect.arrayContaining([
      "penny/tree/ideaTree.ts",
      "penny/tree/ideaTreeTool.ts",
      "resources/runbooks/penny-tree/guide.md",
      "src/renderer/src/penny/tree/PennyTree.tsx",
      "src/renderer/src/penny/tree/tree.css",
    ]),
  );
  const missed = files.filter((file) => {
    const asked = requested(select({ changed: [file], sourceDiff: "", specs: journeys, read }));
    return !journeys.every((journey) => asked.has(journey));
  });
  expect(missed).toEqual([]);
});

// Pull request 33 added penny/greeting.ts, whose words this journey checks in the
// first mate's context, and an edit to it asked for no journey.
it("requests the first launch journey for Penny's greeting", () => {
  const reader = "tests/e2e/first-launch.spec.ts";
  const specs = [reader, ...journeys];
  const asked = requested(select({ changed: ["penny/greeting.ts"], sourceDiff: "", specs, read }));
  expect([...asked.keys()]).toContain(reader);
});
