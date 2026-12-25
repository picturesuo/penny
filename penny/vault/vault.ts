import { createHash } from "node:crypto";
import { mkdirSync, rmSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";
import { indexed, matchFor } from "./words";

/**
 * Penny's vault (docs/idea-tree.md, "The vault"): which task, choices,
 * reports and conversations stand behind each leaf, by their keys, and which
 * words each leaf can be found by. It is an index and never a copy: every
 * search first brings it level with the trees and the task record, so
 * deleting the file loses nothing and it needs no migration. The host alone
 * writes it; no model does.
 */

export type TieKind = "task" | "choice" | "report" | "conversation";
export type Tie = { kind: TieKind; key: string };

/** A leaf as the trees and the task record have it now. */
export type LeafFacts = {
  row: string;
  /** What it says. */
  title: string;
  /** Who asked and why, whichever row says it. */
  why: string[];
  /** The rows above it. */
  above: string[];
  /** Its choices, its task and that task's reports. */
  record: string[];
  ties: Tie[];
};

/** A leaf a search found, with what stands behind it. */
export type Hit = { row: string; ties: Tie[] };

/** How many leaves a search hands on, for a decision model to pick the likeliest of. */
export const CANDIDATES = 12;

/** Raised with any change to the tables below or to what `indexed` answers; the file is then built anew. */
const VERSION = 1;

const TABLES = `
  CREATE TABLE leaf (id INTEGER PRIMARY KEY, row TEXT NOT NULL UNIQUE, stamp TEXT NOT NULL);
  CREATE TABLE tie (leaf INTEGER NOT NULL, kind TEXT NOT NULL, key TEXT NOT NULL,
    PRIMARY KEY (leaf, kind, key)) WITHOUT ROWID;
  CREATE VIRTUAL TABLE words USING fts5 (title, why, above, record,
    content = '', contentless_delete = 1, tokenize = 'porter unicode61 remove_diacritics 2');
  PRAGMA user_version = ${VERSION};
`;

/** What a word counts for by where it stands: the leaf's own title first, a long report last. */
const WEIGHTS = "8.0, 4.0, 2.0, 1.0";

/**
 * SQLite gives a word that half the leaves hold a weight near nothing, and a
 * leaf matched by such words alone is no answer. In a tree this small every
 * word is that common, so there each match counts.
 */
const SMALL_TREE = 8;
const WEAKEST = -0.001;

const stampOf = (facts: LeafFacts) =>
  createHash("sha256").update(JSON.stringify(facts)).digest("base64");

export class Vault {
  constructor(private readonly file: string) {}

  /** The leaves whose words match what was said, likeliest first. */
  search(leaves: readonly LeafFacts[], said: readonly string[]): Hit[] {
    const match = matchFor(said);
    if (!match || leaves.length === 0) return [];
    return this.level(leaves, (db) => {
      const ties = db.prepare("SELECT kind, key FROM tie WHERE leaf = ? ORDER BY kind, key");
      return (
        db
          .prepare(
            `SELECT leaf.id AS id, leaf.row AS row, bm25(words, ${WEIGHTS}) AS rank
             FROM words JOIN leaf ON leaf.id = words.rowid
             WHERE words MATCH ? ORDER BY rank, leaf.row LIMIT ${CANDIDATES}`,
          )
          .all(match) as { id: number; row: string; rank: number }[]
      )
        .filter(({ rank }) => leaves.length < SMALL_TREE || rank < WEAKEST)
        .map(({ id, row }) => ({ row, ties: ties.all(id) as Tie[] }));
    });
  }

  /** Takes every word and key off the disk, for the purge of task data. */
  forget(): void {
    for (const end of ["", "-journal"]) rmSync(`${this.file}${end}`, { force: true });
  }

  /** Reads the index level with `leaves`; a file that cannot be read is built anew, once. */
  private level<T>(leaves: readonly LeafFacts[], read: (db: Database.Database) => T): T {
    try {
      return this.opened(leaves, read);
    } catch {
      this.forget();
      return this.opened(leaves, read);
    }
  }

  /** Open for one read alone, so a reset or a purge never meets a file in use. */
  private opened<T>(leaves: readonly LeafFacts[], read: (db: Database.Database) => T): T {
    mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
    let db = new Database(this.file);
    try {
      const version = db.pragma("user_version", { simple: true });
      if (version !== VERSION) {
        db.close();
        this.forget();
        db = new Database(this.file);
        db.exec(TABLES);
      }
      return db.transaction(() => {
        bringLevel(db, leaves);
        return read(db);
      })();
    } finally {
      db.close();
    }
  }
}

function bringLevel(db: Database.Database, leaves: readonly LeafFacts[]): void {
  const saved = new Map(
    (
      db.prepare("SELECT id, row, stamp FROM leaf").all() as {
        id: number;
        row: string;
        stamp: string;
      }[]
    ).map((leaf) => [leaf.row, leaf]),
  );
  const drop = (id: number) => {
    db.prepare("DELETE FROM leaf WHERE id = ?").run(id);
    db.prepare("DELETE FROM tie WHERE leaf = ?").run(id);
    db.prepare("DELETE FROM words WHERE rowid = ?").run(id);
  };
  const addLeaf = db.prepare("INSERT INTO leaf (row, stamp) VALUES (?, ?)");
  const addTie = db.prepare("INSERT OR IGNORE INTO tie (leaf, kind, key) VALUES (?, ?, ?)");
  const addWords = db.prepare(
    "INSERT INTO words (rowid, title, why, above, record) VALUES (?, ?, ?, ?, ?)",
  );
  for (const facts of leaves) {
    const stamp = stampOf(facts);
    const old = saved.get(facts.row);
    saved.delete(facts.row);
    if (old?.stamp === stamp) continue;
    if (old) drop(old.id);
    const id = addLeaf.run(facts.row, stamp).lastInsertRowid;
    for (const { kind, key } of facts.ties) addTie.run(id, kind, key);
    addWords.run(
      id,
      indexed([facts.title]),
      indexed(facts.why),
      indexed(facts.above),
      indexed(facts.record),
    );
  }
  for (const { id } of saved.values()) drop(id);
}
