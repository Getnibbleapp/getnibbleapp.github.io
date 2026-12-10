// Nibble main process: the desktop buddy window, the panel window,
// file tools, clipboard history and reminders.
const { app, BrowserWindow, ipcMain, clipboard, Notification, Tray, Menu, nativeImage, nativeTheme, screen, shell } = require('electron');
const path = require('path');
const sharp = require('sharp');
const { Store } = require('./lib/store');
const images = require('./lib/images');
const pdfs = require('./lib/pdfs');
const ocr = require('./lib/ocr');
const background = require('./lib/background');
const license = require('./lib/license');
const config = require('./config');

const FREE_CLIPBOARD_LIMIT = 20;
const PRO_CLIPBOARD_LIMIT = 500;
const BUDDY_WIDTH = 270;
const BUDDY_MIN_HEIGHT = 136;
const BUDDY_MAX_HEIGHT = 640;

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

// The buddy window hugs its content: just the disc when idle, taller when
// the card is showing, so it never blocks clicks on the desktop behind it.
// Its position is remembered by its bottom edge, which stays put as it grows.
function clampToScreen(x, bottom, height) {
  const area = screen.getDisplayNearestPoint({ x, y: bottom }).workArea;
  const cx = Math.min(Math.max(x, area.x), area.x + area.width - BUDDY_WIDTH);
  const cb = Math.min(Math.max(bottom, area.y + height), area.y + area.height);
  return { x: cx, bottom: cb };
}

function createBuddy() {
  const area = screen.getPrimaryDisplay().workArea;
  const saved = store.get('buddyPos');
  const start = saved && Number.isFinite(saved.bottom)
    ? clampToScreen(saved.x, saved.bottom, BUDDY_MIN_HEIGHT)
    : { x: area.x + area.width - BUDDY_WIDTH - 24, bottom: area.y + area.height - 24 };
  buddy = new BrowserWindow({
    width: BUDDY_WIDTH, height: BUDDY_MIN_HEIGHT, x: start.x, y: start.bottom - BUDDY_MIN_HEIGHT,
    frame: false,
    // Virtual test screens cannot draw see-through windows.
    transparent: !process.env.NIBBLE_OPAQUE, backgroundColor: process.env.NIBBLE_OPAQUE ? '#5b6470' : undefined,
    resizable: false, hasShadow: false,
    alwaysOnTop: true, skipTaskbar: true, fullscreenable: false,
    webPreferences,
  });
  buddy.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  buddy.loadFile(rendererPath('buddy.html'));
  buddy.on('moved', () => {
    const b = buddy.getBounds();
    store.set('buddyPos', { x: b.x, bottom: b.y + b.height });
  });
}

ipcMain.on('buddy:size', (_e, wanted) => {
  if (!buddy || buddy.isDestroyed()) return;
  const height = Math.round(Math.min(BUDDY_MAX_HEIGHT, Math.max(BUDDY_MIN_HEIGHT, Number(wanted) || 0)));
  const b = buddy.getBounds();
  if (b.height === height) return;
  const pos = clampToScreen(b.x, b.y + b.height, height);
  buddy.setBounds({ x: pos.x, y: pos.bottom - height, width: BUDDY_WIDTH, height });
});

function openPanel(tab) {
  if (panel && !panel.isDestroyed()) {
    panel.show();
    panel.focus();
    if (tab) panel.webContents.send('panel:tab', tab);
    return;
  }
  togglePanel();
  if (tab) panel.webContents.once('did-finish-load', () => panel.webContents.send('panel:tab', tab));
}

