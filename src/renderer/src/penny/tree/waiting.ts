import {
  heldEntryId,
  indexKeeping,
  isTaskTab,
  type OpenRecord,
  type StackState,
  shownEntry,
  stackEntry,
  stackOf,
  withoutShown,
} from "../../app/stack";
import { treeHold } from "./hold";

/**
 * What the app brings up by itself while the idea tree holds the keyboard
 * (docs/idea-tree.md, "A card that arrives"): it joins the stack's own
 * records marked `waits`, which keeps it off the stage, so its id, its
 * revisions and its closing work as they do for any other. Pure; the store's
 * stack slice is its one writer.
 */

const replaces = (held: OpenRecord) => (record: OpenRecord) => {
  if ("taskId" in held) return isTaskTab(record, held.taskId);
  if ("restartLock" in held) return "restartLock" in record;
  return heldEntryId(record) === heldEntryId(held);
};

/** The records with `held` beside the tree; null when it comes up as ever: no hold, no such card, or the person has it up already. */
export function besideTree(
  s: Pick<StackState, "cards" | "heldBackCardIds" | "records">,
  held: OpenRecord,
): { records: OpenRecord[] } | null {
  const same = replaces(held);
  if (!treeHold.on() || s.records.some((record) => same(record) && !record.waits)) return null;
  if ("openCardId" in held) {
    const { openCardId: id } = held;
    if (!s.cards.some((card) => card.id === id) || stackOf(s).some((card) => card.id === id))
      return null;
  }
  return { records: [{ ...held, waits: true }, ...s.records.filter((record) => !same(record))] };
}

/** The waiting cards the first mate pointed at once the tree has let go, which a project focus lets through; `front` comes up shown. */
export function pointedAt(s: StackState): { cards: string[]; front: string | undefined } {
  const waited = treeHold.on() ? [] : s.records.filter((held) => held.waits);
  const cards = waited.flatMap((held) => ("openCardId" in held ? [held.openCardId] : []));
  const newest = waited[0];
  const front = newest && "openCardId" in newest && !shownEntry(s) ? newest.openCardId : undefined;
  return { cards, front };
}

/**
 * The stack with what waited on it: the newest in front, unless the person
 * had something up (`wasUp`) or it is a panel's own card, which never comes
 * over another.
 */
export function waitedUp(s: StackState, wasUp: boolean): Partial<StackState> {
  const newest = s.records.find((held) => held.waits);
  if (treeHold.on() || !newest) return s;
  const records = s.records
    .filter((held) => !("openCardId" in held))
    .map((held) => (held.waits ? { ...held, waits: false } : held));
  const next = { ...s, records };
  if (wasUp || "panelCard" in newest) {
    const cardIndex = indexKeeping(stackOf(next), stackEntry(s));
    return stackEntry(s)
      ? { records, cardIndex }
      : { records, cardIndex, unreadCardIds: withoutShown(next, cardIndex) };
  }
  return { records, cardIndex: 0, listOpen: true, unreadCardIds: withoutShown(next, 0) };
}
