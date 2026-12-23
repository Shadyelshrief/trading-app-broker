const { app, BrowserWindow, shell } = require('electron');
const path = require('node:path');
const { startDesktopServer } = require('./server.cjs');

let appOrigin;
let appUrl;
let mainWindow;
const preload = path.join(__dirname, 'preload.cjs');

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
  appUrl = app.isPackaged
    ? (await startDesktopServer({
        assetsDir: path.join(__dirname, '../dist/trading-app-broker/browser'),
        brokerUrl: process.env.BROKER_API_URL || 'http://127.0.0.1:9090',
        feederUrl: process.env.FEEDER_URL || 'http://127.0.0.1:7070'
      })).url
    : 'http://localhost:4200/';
  appOrigin = new URL(appUrl).origin;
  createWindow();
});

app.on('activate', () => {
  if (appUrl && !mainWindow) createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
