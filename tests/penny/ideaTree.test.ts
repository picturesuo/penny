import { describe, expect, it } from "vitest";
import {
  addRows,
  IDEA_TREE_PANEL,
  markUndone,
  readTree,
  recordChoice,
  setRow,
} from "../../penny/tree/ideaTree";
import { createIdeaTreeTool, ideaTreeDelegate } from "../../penny/tree/ideaTreeTool";
import {
  CHOICE_PREFIX,
  choiceOf,
  ROW_PREFIX,
  type Row,
  rowOf,
  rowValue,
} from "../../resources/runbooks/penny-tree/panel/model";
import { PersonalStore, type StoreSlice } from "../../src/core/personal/personalStore";
import { validateToolArgs } from "../../src/core/session/toolArgs";
import { openInMemoryDatabase } from "../../src/core/storage/db";

/**
 * What the first mate may write to the idea tree (docs/idea-tree.md, "What
 * the first mate writes"), over the real panel store. The outline is a cut
 * of Penny's own tree.
 */
const OUTLINE = [
  "World: Anyone can build what they can explain",
  "  Secret: Most ideas die between steps",
  "    Who: Solo builders with a half-built product",
  "      Need: Every detail filled in from the ground up  [you · message of Dec 22]",
  "        Part: Idea tree",
  "          Piece: One line a row",
  "        x Part: Graph view",
  "      Need: Nothing merges without a yes",
].join("\n");

function tree() {
  const store = new PersonalStore(openInMemoryDatabase(), () => 1_000);
  const slice = store.forExtension(IDEA_TREE_PANEL);
  let made = 0;
  const newId = () => `r${++made}`;
  const added = addRows(slice, undefined, OUTLINE, newId);
  return { store, slice, newId, added };
}

const rowsOf = (slice: StoreSlice): Row[] =>
  slice
    .list(ROW_PREFIX)
    .map((entry) => rowOf(entry.key.slice(ROW_PREFIX.length), entry.value))
    .filter((row): row is Row => row !== null);

const byTitle = (slice: StoreSlice, title: string): Row => {
  const row = rowsOf(slice).find((entry) => entry.title === title);
  if (!row) throw new Error(`no row titled ${title}`);
  return row;
};

/** The captain's own W key, as the card writes it. */
const review = (slice: StoreSlice, row: Row) =>
  slice.set(`${ROW_PREFIX}${row.id}`, rowValue({ ...row, review: "reviewed" }));

