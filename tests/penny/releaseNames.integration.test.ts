import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, it } from "vitest";
import { hostEnv } from "../../src/core/hostEnv";
import { RELEASE_USER_DATA_FOLDER } from "../../src/shared/userDataFolders";
import { loadYamlFile, root } from "../helpers/releaseWorkflows";
import { scratchDir } from "../helpers/scratchDirs";

// Follow-up to pull request 8: after the rename, a release would have checked Infinitary.app and Infinitary's data
// folder, while electron-builder.yml builds Penny's.

const builtApp = `${(loadYamlFile("electron-builder.yml") as { productName: string }).productName}.app`;

function script(path: string, body: string) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `#!/bin/bash\nset -euo pipefail\n${body}\n`);
  chmodSync(path, 0o755);
}

it("checks the app the release builds, in the data folder that app opens", () => {
  const release = loadYamlFile(".github/workflows/release.yml") as {
    env: Record<string, string>;
    jobs: { release: { steps: { id?: string; run?: string }[] } };
  };
  const checkout = scratchDir("penny-release-names-");
  script(join(checkout, "scripts/check-user-data-dir.sh"), 'printf "%s\\n" "$@"');
  const run = release.jobs.release.steps.find((step) => step.id === "data-folder")?.run;
  const step = spawnSync("bash", ["--noprofile", "--norc", "-e", "-c", run ?? "exit 9"], {
    cwd: checkout,
    encoding: "utf8",
    env: { ...hostEnv(), ...release.env },
  });
  expect(step.status, step.stderr).toBe(0);
  expect(step.stdout.trim().split("\n")).toEqual([
    `dist/mac-universal/${builtApp}`,
    RELEASE_USER_DATA_FOLDER,
  ]);
});

// The real script, with Apple's tools and the app's own gates as stand-ins: the zip and the disk image are folders
// holding the app under the name electron-builder.yml gives it.
it("verifies the disk image of the app the release builds", () => {
  const work = scratchDir("penny-release-image-");
  const bin = join(work, "bin");
  const scripts = join(work, "scripts");
  const gates = join(work, "gates");
  const receipt = JSON.parse(
    readFileSync(join(root, "packaging/mac-installation.json"), "utf8"),
  ) as { direct: string };
  for (const file of [
    "scripts/verify-mac-dmg.sh",
    "packaging/mac-installation.json",
    "src/shared/pennyIdentity.json",
  ])
    cpSync(join(root, file), join(work, file), { recursive: true });
  const app = join(work, "built", builtApp);
  mkdirSync(join(app, "Contents"), { recursive: true });
  writeFileSync(join(app, "Contents/Info.plist"), "the finalized app");

  for (const tool of ["xcrun", "codesign", "spctl"]) script(join(bin, tool), "exit 0");
  script(join(bin, "xattr"), `[[ -f "$3" ]] && echo '${receipt.direct}'`);
  // `ditto -x -k zip folder` unpacks; `ditto from to` copies.
  script(
    join(bin, "ditto"),
    '[[ "$1" != -x ]] || { cp -R "$BUILT/." "$4"; exit; }\ncp -R "$1" "$2"',
  );
  script(
    join(bin, "hdiutil"),
    'cp -R "$BUILT/." "$5"\nln -s /Applications "$5/Applications"\ntouch "$5/.DS_Store" "$5/.background.png"',
  );
  script(join(scripts, "detach-disk-image.sh"), "exit 0");
  for (const gate of ["verify-app.sh", "check-app-launch.sh"])
    script(join(scripts, gate), `[[ -d "$1" ]]\necho "${gate} $(basename "$1")" >> "$GATES"`);

  const check = spawnSync(join(scripts, "verify-mac-dmg.sh"), ["image.dmg", "app.zip", "0.1.0"], {
    cwd: work,
    encoding: "utf8",
    env: {
      ...hostEnv(),
      PATH: `${bin}:${hostEnv().PATH}`,
      RUNNER_TEMP: work,
      BUILT: join(work, "built"),
      GATES: gates,
    },
  });
  expect(check.status, check.stderr).toBe(0);
  expect(readFileSync(gates, "utf8").trim().split("\n")).toEqual([
    `verify-app.sh ${builtApp}`,
    `check-app-launch.sh ${builtApp}`,
  ]);
});
