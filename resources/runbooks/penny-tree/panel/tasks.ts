import type { PanelProps } from "@infinitary/contracts";
import { useEffect, useMemo, useState } from "react";
import { type Row, type TaskState, taskStateOf } from "./model";

/** The task a Piece became, as the card reads it. */
export type LinkedTask = { id: string; key: string; state: TaskState };

type Found = Record<string, LinkedTask>;

function pick(
  tasks: readonly { id: string; key: string; status: string; activity: string | null }[],
  keys: ReadonlySet<string>,
): Found {
  return Object.fromEntries(
    tasks
      .filter((task) => keys.has(task.key))
      .map((task) => [task.key, { id: task.id, key: task.key, state: taskStateOf(task) }]),
  );
}

const split = (keys: string) => (keys ? keys.split(" ") : []);

/**
 * The tasks the rows name, by key, read live from the task board. The board
 * drops a task a week after it is done and at once when it is dropped, so a
 * key it does not list is looked up once among closed work.
 */
export function useLinkedTasks(
  reads: PanelProps["reads"],
  rows: readonly Row[] | undefined,
): ReadonlyMap<string, LinkedTask> {
  const [board, setBoard] = useState<Found | null>(null);
  const [closed, setClosed] = useState<Found>({});
  const keys = useMemo(
    () => [...new Set((rows ?? []).flatMap((row) => row.task ?? []))].sort().join(" "),
    [rows],
  );

  useEffect(() => {
    if (!keys) return;
    const wanted = new Set(split(keys));
    return reads.subscribe("tasks.board", {}, ({ tasks }) => {
      const next = pick(tasks, wanted);
      // The board is pushed on every task's change; the card draws again only for one of its own.
      setBoard((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
    });
  }, [reads, keys]);

  const missing = board
    ? split(keys)
        .filter((key) => !board[key])
        .join(" ")
    : "";
  useEffect(() => {
    const stops = split(missing).map((key) => {
      const stop = reads.subscribe("tasks.search", { query: key }, (tasks) => {
        setClosed((now) => ({ ...now, ...pick(tasks, new Set([key])) }));
        // Closed work stays as it closed, and the board lists it again if it is reopened.
        queueMicrotask(() => stop());
      });
      return stop;
    });
    return () => {
      for (const stop of stops) stop();
    };
  }, [reads, missing]);

  return useMemo(() => new Map(Object.entries({ ...closed, ...board })), [closed, board]);
}
