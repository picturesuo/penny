import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PublishedBuilds } from "../src/core/devices/publishedBuilds";
import { publicBuildsUrl, releaseSource } from "../src/core/update/releaseSource";
import { createUpdateChecker } from "../src/core/update/updateChecker";
import { scratchDir } from "./helpers/scratchDirs";

// PENN-42's faults 7 and 8: while Penny's own downloads could not be read, Penny read Infinitary's
// Homebrew tap, so it offered itself Infinitary and set Infinitary up on another computer.
const version = "0.6.0";
const TAP_BUILDS =
  "https://raw.githubusercontent.com/infinitary-labs/homebrew-tap/HEAD/infinitary-builds.json";
const TAP_RELEASE =
  "https://github.com/infinitary-labs/homebrew-tap/releases/download/infinitary-v0.6.0/";
/** Infinitary's tap as it answers, so a read of it would find a build to offer. */
const infinitarys = {
  schemaVersion: 1,
  channels: {
    stable: {
      version,
      releaseUrl: "https://github.com/infinitary-labs/homebrew-tap/releases/tag/infinitary-v0.6.0",
      sourceCommit: "affbc83e0b6ed93d40ca01e6d287823df02e7d39",
      systems: {
        linux: {
          x64: {
            deb: { url: `${TAP_RELEASE}infinitary-0.6.0-linux-amd64.deb`, sha256: "a".repeat(64) },
          },
        },
      },
    },
  },
};

function fixture(penny: () => Response) {
  const requests: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    requests.push(url);
    if (url.startsWith(releaseSource.downloadBase)) return penny();
    if (url === TAP_BUILDS) return Response.json(infinitarys);
    if (url.startsWith(TAP_RELEASE)) return new Response("a".repeat(64));
    throw new Error(`Unexpected request ${url}`);
  };
  return { requests, fetchImpl };
}
const unreachable = () => {
  throw new TypeError("DNS name is not yet configured");
};
const notPublished = () => new Response(null, { status: 404 });

describe("Penny's downloads while its own server has none", () => {
  for (const [why, penny] of [
    ["cannot be reached", unreachable],
    ["has published nothing", notPublished],
  ] as const) {
    it(`offers no update when its server ${why}, and never reads Infinitary's`, async () => {
      const f = fixture(penny);
      const checker = createUpdateChecker({
        currentVersion: "0.5.0",
        channel: () => "stable",
        linux: { chip: "x64", package: "deb" },
        fetchImpl: f.fetchImpl,
        openExternal: () => {},
      });
      expect(await checker.checkNow()).toMatchObject({
        latestVersion: null,
        updateAvailable: false,
      });
      expect(f.requests).toEqual([publicBuildsUrl]);
    });
  }

  it("finds no build for another computer rather than Infinitary's", async () => {
    const f = fixture(notPublished);
    const published = new PublishedBuilds({
      version,
      dir: join(scratchDir("penny-no-build-"), "builds"),
      fetchImpl: f.fetchImpl,
    });
    expect(await published.downloadFor({ system: "linux", chip: "x64", kind: "deb" })).toBeNull();
    expect(f.requests).toEqual([
      publicBuildsUrl,
      `${releaseSource.downloadBase}releases/v0.6.0/infinitary-0.6.0-linux-amd64.deb.sha256`,
    ]);
  });

  it("says its server could not be reached when setting up another computer", async () => {
    const f = fixture(unreachable);
    const published = new PublishedBuilds({
      version,
      dir: join(scratchDir("penny-unreachable-build-"), "builds"),
      fetchImpl: f.fetchImpl,
    });
    await expect(
      published.downloadFor({ system: "linux", chip: "x64", kind: "deb" }),
    ).rejects.toThrow("could not be reached");
    expect(f.requests).toEqual([publicBuildsUrl]);
  });
});
