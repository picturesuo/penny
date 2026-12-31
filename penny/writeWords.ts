/**
 * Writes Infinitary's language files as Penny says them, one folder per
 * language. The Android tests hold the app's words to the language files
 * themselves, never to the words the compiler wrote, and run on a JVM that
 * cannot call names.ts, so their build asks for this copy
 * (android/kit/build.gradle.kts).
 *
 *   node penny/writeWords.ts <folder>
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { pennysMessage } from "./names.ts";

const CATALOG = fileURLToPath(new URL("../src/shared/i18n/messages", import.meta.url));

export function writePennysWords(folder: string, catalog = CATALOG): void {
  rmSync(folder, { recursive: true, force: true });
  for (const entry of readdirSync(catalog, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const language = entry.name;
    mkdirSync(join(folder, language), { recursive: true });
    for (const file of readdirSync(join(catalog, language))) {
      if (!file.endsWith(".json")) continue;
      const messages: Record<string, unknown> = JSON.parse(
        readFileSync(join(catalog, language, file), "utf8"),
      );
      const said = Object.fromEntries(
        Object.entries(messages).map(([id, words]) => [id, pennysMessage(language, id, words)]),
      );
      writeFileSync(join(folder, language, file), JSON.stringify(said));
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const folder = process.argv[2];
  if (!folder) throw new Error("Usage: node penny/writeWords.ts <folder>");
  writePennysWords(folder);
}
