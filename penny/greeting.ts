import { inLanguage } from "../src/shared/i18n/current";
import { SOURCE_LANGUAGE } from "../src/shared/i18n/languages";
import * as m from "../src/shared/i18n/messages.generated";

/**
 * What a new person saw on Penny's own home (penny/README.md), in English
 * words, as the first mate's context carries it in place of Infinitary's
 * stage greeting.
 */
export const PENNY_GREETING = inLanguage(SOURCE_LANGUAGE, () => ({
  title: m.pennyOpenAsk(),
  // i18n-exempt: served to the first mate in English
  body: `<p>One box asked this before sign-in, with one example under it: “${m.pennyOpenExample()}”. Pressing the example makes it the idea. After sign-in the idea waits unsent in the message box, and the question stays above the box until the first message is sent.</p>`,
}));
