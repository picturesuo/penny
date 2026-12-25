// The phones' pictures of penny/assets/app-icon.svg: the iPhone's flat, opaque
// 1024px icon (INF-80), Google Play's 512px one and its wide banner, Android's
// launcher layers, the mark alone and the mark's shape for themed icons, and
// that shape again as the small icon of Android's card alerts.
// Run with HOME=CFFIXED_USER_HOME=INFINITARY_ICON_HOME set to a scratch folder.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";
import { app, BrowserWindow } from "electron";

const home = process.env.INFINITARY_ICON_HOME;
if (!home || process.env.HOME !== home || process.env.CFFIXED_USER_HOME !== home) {
  throw new Error("Render the phone icon under a scratch HOME and CFFIXED_USER_HOME.");
}
app.setPath("userData", join(home, "icon-renderer"));
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const iphone = join(root, "ios/Infinitary/InfinitaryApp/Assets.xcassets/AppIcon.appiconset/AppIcon.png");
const play = join(root, "packaging/play-store/listings/en-US/graphics/icon/icon.png");
const banner = join(root, "packaging/play-store/listings/en-US/graphics/feature-graphic/feature-graphic.png");
const nameFont = join(root, "ios/Infinitary/InfinitaryApp/Fonts/SpaceGrotesk.ttf");
const androidLayers = join(root, "android/app/src/main/res/drawable-nodpi");
const androidAlert = join(root, "android/app/src/main/res/drawable-xxxhdpi/card_alert.png");
// 108dp at Android's densest bucket, xxxhdpi. The mark's own painting is 248
// pixels across and lands about 213 across here, so a larger layer holds no
// more of it.
const LAYER = 432;
// 24dp there, the size Android draws an alert's small icon at.
const ALERT = 96;

// An opaque RGB PNG, not an RGBA PNG whose alpha happens to be 255: Apple
// refuses an alpha channel on the store icon. NativeImage's bitmap is BGRA.
function rgbPng(image) {
  const { width, height } = image.getSize();
  const bitmap = image.toBitmap();
  const rows = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const input = (y * width + x) * 4;
      if (bitmap[input + 3] !== 255) throw new Error("A store picture must be fully opaque.");
      const out = y * (1 + width * 3) + 1 + x * 3;
      rows[out] = bitmap[input + 2]; rows[out + 1] = bitmap[input + 1]; rows[out + 2] = bitmap[input];
    }
  }
  const chunk = (kind, data) => {
    const body = Buffer.concat([Buffer.from(kind), data]);
    const length = Buffer.alloc(4); length.writeUInt32BE(data.length);
    const checksum = Buffer.alloc(4); checksum.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, checksum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4);
  header[8] = 8; header[9] = 2;
  return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", header), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}

// The mark at one size, in color or as its shape alone, drawn in the page so
// the shape is cut from the painting's own pixels. The shape keeps the paint
// and drops the bubble: the paint's lowest channel stays under 30 of 255 and
// the bubble's white starts at 240, so the alpha falls between the two.
const drawMark = (size, viewBox, shape) => `(async () => {
  const mark = document.querySelector("image").outerHTML;
  const picture = new Image();
  picture.src = "data:image/svg+xml;base64," + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${viewBox}">' + mark + "</svg>");
  await picture.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = ${size};
  const context = canvas.getContext("2d");
  context.imageSmoothingQuality = "high";
  context.drawImage(picture, 0, 0, ${size}, ${size});
  if (!${shape}) return canvas.toDataURL("image/png");
  const pixels = context.getImageData(0, 0, ${size}, ${size});
  for (let i = 0; i < pixels.data.length; i += 4) {
    const lowest = Math.min(pixels.data[i], pixels.data[i + 1], pixels.data[i + 2]);
    const paint = 1 - Math.min(1, Math.max(0, (lowest - 30) / 210));
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = 0;
    pixels.data[i + 3] = Math.round(pixels.data[i + 3] * paint);
  }
  context.putImageData(pixels, 0, 0);
  return canvas.toDataURL("image/png");
})()`;
// Android masks a 108dp layer to its middle 72dp, so the icon's 1024 units sit
// 256 in from each edge, where the paper tile's layer fills what the mask shows.
const LAYER_BOX = "-256 -256 1536 1536";
// The mark, 775 units wide from 124.5, a little in from each edge.
const ALERT_BOX = "88 86 848 848";

// Google Play's banner: the mark at its painting's own 248 pixels, and the
// name in the phone apps' face. The colors are the `penny` theme's background
// and text in src/shared/colorThemes.ts, which Electron cannot import here;
// tests/app-icon.test.ts holds the banner to them.
const drawBanner = (font) => `(async () => {
  const mark = document.querySelector("image").getAttribute("href");
  document.fonts.add(await new FontFace("Name", "url(data:font/ttf;base64,${font})", { weight: "300 700" }).load());
  document.body.innerHTML = '<div style="box-sizing:border-box;width:1024px;height:500px;display:flex;align-items:center;justify-content:center;gap:52px;background:#f8faff;color:#142750;font:700 168px/1 Name;letter-spacing:-0.03em"><img width="248" height="246"><span>Penny</span></div>';
  const picture = document.querySelector("img");
  picture.src = mark;
  await picture.decode();
  await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
})()`;

const png = (dataUrl) => Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");

app.whenReady().then(async () => {
  const svg = readFileSync(join(root, "penny/assets/app-icon.svg"), "utf8");
  const window = new BrowserWindow({ show: false, width: 1024, height: 1024, webPreferences: { offscreen: true } });
  await window.loadURL(`data:text/html;base64,${Buffer.from(`<html><body style="margin:0;overflow:hidden">${svg}</body></html>`).toString("base64")}`);
  // The mark is a picture inside the icon, which a frame can draw before it has decoded.
  await window.webContents.executeJavaScript("Promise.all([...document.querySelectorAll('image')].map(picture => picture.decode())).then(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))");
  const image = (await window.webContents.capturePage({ x: 0, y: 0, width: 1024, height: 1024 })).resize({ width: 1024, height: 1024 });
  mkdirSync(dirname(iphone), { recursive: true });
  writeFileSync(iphone, rgbPng(image));
  mkdirSync(dirname(play), { recursive: true });
  writeFileSync(play, rgbPng(image.resize({ width: 512, height: 512, quality: "best" })));
  const mark = async (...how) => png(await window.webContents.executeJavaScript(drawMark(...how)));
  mkdirSync(androidLayers, { recursive: true });
  writeFileSync(join(androidLayers, "ic_launcher_foreground.png"), await mark(LAYER, LAYER_BOX, false));
  writeFileSync(join(androidLayers, "ic_launcher_monochrome.png"), await mark(LAYER, LAYER_BOX, true));
  mkdirSync(dirname(androidAlert), { recursive: true });
  writeFileSync(androidAlert, await mark(ALERT, ALERT_BOX, true));
  // Last, since it takes the page over from the icon the others read.
  await window.webContents.executeJavaScript(drawBanner(readFileSync(nameFont).toString("base64")));
  mkdirSync(dirname(banner), { recursive: true });
  writeFileSync(banner, rgbPng((await window.webContents.capturePage({ x: 0, y: 0, width: 1024, height: 500 })).resize({ width: 1024, height: 500 })));
  console.log("Rendered Penny's icon and banner for the phones and their stores.");
  app.exit(0);
}).catch((error) => { console.error(error); app.exit(1); });
