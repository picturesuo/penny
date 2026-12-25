import { describe, expect, it } from "vitest";
import {
  addedPress,
  type Choice,
  canBecomeTask,
  changedFields,
  changesWith,
  cutToggled,
  lastAnswered,
  leavesOf,
  meterOf,
  nextChoice,
  type Press,
  pathTo,
  pressesOf,
  type Row,
  ranked,
  restoredRow,
  reversedRow,
  slotsOf,
  stepsAfterPress,
  takeBack,
  taskStateOf,
  treeOf,
  uncutFrom,
  visible,
  whyMissing,
  worldOf,
} from "../../resources/runbooks/penny-tree/panel/model";

/**
 * The idea tree's rules, each from the approved design's builder list
 * (docs/idea-tree.md, "The card") or the maintainer's answers it was built
 * from. The fixture is a cut of Penny's own tree.
 */
const row = (id: string, parent: string | null, order: number, more: Partial<Row> = {}): Row => ({
  id,
  parent,
  order,
  level: "part",
  title: id,
  review: "unreviewed",
  ...more,
});

const rows: Row[] = [
  row("world", null, 0, { level: "world", title: "Anyone can build what they can explain" }),
  row("secret", "world", 0, { level: "secret", title: "Most ideas die between steps" }),
  row("who", "secret", 0, { level: "who", title: "Solo builders with a half-built product" }),
  row("need", "who", 0, { level: "need", title: "Every detail filled in from the ground up" }),
  row("tree", "need", 0, { title: "Idea tree" }),
  row("graph", "need", 1, { title: "Graph view", cut: "cut" }),
  row("graph-zoom", "graph", 0, { level: "piece", title: "Zoom and pan", cut: "cut" }),
  row("badges", "need", 2, { title: "Step badges on every row", cut: "cut" }),
  row("meter", "need", 3, { title: "Add-back meter", cut: "back" }),
];
const tree = treeOf(rows, "world");

const choice = (id: string, undo: Choice["undo"], reach: Choice["reach"], at: number): Choice => ({
  id,
  row: "tree",
  what: id,
  why: "it was the smaller change",
  undo,
  reach,
  at,
});

