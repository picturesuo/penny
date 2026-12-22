# Penny's own folder

Everything Penny adds on top of Infinitary lives here, so the weekly pull from Infinitary meets as few conflicts as possible.
`assets/app-icon.svg` is the app icon; `pnpm exec electron scripts/render-app-icon.mjs` renders it into `packaging/build/`.
`tree/` is the idea tree's core: its outline text, what the first mate may write to it and the first mate's `idea_tree` tool.
`design/review.css` holds the idea tree's three review colors.

A part that Infinitary only loads from a folder of its own lives in that folder under Penny's name instead: the Idea tree runbook and its panel are `resources/runbooks/penny-tree/`, its unit tests `tests/penny/` and its journey `tests/e2e/idea-tree.spec.ts` (`docs/idea-tree.md`, "Where its parts live").

## The weekly pull from Infinitary

Penny keeps Infinitary's full history, so Infinitary's `main` merges in as an ordinary merge:

```sh
git remote add upstream https://github.com/infinitary-labs/infinitary-apps.git   # once per clone
git fetch upstream main
git switch -c upstream-merge origin/main
git merge upstream/main
```

Resolve each conflict in favor of Penny's rename where Infinitary changed the same line, then open a pull request for the merge.
The idea tree adds one line or entry to each list Infinitary keeps of its own panels, runbooks and first mate tools, so a conflict there keeps both sides: `src/shared/plugins/frameLib.ts`, `src/shared/surfaces.ts`, `src/shared/runbookWords.ts`, `src/shared/appPanelWords.ts`, `scripts/generate-messages.ts`, `src/core/runbooks/runbooks.ts` (`BUILTIN_RUNBOOK_ORDER`), `src/core/session/tools.ts` (`FIRSTMATE_TOOLS`), `src/core/orchestrator/firstmateTools.ts`, `src/core/axi/seatRegistry.ts`, `scripts/dispatch-corpus/dispatchTurns.ts` and `src/renderer/src/plugins/frames/frameStylesheet.ts`.
The rename lives in a few places, so a conflict usually lands in one of them: `src/shared/pennyIdentity.json`, `src/shared/codeNames.ts` and `src/shared/userDataFolders.ts` (name, bundle id, data folders), `electron-builder.yml`, `package.json`, `packaging/release-source.json` and `packaging/release-identity.json` (update source), `src/core/telemetry.ts` (no diagnostics), and the Keychain names in `src/main/host/nativeSecrets.ts`.
