import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { heldEntryId, shownEntry, stackOf } from "../../app/stack";
import { useShellStore } from "../../app/store";
import { card, DECIDE, resetShell } from "../../app/storeTestKit";
import { openPanelCards } from "../../plugins/panelCards";
import { treeHold } from "./hold";
import { openTree, openWaiting } from "./openTree";
import { waitingNow } from "./waiting";

/** Every order of up to this many events is tried. */
const LONGEST = 5;

const CARDS = [
  card({
    id: "merge",
    status: "ready",
    title: "The week board is ready to merge",
    actions: DECIDE,
  }),
  card({ id: "bill", status: "ready", title: "Pay the printing bill", actions: DECIDE }),
];

const NOTE = "panel-card:desk/note";

let stop = () => {};
beforeAll(() => {
  vi.stubGlobal("window", { infinitary: { cards: { markSeen: async () => {} } } });
  // No window is drawn here, so the tree's command finds no rows to put the keyboard on.
  vi.stubGlobal("document", { querySelector: () => null, activeElement: null });
  vi.stubGlobal("HTMLElement", class {});
  vi.stubGlobal("requestAnimationFrame", () => 0);
  // As the store does once the window starts (app/store.ts).
  stop = treeHold.subscribe(() => useShellStore.getState().applyHold());
});
afterAll(() => {
  stop();
  // The next file in this worker shares these modules: held on, no card would come up there.
  treeHold.set(false);
  resetShell();
  vi.unstubAllGlobals();
});
beforeEach(() => {
  treeHold.set(false);
  resetShell();
});

/**
 * docs/idea-tree.md, "A card that arrives": while the keyboard is in the tree,
 * no card, record or lock the app brings up stands where a key would answer
 * it - Settings opened by the first mate is the exception - short of what
 * the person opened since the keyboard went there; and nothing is lost by it.
 */
it("shows nothing over the tree while the keyboard is in it, in every order of events", () => {
  const shell = () => useShellStore.getState();
  const waits = () => waitingNow(shell()).map(heldEntryId);
  let waiting: typeof CARDS = [];
  /** What the app brought up since the keyboard went into the tree, or before it. */
  let brought = new Set<string>();
  let opened = new Set<string>();
  let locks = 0;
  let inTree = false;
  /** Whether the panel's card, put up by itself, has been shown since. */
  let noteSeen = false;
  const flip = (entry: (typeof CARDS)[number]) => () => {
    waiting = waiting.includes(entry)
      ? waiting.filter((one) => one !== entry)
      : [...waiting, entry];
    shell().applyCards(waiting);
  };
  const events: Record<string, () => void> = {
    "the keyboard goes into the tree": () => {
      if (inTree) return;
      inTree = true;
      // The command closes what the person opened over the tree themselves.
      opened = new Set();
      brought = new Set();
      openTree();
    },
    "the keyboard leaves the tree": () => {
      const up = shownEntry(shell())?.id;
      const pointed = waits().some((id) => id !== NOTE);
      inTree = false;
      treeHold.set(false);
      if (!up && pointed && shownEntry(shell())?.id === NOTE)
        throw new Error("A panel's card came up in front of what the first mate showed");
      if (up && shownEntry(shell())?.id !== up) throw new Error(`Leaving the tree took ${up} away`);
    },
    "the merge card comes or goes": flip(CARDS[0] as (typeof CARDS)[number]),
    "the bill comes or goes": flip(CARDS[1] as (typeof CARDS)[number]),
    "the first mate shows the merge card": () =>
      shell().applyEvent({ type: "open_card_shown", cardId: "merge" }),
    "the first mate shows a past card": () => {
      brought.add("past:plan");
      shell().applyEvent({ type: "past_card_shown", cardId: "plan" });
    },
    "the first mate shows a task record": () => {
      brought.add("record:t1");
      shell().applyEvent({ type: "task_record_shown", taskId: "t1" });
    },
    "a panel puts up a card by itself": () => {
      if (!brought.has(NOTE)) noteSeen = false;
      brought.add(NOTE);
      shell().emitPanelCard("desk", { id: "note", view: "note", title: "Shop hours" }, false);
      // docs/ui-plugins.md: `cards.open()` lists the panel's open cards, one that waits among them.
      if (openPanelCards("desk")[0]?.id !== "note") throw new Error("The panel lost its own card");
    },
    "Secrets locks or opens again": () => {
      const locked = [...brought].find((id) => id.startsWith("restart-lock:"));
      if (locked) brought.delete(locked);
      else brought.add(`restart-lock:${++locks}`);
      shell().showRestartLock(
        locked ? undefined : { id: String(locks), computer: "Studio", takesPassword: true },
      );
    },
    "the person opens what is named beside the tree": () => {
      const id = waits()[0] ?? shell().heldBackCardIds[0];
      if (!id) return;
      openWaiting(id);
      const up = shownEntry(shell())?.id ?? "nothing";
      if (!up.startsWith(id)) throw new Error(`Opening ${id} brought up ${up}`);
      opened.add(up);
    },
  };
  const names = Object.keys(events);
  let tried = 0;
  let heldBack = 0;
  let shown = 0;
  for (let code = 0; code < names.length ** LONGEST; code++) {
    inTree = false;
    treeHold.set(false);
    resetShell();
    waiting = [];
    opened = new Set();
    brought = new Set();
    shell().applyCards([]);
    const order: string[] = [];
    for (let step = 0, rest = code; step < LONGEST; step++) {
      const name = names[rest % names.length] as string;
      rest = Math.floor(rest / names.length);
      order.push(name);
      events[name]?.();
      const up = shownEntry(shell());
      if (up) shown += 1;
      // docs/ui-plugins.md: a panel's card that came by itself waits behind, marked new.
      if (up?.id === NOTE) noteSeen = true;
      if (brought.has(NOTE) && !noteSeen && !shell().unreadCardIds.includes(NOTE))
        throw new Error(`The panel's card is new no more after: ${order.join(", ")}`);
      if (!inTree) {
        const there = new Set(stackOf(shell()).map(({ id }) => id));
        const lost = [...waiting.map(({ id }) => id), ...brought].filter((id) => !there.has(id));
        if (lost.length > 0) throw new Error(`${lost} never came up after: ${order.join(", ")}`);
        if (there.size > 0 && !up) throw new Error(`Nothing is up after: ${order.join(", ")}`);
        continue;
      }
      heldBack += shell().heldBackCardIds.length + waits().length;
      if (up && !opened.has(up.id))
        throw new Error(`${up.id} is over the tree after: ${order.join(", ")}`);
    }
    tried += 1;
  }
  expect(tried).toBe(100_000);
  expect(heldBack).toBeGreaterThan(0);
  expect(shown).toBeGreaterThan(0);
}, 60_000);

// docs/idea-tree.md: "Open brings it up", so a card the stack cannot show is never named.
it("names no card that waits off the stack for its author's answer", () => {
  const shell = () => useShellStore.getState();
  const [merge, bill] = CARDS as [(typeof CARDS)[number], (typeof CARDS)[number]];
  shell().applyCards([{ ...merge, awaiting: "answer" }, bill]);
  openTree();
  shell().applyEvent({ type: "open_card_shown", cardId: merge.id });
  expect(waitingNow(shell())).toEqual([]);
  shell().applyEvent({ type: "open_card_shown", cardId: bill.id });
  expect(waitingNow(shell()).map(heldEntryId)).toEqual([bill.id]);
  shell().applyCards([merge, { ...bill, awaiting: "answer" }]);
  expect(waitingNow(shell())).toEqual([]);
});
