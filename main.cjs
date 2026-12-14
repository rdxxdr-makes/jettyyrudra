'use strict';
const {
  app,
  BrowserWindow,
  protocol,
  session,
  Tray,
  Menu,
  screen,
  ipcMain,
  nativeImage,
  powerMonitor,
  dialog,
} = require('electron');
const { readFile, writeFile } = require('node:fs/promises');
const { join } = require('node:path');

app.setName('Jetping');
app.setAppUserModelId('app.jetping.companion');
const webRoot = app.isPackaged ? join(process.resourcesPath, 'web') : join(__dirname, '../public');
const iconPath = join(webRoot, 'assets', 'icon-512.png');
protocol.registerSchemesAsPrivileged([
  { scheme: 'jetping', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);
let home,
  overlay,
  tray,
  active = null,
  quitting = false,
  mouseWatch,
  rect,
  pass = true;
const alive = (w) => w && !w.isDestroyed();
const mime = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript',
  css: 'text/css',
  svg: 'image/svg+xml',
  png: 'image/png',
  webp: 'image/webp',
  woff2: 'font/woff2',
  webmanifest: 'application/manifest+json',
};
const policy =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; connect-src 'none'";

async function bundledAsset(req) {
  const url = new URL(req.url);
  const file = url.pathname.slice(1);
  const local = ['overlay.html', 'overlay.js'].includes(file);
  const valid =
    /^(index\.html|style\.css|manifest\.webmanifest|js\/[a-z]+\.js|assets\/[\w.-]+\.(?:png|svg|woff2|webp))$/.test(
      file,
    );
  if (url.host !== 'app' || req.method !== 'GET' || (!valid && !local))
    return new Response(null, { status: 404 });
  try {
    const content = await readFile(join(local ? __dirname : webRoot, file));
    return new Response(content, {
      headers: {
        'Content-Type': mime[file.split('.').pop()],
        'Content-Security-Policy': policy,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
function windowFor(name, options) {
  const w = new BrowserWindow({
    show: false,
    icon: iconPath,
    ...options,
    webPreferences: {
      preload: join(__dirname, name + '.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      backgroundThrottling: false,
    },
  });
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.on('will-navigate', (e) => e.preventDefault());
  w.webContents.on('will-attach-webview', (e) => e.preventDefault());
  if (process.platform !== 'darwin') w.removeMenu();
  return w;
}
function restore() {
  if (!alive(home)) return;
  if (home.isMinimized()) home.restore();
  home.show();
  home.focus();
}
function position() {
  if (!alive(overlay)) return;
  let area = screen.getPrimaryDisplay().workArea;
  try {
    area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  } catch {}
  const width = Math.min(502, area.width),
    height = Math.min(382, area.height);
  overlay.setBounds({ width, height, x: area.x + area.width - width, y: area.y + area.height - height });
}
// A transparent BrowserWindow still intercepts clicks. Only enable hits inside the reminder card.
function testPointer() {
  if (!alive(overlay)) return;
  let cursor;
  try {
    cursor = screen.getCursorScreenPoint();
  } catch {
    overlay.setIgnoreMouseEvents(false);
    return;
  }
  const bounds = overlay.getBounds();
  const x = cursor.x - bounds.x,
    y = cursor.y - bounds.y;
  const ignore = !rect || x < rect.x || y < rect.y || x > rect.x + rect.width || y > rect.y + rect.height;
  if (ignore !== pass) {
    pass = ignore;
    overlay.setIgnoreMouseEvents(pass);
  }
}
function show(msg) {
  if (!alive(overlay) || msg?.key === active?.key) return;
  active = msg;
  rect = null;
  if (msg) {
    position();
    overlay.showInactive();
    if (!mouseWatch) mouseWatch = setInterval(testPointer, 60);
  }
  overlay.webContents.send('jet:display', msg);
}
function hide() {
  if (active || !alive(overlay)) return;
  clearInterval(mouseWatch);
  mouseWatch = null;
  rect = null;
  overlay.hide();
}
function registerActions() {
  ipcMain.on('jet:present', (e, msg) => {
    if (e.sender !== home.webContents) return;
    if (
      msg !== null &&
      (typeof msg?.title !== 'string' || msg.title.length > 100 || typeof msg.key !== 'string')
    )
      return;
    show(msg);
  });
  ipcMain.on('jet:bounds', (e, r) => {
    if (e.sender !== overlay.webContents || !r) return;
    if ([r.x, r.y, r.width, r.height].every(Number.isFinite)) {
      rect = r;
      testPointer();
    }
  });
  ipcMain.on('jet:empty', (e) => {
    if (e.sender === overlay.webContents) hide();
  });
  ipcMain.on('jet:answer', (e, action, key) => {
    if (
      e.sender !== overlay.webContents ||
      !active ||
      active.key !== key ||
      !['snooze', 'done', 'dismiss'].includes(action)
    )
      return;
    home.webContents.send('jet:response', action, active);
  });
  ipcMain.handle('jet:save', async (e, raw) => {
    if (e.sender !== home.webContents || typeof raw !== 'string' || raw.length > 500000) return false;
    const { filePath, canceled } = await dialog.showSaveDialog(home, {
      title: 'Export reminders',
      defaultPath: 'jetping-reminders.json',
      filters: [{ name: 'Jetping data', extensions: ['json'] }],
    });
    if (canceled || !filePath) return false;
    try {
      await writeFile(filePath, raw, 'utf8');
      return true;
    } catch {
      dialog.showErrorBox('Export failed', 'Choose a writable folder and try again.');
      return false;
    }
  });
}
async function start() {
  protocol.handle('jetping', bundledAsset);
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  home = windowFor('home', {
    width: 1220,
    height: 880,
    minWidth: 350,
    minHeight: 545,
    backgroundColor: '#fbfaf7',
    title: 'Jetping',
  });
  overlay = windowFor('bridge', {
    width: 502,
    height: 382,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    hasShadow: false,
    fullscreenable: false,
    focusable: false,
  });
  overlay.setIgnoreMouseEvents(true);
  overlay.setAlwaysOnTop(true, 'floating');
  overlay.on('close', (e) => {
    if (!quitting) {
      e.preventDefault();
      if (active) home.webContents.send('jet:response', 'dismiss', active);
    }
  });
  screen.on('display-removed', position);
  screen.on('display-metrics-changed', position);
  registerActions();
  await overlay.loadURL('jetping://app/overlay.html');
  await home.loadURL('jetping://app/index.html');
  home.show();
  const menu = Menu.buildFromTemplate([
    { label: 'Show Jetping', click: restore },
    { type: 'separator' },
    { label: 'Quit Jetping', click: () => app.quit() },
  ]);
  try {
    tray = new Tray(nativeImage.createFromPath(iconPath).resize({ width: 20, height: 20 }));
    tray.setToolTip('Jetping reminders');
    tray.setContextMenu(menu);
    tray.on('click', restore);
  } catch {
    tray = null;
  }
  home.on('close', (e) => {
    if (quitting) return;
    if (!tray || process.platform === 'linux') {
      app.quit();
      return;
    }
    e.preventDefault();
    home.hide();
  });
  app.on('activate', restore);
  powerMonitor.on('resume', () => {
    if (alive(home)) home.webContents.send('jet:wake');
  });
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', restore);
  app.on('before-quit', () => {
    quitting = true;
    clearInterval(mouseWatch);
  });
  app
    .whenReady()
    .then(start)
    .catch((err) => {
      console.error(err);
      app.quit();
    });
}
