import type { Card } from "@shared/cards";
import { formatNumber } from "@shared/i18n/format";
import * as m from "@shared/i18n/messages.generated";
import { type ReactNode, useEffect, useState } from "react";
import {
  automateOpen,
  type Choice,
  type Level,
  leavesOf,
  meterOf,
  needOf,
  OPTIONS_MAX,
  type Row,
  reasonFor,
  stepsOf,
  type TaskState,
  type Tree,
  whyMissing,
} from "../../../../../penny/tree/model";
import { focusHoldsBack } from "../../app/projectFocus";
import { heldEntryId, type OpenRecord, panelCardTitle } from "../../app/stack";
import { useShellStore } from "../../app/store";
import { prefersReducedMotion } from "../../character/reducedMotion";
import { openWaiting } from "./openTree";
import type { IdeaTree, LeafState } from "./useIdeaTree";

/** From this many cut rows on, the add-back meter says whether enough came back. */
const METER_FROM = 10;

export const LEVEL_WORDS: Record<Level, () => string> = {
  world: m.pennyTreeLevelWorld,
  secret: m.pennyTreeLevelSecret,
  who: m.pennyTreeLevelWho,
  need: m.pennyTreeLevelNeed,
  part: m.pennyTreeLevelPart,
  piece: m.pennyTreeLevelPiece,
};

export const STATE_WORDS: Record<LeafState, () => string> = {
  built: m.pennyTreeBuilt,
  doing: m.pennyTreeDoing,
  open: m.pennyTreeToBuild,
};

const STEPS = [
  m.pennyTreeStepQuestion,
  m.pennyTreeStepDelete,
  m.pennyTreeStepSimplify,
  m.pennyTreeStepSpeedUp,
  m.pennyTreeStepAutomate,
];

const UNDO_WORDS = {
  easy: m.pennyTreeUndoEasy,
  medium: m.pennyTreeUndoMedium,
  hard: m.pennyTreeUndoHard,
};

const REACH_WORDS = {
  you: m.pennyTreeReachYou,
  contributors: m.pennyTreeReachContributors,
  everyone: m.pennyTreeReachEveryone,
};

const TASK_WORDS: Record<TaskState, () => string> = {
  waits: m.pennyTreeTaskWaits,
  runs: m.pennyTreeTaskRuns,
  done: m.pennyTreeTaskDone,
  dropped: m.pennyTreeTaskDropped,
};

/** Why a row is there, shortest first line first: who asked and why, the need it serves, what became of it. */
export function whyOf(idea: IdeaTree, row: Row): string[] {
  const { tree } = idea;
  const reason = reasonFor(tree, row.id);
  const need = needOf(tree, row.id);
  const from = [reason?.owner, reason?.source].filter(Boolean).join(" · ");
  const link = idea.linkOf(row);
  const task = row.task
    ? link
      ? `${row.task} · ${TASK_WORDS[link.state]()}`
      : row.task
    : row.asked === undefined
      ? null
      : m.pennyTreeTaskAsked();
  return [
    from || null,
    need && whyMissing(need) ? m.pennyTreeWhyMissing() : null,
    need && need.id !== row.id ? need.title : null,
    row.mark === "picked"
      ? m.pennyTreeYouPicked()
      : row.mark === "said"
        ? m.pennyTreeYouSaid()
        : null,
    task,
    ...(row.words ?? []).map((words) => m.pennyTreeBefore({ words })),
  ].filter((line): line is string => line !== null);
}

/** The one place to read: what needs the person, else the leaf they point at, else the count. */
export function Reading({ idea, away }: { idea: IdeaTree; away: boolean }) {
  return (
    <div className="penny-say" data-penny-say="">
      <WaitingCard away={away} />
      <Said idea={idea} />
      {idea.canUndo && (idea.mode === "leaf" || (idea.mode === "whole" && !idea.pointed)) ? (
        <Link act="undo" keys="U" press={idea.undo}>
          {m.pennyTreeUndo()}
        </Link>
      ) : null}
      {idea.lost > 0 ? (
        <p className="penny-small" data-warn="" data-penny-unshown={idea.lost}>
          {m.pennyTreeUnshown({ count: idea.lost })}
        </p>
      ) : null}
      {idea.refused ? (
        <p className="penny-small" data-warn="" role="status" data-penny-refused="">
          {m.pennyTreeNotSaved()}
        </p>
      ) : null}
    </div>
  );
}

