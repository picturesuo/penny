import * as m from "@shared/i18n/messages.generated";
import { drawsInfinitaryStage } from "@shared/pennyStage";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { runningAdd } from "../accounts/signInFlight";
import { FirstRunGate } from "../app/FirstRunGate";
import { useShellStore } from "../app/store";
import { Button } from "../design";
import { focusWithRing } from "../design/focus";
import { useFollowAdded } from "../devices/useFollowAdded";
import { isView, leftLine } from "../devices/viewWords";
import "./penny.css";

/** Where the first open stands: the idea box, the ask to sign in, or Infinitary's gate opened at one of its choices. */
type Step = "idea" | "sign-in" | "providers" | "elsewhere";

/**
 * The gate as Penny shows it. A home that runs its own first mate gets
 * Penny's first open until someone signs in, whatever the app did by itself
 * meanwhile; every other gate - a last account removed after a first message,
 * a connection to check again, a window on another computer's first mate - is
 * Infinitary's.
 */
export function PennyGate() {
  const open = useShellStore((s) => s.firstRun?.gateOpen === true);
  const beforeSignIn = useShellStore((s) => s.firstRun?.beforeSignIn === true);
  const view = useShellStore((s) => isView(s.thisMac));
  // A sign-in that saved its account ends `beforeSignIn` before the gate closes:
  // the first open stays until then, so the running sign-in is never dropped.
  const [first, setFirst] = useState(false);
  const asks = open && beforeSignIn && !view && !drawsInfinitaryStage();
  if (asks && !first) setFirst(true);
  if (!open && first) setFirst(false);
  return first || asks ? <PennyFirstOpen /> : <FirstRunGate />;
}

/**
 * Penny's first open: its icon (PennyMark), one box for the idea and one
 * example, then the ask to sign in under the idea. The idea is the main
 * message itself, so it outlasts every step, a reload for an update waits for
 * it as for any unsent words, and it stands in the message box, unsent, once
 * the person has signed in.
 */
function PennyFirstOpen() {
  const idea = useShellStore((s) => s.inputText);
  const setIdea = useShellStore((s) => s.setInputText);
  // A window drawn again while a sign-in runs goes on where that sign-in is.
  const [step, setStep] = useState<Step>(() => (runningAdd() ? "providers" : "idea"));
  const root = useRef<HTMLDivElement>(null);
  const words = idea.trim();
  const left = useShellStore((s) => (s.thisMac?.role === "home" ? s.thisMac.left : null));
  // A computer that added this one takes it over only while a step asks; the gate's own steps ask themselves.
  useFollowAdded(step === "idea" || step === "sign-in", true);

  useEffect(
    () => () => {
      const shell = useShellStore.getState();
      if (shell.firstRun?.gateOpen !== false || !shell.inputText) return;
      shell.beginDraft(shell.inputText);
      // The next draft of the app's own replaces the last one's words: the idea is the person's.
      useShellStore.setState({ draftLead: null });
    },
    [],
  );

  useLayoutEffect(() => {
    const drawn = root.current;
    if (!drawn) return;
    const box = drawn.querySelector<HTMLInputElement>("[data-penny-idea]");
    if (box) {
      box.focus();
      box.setSelectionRange(box.value.length, box.value.length);
      return;
    }
    // The providers are read when their step opens, so their first button may come later.
    const land = () => {
      const start = drawn.querySelector<HTMLElement>(START_OF[step]);
      if (start) focusWithRing(start);
      return start !== null;
    };
    if (land()) return;
    const watch = new MutationObserver(() => {
      if (land()) watch.disconnect();
    });
    watch.observe(drawn, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, [step]);

  const back = () => setStep(step === "providers" ? "sign-in" : "idea");
  useEffect(() => {
    const drawn = root.current;
    if (!drawn || step === "idea") return;
    const down = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      // A choice just opened took its own button away, and the focus with it.
      const from = event.target as Node;
      if (from !== document.body && !drawn.contains(from)) return;
      // A sign-in or a computer's setup keeps its own Cancel and Back.
      if (runningAdd() || drawn.querySelector("[data-sign-in-step]")) return;
      if (step === "sign-in") {
        event.preventDefault();
        setStep("idea");
        return;
      }
      // The gate hides its Back while a join is under way, which has its own Cancel.
      const gateBack = drawn.querySelector<HTMLElement>("[data-gate-back]");
      if (!gateBack) return;
      event.preventDefault();
      focusWithRing(gateBack);
      gateBack.click();
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, [step]);

  if (step === "providers" || step === "elsewhere") {
    return (
      <div ref={root} className="penny-first" data-penny-first={step}>
        <FirstRunGate
          opening={{
            choice: step === "providers" ? "here" : "ask",
            title: step === "providers" ? words : m.pennyOpenElsewhere(),
            onBack: back,
          }}
        />
      </div>
    );
  }

  return (
    <div ref={root} className="penny-first" data-penny-first={step} data-first-run-gate="open">
      {step === "idea" ? (
        <form
          className="penny-ask"
          onSubmit={(event) => {
            event.preventDefault();
            if (words) setStep("sign-in");
          }}
        >
          <label className="penny-unseen" htmlFor="penny-idea" data-gate-title="">
            {m.pennyOpenAsk()}
          </label>
          <input
            id="penny-idea"
            data-penny-idea=""
            autoComplete="off"
            placeholder={m.pennyOpenAsk()}
            value={idea}
            onChange={(event) => setIdea(event.target.value)}
          />
          {words ? (
            <button type="submit" className="penny-link" data-penny-go="">
              {m.recordContinue()}
            </button>
          ) : (
            <button
              type="button"
              className="penny-link"
              data-penny-example=""
              onClick={() => {
                setIdea(m.pennyOpenExample());
                setStep("sign-in");
              }}
            >
              {m.pennyOpenExample()}
            </button>
          )}
        </form>
      ) : (
        <div className="penny-topic">
          <div className="penny-topic-head">
            <h1 data-gate-title="">{words}</h1>
            <button
              type="button"
              className="penny-edit"
              data-penny-edit=""
              aria-label={m.pennyOpenEdit()}
              title={m.pennyOpenEdit()}
              onClick={back}
            >
              {pencil}
            </button>
          </div>
          <div className="penny-twig">
            <Button
              size="lg"
              data-gate-choice="here"
              style={{ borderRadius: 24, whiteSpace: "normal" }}
              onClick={() => setStep("providers")}
            >
              {m.pennyOpenSignIn()}
            </Button>
          </div>
        </div>
      )}
      <div className="penny-foot">
        {step === "idea" && left && <p data-left-mac={left.reason}>{leftLine(left)}</p>}
        <button
          type="button"
          className="penny-elsewhere"
          data-penny-elsewhere=""
          onClick={() => setStep("elsewhere")}
        >
          {m.pennyOpenElsewhere()}
        </button>
      </div>
    </div>
  );
}

const START_OF: Readonly<Record<Step, string>> = {
  idea: "[data-penny-idea]",
  "sign-in": '[data-gate-choice="here"]',
  providers: "[data-connect-provider]",
  elsewhere: "[data-gate-choice]",
};

const pencil = (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
  </svg>
);
