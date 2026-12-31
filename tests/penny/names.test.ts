import { describe, expect, it } from "vitest";
import { noteSaysPenny, saysPenny } from "../../penny/names";
import { compileCatalogs, readCatalogs } from "../../scripts/generate-messages";
import { HOME_ACCOUNT } from "../../src/core/devices/farHome";
import {
  devicesHomeAccountAsk,
  shellGateCommandsMac,
} from "../../src/shared/i18n/messages.generated";

/**
 * Penny's name in the words it takes from Infinitary (the maintainer's ask:
 * everything a person reads names Penny, in every language, and what must
 * name Infinitary keeps doing so; penny/README.md, "The app's name in its
 * words"). The sentences are the catalogs' own.
 */
describe("Penny's name in Infinitary's sentences", () => {
  it.each([
    [
      "en",
      "{device} runs an Infinitary too old to build this computer's code.",
      "{device} runs a Penny too old to build this computer's code.",
    ],
    [
      "fr",
      "{name} est un fournisseur qu’Infinitary connaît déjà, donc cette entrée n’est pas lue.",
      "{name} est un fournisseur que Penny connaît déjà, donc cette entrée n’est pas lue.",
    ],
    [
      "fr",
      "Renouvelez la connexion de votre organisation en dehors d’Infinitary si besoin.",
      "Renouvelez la connexion de votre organisation en dehors de Penny si besoin.",
    ],
    [
      "es",
      "{computer} te inicia sesión como root, e Infinitary no se ejecuta como root.",
      "{computer} te inicia sesión como root, y Penny no se ejecuta como root.",
    ],
    [
      "de",
      "Ein Token, das nur in Infinitarys Speicher bleibt",
      "Ein Token, das nur in Pennys Speicher bleibt",
    ],
  ])("changes the word before the name with it, in %s", (language, infinitarys, pennys) => {
    expect(saysPenny(infinitarys, language)).toBe(pennys);
  });

  it("leaves the company's name and the project's settings file as they are", () => {
    const company = "Infinitary Labs never sees the address.";
    expect(saysPenny(company)).toBe(company);
    const file = "Project {name} · its .infinitary/settings.json at {commit}";
    expect(saysPenny(file)).toBe(file);
  });

  it("leaves a release note that names both apps as it was written", () => {
    expect(noteSaysPenny("Infinitary keeps running while its window is closed.")).toBe(
      "Penny keeps running while its window is closed.",
    );
    const both = "Penny's stage takes the place of Infinitary's.";
    expect(noteSaysPenny(both)).toBe(both);
  });
});

describe("every compiled message in every language", () => {
  const sources = readCatalogs();
  const catalogs = Object.entries(sources).map(
    ([language, source]) =>
      [language, JSON.parse(source) as Record<string, string | Record<string, string>>] as const,
  );
  const compiled = compileCatalogs(sources);
  const files = Object.entries({
    "the desktop's English": compiled.output,
    ...compiled.translations,
    ...compiled.panels,
    ...compiled.phone,
  });
  const APP = /(?<!\w)Infinitarys?(?!\w| Labs\b)/g;

  it("names Penny, but for the two lines about Infinitary's own share page", () => {
    const infinitarys = catalogs.flatMap(([, messages]) => [
      String(messages.shareMadeWith),
      String(messages.shareReportSaid),
    ]);
    const wrong = files.flatMap(([file, text]) =>
      text
        .split("\n")
        .filter((line) => line.match(APP) && !infinitarys.some((said) => line.includes(said)))
        .map((line) => `${file}: ${line.trim()}`),
    );
    expect(wrong).toEqual([]);
  });

  it("names Penny as often as Infinitary's sentence named Infinitary, with the word before it right", () => {
    // What stands before Infinitary and never before Penny, by the language's own spelling rules.
    const MISFIT: Record<string, RegExp> = {
      en: /\b[Aa]n Penny/,
      fr: /\p{L}[’']Penny/u,
      es: /(?<!\p{L})[eE] Penny/u,
      ru: /(?<!\p{L})[Оо]б Penny/u,
    };
    let renamed = 0;
    for (const [language, messages] of catalogs) {
      const desktop = language === "en" ? compiled.output : compiled.translations[language];
      if (!desktop) throw new Error(`${language} compiled into nothing`);
      const strings = compiled.phone[
        `ios/Infinitary/InfinitaryKit/Sources/InfinitaryKit/Resources/${language}.lproj/Localizable.strings`
      ] as string;
      const said = new Map(
        strings.split("\n").flatMap((line) => {
          const [, id, words] = /^"(\w+)" = "(.*)";$/.exec(line) ?? [];
          return id && words !== undefined ? [[id, words] as const] : [];
        }),
      );
      for (const [id, message] of Object.entries(messages)) {
        if (typeof message !== "string" || !message.match(APP)) continue;
        if (id === "shareMadeWith" || id === "shareReportSaid") continue;
        const words = said.get(id);
        const names = (text: string | undefined, name: RegExp) => text?.match(name)?.length ?? 0;
        expect(names(words, /(?<!\w)Pennys?(?!\w)/g), `${language} ${id}: ${words}`).toBe(
          names(message, APP) + names(message, /(?<!\w)Pennys?(?!\w)/g),
        );
        renamed++;
      }
      const misfit = MISFIT[language];
      if (misfit) expect(`${desktop}\n${strings}`).not.toMatch(misfit);
    }
    // Every language names the app in hundreds of its sentences, so none was skipped.
    expect(renamed).toBeGreaterThan(400 * catalogs.length);
  });

  it("names the account and the command by the names they have on the computer", () => {
    expect(devicesHomeAccountAsk()).toBe(
      `Make an account named ${HOME_ACCOUNT} there for your first mate?`,
    );
    expect(shellGateCommandsMac({ path: "/Applications/Penny.app" })).toBe(
      "On a Mac, type /Applications/Penny.app in place of penny-for-your-thoughts.",
    );
  });
});