function waitingTitle(held: OpenRecord, cards: readonly Card[]): string {
  if ("panelCard" in held) return panelCardTitle(held.panelCard);
  if ("restartLock" in held) return m.secretsRestartTitle({ computer: held.restartLock.computer });
  if ("openCardId" in held) return cards.find((card) => card.id === held.openCardId)?.title ?? "";
  return "pastCardId" in held ? m.cardPastMeta() : m.uiCardTaskRecord();
}

/** What the tree holds back while the keyboard is in it (./hold.ts), the newest thing the app brought up first, named on one line. */
function WaitingCard({ away }: { away: boolean }) {
  const card = useShellStore((s) => {
    const held = away ? [] : s.heldBackCardIds;
    return s.cards.find((entry) => held.includes(entry.id) && !focusHoldsBack(entry)) ?? null;
  });
  // The newest first; one a card stood for that has since gone is named no more.
  const kept = useShellStore((s) =>
    s.records.find(
      (held) =>
        held.waits &&
        !("openCardId" in held && !s.cards.some((entry) => entry.id === held.openCardId)),
    ),
  );
  const cards = useShellStore((s) => s.cards);
  if (away || !(kept ?? card)) return null;
  const id = kept ? heldEntryId(kept) : card?.id;
  const title = kept ? waitingTitle(kept, cards) : card?.title;
  return (
    <div className="penny-waiting" data-penny-waiting="" role="status">
      <span>
        <small>{m.pennyTreeWaiting()}</small>
        {title}
      </span>
      <Link act="open-card" press={() => id && openWaiting(id)}>
        {m.pennyTreeOpenCard()}
      </Link>
    </div>
  );
}

function Said({ idea }: { idea: IdeaTree }) {
  const { mode, leaf, pointed, done, asked, focus, tree, whatIsOff } = idea;
  if (leaf) return <Leaf idea={idea} row={leaf} />;
  if (done)
    return (
      <>
        <p className="penny-big" data-penny-total="">
          {done.count}
        </p>
        <p className="penny-cap" role="status">
          {m.pennyTreeChanging({ count: done.count })}
        </p>
      </>
    );
  if (mode === "found") {
    const { off, askedBack } = whatIsOff;
    const count = idea.items.length;
    if (count > 0)
      return (
        <>
          <p className="penny-big" data-penny-total="">
            {count}
          </p>
          <p className="penny-cap" role="status">
            {m.pennyTreeOffOf({ count: idea.layout.leaves })}
          </p>
          <Picks idea={idea} />
        </>
      );
    const note = off?.failed
      ? m.pennyTreeOffFailed()
      : !off?.found
        ? m.pennyTreeOffLooking()
        : askedBack
          ? m.pennyTreeOffWhere()
          : m.pennyTreeOffNothing();
    return (
      <h2 data-penny-title="" data-penny-note="" role="status">
        {note}
      </h2>
    );
  }
  if (mode === "cut" || mode === "trees")
    return (
      <>
        <h2 data-penny-title="">
          {mode === "cut"
            ? m.pennyTreeCutCount({ count: idea.cutRows.length })
            : m.pennyTreeTitle()}
        </h2>
        <Picks idea={idea} />
      </>
    );
  if (pointed) {
    const { row } = pointed;
    return (
      <>
        <h2 data-penny-title="">{row.title}</h2>
        <Why
          lines={[...(holdsRows(tree, row) ? [leavesUnder(idea, row)] : []), ...whyOf(idea, row)]}
        />
      </>
    );
  }
  if (asked) return <Asked idea={idea} choice={asked} />;
  if (!focus) return null;
  return (
    <>
      <Count idea={idea} />
      {idea.order.length > 0 ? <NextLink idea={idea} /> : null}
      {idea.canGoOut ? <WholeLink idea={idea} /> : null}
      {idea.canGoOut ? <Steps idea={idea} row={focus} /> : null}
      <CutLine idea={idea} row={focus} />
    </>
  );
}