describe("the first mate's writes to the idea tree", () => {
  // STRATEGY.md, "The idea tree": what is explained breaks down into smaller and smaller pieces of one tree.
  it("adds an outline as rows, each a level under the row above it", () => {
    const { slice, added } = tree();
    expect(added).toEqual({
      ok: true,
      text: "Added 8 rows, each marked as written by AI and not reviewed. First: #r1 World: Anyone can build what they can explain.",
    });
    expect(
      rowsOf(slice).map((row) => `${row.id} ${row.parent ?? "-"} ${row.level} ${row.order}`),
    ).toEqual([
      "r1 - world 0",
      "r2 r1 secret 0",
      "r3 r2 who 0",
      "r4 r3 need 0",
      "r5 r4 part 0",
      "r6 r5 piece 0",
      "r7 r4 part 1",
      "r8 r3 need 1",
    ]);
    expect(byTitle(slice, "Every detail filled in from the ground up")).toMatchObject({
      owner: "you",
      source: "message of Dec 22",
    });
    expect(byTitle(slice, "Graph view").cut).toBe("cut");
  });

  // docs/idea-tree.md, "The tree": only the captain's own key marks a row reviewed.
  it("never marks a row reviewed, whatever the first mate writes", () => {
    const { slice, newId } = tree();
    const need = byTitle(slice, "Nothing merges without a yes");
    addRows(slice, need.id, "Part: Merge card", newId);
    setRow(slice, need.id, {
      source: "strategy, what does not change",
      options: ["Hold every merge"],
    });
    expect(rowsOf(slice).map((row) => row.review)).toEqual(Array(9).fill("unreviewed"));
  });

  it("turns a reviewed row back to not reviewed when the first mate changes what it says", () => {
    const { slice } = tree();
    const part = byTitle(slice, "Idea tree");
    review(slice, part);
    expect(setRow(slice, part.id, { title: "Idea tree card" }).text).toBe(
      `Row #${part.id} saved, marked as written by AI and not reviewed.`,
    );
    expect(byTitle(slice, "Idea tree card").review).toBe("unreviewed");
  });

  it("keeps a row reviewed when the first mate only gives it options", () => {
    const { slice } = tree();
    const part = byTitle(slice, "Idea tree");
    review(slice, part);
    setRow(slice, part.id, { options: ["Outline first", "Cards first"] });
    expect(byTitle(slice, "Idea tree")).toMatchObject({
      review: "reviewed",
      options: ["Outline first", "Cards first"],
    });
  });

  // Design brief: yellow is "something above this row changed since it was reviewed".
  it("turns the reviewed rows under a retitled row yellow", () => {
    const { slice } = tree();
    const piece = byTitle(slice, "One line a row");
    review(slice, piece);
    const need = byTitle(slice, "Every detail filled in from the ground up");
    expect(setRow(slice, need.id, { title: "Every detail filled in, top down" }).text).toBe(
      `Row #${need.id} saved, marked as written by AI and not reviewed; 1 reviewed row under it now reads as changed above.`,
    );
    expect(byTitle(slice, "One line a row").review).toBe("changed");
    expect(byTitle(slice, "Idea tree").review).toBe("unreviewed");
  });

  it("refuses a row that skips a level, naming the level that fits", () => {
    const { slice, newId } = tree();
    const need = byTitle(slice, "Nothing merges without a yes");
    expect(addRows(slice, need.id, "Piece: Merge button", newId)).toEqual({
      ok: false,
      text: "Line 1 is a Piece under a Need: a Need breaks into Part rows.",
    });
  });

  it("refuses to cut the World row and to add back a row that is not cut", () => {
    const { slice } = tree();
    const world = byTitle(slice, "Anyone can build what they can explain");
    expect(setRow(slice, world.id, { cut: "cut" })).toEqual({
      ok: false,
      text: "The World row cannot be cut: it is the tree. Cut the rows under it.",
    });
    expect(setRow(slice, byTitle(slice, "Idea tree").id, { cut: "back" })).toEqual({
      ok: false,
      text: "Only a cut row can be added back, and this row is not cut.",
    });
  });

  it("holds a row to five options", () => {
    const { slice } = tree();
    const part = byTitle(slice, "Idea tree");
    expect(setRow(slice, part.id, { options: ["a", "b", "c", "d", "e", "f"] })).toEqual({
      ok: false,
      text: "A row holds 5 options at most; 6 were sent.",
    });
  });

  // The four sources and the outline a real model wrote that a 40-character limit refused, which
  // made it save reasons such as "Dec 9 call: longer and nobody will" (docs/idea-tree.md, "The tree").
  it("keeps a reason in the person's own words", () => {
    const { slice, newId } = tree();
    const need = byTitle(slice, "Nothing merges without a yes");
    for (const source of [
      "phone call of Dec 9: it's the only device in the room",
      "phone call of Dec 9: any longer and nobody will do it",
      "message of Dec 23: today nobody knows until they're in line",
      "Dec 23 message: own idea from a grocery store job; nobody at the pantry asked for it",
    ]) {
      expect(setRow(slice, need.id, { source }).ok).toBe(true);
      expect(byTitle(slice, need.title).source).toBe(source);
    }
    const line =
      "Need: Counting keeps working with no connection  [Marcus, Elm Street volunteer · Dec 22 call: no signal in the church basement on Saturdays]";
    expect(
      addRows(slice, byTitle(slice, "Solo builders with a half-built product").id, line, newId).ok,
    ).toBe(true);
    expect(readTree(slice).text).toContain(`${line}  #r9`);
  });

  // docs/idea-tree.md, "What the first mate writes": a refusal names the limit a long part broke.
  it("refuses an owner past 40 characters and a source past 120, naming the limit", () => {
    const { slice, newId } = tree();
    const need = byTitle(slice, "Nothing merges without a yes").id;
    const who = byTitle(slice, "Solo builders with a half-built product").id;
    const owner = "o".repeat(41);
    const source = "s".repeat(121);
    expect(setRow(slice, need, { owner }).text).toBe("That owner is 41 characters: keep it to 40.");
    expect(setRow(slice, need, { source }).text).toBe(
      "That source is 121 characters: keep it to 120.",
    );
    expect(addRows(slice, who, `Need: One  [${owner} · call]`, newId).text).toBe(
      "Line 1's owner is 41 characters: keep it to 40.",
    );
    expect(addRows(slice, who, `Need: One  [you · ${source}]`, newId).text).toBe(
      "Line 1's source is 121 characters: keep it to 120.",
    );
    expect(rowsOf(slice)).toHaveLength(8);
  });

  // STRATEGY.md, "The idea tree": each requirement keeps a named owner and a sourced reason.
  it("reads the tree back as an outline that marks a need with no reason", () => {
    const { slice } = tree();
    expect(readTree(slice).text.split("\n")).toEqual([
      "World: Anyone can build what they can explain  #r1",
      "  Secret: Most ideas die between steps  #r2",
      "    Who: Solo builders with a half-built product  #r3",
      "      Need: Every detail filled in from the ground up  [you · message of Dec 22]  #r4",
      "        Part: Idea tree  #r5",
      "          Piece: One line a row  #r6",
      "        x Part: Graph view  #r7",
      "      Need: Nothing merges without a yes  #r8, why: missing",
    ]);
  });
});

