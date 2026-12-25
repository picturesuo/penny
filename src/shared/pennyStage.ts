/**
 * Which home the window draws: Penny's own (src/renderer/src/penny/), or
 * Infinitary's stage with its cube face, crew figures, welcome and Dark look,
 * whose code the weekly pull keeps. Only a run that is not the packaged app can
 * ask for Infinitary's, so its inherited journeys still test the code they were
 * written for (penny/README.md, "Penny's own home").
 */
const INFINITARY_STAGE_ARG = "--penny-infinitary-stage";
const INFINITARY_STAGE_ATTRIBUTE = "data-infinitary-stage";

/** Whether this run asks for Infinitary's stage. */
export const asksInfinitaryStage = (
  env: Readonly<Record<string, string | undefined>>,
  packaged: boolean,
): boolean => !packaged && env.PENNY_STAGE === "infinitary";

/** The page argument the main process adds, or none. */
export function stageArguments(
  env: Readonly<Record<string, string | undefined>>,
  packaged: boolean,
): string[] {
  return asksInfinitaryStage(env, packaged) ? [INFINITARY_STAGE_ARG] : [];
}

/** Marks the document from the preload's argv, before the page's first paint. */
export function markStage(root: Element | null, argv: readonly string[]): void {
  root?.toggleAttribute(INFINITARY_STAGE_ATTRIBUTE, argv.includes(INFINITARY_STAGE_ARG));
}

/** Whether this page draws Infinitary's stage. */
export function drawsInfinitaryStage(root: Element = document.documentElement): boolean {
  return root.hasAttribute(INFINITARY_STAGE_ATTRIBUTE);
}
