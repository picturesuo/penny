import type { PanelProps } from "@infinitary/contracts";
import { Row } from "@infinitary/ui";
import { useEffect, useMemo } from "react";
import * as m from "./messages.generated";
import { ranked, treeOf, unshown } from "./model";
import styles from "./panel.css";
import { useSaved } from "./saved";

/**
 * The idea tree on its rail (docs/idea-tree.md, "On the rail"): one line,
 * the tree's World row with the count of choices waiting for triage, which
 * opens the card. It takes no room until the tree has a row; with rows saved
 * and no tree to draw, it opens the card that says so.
 */
export default function IdeaTreePanel({ store, cards, rail }: PanelProps) {
  const { saved } = useSaved(store);
  const tree = useMemo(() => treeOf(saved?.rows ?? [], saved?.top ?? null), [saved]);
  const waiting = useMemo(
    () => ranked((saved?.choices ?? []).filter((choice) => tree.byId.has(choice.row))).length,
    [saved, tree],
  );
  const top = tree.top;
  const lost = saved ? unshown(saved, tree) : 0;

  useEffect(() => {
    if (!rail || !saved) return;
    rail.show(top !== null || lost > 0);
    rail.summarize(
      top && waiting > 0
        ? [{ text: m.pennyPanelToTriage({ count: waiting }), strong: true }]
        : null,
    );
  }, [rail, saved, top, lost, waiting]);

  if (!top && lost === 0) return null;
  const open = () =>
    void cards
      .emit({ id: "tree", view: "tree", title: m.pennyPanelTitle(), width: "wide", height: "fill" })
      .catch(() => "");
  return (
    <div className="fm-penny-rail">
      <style>{styles}</style>
      <Row
        title={top?.title ?? m.pennyPanelTitle()}
        tone={waiting > 0 ? "captain" : "ring"}
        toneLabel={m.pennyPanelToTriage({ count: waiting })}
        {...(waiting > 0 ? { trailing: m.pennyPanelToTriage({ count: waiting }) } : {})}
        onClick={open}
      />
    </div>
  );
}
