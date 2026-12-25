import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { inflateSync } from "node:zlib";
import { expect, it } from "vitest";
import { BUILT_IN_THEMES } from "../src/shared/colorThemes";

// Read the actual packaging input, not a second copy of the source artwork.
const require = createRequire(import.meta.url);
const builder = createRequire(require.resolve("electron-builder/package.json"));
const yaml = builder("js-yaml") as {
  load(text: string): {
    mac: { icon: string };
    linux: { icon: string };
    directories: { buildResources: string };
  };
};

// The Mac package's icon, as electron-builder.yml hands it to the packager,
// which ships an .icns unchanged.
function macIcon() {
  const config = yaml.load(readFileSync(resolve("electron-builder.yml"), "utf8"));
  const icns = readFileSync(resolve(config.mac.icon));
  expect(icns.toString("ascii", 0, 4), "mac.icon is an icns").toBe("icns");
  expect(icns.readUInt32BE(4)).toBe(icns.length);
  const entries = new Map<string, Buffer>();
  for (let offset = 8; offset < icns.length; ) {
    const length = icns.readUInt32BE(offset + 4);
    entries.set(
      icns.toString("ascii", offset, offset + 4),
      icns.subarray(offset + 8, offset + length),
    );
    offset += length;
  }
  return entries;
}

const isPng = (data: Buffer) => data.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";

function iconPixels(png: Buffer) {
  expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  expect(png[24]).toBe(8);
  const channels = png[25] === 6 ? 4 : 3;
  expect([2, 6]).toContain(png[25]);
  expect(png[28]).toBe(0); // non-interlaced
  const chunks: Buffer[] = [];
  for (let offset = 8; offset < png.length; ) {
    const length = png.readUInt32BE(offset);
    if (png.toString("ascii", offset + 4, offset + 8) === "IDAT") {
      chunks.push(png.subarray(offset + 8, offset + 8 + length));
    }
    offset += length + 12;
  }
  const raw = inflateSync(Buffer.concat(chunks));
  const stride = width * channels;
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    expect(filter).toBeLessThanOrEqual(4);
    for (let x = 0; x < stride; x++) {
      const i = y * stride + x;
      const left = x >= channels ? (pixels[i - channels] ?? 0) : 0;
      const up = y > 0 ? (pixels[i - stride] ?? 0) : 0;
      const diagonal = y > 0 && x >= channels ? (pixels[i - stride - channels] ?? 0) : 0;
      const p = left + up - diagonal;
      const a = Math.abs(p - left);
      const b = Math.abs(p - up);
      const c = Math.abs(p - diagonal);
      const paeth = a <= b && a <= c ? left : b <= c ? up : diagonal;
      const prediction = [0, left, up, Math.floor((left + up) / 2), paeth][filter ?? 0] ?? 0;
      pixels[i] = ((raw[y * (stride + 1) + x + 1] ?? 0) + prediction) & 255;
    }
  }
  const alpha = (x: number, y: number) =>
    channels === 4 ? (pixels[(y * width + x) * 4 + 3] ?? 0) : 255;
  return {
    width,
    height,
    alpha,
    // Red, green or blue scaled by the pixel's alpha, so a transparent
    // pixel's colour, which no screen shows, never counts.
    premultiplied: (x: number, y: number, c: number) =>
      ((pixels[(y * width + x) * channels + c] ?? 0) * alpha(x, y)) / 255,
  };
}

it("supplies a rounded, inset icon to macOS versions that do not apply a system mask", () => {
  const png = macIcon().get("ic10");
  expect(png, "the 1024px entry").toBeDefined();
  const { width, height, alpha } = iconPixels(png ?? Buffer.alloc(0));
  expect(width).toBe(1024);
  expect(height).toBe(1024);
  for (const [x, y] of [
    [0, 0],
    [1023, 0],
    [0, 1023],
    [1023, 1023],
    [100, 100],
    [923, 100],
    [100, 923],
    [923, 923],
  ]) {
    expect(alpha(x ?? 0, y ?? 0), `transparent rounded corner (${x},${y})`).toBe(0);
  }
  for (let i = 0; i < 1024; i++) {
    expect(alpha(i, 0)).toBe(0);
    expect(alpha(0, i)).toBe(0);
    expect(alpha(i, 1023)).toBe(0);
    expect(alpha(1023, i)).toBe(0);
  }
  // An approximately 100px margin, with an opaque body rather than a shrunken glyph.
  expect(alpha(90, 512)).toBe(0);
  expect(alpha(110, 512)).toBe(255);
  expect(alpha(512, 90)).toBe(0);
  expect(alpha(512, 110)).toBe(255);
  expect(alpha(512, 512)).toBe(255);
});

