// zz-pick.ts <list file> <lane> <group>/<count> <list | repo-relative output>: one lane's named window tests, dealt by recorded time
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
const groups = await import(pathToFileURL(join(process.cwd(), "scripts/journey-groups.ts")).href);
const [list, lane, group] = process.argv.slice(2) as [string, string, string];
const named = new Set(list.split(",").flatMap((file) => readFileSync(file, "utf8").split("\n").filter(Boolean)));
const [index, count] = group.split("/").map(Number);
const timings = groups.readJourneyTimings();
const inLane: string[] = groups.laneFiles(lane).filter((file: string) => named.has(file.split("/").at(-1)!));
const files: string[] = groups.journeyGroup({ platform: "linux", lane, index, count }, timings, inLane);
console.error(`${lane} ${group}: ${files.length} files, about ${Math.round(files.reduce((sum, file) => sum + (timings.linux[file] ?? 0), 0))} s`);
console.log(files.map((file) => `tests/e2e/${file.split("/").at(-1)}`).join("\n"));
