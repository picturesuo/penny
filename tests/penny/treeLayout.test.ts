import { expect, it } from "vitest";
import { LEAVES_MAX, layoutOf, SIDE, spotOf, stepFrom } from "../../penny/tree/layout";
import { LEVELS, type Level, leavesOf, type Row, treeOf } from "../../penny/tree/model";

const SEED = 62;
const TREES = 400;

/** Repeatable numbers from 0 to 1. */
function dice(seed: number): () => number {
  let at = seed;
  return () => {
    at = (at * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return at / 4_294_967_296;
  };
}

/**
 * A tree as the first mate and a person make them: one World, Secret and Who
 * or a few, up to seven rows under each row, pieces broken into pieces, some
 * rows cut and some added back. `rows` keeps what the test itself counts from.
 */
function grown(roll: () => number): Row[] {
  const rows: Row[] = [];
  const large = roll() < 0.3;
  const most = large ? 7 : 1 + Math.floor(roll() * 7);
  const cutting = roll() * 0.3;
  const size = large ? 600 : 120;
  const add = (parent: string | null, level: Level, order: number, depth: number) => {
    if (rows.length >= size) return;
    const id = `r${rows.length}`;
    rows.push({
      id,
      parent,
      order,
      level,
      title: `Row ${id}`,
      review: "unreviewed",
      ...(parent && roll() < cutting ? { cut: roll() < 0.7 ? "cut" : "back" } : {}),
    });
    const at = LEVELS.indexOf(level);
    const next = (
      roll() < 0.1 ? LEVELS[Math.min(at + 2, 5)] : LEVELS[Math.min(at + 1, 5)]
    ) as Level;
    const kids =
      at < 3 ? 1 + Math.floor(roll() * 3) : Math.floor(roll() * (most + 1)) + (large ? 1 : 0);
    if (depth < 8 && !(level === "piece" && roll() < 0.7))
      for (let kid = 0; kid < kids; kid++) add(id, next, kid, depth + 1);
  };
  add(null, "world", 0, 0);
  return rows;
}

/** The leaves counted without the code under test: rows no cut stands over, with no such row under them. */
function standing(rows: readonly Row[], focus: string): string[] {
  const parent = new Map(rows.map((row) => [row.id, row.parent]));
  const cut = new Set(rows.filter((row) => row.cut === "cut").map((row) => row.id));
  const above = (id: string) => {
    const line: string[] = [];
    for (let at: string | null = id; at; at = parent.get(at) ?? null) line.push(at);
    return line;
  };
  const live = rows.filter((row) => !above(row.id).some((id) => cut.has(id)));
  const holds = new Set(live.map((row) => row.parent));
  return live
    .filter((row) => !holds.has(row.id) && row.id !== focus && above(row.id).includes(focus))
    .map((row) => row.id);
}

/** docs/idea-tree.md, "The window": the whole tree is in view, and the count never leaves a leaf out. */
it("draws every uncut leaf once or counts it in one dot, whatever the tree and the row in focus", () => {
  const roll = dice(SEED);
  let folds = 0;
  for (let made = 0; made < TREES; made++) {
    const rows = grown(roll);
    const tree = treeOf(rows, null);
    const focus =
      made % 3 === 0 ? tree.byId.get(rows[Math.floor(roll() * rows.length)]?.id ?? "") : tree.top;
    if (!focus || leavesOf(tree, focus.id).length === 0) continue;
    const layout = layoutOf(tree, focus);
    const leaves = standing(rows, focus.id);
    const dots = layout.spots.filter((spot) => spot.count > 0);

    expect(layout.leaves).toBe(leaves.length);
    const held = new Map<string, number>();
    for (const leaf of leaves) {
      const dot = spotOf(tree, layout, leaf);
      if (!dot || dot.count === 0) throw new Error(`Tree ${made} draws no dot for ${leaf}`);
      held.set(dot.row.id, (held.get(dot.row.id) ?? 0) + 1);
    }
    expect(new Map(dots.map((dot) => [dot.row.id, dot.count]))).toEqual(held);
    expect(new Set(layout.spots.map((spot) => spot.row.id)).size).toBe(layout.spots.length);
    if (leaves.length <= LEAVES_MAX)
      expect(dots.map((dot) => dot.count)).toEqual(leaves.map(() => 1));
    else folds += 1;

    const outside = layout.spots.filter(
      ({ x, y, size }) => Math.min(x, y) - size <= 0 || Math.max(x, y) + size >= SIDE,
    );
    expect(outside).toEqual([]);
    for (const [index, one] of dots.entries())
      for (const other of dots.slice(index + 1))
        if (Math.hypot(one.x - other.x, one.y - other.y) < one.size + other.size - 0.01)
          throw new Error(`Tree ${made} draws ${one.row.id} over ${other.row.id}`);
  }
  expect(folds).toBeGreaterThan(20);
});

/** docs/keyboard.md: every row drawn can be reached with the arrows. */
it("reaches every row drawn with the arrow keys alone", () => {
  const roll = dice(SEED + 1);
  for (let made = 0; made < 100; made++) {
    const tree = treeOf(grown(roll), null);
    const layout = layoutOf(tree, tree.top);
    const start = stepFrom(layout, null, "ArrowUp");
    const seen = new Set(start ? [start.row.id] : []);
    const line = [...seen];
    for (let id = line.pop(); id; id = line.pop())
      for (const key of ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"] as const) {
        const next = stepFrom(layout, id, key)?.row.id;
        if (!next || seen.has(next)) continue;
        seen.add(next);
        line.push(next);
      }
    expect(seen.size).toBe(layout.spots.length);
  }
});