// PENN-52, the captain's ask for the icon Penny had before: a painted orange
// disc holding a white thought bubble with two dots under it, on the paper
// tile his earlier touch icon used. Each picture a generator writes from
// penny/assets/app-icon.svg is read at points measured on the icon's flat 1024
// drawing, where the paint above the bubble is at (512, 200), the bubble at
// (512, 460) and the larger dot at (389, 706): the Mac package's picture holds
// that drawing in the middle 824, Google Play's at half size, and the top bar's
// holds the mark alone, 784 of those units across from 120.
it("draws Penny's earlier mark in the pictures made from the app icon", () => {
  const paper = [250, 249, 246];
  const pictures = [
    {
      name: "the Mac package's icon",
      png: macIcon().get("ic10") ?? Buffer.alloc(0),
      tile: [148, 512],
      paint: [512, 261],
      bubble: [512, 470],
      dot: [413, 668],
    },
    {
      name: "the iPhone's icon",
      png: readFileSync(
        resolve("ios/Infinitary/InfinitaryApp/Assets.xcassets/AppIcon.appiconset/AppIcon.png"),
      ),
      tile: [60, 512],
      paint: [512, 200],
      bubble: [512, 460],
      dot: [389, 706],
    },
    {
      name: "Google Play's icon",
      png: readFileSync(resolve("packaging/play-store/listings/en-US/graphics/icon/icon.png")),
      tile: [30, 256],
      paint: [256, 100],
      bubble: [256, 230],
      dot: [194, 353],
    },
    {
      name: "the top bar's icon",
      png: readFileSync(resolve("src/main/assets/trayIcon.png")),
      paint: [32, 6],
      bubble: [32, 27],
      dot: [22, 47],
    },
  ];
  for (const { name, png, tile, paint, bubble, dot } of pictures) {
    const { alpha, premultiplied } = iconPixels(png);
    const colour = ([x, y]: number[]) => [0, 1, 2].map((c) => premultiplied(x ?? 0, y ?? 0, c));
    if (tile) expect(colour(tile), `${name}: the paper tile`).toEqual(paper);
    else expect(alpha(0, 0), `${name}: no tile behind the mark`).toBe(0);
    const [red = 0, green = 0, blue = 0] = colour(paint);
    expect(red, `${name}: the paint's red`).toBeGreaterThan(220);
    expect(green, `${name}: the paint's green`).toBeGreaterThan(80);
    expect(green, `${name}: the paint's green`).toBeLessThan(150);
    expect(blue, `${name}: the paint's blue`).toBeLessThan(50);
    for (const white of [bubble, dot]) {
      for (const channel of colour(white)) {
        expect(channel, `${name}: white at ${white}`).toBeGreaterThan(245);
      }
    }
  }
});

