import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SKILL_TEXT } from "../../src/core/axi/skillText";
import { DevicePairing } from "../../src/core/devices/pairing";
import { dueMove } from "../../src/core/folderMove/due";
import { helperPlace } from "../../src/core/helper/place";
import { createInstalledUpdateChecker } from "../../src/core/update/updateChecker";
import { olderCopies } from "../../src/main/reset/atStart";
import { clearCommandLink, clearPhoneKeys } from "../../src/main/reset/outside";
import { parsePairingLink } from "../../src/shared/devices";
import { scratchDir } from "../helpers/scratchDirs";

/**
 * The maintainer's ask: someone with both Penny and Infinitary on one computer
 * never has one act on the other. Every folder here is made up. Joining by an
 * address is in src/core/devices/phoneDoor.test.ts, beside the shells it runs.
 */

const FLAVORS = ["release", "dev"] as const;
const PENNY = { release: "penny-for-your-thoughts", dev: "penny-for-your-thoughts-dev" } as const;
const FIRSTMATE = { release: "firstmate-3000", dev: "firstmate-3000-dev" } as const;

describe("Penny beside an installed Infinitary", () => {
  it("offers no update in Penny Dev, and never asks Infinitary's release list", async () => {
    const asked: string[] = [];
    const updates = createInstalledUpdateChecker({
      app: {
        version: "0.1.30",
        packaged: true,
        flavor: "dev",
        platform: "darwin",
        userDataDir: scratchDir("penny-dev-updates-"),
      },
      openExternal: () => {},
      env: {},
      // Infinitary's own list, offering a version above Penny's.
      fetchImpl: (async (url: string | URL | Request) => {
        asked.push(String(url));
        return Response.json({
          schemaVersion: 1,
          targets: {
            stable: {
              version: "0.8.20",
              tag: "v0.8.20",
              releaseUrl: "https://github.com/infinitary-labs/homebrew-tap/releases/tag/v0.8.20",
              downloadUrl:
                "https://github.com/infinitary-labs/homebrew-tap/releases/download/v0.8.20/Infinitary-0.8.20-universal.zip",
              assetName: "Infinitary-0.8.20-universal.zip",
              sha256: "a".repeat(64),
              sourceCommit: "c".repeat(40),
            },
          },
        });
      }) as typeof fetch,
    });
    for (const status of [await updates.getStatus(), await updates.checkNow()])
      expect(status).toMatchObject({ updateAvailable: false, upgradeCommand: "" });
    expect(await updates.install()).toMatchObject({ ok: false });
    expect(asked).toEqual([]);
  });

  it("pairs devices at a port that is not Infinitary's 47623", () => {
    const pairing = new DevicePairing({
      dir: join(scratchDir("penny-port-"), "devices"),
      interfaces: () => ({}),
    });
    const { at } = parsePairingLink(pairing.invite({ kind: "mac" }).link);
    expect(at).toMatch(/^127\.0\.0\.1:\d+$/);
    expect(at).not.toBe("127.0.0.1:47623");
  });

  it.each(FLAVORS)("leaves Firstmate 3000's %s folder to its own app", (flavor) => {
    const appData = scratchDir("penny-beside-firstmate-");
    const older = join(appData, FIRSTMATE[flavor]);
    mkdirSync(join(older, "work"), { recursive: true });
    writeFileSync(join(older, "firstmate.db"), "someone's work");
    writeFileSync(join(older, "work", "home.json"), "{}\n");
    const own = join(appData, PENNY[flavor]);

    expect(dueMove({ appData, spelling: "inf", flavor })).toBeNull();
    expect(helperPlace({ packaged: true, flavor, appData, env: {} })).toMatchObject({
      dataDir: join(own, "work"),
      move: null,
    });
    // A reset deletes every path this names.
    expect(olderCopies(own, flavor).filter((path) => path.startsWith(older))).toEqual([]);
  });

  it.each([
    ["release", "infinitary"],
    ["release", "infinitary-dev"],
    ["dev", "infinitary"],
    ["dev", "infinitary-dev"],
  ] as const)("resets Penny's %s and keeps what %s still uses", (flavor, infinitary) => {
    const appData = scratchDir("penny-reset-beside-");
    mkdirSync(join(appData, infinitary));
    const homeDir = scratchDir("penny-reset-home-");
    const keys = join(homeDir, ".ssh", "authorized_keys");
    mkdirSync(join(homeDir, ".ssh"));
    const phone = "ecdsa-sha2-nistp256 AAAAE2VjZHNhLXNoYTItbmlzdHAyNTY infinitary-phone\n";
    writeFileSync(keys, phone);
    const skill = join(homeDir, ".claude", "skills", "infinitary-axi", "SKILL.md");
    mkdirSync(join(skill, ".."), { recursive: true });
    writeFileSync(skill, SKILL_TEXT);

    const at = { flavor, dataDir: join(appData, PENNY[flavor]), homeDir };
    expect(clearPhoneKeys({ platform: "darwin", ...at })).toBe(true);
    expect(
      clearCommandLink({ ...at, command: join(appData, "none"), linkDir: join(homeDir, "bin") }),
    ).toBe(true);
    expect(readFileSync(keys, "utf8")).toBe(phone);
    expect(existsSync(skill)).toBe(true);
  });
});