// The captain's pick of Dec 24: a tree for each project, and one for an idea with no project yet.
describe("a tree for each project", () => {
  const LOON = { id: "p-loon", key: "LOON", name: "Loon", archived: false };
  const CHUM = { id: "p-chum", key: "CHUM", name: "Chum", archived: false };
  const projects = [LOON, CHUM];
  const BROWSER = "World: Browsing feels as calm as reading\n  Secret: Tabs pile up unread";

  it("starts a project's tree beside the others, and the rows of the ones there stay as they were", () => {
    const { slice, newId } = tree();
    review(slice, byTitle(slice, "Idea tree"));
    const before = rowsOf(slice);
    expect(addRows(slice, undefined, BROWSER, newId, LOON).text).toBe(
      "Added 2 rows as Loon's tree, each marked as written by AI and not reviewed. First: #r9 World: Browsing feels as calm as reading.",
    );
    expect(rowsOf(slice).filter((row) => before.some((old) => old.id === row.id))).toEqual(before);
    expect(byTitle(slice, "Browsing feels as calm as reading")).toMatchObject({
      parent: null,
      project: "p-loon",
    });
    // A card opens on the tree started last.
    expect(slice.get("top")).toBe("r9");
  });

  it("reads the tree the captain has open and names each other one, or the project's alone", () => {
    const { slice, newId } = tree();
    addRows(slice, undefined, BROWSER, newId, LOON);
    const loon = [
      "World: Browsing feels as calm as reading  #r9, project Loon",
      "  Secret: Tabs pile up unread  #r10",
    ];
    expect(readTree(slice, undefined, { projects }).text.split("\n")).toEqual([
      ...loon,
      "",
      "Another tree: World: Anyone can build what they can explain  #r1",
    ]);
    expect(readTree(slice, undefined, { projects, project: LOON }).text.split("\n")).toEqual(loon);
    expect(readTree(slice, undefined, { projects, project: CHUM }).text).toBe(
      "Chum has no idea tree yet. Start it: action add with project and an outline whose first line is its World row.",
    );
  });

  it("holds a project to one tree, and gives a tree with none to a project from its World row alone", () => {
    const { slice, newId } = tree();
    addRows(slice, undefined, BROWSER, newId, LOON);
    const second = "World: Reading feels as calm as browsing";
    expect(addRows(slice, undefined, second, newId, LOON)).toEqual({
      ok: false,
      text: "Loon has an idea tree already, and a project has one. Add under one of its rows instead: its World row is #r9.",
    });
    expect(setRow(slice, "r1", { project: LOON })).toEqual({
      ok: false,
      text: "Loon has an idea tree already, and a project has one: its World row is #r9.",
    });
    expect(setRow(slice, "r2", { project: CHUM })).toEqual({
      ok: false,
      text: "A project belongs to a whole tree: set it on the World row, #r1.",
    });
    expect(setRow(slice, "r1", { project: CHUM }).text).toBe("Row #r1 saved.");
    expect(byTitle(slice, "Anyone can build what they can explain").project).toBe("p-chum");
    setRow(slice, "r1", { project: null });
    expect(byTitle(slice, "Anyone can build what they can explain").project).toBeUndefined();
  });

  it("starts no tree from an outline sent without the row it belongs under", () => {
    const { slice, newId } = tree();
    expect(addRows(slice, undefined, "Offline cache", newId)).toEqual({
      ok: false,
      text: "Line 1 is the top row, which is the World row: one line saying the change the idea makes in the world. To add to a tree there is, name the row to add under.",
    });
    expect(rowsOf(slice)).toHaveLength(8);
  });
});

