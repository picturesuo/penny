import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { Type } from "typebox";
import { z } from "zod";
import type { EventScreenModels } from "../../src/core/decisions/eventScreen";
import type { PersonalStore, StoreSlice } from "../../src/core/personal/personalStore";
import { boundTool } from "../../src/core/session/tools";
import { zodRefusal } from "../../src/shared/zodRefusal";
import type { TaskRecordReads } from "../vault/leaves";
import { findOff, watchWhatIsOff } from "../vault/search";
import { Vault } from "../vault/vault";
import { gatherCopiedTrees } from "./copiedTrees";
import {
  addRows,
  CHOICE_KINDS,
  IDEA_TREE_PANEL,
  IDEA_TREE_RUNBOOK,
  type KeyedProject,
  markUndone,
  namedProject,
  readTree,
  recordChoice,
  setRow,
  type TreeAnswer,
} from "./ideaTree";
import { HIDDEN_KEY, REACH, SAID_MAX, UNDO } from "./model";

/**
 * The first mate's `idea_tree` tool (docs/idea-tree.md, "What the first mate
 * writes"): its whole reach into the idea tree. The Idea tree runbook's guide
 * says when to use it; while neither that runbook nor a copy of the person's
 * own is on the tool answers that it is off, since the tree's window is gone
 * with it.
 */
export type IdeaTreeDelegate = {
  slice: () => StoreSlice;
  isOn: () => boolean;
  newId: () => string;
  now: () => number;
  /** Every project of the captain's, for the one a call names. */
  projects: () => readonly KeyedProject[];
  /** The key of the task that has this one, as the task record writes it. */
  taskKey: (key: string) => string | undefined;
  /** The leaves that could cause what a person says feels off. */
  find: (said: string) => Promise<TreeAnswer>;
  /** Takes what the search keeps of the task record off the disk, for the purge of task data. */
  forget: () => void;
  /** Called after a write that changed the tree. */
  wrote?: () => void;
};

type SavedProject = Omit<KeyedProject, "archived"> & { kind: string; archivedAt: number | null };

export function ideaTreeDelegate(
  store: { forExtension(id: string): StoreSlice },
  runbooks: { isOn(id: string): boolean; copiesOf(id: string): readonly string[] },
  tasks: {
    projects: { list(): readonly SavedProject[] };
    byKey(key: string): { key: string } | undefined;
  },
  search: Pick<IdeaTreeDelegate, "find" | "forget">,
): IdeaTreeDelegate {
  return {
    ...search,
    slice: () => store.forExtension(IDEA_TREE_PANEL),
    isOn: () =>
      [IDEA_TREE_RUNBOOK, ...runbooks.copiesOf(IDEA_TREE_RUNBOOK)].some((id) => runbooks.isOn(id)),
    newId: () => randomUUID().slice(0, 8),
    now: Date.now,
    taskKey: (key) => tasks.byKey(key)?.key,
    projects: () =>
      tasks.projects
        .list()
        .filter((project) => project.kind !== "scratch")
        .map(({ id, key, name, archivedAt }) => ({ id, key, name, archived: archivedAt !== null })),
  };
}

/**
 * The idea tree on a starting home: every copy's trees brought in, the tool's
 * reach into them, the search of what feels off, for the tool and the window, and whether the window shows.
 */
export function startIdeaTree(
  store: PersonalStore,
  runbooks: Parameters<typeof gatherCopiedTrees>[1] & Parameters<typeof ideaTreeDelegate>[1],
  tasks: Parameters<typeof ideaTreeDelegate>[2] & TaskRecordReads,
  { pennyDir }: { pennyDir: string },
  models: EventScreenModels,
): IdeaTreeDelegate {
  gatherCopiedTrees(store, runbooks);
  const vault = new Vault(join(pennyDir, "vault.db"));
  const reach = { vault, tasks, models, slice: () => store.forExtension(IDEA_TREE_PANEL) };
  const delegate = ideaTreeDelegate(store, runbooks, tasks, {
    find: (said) => findOff(reach, said),
    forget: () => vault.forget(),
  });
  watchWhatIsOff(store, { ...reach, isOn: delegate.isOn });
  // The window reads the trees' own slice alone, so the switch in Settings reaches it as a key there.
  const showOrHide = () => {
    const slice = delegate.slice();
    if (delegate.isOn()) slice.delete(HIDDEN_KEY);
    else if (slice.get(HIDDEN_KEY) !== true) slice.set(HIDDEN_KEY, true);
  };
  showOrHide();
  runbooks.subscribe(showOrHide);
  return delegate;
}

