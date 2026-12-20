const { app, BrowserWindow, Tray, Menu, ipcMain, screen, nativeImage, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { Walker } = require('./walker');
const { Brain } = require('./brain');
const { WinWatch } = require('./winwatch');
const { MediaWatch } = require('./media');
const { NotifyWatch } = require('./notify');

let uIOhook = null;
try { ({ uIOhook } = require('uiohook-napi')); }
catch (e) { console.error('uiohook-napi non disponibile, niente input globale:', e.message); }

const SIZES = { walk: { width: 220, height: 140 }, desk: { width: 240, height: 192 } };
const FEET = { x: 110, y: 134 }; // piedi dentro la finestra in modalità cammina
const DEFAULTS = { area: 'walk', windows: true, multi: true, chat: 'normal', dance: true, sleep: true, notify: true, activities: true, tray: true, autostart: true,
  playful: true, toastJump: true, toastKnock: true, startKnock: true, follow: true, letters: true };

let settings = { ...DEFAULTS };
let win, tray, settingsWin;
let modeNow = null, ignoring = null, drag = null;
const smooth = new Map();
let tickDt = 0.016;
let lastActivity = Date.now(), lastTyping = 0, lastTick = Date.now(), petUntil = 0, wasFalling = false;
let music = { playing: false, title: '', artist: '' }, musicSince = 0, overSprite = false, lastFg = '', lastState = 'fall';
const walker = new Walker();
const watcher = new WinWatch();
let lastMediaAt = 0;
const media = new MediaWatch((m) => {
  lastMediaAt = Date.now();
  if (m.playing && !music.playing) musicSince = Date.now();
  music = m; brain.event('music', m); sendMusic();
  logErr('media', { app: m.app, type: m.type, kind: m.kind, hasAlbum: m.hasAlbum, playing: m.playing });   // per capire i casi dubbi (senza titoli né artisti)
}, () => watcher.titles);
let toastRect = null;           // posizione del popup della notifica (pixel fisici), se c'è
let toastCallUntil = 0;
let toastAt = 0, toastHit = false, lastFlyout = null;
const sdip = (x, y) => screen.screenToDipPoint({ x, y });
// il corpo di Clawdy tocca il rettangolo (pixel fisici)? -> in DIP
function bodyHits(rect, pose) {
  if (!rect || !pose) return false;
  const a = sdip(rect[0], rect[1]), b = sdip(rect[2], rect[3]);
  if (!a || !b || !finite(a.x, a.y, b.x, b.y)) return false;
  return pose.x + 45 > a.x && pose.x - 45 < b.x && pose.y > a.y - 10 && pose.y - 45 < b.y + 10;
}
let lastPose = null;
let lastNotifyEvt = 0, wasToast = false, toastLogged = 0;
function toastAppeared(rect) {
  if (rect && Date.now() - toastAt < 2500 && toastRect) { toastRect = rect; return; }   // già visto (da un'altra fonte)
  toastRect = rect; toastAt = Date.now(); toastHit = false;
  if (settings.toastJump && Math.random() < 0.7) toastCallUntil = Date.now() + 5500;   // non sempre: a volte lo ignora
}
const notifier = new NotifyWatch((e) => {
  if (!settings.notify) return;
  lastNotifyEvt = Date.now();
  if (e.t === 'app') brain.event('notify', { text: e.text || '' });
  else if (e.t === 'toast') { brain.event('notify', { text: e.text || '' }); toastAppeared(e.rect); }
  else if (e.t === 'rect') { if (!watcher.toast) toastRect = e.rect; }
  else if (e.t === 'gone') { if (!watcher.toast) { toastRect = null; toastCallUntil = 0; } }
});
// rilevamento del popup direttamente dalle finestre di Windows (più affidabile di UI Automation)
// Windows 11 non espone il popup come finestra leggibile, ma quando appare crea una finestrella invisibile di "ShellHost":
// è il segnale. La posizione del popup è quella standard (in basso a destra sul monitor principale), con la sua animazione di entrata e uscita.
let synthStart = 0, hadXaml = false;
function synthToast() {
  const has = /DesktopWindowXamlSource|NotificationHost/.test(watcher.diag || '');
  const now = Date.now();
  if (has && !hadXaml && now - synthStart > 6500 && now - lastMediaAt > 2500) {   // la finestrella compare anche a ogni cambio di brano: quello non è una notifica
    synthStart = now; if (toastLogged < 8) logErr('toast-signal', { diag: (watcher.diag || '').slice(0, 200) }); }
  hadXaml = has;
  const t = (now - synthStart) / 1000;
  if (!synthStart || t > 5.9) return null;
  const wa = screen.getPrimaryDisplay().workArea, w = 364, h = 110;
  const ease = (x) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
  const off = t < 0.35 ? (1 - ease(t / 0.35)) * (w + 12) : t > 5.1 ? ease((t - 5.1) / 0.4) * (w + 12) : 0;
  const l = wa.x + wa.width - w - 12 + off, tp = wa.y + wa.height - h - 12;
  const a = screen.dipToScreenPoint({ x: l, y: tp }), b = screen.dipToScreenPoint({ x: l + w, y: tp + h });
  return a && b && finite(a.x, a.y, b.x, b.y) ? [Math.round(a.x), Math.round(a.y), Math.round(b.x), Math.round(b.y)] : null;
}
let lastDiag = '', diagLogged = 0;
const NOISE = /^(Shell_|tooltips|TaskList|NotifyIcon|SysShadow|IME|MSCTF|Progman|WorkerW)/i;
const popFirst = new Map();     // finestra -> quando l'abbiamo vista la prima volta
const bootAt = Date.now();
let popLogged = 0, popSeen = new Set();
// popup di notifica di qualsiasi app: una finestra piccola che compare (dopo l'avvio) nell'angolo in basso a destra di uno schermo e dura poco
const newWinSeen = new Set(); let newWinLogged = 0, prevIds = new Set();
function logNewWindows() {
  const now = Date.now(), ids = new Set((watcher.pops || []).map((p) => p.id));
  if (now - bootAt >= 5000) {
    for (const p of watcher.pops || []) {
      if (prevIds.has(p.id)) continue;
      const k = p.cls + '|' + p.proc;
      if (!newWinSeen.has(k) && newWinLogged++ < 60) { newWinSeen.add(k); logErr('new-window', { cls: p.cls, proc: p.proc, ex: p.ex, rect: [p.l, p.t, p.r, p.b] }); }
    }
  }
  prevIds = ids;
}
function popCandidate() {
  logNewWindows();
  const pops = watcher.pops || [], now = Date.now(), alive = new Set();
  let found = null;
  for (const d of screen.getAllDisplays()) {
    const br = screen.dipToScreenPoint({ x: d.workArea.x + d.workArea.width, y: d.workArea.y + d.workArea.height });
    if (!br || !finite(br.x, br.y)) continue;
    for (const p of pops) {
      if (!finite(p.l, p.t, p.r, p.b) || NOISE.test(p.cls)) continue;
      if (!(p.r >= br.x - 90 && p.r <= br.x + 700 && p.b <= br.y + 60 && p.b >= br.y - 320 && p.l >= br.x - 1100)) continue;
      alive.add(p.id);
      if (!popFirst.has(p.id)) popFirst.set(p.id, now);
      const age = now - popFirst.get(p.id);
      if (now - bootAt < 4000 || age > 20000) continue;           // c'era già prima di noi, o ci sta da troppo: non è un popup
      if (!popSeen.has(p.cls + '|' + p.proc) && popLogged++ < 12) { popSeen.add(p.cls + '|' + p.proc); logErr('popup-candidate', { cls: p.cls, proc: p.proc, ex: p.ex, rect: [p.l, p.t, p.r, p.b] }); }
      if (!found) found = [p.l, p.t, p.r, p.b];
    }
  }
  for (const id of [...popFirst.keys()]) if (!alive.has(id)) popFirst.delete(id);
  return found;
}
function pollToast() {
  if (!settings.notify) return;
  if (watcher.diag !== lastDiag) { lastDiag = watcher.diag; if (lastDiag && diagLogged++ < 40) logErr('shell-windows', { w: lastDiag.slice(0, 700) }); }
  const wt = watcher.toast || popCandidate() || synthToast();
  if (wt) {
    if (!wasToast) {
      toastAppeared(wt);
      if (toastLogged++ < 5) logErr('toast-detected', { rect: wt, info: watcher.toastInfo });   // solo classe/processo/titolo della finestra di sistema, mai il testo
      const t0 = Date.now();
      setTimeout(() => { if (lastNotifyEvt < t0 - 100) brain.event('notify', { text: '' }); }, 1500);   // nessun nome app dall'elenco di Windows: commento generico
    } else toastRect = wt;
  } else if (wasToast) { toastRect = null; toastCallUntil = 0; }
  wasToast = !!wt;
}
const brain = new Brain(
  (text, emote) => { send('say', { text, ms: 2200 + text.length * 55 }); if (emote) send('emote', emote); },
  (emote) => send('emote', emote),
);

const mode = () => (settings.area === 'desk' ? 'desk' : 'walk');
const send = (ch, v) => { if (win && !win.isDestroyed()) win.webContents.send(ch, v); };
const sendMusic = () => send('music', music.playing && settings.dance);

// ---- log degli errori (per capire i problemi senza finestre di errore) ----
function logErr(what, extra) {   // (v. anche l'avvio: riga 'start' con la versione)
  try {
    fs.appendFileSync(path.join(app.getPath('userData'), 'clawdy-errors.log'), `${new Date().toISOString()} ${what} ${extra ? JSON.stringify(extra) : ''}\n`);
  } catch {}
}
process.on('uncaughtException', (e) => logErr('uncaughtException', { message: e && e.message, stack: e && e.stack }));
process.on('unhandledRejection', (e) => logErr('unhandledRejection', { message: e && e.message }));
const finite = (...v) => v.every(Number.isFinite);

// ---- impostazioni ----
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
function loadSettings() {
  try {
    const j = JSON.parse(fs.readFileSync(settingsFile(), 'utf8'));
    if (j.area === 'screen') { j.area = 'walk'; j.windows = true; }       // vecchie impostazioni
    else if (j.area === 'floor') { j.area = 'walk'; j.windows = false; }
    settings = { ...DEFAULTS, ...j };
  } catch {}
}
function saveSettings() { try { fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2)); } catch {} }
function setSetting(k, v) {
  if (!(k in DEFAULTS)) return;
  const before = mode();
  settings[k] = v; saveSettings();
  brain.setChat(settings.chat);
  if (k === 'letters') send('flags', { letters: !!settings.letters });
  if (k === 'tray') applyTray();
  if (k === 'autostart') applyAutostart();
  if (mode() !== before) createWindow();
  sendMusic();
}

