import {
  type Choice,
  leavesOf,
  pathTo,
  type Row,
  reasonFor,
  type Tree,
} from "../../resources/runbooks/penny-tree/panel/model";
import type { LeafFacts, Tie } from "./vault";

/** What the vault reads of the task record. */
export type TaskRecordReads = {
  byKey(key: string): { id: string; key: string; title: string; goal: string | null } | undefined;
  eventsOfKindBetween(
    id: string,
    kind: "report",
    since: number,
    until: number,
  ): { id: number; text: string }[];
  archive: { recordedSessions(id: string): { conversation: string }[] };
};

/** Every leaf of every tree with what stands behind it, read where each thing is kept. */
export function leafFacts(
  { tree, choices }: { tree: Tree; choices: readonly Choice[] },
  tasks: TaskRecordReads,
): LeafFacts[] {
  const onRow = new Map<string, Choice[]>();
  for (const choice of choices) onRow.set(choice.row, [...(onRow.get(choice.row) ?? []), choice]);
  return tree.worlds
    .flatMap((world) => leavesOf(tree, world.id))
    .map((leaf) => {
      const path = pathTo(tree, leaf.id);
      // A choice made for a whole Part stands behind each leaf of it.
      const made = path.flatMap((row) => onRow.get(row.id) ?? []);
      const reason = reasonFor(tree, leaf.id);
      const behind = leaf.task ? behindTask(leaf.task, tasks) : { record: [], ties: [] };
      return {
        row: leaf.id,
        title: leaf.title,
        why: [reason, leaf].flatMap((row) => saidOn(row)),
        // The World row stands above every leaf, so its words tell none apart.
        above: path.slice(1, -1).map((row) => row.title),
        record: [...made.flatMap(({ what, why }) => [what, why]), ...behind.record],
        ties: [...made.map(({ id }): Tie => ({ kind: "choice", key: id })), ...behind.ties],
      };
    });
}

const saidOn = (row: Row | null) =>
  row ? [row.owner ?? "", row.source ?? "", ...(row.words ?? [])] : [];

function behindTask(key: string, tasks: TaskRecordReads): Pick<LeafFacts, "record" | "ties"> {
  const task = tasks.byKey(key);
  if (!task) return { record: [], ties: [{ kind: "task", key }] };
  const reports = tasks.eventsOfKindBetween(task.id, "report", 0, Number.MAX_SAFE_INTEGER);
  return {
    record: [task.title, task.goal ?? "", ...reports.map(({ text }) => text)],
    ties: [
      { kind: "task", key: task.key },
      ...reports.map(({ id }): Tie => ({ kind: "report", key: String(id) })),
      ...tasks.archive
        .recordedSessions(task.id)
        .map(({ conversation }): Tie => ({ kind: "conversation", key: conversation })),
    ],
  };
}
