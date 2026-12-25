import {
  childLevel,
  LEVELS,
  type Level,
  NAME_MAX,
  type Row,
  SOURCE_MAX,
  TITLE_MAX,
} from "../../resources/runbooks/penny-tree/panel/model";

/**
 * The idea tree as plain text, one row a line (docs/idea-tree.md, "The
 * outline"): two spaces a level, `Level: title`, then two spaces and
 * `[owner · source]` or `[source]`. `x ` before the level is a cut row and
 * `+ ` one that was cut and added back; a row that names no level is saved
 * as written, so a title may begin with either. The first mate writes rows
 * in this form and reads the tree back in it, so the tree stays text a
 * person can read and rewrite.
 */

export type OutlineRow = {
  depth: number;
  level: Level;
  title: string;
  owner?: string;
  source?: string;
  cut?: "cut" | "back";
};

export type OutlineResult = { rows: OutlineRow[] } | { error: string };

const LEVEL_NAMES: Record<Level, string> = {
  world: "World",
  secret: "Secret",
  who: "Who",
  need: "Need",
  part: "Part",
  piece: "Piece",
};

const LINE =
  /^( *)(?:(x |\+ )?(World|Secret|Who|Need|Part|Piece): )?(.*?)(?: {2,}\[([^\]]*)\])?\s*$/;

/** A bullet no outline row starts with: any dash, a star or a dot, then a space. */
const BULLET = /^[\p{Pd}*•](?:\s|$)/u;

/**
 * A bracket `LINE` left in the title though it reads as an owner and a source:
 * it ends the title or never closes, stands two spaces off, or holds the ` ·`
 * between the two. A bracket among a title's own words is none of these.
 */
const STRAY_BRACKET = /\s\[(?:[^\]]*|.*\])$|\s{2}\[|\[[^\]]* ·/;

export function levelName(level: Level): string {
  return LEVEL_NAMES[level];
}

function levelOf(name: string): Level {
  return LEVELS.find((level) => LEVEL_NAMES[level] === name) as Level;
}

/** What is wrong with an owner or a source past its limit, naming that limit. */
export function tooLong(owner = "", source = ""): string | null {
  if (owner.length > NAME_MAX) {
    return `owner is ${owner.length} characters: keep it to ${NAME_MAX}.`;
  }
  if (source.length > SOURCE_MAX) {
    return `source is ${source.length} characters: keep it to ${SOURCE_MAX}.`;
  }
  return null;
}

/**
 * Reads an outline whose top rows hang under a row of `parentLevel`, or are
 * the tree's one World row when it is null. A row with no level takes the
 * next level down; a row that names one must name that same level, so a tree
 * never skips from a need to a piece. A World row always names its level.
 */
export function parseOutline(source: string, parentLevel: Level | null): OutlineResult {
  const rows: OutlineRow[] = [];
  const levels: Level[] = [];
  const lines = source.split("\n");
  for (const [index, raw] of lines.entries()) {
    if (!raw.trim()) continue;
    const at = `Line ${index + 1}`;
    const match = LINE.exec(raw.replace(/\t/g, "  "));
    if (!match) return { error: `${at} is not a row: write "Level: title".` };
    const [, indent = "", mark, named, rawTitle = "", bracket] = match;
    if (indent.length % 2 !== 0) {
      return { error: `${at} is indented ${indent.length} spaces: use two spaces a level.` };
    }
    const depth = indent.length / 2;
    if (depth > levels.length) {
      return { error: `${at} is indented more than one level under the row above it.` };
    }
    const title = rawTitle.trim();
    if (!title) return { error: `${at} has no title.` };
    // Before the length, which a source left in the title is what breaks.
    if (BULLET.test(title)) {
      return {
        error: `${at} would keep a bullet in its title: indent it two spaces a level and start it with its level or its title.`,
      };
    }
    if (STRAY_BRACKET.test(title)) {
      return {
        error: `${at} would keep a bracket in its title: end the line with two spaces and [owner · source], with no "[" or "]" inside it.`,
      };
    }
    if (title.length > TITLE_MAX) {
      return {
        error: `${at} has a title of ${title.length} characters: keep it to ${TITLE_MAX}, and break the rest into rows under it.`,
      };
    }
    const above = depth === 0 ? parentLevel : (levels[depth - 1] ?? null);
    const expected = above === null ? "world" : childLevel(above);
    const level = named ? levelOf(named) : expected;
    // A World row starts a tree of its own, so it is always named: an outline
    // sent without the row it belongs under never starts one by accident.
    if (level !== expected || (above === null && !named)) {
      return {
        error:
          above === null
            ? `${at} is the top row, which is the World row: one line saying the change the idea makes in the world.`
            : `${at} is a ${LEVEL_NAMES[level]} under a ${LEVEL_NAMES[above]}: a ${LEVEL_NAMES[above]} breaks into ${LEVEL_NAMES[expected]} rows.`,
      };
    }
    if (above === null && mark === "x ") {
      return { error: `${at} is the World row, which is the tree: cut the rows under it.` };
    }
    if (above === null && rows.some((row) => row.depth === 0)) {
      return { error: `${at} is a second top row: a tree has one World row.` };
    }
    levels.length = depth;
    levels.push(level);
    // `[owner · source]`, `[source]`, or `[owner ·]` for an owner with no source yet.
    const [first = "", ...rest] = (bracket ?? "").split(" ·");
    const hasOwner = rest.length > 0;
    const owner = hasOwner ? first.trim() : undefined;
    const from = (hasOwner ? rest.join(" ·") : first).trim();
    const long = tooLong(owner, from);
    if (long) return { error: `${at}'s ${long}` };
    rows.push({
      depth,
      level,
      title,
      ...(owner ? { owner } : {}),
      ...(from ? { source: from } : {}),
      ...(mark ? { cut: mark === "x " ? "cut" : "back" } : {}),
    });
  }
  if (rows.length === 0) return { error: "The outline has no rows." };
  return { rows };
}

function provenance(row: Row): string {
  if (row.owner && row.source) return `  [${row.owner} · ${row.source}]`;
  if (row.source) return `  [${row.source}]`;
  if (row.owner) return `  [${row.owner} ·]`;
  return "";
}

/** One row as its outline line, without its indent. */
export function outlineLine(row: Row): string {
  const mark = row.cut === "cut" ? "x " : row.cut === "back" ? "+ " : "";
  return `${mark}${LEVEL_NAMES[row.level]}: ${row.title}${provenance(row)}`;
}
