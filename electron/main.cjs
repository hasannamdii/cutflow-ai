const { app, BrowserWindow, shell } = require('electron');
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

function loadEnvLocal(appRoot) {
  const envPath = path.join(appRoot, '.env.local');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

async function createWindow() {
  const appRoot = app.isPackaged ? process.resourcesPath : path.resolve(__dirname, '..');
  loadEnvLocal(appRoot);

  const userDataDb = path.join(app.getPath('userData'), 'cutflow.db');
  const bundledDb = path.join(appRoot, 'prisma', 'dev.db');
  if (!fs.existsSync(userDataDb) && fs.existsSync(bundledDb)) {
    fs.copyFileSync(bundledDb, userDataDb);
  }

  const port = await findFreePort(3456);
  process.env.NODE_ENV = 'production';
  process.env.PORT = String(port);
  process.env.DATABASE_URL = `file:${userDataDb}`;

  // Start bundled Express + Prisma server inside Electron main process
  const serverEntry = app.isPackaged
    ? path.join(process.resourcesPath, 'dist-server', 'server.mjs')
    : path.resolve(__dirname, '..', 'dist-server', 'server.mjs');
  const { pathToFileURL } = require('node:url');
  await import(pathToFileURL(serverEntry).href);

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

  await win.loadURL(`http://127.0.0.1:${port}`);
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
