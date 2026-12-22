# Penny's own folder

Everything Penny adds on top of Infinitary lives here, so the weekly pull from Infinitary meets as few conflicts as possible.
`assets/app-icon.svg` is the app icon; `pnpm exec electron scripts/render-app-icon.mjs` renders it into `packaging/build/`.

## The weekly pull from Infinitary

Penny keeps Infinitary's full history, so Infinitary's `main` merges in as an ordinary merge:

```sh
git remote add upstream https://github.com/infinitary-labs/infinitary-apps.git   # once per clone
git fetch upstream main
git switch -c upstream-merge origin/main
git merge upstream/main
```

Resolve each conflict in favor of Penny's rename where Infinitary changed the same line, then open a pull request for the merge.
The rename lives in a few places, so a conflict usually lands in one of them: `src/shared/pennyIdentity.json`, `src/shared/codeNames.ts` and `src/shared/userDataFolders.ts` (name, bundle id, data folders), `electron-builder.yml`, `package.json`, `packaging/release-source.json` and `packaging/release-identity.json` (update source), `src/core/telemetry.ts` (no diagnostics), and the Keychain names in `src/main/host/nativeSecrets.ts`.
