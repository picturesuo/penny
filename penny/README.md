# Penny's own folder

Everything Penny adds on top of Infinitary lives here, so the weekly pull from Infinitary meets as few conflicts as possible.
`assets/app-icon.svg` is the app icon: Penny's painted thought bubble, a 248-pixel picture held inside the SVG, on a paper tile.
After it changes, run `scripts/render-app-icon.mjs` (Mac, Windows and Linux), `scripts/render-tray-icon.mjs` (the top bar) and `scripts/render-phone-icon.mjs` (iPhone, Google Play's icon and banner, and Android's icon and alert icon); each file's header says how.
`tree/` is the idea tree's core: its outline text, what the first mate may write to it, the first mate's `idea_tree` tool, the notice that a Piece was asked to become a task, and where a copy of the runbook keeps its trees, the tree's rules, and where the window draws each row.
`vault/` finds the leaves behind what a person says feels off, and holds the index it searches (`docs/idea-tree.md`, "The vault").

A part that Infinitary only loads from a folder of its own lives in that folder under Penny's name instead: the Idea tree runbook is `resources/runbooks/penny-tree/`, its unit tests `tests/penny/`, and its journeys `tests/e2e/idea-tree.spec.ts`, `tests/e2e/idea-tree-arrival.spec.ts`, `tests/e2e/idea-tree-kept.spec.ts` and `tests/e2e/idea-tree-feels-off.spec.ts` (`docs/idea-tree.md`, "Where its parts live").

## Penny's own home

`src/renderer/src/penny/` draws the home Penny ships, as the approved drawing of its first window shows it.

- **The icon.** `PennyMark.tsx` draws the app icon where Infinitary draws its cube face and crew.
  It says the first mate's state to a screen reader, and hides while a card is up.
- **The first open.** `PennyFirstOpen.tsx` shows an app nobody has signed in to one box for the idea, one example and one small link.
  It shows until someone signs in, whatever notice, card or restart came before (`docs/first-launch.md`, "Before anyone signs in").
  Enter, Continue or the example moves on to the ask to sign in, under the idea; Edit idea and Escape go back.
  The idea is the main message's own text, so it outlasts every step and waits in the message box, unsent, once a sign-in works.
  Use another computer opens the other two places a first mate can live.
  Like Infinitary's gate, it says which computer this one last left, and lets a computer that adds this one take it over.
  The sign-in steps, those two places and every later gate stay Infinitary's `FirstRunGate`, which takes the first open's heading and Back through its `opening`.
- **The greeting.** `PennyGreeting.tsx` asks the same question over the message box until the first message is sent.
  `penny/greeting.ts` tells the first mate what the person saw there.
- **The idea tree.** `tree/` draws the whole tree in the middle of the home once there is one (`docs/idea-tree.md`, "The window").
- **The look.** Penny's six colors are the `penny` theme in `src/shared/colorThemes.ts`, and `FIRST_LOOK` in `src/shared/preferences.ts` starts an app with no saved look in them, in the computer's own font.
  A saved look stays as it is.

Infinitary's stage keeps its code, so the weekly pull still merges, and its inherited tests still run against it.
`src/shared/pennyStage.ts` draws that stage, in Infinitary's own starting look, when an app that is not packaged starts with `PENNY_STAGE=infinitary`; the installed app ignores it.
The test files that read that stage are listed once, in `tests/helpers/infinitaryStage.ts`, and both the journeys and the browser tests open it for them.
Every other test runs on Penny's home, and `tests/e2e/penny-first-open.spec.ts` covers it.

## The docs site

`docs-site/` stays Infinitary's, so the weekly pull meets no conflict there; Penny's site is built from its English pages.
`docs-site/stage.ts` here gives them Penny's name, makes the edits in `docs-site/facts.ts`, and lays Penny's own pages in `docs-site/pages/` over them: home, install, first launch, the idea tree, privacy, updating and help.
The site is in English only, in Penny's colors, and loads nothing from another site.

```sh
pnpm --dir docs-site install
node penny/docs-site/stage.ts                                  # writes docs-site/.penny/, which Git ignores
(cd docs-site/.penny && ../node_modules/.bin/astro build)      # builds docs-site/.penny/dist/
```