// ---- avvio automatico all'accensione del PC (solo nell'app installata) ----
function applyAutostart() {
  if (!app.isPackaged) return;
  try { app.setLoginItemSettings({ openAtLogin: !!settings.autostart, path: process.execPath }); } catch (e) { logErr('autostart', { message: e.message }); }
}

// ---- icona nella tray (vicino all'orologio), attivabile dalle impostazioni ----
function applyTray() {
  if (settings.tray && !tray) {
    tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'assets', 'icon.png')).resize({ width: 16, height: 16 }));
    tray.setToolTip('Clawdy');
    tray.setContextMenu(menu());
    tray.on('double-click', openSettings);
  } else if (!settings.tray && tray) {
    tray.destroy(); tray = null;
  }
}

// ---- finestra ----
function createWindow() {
  if (win && !win.isDestroyed()) win.destroy();
  modeNow = mode(); ignoring = null; drag = null;
  const wa = screen.getPrimaryDisplay().workArea, size = SIZES[modeNow];
  win = new BrowserWindow({
    ...size, x: wa.x + wa.width - size.width - 20, y: wa.y + wa.height - size.height - 10,
    transparent: true, frame: false, resizable: false, hasShadow: false,
    alwaysOnTop: true, skipTaskbar: true, focusable: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.loadFile('index.html');
  win.webContents.on('did-finish-load', () => { send('mode', modeNow); send('flags', { letters: !!settings.letters }); sendMusic(); if (upd.available) send('update', true); });
  if (modeNow === 'walk') { win.setIgnoreMouseEvents(true, { forward: true }); ignoring = true; }
}

function openSettings() {
  if (settingsWin && !settingsWin.isDestroyed()) { settingsWin.focus(); return; }
  settingsWin = new BrowserWindow({
    width: 380, height: 880, title: 'Clawdy Settings', autoHideMenuBar: true, resizable: false, minimizable: false, maximizable: false,
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true },
  });
  settingsWin.setMenu(null);
  settingsWin.loadFile('settings.html');
}

const menu = () => Menu.buildFromTemplate([
  { label: 'Settings…', click: openSettings },
  { type: 'separator' },
  { label: 'Quit', click: () => app.quit() },
]);

// ---- piattaforme: pavimenti (schermi) + finestre ----
// Le posizioni delle finestre arrivano a scatti: le ammorbidisco per un movimento fluido.
function smoothRect(t) {
  const s = smooth.get(t.id);
  if (!s) { smooth.set(t.id, { ...t }); return { ...t }; }
  const k = 1 - Math.exp(-tickDt * 25);
  for (const f of ['l', 'r', 'top', 'bottom']) { s[f] += (t[f] - s[f]) * k; if (Math.abs(t[f] - s[f]) < 0.3) s[f] = t[f]; }
  return { ...s };
}
function world() {
  const all = screen.getAllDisplays(), primary = screen.getPrimaryDisplay();
  const ds = settings.multi ? all : [primary];
  const platforms = ds.map((d) => ({ id: 'floor:' + d.id, floor: true, l: d.workArea.x, r: d.workArea.x + d.workArea.width, top: d.workArea.y + d.workArea.height, bottom: 1e6 }));
  const x0 = Math.min(...ds.map((d) => d.workArea.x)), y0 = Math.min(...ds.map((d) => d.workArea.y));
  const x1 = Math.max(...ds.map((d) => d.workArea.x + d.workArea.width)), y1 = Math.max(...ds.map((d) => d.workArea.y + d.workArea.height));
  const bounds = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  const spawn = { x: primary.workArea.x + primary.workArea.width - 150, y: primary.workArea.y };
  const seen = new Set();
  if (settings.area === 'walk' && settings.windows && process.platform === 'win32') {
    for (const w of watcher.rects) {
      const a = screen.screenToDipPoint({ x: w.l, y: w.t }), b = screen.screenToDipPoint({ x: w.r, y: w.b });
      if (!a || !b || !finite(a.x, a.y, b.x, b.y)) continue;
      const p = smoothRect({ id: w.id, l: a.x, r: b.x, top: a.y, bottom: b.y }); seen.add(w.id);
      const d = ds.find((d) => (p.l + p.r) / 2 >= d.bounds.x && (p.l + p.r) / 2 < d.bounds.x + d.bounds.width);
      if (!d) continue;
      const wa = d.workArea, pw = p.r - p.l, ph = p.bottom - p.top;
      if (pw < 160 || ph < 60) continue;
      if (pw >= wa.width * 0.95 && ph >= wa.height * 0.9) continue;
      if (p.top < wa.y + 40 || p.top > wa.y + wa.height - 20) continue;
      platforms.push(p);
    }
  }
  if (toastRect && settings.toastJump && mode() === 'walk' && settings.windows && process.platform === 'win32') {   // il popup della notifica: una piattaforma
    const a = screen.screenToDipPoint({ x: toastRect[0], y: toastRect[1] }), b = screen.screenToDipPoint({ x: toastRect[2], y: toastRect[3] });
    if (a && b && finite(a.x, a.y, b.x, b.y) && b.x - a.x >= 150 && b.y - a.y >= 40) platforms.push({ id: 'toast', toast: true, l: a.x, r: b.x, top: a.y, bottom: b.y });
  }
  for (const id of [...smooth.keys()]) if (!seen.has(id)) smooth.delete(id);
  return { platforms, bounds, spawn, ds };
}

function tick() {
  try { tickInner(); } catch (e) { logErr('tick', { message: e && e.message, stack: e && e.stack }); }
}
function tickInner() {
  if (!win || win.isDestroyed()) return;
  const now = Date.now();
  const dt = Math.min(0.05, (now - lastTick) / 1000); lastTick = now; tickDt = dt;
  brain.t += 0; // il tempo del cervello avanza nel suo tick
  if (modeNow !== 'walk') { brain.tick(dt, { state: 'bongo', dancing: false }); return; }

  pollToast();
  const wd = world();
  const cur = screen.getCursorScreenPoint();
  if (drag) {
    const p = { x: cur.x - drag.ox, y: cur.y - drag.oy, t: now };
    if (Math.hypot(cur.x - drag.sx, cur.y - drag.sy) > 6) drag.moved = true;
    if (drag.moved && !drag.told) { drag.told = true; brain.event('held'); }
    if (drag.moved) { walker.hold(p.x, p.y); drag.samples.push(p); drag.samples = drag.samples.filter((s) => now - s.t < 120); }
  }
  const idleMs = now - lastActivity;
  const listening = music.playing && settings.dance;
  const dancing = listening && ((now - musicSince) / 1000) % 28 < 13;   // 13 s di ballo, poi passeggia con le cuffie
  const r = walker.tick(dt, {
    bounds: wd.bounds, spawn: wd.spawn, platforms: wd.platforms,
    typing: now - lastTyping < 2500, petting: now < petUntil, dancing,
    goal: Date.now() < toastCallUntil ? 'toast' : null, playful: settings.playful && settings.windows, follow: settings.follow,
    bored: idleMs > 10000 && !listening, activities: settings.activities, cursor: { x: cur.x, y: cur.y },
    asleep: settings.sleep && !listening && idleMs > 20000,
  });
  if (!finite(r.x, r.y)) { logErr('posa non valida', { r, platforms: wd.platforms.length }); walker.started = false; return; }
  if (Math.abs(r.x) > 1e5 || Math.abs(r.y) > 1e5) { logErr('posa fuori schermo', { x: r.x, y: r.y }); walker.started = false; return; }
  const px = (Math.round(r.x - FEET.x) | 0), py = (Math.round(r.y - FEET.y) | 0);   // | 0: intero vero (Math.round può dare -0, che Electron rifiuta)
  try { win.setPosition(px, py); } catch (e) { logErr('setPosition', { px, py, rx: String(r.x), ry: String(r.y), msg: e.message, v: app.getVersion() }); }

  // bolla: la tiene dentro lo schermo
  const d = screen.getDisplayNearestPoint({ x: r.x, y: r.y }).bounds;
  let shift = 0;
  if (r.x - 110 < d.x) shift = d.x - (r.x - 110); else if (r.x + 110 > d.x + d.width) shift = d.x + d.width - (r.x + 110);
  send('pose', { ...r, shift: Math.max(-80, Math.min(80, shift)) });

  // il mouse "vede" Clawdy solo quando gli è sopra (altrimenti i click passano al desktop)
  const over = drag || (Math.abs(cur.x - r.x) < 42 && cur.y > r.y - 52 && cur.y < r.y + 6);
  overSprite = !!over;
  if (!!over === !!ignoring) { win.setIgnoreMouseEvents(!over, { forward: true }); ignoring = !over; }

  lastPose = r;
  // la notifica entra da destra: se Clawdy è sul suo cammino lo colpisce e lo spinge via a sinistra
  if (toastRect && now - toastAt < 6500 && now - (global.__lastTrace || 0) > 700) {   // traccia per capire cosa succede durante una notifica (solo numeri)
    global.__lastTrace = now;
    const pl = wd.platforms.find((q) => q.id === 'toast');
    logErr('toast-trace', { t: now - toastAt, me: [Math.round(r.x), Math.round(r.y)], st: r.state, onToast: !!r.onToast, goal: now < toastCallUntil, plat: pl ? [Math.round(pl.l), Math.round(pl.top), Math.round(pl.r), Math.round(pl.bottom)] : null, hit: toastHit });
  }
  if (settings.toastKnock && toastRect && !toastHit && now - toastAt < 2000 && !drag && bodyHits(toastRect, r)) {
    toastHit = true; toastCallUntil = 0; walker.knock(-1, 600); brain.event('knocked', { by: 'toast' });
  }
  // il menu Start (o ricerca) si apre e lo spara via, lontano dal centro del menu
  const fl = watcher.flyout;
  if (settings.startKnock && fl && !lastFlyout && fl[2] - fl[0] >= 300 && fl[3] - fl[1] >= 300 && !drag && bodyHits(fl, r)) {
    const a = sdip(fl[0], fl[1]), b = sdip(fl[2], fl[3]);
    walker.knock(r.x < (a.x + b.x) / 2 ? -1 : 1, 1350, 250 + Math.random() * 300);   // il menu sale dal basso: soprattutto in alto, un po' di lato
    brain.event('knocked', { by: 'start' });
  }
  lastFlyout = fl;
  if (r.toastFall) brain.event('toastFall');
  if (r.landed && r.onToast) brain.event('toastLand');
  if (r.actStart) brain.event('activity', { name: r.actStart });
  if (r.actEnd) brain.event('activityEnd', r.actEnd);
  if (r.jumped && r.activity === 'skate') brain.event('ollie');
  if (idleMs > 12000 && r.state === 'idle' && !listening) brain.event('bored');
  if (r.landed) brain.event('landed', { impact: r.impact, onWindow: r.onWindow });
  if (r.state === 'fall' && !wasFalling && r.vy > 700) brain.event('falling');
  wasFalling = r.state === 'fall';
  lastState = r.state;
  brain.tick(dt, { state: r.state, dancing });
  if (watcher.fg !== lastFg) { lastFg = watcher.fg; if (lastFg) brain.event('fg', { title: lastFg }); }
}

// ---- input globale ----
function startHook() {
  if (!uIOhook) return;
  const touch = (ev) => {
    const was = lastState === 'sleep';
    lastActivity = Date.now();
    if (was) brain.event('wake');
    if (ev.t === 'click' && (overSprite || drag)) return;      // i click su Clawdy sono per lui, non per la tastiera
    if (ev.t === 'key') lastTyping = lastActivity;               // solo la scrittura lo ferma e fa uscire la tastiera
    if (ev.t === 'key' || ev.t === 'click') brain.event(ev.t);
    send('input', ev);
  };
  let lastMove = 0;
  uIOhook.on('keydown', () => touch({ t: 'key' }));
  uIOhook.on('mousedown', (e) => touch({ t: 'click', b: e.button }));
  uIOhook.on('mouseup', () => {
    if (!drag) return;
    const d = drag; drag = null;
    if (!d.moved && upd.available && !upd.downloading) { startUpdate(); return; } // click con aggiornamento pronto: lo installa
    if (!d.moved) { // click senza trascinare: salto e animazione
      walker.poke();
      const e = ['spin', 'flip', 'cheer', 'wave', 'bounce3', 'surprise'][Math.floor(Math.random() * 6)];
      brain.event('poked', { emote: e });
    } else {
      const s = d.samples;
      let vx = 0, vy = 0;
      if (s.length > 1) { const a = s[0], z = s[s.length - 1], t = Math.max(0.03, (z.t - a.t) / 1000); vx = (z.x - a.x) / t; vy = (z.y - a.y) / t; }
      walker.release(vx, vy);
    }
  });
  uIOhook.on('wheel', (e) => touch({ t: 'wheel', d: e.rotation }));
  uIOhook.on('mousemove', (e) => {
    const now = Date.now();
    if (now - lastMove < 33 || !win || win.isDestroyed()) return;
    lastMove = now;
    const b = win.getBounds();
    const scale = process.platform === 'win32' ? screen.getPrimaryDisplay().scaleFactor : 1;
    touch({ t: 'move', dx: e.x / scale - (b.x + b.width / 2), dy: e.y / scale - (b.y + b.height / 2) });
  });
  uIOhook.start();
}

// ---- aggiornamenti automatici (GitHub Releases): Clawdy lo annuncia, un click lo installa ----
const upd = { available: false, version: '', downloading: false };
let updater = null, lastManual = false;
function announceUpdate() {
  const hint = modeNow === 'walk' ? 'Click me to update!' : 'Open Settings to update!';
  send('say', { text: `A new version is ready! ${hint}`, ms: 9000 });
  send('emote', 'wave'); send('update', true);
}
function startUpdate() {
  if (!updater || upd.downloading || !upd.available) return;
  upd.downloading = true;
  send('say', { text: 'Downloading my update… hold tight!', ms: 8000 }); send('emote', 'cheer');
  updater.downloadUpdate().catch((e) => { upd.downloading = false; send('say', { text: "Hmm, the update didn't work. I'll try later.", ms: 5000 }); console.error('updater:', e); });
}
function setupUpdater() {
  if (updater || !app.isPackaged) return !!updater;
  try {
    updater = require('electron-updater').autoUpdater;
    updater.autoDownload = false; updater.autoInstallOnAppQuit = true;
    updater.on('update-available', (info) => { upd.available = true; upd.version = info.version; announceUpdate(); });
    updater.on('update-not-available', () => { if (lastManual) send('say', { text: "I'm already on the latest version!", ms: 4000 }); });
    updater.on('update-downloaded', () => {
      send('say', { text: 'All done! Restarting… see you in a sec!', ms: 4000 }); send('emote', 'spin');
      setTimeout(() => updater.quitAndInstall(), 2500);
    });
    updater.on('error', (e) => { console.error('updater:', e); if (lastManual) send('say', { text: "Couldn't check for updates right now.", ms: 4000 }); });
    return true;
  } catch (e) { console.error('updater non disponibile:', e.message); return false; }
}
function checkUpdates(manual) {
  lastManual = !!manual;
  if (!setupUpdater()) { if (manual) send('say', { text: 'Updates only work in the installed version.', ms: 4000 }); return; }
  if (upd.available) { if (manual) startUpdate(); else if (!upd.downloading) announceUpdate(); return; }
  updater.checkForUpdates().catch(() => {});
}

if (!app.requestSingleInstanceLock()) app.quit();

app.whenReady().then(() => {
  logErr("start", { v: app.getVersion() });
  loadSettings();
  brain.setChat(settings.chat);
  createWindow();
  applyTray();
  applyAutostart();
  ipcMain.on('menu', () => menu().popup({ window: win }));
  ipcMain.on('press', () => {
    const cur = screen.getCursorScreenPoint();
    drag = { sx: cur.x, sy: cur.y, ox: cur.x - walker.x, oy: cur.y - walker.y, moved: false, samples: [] };
  });
  ipcMain.on('petted', () => { petUntil = Date.now() + 1800; brain.event('petted'); });
  ipcMain.handle('settings:get', () => ({ settings, version: app.getVersion() }));
  ipcMain.handle('settings:set', (_e, k, v) => { setSetting(k, v); return settings; });
  ipcMain.on('update:check', () => checkUpdates(true));
  ipcMain.handle('update:state', () => upd);
  ipcMain.on('app:quit', () => app.quit());
  watcher.onErr = (t) => logErr('winwatch-stderr', { t });
  watcher.start(); media.start(); notifier.start(); startHook();
  brain.start();
  setInterval(tick, 16);
  setTimeout(() => checkUpdates(false), 5000);
  setInterval(() => checkUpdates(false), 6 * 3600 * 1000);
  setInterval(() => { if (upd.available && !upd.downloading) announceUpdate(); }, 10 * 60 * 1000);
});
app.on('will-quit', () => { try { uIOhook && uIOhook.stop(); } catch {} watcher.stop(); media.stop(); notifier.stop(); });
app.on('window-all-closed', () => { /* resta vivo: il cambio modalità ricrea la finestra */ });
