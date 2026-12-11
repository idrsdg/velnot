// Desktop app icons (built by scripts/gen-icon.cjs from assets/icon-src/): the .ico files carry every size Windows asks for,
// and forge bundles both tray variants (dark/light taskbar) next to icon.ico so main.ts finds them under process.resourcesPath.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { trayIconFile, parseSystemUsesLightTheme } from './trayIcon';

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

  it('both tray .ico variants cover the 100–250% DPI tray sizes', () => {
    for (const v of ['dark', 'light']) expect(icoSizes(`assets/tray-${v}-taskbar.ico`)).toEqual(expect.arrayContaining([16, 20, 24, 32, 40]));
  });

  it('ships a 512 px icon.png and 32 px tray png fallbacks; the old single tray icon is gone', () => {
    const png = fs.readFileSync(path.join(ROOT, 'assets/icon.png'));
    expect(png.readUInt32BE(16)).toBe(512);
    for (const v of ['dark', 'light']) expect(fs.readFileSync(path.join(ROOT, `assets/tray-${v}-taskbar.png`)).readUInt32BE(16)).toBe(32);
    for (const f of ['tray.ico', 'tray.png']) expect(fs.existsSync(path.join(ROOT, 'assets', f)), f).toBe(false);
  });

  it('keeps the emblem kit sources that scripts/gen-icon.cjs packs', () => {
    for (const s of [16, 20, 24, 32, 40, 48, 64, 96, 128, 256]) expect(fs.existsSync(path.join(ROOT, `assets/icon-src/png/velnot-${s}.png`)), `${s}`).toBe(true);
    for (const v of ['dark', 'light']) for (const s of [16, 20, 24, 32, 40]) {
      expect(fs.existsSync(path.join(ROOT, `assets/icon-src/tray/tray-${v}-taskbar-${s}.png`)), `${v} ${s}`).toBe(true);
    }
    expect(fs.existsSync(path.join(ROOT, 'assets/icon-src/tile.svg'))).toBe(true);
  });

  it('bundles both tray variants as extra resources and the tray uses them', () => {
    const forge = fs.readFileSync(path.join(ROOT, 'forge.config.ts'), 'utf8');
    for (const f of ['icon.ico', 'tray-dark-taskbar.ico', 'tray-light-taskbar.ico', 'tray-dark-taskbar.png', 'tray-light-taskbar.png']) {
      expect(forge).toContain(`'./assets/${f}'`);
    }
    const main = fs.readFileSync(path.join(ROOT, 'src/main.ts'), 'utf8');
    expect(main).toMatch(/nativeImage\.createFromPath\(getTrayIconPath\(\)\)/);
    expect(main).toContain("nativeTheme.on('updated'");
  });
});

describe('tray icon choice', () => {
  it('picks the variant per taskbar colour and the format per platform', () => {
    expect(trayIconFile('win32', true)).toBe('tray-dark-taskbar.ico');
    expect(trayIconFile('win32', false)).toBe('tray-light-taskbar.ico');
    expect(trayIconFile('linux', true)).toBe('tray-dark-taskbar.png');
    expect(trayIconFile('darwin', false)).toBe('tray-light-taskbar.png');
  });

  it('reads SystemUsesLightTheme from reg query output', () => {
    const out = (v: string) => `\r\nHKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize\r\n    SystemUsesLightTheme    REG_DWORD    ${v}\r\n`;
    expect(parseSystemUsesLightTheme(out('0x0'))).toBe(true);
    expect(parseSystemUsesLightTheme(out('0x1'))).toBe(false);
    expect(parseSystemUsesLightTheme('ERROR: The system was unable to find the specified registry key')).toBeNull();
  });
});
