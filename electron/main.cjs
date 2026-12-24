const { app, BrowserWindow, ipcMain, safeStorage, shell } = require('electron');
const path = require('node:path');
const { startDesktopServer } = require('./server.cjs');
const { createCredentialStore } = require('./credentials.cjs');

let appOrigin;
let appUrl;
let mainWindow;
const preload = path.join(__dirname, 'preload.cjs');
const hasSingleInstanceLock = app.requestSingleInstanceLock();

if (!hasSingleInstanceLock) app.quit();

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, preload }
  });

  mainWindow.on('closed', () => { mainWindow = undefined; });
  void mainWindow.loadURL(appUrl);
}

app.on('web-contents-created', (_event, contents) => {
  contents.setWindowOpenHandler(({ url }) => {
    let target;
    try {
      target = new URL(url);
    } catch {
      return { action: 'deny' };
    }

    if (target.origin === appOrigin) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, preload }
        }
      };
    }

    if (target.protocol === 'https:' || target.protocol === 'http:') {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });
});

app.whenReady().then(async () => {
  if (!hasSingleInstanceLock) return;
  appUrl = app.isPackaged
    ? (await startDesktopServer({
        assetsDir: path.join(__dirname, '../dist/trading-app-broker/browser'),
        brokerUrl: process.env.BROKER_API_URL || 'http://127.0.0.1:9090',
        feederUrl: process.env.FEEDER_URL || 'http://127.0.0.1:7070',
        port: 42631
      })).url
    : 'http://localhost:4200/';
  appOrigin = new URL(appUrl).origin;
  const credentials = createCredentialStore(app.getPath('userData'), safeStorage);
  const authorized = (event) => event.senderFrame && new URL(event.senderFrame.url).origin === appOrigin;
  ipcMain.handle('credentials:load', (event) => authorized(event) ? credentials.load() : null);
  ipcMain.handle('credentials:save', (event, value) => {
    if (!authorized(event)) throw new Error('Unauthorized');
    return credentials.save(value);
  });
  ipcMain.handle('credentials:clear', (event) => {
    if (!authorized(event)) throw new Error('Unauthorized');
    return credentials.clear();
  });
  ipcMain.handle('window:set-bounds', (event, geometry) => {
    if (!authorized(event)) throw new Error('Unauthorized');
    const child = BrowserWindow.fromWebContents(event.sender);
    if (!child || child === mainWindow) throw new Error('Window unavailable');
    const { left, top, width, height } = geometry ?? {};
    if (![left, top, width, height].every((value) => Number.isSafeInteger(value)) || width < 320 || height < 240) {
      throw new TypeError('Invalid window bounds');
    }
    child.setBounds({ x: left, y: top, width, height });
  });
  createWindow();
});

app.on('activate', () => {
  if (appUrl && !mainWindow) createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