describe("choices the crew made alone", () => {
  const input = {
    what: "Rows are kept one key a row in the panel store",
    why: "A live write then redraws one row",
    undo: "medium",
    reach: "contributors",
  } as const;

  // docs/idea-tree.md, "Choice cards": a merge, a payment, a sign-in and a public post never become choices.
  it.each([
    ["merge", "A merge"],
    ["payment", "A payment"],
    ["sign-in", "A sign-in"],
    ["public-post", "A public post"],
  ] as const)("refuses to record a %s as a choice card", (kind, named) => {
    const { slice, newId } = tree();
    const row = byTitle(slice, "Idea tree").id;
    expect(recordChoice(slice, { ...input, row, kind }, newId, 5_000)).toEqual({
      ok: false,
      text: `${named} is never a choice card: it waits for the captain on the card the app already asks them on, and nothing here answers it. Record only a choice the crew already made that can be undone.`,
    });
    expect(slice.list(CHOICE_PREFIX)).toEqual([]);
  });

  it("records an ordinary choice on its row and says where it ranks", () => {
    const { slice } = tree();
    const row = byTitle(slice, "Idea tree").id;
    recordChoice(slice, { ...input, row, kind: "ordinary", undo: "easy" }, () => "c1", 5_000);
    expect(recordChoice(slice, { ...input, row, kind: "ordinary" }, () => "c2", 6_000)).toEqual({
      ok: true,
      text: `Recorded choice c2 on row #${row}, number 1 of 2 waiting for the captain's triage.`,
    });
    expect(choiceOf("c2", slice.get(`${CHOICE_PREFIX}c2`))).toEqual({
      id: "c2",
      row,
      ...input,
      at: 6_000,
    });
  });

  it("marks only a choice the captain reversed as undone", () => {
    const { slice } = tree();
    const row = byTitle(slice, "Idea tree").id;
    recordChoice(slice, { ...input, row, kind: "ordinary" }, () => "c1", 5_000);
    expect(markUndone(slice, "c1")).toEqual({
      ok: false,
      text: "The captain has not triaged that choice yet, so there is nothing to undo.",
    });
    const saved = choiceOf("c1", slice.get(`${CHOICE_PREFIX}c1`));
    if (!saved) throw new Error("the choice was not saved");
    // The captain's own R key, as the card writes it.
    slice.set(`${CHOICE_PREFIX}c1`, { ...saved, state: "reversed", answeredAt: 7_000 });
    expect(readTree(slice).text).toContain(
      `The captain reversed choice c1 on row #${row}: "Rows are kept one key a row in the panel store". Undo it, then mark it undone.`,
    );
    expect(markUndone(slice, "c1")).toEqual({ ok: true, text: "Choice c1 is marked undone." });
    expect(readTree(slice).text).not.toContain("The captain reversed choice c1");
  });

  // docs/idea-tree.md, "What the first mate writes": read gives each reversed choice with the task that made it.
  it("names the task that made a reversed choice", () => {
    const { slice } = tree();
    const row = byTitle(slice, "Idea tree").id;
    recordChoice(slice, { ...input, row, kind: "ordinary", task: "PEN-12" }, () => "c1", 5_000);
    const saved = choiceOf("c1", slice.get(`${CHOICE_PREFIX}c1`));
    if (!saved) throw new Error("the choice was not saved");
    slice.set(`${CHOICE_PREFIX}c1`, { ...saved, state: "reversed", answeredAt: 7_000 });
    expect(readTree(slice).text).toContain(
      `The captain reversed choice c1 on row #${row}, made in task PEN-12: "Rows are kept one key a row in the panel store". Undo it, then mark it undone.`,
    );
  });
});

