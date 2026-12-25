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
import { type PieceTaskWake, watchPieceAsks } from "../../penny/tree/pieceTask";
import {
  addAct,
  answerAct,
  CHOICE_PREFIX,
  changedFields,
  choiceOf,
  choiceValue,
  editAct,
  ROW_PREFIX,
  type Row,
  readSaved,
  rowOf,
  rowValue,
  savePress,
  undoAct,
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

  // The brief: "A leaf can name the leaves it relies on, from the crew's report", which names tasks by key.
  it("names the rows one relies on by id or by a task's key, and refuses itself, a row above it and one that is not there", () => {
    const { slice } = tree();
    const piece = byTitle(slice, "One line a row");
    const need = byTitle(slice, "Nothing merges without a yes");
    const part = byTitle(slice, "Idea tree");
    setRow(slice, piece.id, { task: "PENN-7" });
    review(slice, need);
    expect(setRow(slice, need.id, { relies: ["penn-7", `#${piece.id}`] }).ok).toBe(true);
    expect(byTitle(slice, need.title)).toMatchObject({ relies: [piece.id], review: "reviewed" });
    expect(readTree(slice).text).toContain(`relies on #${piece.id}`);
    for (const wrong of [piece.id, part.id, "PENN-9"])
      expect(setRow(slice, piece.id, { relies: [wrong] }).ok).toBe(false);
    expect(byTitle(slice, piece.title).relies).toBeUndefined();
    setRow(slice, need.id, { relies: [] });
    expect(byTitle(slice, need.title).relies).toBeUndefined();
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

  // PENN-37's fault 3: a row the first mate reworded still said "you said" or "you picked" over its words.
  it.each([
    ["said", "the captain typed it"],
    ["picked", "the captain picked it"],
  ] as const)(
    "stops calling a row the captain %s theirs once the first mate rewords it",
    (mark, says) => {
      const { slice } = tree();
      const part = byTitle(slice, "Idea tree");
      slice.set(`${ROW_PREFIX}${part.id}`, rowValue({ ...part, mark }));
      // The captain's own words still stand after an edit that leaves the title as it is.
      setRow(slice, part.id, { title: "Idea tree", source: "message of Dec 22" });
      expect(readTree(slice, part.id).text).toContain(says);
      setRow(slice, part.id, { title: "Outline of the idea in one card" });
      expect(readTree(slice, part.id).text).not.toContain(says);
      expect(byTitle(slice, "Outline of the idea in one card")).not.toHaveProperty("mark");
    },
  );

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

  // Only the tree a card opens on was protected, so another whole tree could be cut.
  it("cuts no tree's World row, by a set or in an outline", () => {
    const { slice, newId } = tree();
    addRows(slice, undefined, "World: Browsing feels as calm as reading", newId);
    expect(slice.get("top")).toBe("r9");
    expect(setRow(slice, "r1", { cut: "cut" })).toEqual({
      ok: false,
      text: "The World row cannot be cut: it is the tree. Cut the rows under it.",
    });
    expect(addRows(slice, undefined, "x World: Reading aloud", newId)).toEqual({
      ok: false,
      text: "Line 1 is the World row, which is the tree: cut the rows under it. To add to a tree there is, name the row to add under.",
    });
    expect(rowsOf(slice).filter((row) => row.parent === null && row.cut)).toEqual([]);
  });

  // The words a person typed, and the reason they gave, were nowhere after a rewording.
  it("keeps the captain's typed words and a replaced reason on the row, and reads them back", () => {
    const { slice } = tree();
    const typed = { ...byTitle(slice, "Idea tree"), title: "volunteers text it from the shelf" };
    slice.set(`${ROW_PREFIX}${typed.id}`, rowValue({ ...typed, mark: "said" }));
    setRow(slice, typed.id, { title: "Weekly SMS reminder" });
    setRow(slice, typed.id, { title: "Weekly text" });
    expect(byTitle(slice, "Weekly text").words).toEqual(["volunteers text it from the shelf"]);

    const need = byTitle(slice, "Every detail filled in from the ground up").id;
    // The old reason still stands inside the longer one, so nothing was replaced.
    setRow(slice, need, { source: "message of Dec 22: I forget half of it" });
    expect(rowOf(need, slice.get(`${ROW_PREFIX}${need}`))).not.toHaveProperty("words");
    setRow(slice, need, { source: "Detail matters" });
    expect(readTree(slice, need).text.split("\n").slice(0, 2)).toEqual([
      'Need: Every detail filled in from the ground up  [you · Detail matters]  #r4, added back 0 of 1 cut: 0%, before it was reworded: "you · message of Dec 22: I forget half of it"',
      '  Part: Weekly text  #r5, before it was reworded: "volunteers text it from the shelf"',
    ]);
  });

  // A row an older version wrote lost what a newer one had saved on it.
  it("writes a row back with the fields it does not know", () => {
    const { slice } = tree();
    const part = byTitle(slice, "Idea tree");
    slice.set(`${ROW_PREFIX}${part.id}`, { ...rowValue(part), color: "teal" });
    setRow(slice, part.id, { owner: "Ana" });
    expect(slice.get(`${ROW_PREFIX}${part.id}`)).toMatchObject({ owner: "Ana", color: "teal" });
  });

  // One bad row hid its whole branch, and a bad World row read as an empty tree.
  it("counts the rows no tree can show, and never calls a tree with saved rows empty", () => {
    const { slice } = tree();
    const damage = (id: string) =>
      slice.set(`${ROW_PREFIX}${id}`, {
        ...Object(slice.get(`${ROW_PREFIX}${id}`)),
        level: "theme",
      });
    damage("r5");
    expect(readTree(slice).text).toContain(
      "\n2 saved rows are in no tree, since a row cannot be read or the one above it is gone. They are kept: tell the captain, and add none of them again.",
    );
    damage("r1");
    expect(readTree(slice).text).toBe(
      "No idea tree can be read. 8 saved rows are in no tree, since a row cannot be read or the one above it is gone. They are kept: tell the captain, and add none of them again.",
    );
  });

  // docs/idea-tree.md, "What the first mate writes": read showed no option saved on a row, so the
  // first mate could neither check them nor say them again. The options are those a trial wrote.
  it("reads a row's options back, each by the key that picks it", () => {
    const { slice } = tree();
    const part = byTitle(slice, "Idea tree");
    setRow(slice, part.id, {
      options: ["Rosa looks it up at the door", "A sign says what can be fixed today"],
    });
    expect(readTree(slice, part.id).text.split("\n")).toEqual([
      'Part: Idea tree  #r5, options: 1 "Rosa looks it up at the door" + 2 "A sign says what can be fixed today"',
      "  Piece: One line a row  #r6",
    ]);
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
      "World: Anyone can build what they can explain  #r1, added back 0 of 1 cut: 0%",
      "  Secret: Most ideas die between steps  #r2, added back 0 of 1 cut: 0%",
      "    Who: Solo builders with a half-built product  #r3, added back 0 of 1 cut: 0%",
      "      Need: Every detail filled in from the ground up  [you · message of Dec 22]  #r4, added back 0 of 1 cut: 0%",
      "        Part: Idea tree  #r5",
      "          Piece: One line a row  #r6",
      "        x Part: Graph view  #r7",
      "      Need: Nothing merges without a yes  #r8, why: missing",
    ]);
  });

  // The guide proposes automating a branch only once its first four steps are done, which read never said.
  it("names the steps ticked on a branch and how much of what was cut in it came back", () => {
    const { slice, newId } = tree();
    const need = byTitle(slice, "Every detail filled in from the ground up");
    addRows(slice, need.id, "x Part: Step badges on every row\n+ Part: Add-back meter", newId);
    const steps = [true, true, true, true, false];
    slice.set(`${ROW_PREFIX}${need.id}`, rowValue({ ...need, steps }));
    const lines = readTree(slice, need.id).text.split("\n");
    expect(lines[0]).toBe(
      "Need: Every detail filled in from the ground up  [you · message of Dec 22]  #r4, steps done: question + delete + simplify + speed up, added back 1 of 3 cut: 33%",
    );
    expect(lines[1]).toBe("  Part: Idea tree  #r5");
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

  // A project added again has a new id, so its old tree read as no tree at all.
  it("finds the tree of a project that was removed and added again", () => {
    const { slice, newId } = tree();
    addRows(slice, undefined, BROWSER, newId, LOON);
    const again = { ...LOON, id: "p-loon-2", key: "LOON2" };
    const now = [{ ...LOON, archived: true }, CHUM, again];
    expect(readTree(slice, undefined, { projects: now, project: again }).text.split("\n")).toEqual([
      "Loon has no idea tree yet.",
      "Tree of a project that is gone: World: Browsing feels as calm as reading  #r9, project Loon",
      "If one of these is Loon's from before, give it back: action set with its row and project.",
      "If its tree is not among them, start it: action add with project and an outline whose first line is its World row.",
    ]);
    setRow(slice, "r9", { project: again });
    expect(readTree(slice, undefined, { projects: now, project: again }).text).toContain(
      "World: Browsing feels as calm as reading  #r9, project Loon",
    );
  });

  // Two windows can each start a tree for one project, and read named only the first.
  it("names a project's second tree when it reads the first", () => {
    const { slice, newId } = tree();
    addRows(slice, undefined, BROWSER, newId, LOON);
    const second = { ...byTitle(slice, "Browsing feels as calm as reading"), id: "w2", order: 9 };
    slice.set(`${ROW_PREFIX}w2`, rowValue({ ...second, title: "Typed on the phone" }));
    expect(readTree(slice, undefined, { projects, project: LOON }).text.split("\n").at(-1)).toBe(
      "Another tree: World: Typed on the phone  #w2, project Loon",
    );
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

// The approved plan's part: one key or one touch hands a Piece to the first mate as a task, and the
// row keeps the task's key.
describe("a Piece that becomes a task", () => {
  const PENNY = { id: "p-penny", key: "PENNY", name: "Penny", archived: false };

  /** The captain's own T key, as the card writes it. */
  const ask = (slice: StoreSlice, row: Row, asked: number) =>
    slice.set(`${ROW_PREFIX}${row.id}`, rowValue({ ...row, asked }));

  function watched(on = true) {
    const made = tree();
    setRow(made.slice, "r1", { project: PENNY });
    const told: PieceTaskWake[] = [];
    watchPieceAsks(made.store, { isOn: () => on, projects: () => [PENNY] }, (wake) =>
      told.push(wake),
    );
    return { ...made, told };
  }

  it("tells the first mate which Piece, whose project and the Need it serves with its reason", () => {
    const { slice, told } = watched();
    ask(slice, byTitle(slice, "One line a row"), 5_000);
    expect(told).toEqual([
      {
        facts: {
          kind: "idea-tree-piece",
          row: "r6",
          title: "One line a row",
          project: { key: "PENNY", name: "Penny" },
          need: {
            title: "Every detail filled in from the ground up",
            owner: "you",
            source: "message of Dec 22",
          },
        },
        once: "idea-tree-piece:r6:5000",
      },
    ]);
  });

  // docs/idea-tree.md, "From a Piece to a task": a limit is a Need of its own, so a Piece's task
  // would never hear of it.
  it("tells the first mate each limit on the Piece's branch, but not one that is cut or another Piece", () => {
    const { slice, newId, told } = watched();
    const limits = [
      "Need: Nothing to install  [you, for Marcus · Dec 25 message: he won't manage an app]",
      "Need: Works with no connection",
      "x Need: Works on a tablet",
    ].join("\n");
    addRows(slice, "r3", limits, newId);
    addRows(slice, "r5", "Piece: One key a row", newId);
    setRow(slice, "r5", { relies: ["r9", "r10", "r11"] });
    setRow(slice, "r6", { relies: ["r10", "r12"] });
    ask(slice, byTitle(slice, "One line a row"), 5_000);
    expect(told[0]?.facts.limits).toEqual([
      {
        title: "Nothing to install",
        owner: "you, for Marcus",
        source: "Dec 25 message: he won't manage an app",
      },
      { title: "Works with no connection" },
    ]);
  });

  it("names a later write of an asked row as the same ask, and a second ask as its own", () => {
    const { slice, told } = watched();
    ask(slice, byTitle(slice, "One line a row"), 5_000);
    review(slice, byTitle(slice, "One line a row"));
    ask(slice, byTitle(slice, "One line a row"), 9_000);
    expect(told.map((wake) => wake.once)).toEqual([
      "idea-tree-piece:r6:5000",
      "idea-tree-piece:r6:5000",
      "idea-tree-piece:r6:9000",
    ]);
  });

  it("tells nothing of any other write, or while the runbook is off", () => {
    const { slice, told } = watched();
    review(slice, byTitle(slice, "One line a row"));
    setRow(slice, "r6", { task: "PENNY-7" });
    expect(told).toEqual([]);
    const off = watched(false);
    ask(off.slice, byTitle(off.slice, "One line a row"), 5_000);
    expect(off.told).toEqual([]);
  });

  it("keeps the ask in what the first mate reads until the row has its task's key", () => {
    const { slice } = tree();
    const piece = byTitle(slice, "One line a row");
    review(slice, piece);
    ask(slice, byTitle(slice, "One line a row"), 5_000);
    expect(readTree(slice, "r5").text.split("\n")).toEqual([
      "Part: Idea tree  #r5",
      "  Piece: One line a row  #r6, reviewed, task asked for",
      "",
      'The captain asked for a task from Piece #r6, "One line a row". File it, then set its key on the row.',
    ]);
    expect(setRow(slice, "r6", { task: "PENNY-7" }).text).toBe("Row #r6 saved.");
    expect(readTree(slice, "r5").text.split("\n")).toEqual([
      "Part: Idea tree  #r5",
      "  Piece: One line a row  #r6, reviewed, task PENNY-7",
    ]);
    setRow(slice, "r6", { task: "" });
    expect(byTitle(slice, "One line a row")).not.toHaveProperty("task");
  });

  it("puts a task on a Piece alone", () => {
    const { slice } = tree();
    expect(setRow(slice, "r5", { task: "PENNY-7" })).toEqual({
      ok: false,
      text: "Only a Piece becomes a task, and this row is a Part: break it down to Pieces and set the task on one.",
    });
  });
});

// A press on a card that was out of date wrote its whole old row back.
describe("a press on a card that is out of date", () => {
  /** The card's side of the same store, as a panel's page reaches it. */
  const panelStore = (slice: StoreSlice) => ({
    get: async (key: string) => slice.get(key),
    set: async (key: string, value: Parameters<StoreSlice["set"]>[1]) => slice.set(key, value),
    delete: async (key: string) => slice.delete(key),
    list: async (prefix: string) => slice.list(prefix),
  });
  const press = (drawn: Row, after: Row) => {
    const changed = changedFields(drawn, after);
    if (!changed) throw new Error("The press changed nothing");
    return editAct({ row: drawn.id, ...changed });
  };

  it("saves only its own field, and leaves what the first mate wrote since", async () => {
    const { slice } = tree();
    const piece = { ...byTitle(slice, "One line a row"), asked: 5_000 };
    slice.set(`${ROW_PREFIX}${piece.id}`, rowValue(piece));
    setRow(slice, piece.id, { task: "PENNY-7", options: ["Two lines on a phone"] });
    const late = press(piece, { ...piece, review: "reviewed" });
    expect(await savePress(panelStore(slice), late)).toEqual({ kept: true, whole: true });
    const saved = byTitle(slice, "One line a row");
    expect(saved).toMatchObject({
      review: "reviewed",
      task: "PENNY-7",
      options: ["Two lines on a phone"],
    });
    expect(saved).not.toHaveProperty("asked");
  });

  it("changes nothing once another device changed the same field, and says so", async () => {
    const { slice } = tree();
    const part = byTitle(slice, "Idea tree");
    const store = panelStore(slice);
    await savePress(store, press(part, { ...part, steps: [true, false, false, false, false] }));
    const late = press(part, { ...part, steps: [false, true, false, false, false] });
    expect(await savePress(store, late)).toEqual({ kept: false, whole: false });
    expect(byTitle(slice, "Idea tree").steps).toEqual([true, false, false, false, false]);
  });

  it("answers a choice once: the first of Keep and Reverse stands", async () => {
    const { slice } = tree();
    const row = byTitle(slice, "Idea tree").id;
    const choice = { row, what: "One key a row", why: "Two writers never clash" };
    recordChoice(
      slice,
      { ...choice, undo: "easy", reach: "you", kind: "ordinary" },
      () => "c1",
      5_000,
    );
    const store = panelStore(slice);
    await savePress(store, answerAct("c1", "reversed", 7_000));
    expect((await savePress(store, answerAct("c1", "kept", 8_000))).kept).toBe(false);
    expect(choiceOf("c1", slice.get(`${CHOICE_PREFIX}c1`))?.state).toBe("reversed");
    expect(byTitle(slice, "Idea tree").review).toBe("changed");
  });

  it("takes back the press the card shows, and never one made since on another device", async () => {
    const { slice } = tree();
    const store = panelStore(slice);
    const part = byTitle(slice, "Idea tree");
    await savePress(store, press(part, { ...part, review: "reviewed" }));
    const drawn = (await readSaved(store)).presses.at(-1);
    const typed: Row = { ...part, id: "t1", title: "Typed on the phone", mark: "said" };
    await savePress(store, addAct(typed));
    expect((await savePress(store, undoAct(drawn))).kept).toBe(false);
    expect(byTitle(slice, "Typed on the phone").id).toBe("t1");
    const newest = (await readSaved(store)).presses.at(-1);
    expect((await savePress(store, undoAct(newest))).kept).toBe(true);
    expect((await savePress(store, undoAct(drawn))).kept).toBe(true);
    expect(rowsOf(slice)).toHaveLength(8);
    expect(byTitle(slice, "Idea tree").review).toBe("unreviewed");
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
    const easy = { ...input, what: "The rail row shows the World title", undo: "easy" } as const;
    recordChoice(slice, { ...easy, row, kind: "ordinary" }, () => "c1", 5_000);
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

  // PENN-37's fault 4: read gave only a count, so the first mate could put one choice to the captain twice.
  it("lists each choice on the rows it reads, with its task and the captain's answer", () => {
    const { slice } = tree();
    const row = byTitle(slice, "Idea tree").id;
    const cut = byTitle(slice, "Graph view").id;
    const record = (id: string, on: string, what: string, at: number, task?: string) =>
      recordChoice(
        slice,
        { ...input, row: on, what, kind: "ordinary", ...(task ? { task } : {}) },
        () => id,
        at,
      );
    // The captain's own K and R keys, as the card writes them.
    const answer = (id: string, state: "kept" | "reversed") => {
      const saved = choiceOf(id, slice.get(`${CHOICE_PREFIX}${id}`));
      if (!saved) throw new Error(`no choice ${id}`);
      slice.set(`${CHOICE_PREFIX}${id}`, choiceValue({ ...saved, state, answeredAt: 9_000 }));
    };
    record("c4", row, "One key a row", 1_000, "PEN-12");
    record("c3", row, "Titles hold 120 characters", 2_000, "PEN-13");
    record("c2", row, "Rows wrap on a phone", 3_000);
    record("c1", cut, "Graph drawn with a library", 4_000, "PEN-14");
    answer("c4", "kept");
    answer("c3", "reversed");
    markUndone(slice, "c3");
    const kept = `Choice c4 on row #${row}, made in task PEN-12: "One key a row". The captain kept it.`;
    const undone = `Choice c3 on row #${row}, made in task PEN-13: "Titles hold 120 characters". The captain reversed it, and it is undone.`;
    const waits = `Choice c2 on row #${row}: "Rows wrap on a phone". It waits for the captain's triage.`;
    const count = "2 choices wait for the captain's triage.";
    const notes = (from?: string) => readTree(slice, from).text.split("\n\n")[1]?.split("\n");
    expect(notes()).toEqual([
      count,
      kept,
      undone,
      waits,
      `Choice c1 on row #${cut}, made in task PEN-14: "Graph drawn with a library". It waits for the captain's triage.`,
    ]);
    expect(notes(row)).toEqual([count, kept, undone, waits]);
  });

  it("refuses a choice its row already has, saying what became of it, and takes it on another row", () => {
    const { slice, newId } = tree();
    const row = byTitle(slice, "Idea tree").id;
    const choice = { ...input, row, kind: "ordinary", task: "PEN-12" } as const;
    recordChoice(slice, choice, () => "c1", 5_000);
    expect(
      recordChoice(slice, { ...choice, what: ` ${input.what} `, task: "PEN-20" }, newId, 6_000),
    ).toEqual({
      ok: false,
      text: `Row #${row} has that choice already: choice c1, made in task PEN-12. It waits for the captain's triage.`,
    });
    const saved = choiceOf("c1", slice.get(`${CHOICE_PREFIX}c1`));
    if (!saved) throw new Error("the choice was not saved");
    slice.set(`${CHOICE_PREFIX}c1`, choiceValue({ ...saved, state: "kept", answeredAt: 7_000 }));
    expect(recordChoice(slice, choice, newId, 8_000)).toEqual({
      ok: false,
      text: `Row #${row} has that choice already: choice c1, made in task PEN-12. The captain kept it.`,
    });
    expect(slice.list(CHOICE_PREFIX)).toHaveLength(1);
    const other = byTitle(slice, "One line a row").id;
    expect(recordChoice(slice, { ...choice, row: other }, newId, 9_000).ok).toBe(true);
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

  /** The search has tests of its own (vault.test.ts). */
  const NO_SEARCH = { find: async () => ({ ok: true, text: "" }), forget: () => {} };

  function tool(on: boolean) {
    const store = new PersonalStore(openInMemoryDatabase(), () => 1_000);
    const wrote: string[] = [];
    const bound = createIdeaTreeTool({
      ...ideaTreeDelegate(
        store,
        { isOn: () => on, panels: () => [] },
        {
          projects: { list: () => PROJECTS },
          // As the task record finds a key: whatever case it is typed in.
          byKey: (key) => (key.toUpperCase() === "LOON-7" ? { key: "LOON-7" } : undefined),
        },
        NO_SEARCH,
      ),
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
      "set needs something to change in fields: title, owner, source, options, cut, project, task or relies.",
    );
    expect(await run({ action: "undone" })).toBe("fields.choice is required (text).");
    expect(await run({ fields: { row: top } })).toBe(
      "action is one of read, find, add, set, choice or undone.",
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

  // docs/idea-tree.md, "From a Piece to a task": a row's key is one the task record has.
  it("sets a task by the key the task record has, and refuses one it does not", async () => {
    const { store, run } = tool(true);
    const outline = [
      "World: Browsing feels as calm as reading",
      "  Secret: Tabs pile up unread",
      "    Who: People with forty tabs open",
      "      Need: Find the one tab again  [Ana · Dec 20 call: I just open it twice]",
      "        Part: Tab search",
      "          Piece: Match on the page's words",
    ].join("\n");
    await run({ action: "add", fields: { outline } });
    const piece = store
      .list(IDEA_TREE_PANEL, ROW_PREFIX)
      .map((entry) => rowOf(entry.key.slice(ROW_PREFIX.length), entry.value))
      .find((row) => row?.level === "piece")?.id;
    const saved = () => rowOf("piece", store.get(IDEA_TREE_PANEL, `${ROW_PREFIX}${piece}`));
    expect(await run({ action: "set", fields: { row: piece, task: "LOON-8" } })).toBe(
      "No task has the key LOON-8. File the task first.",
    );
    expect(saved()).not.toHaveProperty("task");
    await run({ action: "set", fields: { row: piece, task: "loon-7" } });
    expect(saved()?.task).toBe("LOON-7");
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
