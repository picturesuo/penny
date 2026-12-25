import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import Database from "better-sqlite3";
import { describe, expect, it, vi } from "vitest";
import {
  addRows,
  IDEA_TREE_PANEL,
  load,
  type RowPatch,
  recordChoice,
  setRow,
} from "../../penny/tree/ideaTree";
import { leafFacts } from "../../penny/vault/leaves";
import { findOff, type SearchReach, watchWhatIsOff, whatIsOff } from "../../penny/vault/search";
import { type LeafFacts, Vault } from "../../penny/vault/vault";
import { OFF_PREFIX, ROW_PREFIX } from "../../resources/runbooks/penny-tree/panel/model";
import { PersonalStore } from "../../src/core/personal/personalStore";
import { openInMemoryDatabase } from "../../src/core/storage/db";
import { seedTask } from "../../src/core/tasks/seedTask";
import { TaskService } from "../../src/core/tasks/taskService";
import { scratchDir } from "../helpers/scratchDirs";

/**
 * Penny's vault and its search (docs/idea-tree.md, "What feels off"), over the
 * real panel store, task record and index file. The tree is a small shop's
 * week planner.
 */
const OUTLINE = [
  "World: A small shop plans its week in ten minutes",
  "  Secret: Plans fail at the hand-off, not at the planning",
  "    Who: Shop owners with three to ten staff",
  "      Need: See the whole week on one screen  [Dana · interview, Dec 3: I plan on paper, because no screen shows me the whole week]",
  "        Part: Week board",
  "          Piece: Drag a shift to another day",
  "          Piece: Colour by person",
  "        Part: Print view",
  "          Piece: Fit a week on one page",
  "        x Part: Monthly calendar",
  "      Need: Staff see a changed shift at once  [Omar · Dec 5 chat: they turn up on the old day]",
  "        Part: Phone message",
  "          Piece: Send the new day and hour",
  "          Piece: Ask for a yes back",
  "      Need: Works on the shop tablet",
  "        Part: Big buttons",
  "        Part: Keeps working with no connection",
].join("\n");

function home() {
  const db = openInMemoryDatabase();
  const store = new PersonalStore(db, () => 1_000);
  const slice = store.forExtension(IDEA_TREE_PANEL);
  const tasks = new TaskService({ db });
  let made = 0;
  const newId = () => `r${++made}`;
  addRows(slice, undefined, OUTLINE, newId);
  const id = (title: string) => {
    const row = [...load(slice).tree.byId.values()].find((entry) => entry.title === title);
    if (!row) throw new Error(`no row titled ${title}`);
    return row.id;
  };
  const file = join(scratchDir("penny-vault-"), "penny", "vault.db");
  const decide = vi.fn<SearchReach["models"]["decide"]>(async () => ({}));
  const allowed = { on: false };
  const reach: SearchReach = {
    vault: new Vault(file),
    slice: () => slice,
    tasks,
    models: { allowsUse: () => allowed.on, decide },
  };
  const titles = async (said: string) => {
    const { tree, hits } = await whatIsOff(reach, [said]);
    return hits.map(({ row }) => tree.byId.get(row)?.title);
  };
  return { store, slice, tasks, newId, id, file, decide, allowed, reach, titles };
}

const answered = (value: string) => ({
  likeliest: { value, outcome: "answered" as const, version: "wo1" },
});

