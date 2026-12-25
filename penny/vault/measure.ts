import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";

/**
 * Prints how often the right leaf is among the three the search answers, and
 * every complaint it missed (docs/idea-tree.md, "How well it finds").
 *
 *   node penny/vault/measure.ts                                    the made-up tree
 *   node penny/vault/measure.ts <data folder>/firstmate.db <complaints.json>    a real one
 *
 * The complaints are a list of { "said": "...", "leaves": ["a leaf's whole title"] }.
 * A real record is read into memory and never written, and nothing leaves this computer.
 */
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../..");
const MADE_UP = join(ROOT, "tests/fixtures/idea-tree-search");

const [record, file = join(MADE_UP, "complaints.json")] = process.argv.slice(2);
const { module } = await runnerImport<typeof import("./measured.ts")>(join(HERE, "measured.ts"), {
  configFile: false,
  root: ROOT,
  logLevel: "error",
  resolve: { alias: { "@shared": join(ROOT, "src/shared") } },
});
const db = record
  ? module.recordIn(resolve(record))
  : module.recordOf(readFileSync(join(MADE_UP, "tree.txt"), "utf8").trimEnd());
const { leaves, tried } = await module.measured(db, JSON.parse(readFileSync(file, "utf8")));
const missed = tried.filter((one) => !one.found.some((title) => one.leaves.includes(title)));
const first = tried.filter((one) => one.leaves.includes(one.found[0] ?? "")).length;
console.log(
  `${tried.length - missed.length} of ${tried.length} complaints had a right leaf among the three, ${first} had one first, over ${leaves} leaves.`,
);
for (const { said, leaves: right, found } of missed)
  console.log(
    `missed: ${said}\n  right: ${right.join(" | ")}\n  found: ${found.join(" | ") || "nothing"}`,
  );
