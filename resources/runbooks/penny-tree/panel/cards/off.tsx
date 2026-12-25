import type { PanelProps } from "@infinitary/contracts";
import { type Ref, useCallback, useEffect, useRef, useState } from "react";
import * as m from "../messages.generated";
import { changesWith, OFF_PREFIX, type Off, offOf, reasonFor, type Row, type Tree } from "../model";

/**
 * What feels off (docs/idea-tree.md, "What feels off"): a person types it in
 * the card's own field, and up to three leaves that could cause it stand in
 * the rows' place, each with who asked, why, and what else changes with it.
 */

export type WhatIsOff = {
  /** The field takes what feels off, not an idea. */
  asking: boolean;
  setAsking: (asking: boolean) => void;
  /** What they said and the home's answer to it; null until they say something. */
  off: Off | null;
  /** The first words found nothing, so the field takes the answer to the one question back. */
  askedBack: boolean;
  /** The leaves found that are still in a tree, likeliest first. */
  found: Row[];
  say: (words: string) => void;
};

export function useWhatIsOff(store: PanelProps["store"], tree: Tree): WhatIsOff {
  const [asking, setOn] = useState(false);
  const [off, setOff] = useState<Off | null>(null);
  /** The key of the ask the home has not answered yet. */
  const open = useRef<string | null>(null);

  const drop = useCallback(() => {
    const key = open.current;
    open.current = null;
    if (key) void store.delete(key).catch(() => {});
  }, [store]);

  useEffect(() => {
    const stop = store.subscribe((key) => {
      if (key !== open.current) return;
      void store.get(key).then(
        (value) => {
          const answered = offOf(value);
          if (key !== open.current || (!answered?.found && !answered?.failed)) return;
          setOff(answered);
          drop();
        },
        () => {},
      );
    });
    return () => {
      stop();
      drop();
    };
  }, [store, drop]);

  const askedBack = off?.found?.length === 0 && off.said.length === 1;

  const say = (words: string) => {
    drop();
    const said = askedBack ? [...off.said, words] : [words];
    const key = `${OFF_PREFIX}${crypto.randomUUID().slice(0, 8)}`;
    open.current = key;
    setOff({ said });
    void store.set(key, { said }).catch(() => {
      if (open.current !== key) return;
      open.current = null;
      setOff({ said, failed: true });
    });
  };

  return {
    asking,
    setAsking: (on) => {
      drop();
      setOff(null);
      setOn(on);
    },
    off,
    askedBack,
    found: (off?.found ?? []).flatMap((id) => tree.byId.get(id) ?? []),
    say,
  };
}

export const offRowId = (id: string) => `fm-penny-off-${id}`;

/** What they said, then the leaves that could cause it or what became of the search. */
export function OffRows({
  tree,
  whatIsOff: { off, found, askedBack },
  selected,
  rows,
  choose,
}: {
  tree: Tree;
  whatIsOff: WhatIsOff;
  selected: Row | undefined;
  rows: Ref<HTMLDivElement>;
  choose: (row: Row) => void;
}) {
  if (!off) return null;
  const note = off.failed
    ? m.pennyPanelOffFailed()
    : !off.found
      ? m.pennyPanelOffLooking()
      : askedBack
        ? m.pennyPanelOffWhere()
        : found.length === 0
          ? m.pennyPanelOffNothing()
          : null;
  return (
    <>
      <div className="fm-penny-tree-off-said" data-penny-off-said="">
        {off.said.join(" · ")}
      </div>
      <div className="fm-penny-tree-off-note" data-penny-off-note="" role="status">
        {note}
      </div>
      <div
        className="fm-penny-tree-rows"
        data-penny-off=""
        ref={rows}
        role="listbox"
        tabIndex={0}
        aria-label={m.pennyPanelOffAsk()}
        aria-activedescendant={selected ? offRowId(selected.id) : undefined}
      >
        {found.map((row) => {
          const reason = reasonFor(tree, row.id);
          const from = [reason?.owner, reason?.source].filter(Boolean).join(" · ");
          const also = changesWith(tree, row.id);
          return (
            // biome-ignore lint/a11y/useKeyWithClickEvents: the card's own keys move and open it
            <div
              key={row.id}
              id={offRowId(row.id)}
              className="fm-penny-tree-row fm-penny-tree-off"
              role="option"
              tabIndex={-1}
              aria-selected={row.id === selected?.id}
              data-penny-leaf={row.id}
              data-review={row.review}
              data-selected={row.id === selected?.id ? "" : undefined}
              onClick={() => choose(row)}
            >
              <span data-penny-title="">{row.title}</span>
              <span
                className="fm-penny-tree-off-from"
                data-penny-from=""
                data-kind={reason?.source ? undefined : "missing"}
              >
                {reason?.source ? from : [from, m.pennyPanelWhyMissing()].filter(Boolean).join(" · ")}
              </span>
              <span className="fm-penny-tree-off-from" data-penny-also={also.length}>
                {also.length > 0
                  ? m.pennyPanelOffAlso({ titles: also.map(({ title }) => title).join(" · ") })
                  : m.pennyPanelOffAlone()}
              </span>
            </div>
          );
        })}
      </div>
    </>
  );
}