`tests/penny/docsSite.test.ts` checks every link, and that no page still says Infinitary where it means Penny.
When a pull changes words that `facts.ts` edits, that test names the page: read the new words, then fix or drop the edit.
A new Infinitary page joins the site by itself; add it to the sidebar in `docs-site/site/astro.config.mjs`, or to `LEFT_OUT`.
A change to what leaves a person's computer updates `docs-site/pages/privacy.md` in the same pull request.

The site is online at `https://picturesuo.github.io/penny/` (`PENNY_SITE` in `src/shared/sitePages.ts`), and the app's privacy link and its English help links open it.
A merge does not update it: `penny-docs.yml` publishes it when someone starts it on `main` with `publish` ticked.
`DOCS_SITE` there stays Infinitary's address, which `docs-site/` builds with.

## GitHub workflows

Penny leaves out the Infinitary workflows it has no use for:

- `test-times.yml` needs a passed merge batch, and Penny runs none.
- `size-warning.yml` only starts Infinitary's file-split tasks; `pnpm check` still refuses a file over 2,000 lines.
- `docs-site.yml` and `docs-site-publish.yml` check and publish Infinitary's docs site.
- `release-announce.yml`, `republish-casks.yml` and `app-store-watch.yml` serve Infinitary's Discord, X, Homebrew tap and App Store listing.
- `contributors.yml`, `contributor-stop.yml`, `careful-review-check.yml`, `check-file-flag.yml`, `failed-checks.yml`, `intake-shadow.yml`, `triage-mark.yml` and `waiting-on-author.yml` run Infinitary's intake of outside pull requests.

Infinitary's scripts, comments and pages in `docs/` still name them, so the weekly pull meets fewer conflicts; read those parts as Infinitary's.

`penny-docs.yml` is Penny's own ("The docs site").

Four stay although they look unused:

- `contributor-agreement.yml` records who accepted Penny's own `CLA.md`.
- `feedback-labels.yml` labels the issues Penny's `/feedback` files.
- `batch-pull-request.yml`, with `batch-checks.yml` and `unplaced-jobs.yml`: `main.yml`, the branch check and the alpha's proof ask GitHub for its runs.
- `release.yml` cuts no release until Penny has its own signing, download storage and tap: nothing starts it here, but the project's own tests fail without it. It names Penny's app and data folder; the installer check it calls (`mac-installer.yml`) and its tap, download and signing names are still Infinitary's.

An outside pull request gets only the branch check (`ci.yml`) and the agreement check.
After it merges, `main.yml` leaves it to a next batch that Penny never runs, so start `main.yml` by hand to run the full check on it.

## The app's name in its words

What a person reads in the windows, in a terminal and on the phone says Penny, and so does what a model is told.
Infinitary's language files, release notes, comments and pages in `docs/` keep its name, so the weekly pull meets no conflict over it.

- **The language files.** `scripts/generate-messages.ts` puts Penny's name into every message as it compiles them, for the desktop and both phone apps.
  The name takes its sentence's grammar with it: an Infinitary becomes a Penny, d’Infinitary becomes de Penny, and Infinitarys becomes Pennys.
  `names.ts` holds that rule for each language, and the two messages that keep Infinitary's name because they are about its share page.
  The Android tests read the language files through `writeWords.ts`, which writes them out with Penny's name, so those tests need Node.
- **Words typed in code** say Penny where they stand.
  `node penny/nameCheck.ts`, a step of `pnpm check`, refuses a line that calls the app Infinitary, or that tells a person to type `infinitary run` where Penny's command is `penny-for-your-thoughts`.
  A name another program reads, such as a published file's, stays Infinitary's through `KEPT` there, with its reason.
  The check does not read the words typed by hand in the two phone apps.
- **What's New** shows Infinitary's release notes under Penny's name as a release packs them (`buildCatalog` in `src/core/releaseNotes/catalog.ts`); the files in `release-notes/changes/` stay as written.
- **The company** is always Infinitary Labs, in the license, the credits and every line about it.

A commit the app makes for itself is by `Penny <penny@localhost>` (`src/core/workspace/git.ts`).

## The weekly pull from Infinitary

Penny keeps Infinitary's full history, so Infinitary's `main` merges in as an ordinary merge:

