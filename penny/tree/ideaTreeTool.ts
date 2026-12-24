import { randomUUID } from "node:crypto";
import { Type } from "typebox";
import { z } from "zod";
import { REACH, UNDO } from "../../resources/runbooks/penny-tree/panel/model";
import type { StoreSlice } from "../../src/core/personal/personalStore";
import { boundTool } from "../../src/core/session/tools";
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

type Params = { action?: string; fields?: unknown };

/** What each action takes in `fields`, as the guide spells it. */
const READ = z.strictObject({ row: z.string().optional() });

const ADD = z.strictObject({ row: z.string().optional(), outline: z.string() });

const SET = z.strictObject({
  row: z.string(),
  title: z.string().optional(),
  owner: z.string().optional(),
  source: z.string().optional(),
  options: z.array(z.string()).optional(),
  cut: z.enum(["cut", "back"]).optional(),
});

const CHOICE = z.strictObject({
  row: z.string(),
  what: z.string(),
  why: z.string(),
  undo: z.enum(UNDO),
  reach: z.enum(REACH),
  kind: z.enum(CHOICE_KINDS),
  task: z.string().optional(),
});

const UNDONE = z.strictObject({ choice: z.string() });

export function createIdeaTreeTool(delegate: IdeaTreeDelegate | undefined) {
  return boundTool({
    name: "idea_tree",
    label: "Idea tree",
    description:
      "Read its guide first. choice records a choice the crew already made alone, for the captain to keep or reverse; never a merge, payment, sign-in or public post.",
    // The first mate is served this text on every request, so the Idea tree runbook's guide
    // spells the actions and what each takes in fields, and `run` refuses what does not fit
    // by name.
    parameters: Type.Object({
      action: Type.Optional(Type.String()),
      fields: Type.Optional(Type.Unsafe<Record<string, unknown>>({ type: "object" })),
    }),
    run: (params) => {
      const answer = run(delegate, params);
      if (answer.ok && params.action !== "read") delegate?.wrote?.();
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
    case "read": {
      const fields = read(READ, params.fields);
      if (typeof fields === "string") return { ok: false, text: fields };
      return readTree(slice, fields.row);
    }
    case "add": {
      const fields = read(ADD, params.fields);
      if (typeof fields === "string") return { ok: false, text: fields };
      return addRows(slice, fields.row, fields.outline, delegate.newId);
    }
    case "set": {
      const fields = read(SET, params.fields);
      if (typeof fields === "string") return { ok: false, text: fields };
      const { row, ...patch } = fields;
      if (Object.keys(patch).length === 0) {
        return {
          ok: false,
          text: "set needs something to change in fields: title, owner, source, options or cut.",
        };
      }
      return setRow(slice, row, patch);
    }
    case "choice": {
      const fields = read(CHOICE, params.fields);
      if (typeof fields === "string") return { ok: false, text: fields };
      return recordChoice(slice, fields, delegate.newId, delegate.now());
    }
    case "undone": {
      const fields = read(UNDONE, params.fields);
      if (typeof fields === "string") return { ok: false, text: fields };
      return markUndone(slice, fields.choice);
    }
    default:
      return { ok: false, text: "action is one of read, add, set, choice or undone." };
  }
}
