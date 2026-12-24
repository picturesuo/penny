import type { PanelStore, StoreValue } from "@infinitary/contracts";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  CHOICE_PREFIX,
  type Choice,
  choiceOf,
  PRESSES_KEY,
  type Press,
  pressesOf,
  ROW_PREFIX,
  type Row,
  rowOf,
  TOP_KEY,
  VIEW_KEY,
  type View,
  viewOf,
} from "./model";

export type Saved = {
  rows: Row[];
  top: string | null;
  choices: Choice[];
  presses: Press[];
  view: View;
};

/** One key to write; no value deletes it. */
export type Write = { key: string; value?: StoreValue };

async function read(store: PanelStore): Promise<Saved> {
  const [rows, choices, top, presses, view] = await Promise.all([
    store.list(ROW_PREFIX),
    store.list(CHOICE_PREFIX),
    store.get(TOP_KEY),
    store.get(PRESSES_KEY),
    store.get(VIEW_KEY),
  ]);
  return {
    rows: rows
      .map((entry) => rowOf(entry.key.slice(ROW_PREFIX.length), entry.value))
      .filter((row): row is Row => row !== null),
    choices: choices
      .map((entry) => choiceOf(entry.key.slice(CHOICE_PREFIX.length), entry.value))
      .filter((choice): choice is Choice => choice !== null),
    top: typeof top === "string" ? top : null,
    presses: pressesOf(presses),
    view: viewOf(view),
  };
}

/**
 * The saved tree, followed live. A change of the captain's draws at once and
 * is written behind it; a read that started before that change is dropped,
 * so an older answer never draws over a newer press. The first mate's writes
 * arrive a key at a time, so a burst of them is read once.
 */
export function useSaved(store: PanelStore): {
  saved: Saved | null;
  /** True after a write the store refused, until one succeeds. */
  refused: boolean;
  /** Draws `next` and writes it; answers whether the first write, the press's own row, was kept. */
  change: (next: Saved, writes: Write[]) => Promise<boolean>;
} {
  const [saved, setSaved] = useState<Saved | null>(null);
  const [refused, setRefused] = useState(false);
  const changes = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reload = useCallback(() => {
    if (timer.current) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      const at = changes.current;
      read(store).then(
        (next) => {
          if (at === changes.current) setSaved(next);
        },
        () => {},
      );
    }, 40);
  }, [store]);

  useEffect(() => {
    reload();
    const stop = store.subscribe(reload);
    return () => {
      stop();
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
  }, [store, reload]);

  const change = useCallback(
    async (next: Saved, writes: Write[]) => {
      changes.current += 1;
      setSaved(next);
      const written = await Promise.allSettled(
        writes.map((write) =>
          write.value === undefined ? store.delete(write.key) : store.set(write.key, write.value),
        ),
      );
      setRefused(written.some((write) => write.status === "rejected"));
      reload();
      return written[0]?.status !== "rejected";
    },
    [store, reload],
  );

  return { saved, refused, change };
}
