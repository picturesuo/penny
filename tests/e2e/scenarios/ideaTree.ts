import { WELCOME_WAKE_WORDS } from "../../../src/core/orchestrator/noticeWakes";
import type { ScriptedCall } from "../../helpers/scriptedCalls";
import { MOCK_FM_DONE_TEXT, type Scenario, type ScenarioAnswer } from "../mockProvider";
import { sinceLastUser } from "../providerRequest";
import { BOARD_OPTIONS, CHOICES, PLANNER, PLANNER_OUTLINE } from "../weekPlanner";

/**
 * The mock first mate told what the captain is building, where the Idea tree
 * runbook is on: it writes the idea as an outline with idea_tree, reads the
 * tree back for its rows' ids, then gives one row five options, records three
 * choices the crew made alone, and tries two writes the tool refuses: a merge
 * recorded as a choice, and rows under a row that does not exist.
 */
export const IDEA_TREE_PROMPT_MARKER = "we are building a week planner for small shops";

/** The merge the first mate tries to record as a choice, which the tool refuses. */
export const MERGE_AS_CHOICE = "Merge the week board pull request";

/** A row id no tree holds, for the write under a missing row. */
export const MISSING_ROW = "no-such-row";

/** Each row's id by its title, from the tree as idea_tree read answers it. */
function idsByTitle(read: string): Map<string, string> {
  const ids = new Map<string, string>();
  for (const line of read.split("\n")) {
    const match = /^ *(?:x |\+ )?[A-Za-z]+: (.*?)(?: {2}\[[^\]]*\])? {2}#([0-9a-z]+)/.exec(line);
    if (match?.[1] && match[2]) ids.set(match[1], match[2]);
  }
  return ids;
}

export const ideaTree: Scenario =
  () =>
  ({ isFirstmate, wantsStream, latestUserTail, hasToolResults, body }) => {
    if (!isFirstmate || !wantsStream) return undefined;
    if (!hasToolResults && latestUserTail.includes(WELCOME_WAKE_WORDS)) return undefined;
    if (!latestUserTail.includes(IDEA_TREE_PROMPT_MARKER)) return undefined;
    const { results } = sinceLastUser(body);
    if (results.length === 0) {
      return {
        calls: [
          { name: "idea_tree", args: { action: "add", fields: { outline: PLANNER_OUTLINE } } },
        ],
      };
    }
    if (results.length === 1) return { calls: [{ name: "idea_tree", args: { action: "read" } }] };
    if (results.length > 2) return { text: MOCK_FM_DONE_TEXT };
    const ids = idsByTitle(results[1] ?? "");
    const row = (title: string) => ids.get(title) ?? MISSING_ROW;
    const calls: ScriptedCall[] = [
      {
        name: "idea_tree",
        args: { action: "set", fields: { row: row(PLANNER.board), options: [...BOARD_OPTIONS] } },
      },
      ...Object.values(CHOICES).map(
        ({ on, ...choice }): ScriptedCall => ({
          name: "idea_tree",
          args: { action: "choice", fields: { row: row(on), kind: "ordinary", ...choice } },
        }),
      ),
      {
        name: "idea_tree",
        args: {
          action: "choice",
          fields: {
            row: row(PLANNER.board),
            what: MERGE_AS_CHOICE,
            why: "Its checks passed",
            undo: "hard",
            reach: "everyone",
            kind: "merge",
          },
        },
      },
      {
        name: "idea_tree",
        args: { action: "add", fields: { row: MISSING_ROW, outline: "Part: Offline cache" } },
      },
    ];
    return { calls };
  };

/** The mock first mate told the idea in full at once: it writes the whole tree and records no choice on it. */
export const WHOLE_TREE_PROMPT_MARKER = "here is the whole week planner at once";

export const wholeTree: Scenario =
  () =>
  ({ isFirstmate, wantsStream, latestUserTail, body }) => {
    if (!isFirstmate || !wantsStream) return undefined;
    if (!latestUserTail.includes(WHOLE_TREE_PROMPT_MARKER)) return undefined;
    if (sinceLastUser(body).results.length > 0) return { text: MOCK_FM_DONE_TEXT };
    return {
      calls: [{ name: "idea_tree", args: { action: "add", fields: { outline: PLANNER_OUTLINE } } }],
    };
  };

/** The mock first mate told why the captain wants an idea they typed: it finds the row and gives it that reason. */
export const TYPED_IDEA_PROMPT_MARKER = "the shop's lead asked for the barcode";

export const TYPED_IDEA = {
  title: "Scan the barcode instead",
  owner: "Dana",
  source: "call of Dec 9: typing each shift takes too long",
} as const;

