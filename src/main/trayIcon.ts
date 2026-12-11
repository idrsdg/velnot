// Tray icon choice. The emblem kit ships two tray variants: white bars for a dark taskbar, navy bars for a light one
// (the centre bar is coral in both). Windows paints the taskbar from the *system* colour mode
// (HKCU\...\Themes\Personalize\SystemUsesLightTheme), which can differ from the app mode Electron's nativeTheme reports,
// so main.ts reads that value and falls back to nativeTheme only when it cannot.
import { execFile } from 'node:child_process';

export const trayIconFile = (platform: NodeJS.Platform, darkTaskbar: boolean): string =>
  `tray-${darkTaskbar ? 'dark' : 'light'}-taskbar.${platform === 'win32' ? 'ico' : 'png'}`;

/** Parses `reg query ... /v SystemUsesLightTheme` output: true = dark taskbar, false = light, null = unknown. */
export const parseSystemUsesLightTheme = (stdout: string): boolean | null => {
  const m = /SystemUsesLightTheme\s+REG_DWORD\s+0x([0-9a-f]+)/i.exec(stdout);
  return m ? parseInt(m[1], 16) === 0 : null;
};

/** Resolves whether the Windows taskbar is dark; null when it cannot be read (not Windows, key missing, reg failed). */
export const readWindowsDarkTaskbar = (): Promise<boolean | null> =>
  new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve(null);
    execFile('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize', '/v', 'SystemUsesLightTheme'],
      { windowsHide: true, timeout: 3000 }, (err, stdout) => resolve(err ? null : parseSystemUsesLightTheme(String(stdout))));
  });