function togglePanel() {
  if (panel && !panel.isDestroyed()) {
    if (panel.isVisible()) return panel.hide();
    return panel.show();
  }
  const [bx, by] = buddy.getPosition();
  const area = screen.getDisplayNearestPoint({ x: bx, y: by }).workArea;
  const width = 400, height = 640;
  panel = new BrowserWindow({
    width, height,
    x: Math.max(area.x, Math.min(bx - width + 40, area.x + area.width - width)),
    y: Math.max(area.y, by - height + 40),
    title: 'Nibble', resizable: false, minimizable: false, maximizable: false,
    autoHideMenuBar: true, show: false, webPreferences,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0e1116' : '#f7f4ee',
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
    canBuy: Boolean(config.CHECKOUT_URL && config.POLAR_ORG_ID),
    licenseHint: store.get('license') ? license.maskKey(store.get('license').key) : '',
  };
}

function recordFix(bytesSaved = 0) {
  const stats = store.get('stats');
  store.set('stats', { filesFixed: stats.filesFixed + 1, bytesSaved: stats.bytesSaved + Math.max(0, bytesSaved) });
  sendState();
}

// ---------- File tools ----------
// Free: convert or shrink one image at a time. Pro: whole batches, plus PDFs.
const PRO_ACTIONS = new Set(['topdf', 'merge', 'split', 'ocr', 'nobg']);

ipcMain.handle('buddy:drop', (_e, paths) => {
  const imgs = paths.filter(images.isImage);
  const docs = paths.filter(pdfs.isPdf);
  return {
    images: imgs,
    pdfs: docs,
    skipped: paths.length - imgs.length - docs.length,
    isPro: store.get('isPro'),
  };
});

async function runAction(action, files) {
  if (action === 'nobg') {
    const r = await background.removeBackground(files[0]);
    return [{ ok: true, ...r }];
  }
  if (action === 'ocr') {
    const text = await ocr.readText(files[0]);
    if (text) { lastClip = text; clipboard.writeText(text); }
    return [{ ok: true, out: files[0], text }];
  }
  if (action === 'topdf') return [{ ok: true, out: await pdfs.imagesToPdf(files), count: files.length }];
  if (action === 'merge') return [{ ok: true, out: await pdfs.merge(files), count: files.length }];
  if (action === 'split') {
    const r = await pdfs.split(files[0]);
    return [{ ok: true, out: r.pages[0], count: r.pages.length, folder: r.folder }];
  }
  const results = [];
  for (const file of files) {
    try {
      if (action === 'shrink') {
        const r = await images.shrink(file);
        if (!r.unchanged) recordFix(r.before - r.after);
        results.push({ ok: true, out: r.out, before: r.before, after: r.after, unchanged: !!r.unchanged });
      } else {
        results.push({ ok: true, out: await images.convert(file, action) });
        recordFix();
      }
    } catch (err) {
      results.push({ ok: false, file, error: String(err.message || err) });
    }
  }
  return results;
}

ipcMain.handle('buddy:act', async (_e, { action, files }) => {
  const isPro = store.get('isPro');
  if (PRO_ACTIONS.has(action) && !isPro) return [{ ok: false, pro: true, error: 'This is a Pro feature.' }];
  try {
    const results = await runAction(action, isPro ? files : files.slice(0, 1));
    if (PRO_ACTIONS.has(action)) recordFix();
    return results;
  } catch (err) {
    return [{ ok: false, error: String(err.message || err) }];
  }
});

ipcMain.on('show-in-folder', (_e, file) => shell.showItemInFolder(file));
ipcMain.on('buddy:click', () => togglePanel());
ipcMain.on('panel:open', (_e, tab) => openPanel(tab));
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

// ---------- Pro license (Polar) ----------
function setPro(lic) {
  store.set('license', lic);
  store.set('isPro', Boolean(lic));
  sendState();
}

ipcMain.handle('license:activate', async (_e, key) => {
  const r = await license.activate(key);
  if (!r.ok) return { ok: false, error: r.error };
  setPro(r.license);
  if (buddy && !buddy.isDestroyed()) buddy.webContents.send('buddy:say', 'Pro is on. Thank you!');
  return { ok: true };
});

ipcMain.handle('license:remove', async () => {
  const lic = store.get('license');
  if (lic) await license.deactivate(lic);
  setPro(null);
  return { ok: true };
});

ipcMain.on('license:buy', () => {
  if (config.CHECKOUT_URL) shell.openExternal(config.CHECKOUT_URL);
});

// Re-check the key now and then. Offline keeps Pro; only a refused key removes it.
async function recheckLicense() {
  const lic = store.get('license');
  if (!lic || !license.dueForCheck(lic)) return;
  const v = await license.validate(lic);
  if (v.state === 'valid') store.set('license', { ...lic, checkedAt: Date.now() });
  if (v.state === 'invalid') setPro(null);
}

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
  recheckLicense().catch(() => {});
  setInterval(() => recheckLicense().catch(() => {}), 6 * 3600 * 1000).unref?.();
});

app.on('second-instance', () => togglePanel());
app.on('before-quit', () => { if (store) store.flush(); ocr.shutdown(); background.shutdown(); });
app.on('window-all-closed', (e) => e.preventDefault());

module.exports = { publicState };
