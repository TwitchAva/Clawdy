const { app, BrowserWindow, Tray, Menu, ipcMain, screen, nativeImage, dialog } = require('electron');
const path = require('path');
const { Walker } = require('./walker');
const { WinWatch } = require('./winwatch');

let uIOhook = null;
try { ({ uIOhook } = require('uiohook-napi')); }
catch (e) { console.error('uiohook-napi non disponibile, niente input globale:', e.message); }

const SIZES = { walk: { width: 120, height: 90 }, desk: { width: 240, height: 192 } };
const FEET = { x: 60, y: 84 }; // punto dei piedi dentro la finestra in modalità cammina

let win, tray, mode = 'walk', clickThrough = false;
const walker = new Walker();
const watcher = new WinWatch();
let lastActivity = Date.now(), lastTyping = 0, lastTick = Date.now();

function createWindow() {
  const wa = screen.getPrimaryDisplay().workArea;
  const size = SIZES[mode];
  win = new BrowserWindow({
    ...size,
    x: wa.x + wa.width - size.width - 20, y: wa.y + wa.height - size.height - 10,
    transparent: true, frame: false, resizable: false, hasShadow: false,
    alwaysOnTop: true, skipTaskbar: true, focusable: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.loadFile('index.html');
  win.webContents.on('did-finish-load', () => win.webContents.send('mode', mode));
  if (mode === 'walk') win.setIgnoreMouseEvents(true, { forward: true });
  else if (clickThrough) win.setIgnoreMouseEvents(true, { forward: true });
}

function setMode(m) {
  if (m === mode) return;
  mode = m;
  if (win && !win.isDestroyed()) win.destroy();
  createWindow();
  tray.setContextMenu(menu());
}

function menu() {
  return Menu.buildFromTemplate([
    { label: 'Cammina sul desktop', type: 'radio', checked: mode === 'walk', click: () => setMode('walk') },
    { label: 'Scrivania fissa', type: 'radio', checked: mode === 'desk', click: () => setMode('desk') },
    { type: 'separator' },
    { label: 'Click-through (solo scrivania)', type: 'checkbox', checked: clickThrough, enabled: mode === 'desk',
      click: (i) => { clickThrough = i.checked; win.setIgnoreMouseEvents(clickThrough, { forward: true }); } },
    { label: 'Controlla aggiornamenti', click: () => checkUpdates(true) },
    { label: `Versione ${app.getVersion()}`, enabled: false },
    { type: 'separator' },
    { label: 'Esci', role: 'quit' },
  ]);
}

// ---- finestre come piattaforme ----
function buildPlatforms(wa) {
  const floor = { id: 'floor', l: wa.x, r: wa.x + wa.width, top: wa.y + wa.height, bottom: 1e6 };
  const out = [floor];
  if (process.platform !== 'win32') return out;
  for (const w of watcher.rects) {
    const a = screen.screenToDipPoint({ x: w.l, y: w.t });
    const b = screen.screenToDipPoint({ x: w.r, y: w.b });
    const p = { id: w.id, l: a.x, r: b.x, top: a.y, bottom: b.y };
    const pw = p.r - p.l, ph = p.bottom - p.top;
    if (pw < 160 || ph < 60) continue;
    if (pw >= wa.width * 0.95 && ph >= wa.height * 0.9) continue; // finestre a schermo intero
    if (p.top < wa.y + 40 || p.top > wa.y + wa.height - 20) continue; // non raggiungibili / sotto il pavimento
    if (p.r < wa.x || p.l > wa.x + wa.width) continue;
    out.push(p);
  }
  return out;
}

function tick() {
  if (mode !== 'walk' || !win || win.isDestroyed()) return;
  const now = Date.now();
  const dt = Math.min(0.05, (now - lastTick) / 1000); lastTick = now;
  const wa = screen.getPrimaryDisplay().workArea;
  const r = walker.tick(dt, {
    wa: { x: wa.x, y: wa.y, w: wa.width, h: wa.height },
    platforms: buildPlatforms(wa),
    typing: now - lastTyping < 2500,
    asleep: now - lastActivity > 45000,
  });
  win.setPosition(Math.round(r.x - FEET.x), Math.round(r.y - FEET.y));
  win.webContents.send('pose', r);
}

// ---- input globale ----
function startHook() {
  if (!uIOhook) return;
  const send = (ev) => {
    lastActivity = Date.now();
    if (ev.t === 'key' || ev.t === 'click') lastTyping = lastActivity;
    if (win && !win.isDestroyed()) win.webContents.send('input', ev);
  };
  let lastMove = 0;
  uIOhook.on('keydown', () => send({ t: 'key' }));
  uIOhook.on('mousedown', (e) => send({ t: 'click', b: e.button }));
  uIOhook.on('wheel', (e) => send({ t: 'wheel', d: e.rotation }));
  uIOhook.on('mousemove', (e) => {
    const now = Date.now();
    if (now - lastMove < 33 || !win || win.isDestroyed()) return;
    lastMove = now;
    const b = win.getBounds();
    const scale = process.platform === 'win32' ? screen.getPrimaryDisplay().scaleFactor : 1;
    send({ t: 'move', dx: e.x / scale - (b.x + b.width / 2), dy: e.y / scale - (b.y + b.height / 2) });
  });
  uIOhook.start();
}

// ---- aggiornamenti automatici (GitHub Releases) ----
function checkUpdates(manual) {
  if (!app.isPackaged) { if (manual) dialog.showMessageBox({ message: 'Gli aggiornamenti funzionano solo nella versione installata.' }); return; }
  try {
    const { autoUpdater } = require('electron-updater');
    if (!checkUpdates.ready) {
      checkUpdates.ready = true;
      autoUpdater.on('update-downloaded', (info) => {
        dialog.showMessageBox({
          type: 'info', buttons: ['Riavvia ora', 'Più tardi'], defaultId: 0,
          message: `Clawdy ${info.version} è pronto.`, detail: 'Riavvia per aggiornare.',
        }).then((r) => { if (r.response === 0) autoUpdater.quitAndInstall(); });
      });
      autoUpdater.on('update-not-available', () => { if (checkUpdates.manual) dialog.showMessageBox({ message: 'Hai già l\'ultima versione.' }); });
      autoUpdater.on('error', (e) => { console.error('updater:', e); if (checkUpdates.manual) dialog.showMessageBox({ type: 'error', message: 'Controllo aggiornamenti non riuscito.', detail: String(e && e.message || e) }); });
    }
    checkUpdates.manual = !!manual;
    autoUpdater.checkForUpdates();
  } catch (e) { console.error('updater non disponibile:', e.message); }
}

if (!app.requestSingleInstanceLock()) app.quit();

app.whenReady().then(() => {
  createWindow();
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'assets', 'icon.png')).resize({ width: 16, height: 16 }));
  tray.setToolTip('Clawdy');
  tray.setContextMenu(menu());
  ipcMain.on('menu', () => menu().popup({ window: win }));
  watcher.start();
  startHook();
  setInterval(tick, 16);
  setTimeout(() => checkUpdates(false), 5000);
  setInterval(() => checkUpdates(false), 6 * 3600 * 1000);
});
app.on('will-quit', () => { try { uIOhook && uIOhook.stop(); } catch {} watcher.stop(); });
app.on('window-all-closed', (e) => { /* resta vivo: il cambio modalità ricrea la finestra */ });