```sh
git remote add upstream https://github.com/infinitary-labs/infinitary-apps.git   # once per clone
git fetch upstream main
git switch -c upstream-merge origin/main
git merge upstream/main
```

Resolve each conflict in favor of Penny's rename where Infinitary changed the same line, then open a pull request for the merge.

**Merge that pull request as a merge commit, never a squash or a rebase**: either one drops the shared history, and the next pull meets every old conflict again.
Turn squash and rebase merging off in the repository's settings just before it merges and back on right after, since every other Penny pull request is squashed.
When Penny's `main` moves while the pull request is open, merge `main` into the branch instead of rebasing it.

Settle the conflicts in this order:

1. **Workflows.** A workflow Penny leaves out stays deleted when Infinitary changes it.
   Delete a new Infinitary workflow that only serves its outside intake, releases or docs site, delete the test that only reads it, and add it to the list above.
2. **Words.** Penny's own words live in each language's `penny.json` under `src/shared/i18n/messages/`, so keep them out of Infinitary's catalogs.
   Its only other words are the idea tree's two rows in each `settings.json`, the app's name in each `shell.json`, the idea tree rows of the glossaries, and the lines that name who gets a person's data: `settingsSharingUpdateCheck` and `settingsRunbookFeedbackDescription` in `settings.json`, `composerHintFeedback` in `composer.json`, `feedbackTaskTitle` in `feedback.json`, and `phoneReportLead`, `phoneReportOff` and `phoneReportSent` in `phone.json`.
   A language new to Infinitary needs all of them, and an entry in `PLURAL_FORMS` in `scripts/generate-messages.ts`.
   Infinitary's `follow.json`, its line about following it on X, stays deleted in every language.
   Where only the app's name differs on a conflicting line in code, take Infinitary's side, then run `node penny/nameCheck.ts --write`, and again with the names of the test files that quote those lines.
3. **Generated files.** Never settle one by hand: take Infinitary's side of each file `.gitattributes` marks generated, then run the generators in `BATCH_GENERATORS` (`scripts/batch-regenerate.ts`) in their order.
4. **Test timings.** Take Infinitary's `tests/helpers/reachTimings.json` and `shardTimings.json`, then drop the rows of tests Penny does not have.
5. **The first mate's prompt.** Each pull brings new served text, so run `node scripts/prompt-budget.ts`.
   Over the budget, trim it in a commit of its own (`docs/orchestrator-contract.md`, "How a trim works"); the budget stays as it is.
6. **Tests that list every panel or runbook.** A new Infinitary test may not know the idea tree: add its row to the test, or its lines to `scripts/languageSites.json`.
7. **Tests that read Infinitary's stage.** A new Infinitary test that reads its cube face, crew figures, welcome, first-launch choices, or the Dark look and font it starts in, or its side panels or message box before sign-in, fails on Penny's home: add its file to `tests/helpers/infinitaryStage.ts`.

The size headroom leaves out the lines Infinitary itself added to a large file, so never split one of its files to get a pull through.

