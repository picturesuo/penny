import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CHOICE_KINDS, IDEA_TREE_RUNBOOK } from "../../penny/tree/ideaTree";
import {
  NAME_MAX,
  REACH,
  SOURCE_MAX,
  TITLE_MAX,
  TYPED_TITLE_MAX,
  UNDO,
} from "../../resources/runbooks/penny-tree/panel/model";
import { Runbooks } from "../../src/core/runbooks/runbooks";
import { openInMemoryDatabase } from "../../src/core/storage/db";
import { SettingsStore } from "../../src/core/storage/settingsStore";
import type { RunbookFacts } from "../../src/shared/runbooks";

/**
 * The Idea tree runbook's guidance as the first mate and the crew are served
 * it (docs/idea-tree.md, "What the first mate is told"), through the app's
 * own loader over the bundled runbooks.
 */
function books(on: boolean): Runbooks {
  const settings = new SettingsStore(openInMemoryDatabase());
  if (!on) settings.setRunbookStates({ [IDEA_TREE_RUNBOOK]: false });
  return new Runbooks(join(__dirname, "../../resources/runbooks"), settings);
}

const work: RunbookFacts = {
  kind: "implement",
  place: "project",
  delivery: "direct-pr",
  care: "standard",
  backend: "pi",
  project: "penny",
};

const INDEX = "the captain explains what they are building or an idea for it";
const CREW = "name each choice you made without asking that someone could want reversed";
const RELIES = "Name there too each other task whose work yours cannot do without, by its key";
const HOLDS =
  "a merge, a payment, a sign-in and a public post are never such choices, and each keeps the card and the consent it has now";

const oneOf = (values: readonly string[]) =>
  `${values.slice(0, -1).join(", ")} or ${values.at(-1)}`;

describe("the Idea tree runbook", () => {
  it("is on in a fresh install and tells the first mate when to read its guide", () => {
    const fresh = books(true);
    expect(fresh.isOn(IDEA_TREE_RUNBOOK)).toBe(true);
    expect(fresh.firstmate().text).toContain(INDEX);
  });

  // STRATEGY.md: a requirement keeps a sourced reason, and Automate comes last of the five steps.
  it("answers its guide whole: the levels, the real reason, the leaves it cuts, the five steps and the four holds", () => {
    const guide = books(true).firstmateGuide(IDEA_TREE_RUNBOOK).text;
    for (const rule of [
      "World (the change it makes in the world)",
      "Never invent a reason.",
      "question every requirement, delete every part or process you can, simplify what is left, speed up the cycle, automate last",
      "When under 10% of what was cut in a branch came back, too little was cut: propose more cuts, and never hold work on it.",
      "A merge, a payment, a sign-in and a public post are never choices",
      "One with no person who wants it and no reason, on it or on a row above it up to its Need, is cut",
      "reaches them as one question at a time",
    ]) {
      expect(guide).toContain(rule);
    }
  });

  // docs/orchestrator-contract.md, "The fixed-context budget": a rule taken out of a tool's text is
  // still said in one home. The idea_tree tool serves its fields open, so the guide spells them.
  it("says in its guide what each idea_tree action does and which fields it takes", () => {
    const guide = books(true).firstmateGuide(IDEA_TREE_RUNBOOK).text;
    for (const rule of [
      "Call idea_tree with an action and, in fields, everything that action takes, the row's id included, such as action set with fields {row, title}:",
      "with project, a project's name, that project's tree; with row, only that row's branch; with neither, the tree the captain has open and a line for each other tree.",
      "add writes an outline's rows under row, from outline; without row it starts a new tree, for project when you name one, and the outline's first line is its World row.",
      "set edits the row whose id is in row; beside it, what changes: title, owner, source, options (a list), cut (cut, or back to add it back), relies (a list of the rows it relies on, each by its id or its task's key, which replaces the list it had); on a World row, project, which gives the tree to that project; on a Piece, task, the key of the task it became, empty to take it off.",
      `with what, why, undo (${oneOf(UNDO)}), reach (${oneOf(REACH)}), kind (${oneOf(CHOICE_KINDS)}) and, when a task made it, task, its key.`,
      "find answers up to three leaves that could cause what the captain says feels off, from text, their own words",
      "undone marks a reversed choice undone; choice is its id.",
      `A title holds ${TITLE_MAX} characters, an option ${TYPED_TITLE_MAX}, an owner ${NAME_MAX} and a source ${SOURCE_MAX}.`,
    ]) {
      expect(guide).toContain(rule);
    }
  });

  // docs/idea-tree.md, "Choice cards": a merge, a payment, a sign-in and a public post never become choices.
  it("tells a crewmate to name the choices it made alone, and that the four holds keep their card", () => {
    const section = books(true).crewSections(work).join("\n");
    expect(section).toContain(CREW);
    expect(section).toContain(RELIES);
    expect(section).toContain(HOLDS);
  });

  it("serves a reviewer and a crewmate on another project the same section", () => {
    const reviewer: RunbookFacts = { ...work, kind: "review", care: "reviewed" };
    const elsewhere: RunbookFacts = { ...work, kind: "fix", project: "storefront" };
    for (const facts of [reviewer, elsewhere]) {
      const section = books(true).crewSections(facts).join("\n");
      expect(section).toContain(CREW);
      expect(section).toContain(HOLDS);
    }
  });

  it("serves the first mate and the crew none of it while it is off", () => {
    const off = books(false);
    expect(off.isOn(IDEA_TREE_RUNBOOK)).toBe(false);
    expect(off.firstmate().text).not.toContain(INDEX);
    expect(off.crewSections(work).join("\n")).not.toContain(CREW);
    expect(() => off.firstmateGuide(IDEA_TREE_RUNBOOK)).toThrow(
      'No runbook guide "penny-tree" is on.',
    );
  });
});
