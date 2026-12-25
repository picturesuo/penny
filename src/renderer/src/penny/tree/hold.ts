/**
 * Whether the idea tree holds the keyboard (docs/idea-tree.md, "A card that
 * arrives"). While it does, the card stack holds every card back
 * (`holdOf`, app/stackActions.ts), and what else the app brings up by itself
 * waits here, so nothing that arrives comes up under a key meant for the
 * tree; the window names it on one line instead. Its own module, with no
 * imports, so the store reads it without the window's code.
 */

/** Something the app would have brought up, had the keyboard not been in the tree. */
export type Waiting = {
  id: string;
  title: string;
  /** Brings it up: `chosen` when the person asked for it here, else as it would have come by itself. */
  open: (chosen: boolean) => void;
};

let holding = false;
/** Oldest first, so the newest ends in front once they all come up. */
let waiting: readonly Waiting[] = [];
const listeners = new Set<() => void>();
const tell = () => {
  for (const listener of listeners) listener();
};

export const treeHold = {
  on: (): boolean => holding,
  set(next: boolean): void {
    if (next === holding) return;
    holding = next;
    tell();
  },
  /** Keeps `entry` beside the tree, in place of an earlier one with its id; false when the tree holds nothing back. */
  keep(entry: Waiting): boolean {
    if (!holding) return false;
    waiting = waiting.some(({ id }) => id === entry.id)
      ? waiting.map((one) => (one.id === entry.id ? entry : one))
      : [...waiting, entry];
    tell();
    return true;
  },
  waiting: (): readonly Waiting[] => waiting,
  /** Lets go of each one `match` names, and answers them. */
  drop(match: (entry: Waiting) => boolean = () => true): readonly Waiting[] {
    const gone = waiting.filter(match);
    if (gone.length === 0) return gone;
    waiting = waiting.filter((entry) => !gone.includes(entry));
    tell();
    return gone;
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