type Params = { action?: string; fields?: unknown };

/** The longest complaint `find` takes, their words and their answer to one question back together. */
const TEXT_MAX = SAID_MAX * 2;

/** What each action takes in `fields`, as the guide spells it. */
const READ = z.strictObject({ row: z.string().optional(), project: z.string().optional() });

const ADD = z.strictObject({
  row: z.string().optional(),
  project: z.string().optional(),
  outline: z.string(),
});

const SET = z.strictObject({
  row: z.string(),
  title: z.string().optional(),
  owner: z.string().optional(),
  source: z.string().optional(),
  options: z.array(z.string()).optional(),
  cut: z.enum(["cut", "back"]).optional(),
  project: z.string().optional(),
  task: z.string().optional(),
  relies: z.array(z.string()).optional(),
});

const FIND = z.strictObject({ text: z.string().trim().min(1).max(TEXT_MAX) });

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
    run: async (params) => {
      const answer = await run(delegate, params);
      if (answer.ok && params.action !== "read" && params.action !== "find") delegate?.wrote?.();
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

const ROW_OR_PROJECT: TreeAnswer = {
  ok: false,
  text: "fields takes row or project, not both: a row already names its tree.",
};

function run(
  delegate: IdeaTreeDelegate | undefined,
  params: Params,
): TreeAnswer | Promise<TreeAnswer> {
  if (!delegate) return { ok: false, text: "The idea tree is not connected." };
  if (!delegate.isOn()) {
    return {
      ok: false,
      text: "The Idea tree runbook is off, so there is no idea tree to read or write. The captain turns it on in Settings, Runbooks.",
    };
  }
  const slice = delegate.slice();
  const projects = delegate.projects();
  const named = (name?: string) => (name === undefined ? undefined : namedProject(projects, name));
  switch (params.action) {
    case "read": {
      const fields = read(READ, params.fields);
      if (typeof fields === "string") return { ok: false, text: fields };
      if (fields.row && fields.project) return ROW_OR_PROJECT;
      const project = named(fields.project);
      if (project && "ok" in project) return project;
      return readTree(slice, fields.row, { ...(project ? { project } : {}), projects });
    }
    case "find": {
      const fields = read(FIND, params.fields);
      if (typeof fields === "string") return { ok: false, text: fields };
      return delegate.find(fields.text);
    }
    case "add": {
      const fields = read(ADD, params.fields);
      if (typeof fields === "string") return { ok: false, text: fields };
      if (fields.row && fields.project) return ROW_OR_PROJECT;
      const project = named(fields.project);
      if (project && "ok" in project) return project;
      return addRows(slice, fields.row, fields.outline, delegate.newId, project);
    }
    case "set": {
      const fields = read(SET, params.fields);
      if (typeof fields === "string") return { ok: false, text: fields };
      const { row, project: name, task: taskKey, ...patch } = fields;
      if (name === undefined && taskKey === undefined && Object.keys(patch).length === 0) {
        return {
          ok: false,
          text: "set needs something to change in fields: title, owner, source, options, cut, project, task or relies.",
        };
      }
      const project = name?.trim() === "" ? null : named(name);
      if (project && "ok" in project) return project;
      const key = taskKey?.trim();
      const task = key ? delegate.taskKey(key) : key;
      if (key && !task) {
        return { ok: false, text: `No task has the key ${key}. File the task first.` };
      }
      return setRow(slice, row, {
        ...patch,
        ...(project === undefined ? {} : { project }),
        ...(task === undefined ? {} : { task }),
      });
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
      return { ok: false, text: "action is one of read, find, add, set, choice or undone." };
  }
}
