/**
 * Whether the idea tree holds the keyboard (docs/idea-tree.md, "A card that
 * arrives"). While it does, the card stack holds every card back
 * (`holdOf`, app/stackActions.ts), so a card that arrives never comes up under
 * a key meant for the tree; the window names it on one line instead. The other
 * entries the app puts on the stack wait too (./waiting.ts); Settings, opened
 * by the first mate, does not. Its own module, with no imports, so the store
 * reads it without the window's code.
 */

let holding = false;
const listeners = new Set<() => void>();

export const treeHold = {
  on: (): boolean => holding,
  set(next: boolean): void {
    if (next === holding) return;
    holding = next;
    for (const listener of listeners) listener();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

let ready = false;

/** Whether there is a tree the window can show, which the Open idea tree command asks. */
export const treeReady = {
  on: (): boolean => ready,
  set(next: boolean): void {
    ready = next;
  },
};
