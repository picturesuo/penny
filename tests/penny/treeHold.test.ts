import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { shownEntry } from "../../src/renderer/src/app/stack";
import { useShellStore } from "../../src/renderer/src/app/store";
import { card, DECIDE, resetShell } from "../../src/renderer/src/app/storeTestKit";
import { treeHold } from "../../src/renderer/src/penny/tree/hold";
import { holdKeys } from "../../src/renderer/src/penny/tree/openTree";

/** Every order of up to this many events is tried. */
const LONGEST = 6;

const CARDS = [
  card({
    id: "merge",
    status: "ready",
    title: "The week board is ready to merge",
    actions: DECIDE,
  }),
  card({ id: "bill", status: "ready", title: "Pay the printing bill", actions: DECIDE }),
];

let stop = () => {};
beforeAll(() => {
  vi.stubGlobal("window", { infinitary: { cards: { markSeen: async () => {} } } });
  // As the store does once the window starts (app/store.ts).
  stop = treeHold.subscribe(() => useShellStore.getState().applyHold());
});
afterAll(() => {
  stop();
  vi.unstubAllGlobals();
});
beforeEach(() => {
  treeHold.set(false);
  resetShell();
});

/**
 * docs/idea-tree.md, "A card that arrives": while the keyboard is in the tree,
 * no card stands where a key would answer it, short of one the person opened
 * since the keyboard went there.
 */
it("shows no card over the tree while the keyboard is in it, in every order of events", () => {
  const shell = () => useShellStore.getState();
  let waiting: typeof CARDS = [];
  let opened = new Set<string>();
  const without = (id: string) => waiting.filter((entry) => entry.id !== id);
  const flip = (entry: (typeof CARDS)[number]) => () => {
    waiting = waiting.includes(entry) ? without(entry.id) : [...waiting, entry];
    shell().applyCards(waiting);
  };
  const events: Record<string, () => void> = {
    "the keyboard goes into the tree": () => {
      if (!treeHold.on()) opened = new Set();
      holdKeys();
    },
    "the keyboard leaves the tree": () => treeHold.set(false),
    "the merge card comes or goes": flip(CARDS[0] as (typeof CARDS)[number]),
    "the bill comes or goes": flip(CARDS[1] as (typeof CARDS)[number]),
    "the person opens the card named beside the tree": () => {
      const id = shell().heldBackCardIds[0];
      if (!id) return;
      opened.add(id);
      shell().focusCard(id);
    },
  };
  const names = Object.keys(events);
  let tried = 0;
  let heldBack = 0;
  let shown = 0;
  for (let code = 0; code < names.length ** LONGEST; code++) {
    treeHold.set(false);
    resetShell();
    waiting = [];
    opened = new Set();
    shell().applyCards([]);
    const order: string[] = [];
    for (let step = 0, rest = code; step < LONGEST; step++) {
      const name = names[rest % names.length] as string;
      rest = Math.floor(rest / names.length);
      order.push(name);
      events[name]?.();
      const up = shownEntry(shell());
      if (up) shown += 1;
      if (!treeHold.on()) {
        // Nothing is lost by the hold: once it ends, a card that waits is up.
        if (waiting.length > 0 && !up) throw new Error(`No card is up after: ${order.join(", ")}`);
        continue;
      }
      heldBack += shell().heldBackCardIds.length;
      if (up && !opened.has(up.id))
        throw new Error(`${up.id} is over the tree after: ${order.join(", ")}`);
    }
    tried += 1;
  }
  expect(tried).toBe(15_625);
  expect(heldBack).toBeGreaterThan(0);
  expect(shown).toBeGreaterThan(0);
});
