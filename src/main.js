// Nibble main process: the desktop buddy window, the panel window,
// file tools, clipboard history and reminders.
const { app, BrowserWindow, ipcMain, clipboard, Notification, Tray, Menu, nativeImage, screen, shell } = require('electron');
const path = require('path');
const sharp = require('sharp');
const { Store } = require('./lib/store');
const images = require('./lib/images');

const FREE_CLIPBOARD_LIMIT = 20;
const PRO_CLIPBOARD_LIMIT = 500;
const BUDDY_SIZE = { width: 250, height: 320 };

let store, buddy, panel, tray;

if (!app.requestSingleInstanceLock()) app.quit();

function rendererPath(file) {
  return path.join(__dirname, 'renderer', file);
}

const webPreferences = {
  preload: path.join(__dirname, 'preload.js'),
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: false,
};

function createBuddy() {
  const area = screen.getPrimaryDisplay().workArea;
  const pos = store.get('buddyPos') || {
    x: area.x + area.width - BUDDY_SIZE.width - 24,
    y: area.y + area.height - BUDDY_SIZE.height - 24,
  };
  buddy = new BrowserWindow({
    ...BUDDY_SIZE, ...pos,
    frame: false,
    // Virtual test screens cannot draw see-through windows.
    transparent: !process.env.NIBBLE_OPAQUE, backgroundColor: process.env.NIBBLE_OPAQUE ? '#dfe7ec' : undefined, resizable: false, hasShadow: false,
    alwaysOnTop: true, skipTaskbar: true, fullscreenable: false,
    webPreferences,
  });
  buddy.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  buddy.loadFile(rendererPath('buddy.html'));
  buddy.on('moved', () => {
    const [x, y] = buddy.getPosition();
    store.set('buddyPos', { x, y });
  });
}

function togglePanel() {
  if (panel && !panel.isDestroyed()) {
    if (panel.isVisible()) return panel.hide();
    return panel.show();
  }
  const [bx, by] = buddy.getPosition();
  const area = screen.getDisplayNearestPoint({ x: bx, y: by }).workArea;
  const width = 380, height = 520;
  panel = new BrowserWindow({
    width, height,
    x: Math.max(area.x, Math.min(bx - width + 40, area.x + area.width - width)),
    y: Math.max(area.y, by - height + 40),
    title: 'Nibble', resizable: false, minimizable: false, maximizable: false,
    autoHideMenuBar: true, show: false, webPreferences,
  });
  panel.loadFile(rendererPath('panel.html'));
  panel.once('ready-to-show', () => panel.show());
}

function say(text) {
  if (buddy && !buddy.isDestroyed()) buddy.webContents.send('buddy:say', text);
}

function sendState() {
  if (panel && !panel.isDestroyed()) panel.webContents.send('panel:state', publicState());
}

function publicState() {
  return {
    isPro: store.get('isPro'),
    clipboard: store.get('clipboard'),
    clipboardLimit: store.get('isPro') ? PRO_CLIPBOARD_LIMIT : FREE_CLIPBOARD_LIMIT,
    reminders: store.get('reminders'),
    stats: store.get('stats'),
    platform: process.platform,
  };
}

function recordFix(bytesSaved = 0) {
  const stats = store.get('stats');
  store.set('stats', { filesFixed: stats.filesFixed + 1, bytesSaved: stats.bytesSaved + Math.max(0, bytesSaved) });
  sendState();
}

// ---------- File tools ----------
ipcMain.handle('buddy:drop', (_e, paths) => {
  const imgs = paths.filter(images.isImage);
  const limited = !store.get('isPro') && imgs.length > 1;
  return {
    files: limited ? imgs.slice(0, 1) : imgs,
    total: imgs.length,
    skipped: paths.length - imgs.length,
    limited,
  };
});

