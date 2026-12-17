const { app, BrowserWindow, shell } = require('electron');
const crypto = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs');
const net = require('node:net');

function findFreePort(startPort = 3456) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.on('error', () => resolve(findFreePort(startPort + 1)));
    server.listen(startPort, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
}

async function createWindow() {
  const userDataDb = path.join(app.getPath('userData'), 'cutflow.db');
  const sessionToken = crypto.randomBytes(24).toString('hex');

  const port = await findFreePort(3456);
  process.env.NODE_ENV = 'production';
  process.env.HOST = '127.0.0.1';
  process.env.PORT = String(port);
  process.env.CUTFLOW_API_TOKEN = sessionToken;
  process.env.DATABASE_URL = `file:${userDataDb}`;

  process.env.ELECTRON_NO_AUTOSTART = '1';
  // Start bundled Express + Prisma server inside Electron main process and wait until listening
  const serverEntry = app.isPackaged
    ? path.join(process.resourcesPath, 'dist-server', 'server.mjs')
    : path.resolve(__dirname, '..', 'dist-server', 'server.mjs');
  const { pathToFileURL } = require('node:url');
  const serverMod = await import(pathToFileURL(serverEntry).href);
  if (typeof serverMod.startServer === 'function') {
    await serverMod.startServer();
  }

  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 380,
    minHeight: 640,
    backgroundColor: '#090A0F',
    title: 'CutFlow AI',
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  await win.loadURL(`http://127.0.0.1:${port}/#auth=${sessionToken}`);
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
