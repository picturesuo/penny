import { randomUUID } from "node:crypto";
import { Type } from "typebox";
import { z } from "zod";
import { REACH, UNDO } from "../../resources/runbooks/penny-tree/panel/model";
import type { StoreSlice } from "../../src/core/personal/personalStore";
import { boundTool, stringEnum } from "../../src/core/session/tools";
import { zodRefusal } from "../../src/shared/zodRefusal";
import {
  addRows,
  CHOICE_KINDS,
  IDEA_TREE_PANEL,
  IDEA_TREE_RUNBOOK,
  markUndone,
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
  slice: () => StoreSlice;
  isOn: () => boolean;
  newId: () => string;
  now: () => number;
  /** Called after a write that changed the tree. */
  wrote?: () => void;
};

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
  fields?: unknown;
  choice?: string;
};

const SET_FIELDS = z.strictObject({
  title: z.string().optional(),
  owner: z.string().optional(),
  source: z.string().optional(),
  options: z.array(z.string()).optional(),
  cut: z.enum(["cut", "back"]).optional(),
});

const CHOICE_FIELDS = z.strictObject({
  what: z.string(),
  why: z.string(),
  undo: z.enum(UNDO),
  reach: z.enum(REACH),
  kind: z.enum(CHOICE_KINDS),
  task: z.string().optional(),
});

export function createIdeaTreeTool(delegate: IdeaTreeDelegate | undefined) {
  return boundTool({
    name: "idea_tree",
    label: "Idea tree",
    description:
      "The captain's idea tree; read its guide first. choice records a choice the crew already made alone, for the captain to keep or reverse; never a merge, payment, sign-in or public post.",
    // The first mate is served this text on every request, so the Idea tree runbook's guide
    // spells what each action takes and what goes in fields, and `run` refuses what does not
    // fit by name.
    parameters: Type.Object({
      action: stringEnum(ACTIONS),
      row: Type.Optional(Type.String()),
      outline: Type.Optional(Type.String()),
      fields: Type.Optional(Type.Object({}, { additionalProperties: true })),
      choice: Type.Optional(Type.String()),
    }),
    run: (params) => {
      const answer = run(delegate, params as Params);
      if (answer.ok && (params as Params).action !== "read") delegate?.wrote?.();
      return { text: answer.text };
    },
  });
}

/** An action's fields, or the refusal naming each one that does not fit. */
function read<T>(schema: z.ZodType<T>, fields: unknown = {}): T | string {
  const parsed = schema.safeParse(fields);
  return parsed.success
    ? parsed.data
    : zodRefusal(parsed.error, { input: fields, prefix: "fields", root: "fields" });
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
      const patch = read(SET_FIELDS, params.fields);
      if (typeof patch === "string") return { ok: false, text: patch };
      if (Object.keys(patch).length === 0) {
        return {
          ok: false,
          text: "set needs something to change in fields: title, owner, source, options or cut.",
        };
      }
      return setRow(slice, params.row, patch);
    }
    case "choice": {
      if (!params.row) {
        return { ok: false, text: "choice needs row: the id of the row the choice serves." };
      }
      const choice = read(CHOICE_FIELDS, params.fields);
      if (typeof choice === "string") return { ok: false, text: choice };
      return recordChoice(slice, { row: params.row, ...choice }, delegate.newId, delegate.now());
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
