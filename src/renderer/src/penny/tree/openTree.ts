import { heldEntryId } from "../../app/stack";
import { toFront } from "../../app/stackActions";
import { useShellStore } from "../../app/store";
import { focusWithRing } from "../../design";
import { treeHold } from "./hold";

export const TREE_ROWS = "[data-penny-rows]";

let coming = false;

/**
 * The tree was asked for and has not taken the keyboard yet. The search that
 * closes hands it to the main message first, which is not the person leaving.
 */
export const treeComing = (): boolean => coming;

/**
 * Brings the tree up with the keyboard in it, whatever stands over it: cards
 * wait behind it, and what the person opened themselves closes.
 */
export function openTree(): void {
  const shell = useShellStore.getState();
  if (shell.view !== "home") shell.setView("home");
  shell.closeConversation();
  for (const record of useShellStore.getState().records)
    useShellStore.getState().closeHeldEntry(heldEntryId(record));
  holdKeys();
  coming = true;
  focusRows(60);
}

/**
 * The keyboard is in the tree from now on. A card let through before then
 * waits again too, so one that left and comes back never lands on a key.
 */
export function holdKeys(): void {
  if (treeHold.on()) return;
  useShellStore.setState({ letThroughCardIds: [] });
  treeHold.set(true);
}

/** Brings up what the window names beside the tree, as the person's own press. */
export function openWaiting(id: string): void {
  const { records } = useShellStore.getState();
  const kept = records.find((held) => held.waits && heldEntryId(held) === id);
  if (kept && !("openCardId" in kept))
    useShellStore.setState((s) => ({
      ...toFront(s, { ...kept, waits: false }, (held) => held === kept),
      unreadCardIds: s.unreadCardIds.filter((unread) => unread !== id),
    }));
  else {
    useShellStore.setState({ records: records.filter((held) => held !== kept) });
    useShellStore.getState().focusCard(id);
  }
}

/** The window shows once the cards over it are gone, a frame or two later, and takes focus only then. */
function focusRows(frames: number): void {
  const rows = document.querySelector<HTMLElement>(TREE_ROWS);
  if (rows) focusWithRing(rows);
  if (rows && document.activeElement === rows) coming = false;
  else if (frames > 0) requestAnimationFrame(() => focusRows(frames - 1));
  else {
    coming = false;
    treeHold.set(false);
  }
}
