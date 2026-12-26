/**
 * Penny's name in the words it takes from Infinitary (penny/README.md, "The
 * app's name in its words"). Infinitary's language files keep their own lines,
 * so the weekly pull brings a changed line in with no conflict; what a person
 * reads goes through here on its way out and says Penny.
 *
 * Pure, with no import: the message compiler and the release notes scripts
 * load it with Node's own type stripping.
 */

/** The app's name as a word of its own, German's genitive with it; never the company, Infinitary Labs. */
const NAME = "Infinitarys?(?!\\w| Labs\\b)";

/** Infinitary starts with a vowel and Penny does not, so the word before the name changes with it. */
const WORD_BEFORE: Readonly<Record<string, readonly (readonly [RegExp, string])[]>> = {
  // an Infinitary window: a Penny window
  en: [[new RegExp(`\\b([Aa])n (?=${NAME})`, "g"), "$1 "]],
  // d’Infinitary, qu’Infinitary, l’Infinitary installé: de Penny, que Penny, le Penny installé
  fr: [[new RegExp(`(\\p{L})[’'](?=${NAME})`, "gu"), "$1e "]],
  // e Infinitary: y Penny
  es: [
    [new RegExp(`(?<!\\p{L})e (?=${NAME})`, "gu"), "y "],
    [new RegExp(`(?<!\\p{L})E (?=${NAME})`, "gu"), "Y "],
  ],
  // об Infinitary: о Penny
  ru: [[new RegExp(`(?<!\\p{L})([Оо])б (?=${NAME})`, "gu"), "$1 "]],
};

const EVERY_NAME = new RegExp(`\\b${NAME}`, "g");

/** The words with Penny where they say Infinitary, in the language they are written in. */
export function saysPenny(words: string, language = "en"): string {
  if (!words.includes("Infinitary")) return words;
  const before = WORD_BEFORE[language] ?? [];
  return before
    .reduce((text, [pattern, instead]) => text.replace(pattern, instead), words)
    .replace(EVERY_NAME, (name) => (name.endsWith("s") ? "Pennys" : "Penny"));
}

/**
 * The messages that name Infinitary because they mean it. Both are only on the
 * page a shared link opens, which Infinitary Labs serves and reads reports for
 * until Penny has a share service of its own.
 */
export const INFINITARYS_MESSAGES: readonly string[] = ["shareMadeWith", "shareReportSaid"];

/**
 * The messages that name a thing on the computer in small letters, and what
 * Penny calls it: the account it makes there (HOME_ACCOUNT in
 * src/core/devices/homeAccount.ts) and its command (src/main/runCommand.ts).
 * Any other small infinitary is a real place or address, such as
 * .infinitary/settings.json, and stays.
 */
const SMALL_NAMES: Readonly<Record<string, string>> = {
  devicesHomeAccountAsk: "penny",
  shellGateCommandsMac: "penny-for-your-thoughts",
};

/** One catalog message as Penny says it: its words, or each of its plural forms. */
export function pennysMessage(language: string, id: string, message: unknown): unknown {
  if (INFINITARYS_MESSAGES.includes(id)) return message;
  const smallName = SMALL_NAMES[id];
  const say = (words: string): string => {
    const said = saysPenny(words, language);
    return smallName ? said.replace(/\binfinitary\b/g, smallName) : said;
  };
  if (typeof message === "string") return say(message);
  if (!message || typeof message !== "object" || Array.isArray(message)) return message;
  return Object.fromEntries(
    Object.entries(message).map(([form, words]) => [
      form,
      typeof words === "string" ? say(words) : words,
    ]),
  );
}

/**
 * A release note's line as Penny says it. A line that names Penny already is
 * Penny's own, and one that names both apps means both.
 */
export function noteSaysPenny(words: string): string {
  return /\bPenny\b/.test(words) ? words : saysPenny(words);
}
