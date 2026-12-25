import type { Scenario } from "../mockProvider";

/**
 * The question of what feels off (`penny/vault/search.ts`), answered in one
 * word as a chat model would: the last leaf named, which the words alone never
 * put first. A scripted answer proves that the app reads the pick, not that a
 * model picks well.
 */
export const whatsOff: Scenario = () => (request) => {
  if (!request.body.includes("Pick the one piece that most likely causes what they describe"))
    return undefined;
  const pick = request.body.match(/Answer with exactly one of: ([^.]*), unsure\./)?.[1];
  return pick ? { text: pick.split(", ").at(-1) ?? "" } : undefined;
};