// PENN-57: Google Play's wide banner carried Infinitary's name and mark on its
// navy. It is drawn by scripts/render-phone-icon.mjs, which types the theme's
// colors, so this reads the picture against the theme. Google Play takes it only
// at 1024 by 500 with no alpha. Measured on the picture, the mark's paint spans
// 124 to 367 across and 129 to 370 down, and the name's letters 433 to 894.
it("draws Google Play's banner with Penny's mark, and its name in the theme's colors", () => {
  const png = readFileSync(
    resolve("packaging/play-store/listings/en-US/graphics/feature-graphic/feature-graphic.png"),
  );
  const { width, height, premultiplied } = iconPixels(png);
  expect([width, height, png[25]], "1024 by 500, without alpha").toEqual([1024, 500, 2]);
  const colour = (x: number, y: number) =>
    `#${[0, 1, 2].map((c) => premultiplied(x, y, c).toString(16).padStart(2, "0")).join("")}`;
  const { background, text } = BUILT_IN_THEMES.penny.seed;
  for (const [x, y] of [
    [0, 0],
    [1023, 0],
    [0, 499],
    [1023, 499],
    [512, 40],
    [512, 460],
  ] as const) {
    expect(colour(x, y), `the paper at (${x},${y})`).toBe(background);
  }
  let ink = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 400; x < width; x++) if (colour(x, y) === text) ink++;
  }
  expect(ink, "the name's letters in the theme's text color").toBeGreaterThan(10_000);
  const [red = 0, green = 0, blue = 0] = [0, 1, 2].map((c) => premultiplied(253, 160, c));
  expect(red, "the mark's paint").toBeGreaterThan(220);
  expect(green, "the mark's paint").toBeGreaterThan(80);
  expect(green, "the mark's paint").toBeLessThan(150);
  expect(blue, "the mark's paint").toBeLessThan(50);
  for (const c of [0, 1, 2]) {
    expect(premultiplied(253, 235, c), "the mark's white bubble").toBeGreaterThan(245);
  }
});

// The captain's report (INF-1782): the icon drew as a striped square in
// System Settings' Privacy & Security list. electron-builder 26.15's icon tool
// stored the 16-64px sizes as PNG in icp4/icp5/icp6, which macOS's icon
// service decodes as raw pixels at small 1x sizes; macOS reads those sizes
// from ic04/ic05 ARGB, as Apple's iconutil writes them.
it("stores the small Mac icon sizes in a form macOS's icon service draws", () => {
  const entries = macIcon();
  for (const type of ["icp4", "icp5", "icp6"]) {
    const data = entries.get(type);
    expect(data != null && isPng(data), `${type} holds PNG data macOS draws as stripes`).toBe(
      false,
    );
  }
  // Each PNG entry holds the size its type stands for (the builder's tool
  // also wrote 512px into the 256px@2x entry).
  const sizes: Record<string, number> = {
    ic07: 128,
    ic08: 256,
    ic09: 512,
    ic10: 1024,
    ic11: 32,
    ic12: 64,
    ic13: 256,
    ic14: 512,
  };
  for (const [type, data] of entries) {
    if (!isPng(data)) continue;
    expect(sizes[type], `${type} is a known PNG entry`).toBeDefined();
    expect([data.readUInt32BE(16), data.readUInt32BE(20)], type).toEqual([
      sizes[type],
      sizes[type],
    ]);
  }
  // The 1x 16px and 32px pictures are ARGB whose alpha is the rounded, inset
  // body: transparent corners and an opaque centre.
  for (const [type, size] of [
    ["ic04", 16],
    ["ic05", 32],
  ] as const) {
    const data = entries.get(type);
    expect(data?.toString("ascii", 0, 4), `${type} is ARGB`).toBe("ARGB");
    const alpha = unpackBits(data?.subarray(4) ?? Buffer.alloc(0), size * size);
    const at = (x: number, y: number) => alpha[y * size + x];
    expect([at(0, 0), at(size - 1, 0), at(0, size - 1), at(size - 1, size - 1)], type).toEqual([
      0, 0, 0, 0,
    ]);
    expect(at(size / 2, size / 2), type).toBe(255);
  }
});

// icns run-length coding: a byte under 0x80 copies the next n+1 bytes, any
// other repeats the next byte n-0x80+3 times. Returns the first channel.
function unpackBits(data: Buffer, length: number) {
  const out: number[] = [];
  for (let i = 0; out.length < length && i < data.length; ) {
    const n = data[i++] ?? 0;
    if (n < 0x80) {
      for (let k = 0; k <= n; k++) out.push(data[i++] ?? 0);
    } else {
      const value = data[i++] ?? 0;
      for (let k = 0; k < n - 0x80 + 3; k++) out.push(value);
    }
  }
  return out.slice(0, length);
}