describe("the idea tree's rules", () => {
  // The approved plan's part: a Piece's row says whether its task waits, runs or is done.
  it.each([
    ["open", null, "waits"],
    ["active", "starting", "runs"],
    ["active", "running", "runs"],
    ["active", "idle", "waits"],
    ["active", "interrupted", "waits"],
    ["done", null, "done"],
    ["dropped", null, "dropped"],
  ] as const)("says a task that is %s with activity %s %s", (status, activity, says) => {
    expect(taskStateOf({ status, activity })).toBe(says);
  });

  // A Piece whose task was dropped could never ask for another.
  it("lets a Piece ask again once its task was dropped, and only then", () => {
    const filed = row("piece", "tree", 0, { level: "piece", task: "PENN-12" });
    expect(canBecomeTask(filed)).toBe(false);
    expect(canBecomeTask(filed, "waits")).toBe(false);
    expect(canBecomeTask(filed, "dropped")).toBe(true);
    expect(canBecomeTask({ ...filed, cut: "cut" }, "dropped")).toBe(false);
  });

  // STRATEGY.md: work is triaged by what is hardest to undo and affects the most people first.
  it("ranks choices hardest to undo first, then by how many people they reach, then oldest", () => {
    const order = ranked([
      choice("easy-everyone", "easy", "everyone", 1),
      choice("hard-you", "hard", "you", 5),
      choice("medium-everyone", "medium", "everyone", 3),
      choice("hard-everyone-late", "hard", "everyone", 9),
      choice("hard-everyone-early", "hard", "everyone", 2),
      choice("hard-contributors", "hard", "contributors", 4),
    ]).map((entry) => entry.id);
    expect(order).toEqual([
      "hard-everyone-early",
      "hard-everyone-late",
      "hard-contributors",
      "hard-you",
      "medium-everyone",
      "easy-everyone",
    ]);
  });

  it("leaves a kept or reversed choice out of the triage order", () => {
    const kept: Choice = { ...choice("kept", "hard", "everyone", 1), state: "kept" };
    const reversed: Choice = { ...choice("reversed", "hard", "everyone", 2), state: "reversed" };
    const waiting = choice("waiting", "easy", "you", 3);
    expect(ranked([kept, reversed, waiting]).map((entry) => entry.id)).toEqual(["waiting"]);
  });

  // docs/idea-tree.md, "Keys": N goes to the next card.
  it("steps to the next card in rank order and round again from the first", () => {
    const order = ranked([choice("a", "hard", "you", 1), choice("b", "easy", "you", 2)]);
    expect(nextChoice(order, null)?.id).toBe("a");
    expect(nextChoice(order, "a")?.id).toBe("b");
    expect(nextChoice(order, "b")?.id).toBe("a");
    expect(nextChoice([], null)).toBeNull();
  });

  // STRATEGY.md: only Automate is locked, until steps 1 to 4 are done on that branch.
  it("opens Automate only once the four steps before it are done, in any order", () => {
    let steps = [false, false, false, false, false];
    steps = stepsAfterPress(steps, 4);
    expect(steps).toEqual([false, false, false, false, false]);
    for (const index of [2, 0, 3]) steps = stepsAfterPress(steps, index);
    expect(steps).toEqual([true, false, true, true, false]);
    expect(stepsAfterPress(steps, 4)[4]).toBe(false);
    steps = stepsAfterPress(stepsAfterPress(steps, 1), 4);
    expect(steps).toEqual([true, true, true, true, true]);
  });

  it("takes Automate back when one of the four steps before it is undone", () => {
    expect(stepsAfterPress([true, true, true, true, true], 1)).toEqual([
      true,
      false,
      true,
      true,
      false,
    ]);
  });

  // STRATEGY.md: under 10% of the cut parts added back, Penny warns; the count is the focused branch's own.
  it("counts the add-back meter inside the focused branch alone", () => {
    expect(meterOf(tree, "need")).toEqual({ cut: 4, back: 1, percent: 25, warn: false });
    expect(meterOf(tree, "graph")).toEqual({ cut: 2, back: 0, percent: 0, warn: true });
    expect(meterOf(tree, "tree")).toEqual({ cut: 0, back: 0, percent: 0, warn: false });
  });

  it("warns under 10% added back and stops warning at 10%", () => {
    const branch = (back: number): Row[] => [
      row("top", null, 0, { level: "world" }),
      ...Array.from({ length: 10 }, (_, index) =>
        row(`part-${index}`, "top", index, { cut: index < back ? "back" : "cut" }),
      ),
      ...Array.from({ length: 10 }, (_, index) =>
        row(`more-${index}`, "top", 10 + index, { cut: "cut" }),
      ),
    ];
    expect(meterOf(treeOf(branch(1), "top"), "top")).toEqual({
      cut: 20,
      back: 1,
      percent: 5,
      warn: true,
    });
    expect(meterOf(treeOf(branch(2), "top"), "top")).toEqual({
      cut: 20,
      back: 2,
      percent: 10,
      warn: false,
    });
    // 2 of 21 is 9.5%: still under 10%, so it warns and never reads as a rounded-up 10%.
    const oneMore = [...branch(2), row("extra", "top", 20, { cut: "cut" })];
    expect(meterOf(treeOf(oneMore, "top"), "top")).toEqual({
      cut: 21,
      back: 2,
      percent: 9,
      warn: true,
    });
  });

  // docs/idea-tree.md, "Keys": a cut row stays in the tree, and D cuts a row or adds it back.
  it("cuts a row, adds a cut row back, and cuts an added-back row again", () => {
    const part = row("tree", "need", 0);
    const cut = cutToggled(part);
    expect(cut.cut).toBe("cut");
    const back = cutToggled(cut);
    expect(back.cut).toBe("back");
    expect(cutToggled(back).cut).toBe("cut");
  });

  it("keeps a cut row in the branch, closed over its own rows until it is opened", () => {
    const shown = visible(treeOf(rows, "world"), "need", new Set());
    expect(shown.map((line) => line.row.id)).toEqual(["tree", "graph", "badges", "meter"]);
    const opened = visible(treeOf(rows, "world"), "need", new Set(["graph"]));
    expect(opened.map((line) => `${line.depth}:${line.row.id}`)).toEqual([
      "0:tree",
      "0:graph",
      "1:graph-zoom",
      "0:badges",
      "0:meter",
    ]);
  });

  // docs/idea-tree.md, "The tree": a need without a reason reads "why: missing".
  it("reads a need with no source as missing its reason, and no other level", () => {
    expect(whyMissing(row("n", "who", 0, { level: "need" }))).toBe(true);
    expect(whyMissing(row("n", "who", 0, { level: "need", source: "message of Dec 22" }))).toBe(
      false,
    );
    expect(whyMissing(row("p", "n", 0, { level: "part" }))).toBe(false);
  });

  // docs/idea-tree.md, "Choice cards": Reverse turns the row yellow.
  it("turns a row yellow on Reverse and gives it its color back on Undo", () => {
    const reviewed = row("tree", "need", 0, { review: "reviewed" });
    const yellow = reversedRow(reviewed);
    expect(yellow.review).toBe("changed");
    expect(restoredRow(yellow)).toEqual(reviewed);
  });

  it("takes back the newest answer, and never a reversal the crew already undid", () => {
    const kept: Choice = { ...choice("kept", "easy", "you", 1), state: "kept", answeredAt: 10 };
    const reversed: Choice = {
      ...choice("reversed", "easy", "you", 2),
      state: "reversed",
      answeredAt: 20,
    };
    expect(lastAnswered([kept, reversed])?.id).toBe("reversed");
    expect(lastAnswered([kept, { ...reversed, undone: true }])?.id).toBe("kept");
    expect(lastAnswered([choice("waiting", "easy", "you", 3)])).toBeNull();
  });

  // docs/idea-tree.md, "Keys": a typed idea under a cut row was read by nobody.
  it("finds the nearest row above that no cut row holds", () => {
    const nested = treeOf(
      [...rows, row("graph-pan", "graph-zoom", 0, { level: "piece" })],
      "world",
    );
    expect(uncutFrom(nested, "graph-pan")?.id).toBe("need");
    expect(uncutFrom(nested, "graph")?.id).toBe("need");
    expect(uncutFrom(nested, "meter")?.id).toBe("meter");
  });

  // docs/idea-tree.md, "Taking back a press": U takes back the last press, whatever it was.
  describe("taking back the last press", () => {
    const pressOn = (before: Row, after: Row, more: Partial<Press> = {}): Press => {
      const changed = changedFields(before, after);
      if (!changed) throw new Error("The press changed nothing");
      return { row: before.id, ...changed, ...more };
    };
    const withRow = (changed: Row) =>
      treeOf(
        rows.map((entry) => (entry.id === changed.id ? changed : entry)),
        "world",
      );
    const part = row("tree", "need", 0, { title: "Idea tree" });

    it("puts back what the press changed and leaves what the first mate changed since", () => {
      const cut = cutToggled(part);
      const sourced: Row = { ...cut, source: "message of Dec 22" };
      expect(takeBack(withRow(sourced), [], [pressOn(part, cut)])?.row).toEqual({
        ...part,
        source: "message of Dec 22",
      });
    });

    it("leaves a review alone once the row was reworded, and takes back no older press in its place", () => {
      const reviewed: Row = { ...part, review: "reviewed" };
      const older = pressOn(row("meter", "need", 3), row("meter", "need", 3, { cut: "back" }));
      const reworded: Row = { ...part, title: "A tree of ideas" };
      expect(takeBack(withRow(reworded), [], [older, pressOn(part, reviewed)])).toBeNull();
    });

    it("takes an added row away until something hangs on it", () => {
      const added = addedPress(part);
      expect(takeBack(withRow(part), [], [added])?.gone).toEqual(part);
      expect(takeBack(withRow(part), [choice("on-it", "easy", "you", 1)], [added])).toBeNull();
      const broken = treeOf(
        [...withRow(part).byId.values(), row("piece", "tree", 0, { level: "piece" })],
        "world",
      );
      expect(takeBack(broken, [], [added])).toBeNull();
    });

    it.each<[string, Partial<Row>]>([
      ["a new title", { title: "A tree of ideas" }],
      ["an owner", { owner: "Dana" }],
      ["a source", { source: "message of Dec 22" }],
      ["options", { options: ["Draw it as a graph"] }],
      ["a cut", { cut: "cut" }],
      ["a task", { task: "PENN-12" }],
    ])("leaves an added row alone once it has %s, and takes back no older press", (_, since) => {
      const typed = row("typed", "need", 9, { level: "piece", mark: "said" });
      const older = pressOn(part, { ...part, review: "reviewed" });
      const presses = [older, addedPress(typed)];
      const holding = (now: Row) =>
        treeOf([...withRow({ ...part, review: "reviewed" }).byId.values(), now], "world");
      expect(takeBack(holding(typed), [], presses)?.gone).toEqual(typed);
      expect(takeBack(holding({ ...typed, ...since }), [], presses)).toBeNull();
    });

    it("gives a reversed choice and its row back, and never once the crew undid it", () => {
      const waiting = choice("graph-library", "easy", "you", 1);
      const answer: Choice = { ...waiting, state: "reversed", answeredAt: 20 };
      const yellow = reversedRow(part);
      const press = pressOn(part, yellow, { choice: waiting.id });
      expect(takeBack(withRow(yellow), [answer], [press])).toEqual({
        row: part,
        gone: null,
        choice: waiting,
      });
      expect(takeBack(withRow(yellow), [{ ...answer, undone: true }], [press])).toBeNull();
    });

    it("takes back the newest answer of a tree saved before its presses were", () => {
      const waiting = choice("graph-library", "easy", "you", 1);
      const answer: Choice = { ...waiting, state: "reversed", answeredAt: 20 };
      expect(takeBack(withRow(reversedRow(part)), [answer], [])).toEqual({
        row: part,
        gone: null,
        choice: waiting,
      });
    });

    it("reads its presses back as saved and leaves a damaged one out", () => {
      const press = pressOn(part, cutToggled(part), { open: false });
      expect(pressesOf([press, { row: "tree" }, "cut"])).toEqual([press]);
      expect(pressesOf(undefined)).toEqual([]);
    });
  });

  // docs/idea-tree.md, "The trees": the list stands in the board's order and offers what has no tree yet.
  it("lists each project's tree, then the ones with none, then where a new one can start", () => {
    const project = (id: string, archived = false) => ({ id, name: id, archived });
    const world = (id: string, order: number, owner?: string) =>
      row(id, null, order, { level: "world", ...(owner ? { project: owner } : {}) });
    const trees = treeOf(
      [
        world("loose", 0),
        world("chum-world", 1, "chum"),
        world("gone-world", 2, "gone"),
        world("loon-world", 3, "loon"),
        row("loon-secret", "loon-world", 0, { level: "secret" }),
      ],
      "loose",
    );
    const slots = slotsOf(trees, [
      project("loon"),
      project("chum"),
      project("site"),
      project("old", true),
    ]);
    expect(slots.map((slot) => [slot.project?.name, slot.world?.id])).toEqual([
      ["loon", "loon-world"],
      ["chum", "chum-world"],
      [undefined, "loose"],
      [undefined, "gone-world"],
      ["site", undefined],
      [undefined, undefined],
    ]);
    expect(worldOf(trees, "loon-secret")?.id).toBe("loon-world");
    expect(trees.top?.id).toBe("loose");
  });

  it("leaves out a row whose parent is gone", () => {
    const orphaned = treeOf([...rows, row("lost", "no-such-row", 0)], "world");
    expect(orphaned.byId.has("lost")).toBe(false);
    expect(orphaned.byId.size).toBe(rows.length);
  });
});

