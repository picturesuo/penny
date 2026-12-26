import { useCallback, useEffect, useRef, useState } from "react";
import {
  type Act,
  ROW_PREFIX,
  type Row,
  readSaved,
  rowValue,
  type SavedTree,
  savePress,
} from "../../../../../penny/tree/model";
import { followStore, treeStore } from "./reach";

/**
 * The saved tree, followed live. A press of the captain's draws at once and is
 * saved behind it, one press after another, on the tree as the store holds it
 * by then; a read that started before a press was saved is dropped, so an
 * older answer never draws over a newer press. The first mate's writes
 * arrive a key at a time, so a burst of them is read once.
 */
export function useSaved(): {
  saved: SavedTree | null;
  /** True after a write the store refused, until one succeeds. */
  refused: boolean;
  /** Draws a press and saves it, `added` being the row it adds; answers whether it was kept. */
  change: (act: Act, added?: Row) => Promise<boolean>;
} {
  const [saved, setSaved] = useState<SavedTree | null>(null);
  const [refused, setRefused] = useState(false);
  const changes = useRef(0);
  const unsaved = useRef(0);
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reload = useCallback(() => {
    if (timer.current) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      const at = changes.current;
      readSaved(treeStore).then(
        (next) => {
          if (at === changes.current && unsaved.current === 0) setSaved(next);
        },
        () => {},
      );
    }, 40);
  }, []);

  useEffect(() => {
    const stop = followStore(reload);
    return () => {
      stop();
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
  }, [reload]);

  const change = useCallback(
    async (act: Act, added?: Row) => {
      changes.current += 1;
      unsaved.current += 1;
      setSaved((now) => (now && act(now)?.next) ?? now);
      // Sent before the read `savePress` waits for: a window closed right after Enter keeps the idea.
      if (added) void treeStore.set(`${ROW_PREFIX}${added.id}`, rowValue(added)).catch(() => {});
      const press = line.current.then(() => savePress(treeStore, act));
      line.current = press;
      const { kept, whole } = await press;
      unsaved.current -= 1;
      setRefused(!whole);
      reload();
      return kept;
    },
    [reload],
  );

  return { saved, refused, change };
}
