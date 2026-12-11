'use strict';
// Builds the desktop app icons from the Velnot emblem sources in assets/icon-src/.
//   assets/icon.ico  — window/exe/Squirrel setup icon: navy tile (48–256 px), plain coral mark (20–40 px), pixel-tuned 16 px
//   assets/icon.png  — 512 px tile (Linux packages)
//   assets/tray.ico  — system tray: coral mark only (no navy tile) so it reads on light and dark Windows taskbars
//   assets/tray.png  — 32 px tray fallback for non-Windows
const { createCanvas, loadImage } = require('canvas');
const { imagesToIco } = require('png-to-ico');
const fs = require('fs');
const path = require('path');

const ASSETS = path.join(__dirname, '..', 'assets');
const SRC = path.join(ASSETS, 'icon-src');

async function render(file, size) {
  const img = await loadImage(fs.readFileSync(path.join(SRC, file)));
  const canvas = createCanvas(size, size);
  canvas.getContext('2d').drawImage(img, 0, 0, size, size);
  return canvas;
}
const bitmap = (c) => ({ width: c.width, height: c.height, data: Buffer.from(c.getContext('2d').getImageData(0, 0, c.width, c.height).data) });

const APP = [[256, 'app-tile.svg'], [128, 'app-tile.svg'], [64, 'app-tile.svg'], [48, 'app-tile.svg'], [40, 'app-small.svg'], [32, 'app-small.svg'], [24, 'app-small.svg'], [20, 'app-small.svg'], [16, 'tray-16.svg']];
const TRAY = [[40, 'app-small.svg'], [32, 'app-small.svg'], [24, 'app-small.svg'], [20, 'app-small.svg'], [16, 'tray-16.svg']];

(async () => {
  const ico = async (list) => imagesToIco(await Promise.all(list.map(async ([s, f]) => bitmap(await render(f, s)))));
  fs.writeFileSync(path.join(ASSETS, 'icon.ico'), await ico(APP));
  fs.writeFileSync(path.join(ASSETS, 'tray.ico'), await ico(TRAY));
  fs.writeFileSync(path.join(ASSETS, 'icon.png'), (await render('app-tile.svg', 512)).toBuffer('image/png'));
  fs.writeFileSync(path.join(ASSETS, 'tray.png'), (await render('app-small.svg', 32)).toBuffer('image/png'));
  console.log('assets/icon.ico, icon.png, tray.ico, tray.png written');
})();
