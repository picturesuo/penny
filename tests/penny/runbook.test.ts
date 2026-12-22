import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { IDEA_TREE_RUNBOOK } from "../../penny/tree/ideaTree";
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

describe("the Idea tree runbook", () => {
  it("is on in a fresh install and tells the first mate when to read its guide", () => {
    const fresh = books(true);
    expect(fresh.isOn(IDEA_TREE_RUNBOOK)).toBe(true);
    expect(fresh.firstmate().text).toContain(INDEX);
  });

  // STRATEGY.md: a requirement keeps a sourced reason, and Automate comes last of the five steps.
  it("answers its guide whole: the levels, the real reason, the five steps and the four holds", () => {
    const guide = books(true).firstmateGuide(IDEA_TREE_RUNBOOK).text;
    for (const rule of [
      "World (the change it makes in the world)",
      "Never invent a reason.",
      "question every requirement, delete every part or process you can, simplify what is left, speed up the cycle, automate last",
      "When under 10% of what was cut in a branch came back, too little was cut: propose more cuts, and never hold work on it.",
      "A merge, a payment, a sign-in and a public post are never choices",
    ]) {
      expect(guide).toContain(rule);
    }
  });

  it("tells each crewmate to name the choices it made alone", () => {
    expect(books(true).crewSections(work).join("\n")).toContain(CREW);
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
