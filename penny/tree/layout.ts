import { leavesOf, type Row, type Tree } from "./model";

/**
 * Where the idea tree's window draws each row (docs/idea-tree.md, "The
 * window"): the rows every leaf shares stand up the trunk, the rest fan out
 * over it with the leaves on the rim. Every uncut leaf under the row in focus
 * is drawn as its own dot, or counted in exactly one dot once there are more
 * than `LEAVES_MAX`, so the counts of the dots always add up to the leaves.
 */

/** The side of the square everything is drawn in. */
export const SIDE = 640;
/** Past this many leaves each part draws as one dot. */
export const LEAVES_MAX = 150;

const MIDDLE = 320;
/** The height of the row where the tree fans out, and of the foot of the trunk. */
const FORK = 292;
const FOOT = 600;
/** The rim, which leaves room outside it for the branches' names. */
const RIM = 215;
/** Where a branch's name starts, clear of the largest dot on the rim. */
const NAMES_AT = RIM + 14;
/** How far out each step of an ordinary tree's inner rows stands, as a part of the rim. */
const REACH = [0, 0.34, 0.61, 0.82, 0.9];
const WIDTHS = [9, 5.5, 3, 1.8, 1.4];
/** The fan opens at the foot, where the trunk stands: from 118 degrees round to 62. */
const START = 118;
const SWEEP = 304;

export type Spot = {
  row: Row;
  x: number;
  y: number;
  /** Steps from the fork; the rows up the trunk are 0. */
  depth: number;
  /** The leaves this dot stands for; 0 on a row that is no dot. */
  count: number;
  /** The radius of its dot; 0 on a row that is no dot. */
  size: number;
  parent: string | null;
};

export type Twig = { id: string; path: string; width: number; depth: number };

/** A branch off the fork, named outside the rim: `x` and `y` are where its words touch, `out` which way they run from there. */
export type Name = { row: Row; x: number; y: number; out: { x: number; y: number } };

export type Layout = {
  /** Top down, each row before the rows under it. */
  spots: readonly Spot[];
  twigs: readonly Twig[];
  names: readonly Name[];
  leaves: number;
  /** Each part draws as one dot. */
  folded: boolean;
};

export const NO_LAYOUT: Layout = { spots: [], twigs: [], names: [], leaves: 0, folded: false };

const uncut = (tree: Tree, id: string) => tree.kids(id).filter((kid) => kid.cut !== "cut");

/** The rows from the one in focus up to where the tree first divides. */
function trunkOf(tree: Tree, focus: Row): Row[] {
  const trunk = [focus];
  for (let kids = uncut(tree, focus.id); kids.length === 1; ) {
    const only = kids[0] as Row;
    kids = uncut(tree, only.id);
    // A lone leaf stands on the rim, not on the trunk.
    if (kids.length === 0) break;
    trunk.push(only);
  }
  return trunk;
}

/** The row that stands for `leaf` in a tree too large to draw whole: its Part, or the branch where there is none. */
function partOf(below: readonly Row[]): Row {
  const part = below.find((row) => row.level === "part");
  if (part) return part;
  const pieces = below[0]?.level === "piece";
  return (pieces ? below[0] : below.at(-1)) as Row;
}