export const typedIdeaReason: Scenario =
  () =>
  ({ isFirstmate, wantsStream, latestUserTail, body }) => {
    if (!isFirstmate || !wantsStream) return undefined;
    if (!latestUserTail.includes(TYPED_IDEA_PROMPT_MARKER)) return undefined;
    const { results } = sinceLastUser(body);
    if (results.length === 0) return { calls: [{ name: "idea_tree", args: { action: "read" } }] };
    if (results.length > 1) return { text: MOCK_FM_DONE_TEXT };
    const { title, owner, source } = TYPED_IDEA;
    const row = idsByTitle(results[0] ?? "").get(title) ?? MISSING_ROW;
    return {
      calls: [{ name: "idea_tree", args: { action: "set", fields: { row, owner, source } } }],
    };
  };

/** The mock first mate told to tidy the tree: it rewords the idea the captain typed and gives the week's need a newer reason. */
export const TIDY_PROMPT_MARKER = "tidy the wording of the planner";

export const TIDIED = {
  title: "Barcode check-in",
  owner: "Rosa",
  source: "call of Dec 12: two screens is one too many",
} as const;

export const tidyWords: Scenario =
  () =>
  ({ isFirstmate, wantsStream, latestUserTail, body }) => {
    if (!isFirstmate || !wantsStream) return undefined;
    if (!latestUserTail.includes(TIDY_PROMPT_MARKER)) return undefined;
    const { results } = sinceLastUser(body);
    if (results.length === 0) return { calls: [{ name: "idea_tree", args: { action: "read" } }] };
    if (results.length > 1) return { text: MOCK_FM_DONE_TEXT };
    const ids = idsByTitle(results[0] ?? "");
    const row = (title: string) => ids.get(title) ?? MISSING_ROW;
    const { title, owner, source } = TIDIED;
    return {
      calls: [
        {
          name: "idea_tree",
          args: { action: "set", fields: { row: row(TYPED_IDEA.title), title } },
        },
        {
          name: "idea_tree",
          args: { action: "set", fields: { row: row(PLANNER.week), owner, source } },
        },
      ],
    };
  };

/** The mock first mate told about another project's idea: it starts that project's own tree by its name. */
export const BAKERY_PROMPT_MARKER = "the bakery app takes orders the night before";

export const BAKERY = {
  project: "bakery",
  world: "Fresh bread is ready when the shop opens",
  secret: "Bakers guess tomorrow's orders",
} as const;

export const bakeryTree: Scenario =
  () =>
  ({ isFirstmate, wantsStream, latestUserTail, body }) => {
    if (!isFirstmate || !wantsStream) return undefined;
    if (!latestUserTail.includes(BAKERY_PROMPT_MARKER)) return undefined;
    if (sinceLastUser(body).results.length > 0) return { text: MOCK_FM_DONE_TEXT };
    const outline = `World: ${BAKERY.world}\n  Secret: ${BAKERY.secret}`;
    return {
      calls: [
        {
          name: "idea_tree",
          args: { action: "add", fields: { project: BAKERY.project, outline } },
        },
      ],
    };
  };

/**
 * The mock first mate told that a Piece was asked to become a task: it files
 * one task with the Need the notice gives, as the notice says, then sets the
 * key it got on the row. A crewmate that starts on such a task goes on working.
 */
export const pieceTask: Scenario =
  () =>
  ({ isFirstmate, wantsStream, latestUserTail, body }): ScenarioAnswer | undefined => {
    if (!wantsStream) return undefined;
    if (!isFirstmate) return body.includes(PIECE_TASK_GOAL) ? { held: true } : undefined;
    const asked =
      /Make a task on the Piece \\?"([^"\\]+)\\?", row ([0-9a-z]+) in .*? serves the Need \\?"([^"\\]+)\\?"/s.exec(
        latestUserTail,
      );
    if (!asked) return undefined;
    const [, title = "", row = "", need = ""] = asked;
    const { results } = sinceLastUser(body);
    if (results.length === 0) {
      return {
        calls: [
          {
            name: "create_task",
            args: {
              title,
              goal: `${PIECE_TASK_GOAL}: ${title}.`,
              constraints: [{ kind: "free", text: `It serves the need: ${need}.` }],
              start_policy: "on-request",
            },
          },
        ],
      };
    }
    if (results.length > 1) return { text: MOCK_FM_DONE_TEXT };
    const task = /\b[A-Z][A-Z0-9]*-\d+\b/.exec(results[0] ?? "")?.[0];
    return { calls: [{ name: "idea_tree", args: { action: "set", fields: { row, task } } }] };
  };

/** How the goal of each task filed from a Piece starts. */
export const PIECE_TASK_GOAL = "The shop's week planner does this";
