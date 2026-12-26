import releaseSource from "../../packaging/release-source.json" with { type: "json" };
import { SOURCE_LANGUAGE } from "./i18n/languages.ts";

/** Penny's public project, whose first page says how to get Penny and whose files hold its help pages. */
const PROJECT_PAGE = `https://github.com/${releaseSource.repository}`;

/** Where Penny's own docs site is published (penny/README.md, "The docs site"), in English only. */
export const PENNY_SITE = "https://picturesuo.github.io/penny/";

/**
 * Pages the desktop app or the phone opens. One that is null has no page of Penny's own, so nothing on screen offers
 * it and nothing leads to Infinitary's in its place.
 */
export const PRIVACY_POLICY_PAGE: string | null = `${PENNY_SITE}privacy/`;
/** Where a person gets Infinitary for their computer, which the phone's first screen names. */
export const DOWNLOADS_PAGE = PROJECT_PAGE;
/**
 * The iPhone and iPad app on the App Store: About in the iPhone's Settings opens it, the desktop's phone panel draws it
 * as a code for the phone's camera, and `infinitary link --phone` prints it. It stays null until Penny's own app is
 * listed; an address that names no country sends each visitor to their own country's store.
 */
export const APP_STORE_PAGE: string | null = null;
/**
 * The Android app on Google Play, which the desktop's phone panel draws beside the App Store's code and
 * `infinitary link --phone` prints. It stays null until the listing is live, since a code for an app Google Play does
 * not list opens its "not found" page; the listing's address is `https://play.google.com/store/apps/details?id=` and
 * the Android app's package name.
 */
export const GOOGLE_PLAY_PAGE: string | null = null;

/** Where each phone gets the app, in the order the phone panel and the link command show them; empty while no store lists it. */
export function phoneAppStores(
  googlePlay: string | null = GOOGLE_PLAY_PAGE,
  appStore: string | null = APP_STORE_PAGE,
): readonly { store: "app-store" | "google-play"; page: string }[] {
  return [
    ...(appStore ? [{ store: "app-store" as const, page: appStore }] : []),
    ...(googlePlay ? [{ store: "google-play" as const, page: googlePlay }] : []),
  ];
}
/** Where Infinitary's docs site is published, which `docs-site/` builds for; nothing in Penny opens it. */
export const DOCS_SITE = "https://docs.getinfinitary.com";
/**
 * A help page and one of its sections. English opens Penny's site; every other language opens Infinitary's translated
 * page in Penny's own project, since Penny's site is in English only. The section is the English heading's id, which
 * GitHub finds on no translated page, so one opens at its top.
 */
export function docsPage(page: string, section: string, language: string): string {
  if (language === SOURCE_LANGUAGE) return `${PENNY_SITE}${page}/#${section}`;
  return `${PROJECT_PAGE}/blob/main/docs-site/src/content/docs/${language.toLowerCase()}/${page}.md#${section}`;
}
