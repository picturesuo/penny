import { heldEntryId } from "../../app/stack";
import { useShellStore } from "../../app/store";
import { focusWithRing } from "../../design";
import { treeHold } from "./hold";

export const TREE_ROWS = "[data-penny-rows]";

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

/** The window shows once the cards over it are gone, a frame or two later, and takes focus only then. */
function focusRows(frames: number): void {
  const rows = document.querySelector<HTMLElement>(TREE_ROWS);
  if (rows) focusWithRing(rows);
  if (rows && document.activeElement === rows) return;
  if (frames > 0) requestAnimationFrame(() => focusRows(frames - 1));
  else treeHold.set(false);
}
