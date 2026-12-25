import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { leavesOf, pathTo } from "../../resources/runbooks/penny-tree/panel/model";
import { PersonalStore } from "../../src/core/personal/personalStore";
import { openInMemoryDatabase } from "../../src/core/storage/db";
import { TaskService } from "../../src/core/tasks/taskService";
import { addRows, IDEA_TREE_PANEL, load } from "../tree/ideaTree";
import { whatIsOff } from "./search";
import { Vault } from "./vault";

/**
 * How often the search finds the leaf a complaint is about (docs/idea-tree.md,
 * "How well it finds"), by its words alone: no decision model is asked.
 */

/** A complaint as a person types it, and the titles of the leaves that would be right answers. */
export type Complaint = { said: string; leaves: string[] };
export type Tried = Complaint & { found: string[] };

/** A home's own saved record, read from its file and never written. */
export function recordIn(file: string): Database.Database {
  const saved = new Database(file, { readonly: true, fileMustExist: true });
  try {
    return new Database(saved.serialize());
  } finally {
    saved.close();
  }
}

/** A record holding one tree, from its outline. */
export function recordOf(outline: string): Database.Database {
  const db = openInMemoryDatabase();
  let made = 0;
  const added = addRows(
    new PersonalStore(db).forExtension(IDEA_TREE_PANEL),
    undefined,
    outline,
    () => `r${++made}`,
  );
  if (!added.ok) throw new Error(added.text);
  return db;
}

export async function measured(
  db: Database.Database,
  complaints: readonly Complaint[],
): Promise<{ leaves: number; tried: Tried[] }> {
  const slice = new PersonalStore(db).forExtension(IDEA_TREE_PANEL);
  const { tree } = load(slice);
  const leaves = tree.worlds.flatMap((world) => leavesOf(tree, world.id));
  const titles = new Set(leaves.map(({ title }) => title));
  const unknown = complaints.flatMap((one) => one.leaves).filter((title) => !titles.has(title));
  if (unknown.length > 0) throw new Error(`No leaf is titled: ${unknown.join("; ")}`);
  const dir = mkdtempSync(join(tmpdir(), "penny-vault-"));
  try {
    const reach = {
      vault: new Vault(join(dir, "vault.db")),
      slice: () => slice,
      tasks: new TaskService({ db }),
      models: { allowsUse: () => false, decide: async () => ({}) },
    };
    const tried: Tried[] = [];
    for (const complaint of complaints) {
      const { hits } = await whatIsOff(reach, [complaint.said]);
      tried.push({
        ...complaint,
        found: hits.map(({ row }) => pathTo(tree, row).at(-1)?.title ?? row),
      });
    }
    return { leaves: leaves.length, tried };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
