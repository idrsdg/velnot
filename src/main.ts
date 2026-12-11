import { app, BrowserWindow, session, Tray, Menu, nativeImage, nativeTheme, protocol, net, globalShortcut, desktopCapturer } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import started from 'electron-squirrel-startup';
import { registerIpcHandlers } from './main/ipc';
import { initDb } from './main/db';
import { getSetting } from './main/settings';
import { buildAppMenu } from './main/menu';
import { trayIconFile, readWindowsDarkTaskbar } from './main/trayIcon';
import { updateElectronApp, UpdateSourceType } from 'update-electron-app';

if (started) app.quit();

// Single instance lock — required for deep link handling on Windows
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

// Register velnot:// custom protocol to serve local audio files
protocol.registerSchemesAsPrivileged([
  { scheme: 'velnot', privileges: { secure: true, standard: true, stream: true } },
]);

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let warmupTimer: ReturnType<typeof setInterval> | null = null;

function getAssetPath(file: string): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, file);
  }
  // Geliştirme: __dirname = .vite/build/, iki üst dizin = proje kökü
  return path.join(__dirname, '../../assets', file);
}

const getIconPath = (): string => getAssetPath('icon.ico');
// Tray: karosuz amblem; koyu görev çubuğunda beyaz, açıkta lacivert çubuklar (orta çubuk ikisinde de mercan).
// Windows görev çubuğu sistem renk modunu izler; okunamazsa nativeTheme, o da yoksa koyu (Windows varsayılanı).
let darkTaskbar = true;
const getTrayIconPath = (): string => getAssetPath(trayIconFile(process.platform, darkTaskbar));
const refreshTrayIcon = async () => {
  const fromRegistry = await readWindowsDarkTaskbar();
  darkTaskbar = fromRegistry ?? nativeTheme.shouldUseDarkColors;
  tray?.setImage(nativeImage.createFromPath(getTrayIconPath()));
};

const createTray = () => {
  darkTaskbar = process.platform === 'win32' ? true : nativeTheme.shouldUseDarkColors;
  const icon = nativeImage.createFromPath(getTrayIconPath());
  tray = new Tray(icon);
  void refreshTrayIcon();
  nativeTheme.on('updated', () => void refreshTrayIcon());
  tray.setToolTip('Velnot');

  const menu = Menu.buildFromTemplate([
    {
      label: 'Aç',
      click: () => {
        mainWindow?.show();
        mainWindow?.focus();
      },
    },
    { type: 'separator' },
    {
      label: 'Çıkış',
      click: () => {
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(menu);
  tray.on('click', () => {
    if (mainWindow?.isVisible()) {
      mainWindow.hide();
    } else {
      mainWindow?.show();
      mainWindow?.focus();
    }
  });
};

const createWindow = () => {
  mainWindow = new BrowserWindow({
    width: 1000,
    height: 680,
    minWidth: 800,
    minHeight: 560,
    backgroundColor: '#0f0f0f',
    titleBarStyle: 'hidden',
    trafficLightPosition: { x: 14, y: 12 },
    titleBarOverlay: {
      color: '#120f0b',
      symbolColor: '#71717a',
      height: 38,
    },
    icon: getIconPath(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  // Kapatınca tray'e küçült, uygulamayı sonlandırma
  mainWindow.on('close', (e) => {
    if (!app.isQuitting) {
      e.preventDefault();
      mainWindow?.hide();
    }
  });

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(
      path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`),
    );
  }
};

// Otomatik güncelleme — Velnot indirme deposu (Cloudflare R2, statik)
if (app.isPackaged) {
  updateElectronApp({
    updateSource: {
      type: UpdateSourceType.StaticStorage,
      baseUrl: `https://pub-4fd58e7ed91b4118ad94dcef97e3aaae.r2.dev/win32/${process.arch}`,
    },
    updateInterval: '5 minutes',
    notifyUser: true,
  });
}

function handleAuthUrl(url: string): void {
  if (!mainWindow) return;
  try {
    const params = new URL(url).searchParams;
    mainWindow.webContents.send('auth:login', {
      email: params.get('email'),
      plan: params.get('plan'),
      expires: params.get('expires'),
    });
    mainWindow.show();
    mainWindow.focus();
  } catch (e) {
    console.error('handleAuthUrl error:', e);
  }
}

// Windows: second-instance fires when a second instance opens with a deep link
app.on('second-instance', (_event, argv) => {
  const url = argv.find(a => a.startsWith('velnotauth://'));
  if (url) handleAuthUrl(url);
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
});

// macOS: open-url event
app.on('open-url', (_event, url) => {
  handleAuthUrl(url);
});

// Backend warm-up — prevents Render free-tier cold start (~30-60s delay)
function warmupBackend(): void {
  fetch('https://velnot-backend.onrender.com/health', { signal: AbortSignal.timeout(30000) })
    .catch(() => { /* silent */ });
}

app.on('ready', async () => {
  // Register the velnotauth:// protocol so Windows routes deep links to this app
  app.setAsDefaultProtocolClient('velnotauth');

  // Check if the app was launched via a deep link (Windows)
  const startUrl = process.argv.find(a => a.startsWith('velnotauth://'));

  await initDb();

  // Serve local .webm audio files via velnot://{sessionId}
  protocol.handle('velnot', (request) => {
    const sessionId = new URL(request.url).hostname;
    const filePath = path.join(app.getPath('userData'), 'sessions', `${sessionId}.webm`);
    if (!fs.existsSync(filePath)) {
      return new Response('Not found', { status: 404 });
    }
    return net.fetch(`file://${filePath}`);
  });

  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(permission === 'media' || permission === 'display-capture');
  });

  // Handle getDisplayMedia at main process level — suppresses Chromium sharing banner
  session.defaultSession.setDisplayMediaRequestHandler((_request, callback) => {
    desktopCapturer.getSources({ types: ['screen'] }).then(sources => {
      callback({ video: sources[0], audio: 'loopback' as any });
    }).catch(() => callback({}));
  });
  registerIpcHandlers();
  const uiLang = getSetting('ui_language') || 'en';
  buildAppMenu(uiLang);
  createWindow();
  createTray();

  // Global hotkey: Ctrl+Shift+R → start/stop recording from anywhere
  globalShortcut.register('CommandOrControl+Shift+R', () => {
    mainWindow?.webContents.send('recording:toggleHotkey');
    if (!mainWindow?.isVisible()) {
      mainWindow?.show();
      mainWindow?.focus();
    }
  });

  warmupBackend();
  warmupTimer = setInterval(warmupBackend, 9 * 60 * 1000); // keep warm every 9 min (Render sleeps at 15 min)

  // Handle deep link that launched the app
  if (startUrl) {
    mainWindow?.webContents.once('did-finish-load', () => {
      handleAuthUrl(startUrl);
    });
  }
});

app.on('window-all-closed', () => {
  // Tray aktifken uygulamayı kapatma
  if (process.platform !== 'darwin' && !tray) app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
  else mainWindow?.show();
});

app.on('before-quit', () => {
  (app as any).isQuitting = true;
  if (warmupTimer) clearInterval(warmupTimer);
  // Force exit if normal quit hangs (pending fetch/IPC keeps process alive)
  setTimeout(() => process.exit(0), 2000).unref();
});