export function layoutOf(tree: Tree, focus: Row | null): Layout {
  if (!focus) return NO_LAYOUT;
  const trunk = trunkOf(tree, focus);
  const fork = trunk.at(-1) as Row;
  const all = leavesOf(tree, focus.id).filter((leaf) => leaf.id !== focus.id);

  const below = new Map<string, Row[]>();
  const walk = (parent: Row, path: readonly Row[]) => {
    for (const kid of uncut(tree, parent.id)) {
      below.set(kid.id, [...path, kid]);
      walk(kid, [...path, kid]);
    }
  };
  walk(fork, []);
  const pathOf = (id: string) => below.get(id) ?? [];

  const folded = all.length > LEAVES_MAX;
  const byPart = all.map((leaf) => partOf(pathOf(leaf.id)));
  const branches = all.map((leaf) => pathOf(leaf.id)[0] as Row);
  const crowded = new Set(byPart).size > LEAVES_MAX;
  const stands = !folded ? all : crowded ? branches : byPart;
  const counts = new Map<string, number>();
  for (const row of stands) counts.set(row.id, (counts.get(row.id) ?? 0) + 1);
  const dots = [...new Set(stands)];

  const deep = (row: Row) => pathOf(row.id).length;
  const deepest = Math.max(1, ...dots.map(deep));
  const reach = (depth: number) =>
    RIM *
    (deepest < REACH.length
      ? (REACH[depth] ?? 0)
      : depth === 0
        ? 0
        : 0.34 + (0.56 * (depth - 1)) / (deepest - 1));

  const forks = new Set(dots.map((dot) => pathOf(dot.id)[0]?.id)).size;
  const places = Math.max(2, dots.length + forks);
  const room = (2 * Math.PI * RIM * (SWEEP / 360)) / (places - 1);
  const at = new Map<string, { turn: number; far: number }>();
  let place = 0;
  let branch: string | undefined;
  for (const [index, dot] of dots.entries()) {
    const own = pathOf(dot.id)[0]?.id;
    if (branch !== undefined && own !== branch) place += 1;
    branch = own;
    const depth = deep(dot);
    // Dots side by side stand at two distances, so a full rim still reads as single leaves.
    const far =
      depth === deepest
        ? RIM - (deepest < 3 ? (index % 2) * 18 : 0)
        : Math.max(RIM * (0.84 + (index % 2) * 0.07), reach(depth - 1) + RIM * 0.05);
    at.set(dot.id, {
      turn: ((START + ((place + 0.5) * SWEEP) / (places - 1)) * Math.PI) / 180,
      far,
    });
    place += 1;
  }

  const spots: Spot[] = [];
  const twigs: Twig[] = [];
  const step = trunk.length > 1 ? (FOOT - 40 - FORK) / (trunk.length - 1) : 0;
  for (const [index, row] of trunk.entries()) {
    spots.push({
      row,
      x: MIDDLE,
      y: FORK + (trunk.length - 1 - index) * step,
      depth: 0,
      count: 0,
      size: 0,
      parent: trunk[index - 1]?.id ?? null,
    });
  }
  twigs.push({
    id: fork.id,
    path: `M${MIDDLE} ${FOOT}C${MIDDLE + 4} ${FOOT - 100} ${MIDDLE - 4} ${FORK + 108} ${MIDDLE} ${FORK}`,
    width: WIDTHS[0] as number,
    depth: 0,
  });

  /** A row that is no dot stands at the middle of the rows it holds. */
  const settle = (row: Row): { turn: number; far: number } | null => {
    const dot = at.get(row.id);
    if (dot) return dot;
    const kids = uncut(tree, row.id).flatMap((kid) => settle(kid) ?? []);
    const [first, last] = [kids[0], kids.at(-1)];
    if (!first || !last) return null;
    const spot = { turn: (first.turn + last.turn) / 2, far: reach(deep(row)) };
    at.set(row.id, spot);
    return spot;
  };
  for (const kid of uncut(tree, fork.id)) settle(kid);

  const leafSize = Math.min(5, Math.max(1.8, room * 0.42));
  const largest = Math.max(leafSize, Math.min(9, room * 0.48));
  const point = (turn: number, far: number) => ({
    x: MIDDLE + far * Math.cos(turn),
    y: FORK + far * Math.sin(turn),
  });
  const said = ({ x, y }: { x: number; y: number }) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  const draw = (row: Row, parent: Row) => {
    const own = at.get(row.id);
    if (!own) return;
    const depth = deep(row);
    const from = at.get(parent.id) ?? { turn: own.turn, far: 0 };
    const half = (from.far + own.far) / 2;
    const count = counts.get(row.id) ?? 0;
    spots.push({
      row,
      ...point(own.turn, own.far),
      depth,
      count,
      size: count === 0 ? 0 : folded ? Math.min(largest, 2 + Math.sqrt(count) * 1.3) : leafSize,
      parent: parent.id,
    });
    twigs.push({
      id: row.id,
      path: `M${said(point(from.turn, from.far))}C${said(point(from.turn, half))} ${said(point(own.turn, half))} ${said(point(own.turn, own.far))}`,
      width: WIDTHS[Math.min(depth, WIDTHS.length - 1)] as number,
      depth,
    });
    if (count === 0) for (const kid of uncut(tree, row.id)) draw(kid, row);
  };
  for (const kid of uncut(tree, fork.id)) draw(kid, fork);

  const names = spots
    .filter((spot) => spot.depth === 1 && spot.count === 0)
    .map(({ row }) => {
      const turn = at.get(row.id)?.turn ?? 0;
      return { row, ...point(turn, NAMES_AT), out: { x: Math.cos(turn), y: Math.sin(turn) } };
    });
  return { spots, twigs, names, leaves: all.length, folded };
}

/** How near the pointer must be to a row to point at it, and how much nearer to one that is no dot. */
const NEAR = 26;
const BRANCH_FAR = 6;

export function nearest(layout: Layout, x: number, y: number): Spot | null {
  let best: Spot | null = null;
  let within = NEAR;
  for (const spot of layout.spots) {
    const far = Math.hypot(spot.x - x, spot.y - y) + (spot.count > 0 ? 0 : BRANCH_FAR);
    if (far >= within) continue;
    within = far;
    best = spot;
  }
  return best;
}

/** Where an arrow key goes from `id`: out along the branch, back in, or round to the next row as far out. */
export function stepFrom(
  layout: Layout,
  id: string | null,
  key: "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight",
): Spot | null {
  const { spots } = layout;
  const here = spots.find((spot) => spot.row.id === id);
  const fork = spots.findLast((spot) => spot.depth === 0) ?? null;
  if (!here) return key === "ArrowDown" ? (spots[0] ?? null) : (fork ?? null);
  if (key === "ArrowDown") return spots.find((spot) => spot.row.id === here.parent) ?? here;
  if (key === "ArrowUp") {
    const kids = spots.filter((spot) => spot.parent === here.row.id);
    return kids[kids.length >> 1] ?? here;
  }
  if (here.depth === 0) return here;
  const ring = spots.filter((spot) => spot.depth === here.depth);
  const by = key === "ArrowRight" ? 1 : ring.length - 1;
  return ring[(ring.indexOf(here) + by) % ring.length] ?? here;
}

/** The dotted line from one leaf to another that changes with it. */
export function tieBetween(from: Spot, to: Spot): string {
  const bend = { x: (from.x + to.x) * 0.4 + 64, y: (from.y + to.y) * 0.4 + 58 };
  return `M${from.x.toFixed(1)} ${from.y.toFixed(1)}Q${bend.x.toFixed(1)} ${bend.y.toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`;
}

/** The dot drawn for a row: its own, or the one it is folded into. */
export function spotOf(tree: Tree, layout: Layout, id: string): Spot | null {
  const drawn = new Map(layout.spots.map((spot) => [spot.row.id, spot]));
  for (let row = tree.byId.get(id); row; row = row.parent ? tree.byId.get(row.parent) : undefined) {
    const spot = drawn.get(row.id);
    if (spot) return spot;
  }
  return null;
}