/** Whether a row is a branch: something uncut stands under it. */
export const holdsRows = ({ kids }: Tree, row: Row): boolean =>
  kids(row.id).some((kid) => kid.cut !== "cut");

/** How many leaves a branch holds and how many of them are built, however many dots draw them. */
export const leavesUnder = ({ tree, stateOf }: IdeaTree, row: Row): string => {
  const leaves = leavesOf(tree, row.id);
  const built = leaves.filter((leaf) => stateOf(leaf) === "built").length;
  return m.pennyTreeLeavesCount({ count: leaves.length, built: formatNumber(built) });
};

/** How many leaves, climbing one level at a time while the tree first grows. */
function Count({ idea }: { idea: IdeaTree }) {
  const { layout, growing, focus, canGoOut } = idea;
  const deepest = Math.max(0, ...layout.spots.map((spot) => spot.depth));
  const [level, setLevel] = useState(0);
  const climbs = growing && !prefersReducedMotion();
  useEffect(() => {
    if (!climbs) return;
    setLevel(0);
    const timer = setInterval(() => setLevel((now) => now + 1), 500);
    return () => clearInterval(timer);
  }, [climbs]);
  const reached = layout.spots
    .filter((spot) => !climbs || level >= deepest || spot.depth <= level)
    .reduce((sum, spot) => sum + spot.count, 0);
  return (
    <>
      {canGoOut && focus ? (
        <h2 data-penny-title="">
          <button type="button" data-penny-act="row" onClick={() => idea.openRow(focus)}>
            {focus.title}
          </button>
        </h2>
      ) : null}
      <p className="penny-big" data-penny-total={layout.leaves}>
        {reached}
      </p>
      <p className="penny-cap">
        {m.pennyTreeLeavesNow({
          count: reached,
          built: formatNumber(focus ? idea.builtUnder(focus.id) : 0),
        })}
      </p>
    </>
  );
}

function Asked({ idea, choice }: { idea: IdeaTree; choice: Choice }) {
  const row = idea.tree.byId.get(choice.row);
  return (
    <>
      <h2 data-penny-title="" data-penny-choice={choice.id}>
        {choice.what}
      </h2>
      <Why lines={[choice.why, row?.title ?? ""].filter(Boolean)} />
      <p className="penny-small" data-warn={choice.undo === "hard" ? "" : undefined}>
        {m.pennyTreeUndoTag({ how: UNDO_WORDS[choice.undo]() })}
        {" · "}
        {m.pennyTreeReachTag({ who: REACH_WORDS[choice.reach]() })}
      </p>
      <Picks idea={idea} />
      {idea.order.length > 1 ? <NextLink idea={idea} /> : null}
      {idea.mode === "whole" && idea.canGoOut ? <WholeLink idea={idea} /> : null}
    </>
  );
}

function Leaf({ idea, row }: { idea: IdeaTree; row: Row }) {
  const { asked, ties } = idea;
  const cut = row.cut === "cut";
  const holds = idea.tree.kids(row.id).some((kid) => kid.cut !== "cut");
  if (asked) return <Asked idea={idea} choice={asked} />;
  return (
    <>
      <h2 data-penny-title="">{row.title}</h2>
      <Why
        lines={[
          ...whyOf(idea, row),
          ...(ties.length > 0
            ? [m.pennyTreeOffAlso({ titles: ties.map(({ title }) => title).join(" · ") })]
            : []),
        ]}
      />
      <Picks idea={idea} />
      {holds ? <Steps idea={idea} row={row} /> : null}
      <div className="penny-links">
        {idea.picks.length === 0 && !cut ? (
          <Link act="ask-options" press={() => idea.askOptions(row)}>
            {m.pennyTreeAskFirstMate()}
          </Link>
        ) : null}
        {row.task && !idea.canAsk(row) ? (
          <Link act="task" keys="T" off={!idea.linkOf(row)} press={() => idea.toTask(row)}>
            {m.pennyTreeOpenTask({ key: row.task })}
          </Link>
        ) : row.level === "piece" && !cut ? (
          <Link act="task" keys="T" off={!idea.canAsk(row)} press={() => idea.toTask(row)}>
            {m.pennyTreeMakeTask()}
          </Link>
        ) : null}
        {row.review !== "reviewed" ? (
          <Link act="review" keys="W" press={() => idea.review(row)}>
            {m.pennyTreeReviewed()}
          </Link>
        ) : null}
        {row.parent !== null || cut ? (
          <Link act="cut" keys="D" press={() => idea.cut(row)}>
            {cut ? m.pennyTreeAddBack() : m.pennyTreeCut()}
          </Link>
        ) : null}
        <Link act="leave" keys="Escape" press={idea.back}>
          {m.pennyTreeLeave()}
        </Link>
      </div>
    </>
  );
}

