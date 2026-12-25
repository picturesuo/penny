import { markStage, stageArguments } from "@shared/pennyStage";
import { beforeAll } from "vitest";
import { readsInfinitaryStage } from "../helpers/infinitaryStage";
import { freshPage } from "./freshPage";

// The browser project's setup (vitest.config.ts): before each file, a page
// holding nothing an earlier file left, on the home the file reads.
await freshPage();
// biome-ignore lint/correctness/noEmptyPattern: Vitest refuses a suite hook whose first argument is not destructured.
beforeAll(({}, suite) => {
  markStage(
    document.documentElement,
    stageArguments(
      { PENNY_STAGE: readsInfinitaryStage(suite.file.filepath) ? "infinitary" : "" },
      false,
    ),
  );
});
