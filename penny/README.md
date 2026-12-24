# Penny's own folder

Everything Penny adds on top of Infinitary lives here, so the weekly pull from Infinitary meets as few conflicts as possible.
`assets/app-icon.svg` is the app icon; `pnpm exec electron scripts/render-app-icon.mjs` renders it into `packaging/build/`.
`tree/` is the idea tree's core: its outline text, what the first mate may write to it, the first mate's `idea_tree` tool and the notice that a Piece was asked to become a task.

A part that Infinitary only loads from a folder of its own lives in that folder under Penny's name instead: the Idea tree runbook and its panel are `resources/runbooks/penny-tree/`, its unit tests `tests/penny/`, its journey `tests/e2e/idea-tree.spec.ts` and its review colors `src/renderer/src/design/review.css` (`docs/idea-tree.md`, "Where its parts live").

## GitHub workflows

Penny leaves out the Infinitary workflows it has no use for:

- `test-times.yml` needs a passed merge batch, and Penny runs none.
- `size-warning.yml` only starts Infinitary's file-split tasks; `pnpm check` still refuses a file over 2,000 lines.
- `docs-site.yml` and `docs-site-publish.yml` check and publish Infinitary's docs site.
- `release-announce.yml`, `republish-casks.yml` and `app-store-watch.yml` serve Infinitary's Discord, X, Homebrew tap and App Store listing.
- `contributors.yml`, `contributor-stop.yml`, `careful-review-check.yml`, `check-file-flag.yml`, `failed-checks.yml`, `triage-mark.yml` and `waiting-on-author.yml` run Infinitary's intake of outside pull requests.

Infinitary's scripts, comments and pages in `docs/` still name them, so the weekly pull meets fewer conflicts; read those parts as Infinitary's.

Four stay although they look unused:

- `contributor-agreement.yml` records who accepted Penny's own `CLA.md`.
- `feedback-labels.yml` labels the issues Penny's `/feedback` files.
- `batch-pull-request.yml`, with `batch-checks.yml` and `unplaced-jobs.yml`: `main.yml`, the branch check and the alpha's proof ask GitHub for its runs.
- `release.yml` cuts no release until Penny has its own signing, download storage and tap: nothing starts it here, but the project's own tests fail without it. It names Penny's app and data folder; the installer check it calls (`mac-installer.yml`) and its tap, download and signing names are still Infinitary's.

An outside pull request gets only the branch check (`ci.yml`) and the agreement check.
After it merges, `main.yml` leaves it to a next batch that Penny never runs, so start `main.yml` by hand to run the full check on it.

## The weekly pull from Infinitary

Penny keeps Infinitary's full history, so Infinitary's `main` merges in as an ordinary merge:

```sh
git remote add upstream https://github.com/infinitary-labs/infinitary-apps.git   # once per clone
git fetch upstream main
git switch -c upstream-merge origin/main
git merge upstream/main
```

Resolve each conflict in favor of Penny's rename where Infinitary changed the same line, then open a pull request for the merge.
A workflow Penny leaves out stays deleted when Infinitary changes it.
The idea tree adds one line or entry to each list Infinitary keeps of its own panels, runbooks, first mate tools and journeys, so a conflict there keeps both sides: `src/shared/plugins/frameLib.ts`, `src/shared/surfaces.ts`, `src/shared/runbookWords.ts`, `src/shared/appPanelWords.ts`, `scripts/generate-messages.ts`, `scripts/affected-journeys.ts` (`FALLBACKS`), `src/core/runbooks/runbooks.ts` (`BUILTIN_RUNBOOK_ORDER`), `src/core/session/tools.ts` (`FIRSTMATE_TOOLS`), `src/core/orchestrator/firstmateTools.ts`, `src/core/orchestrator/noticeWakes.ts`, `src/core/orchestrator/firstmateLane.ts`, `src/core/axi/seatRegistry.ts`, `scripts/dispatch-corpus/dispatchTurns.ts` and `src/renderer/src/plugins/frames/frameStylesheet.ts`.
The rename lives in a few places, so a conflict usually lands in one of them: `src/shared/pennyIdentity.json`, `src/shared/codeNames.ts` and `src/shared/userDataFolders.ts` (name, bundle id, data folders), `electron-builder.yml`, `package.json`, `packaging/release-source.json` and `packaging/release-identity.json` (update source), `src/core/telemetry.ts` (no diagnostics), and the Keychain names in `src/main/host/nativeSecrets.ts`.
`pnpm test:repeats` asks for its last measured peak plus 50% (`docs/testing.md`), so a conflict in `scripts/heavy-run-place.ts` or `scripts/unit-repeats.ts` keeps `lastPeakNeeds`, `keepLastPeak` and the `peakFile` they pass along.