function Why({ lines }: { lines: string[] }) {
  if (lines.length === 0) return null;
  return (
    <ul className="penny-why" data-penny-why="">
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}

function Picks({ idea }: { idea: IdeaTree }) {
  const lines = idea.items.length > 0 ? idea.items : idea.picks.slice(0, OPTIONS_MAX);
  if (lines.length === 0) return null;
  return (
    <div className="penny-picks">
      {lines.map((line, index) => (
        <button
          type="button"
          key={line.id}
          className="penny-pick"
          data-penny-pick={index + 1}
          data-title={line.title}
          data-selected={line === idea.item ? "" : undefined}
          aria-keyshortcuts={index < 9 ? String(index + 1) : undefined}
          onClick={line.press}
        >
          <b aria-hidden="true">{index < 9 ? index + 1 : ""}</b>
          <span>
            {line.title}
            {line.small ? <small data-penny-small="">{line.small}</small> : null}
          </span>
        </button>
      ))}
    </div>
  );
}

function Steps({ idea, row }: { idea: IdeaTree; row: Row }) {
  const steps = stepsOf(row);
  return (
    <div className="penny-steps">
      {STEPS.map((word, index) => {
        const locked = index === STEPS.length - 1 && !automateOpen(steps);
        return (
          <button
            type="button"
            key={word()}
            data-penny-step={index}
            aria-pressed={steps[index] === true}
            aria-disabled={locked || undefined}
            title={locked ? m.pennyTreeAfterSteps() : undefined}
            onClick={() => idea.pressStep(row, index)}
          >
            {word()}
          </button>
        );
      })}
    </div>
  );
}

/** What was cut in the branch in focus, on one line, and from ten rows on how many came back. */
function CutLine({ idea, row }: { idea: IdeaTree; row: Row }) {
  const meter = meterOf(idea.tree, row.id);
  const count = idea.cutRows.length;
  return (
    <>
      {count > 0 ? (
        <Link act="cut-list" press={() => idea.list("cut")}>
          {m.pennyTreeCutCount({ count })}
        </Link>
      ) : null}
      {meter.cut >= METER_FROM ? (
        <p
          className="penny-small"
          data-warn={meter.warn ? "" : undefined}
          data-penny-meter={`${meter.back}/${meter.cut}`}
        >
          {m.pennyTreeAddedBack({ back: formatNumber(meter.back), cut: formatNumber(meter.cut) })}
          {meter.warn ? ` · ${m.pennyTreeCutMore({ percent: formatNumber(meter.percent) })}` : null}
        </p>
      ) : null}
    </>
  );
}

const NextLink = ({ idea }: { idea: IdeaTree }) => (
  <Link act="next" keys="N" press={idea.next}>
    {m.pennyTreeToTriage({ count: idea.order.length })}
  </Link>
);

const WholeLink = ({ idea }: { idea: IdeaTree }) => (
  <Link act="whole" press={idea.whole}>
    {m.pennyTreeWhole()}
  </Link>
);

function Link({
  act,
  keys,
  off = false,
  press,
  children,
}: {
  act: string;
  keys?: string;
  off?: boolean;
  press: () => unknown;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className="penny-link penny-tree-link"
      data-penny-act={act}
      aria-keyshortcuts={keys}
      title={keys}
      disabled={off}
      onClick={() => void press()}
    >
      {children}
    </button>
  );
}
