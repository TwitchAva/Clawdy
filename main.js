const { app, BrowserWindow, Tray, Menu, ipcMain, screen, nativeImage } = require('electron');
const path = require('path');

let uIOhook = null;
try { ({ uIOhook } = require('uiohook-napi')); }
catch (e) { console.error('uiohook-napi non disponibile, niente input globale:', e.message); }

let win, tray;
let clickThrough = false;
const SIZE = { width: 240, height: 192 };

function createWindow() {
  const { workArea } = screen.getPrimaryDisplay();
  win = new BrowserWindow({
    ...SIZE,
    x: workArea.x + workArea.width - SIZE.width - 20,
    y: workArea.y + workArea.height - SIZE.height - 10,
    transparent: true, frame: false, resizable: false, hasShadow: false,
    alwaysOnTop: true, skipTaskbar: true, focusable: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.loadFile('index.html', { query: { demo: process.argv.includes('--demo') ? '1' : '' } });
}

function menu() {
  return Menu.buildFromTemplate([
    { label: 'Click-through (il mouse passa attraverso)', type: 'checkbox', checked: clickThrough,
      click: (i) => { clickThrough = i.checked; win.setIgnoreMouseEvents(clickThrough, { forward: true }); } },
    { label: 'Reset posizione', click: () => {
        const { workArea } = screen.getPrimaryDisplay();
        win.setPosition(workArea.x + workArea.width - SIZE.width - 20, workArea.y + workArea.height - SIZE.height - 10);
    } },
    { type: 'separator' },
    { label: 'Esci', role: 'quit' },
  ]);
}

function startHook() {
  if (!uIOhook) return;
  const send = (ev) => { if (win && !win.isDestroyed()) win.webContents.send('input', ev); };
  let lastMove = 0;
  uIOhook.on('keydown', () => send({ t: 'key' }));
  uIOhook.on('mousedown', (e) => send({ t: 'click', b: e.button }));
  uIOhook.on('wheel', (e) => send({ t: 'wheel', d: e.rotation }));
  uIOhook.on('mousemove', (e) => {
    const now = Date.now();
    if (now - lastMove < 33) return;
    lastMove = now;
    const b = win.getBounds();
    const scale = process.platform === 'win32' ? screen.getPrimaryDisplay().scaleFactor : 1;
    const dx = e.x / scale - (b.x + b.width / 2);
    const dy = e.y / scale - (b.y + b.height / 2);
    send({ t: 'move', dx, dy });
  });
  uIOhook.start();
}

app.whenReady().then(() => {
  createWindow();
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'assets', 'icon.png')));
  tray.setToolTip('Clawdy');
  tray.setContextMenu(menu());
  ipcMain.on('menu', () => menu().popup({ window: win }));
  startHook();
});
app.on('will-quit', () => { try { uIOhook && uIOhook.stop(); } catch {} });
app.on('window-all-closed', () => app.quit());
