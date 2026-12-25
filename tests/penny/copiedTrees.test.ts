import { expect, it } from "vitest";
import { gatherTrees, panelSlice } from "../../penny/tree/copiedTrees";
import { IDEA_TREE_PANEL, IDEA_TREE_RUNBOOK } from "../../penny/tree/ideaTree";
import { PersonalStore } from "../../src/core/personal/personalStore";
import { openInMemoryDatabase } from "../../src/core/storage/db";
import type { StoreValue } from "../../src/shared/personal/contracts";

type Saved = Record<string, StoreValue>;

const world = (title: string) => ({ level: "world", title, parent: null, order: 0 });
const choice = (what: string) => ({ row: "a1b2c3d4", what, undo: "easy", reach: "you", at: 5 });

/** What the two places can hold under one key: nothing, one of them something, both the same, or each its own. */
const held = (
  key: string,
  one: StoreValue,
  other: StoreValue,
): { copy: Saved; builtin: Saved }[] => [
  { copy: {}, builtin: {} },
  { copy: { [key]: one }, builtin: {} },
  { copy: {}, builtin: { [key]: other } },
  { copy: { [key]: one }, builtin: { [key]: one } },
  { copy: { [key]: one }, builtin: { [key]: other } },
];

const ROWS = held(
  "row:a1b2c3d4",
  world("Every home cook plans a week in a minute"),
  world("Anyone can build what they can explain"),
);
const CHOICES = held(
  "choice:e5f6a7b8",
  choice("Recipes are saved one file each"),
  choice("Eight fixed colours, one a person"),
);

/** Every part of the place a card was left at that one side can have saved. */
const places = (row: string): Saved[] => {
  const whole: Saved = {
    top: row,
    view: { focus: row, sel: row, flipped: [] },
    presses: [{ row }],
  };
  return [0, 1, 2, 3, 4, 5, 6, 7].map((parts) =>
    Object.fromEntries(Object.entries(whole).filter((_, index) => parts & (1 << index))),
  );
};

/** Bringing in a copy's trees must lose none (docs/idea-tree.md, "Saved data"; the goal of the fix). */
it("keeps every row and choice of both places, and the place a card was open on last, in every case", () => {
  let now = 0;
  const store = new PersonalStore(openInMemoryDatabase(), () => now);
  const from = "my-tree:panel";
  const put = (slice: string, at: number, ...saved: Saved[]) => {
    now = at;
    for (const [key, value] of saved.flatMap((part) => Object.entries(part)))
      store.set(slice, key, value);
  };
  const saved = (slice: string): Saved =>
    Object.fromEntries(store.list(slice).map(({ key, value }) => [key, value]));
  let cases = 0;
  for (const rows of ROWS)
    for (const choices of CHOICES)
      for (const copyPlace of places("a1b2c3d4"))
        for (const builtinPlace of places("c3d4e5f6"))
          for (const copyAt of [1, 3]) {
            store.clearExtension(from);
            store.clearExtension(IDEA_TREE_PANEL);
            put(from, copyAt, rows.copy, choices.copy, copyPlace);
            put(IDEA_TREE_PANEL, 2, rows.builtin, choices.builtin, builtinPlace);

            gatherTrees(store, from);

            const copyLast = "view" in copyPlace && (!("view" in builtinPlace) || copyAt === 3);
            const both = Object.fromEntries(
              Object.entries({ ...rows.copy, ...choices.copy }).filter(
                ([key]) => key in { ...rows.builtin, ...choices.builtin },
              ),
            );
            const gathered = {
              shared: {
                ...rows.copy,
                ...choices.copy,
                ...rows.builtin,
                ...choices.builtin,
                ...(copyLast ? copyPlace : builtinPlace),
              },
              left: both,
            };
            expect({ shared: saved(IDEA_TREE_PANEL), left: saved(from) }).toEqual(gathered);
            gatherTrees(store, from);
            expect({ shared: saved(IDEA_TREE_PANEL), left: saved(from) }).toEqual(gathered);
            cases += 1;
          }
  expect(cases).toBe(3_200);
}, 30_000);

/** docs/idea-tree.md, "Saved data": only a person's own copy shares the trees, never a runbook added from elsewhere. */
it("gives the built-in's place to a person's own copy of its panel and to no other runbook", () => {
  const sharing = [];
  for (const source of ["builtin", "installed", "personal"] as const)
    for (const replaces of [undefined, "batches", IDEA_TREE_RUNBOOK])
      for (const folder of ["panel", "notes"])
        if (panelSlice(source, { id: "my-tree", replaces }, folder) === IDEA_TREE_PANEL)
          sharing.push({ source, replaces, folder });
  expect(sharing).toEqual([{ source: "personal", replaces: "penny-tree", folder: "panel" }]);
});
