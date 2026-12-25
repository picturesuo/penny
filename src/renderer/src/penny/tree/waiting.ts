import { type Card, onStage } from "@shared/cards";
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
 * revisions and its closing work as they do for any other. These functions
 * read `treeHold` and write nothing; what they answer is written by the stack
 * slice (../../app/stackActions.ts), by `applyEvent` (../../app/store.ts) and
 * by `openWaiting` (./openTree.ts), which brings one up.
 */

const replaces = (held: OpenRecord) => (record: OpenRecord) => {
  if ("taskId" in held) return isTaskTab(record, held.taskId);
  if ("restartLock" in held) return "restartLock" in record;
  return heldEntryId(record) === heldEntryId(held);
};

/** Whether the card is one the stack can show: some wait off it for a merge or their author's answer. */
const staged = (cards: readonly Card[], id: string) =>
  cards.some((card) => card.id === id && onStage(card));

/** The records with `held` beside the tree; null when it comes up as ever: no hold, no such card on the stage, or the person has it up already. */
export function besideTree(
  s: Pick<StackState, "cards" | "heldBackCardIds" | "records">,
  held: OpenRecord,
): { records: OpenRecord[] } | null {
  const same = replaces(held);
  if (!treeHold.on() || s.records.some((record) => same(record) && !record.waits)) return null;
  if ("openCardId" in held) {
    const { openCardId: id } = held;
    if (!staged(s.cards, id) || stackOf(s).some((card) => card.id === id)) return null;
  }
  return { records: [{ ...held, waits: true }, ...s.records.filter((record) => !same(record))] };
}

/** What waits now, newest first, short of a card pointed at that has since left the stage. */
export const waitingNow = (s: Pick<StackState, "cards" | "records">): OpenRecord[] =>
  s.records.filter(
    (held) => held.waits && !("openCardId" in held && !staged(s.cards, held.openCardId)),
  );

/** What comes to the front once the tree lets go: the newest, never a panel's own card, which waits behind marked new. */
const leadOf = (s: StackState) => waitingNow(s).find((held) => !("panelCard" in held));

/** The waiting cards the first mate pointed at once the tree has let go, which a project focus lets through; `front` comes up shown. */
export function pointedAt(s: StackState): { cards: string[]; front: string | undefined } {
  if (treeHold.on()) return { cards: [], front: undefined };
  const cards = waitingNow(s).flatMap((held) => ("openCardId" in held ? [held.openCardId] : []));
  const lead = leadOf(s);
  const front = lead && "openCardId" in lead && !shownEntry(s) ? lead.openCardId : undefined;
  return { cards, front };
}

/** The stack with what waited on it, behind what the person had up (`wasUp`), and behind a card `pointedAt` brings to the front. */
export function waitedUp(s: StackState, wasUp: boolean): Partial<StackState> {
  if (treeHold.on() || !s.records.some((held) => held.waits)) return s;
  const records = s.records
    .filter((held) => !("openCardId" in held))
    .map((held) => (held.waits ? { ...held, waits: false } : held));
  const next = { ...s, records };
  const shown = stackOf(next);
  const lead = leadOf(s);
  if (!wasUp && lead && !("openCardId" in lead)) {
    const cardIndex = shown.findIndex((entry) => entry.id === heldEntryId(lead));
    return { records, cardIndex, listOpen: true, unreadCardIds: withoutShown(next, cardIndex) };
  }
  const cardIndex = indexKeeping(shown, stackEntry(s));
  const behind = wasUp || lead || stackEntry(s);
  return {
    records,
    cardIndex,
    ...(behind ? {} : { unreadCardIds: withoutShown(next, cardIndex) }),
  };
}
