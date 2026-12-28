'use strict';

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  safeStorage,
} = require('electron');

const APP_ID = 'ir.rayancontrol.desktop';
const APP_NAME = 'Rayan Control';

let splashWindow = null;
let setupWindow = null;
let mainWindow = null;
let serverProcess = null;
let activeServerUrl = null;
let isQuitting = false;

app.setName(APP_NAME);
if (process.platform === 'win32') {
  app.setAppUserModelId(APP_ID);
}

// Enforce single instance
const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
  process.exit(0);
}

app.on('second-instance', () => {
  const target = mainWindow || setupWindow || splashWindow;
  if (target && !target.isDestroyed()) {
    if (target.isMinimized()) target.restore();
    target.show();
    target.focus();
  }
});

function getSettingsPath() {
  return path.join(app.getPath('userData'), 'desktop-settings.json');
}

function readSettings() {
  const filePath = getSettingsPath();
  const defaults = {
    setupComplete: false,
    alias: '',
    openAtLogin: false,
    encryptedGeminiKey: null,
  };
  try {
    if (!fs.existsSync(filePath)) return defaults;
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return {
      setupComplete: raw.setupComplete === true,
      alias: typeof raw.alias === 'string' ? raw.alias.slice(0, 48) : '',
      openAtLogin: raw.openAtLogin === true,
      encryptedGeminiKey:
        typeof raw.encryptedGeminiKey === 'string' && raw.encryptedGeminiKey.length > 0
          ? raw.encryptedGeminiKey
          : null,
    };
  } catch {
    return defaults;
  }
}

function writeSettings(next) {
  const filePath = getSettingsPath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
  fs.writeFileSync(filePath, JSON.stringify(next, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });
}

function getDecryptedGeminiKey(settings) {
  if (!settings.encryptedGeminiKey) return '';
  if (!safeStorage.isEncryptionAvailable()) return '';
  try {
    const buffer = Buffer.from(settings.encryptedGeminiKey, 'base64');
    return safeStorage.decryptString(buffer);
  } catch {
    return '';
  }
}

function getFreeLoopbackPort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const addr = probe.address();
      const port = addr && typeof addr === 'object' ? addr.port : 0;
      probe.close(() => {
        if (port > 0) resolve(port);
        else reject(new Error('Could not acquire a free loopback port.'));
      });
    });
  });
}

function waitForServerReady(url, timeoutMs = 20000) {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      if (isQuitting) {
        reject(new Error('Application is closing.'));
        return;
      }
      const req = http.get(`${url}/api/host-info`, (res) => {
        res.resume();
        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 500) {
          resolve();
          return;
        }
        retry();
      });
      req.setTimeout(1500, () => {
        req.destroy();
        retry();
      });
      req.on('error', () => {
        retry();
      });
    };

    const retry = () => {
      if (Date.now() - startedAt > timeoutMs) {
        reject(new Error('Timed out waiting for internal server to become ready.'));
        return;
      }
      setTimeout(check, 200);
    };

    check();
  });
}

function resolveBundledPaths() {
  if (app.isPackaged) {
    return {
      serverEntry: path.join(process.resourcesPath, 'dist-server', 'server.mjs'),
      distDir: path.join(process.resourcesPath, 'dist'),
    };
  }
  const root = path.resolve(__dirname, '..');
  return {
    serverEntry: path.join(root, 'dist-server', 'server.mjs'),
    distDir: path.join(root, 'dist'),
  };
}

function getAppIconPath() {
  if (app.isPackaged) {
    const ico = path.join(process.resourcesPath, 'build', 'icon.ico');
    if (fs.existsSync(ico)) return ico;
  }
  const devIco = path.resolve(__dirname, '..', 'build', 'icon.ico');
  if (fs.existsSync(devIco)) return devIco;
  const devPng = path.resolve(__dirname, '..', 'public', 'pwa-512x512.png');
  return fs.existsSync(devPng) ? devPng : undefined;
}

