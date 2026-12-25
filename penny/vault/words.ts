/**
 * The words the vault indexes a leaf under, and the words a complaint is
 * looked up by (docs/idea-tree.md, "The vault"): kept together so that what
 * is indexed is what a search can find.
 */

/**
 * English words that say something is wrong, or nothing at all, and never
 * where. Other languages lean on the index's own weights, which count a word
 * that most leaves hold for next to nothing.
 */
const FILLER = new Set(
  (
    "a about after all also always am an and any are as at be been being but by can cannot could did do does doing " +
    "don't doesn't didn't isn't aren't wasn't won't can't couldn't i'm i've it's that's there's " +
    "each else even ever every for from get gets getting give gives go goes going got had has have he her here him his how i if in into is it its just keep keeps " +
    "kind know like lot make makes many maybe me more most much my never no not now of off on one only or other our out over own " +
    "please quite rather really same see seem seems she should so some something somehow sometimes still such than that the their them then there these they thing things this those though to too " +
    "try trying up us use using very want was way we well were what when where which while who why will with without would yet you your " +
    "annoying bad broken bug confusing doesnt dont feel feeling feels felt fix good hate isnt issue off problem right wrong weird wont work working works"
  ).split(" "),
);

/** What is left of an English word cut at its apostrophe, as in "she's". */
const ENDING = new Set(["s", "t", "d", "m", "ll", "re", "ve"]);

/** Scripts written without spaces, or that glue endings on: read two letters at a time. */
const UNSPACED = /[\p{scx=Han}\p{scx=Hira}\p{scx=Kana}\p{scx=Hang}\p{scx=Thai}]/u;
const RUNS =
  /[\p{scx=Han}\p{scx=Hira}\p{scx=Kana}\p{scx=Hang}\p{scx=Thai}]+|[^\p{scx=Han}\p{scx=Hira}\p{scx=Kana}\p{scx=Hang}\p{scx=Thai}]+/gu;

function pairs(run: string): string[] {
  const letters = Array.from(run);
  return letters.length < 2
    ? letters
    : letters.slice(1).map((letter, index) => `${letters[index]}${letter}`);
}

function wordsIn(text: string): string[] {
  const words = text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+(?:['’][\p{L}]+)?/gu) ?? [];
  return words
    .filter((word) => !FILLER.has(word.replace("’", "'")))
    .flatMap((word) => word.split(/['’]/))
    .filter((word) => !FILLER.has(word) && !ENDING.has(word))
    .flatMap((word) =>
      (word.match(RUNS) ?? []).flatMap((run) => (UNSPACED.test(run) ? pairs(run) : run)),
    );
}

/**
 * A leaf's words as the index is handed them. Sorted, since the ranking reads
 * no order: the file then holds which words a leaf has, never what was said.
 */
export function indexed(texts: readonly string[]): string {
  return texts.flatMap(wordsIn).sort().join(" ");
}

/** The most different words of a complaint that are looked up. */
const ASKED_MAX = 32;

/** What the index is asked for a complaint, or null when it says nothing to look up. */
export function matchFor(said: readonly string[]): string | null {
  const words = [...new Set(said.flatMap(wordsIn))].slice(0, ASKED_MAX);
  return words.length > 0 ? words.map((word) => `"${word}"`).join(" OR ") : null;
}
