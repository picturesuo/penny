import { readFileSync } from "node:fs";
import { pages } from "../../penny/docs-site/stage";

const SITE = "https://picturesuo.github.io/penny/";
const PROJECT = "https://github.com/picturesuo/penny/blob/main/";

/** The Markdown a help link opens: a page of Penny's docs site, or a file of its project on GitHub. */
export function pageAt(address: URL): string {
  const link = address.href.replace(address.hash, "");
  if (link.startsWith(PROJECT))
    return readFileSync(new URL(`../../${link.slice(PROJECT.length)}`, import.meta.url), "utf8");
  const page = link.startsWith(SITE) && pages().get(`${link.slice(SITE.length, -1)}.md`);
  if (!page) throw new Error(`Penny has no page at ${address}`);
  return page;
}