function stopInternalServer() {
  if (!serverProcess) return;
  try {
    serverProcess.kill('SIGTERM');
  } catch {
    // ignore
  }
  serverProcess = null;
  activeServerUrl = null;
}

async function startInternalServer() {
  stopInternalServer();
  const port = await getFreeLoopbackPort();
  const { serverEntry, distDir } = resolveBundledPaths();

  if (!fs.existsSync(serverEntry)) {
    throw new Error(`Bundled server entry not found at ${serverEntry}`);
  }

  const settings = readSettings();
  const geminiKey = getDecryptedGeminiKey(settings);
  const dataDir = path.join(app.getPath('userData'), 'data');
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });

  const env = {
    ...process.env,
    ELECTRON_RUN_AS_NODE: '1',
    NODE_ENV: 'production',
    RAYAN_DESKTOP: '1',
    HOST: '127.0.0.1',
    PORT: String(port),
    RAYAN_DATA_DIR: dataDir,
    RAYAN_DIST_DIR: distDir,
  };

  if (geminiKey) {
    env.GEMINI_API_KEY = geminiKey;
  } else {
    delete env.GEMINI_API_KEY;
  }

  serverProcess = spawn(process.execPath, [serverEntry], {
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  serverProcess.stdout?.on('data', (chunk) => {
    process.stdout.write(`[server] ${chunk}`);
  });
  serverProcess.stderr?.on('data', (chunk) => {
    process.stderr.write(`[server] ${chunk}`);
  });
  serverProcess.on('exit', () => {
    serverProcess = null;
  });

  const url = `http://127.0.0.1:${port}`;
  await waitForServerReady(url);
  activeServerUrl = url;
  return url;
}

function createSplashWindow() {
  splashWindow = new BrowserWindow({
    width: 420,
    height: 300,
    frame: false,
    transparent: true,
    resizable: false,
    center: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    icon: getAppIconPath(),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });
  void splashWindow.loadFile(path.join(__dirname, 'splash.html'));
  splashWindow.on('closed', () => {
    splashWindow = null;
  });
}

function createSetupWindow(onComplete) {
  if (setupWindow && !setupWindow.isDestroyed()) {
    setupWindow.focus();
    return;
  }

  setupWindow = new BrowserWindow({
    width: 560,
    height: 580,
    resizable: false,
    center: true,
    title: 'تنظیمات اولیه — رایان کنترل',
    icon: getAppIconPath(),
    autoHideMenuBar: true,
    backgroundColor: '#080d18',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  setupWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  setupWindow.webContents.on('will-navigate', (event) => {
    event.preventDefault();
  });

  setupWindow.on('closed', () => {
    setupWindow = null;
    if (!mainWindow && !isQuitting && !onComplete) {
      app.quit();
    }
  });

  void setupWindow.loadFile(path.join(__dirname, 'setup.html'));
}

function buildAppMenu() {
  const template = [
    {
      label: 'فایل',
      submenu: [
        {
          label: 'تنظیمات دسکتاپ و کلید Gemini',
          click: () => createSetupWindow(true),
        },
        { type: 'separator' },
        {
          label: 'خروج',
          accelerator: 'Alt+F4',
          click: () => app.quit(),
        },
      ],
    },
    {
      label: 'نما',
      submenu: [
        { role: 'reload', label: 'بارگذاری مجدد' },
        { role: 'togglefullscreen', label: 'تمام‌صفحه' },
        { role: 'resetZoom', label: 'اندازه پیش‌فرض' },
        { role: 'zoomIn', label: 'بزرگ‌نمایی' },
        { role: 'zoomOut', label: 'کوچک‌نمایی' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createMainWindow(serverUrl) {
  buildAppMenu();

  mainWindow = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 960,
    minHeight: 620,
    show: false,
    title: APP_NAME,
    icon: getAppIconPath(),
    backgroundColor: '#080d18',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  // Never open an external browser or popup window for internal URLs
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    if (activeServerUrl && !targetUrl.startsWith(activeServerUrl)) {
      event.preventDefault();
    }
  });

  mainWindow.once('ready-to-show', () => {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close();
    }
    if (setupWindow && !setupWindow.isDestroyed()) {
      setupWindow.close();
    }
    mainWindow?.show();
    mainWindow?.focus();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  void mainWindow.loadURL(serverUrl);
}

async function bootAppAfterSetup() {
  if (!splashWindow || splashWindow.isDestroyed()) {
    createSplashWindow();
  }
  try {
    const url = activeServerUrl || (await startInternalServer());
    createMainWindow(url);
  } catch (err) {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close();
    }
    dialog.showErrorBox(
      'خطا در اجرای رایان کنترل',
      err instanceof Error ? err.message : 'راه‌اندازی سرویس داخلی ناموفق بود.',
    );
    app.quit();
  }
}

// IPC handlers (strict validation; decrypted key is never sent back to renderer)
ipcMain.handle('rayan:get-setup-state', () => {
  const settings = readSettings();
  return {
    setupComplete: settings.setupComplete,
    alias: settings.alias,
    openAtLogin: settings.openAtLogin,
    hasGeminiKey: Boolean(settings.encryptedGeminiKey),
    encryptionAvailable: safeStorage.isEncryptionAvailable(),
  };
});

ipcMain.handle('rayan:clear-gemini-key', () => {
  const settings = readSettings();
  writeSettings({ ...settings, encryptedGeminiKey: null });
  if (activeServerUrl && mainWindow) {
    void startInternalServer().then((url) => {
      mainWindow?.loadURL(url);
    });
  }
  return { ok: true };
});

ipcMain.handle('rayan:skip-setup', async () => {
  const settings = readSettings();
  writeSettings({ ...settings, setupComplete: true });
  const reopenExisting = Boolean(mainWindow && !mainWindow.isDestroyed());
  if (setupWindow && !setupWindow.isDestroyed()) {
    setupWindow.close();
  }
  if (!reopenExisting) {
    await bootAppAfterSetup();
  }
  return { ok: true };
});

ipcMain.handle('rayan:save-setup', async (_event, payload) => {
  const settings = readSettings();
  const safeAlias =
    typeof payload?.alias === 'string' ? payload.alias.trim().slice(0, 48) : '';
  const openAtLogin = payload?.openAtLogin === true;
  const rawKey =
    typeof payload?.geminiApiKey === 'string' ? payload.geminiApiKey.trim() : '';

  let encryptedGeminiKey = settings.encryptedGeminiKey;
  if (rawKey.length > 0) {
    if (!safeStorage.isEncryptionAvailable()) {
      return {
        ok: false,
        error: 'رمزنگاری safeStorage در این سیستم فعال نیست و کلید ذخیره نشد.',
      };
    }
    if (rawKey.length < 16 || rawKey.length > 256) {
      return {
        ok: false,
        error: 'فرمت کلید Gemini API نامعتبر است.',
      };
    }
    encryptedGeminiKey = safeStorage.encryptString(rawKey).toString('base64');
  }

  writeSettings({
    setupComplete: true,
    alias: safeAlias,
    openAtLogin,
    encryptedGeminiKey,
  });

  if (process.platform === 'win32' || process.platform === 'darwin') {
    try {
      app.setLoginItemSettings({ openAtLogin });
    } catch {
      // ignore
    }
  }

  const hadMain = Boolean(mainWindow && !mainWindow.isDestroyed());
  if (setupWindow && !setupWindow.isDestroyed()) {
    setupWindow.close();
  }

  if (hadMain) {
    // Restart internal server so newly saved key is applied server-side only
    const url = await startInternalServer();
    void mainWindow.loadURL(url);
  } else {
    await bootAppAfterSetup();
  }

  return { ok: true };
});

app.whenReady().then(async () => {
  const settings = readSettings();
  if (!settings.setupComplete) {
    createSetupWindow(false);
    return;
  }
  createSplashWindow();
  await bootAppAfterSetup();
});

app.on('before-quit', () => {
  isQuitting = true;
  stopInternalServer();
});

app.on('window-all-closed', () => {
  stopInternalServer();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