describe("what feels off", () => {
  // The brief: "up to three leaves that could cause it, each with who asked, why, and what else changes with it".
  it("answers a leaf with who asked, why, what changes with it, and the keys of what stands behind it", async () => {
    const { slice, tasks, id, reach } = home();
    const { id: taskId, key } = seedTask(tasks, {
      id: "task-send",
      title: "Send the new day and hour",
      status: "completed",
    });
    const report = tasks.turns.recordReport(taskId, { text: "The message names the old day too." });
    const send = id("Send the new day and hour");
    setRow(slice, send, { task: key });
    setRow(slice, id("Ask for a yes back"), { relies: [key] });
    recordChoice(
      slice,
      {
        row: send,
        what: "Plain text",
        why: "Every phone shows it",
        undo: "easy",
        reach: "you",
        kind: "ordinary",
      },
      () => "c1",
      1_000,
    );
    const { text } = await findOff(reach, "people get told the old day in the message");
    expect(text.split("\n").slice(0, 5).join("\n")).toBe(
      [
        `#${send} "Send the new day and hour", under A small shop plans its week in ten minutes > Plans fail at the hand-off, not at the planning > Shop owners with three to ten staff > Staff see a changed shift at once > Phone message`,
        "  who asked: Omar",
        "  why: Dec 5 chat: they turn up on the old day",
        `  changes with it: #${id("Ask for a yes back")} "Ask for a yes back"`,
        `  behind it: task ${key}; choice c1; report ${report}`,
      ].join("\n"),
    );
  });

  it("answers three leaves at most, and never a cut one", async () => {
    const { titles } = home();
    const found = await titles(
      "the week, the day, the shift, the page, the screen and the calendar",
    );
    expect(found).toHaveLength(3);
    expect(found).not.toContain("Monthly calendar");
    expect(await titles("calendar")).toEqual([]);
  });

  it("finds nothing for words that name nothing, and asks for one question back", async () => {
    const { titles, reach } = home();
    expect(await titles("it just feels wrong")).toEqual([]);
    expect((await findOff(reach, "it just feels wrong")).text).toContain(
      "Ask the captain one question",
    );
  });

  // Every language Penny ships: some are written with no spaces between words.
  it.each([
    ["按颜色区分员工", "员工的颜色看不清"],
    ["シフトを別の日に移す", "シフトの移動が分かりにくい"],
    ["직원별 색상 표시", "직원 색상이 헷갈려요"],
    ["Показать смены по цветам", "цветам не хватает контраста"],
  ])("finds the leaf %s from a complaint in its own language", async (leaf, complaint) => {
    const { slice, newId, id, titles } = home();
    addRows(slice, id("Week board"), `Piece: ${leaf}`, newId);
    expect(await titles(complaint)).toEqual([leaf]);
  });

  // The brief: the decision question is "off until allowed, since leaf names leave the computer".
  it("asks a model only once allowed, and its pick goes first while the rest keep their order", async () => {
    const { titles, decide, allowed } = home();
    const said = "the week does not fit the page";
    const byWords = await titles(said);
    expect(byWords.length).toBeGreaterThan(1);
    expect(decide).not.toHaveBeenCalled();

    allowed.on = true;
    decide.mockResolvedValueOnce(answered("piece-2"));
    expect(await titles(said)).toEqual([byWords[1], byWords[0], ...byWords.slice(2)]);

    // It can pick a leaf none of the words match.
    decide.mockImplementationOnce(async (_caller, _state, { likeliest }) => {
      const names = Object.entries(likeliest?.criteria ?? {});
      return answered(names.find(([, name]) => name.endsWith("Colour by person"))?.[0] ?? "");
    });
    expect(await titles("who is who")).toEqual(["Colour by person"]);

    decide.mockResolvedValueOnce({
      likeliest: { value: "unsure", outcome: "failed", version: "wo1", reason: "timeout" },
    });
    expect(await titles(said)).toEqual(byWords);
  });
});

describe("the answer on the card", () => {
  const settled = (home: ReturnType<typeof homeAsked>, key: string) =>
    vi.waitFor(() => {
      const value = home.slice.get(key) as { found?: string[] } | undefined;
      expect(value?.found).toBeDefined();
      return value;
    });
  function homeAsked() {
    const started = home();
    const watch = () => watchWhatIsOff(started.store, { ...started.reach, isOn: () => true });
    return { ...started, watch };
  }

  it("saves what was found beside what the card asked", async () => {
    const asked = homeAsked();
    asked.watch();
    asked.slice.set(`${OFF_PREFIX}a`, { said: ["colour of each person"] });
    expect(await settled(asked, `${OFF_PREFIX}a`)).toEqual({
      said: ["colour of each person"],
      found: [asked.id("Colour by person")],
    });
  });

  it("does not bring back an ask whose card closed while a model was read", async () => {
    const asked = homeAsked();
    asked.allowed.on = true;
    let answer = (_: Awaited<ReturnType<SearchReach["models"]["decide"]>>) => {};
    asked.decide.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    asked.watch();
    asked.slice.set(`${OFF_PREFIX}a`, { said: ["the week does not fit the page"] });
    await vi.waitFor(() => expect(asked.decide).toHaveBeenCalled());
    asked.slice.delete(`${OFF_PREFIX}a`);
    answer(answered("piece-1"));
    await new Promise((resolve) => setImmediate(resolve));
    expect(asked.slice.get(`${OFF_PREFIX}a`)).toBeUndefined();
  });

  it("answers at a start what the home stopped on, and clears away an answer nobody took", async () => {
    const asked = homeAsked();
    asked.slice.set(`${OFF_PREFIX}open`, { said: ["colour of each person"] });
    asked.slice.set(`${OFF_PREFIX}left`, { said: ["the printer"], found: [] });
    asked.watch();
    expect(await settled(asked, `${OFF_PREFIX}open`)).toMatchObject({
      found: [asked.id("Colour by person")],
    });
    expect(asked.slice.get(`${OFF_PREFIX}left`)).toBeUndefined();
  });
});