// Issue #1169: the Ubuntu package installed its one 1024px picture as
// hicolor/1024x1024/apps/infinitary.png, a folder the hicolor theme's index
// does not list, so GTK and GNOME Shell found no icon named infinitary and the
// dock and search drew a generic gear. These are the application folders
// /usr/share/icons/hicolor/index.theme lists in Ubuntu 24.04's
// hicolor-icon-theme 0.17-2 (and Debian 13's 0.18-2), read from the packages.
const HICOLOR_APP_SIZES = [16, 22, 24, 32, 36, 48, 64, 72, 96, 128, 192, 256, 512];

it("installs the Linux icon at each application size the hicolor index lists", async () => {
  const shared = yaml.load(readFileSync(resolve("electron-builder.yml"), "utf8"));
  const linux = yaml.load(readFileSync(resolve("electron-builder.linux.yml"), "utf8"));
  // The icons electron-builder's Linux targets install, resolved as its
  // LinuxTargetHelper.computeDesktopIcons does; fpm and the AppImage put each
  // at hicolor/<size>x<size>/apps/infinitary.png.
  const { convertIcon } = builder("app-builder-lib/out/util/iconConverter") as {
    convertIcon(options: {
      sources: string[];
      fallbackSources: string[];
      roots: string[];
      format: "set";
      outDir: string;
    }): Promise<{ icons: { file: string; size: number }[]; isFallback: boolean }>;
  };
  const outDir = join(mkdtempSync(join(tmpdir(), "linux-icons-")), "out");
  try {
    const { icons, isFallback } = await convertIcon({
      sources: [linux.linux.icon, shared.mac.icon],
      fallbackSources: [],
      roots: [resolve(shared.directories.buildResources), resolve(".")],
      format: "set",
      outDir,
    });
    expect(isFallback, "electron-builder fell back to Electron's own icon").toBe(false);
    expect(
      icons.map((icon) => icon.size),
      "one picture in each hicolor application folder, and none elsewhere",
    ).toEqual(HICOLOR_APP_SIZES);
    // Committed pictures, installed as they are: a picture electron-builder
    // made would come from a tool it downloads at build time.
    for (const icon of icons) expect(dirname(icon.file)).toBe(resolve(linux.linux.icon));
    expect(() => readdirSync(outDir), "electron-builder converted a picture").toThrow();

    const source = iconPixels(readFileSync(resolve("packaging/build/icon.png")));
    expect([source.width, source.height]).toEqual([1024, 1024]);
    for (const { file, size } of icons) {
      const picture = iconPixels(readFileSync(file));
      expect([picture.width, picture.height], file).toEqual([size, size]);
      // The app's own icon at this size: each pixel against the average of the
      // 1024px pixels it covers, by alpha and premultiplied colour. The
      // resize differs by up to 3 a channel at 16px, Electron's default icon by
      // 51 or more, and the art before the current app-icon.svg by 73 or more.
      let difference = 0;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const x0 = Math.floor((x * 1024) / size);
          const x1 = Math.floor(((x + 1) * 1024) / size);
          const y0 = Math.floor((y * 1024) / size);
          const y1 = Math.floor(((y + 1) * 1024) / size);
          const covered = (value: (sx: number, sy: number) => number) => {
            let sum = 0;
            for (let sy = y0; sy < y1; sy++) for (let sx = x0; sx < x1; sx++) sum += value(sx, sy);
            return sum / ((x1 - x0) * (y1 - y0));
          };
          for (let c = 0; c < 3; c++) {
            const average = covered((sx, sy) => source.premultiplied(sx, sy, c));
            difference += Math.abs(picture.premultiplied(x, y, c) - average);
          }
          difference += Math.abs(picture.alpha(x, y) - covered(source.alpha));
        }
      }
      const mean = difference / (size * size * 4);
      expect(
        mean,
        `${file} differs from packaging/build/icon.png by ${mean.toFixed(1)} a channel`,
      ).toBeLessThan(16);
    }
  } finally {
    rmSync(dirname(outDir), { recursive: true, force: true });
  }
});
