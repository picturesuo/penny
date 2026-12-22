import { randomUUID } from "node:crypto";
import { Type } from "typebox";
import { REACH, UNDO } from "../../resources/runbooks/penny-tree/panel/model";
import type { StoreSlice } from "../../src/core/personal/personalStore";
import { boundTool, stringEnum } from "../../src/core/session/tools";
import {
  addRows,
  CHOICE_KINDS,
  type ChoiceInput,
  IDEA_TREE_PANEL,
  IDEA_TREE_RUNBOOK,
  markUndone,
  type RowPatch,
  readTree,
  recordChoice,
  setRow,
  type TreeAnswer,
} from "./ideaTree";

/**
 * The first mate's `idea_tree` tool (docs/idea-tree.md, "What the first mate
 * writes"): its whole reach into the idea tree. The Idea tree runbook's guide
 * says when to use it; while that runbook is off the tool answers that it is
 * off, since the tree's card is gone with it.
 */
export type IdeaTreeDelegate = {
  /** The idea tree panel's slice of the panel store. */
  slice: () => StoreSlice;
  /** Whether the Idea tree runbook is on. */
  isOn: () => boolean;
  newId: () => string;
  now: () => number;
  /** Called after a write that changed the tree. */
  wrote?: () => void;
};

/** The delegate the app gives its first mate: the panel store's slice and the runbook's switch. */
export function ideaTreeDelegate(
  store: { forExtension(id: string): StoreSlice },
  runbooks: { isOn(id: string): boolean },
): IdeaTreeDelegate {
  return {
    slice: () => store.forExtension(IDEA_TREE_PANEL),
    isOn: () => runbooks.isOn(IDEA_TREE_RUNBOOK),
    newId: () => randomUUID().slice(0, 8),
    now: Date.now,
  };
}

const ACTIONS = ["read", "add", "set", "choice", "undone"] as const;

type Params = {
  action: (typeof ACTIONS)[number];
  row?: string;
  outline?: string;
  title?: string;
  owner?: string;
  source?: string;
  options?: string[];
  cut?: "cut" | "back";
  what?: string;
  why?: string;
  undo?: ChoiceInput["undo"];
  reach?: ChoiceInput["reach"];
  kind?: ChoiceInput["kind"];
  task?: string;
  choice?: string;
};

export function createIdeaTreeTool(delegate: IdeaTreeDelegate | undefined) {
  return boundTool({
    name: "idea_tree",
    label: "Idea tree",
    description:
      "The captain's idea tree; read its guide first. read answers the outline with row ids. add writes an outline's rows under row. set edits one row. choice records a choice the crew already made alone, for the captain to keep or reverse; never a merge, payment, sign-in or public post. undone marks a reversed choice undone.",
    parameters: Type.Object({
      action: stringEnum(ACTIONS),
      row: Type.Optional(Type.String({ description: "A row id" })),
      outline: Type.Optional(Type.String({ description: "add: one row a line" })),
      title: Type.Optional(Type.String()),
      owner: Type.Optional(Type.String()),
      source: Type.Optional(Type.String()),
      options: Type.Optional(Type.Array(Type.String())),
      cut: Type.Optional(stringEnum(["cut", "back"])),
      what: Type.Optional(Type.String()),
      why: Type.Optional(Type.String()),
      undo: Type.Optional(stringEnum(UNDO)),
      reach: Type.Optional(stringEnum(REACH)),
      kind: Type.Optional(stringEnum(CHOICE_KINDS)),
      task: Type.Optional(Type.String()),
      choice: Type.Optional(Type.String({ description: "undone: a choice id" })),
    }),
    run: (params) => {
      const answer = run(delegate, params as Params);
      if (answer.ok && (params as Params).action !== "read") delegate?.wrote?.();
      return { text: answer.text };
    },
  });
}

function run(delegate: IdeaTreeDelegate | undefined, params: Params): TreeAnswer {
  if (!delegate) return { ok: false, text: "The idea tree is not connected." };
  if (!delegate.isOn()) {
    return {
      ok: false,
      text: "The Idea tree runbook is off, so there is no idea tree to read or write. The captain turns it on in Settings, Runbooks.",
    };
  }
  const slice = delegate.slice();
  switch (params.action) {
    case "read":
      return readTree(slice, params.row);
    case "add":
      if (!params.outline?.trim()) {
        return { ok: false, text: "add needs outline: the rows to add, one a line." };
      }
      return addRows(slice, params.row, params.outline, delegate.newId);
    case "set": {
      if (!params.row) return { ok: false, text: "set needs row: the id of the row to edit." };
      const patch: RowPatch = {
        ...(params.title !== undefined ? { title: params.title } : {}),
        ...(params.owner !== undefined ? { owner: params.owner } : {}),
        ...(params.source !== undefined ? { source: params.source } : {}),
        ...(params.options !== undefined ? { options: params.options } : {}),
        ...(params.cut !== undefined ? { cut: params.cut } : {}),
      };
      if (Object.keys(patch).length === 0) {
        return {
          ok: false,
          text: "set needs something to change: title, owner, source, options or cut.",
        };
      }
      return setRow(slice, params.row, patch);
    }
    case "choice": {
      const { row, what, why, undo, reach, kind } = params;
      if (!row || !what || !why || !undo || !reach || !kind) {
        return {
          ok: false,
          text: "choice needs row, what, why, undo (easy, medium or hard), reach (you, contributors or everyone) and kind.",
        };
      }
      return recordChoice(
        slice,
        { row, what, why, undo, reach, kind, ...(params.task ? { task: params.task } : {}) },
        delegate.newId,
        delegate.now(),
      );
    }
    case "undone":
      if (!params.choice) {
        return { ok: false, text: "undone needs choice: the id of the reversed choice." };
      }
      return markUndone(slice, params.choice);
    default:
      return { ok: false, text: "Use read, add, set, choice or undone." };
  }
}