// The plan (docs/idea-tree.md, "The vault"): "an index, never a copy", in its own file.
describe("the vault", () => {
  it("holds no line of a tree, a choice or a report as it was written, and writes nothing to the trees", async () => {
    const { slice, file, titles } = home();
    const before = slice.list();
    expect(await titles("colour of each person")).toEqual(["Colour by person"]);
    expect(slice.list()).toEqual(before);
    const bytes = readFileSync(file, "latin1").toLowerCase();
    expect(held(file).words).toContainEqual(expect.objectContaining({ term: "colour" }));
    const rows = [...load(slice).tree.byId.values()];
    const lines = rows
      .flatMap((row) => [row.title, row.source ?? ""])
      .filter((line) => line.includes(" "));
    expect(lines.filter((line) => bytes.includes(line.toLowerCase()))).toEqual([]);
  });

  it("answers the same once its file was deleted, or could not be read", async () => {
    const { reach, file, titles } = home();
    const found = await titles("the week does not fit the page");
    reach.vault.forget();
    expect(existsSync(file)).toBe(false);
    expect(await titles("the week does not fit the page")).toEqual(found);
    writeFileSync(file, "not a database");
    expect(await titles("the week does not fit the page")).toEqual(found);
  });

  /**
   * The rule, from "an index, never a copy": after any edits to the trees and
   * the task record, what the index holds is what an index built that moment
   * from them holds.
   */
  it("holds after any order of edits what one built from scratch holds", () => {
    const CASES = 60;
    const random = seeded(61);
    const pick = <T>(from: readonly T[]) => from[Math.floor(random() * from.length)] as T;
    const words = [
      "Rota",
      "Print the week",
      "Colour by person",
      "员工颜色",
      "Send a text",
      "Undo a swap",
    ];
    for (let at = 0; at < CASES; at++) {
      const { slice, tasks, newId, file } = home();
      const kept = new Vault(file);
      const facts = () => leafFacts(load(slice), tasks);
      const steps = 1 + Math.floor(random() * 12);
      for (let step = 0; step < steps; step++) {
        const rows = [...load(slice).tree.byId.values()];
        const row = pick(rows);
        const edit = pick(["set", "cut", "add", "choice", "task", "report", "delete", "search"]);
        if (edit === "set")
          setRow(slice, row.id, { title: pick(words), owner: pick(["Dana", ""]) });
        else if (edit === "cut") {
          const patch: RowPatch = { cut: row.cut === "cut" ? "back" : "cut" };
          setRow(slice, row.id, patch);
        } else if (edit === "add" && row.level === "part")
          addRows(slice, row.id, `Piece: ${pick(words)}`, newId);
        else if (edit === "choice")
          recordChoice(
            slice,
            {
              row: row.id,
              what: pick(words),
              why: pick(words),
              undo: "easy",
              reach: "you",
              kind: "ordinary",
            },
            newId,
            1_000,
          );
        else if (edit === "task" && row.level === "piece")
          setRow(slice, row.id, {
            task: seedTask(tasks, { id: newId(), title: pick(words), status: "queued" }).key,
          });
        else if (edit === "report" && row.task) {
          const task = tasks.byKey(row.task);
          if (task) tasks.turns.recordReport(task.id, { text: pick(words) });
        } else if (edit === "delete" && row.parent) slice.delete(`${ROW_PREFIX}${row.id}`);
        else if (edit === "search") kept.search(facts(), ["week"]);
      }
      const now = facts();
      kept.search(now, ["week"]);
      expect(held(file), `case ${at}`).toEqual(freshly(now));
    }
  });
});

/** Every tie and word an index file holds, by the leaf's row, and any left behind by a leaf that is gone. */
function held(file: string) {
  const db = new Database(file);
  try {
    db.exec("CREATE VIRTUAL TABLE temp.held USING fts5vocab('main', 'words', 'instance')");
    const all = (sql: string) => db.prepare(sql).all();
    return {
      leaves: all("SELECT row FROM leaf ORDER BY row"),
      ties: all(
        "SELECT row, kind, key FROM tie LEFT JOIN leaf ON leaf.id = tie.leaf ORDER BY row, kind, key",
      ),
      words: all(
        `SELECT row, col, term, "offset" FROM temp.held LEFT JOIN leaf ON leaf.id = doc ORDER BY row, col, "offset", term`,
      ),
    };
  } finally {
    db.close();
  }
}

function freshly(facts: readonly LeafFacts[]) {
  const file = join(scratchDir("penny-vault-fresh-"), "vault.db");
  new Vault(file).search(facts, ["week"]);
  return held(file);
}

/** A small seeded generator (mulberry32), so every run tries the same cases. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
