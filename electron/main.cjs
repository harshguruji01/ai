const { app, BrowserWindow, globalShortcut, Tray, Menu, ipcMain, shell, session } = require('electron');
const path = require('path');
const https = require('https');

let mainWindow = null;
let tray = null;
let isMaintenanceLocked = false;
let maintenanceTimer = null;

const isDev = process.env.NODE_ENV === 'development';
const APP_URL = process.env.GURUAI_URL || 'https://ai.webguruji.online/';
const SUPABASE_MAINT_URL = 'https://wumdbpyhpblvgjttsbpv.supabase.co/rest/v1/user_ai_limits?email=eq.admin_page_maintenance%40webguruji.online&select=plan_name';
const SUPABASE_KEY = 'sb_publishable_xLqKY9N62MXb6ELG-5trig_RlJs_n-l';

const INTERNAL_HOSTS = new Set([
  'ai.webguruji.online',
  'login.webguruji.online',
  'payment.webguruji.online',
  'localhost',
  '127.0.0.1'
]);

// Enforce single instance
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function isInternalUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return INTERNAL_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function checkRemoteShutdown() {
  return new Promise((resolve) => {
    try {
      const req = https.get(
        SUPABASE_MAINT_URL + '&_t=' + Date.now(),
        {
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: 'Bearer ' + SUPABASE_KEY
          },
          timeout: 8000
        },
        (res) => {
          let raw = '';
          res.on('data', (chunk) => { raw += chunk; });
          res.on('end', () => {
            try {
              const rows = JSON.parse(raw);
              if (Array.isArray(rows) && rows[0] && rows[0].plan_name) {
                const map = JSON.parse(rows[0].plan_name) || {};
                const now = Date.now();
                const keys = [
                  'ai.webguruji.online/*',
                  'ai.webguruji.online/',
                  'ai.webguruji.online/index.html'
                ];
                let hit = null;
                for (const k of keys) {
                  const entry = map[k];
                  if (entry && entry.shutdown_until && Number(entry.shutdown_until) > now) {
                    hit = entry;
                    break;
                  }
                }
                isMaintenanceLocked = !!hit;
                resolve(hit);
                return;
              }
            } catch {}
            resolve(null);
          });
        }
      );
      req.on('error', () => resolve(null));
      req.on('timeout', () => { req.destroy(); resolve(null); });
    } catch {
      resolve(null);
    }
  });
}

async function loadLiveApp(forceFresh = false) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    if (forceFresh) {
      await session.defaultSession.clearCache();
    }
    const targetUrl = isDev ? 'http://localhost:3000' : APP_URL;
    await mainWindow.loadURL(targetUrl);
  } catch (err) {
    console.warn('Failed to load live URL, showing offline fallback:', err.message);
    mainWindow.loadFile(path.join(__dirname, 'offline.html'));
  }
}

function createAppMenu() {
  const template = [
    {
      label: 'GuruAI',
      submenu: [
        {
          label: 'Reload Live Web',
          accelerator: 'CmdOrCtrl+R',
          click: () => loadLiveApp(true)
        },
        {
          label: 'New Thread',
          accelerator: 'CmdOrCtrl+N',
          click: () => {
            if (!isMaintenanceLocked && mainWindow) {
              mainWindow.webContents.send('guruai-action', 'new-thread');
            }
          }
        },
        { type: 'separator' },
        {
          label: 'Quit GuruAI',
          accelerator: 'CmdOrCtrl+Q',
          click: () => {
            app.isQuitting = true;
            app.quit();
          }
        }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' }
      ]
    },
    {
      label: 'View',
      submenu: [
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function createWindow() {
  await session.defaultSession.clearCache();

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 380,
    minHeight: 560,
    title: 'GuruAI – AI Answer Engine by HarshGuruJi',
    icon: path.join(__dirname, '../public/logo.png'),
    autoHideMenuBar: true,
    backgroundColor: '#0B1120',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      spellcheck: true
    }
  });

  // Load live production web app
  await loadLiveApp(false);

  // Offline / connection error fallback
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (isMainFrame && errorCode !== -3) {
      mainWindow.loadFile(path.join(__dirname, 'offline.html'));
    }
  });

  // Keep internal HarshGuruJi web flows inside the app; open third-party links externally
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isInternalUrl(url)) {
      mainWindow.loadURL(url);
      return { action: 'deny' };
    }
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('file://')) return;
    if (!isInternalUrl(url) && (url.startsWith('https://') || url.startsWith('http://'))) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  // Minimize to tray instead of quitting when close clicked
  mainWindow.on('close', (event) => {
    if (!app.isQuitting && tray) {
      event.preventDefault();
      mainWindow.hide();
    }
    return false;
  });
}

function createTray() {
  try {
    const iconPath = path.join(__dirname, '../public/logo.png');
    tray = new Tray(iconPath);
    const contextMenu = Menu.buildFromTemplate([
      {
        label: 'Open GuruAI (Ctrl+Shift+G)',
        click: () => {
          if (mainWindow) {
            mainWindow.show();
            mainWindow.focus();
          }
        }
      },
      {
        label: 'New Thread',
        click: () => {
          if (isMaintenanceLocked) return;
          if (mainWindow) {
            mainWindow.show();
            mainWindow.webContents.send('guruai-action', 'new-thread');
          }
        }
      },
      {
        label: 'Sync Live Web',
        click: () => loadLiveApp(true)
      },
      { type: 'separator' },
      {
        label: 'Visit HarshGuruJi (webguruji.online)',
        click: () => shell.openExternal('https://webguruji.online')
      },
      {
        label: 'Quit',
        click: () => {
          app.isQuitting = true;
          app.quit();
        }
      }
    ]);

    tray.setToolTip('GuruAI – AI Answer Engine');
    tray.setContextMenu(contextMenu);
    tray.on('double-click', () => {
      if (mainWindow) {
        mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show();
      }
    });
  } catch (err) {
    console.error('Tray initialization error:', err);
  }
}

ipcMain.on('guruai-reload-live', () => {
  loadLiveApp(true);
});

ipcMain.on('guruai-maintenance-status', (event, payload) => {
  if (payload && typeof payload.isLocked === 'boolean') {
    isMaintenanceLocked = payload.isLocked;
  }
});

app.whenReady().then(async () => {
  createAppMenu();
  await createWindow();
  createTray();

  // Periodic main-process shutdown sync (every 30s)
  checkRemoteShutdown();
  maintenanceTimer = setInterval(async () => {
    const wasLocked = isMaintenanceLocked;
    const hit = await checkRemoteShutdown();
    if (!!hit !== wasLocked && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.reloadIgnoringCache();
    }
  }, 30000);

  // Register Global Shortcut: Ctrl/Cmd + Shift + G to toggle GuruAI
  globalShortcut.register('CommandOrControl+Shift+G', () => {
    if (mainWindow) {
      if (mainWindow.isVisible() && mainWindow.isFocused()) {
        mainWindow.hide();
      } else {
        mainWindow.show();
        mainWindow.focus();
      }
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('will-quit', () => {
  if (maintenanceTimer) clearInterval(maintenanceTimer);
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
