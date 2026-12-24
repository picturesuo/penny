import {
  needOf,
  ROW_PREFIX,
  rowOf,
  worldOf,
} from "../../resources/runbooks/penny-tree/panel/model";
import { seatTool } from "../../src/core/axi/appToolWords";
import type { StoreSlice } from "../../src/core/personal/personalStore";
import { IDEA_TREE_PANEL, type KeyedProject, load } from "./ideaTree";

/**
 * A Piece the captain asked to become a task (docs/idea-tree.md, "From a
 * Piece to a task"). A panel cannot speak to the first mate, so the card
 * writes the ask on the row, from any computer or phone, and the home tells
 * the first mate here.
 */
export type PieceTaskFacts = {
  kind: "idea-tree-piece";
  row: string;
  title: string;
  /** Null for a tree with no project. */
  project: { key: string; name: string } | null;
  /** The Need the Piece serves; null when none stands above it. */
  need: { title: string; owner?: string; source?: string } | null;
};

export type PieceTaskWake = { facts: PieceTaskFacts; once: string };

/**
 * Tells of each ask one time: every later write to the row sees the same ask,
 * and its `once` name, the row and the moment, keeps it from being told again.
 */
export function watchPieceAsks({
  store,
  isOn,
  projects,
  tell,
}: {
  store: {
    forExtension(id: string): StoreSlice;
    subscribe(listener: (extensionId: string, key: string) => void): () => void;
  };
  isOn: () => boolean;
  projects: () => readonly KeyedProject[];
  tell: (wake: PieceTaskWake) => void;
}): () => void {
  return store.subscribe((panel, key) => {
    if (panel !== IDEA_TREE_PANEL || !key.startsWith(ROW_PREFIX) || !isOn()) return;
    const slice = store.forExtension(panel);
    const row = rowOf(key.slice(ROW_PREFIX.length), slice.get(key));
    if (row?.asked === undefined) return;
    const { tree } = load(slice);
    const need = needOf(tree, row.id);
    const owner = worldOf(tree, row.id)?.project;
    const project = projects().find((entry) => entry.id === owner);
    tell({
      facts: {
        kind: "idea-tree-piece",
        row: row.id,
        title: row.title,
        project: project ? { key: project.key, name: project.name } : null,
        need: need && {
          title: need.title,
          ...(need.owner ? { owner: need.owner } : {}),
          ...(need.source ? { source: need.source } : {}),
        },
      },
      once: `idea-tree-piece:${row.id}:${row.asked}`,
    });
  });
}

/** What the first mate is told of one ask. */
export function pieceTaskWords({ row, title, project, need }: PieceTaskFacts): string {
  const where = project
    ? `the idea tree of project ${project.name} (${project.key})`
    : "an idea tree with no project";
  const from = need && [need.owner, need.source].filter(Boolean).join(" · ");
  const serves = need
    ? `It serves the Need "${need.title}"${from ? ` [${from}]` : ""}.`
    : "No Need stands above it.";
  const why = from
    ? "its constraints give that Need, who asked for it and their reason"
    : "its constraints say that no reason for it is on record yet";
  return `[fm-op] the captain pressed Make a task on the Piece "${title}", row ${row} in ${where}. ${serves} The press is their yes to filing one task and to nothing more: it starts no work. File it now with ${seatTool("create_task")}, start_policy on-request and no card first, ${project ? "in that project" : "with no repo_id"}; its goal is the Piece, and ${why}. Then call ${seatTool("idea_tree")} with action set and fields row ${row} and task, the key you filed, so the row shows it. If that row has a task already, file nothing.`;
}
