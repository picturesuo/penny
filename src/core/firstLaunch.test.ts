import { describe, expect, it } from "vitest";
import { fakeHost } from "../../tests/helpers/bootedCore";
import { fakeClockEachTest, setup, tick } from "../../tests/helpers/firstmateHarness";
import { scratchDir } from "../../tests/helpers/scratchDirs";
import { startFirstLaunch } from "./firstLaunch";
import { CardDrafts } from "./orchestrator/cardDrafts";
import { FIRSTMATE_SIGN_IN_CARD_ID } from "./orchestrator/hostCards";
import { CardStore } from "./storage/cardStore";

fakeClockEachTest();

/**
 * What can happen on a computer before anyone signs in, and the two things
 * that end it. `notice` is a wake the first mate cannot take, such as a disk
 * filling up; `account` is a saved sign-in that cannot answer yet, so the
 * gate stays up.
 */
const EVENTS = [
  "notice",
  "other card",
  "project",
  "device",
  "restart",
  "account",
  "message",
] as const;
type Event = (typeof EVENTS)[number];

/** The app's own first launch over its own first mate, on a home with no model to answer. */
function home(beforeThisVersion?: "sign-in card left up") {
  const host = fakeHost(scratchDir("penny-first-launch-"));
  let accounts = false;
  let device = false;
  let project = false;
  let notices = 0;
  let accepted = () => {};
  const boot = (db?: ReturnType<typeof setup>["db"]) =>
    setup({
      availableModels: () => [],
      onCaptainTurnAccepted: () => accepted(),
      ...(db ? { db } : {}),
    });
  const launch = (t: ReturnType<typeof setup>) => {
    const first = startFirstLaunch({
      host: { app: { ...host.host.app, sourceOnOwnData: true } },
      paths: t.paths,
      standIns: {},
      settings: t.settings,
      routing: { firstmateRoutableModels: () => [], availableModels: () => [] },
      flagship: {
        servesFirstmate: () => true,
        standsOnCutOff: () => false,
        resolveAccountId: () => undefined,
        pause: () => undefined,
      },
      localOrchestrator: { seat: () => undefined },
      vault: {
        list: () => [],
        customUnchecked: () => [],
        availableModelsByAccount: () => [],
        mayHoldAccounts: () => accounts,
      },
      auth: { customProviderModels: () => [] },
      firstmate: t.agent,
      tasks: t.tasks,
      cards: new CardStore(t.db),
      repos: { hasProject: () => project },
      hasConnections: () => device,
      supervisor: t.supervisor,
      cardDrafts: new CardDrafts(t.db, () => {}),
      sharing: { record: () => {} },
      deviceSetup: { readsGate: () => {}, firstmateAnswers: () => {} },
      now: () => Date.now(),
      emit: () => {},
    });
    accepted = () => first.captainTurnAccepted();
    first.begin();
    return first;
  };
  const wake = (t: ReturnType<typeof setup>) => {
    notices += 1;
    const id = `disk-warning:home:${notices}`;
    t.agent.notifyOp(
      {
        once: id,
        facts: {
          kind: "disk-filling",
          computerId: null,
          label: "This computer",
          warningId: id,
          volumes: [],
        },
      },
      "agent",
    );
  };
  return {
    async start() {
      let t = boot();
      if (beforeThisVersion) {
        // The version before raised the card for the same notice, as no first launch spoke yet.
        wake(t);
        await tick();
        expect(t.supervisor.cards.has(FIRSTMATE_SIGN_IN_CARD_ID)).toBe(true);
        t = boot(t.db);
      }
      let first = launch(t);
      const does: Record<Event, () => void> = {
        notice: () => wake(t),
        "other card": () =>
          t.supervisor.cards.hostCards.raiseHostCard({
            id: "card-consent",
            title: "Add the plugin?",
            meta: "firstmate",
            body: "<p>It asks to read your tasks.</p>",
            actions: [{ id: "add", label: "Add it", variant: "primary" }],
          }),
        project: () => {
          project = true;
        },
        device: () => {
          device = true;
        },
        restart: () => {
          t = boot(t.db);
          first = launch(t);
        },
        account: () => {
          accounts = true;
        },
        message: () => void t.agent.converse("Where do I start?"),
      };
      return {
        async happens(event: Event) {
          does[event]();
          await tick();
        },
        beforeSignIn: () => first.firstRun.view().beforeSignIn === true,
        asksForSignIn: () => t.supervisor.cards.has(FIRSTMATE_SIGN_IN_CARD_ID),
        waitingNotices: () =>
          t.db
            .prepare("SELECT 1 FROM inbox WHERE recipient = 'firstmate' AND delivered_at IS NULL")
            .all().length,
      };
    },
  };
}

// Source: the user's ask that Penny opens on its own first open until someone signs in, also
// after a memory, disk or other notice reached the first mate (docs/first-launch.md, "Before
// anyone signs in").
describe("before anyone signs in", () => {
  it("a notice waits for the sign-in and puts up no card, and asks for it once a message was sent", async () => {
    const app = await home().start();
    await app.happens("notice");
    expect(app.beforeSignIn()).toBe(true);
    expect(app.asksForSignIn()).toBe(false);
    expect(app.waitingNotices()).toBe(1);
    await app.happens("message");
    expect(app.beforeSignIn()).toBe(false);
    expect(app.asksForSignIn()).toBe(true);
  });

  // Formal verification (bounded): until a model account is saved or a message is sent, the home
  // says nobody has signed in and the first mate's sign-in card is not up, whatever happened
  // before and in whatever order; after either, the home never says so again.
  it("holds over every order of up to 3 events, on a new home and on one an earlier version left the card on", async () => {
    const orders = EVENTS.flatMap((a) =>
      EVENTS.flatMap((b) => EVENTS.map((c): Event[] => [a, b, c])),
    );
    let steps = 0;
    for (const left of [undefined, "sign-in card left up"] as const)
      for (const order of orders) {
        const app = await home(left).start();
        let before = true;
        expect([left, app.beforeSignIn(), app.asksForSignIn()]).toEqual([left, true, false]);
        for (const [at, event] of order.entries()) {
          await app.happens(event);
          before &&= event !== "account" && event !== "message";
          const so = `${left ?? "new"}: ${order.slice(0, at + 1).join(", ")}`;
          expect(`${so}: ${app.beforeSignIn()}`).toBe(`${so}: ${before}`);
          if (before) expect(`${so}: ${app.asksForSignIn()}`).toBe(`${so}: false`);
          steps += 1;
        }
      }
    expect(steps).toBe(2 * 7 ** 3 * 3);
  }, 120_000);
});
