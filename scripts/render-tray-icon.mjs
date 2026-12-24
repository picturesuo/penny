// Renders the top-bar icon a desktop without a Dock shows while Firstmate
// runs with its window closed (design skill readme, "Linux desktop
// conventions"): the app icon's mark from penny/assets/app-icon.svg - the
// painted disc with its thought bubble - without the paper tile or rounded
// body. Writes src/main/assets/trayIcon.png (64x64), which the main bundle
// carries (src/main/trayIcon.ts). Regenerate after any change to that icon:
//   pnpm exec electron scripts/render-tray-icon.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { app, BrowserWindow } from "electron";

const SIZE = 64;
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const svgPath = join(root, "penny", "assets", "app-icon.svg");
const outPath = join(root, "src", "main", "assets", "trayIcon.png");

app.whenReady().then(async () => {
  const source = readFileSync(svgPath, "utf8");
  // The mark alone: the icon's one picture, which the paper tile sits behind.
  const mark = source.match(/<image\b[^>]*\/>/)?.[0];
  if (!mark) throw new Error(`${svgPath} holds no <image> to draw the top-bar icon from`);
  // Cropped a pixel outside the painted disc, which reaches from 134 to 890 of
  // the icon's 1024, so the mark fills the top bar's square with its soft
  // edge whole.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" style="display:block" viewBox="120 120 784 784">${mark}</svg>`;
  const win = new BrowserWindow({
    show: false,
    width: SIZE,
    height: SIZE,
    transparent: true,
    backgroundColor: "#00000000",
    webPreferences: { offscreen: true },
  });
  const html = `<!doctype html><html style="overflow:hidden;background:transparent"><body style="margin:0;overflow:hidden;background:transparent">${svg}</body></html>`;
  await win.loadURL(`data:text/html;base64,${Buffer.from(html).toString("base64")}`);
  await new Promise((resolve) => setTimeout(resolve, 500));
  const image = await win.webContents.capturePage({ x: 0, y: 0, width: SIZE, height: SIZE });
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, image.resize({ width: SIZE, height: SIZE }).toPNG());
  console.log(`wrote ${outPath} (${SIZE}x${SIZE})`);
  app.exit(0);
});