// The plan's "What drives what": a leaf names the ones it relies on, so a change can show what else moves.
describe("what changes with a leaf", () => {
  const titled = (among: Row[], id: string) =>
    changesWith(treeOf(among, "world"), id).map(({ id }) => id);

  it("is each leaf that relies on it, on a row above it, or on a leaf that changes with it", () => {
    const board = row("board", "need", 4);
    const drag = row("drag", "board", 0, { level: "piece" });
    const print = row("print", "need", 5, { relies: ["board"] });
    const page = row("page", "print", 0, { level: "piece" });
    const mail = row("mail", "need", 6, { relies: ["page"] });
    const gone = row("gone", "need", 7, { relies: ["drag"], cut: "cut" });
    expect(titled([...rows, board, drag, print, page, mail, gone], "drag")).toEqual([
      "page",
      "mail",
    ]);
  });

  /**
   * The rule: what changes with a leaf is every other leaf that reaches it
   * through what leaves rely on, each once, and never the leaf itself,
   * whatever loops the rows name. Checked against that relation worked out
   * over every pair of leaves.
   */
  it("holds for any tree, with loops, cut rows and rows that rely on a whole branch", () => {
    let state = 611;
    const random = (below: number) => {
      state = (Math.imul(state, 1_103_515_245) + 12_345) & 0x7fffffff;
      return (state >>> 8) % below;
    };
    for (let at = 0; at < 3_000; at++) {
      const size = 3 + random(10);
      const made: Row[] = [row("world", null, 0, { level: "world" })];
      for (let index = 1; index < size; index++) {
        const relies = Array.from({ length: random(3) }, () => `n${1 + random(size)}`);
        made.push(
          row(`n${index}`, made[random(made.length)]?.id ?? "world", index, {
            ...(relies.length > 0 ? { relies } : {}),
            ...(random(6) === 0 ? { cut: "cut" } : {}),
          }),
        );
      }
      const grown = treeOf(made, "world");
      const leaves = leavesOf(grown, "world").map(({ id }) => id);
      const reaches = new Set<string>();
      for (const from of leaves)
        for (const on of leaves) {
          const above = new Set(pathTo(grown, on).map(({ id }) => id));
          const named = pathTo(grown, from).flatMap(({ relies }) => relies ?? []);
          if (named.some((id) => above.has(id))) reaches.add(`${from}>${on}`);
        }
      for (const by of leaves)
        for (const from of leaves)
          for (const on of leaves)
            if (reaches.has(`${from}>${by}`) && reaches.has(`${by}>${on}`))
              reaches.add(`${from}>${on}`);
      for (const leaf of leaves)
        expect(titled(made, leaf).sort(), `case ${at}, ${leaf}`).toEqual(
          leaves.filter((from) => from !== leaf && reaches.has(`${from}>${leaf}`)).sort(),
        );
    }
  });
});