The idea tree adds one line or entry to each list Infinitary keeps of its own runbooks, commands, first mate tools and journeys, so a conflict there keeps both sides: `src/shared/runbookWords.ts`, `src/shared/keyboardCommands.ts`, `src/renderer/src/app/shellCommands.ts`, `src/renderer/src/app/commandRefusals.ts`, `scripts/affected-journeys.ts` (`FALLBACKS`), `src/core/runbooks/runbooks.ts` (`BUILTIN_RUNBOOK_ORDER`), `src/core/session/tools.ts` (`FIRSTMATE_TOOLS`), `src/core/orchestrator/firstmateTools.ts`, `src/core/orchestrator/noticeWakes.ts`, `src/core/orchestrator/firstmateLane.ts`, `src/core/axi/seatRegistry.ts`, `scripts/dispatch-corpus/dispatchTurns.ts` and `src/renderer/src/plugins/frames/frameStylesheet.ts`.
The icon's pictures, `scripts/render-tray-icon.mjs`, `scripts/render-phone-icon.mjs`, `scripts/render-app-linux-icons.mjs` and Android's `ic_launcher.xml` are made for Penny's icon, so a conflict there keeps Penny's side; Android's `ic_launcher_foreground.xml` and `card_alert.xml` stay deleted.
The phone apps' name is typed in a few places, so a conflict there keeps Penny: the display names in `ios/Infinitary/*.plist` and Android's `AndroidManifest.xml`, the titles in `InfinitaryApp.swift`, `PhoneSettingsSheet.swift`, `InfinitaryWidget.swift` and `SettingsSheet.kt`, `PHONE` in `scripts/phone-release.ts`, and the store listings under `packaging/`.
The listings still name Infinitary Labs' notification relay, since Infinitary Labs runs it.
Android's shortcut tiles, `ic_launcher_background.xml` and the `shortcut_*_glyph.xml` marks, stay in the `penny` theme's colors.
Penny's own home takes the place of Infinitary's at four points, so a conflict there keeps Penny's side: `PennyStage` in `src/renderer/src/app/App.tsx`, and `PennyGate`, `PennyGreeting` and `PennyTree` in `src/renderer/src/app/HomeScreen.tsx`.
While the keyboard is in the idea tree every card waits: `treeHold` in `holdOf` (`src/renderer/src/app/stackActions.ts`) and its listener in `src/renderer/src/app/store.ts`, so a conflict there keeps both.
The first open stays up until someone signs in through `beforeSignIn` in `src/core/firstRun.ts`, which `raiseSessionFailureCard` in `src/core/orchestrator/firstmateSeat.ts` and `begin` in `src/core/firstLaunch.ts` read to keep the sign-in card off it, so a conflict there keeps those three.
The search of what feels off is the use `whats-off` in `src/shared/decisionUses.ts`, `decisionAnswerWords.ts` and `src/renderer/src/settings/DecisionsGroup.tsx`, `pennyDir` in `src/core/paths.ts`, and `services.ideaTree.forget()` in the purge of `src/core/dispatcher.ts`, so a conflict there keeps those.
Purge task data keeps the idea trees through `holdsIdeaTree` in `src/core/personal/personalStore.ts` (`clear`), so a conflict there keeps that check.
A person's own copy of the Idea tree runbook shares the built-in's trees through `panelSlice` and `copiesOf` in `src/core/runbooks/runbooks.ts`, `startIdeaTree` in `src/core/services.ts` and `moveSlice` in `personalStore.ts`, so a conflict there keeps those three.
Beyond the app's name in its words, the rename lives in a few places, so a conflict usually lands in one of them: `src/shared/pennyIdentity.json`, `src/shared/codeNames.ts` and `src/shared/userDataFolders.ts` (name, bundle id, data folders), `electron-builder.yml`, `package.json`, `packaging/release-source.json` and `packaging/release-identity.json` (update source), `src/core/telemetry.ts` (no diagnostics), and the Keychain names in `src/main/host/nativeSecrets.ts`.
Four more names keep one app from acting on the other, so a conflict there keeps Penny's:

- **Updates, builds and starting models** come from Penny's feed alone (`src/core/update/updateChecker.ts`, `src/core/devices/publishedBuilds.ts` and `STARTERS_URL` in `src/core/update/releaseSource.ts`): never bring back a fallback to Infinitary's Homebrew tap.
  The update check carries no daily mark: `updateChecker.ts` passes no `activeMarks`, so a conflict there keeps it out.
- **The installed program on another computer** is `penny-for-your-thoughts` (`UBUNTU_PACKAGE` in `src/core/devices/ubuntuPackage.ts`, `LINUX_APP_FILE` in `farSystems.ts`), and the account made there is `penny` (`HOME_ACCOUNT` in `farHome.ts`).
- **What the app writes into a person's git project** says `penny`: the task branch mark (`src/core/workspace/taskBranches.ts`), the batch and practice refs (`src/core/batches/`) and the `[penny]` settings (`src/core/workspace/git.ts`).
- **The person's own command** is `penny-axi` (`src/shared/through.ts` and `resources/axi-bin/`); Infinitary's comments and pages still say `infinitary-axi`.

`src/shared/sitePages.ts` holds the pages Penny links to: a page Penny does not have yet, such as a privacy policy or an app store listing, is `null` there, and its link does not show.
`pnpm test:repeats` asks for its last measured peak plus 50% (`docs/testing.md`), so a conflict in `scripts/heavy-run-place.ts` or `scripts/unit-repeats.ts` keeps `lastPeakNeeds`, `keepLastPeak` and the `peakFile` they pass along.