ipcMain.handle('buddy:act', async (_e, { action, files }) => {
  const allowed = store.get('isPro') ? files : files.slice(0, 1);
  const results = [];
  for (const file of allowed) {
    try {
      if (action === 'shrink') {
        const r = await images.shrink(file);
        if (!r.unchanged) recordFix(r.before - r.after);
        results.push({ ok: true, out: r.out, before: r.before, after: r.after, unchanged: !!r.unchanged });
      } else {
        const out = await images.convert(file, action);
        recordFix();
        results.push({ ok: true, out });
      }
    } catch (err) {
      results.push({ ok: false, file, error: String(err.message || err) });
    }
  }
  return results;
});

ipcMain.on('show-in-folder', (_e, file) => shell.showItemInFolder(file));
ipcMain.on('buddy:click', () => togglePanel());
ipcMain.on('buddy:move', (_e, { dx, dy }) => {
  const [x, y] = buddy.getPosition();
  buddy.setPosition(Math.round(x + dx), Math.round(y + dy));
});

// ---------- Clipboard history ----------
let lastClip = '';
function watchClipboard() {
  lastClip = clipboard.readText();
  setInterval(() => {
    const text = clipboard.readText();
    if (!text || text === lastClip || !text.trim()) return;
    lastClip = text;
    const limit = store.get('isPro') ? PRO_CLIPBOARD_LIMIT : FREE_CLIPBOARD_LIMIT;
    const list = [{ text: text.slice(0, 20000), at: Date.now() }, ...store.get('clipboard').filter((c) => c.text !== text)];
    store.set('clipboard', list.slice(0, limit));
    sendState();
  }, 1000);
}

ipcMain.on('clipboard:copy', (_e, text) => {
  lastClip = text;
  clipboard.writeText(text);
  say('Copied!');
});
ipcMain.on('clipboard:clear', () => { store.set('clipboard', []); sendState(); });

// ---------- Reminders ----------
const lastReminder = { break: Date.now(), water: Date.now() };
function remind(kind, text) {
  lastReminder[kind] = Date.now();
  say(text);
  if (Notification.isSupported()) new Notification({ title: 'Nibble', body: text, silent: true }).show();
}
function watchReminders() {
  setInterval(() => {
    const r = store.get('reminders');
    const now = Date.now();
    if (r.breakOn && now - lastReminder.break >= r.breakMins * 60000) remind('break', 'Time for a stretch break!');
    if (r.waterOn && now - lastReminder.water >= r.waterMins * 60000) remind('water', 'Have a sip of water.');
  }, 30000);
}
ipcMain.on('reminders:set', (_e, r) => {
  const clean = {
    breakOn: !!r.breakOn, waterOn: !!r.waterOn,
    breakMins: Math.min(240, Math.max(5, Number(r.breakMins) || 50)),
    waterMins: Math.min(240, Math.max(5, Number(r.waterMins) || 90)),
  };
  store.set('reminders', clean);
  lastReminder.break = lastReminder.water = Date.now();
  sendState();
});

ipcMain.handle('panel:get-state', () => publicState());

// ---------- Tray ----------
async function createTray() {
  const fs = require('fs');
  const svg = fs.readFileSync(rendererPath('icon.svg'));
  const png = await sharp(svg).resize(32, 32).png().toBuffer();
  tray = new Tray(nativeImage.createFromBuffer(png, { scaleFactor: 2 }));
  tray.setToolTip('Nibble');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Nibble', click: () => togglePanel() },
    { label: 'Show or hide buddy', click: () => (buddy.isVisible() ? buddy.hide() : buddy.show()) },
    { type: 'separator' },
    { label: 'Quit Nibble', role: 'quit' },
  ]));
}

app.whenReady().then(async () => {
  store = new Store(app.getPath('userData'));
  if (process.platform === 'darwin' && app.dock) app.dock.hide();
  createBuddy();
  if (!process.env.NIBBLE_NO_TRAY) await createTray().catch((err) => console.error('Tray unavailable:', err.message));
  if (!process.env.NIBBLE_NO_CLIP) watchClipboard();
  watchReminders();
});

app.on('second-instance', () => togglePanel());
app.on('before-quit', () => store && store.flush());
app.on('window-all-closed', (e) => e.preventDefault());

module.exports = { publicState };
