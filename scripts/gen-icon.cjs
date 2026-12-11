'use strict';
// Builds the desktop app icons from the Velnot emblem sources in assets/icon-src/ (emblem kit v2, "Dalga V").
//   assets/icon.ico               — window/exe/Squirrel setup icon: coral tile, 16–256 px (16/20/24 are pixel-hinted PNGs)
//   assets/icon.png               — 512 px tile (Linux packages), rendered from icon-src/tile.svg
//   assets/tray-dark-taskbar.ico  — system tray on a dark taskbar: white bars + coral centre bar, 16–40 px
//   assets/tray-light-taskbar.ico — system tray on a light taskbar: navy bars + coral centre bar, 16–40 px
//   assets/tray-*-taskbar.png     — 32 px tray fallbacks for non-Windows
// The per-size PNGs in icon-src/png and icon-src/tray come straight from the emblem kit; this script only packs them.
// Set ICON_OUT=<dir> to write somewhere other than assets/.
const { createCanvas, loadImage } = require('canvas');
const { imagesToIco } = require('png-to-ico');
const fs = require('fs');
const path = require('path');

const ASSETS = path.join(__dirname, '..', 'assets');
const SRC = path.join(ASSETS, 'icon-src');
const OUT = process.env.ICON_OUT || ASSETS;

async function render(file, size) {
  const img = await loadImage(fs.readFileSync(path.join(SRC, file)));
  const canvas = createCanvas(size, size);
  canvas.getContext('2d').drawImage(img, 0, 0, size, size);
  return canvas;
}
const bitmap = (c) => ({ width: c.width, height: c.height, data: Buffer.from(c.getContext('2d').getImageData(0, 0, c.width, c.height).data) });

const APP = [256, 128, 96, 64, 48, 40, 32, 24, 20, 16].map((s) => [s, `png/velnot-${s}.png`]);
const TRAY = (variant) => [40, 32, 24, 20, 16].map((s) => [s, `tray/tray-${variant}-taskbar-${s}.png`]);

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const ico = async (list) => imagesToIco(await Promise.all(list.map(async ([s, f]) => bitmap(await render(f, s)))));
  fs.writeFileSync(path.join(OUT, 'icon.ico'), await ico(APP));
  fs.writeFileSync(path.join(OUT, 'icon.png'), (await render('tile.svg', 512)).toBuffer('image/png'));
  for (const v of ['dark', 'light']) {
    fs.writeFileSync(path.join(OUT, `tray-${v}-taskbar.ico`), await ico(TRAY(v)));
    fs.copyFileSync(path.join(SRC, `tray/tray-${v}-taskbar-32.png`), path.join(OUT, `tray-${v}-taskbar.png`));
  }
  console.log(`icon.ico, icon.png, tray-{dark,light}-taskbar.{ico,png} written to ${OUT}`);
})();
