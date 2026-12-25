import * as m from "@shared/i18n/messages.generated";
import { SMALLEST_WINDOW } from "@shared/smallestWindow";
import { expect, test } from "vitest";
import { page, userEvent } from "vitest/browser";
import { fakeBridge } from "./bridge";
import { button, shown } from "./devicesTab";
import { freshHome } from "./freshHome";
import { inspectScreen, languages, speak } from "./languageSweep";
import { APP_WINDOW, openWindow } from "./window";

/**
 * Where Penny's first open stands in the window, as the approved drawing of
 * it places each part (penny/README.md, "Penny's own home"): the idea box
 * hangs from 52% of the window's height, and what the one small link opens
 * stands centred, one choice on each side of the middle.
 */
test("the idea box and the two other computers stand where the drawing puts them", async () => {
  await page.viewport(APP_WINDOW.width, APP_WINDOW.height);
  await openWindow(fakeBridge(freshHome()));
  const idea = await shown("[data-penny-idea]");
  await expect.poll(() => idea.getBoundingClientRect().top).toBeCloseTo(416, 0);
  await page.viewport(APP_WINDOW.width, 640);
  await expect.poll(() => idea.getBoundingClientRect().top).toBeCloseTo(332.8, 0);

  await userEvent.click(button(document.body, m.pennyOpenElsewhere()));
  const another = (await shown('[data-gate-choice="another"]')).getBoundingClientRect();
  const running = (await shown('[data-gate-choice="running"]')).getBoundingClientRect();
  expect(running.top).toBe(another.top);
  expect((another.left + running.right) / 2).toBeCloseTo(APP_WINDOW.width / 2, 0);
});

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
