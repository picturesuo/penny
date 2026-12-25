import * as m from "@shared/i18n/messages.generated";
import { SMALLEST_WINDOW } from "@shared/smallestWindow";
import { expect, test } from "vitest";
import { page, userEvent } from "vitest/browser";
import { fakeBridge } from "./bridge";
import { shown } from "./devicesTab";
import { freshHome } from "./freshHome";
import { inspectScreen, languages, speak } from "./languageSweep";
import { openWindow } from "./window";

// docs/i18n.md, "The checks": every screen's words are the catalog's and fit the smallest window.
test("in every swept language the first open's words fit the smallest window", async () => {
  await page.viewport(SMALLEST_WINDOW.width, SMALLEST_WINDOW.height);
  await openWindow(fakeBridge(freshHome()));
  const found: string[] = [];
  const read = async (tag: string, hook: string, words: () => string) => {
    const part = await shown(hook);
    await expect.poll(() => part.innerText.trim()).toBe(words());
    for (const drawn of ["[data-penny-mark]", "[data-penny-first]"])
      for (const finding of inspectScreen(await shown(drawn))) found.push(`${tag}: ${finding}`);
  };
  for (const tag of languages) {
    speak(tag);
    await read(tag, "[data-penny-example]", () => m.pennyOpenExample());
    await userEvent.click(await shown("[data-penny-example]"));
    await read(tag, '[data-gate-choice="here"]', () => m.pennyOpenSignIn());
    await userEvent.click(await shown("[data-penny-edit]"));
    await userEvent.clear(await shown("[data-penny-idea]"));
  }
  expect(found).toEqual([]);
});
