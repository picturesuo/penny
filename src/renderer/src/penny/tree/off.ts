import { useCallback, useEffect, useRef, useState } from "react";
import { OFF_PREFIX, type Off, offOf, type Row, type Tree } from "../../../../../penny/tree/model";
import { followStore, treeStore } from "./reach";

/**
 * What feels off (docs/idea-tree.md, "What feels off"): a person types it in
 * the window's field, the home searches, and the leaves that could cause it
 * light up.
 */
export type WhatIsOff = {
  /** What they said and the home's answer to it; null until they say something. */
  off: Off | null;
  /** The first words found nothing, so the field takes the answer to the one question back. */
  askedBack: boolean;
  /** The leaves found that are still in a tree, likeliest first. */
  found: Row[];
  say: (words: string) => void;
  clear: () => void;
};

export function useWhatIsOff(tree: Tree): WhatIsOff {
  const [off, setOff] = useState<Off | null>(null);
  /** The key of the ask the home has not answered yet. */
  const open = useRef<string | null>(null);

  const drop = useCallback(() => {
    const key = open.current;
    open.current = null;
    if (key) void treeStore.delete(key).catch(() => {});
  }, []);

  useEffect(() => {
    const read = () => {
      const key = open.current;
      if (!key) return;
      void treeStore.get(key).then(
        (value) => {
          const answered = offOf(value);
          if (key !== open.current || (!answered?.found && !answered?.failed)) return;
          setOff(answered);
          drop();
        },
        () => {},
      );
    };
    const stop = followStore(read, (key) => key === open.current);
    return () => {
      stop();
      drop();
    };
  }, [drop]);

  const askedBack = off?.found?.length === 0 && off.said.length === 1;

  const say = (words: string) => {
    drop();
    const said = askedBack ? [...off.said, words] : [words];
    const key = `${OFF_PREFIX}${crypto.randomUUID().slice(0, 8)}`;
    open.current = key;
    setOff({ said });
    void treeStore.set(key, { said }).catch(() => {
      if (open.current !== key) return;
      open.current = null;
      setOff({ said, failed: true });
    });
  };

  return {
    off,
    askedBack,
    found: (off?.found ?? []).flatMap((id) => tree.byId.get(id) ?? []),
    say,
    clear: () => {
      drop();
      setOff(null);
    },
  };
}
