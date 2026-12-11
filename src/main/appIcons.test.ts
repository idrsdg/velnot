// Desktop app icons (built by scripts/gen-icon.cjs from assets/icon-src/): the .ico files carry every size Windows asks for,
// and forge bundles the tray icons next to icon.ico so main.ts finds them under process.resourcesPath.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '../..');
const icoSizes = (file: string): number[] => {
  const b = fs.readFileSync(path.join(ROOT, file));
  expect(b.readUInt16LE(2), `${file} type`).toBe(1);
  return Array.from({ length: b.readUInt16LE(4) }, (_, i) => b.readUInt8(6 + i * 16) || 256).sort((a, c) => a - c);
};

describe('app icons', () => {
  it('icon.ico covers 16–256 px', () => {
    expect(icoSizes('assets/icon.ico')).toEqual(expect.arrayContaining([16, 20, 24, 32, 40, 48, 64, 128, 256]));
  });

  it('tray.ico covers the 100–250% DPI tray sizes', () => {
    expect(icoSizes('assets/tray.ico')).toEqual(expect.arrayContaining([16, 20, 24, 32, 40]));
  });

  it('ships a 512 px icon.png and a tray.png fallback', () => {
    const png = fs.readFileSync(path.join(ROOT, 'assets/icon.png'));
    expect(png.readUInt32BE(16)).toBe(512);
    expect(fs.existsSync(path.join(ROOT, 'assets/tray.png'))).toBe(true);
  });

  it('bundles the tray icons as extra resources and the tray uses them', () => {
    const forge = fs.readFileSync(path.join(ROOT, 'forge.config.ts'), 'utf8');
    for (const f of ['icon.ico', 'tray.ico', 'tray.png']) expect(forge).toContain(`'./assets/${f}'`);
    const main = fs.readFileSync(path.join(ROOT, 'src/main.ts'), 'utf8');
    expect(main).toMatch(/nativeImage\.createFromPath\(getTrayIconPath\(\)\)/);
  });
});