describe("the idea_tree tool", () => {
  // As the project store lists them: Scratch, which holds loose tasks, is no project of the captain's.
  const PROJECTS = [
    { id: "p-scratch", key: "SCR", name: "Scratch", kind: "scratch", archivedAt: null },
    { id: "p-loon", key: "LOON", name: "Loon", kind: "repo", archivedAt: null },
    { id: "p-old", key: "OLD", name: "Crescent", kind: "repo", archivedAt: 900 },
  ];

  function tool(on: boolean) {
    const store = new PersonalStore(openInMemoryDatabase(), () => 1_000);
    const wrote: string[] = [];
    const bound = createIdeaTreeTool({
      ...ideaTreeDelegate(store, { isOn: () => on }, { list: () => PROJECTS }),
      wrote: () => wrote.push("wrote"),
    });
    // Each call passes the served schema's own check first, as every seat's does, so what
    // `fields` holds has to survive it.
    const run = async (params: object) => {
      const checked = validateToolArgs(bound, params);
      return checked.ok ? (await bound.run(checked.data)).text : checked.message;
    };
    return { store, wrote, run };
  }

  it("answers that the runbook is off, and writes nothing, while it is off", async () => {
    const { store, wrote, run } = tool(false);
    expect(
      await run({
        action: "add",
        fields: { outline: "World: Anyone can build what they can explain" },
      }),
    ).toBe(
      "The Idea tree runbook is off, so there is no idea tree to read or write. The captain turns it on in Settings, Runbooks.",
    );
    expect(store.list(IDEA_TREE_PANEL)).toEqual([]);
    expect(wrote).toEqual([]);
  });

  it("counts a write that changed the tree as the turn's action, and no read or refusal", async () => {
    const { wrote, run } = tool(true);
    await run({ action: "read" });
    await run({ action: "add", fields: { outline: "Need: A need with no world above it" } });
    expect(wrote).toEqual([]);
    await run({
      action: "add",
      fields: { outline: "World: Anyone can build what they can explain" },
    });
    expect(wrote).toEqual(["wrote"]);
  });

  it("refuses a merge recorded through the tool, in words that say what passes", async () => {
    const { store, run } = tool(true);
    await run({
      action: "add",
      fields: { outline: "World: Anyone can build what they can explain" },
    });
    const top = store.get(IDEA_TREE_PANEL, "top");
    const answer = await run({
      action: "choice",
      fields: {
        row: top,
        what: "Merged the tree view",
        why: "Checks passed",
        undo: "hard",
        reach: "everyone",
        kind: "merge",
      },
    });
    expect(answer).toBe(
      "A merge is never a choice card: it waits for the captain on the card the app already asks them on, and nothing here answers it. Record only a choice the crew already made that can be undone.",
    );
    expect(store.list(IDEA_TREE_PANEL, CHOICE_PREFIX)).toEqual([]);
  });

  // docs/idea-tree.md, "What the first mate writes": a refusal names what fits. The served schema
  // leaves fields open, so the tool alone holds their shape.
  it("refuses fields that do not fit, naming each and what passes, and records nothing", async () => {
    const { store, wrote, run } = tool(true);
    await run({
      action: "add",
      fields: { outline: "World: Anyone can build what they can explain" },
    });
    const top = store.get(IDEA_TREE_PANEL, "top");
    const answer = await run({
      action: "choice",
      fields: {
        row: top,
        what: "Rows are saved one key a row",
        why: "Two writers never clash",
        undo: "maybe",
      },
    });
    expect(answer).toBe(
      'fields.undo is "maybe"; use one of: "easy", "medium", "hard". fields.reach is required; use one of: "you", "contributors", "everyone". fields.kind is required; use one of: "ordinary", "merge", "payment", "sign-in", "public-post".',
    );
    expect(await run({ action: "set", fields: { row: top } })).toBe(
      "set needs something to change in fields: title, owner, source, options, cut or project.",
    );
    expect(await run({ action: "undone" })).toBe("fields.choice is required (text).");
    expect(await run({ fields: { row: top } })).toBe(
      "action is one of read, add, set, choice or undone.",
    );
    expect(store.list(IDEA_TREE_PANEL, CHOICE_PREFIX)).toEqual([]);
    expect(wrote).toEqual(["wrote"]);
  });

  // docs/idea-tree.md, "What the first mate writes": a call names a project as the captain says it.
  it("takes a project by name, and refuses one there is not or a row beside it", async () => {
    const { store, run } = tool(true);
    const outline = "World: Browsing feels as calm as reading";
    expect(await run({ action: "add", fields: { project: "Crescent", outline } })).toBe(
      "No project is named Crescent. The projects are Loon.",
    );
    await run({ action: "add", fields: { project: "loon", outline } });
    const top = String(store.get(IDEA_TREE_PANEL, "top"));
    expect(rowOf(top, store.get(IDEA_TREE_PANEL, `${ROW_PREFIX}${top}`))?.project).toBe("p-loon");
    expect(await run({ action: "read", fields: { project: "Loon" } })).toBe(
      `${outline}  #${top}, project Loon`,
    );
    expect(await run({ action: "read", fields: { project: "Loon", row: top } })).toBe(
      "fields takes row or project, not both: a row already names its tree.",
    );
  });

  it("edits a row and records an ordinary choice from what fields holds", async () => {
    const { store, run } = tool(true);
    await run({
      action: "add",
      fields: { outline: "World: Anyone can build what they can explain" },
    });
    const top = String(store.get(IDEA_TREE_PANEL, "top"));
    await run({
      action: "set",
      fields: { row: top, owner: "Dana", options: ["Start with shops"] },
    });
    expect(rowOf(top, store.get(IDEA_TREE_PANEL, `${ROW_PREFIX}${top}`))).toMatchObject({
      owner: "Dana",
      options: ["Start with shops"],
    });
    await run({
      action: "choice",
      fields: {
        row: top,
        what: "Rows are saved one key a row",
        why: "Two writers never clash",
        undo: "medium",
        reach: "contributors",
        kind: "ordinary",
        task: "PEN-12",
      },
    });
    const [saved] = store.list(IDEA_TREE_PANEL, CHOICE_PREFIX);
    expect(choiceOf("c1", saved?.value)).toMatchObject({
      row: top,
      what: "Rows are saved one key a row",
      undo: "medium",
      reach: "contributors",
      task: "PEN-12",
    });
  });
});
