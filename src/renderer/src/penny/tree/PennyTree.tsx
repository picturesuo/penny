import { formatNumber } from "@shared/i18n/format";
import * as m from "@shared/i18n/messages.generated";
import { type KeyboardEvent, useEffect, useLayoutEffect, useRef } from "react";
import { SAID_MAX, TYPED_TITLE_MAX } from "../../../../../penny/tree/model";
import { focusWithRing } from "../../design";
import { treeHold, treeReady } from "./hold";
import { holdKeys, treeComing } from "./openTree";
import { LEVEL_WORDS, Reading, STATE_WORDS, whyOf } from "./Reading";
import { TreePicture } from "./TreePicture";
import { type IdeaTree, useIdeaTree } from "./useIdeaTree";
import "./tree.css";

/**
 * The idea tree as Penny's window (docs/idea-tree.md, "The window"): the whole
 * tree in the middle of the home, one place to read beside it and one field
 * under that. `away` hides it behind a card, the greeting or the gate, in the
 * place it was left.
 */
export function PennyTree({ away }: { away: boolean }) {
  const idea = useIdeaTree(away);
  const root = useRef<HTMLElement>(null);
  const rows = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const focusRows = () => {
    if (rows.current) focusWithRing(rows.current);
  };
  useKeysHeld(root, rows, idea.ready, away);

  const { mode, leaf, emptySlot } = idea;
  // An empty place in the list of trees is waiting for an idea, so the field takes the keyboard.
  const typing = emptySlot?.id;
  useLayoutEffect(() => {
    if (typing && root.current?.contains(document.activeElement)) field.current?.focus();
  }, [typing]);

  if (!idea.ready) return null;

  const placeholder = leaf
    ? m.pennyTreeOwnWords()
    : mode === "trees"
      ? m.pennyOpenAsk()
      : mode === "found" && idea.whatIsOff.askedBack
        ? m.pennyTreeOffWhere()
        : m.pennyTreeOffAsk();

  return (
    <section
      ref={root}
      // So a press on its plain words or its picture keeps the keyboard in the tree.
      tabIndex={-1}
      className="penny-tree"
      data-penny-tree={mode}
      data-away={away ? "" : undefined}
      data-window-region="column"
      aria-label={m.pennyTreeTitle()}
      onKeyDown={(event) => {
        if (pressKey(event, idea, field.current, focusRows)) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
    >
      <Rows idea={idea} rows={rows} />
      <TreePicture idea={idea} focusRows={focusRows} />
      <div className="penny-column">
        <Reading idea={idea} away={away} />
        <input
          ref={field}
          className="penny-field"
          data-penny-field=""
          type="text"
          autoComplete="off"
          maxLength={leaf || mode === "trees" ? TYPED_TITLE_MAX : SAID_MAX}
          value={idea.words}
          placeholder={placeholder}
          aria-label={placeholder}
          onChange={(event) => idea.setWords(event.target.value)}
        />
      </div>
    </section>
  );
}

/**
 * The rows drawn, as a plain list: it holds the keyboard for the picture, and
 * a screen reader reads each row's level, state and reason from it.
 */
function Rows({ idea, rows }: { idea: IdeaTree; rows: { current: HTMLDivElement | null } }) {
  const { items, item, layout, tree } = idea;
  const lines =
    items.length > 0
      ? items.map((line) => ({
          id: line.id,
          title: line.title,
          words: [line.title, line.small].filter(Boolean).join(", "),
        }))
      : layout.spots.map(({ row, count, depth }) => ({
          id: row.id,
          title: row.title,
          depth,
          words: [
            `${LEVEL_WORDS[row.level]()}: ${row.title}`,
            tree.kids(row.id).some((kid) => kid.cut !== "cut")
              ? m.pennyTreeLeavesCount({
                  count: Math.max(count, 1),
                  built: formatNumber(idea.builtUnder(row.id)),
                })
              : STATE_WORDS[idea.stateOf(row)](),
            ...whyOf(idea, row),
          ].join(", "),
        }));
  const at = items.length > 0 ? item?.id : (idea.leaf?.id ?? idea.sel);
  const idOf = (id: string) => `fm-penny-row-${id}`;
  return (
    <div
      ref={rows}
      className="penny-unseen"
      role="listbox"
      tabIndex={0}
      data-penny-rows=""
      data-column-start=""
      aria-label={`${m.pennyTreeTitle()}: ${tree.top?.title ?? ""}`}
      aria-activedescendant={at ? idOf(at) : undefined}
    >
      {lines.map((line) => (
        <div
          key={line.id}
          id={idOf(line.id)}
          role="option"
          tabIndex={-1}
          aria-selected={line.id === at}
          data-penny-row={line.id}
          data-title={line.title}
        >
          {line.words}
        </div>
      ))}
    </div>
  );
}

/** Vim's movement keys walk the tree too, which left to the app would start its text cursor. */
const ARROWS = {
  ArrowUp: "ArrowUp",
  ArrowDown: "ArrowDown",
  ArrowLeft: "ArrowLeft",
  ArrowRight: "ArrowRight",
  k: "ArrowUp",
  j: "ArrowDown",
  h: "ArrowLeft",
  l: "ArrowRight",
} as const;

/** One key pressed anywhere in the tree; false leaves it to the app. A held key acts once, but for the ones that walk. */
function pressKey(
  event: KeyboardEvent<HTMLElement>,
  idea: IdeaTree,
  field: HTMLInputElement | null,
  focusRows: () => void,
): boolean {
  if (event.metaKey || event.ctrlKey || event.altKey || event.nativeEvent.isComposing) return false;
  if (event.target === field) {
    if (event.key === "Enter") {
      if (event.repeat || !idea.words.trim()) return true;
      idea.send();
    } else if (event.key === "Escape") {
      if (idea.words) idea.setWords("");
      else idea.back();
    } else return false;
    focusRows();
    return true;
  }
  const onButton = (event.target as HTMLElement).closest("button") !== null;
  if (onButton && (event.key === "Enter" || event.key === " ")) {
    // Enter clicks a button again on every repeat; Space clicks once, when let go.
    if (event.repeat && event.key === "Enter") event.preventDefault();
    return false;
  }
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (key in ARROWS) {
    const arrow = ARROWS[key as keyof typeof ARROWS];
    if (idea.items.length === 0) idea.step(arrow);
    else if (arrow === "ArrowUp" || arrow === "ArrowDown") idea.walk(arrow === "ArrowUp" ? -1 : 1);
    focusRows();
    return true;
  }
  if (key === "Escape" || key === "Backspace") {
    if (event.repeat) return true;
    const went = idea.back();
    if (went) focusRows();
    return went;
  }
  const row = idea.leaf ?? idea.pointed?.row ?? null;
  const acts: Record<string, () => void> = {
    Enter: () => {
      if (idea.item) idea.item.press();
      else if (idea.pointed) idea.press(idea.pointed);
    },
    n: idea.next,
    u: idea.undo,
    f: () => {
      if (idea.mode !== "whole" && idea.mode !== "found") idea.whole();
      field?.focus();
    },
    p: () => idea.list("trees"),
    ...(row
      ? {
          d: () => idea.cut(row),
          w: () => idea.review(row),
          t: () => idea.toTask(row),
        }
      : {}),
  };
  const act = /^[1-9]$/.test(key) ? (idea.picks[Number(key) - 1]?.press ?? (() => {})) : acts[key];
  if (!act) return false;
  if (event.repeat) return true;
  act();
  if (key !== "f") focusRows();
  return true;
}

/**
 * Tells the card stack while the keyboard is in the tree (./hold.ts). A press
 * can take away the button it was on, and the keyboard would go with it, so
 * the rows take it; it leaves the tree only when the person moves it, never
 * because the window itself lost focus.
 */
function useKeysHeld(
  root: { current: HTMLElement | null },
  rows: { current: HTMLElement | null },
  ready: boolean,
  away: boolean,
): void {
  const last = useRef<Element | null>(null);
  useEffect(() => {
    treeReady.set(ready);
    const settle = () => {
      const held = document.activeElement;
      if (root.current?.contains(held)) {
        last.current = held;
        holdKeys();
      } else if (document.hasFocus() && !treeComing()) {
        last.current = null;
        treeHold.set(false);
      }
    };
    // A press blurs before it focuses, with microtasks run between: only a task sees where the keyboard went.
    const later = () => setTimeout(settle);
    window.addEventListener("focusin", settle);
    window.addEventListener("focusout", later);
    return () => {
      window.removeEventListener("focusin", settle);
      window.removeEventListener("focusout", later);
    };
  }, [root, ready]);
  // What the person opened over the tree hides it, and a hidden list loses the keyboard with no event.
  useEffect(() => {
    if (away) treeHold.set(false);
  }, [away]);
  useLayoutEffect(() => {
    if (!last.current || last.current.isConnected) return;
    last.current = null;
    if (treeHold.on() && document.activeElement === document.body && rows.current)
      focusWithRing(rows.current);
  });
  // Settings takes the home away and not the tree, so the command that opens it stays on there.
  useEffect(() => () => treeHold.set(false), []);
}
