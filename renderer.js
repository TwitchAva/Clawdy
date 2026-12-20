// Clawdy: sprite squadrato come l'originale, movimenti morbidi (molle, squash & stretch), emozioni e fumetti.
const U = 6;
const c = document.getElementById('c'), ctx = c.getContext('2d');
let mode = 'desk';
const SIZE = { desk: [240, 192], walk: [220, 140] };
const FEET = { x: 110, y: 134 };
function setMode(m) { mode = m; c.width = SIZE[m][0]; c.height = SIZE[m][1]; document.body.className = m; }
setMode('desk');

const COL = {
  body: '#D77757', eye: '#141211',
  deskTop: '#b08a5e', deskFront: '#7d5f40', kb: '#34343a', key: '#5a5a63', keyHit: '#f5e6c8',
  mouse: '#e8e4dc', mouseHit: '#ffd166', ring: '#ffd166', zzz: '#ffffff', heart: '#ff6b8a',
  phones: '#2b2b30', cups: '#55555f', note: '#ffd166', mark: '#ffcc33',
};

const S = {
  l: { v: 0, x: 11, hold: 0 }, r: { v: 0, x: 28, hold: 0 },
  by: 0, bv: 0, lean: 0,
  lookX: 0, lookY: 0, lx: 0, ly: 0,
  blinkP: 0, blinkT: 0, nextBlink: 2,
  side: 0, keyTimes: [], flashKey: [], clickFx: 0, scrollFx: 0,
  lastAct: performance.now(), lastKey: -1e9, wasSleeping: false, t: 0,
  dir: 1, state: 'idle', act: null, moon: false, boardRot: 0, phase: 0, scene: 1, shift: 0,
  emote: null, music: false, update: false, notes: [], letters: [], bubble: null, pet: 0, petCool: 0,
};

// ---------- emozioni ----------
const EMOTES = { wave: 1.7, spin: 0.7, flip: 0.85, stretch: 1.7, lookaround: 2.2, bounce3: 1.2, sneeze: 1.3, nod: 1.0, sit: 3.5, surprise: 1.3, love: 2.6, cheer: 1.6, shake: 0.7, dizzy: 2.2, sigh: 1.6, laugh: 1.3 };
function playEmote(name) { if (EMOTES[name]) S.emote = { name, t0: performance.now(), dur: EMOTES[name] * 1000 }; }

function emoteMods(now) {
  const m = { hop: 0, rot: 0, sxm: 1, sym: 1, flip: 1, lean: 0, aL: null, aR: null, eyes: 1, look: null, mark: null, hearts: false, squint: false, legs: 1, stars: false };
  const e = S.emote;
  if (e) {
    const p = (now - e.t0) / e.dur;
    if (p >= 1) S.emote = null;
    else {
      const t = (now - e.t0) / 1000;
      switch (e.name) {
        case 'wave': m.aR = -5 + Math.sin(t * 14) * 1.6; m.lean = -0.02; break;
        case 'spin': m.flip = Math.cos(p * Math.PI * 2); m.hop = Math.sin(p * Math.PI) * 1.2; break;
        case 'flip': m.rot = -p * Math.PI * 2 * S.dir; m.hop = Math.sin(p * Math.PI) * 5; m.sym = 1 + Math.sin(p * Math.PI) * 0.1; break;
        case 'stretch': { const k = Math.sin(p * Math.PI); m.sym = 1 + 0.18 * k; m.sxm = 1 - 0.05 * k; m.aL = -6 * k; m.aR = -6 * k; m.squint = k > 0.4; break; }
        case 'lookaround': m.look = Math.sin(t * 4) * 1.1; break;
        case 'bounce3': { const k = Math.abs(Math.sin(p * Math.PI * 3)); m.hop = k * 2.6; m.sym = 1 + (k - 0.5) * 0.06; break; }
        case 'sneeze': if (p < 0.55) { m.lean = -0.1 * (p / 0.55); m.sym = 1 + 0.08 * (p / 0.55); m.squint = true; } else { const k = (p - 0.55) / 0.45; m.hop = Math.sin(k * Math.PI) * 2; m.lean = 0.12 * (1 - k); m.sxm = 1.08; } break;
        case 'nod': m.sym = 1 - 0.07 * Math.abs(Math.sin(p * Math.PI * 3)); m.squint = true; break;
        case 'sit': { const k = Math.min(1, p * 6, (1 - p) * 6); m.sym = 1 - 0.2 * k; m.sxm = 1 + 0.08 * k; m.legs = 1 - k * 0.5; m.aL = 2 * k; m.aR = 2 * k; break; }
        case 'surprise': { const k = Math.max(0, 1 - p * 3); m.hop = Math.sin(Math.min(1, p * 4) * Math.PI) * 3; m.sym = 1 + 0.12 * k; m.eyes = 1.35; m.mark = '!'; m.aL = -4 * (1 - p); m.aR = -4 * (1 - p); break; }
        case 'love': m.squint = true; m.hearts = true; m.hop = Math.abs(Math.sin(t * 6)) * 0.5; m.lean = Math.sin(t * 25) * 0.012; break;
        case 'cheer': m.aL = -5 + Math.sin(t * 16) * 1.5; m.aR = -5 - Math.sin(t * 16) * 1.5; m.hop = Math.abs(Math.sin(p * Math.PI * 4)) * 2; m.squint = true; break;
        case 'dizzy': m.stars = true; m.lean = Math.sin(t * 7) * 0.06; m.sym = 1 - 0.03 * Math.abs(Math.sin(t * 7)); m.look = Math.sin(t * 9) * 1; break;
        case 'sigh': { const k = Math.sin(p * Math.PI); m.sym = 1 - 0.09 * k; m.sxm = 1 + 0.04 * k; m.squint = true; m.aL = 2 * k; m.aR = 2 * k; break; }
        case 'laugh': m.hop = Math.abs(Math.sin(t * 16)) * 0.9; m.lean = Math.sin(t * 28) * 0.035; m.squint = true; break;
        case 'shake': m.lean = Math.sin(t * 40) * 0.07; m.eyes = 1.2; break;
      }
    }
  }
  return m;
}

// ---------- lettere che escono quando scrivi (font a pixel 3x5) ----------
const FONT = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100',
  G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
  M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100', R: '110101110101101', S: '011100010001110',
  T: '111010010010010', U: '101101101101111', W: '101101111111101', Y: '101101010010010', Z: '111001010100111',
  '!': '010010010000010', '?': '110001010000010', '#': '101111101111101', '*': '000101010101000', '+': '000010111010000', '<': '001010100010001',
  '0': '111101101101111', '1': '010110010010111', '7': '111001010010010',
};
const GLYPH_KEYS = Object.keys(FONT), KEY_COLS = ['#FAF9F5', '#FFD166', '#7FD6C2', '#FF9F68', '#B9A7FF'];
const glyph = (g, x, y, col) => { const m = FONT[g]; for (let i = 0; i < 15; i++) if (m[i] === '1') r(x + (i % 3) * 0.8, y + Math.floor(i / 3) * 0.8, 0.8, 0.8, col); };

// ---------- eventi ----------
function handle(ev) {
  const now = performance.now();
  S.lastAct = now;
  if (ev.t === 'key') {
    S.lastKey = now; S.side ^= 1;
    const a = S.side ? S.l : S.r;
    a.v = 0.55; a.hold = 0.09; a.x = S.side ? 10.5 + Math.random() * 2.5 : 26.5 + Math.random() * 2.5;
    S.bv += 16; S.lean = S.side ? -0.05 : 0.05;
    S.keyTimes.push(now);
    S.flashKey.push({ x: Math.round(a.x), l: 1 });
    if (!S.noLetters && S.letters.length < 3 && now - (S.lastLetter || 0) > 450 && Math.random() < 0.6) {
      S.lastLetter = now;       // una letterina (a caso: non legge mai cosa scrivi) salta fuori dalle mani
      const g = GLYPH_KEYS[Math.floor(Math.random() * GLYPH_KEYS.length)];
      S.letters.push({ g, x: (S.side ? 11 : 22) + Math.random() * 5, y: 4.5, vx: (S.side ? -1 : 1) * (0.3 + Math.random() * 1.2), vy: -(1.5 + Math.random() * 1.5), life: 1, col: KEY_COLS[Math.floor(Math.random() * KEY_COLS.length)], ph: Math.random() * 6 });
    }
  } else if (ev.t === 'click') {
    if (mode === 'desk') S.lastKey = now;
    S.r.v = 0.55; S.r.hold = 0.12; S.r.x = 34; S.bv += 10; S.lean = 0.04; S.clickFx = 1;
  } else if (ev.t === 'wheel') {
    S.scrollFx = 1; S.bv += ev.d > 0 ? 7 : -7;
  } else if (ev.t === 'move') {
    const n = Math.hypot(ev.dx, ev.dy) || 1, k = Math.min(1, n / 400);
    S.lookX = (ev.dx / n) * k; S.lookY = (ev.dy / n) * k;
  }
}
function say(text, ms) { S.bubble = { text, t0: performance.now(), dur: ms || 3000 }; }

if (window.api) {
  window.api.onInput(handle);
  window.api.onMode(setMode);
  window.api.onSay((s) => say(s.text, s.ms));
  window.api.onEmote(playEmote);
  window.api.onFlags((f) => { S.noLetters = f.letters === false; });
  window.api.onMusic((on) => { S.music = !!on; });
  window.api.onUpdate((on) => { S.update = !!on; });
  window.api.onPose((p) => {
    S.dir = p.dir; S.state = p.state; S.shift = p.shift || 0; S.act = p.activity || null; S.moon = !!p.moon; S.run = !!p.running;
    if (p.landed) S.bv += Math.min(26, 8 + p.impact / 60);
    if (p.jumped) S.bv -= 14;
  });
  // Carezze: solo se tieni il cursore SU di lui e lo muovi avanti e indietro come con la mano.
  // Un passaggio veloce o un attraversamento per sbaglio non conta: serve restarci sopra,
  // fare almeno 3 inversioni di direzione ampie e non troppo rapide.
  const BODY = { x0: 80, x1: 140, y0: 88, y1: 126 };           // dove si trova nella finestra (i piedi sono fissi a 110,134)
  let P = null;
  const petReset = () => { P = null; };
  c.addEventListener('mousedown', (e) => { if (e.button === 0 && mode === 'walk') window.api.press(); });
  c.addEventListener('mousemove', (e) => {
    if (mode !== 'walk' || e.buttons) { petReset(); return; }
    const now = performance.now(), x = e.clientX, y = e.clientY;
    const inside = x >= BODY.x0 && x <= BODY.x1 && y >= BODY.y0 && y <= BODY.y1;
    if (!inside) { petReset(); return; }
    S.lastAct = now;
    if (!P) { P = { enter: now, lastX: x, segX: x, dir: 0, t: now, revs: [] }; return; }
    if (now - P.enter < 300) { P.lastX = x; P.segX = x; P.t = now; return; }      // appena entrato: ancora non è una carezza
    const dx = x - P.lastX, dt = Math.max(1, now - P.t);
    if (Math.abs(dx) / dt * 1000 > 1400) { P.revs = []; P.dir = 0; P.segX = x; }   // gesto troppo veloce: uno "swipe", non una carezza
    else if (Math.abs(dx) >= 1) {
      const d = Math.sign(dx);
      if (P.dir !== 0 && d !== P.dir && Math.abs(P.lastX - P.segX) >= 14) P.revs.push(now);   // inversione dopo un tratto ampio
      if (d !== P.dir) { P.dir = d; P.segX = P.lastX; }
    }
    P.lastX = x; P.t = now;
    P.revs = P.revs.filter((t) => now - t < 2500);
    if (P.revs.length >= 3 && now > S.petCool) { P.revs = []; S.petCool = now + 2500; playEmote('love'); window.api.petted(); }
  });
  c.addEventListener('mouseleave', petReset);
}
const q = new URLSearchParams(location.search);
if (q.get('demo') || !window.api) {
  addEventListener('keydown', () => handle({ t: 'key' }));
  addEventListener('mousedown', (e) => handle({ t: 'click', b: e.button }));
  addEventListener('wheel', (e) => handle({ t: 'wheel', d: e.deltaY }));
  addEventListener('mousemove', (e) => handle({ t: 'move', dx: e.clientX - innerWidth / 2, dy: e.clientY - innerHeight / 2 }));
}
if (q.get('mode')) setMode(q.get('mode'));
if (q.get('state')) S.state = q.get('state');
if (q.get('dir')) S.dir = +q.get('dir');
if (q.get('act')) { S.act = q.get('act'); S.state = ['skate'].includes(S.act) ? 'skate' : S.act === 'moonwalk' ? 'walk' : 'act'; S.moon = S.act === 'moonwalk'; }
if (q.get('music')) S.music = true;
if (q.get('update')) S.update = true;
if (q.get('say')) say(q.get('say'), 60000);
if (q.get('emote')) setTimeout(() => playEmote(q.get('emote')), 50);
addEventListener('contextmenu', (e) => { e.preventDefault(); window.api && window.api.menu(); });

// ---------- disegno ----------
const r = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x * U, y * U, w * U, h * U); };
const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
const heart = (x, y) => HEART.forEach((row, j) => [...row].forEach((ch, i) => ch === '#' && r(x + i, y + j, 1, 1, COL.heart)));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (x) => 1 - Math.pow(1 - x, 3);

function base(flip) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (mode === 'walk') {
    ctx.translate(FEET.x, FEET.y);
    ctx.scale(0.5 * (flip ? S.dir * (S.moon ? -1 : 1) : 1), 0.5);
    ctx.translate(-20 * U, -23 * U);
  }
}

function arm(a, sx, restX, hand, restDy, over) {
  const e = ease(Math.min(1, a.v));
  const rest = over != null ? over : restDy;
  const hx = lerp(restX, hand, e), hy = lerp(14.5 + rest, 21.5, e);
  ctx.strokeStyle = COL.body; ctx.lineWidth = 3 * U; ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.moveTo(sx * U, 14.5 * U); ctx.lineTo(hx * U, hy * U); ctx.stroke();
  if (e > 0.6) r(hx - 1.5, hy - 1, 3, 2.5, COL.body);
}

// ---------- attività di noia ----------
function actMods(a) {
  const t = S.t, m = {};
  switch (a) {
    case 'skate': m.lean = -0.06; m.aL = -1.5 + Math.sin(t * 3) * 0.6; m.aR = -1.5 - Math.sin(t * 3) * 0.6; m.legs = 0.7; break;
    case 'read': m.sym = 0.93; m.sxm = 1.03; m.legs = 0.6; m.aL = 3; m.aR = 3; m.look = (Math.floor(t * 2.5) % 4 - 1.5) * 0.45; break;
    case 'fish': { m.sym = 0.95; m.legs = 0.7; m.aR = -3; m.aL = 2; const tug = (t % 9) > 7.4; if (tug) { m.mark = '!'; m.hop = Math.abs(Math.sin(t * 25)) * 0.4; } break; }
    case 'juggle': m.aL = -4 + Math.sin(t * 6) * 1.5; m.aR = -4 - Math.sin(t * 6) * 1.5; m.look = Math.sin(t * 3) * 0.8; break;
    case 'coffee': { const sip = Math.sin(t * 2) > 0.8; m.aR = sip ? -4.5 : -2; m.lean = sip ? 0.05 : 0; m.squint = sip; m.sym = 0.97; m.legs = 0.9; break; }
    case 'jacks': { const k = Math.sin(t * 8); m.hop = Math.abs(k) * 1.4; m.aL = k > 0 ? -5 : 1; m.aR = k > 0 ? -5 : 1; break; }
  }
  return m;
}

function drawBoard(air) {
  ctx.save();
  if (air) { ctx.translate(20 * U, 22.2 * U); ctx.rotate(S.boardRot * S.dir); ctx.translate(-20 * U, -22.2 * U); }
  r(13.6, 21.4, 12.8, 0.9, '#2f9e8f'); r(13, 21, 1, 0.8, '#2f9e8f'); r(25.9, 21, 1, 0.8, '#2f9e8f');   // tavola con le punte
  r(15.2, 22.3, 1.8, 0.8, '#222'); r(23, 22.3, 1.8, 0.8, '#222');                                       // ruote
  ctx.restore();
}

function drawProps(act, am) {
  const t = S.t;
  if (act === 'read') {
    r(14.5, 16.4, 11, 5.6, '#2f5d8a'); r(15, 16.9, 5, 4.7, '#f4efe1'); r(20.5, 16.9, 5, 4.7, '#f4efe1'); r(19.9, 16.7, 0.7, 5.1, '#2f5d8a');
    for (let i = 0; i < 3; i++) { r(15.7, 17.8 + i * 1.2, 3.6, 0.3, '#bdb6a0'); r(21.2, 17.8 + i * 1.2, 3.6, 0.3, '#bdb6a0'); }
  } else if (act === 'coffee') {
    const hy = 14.5 + (am.aR != null ? am.aR : -2);
    r(29, hy - 3, 3.8, 3.4, '#f4efe1'); r(32.8, hy - 2.2, 1.1, 1.8, '#f4efe1'); r(29.4, hy - 3, 3, 0.7, '#5b3a29');
    ctx.globalAlpha = 0.6;
    for (let i = 0; i < 2; i++) { const p = ((t * 1.3 + i * 0.5) % 1); r(30 + i * 1.6 + Math.sin(t * 3 + i) * 0.5, hy - 3.8 - p * 2.5, 0.6, 0.9, '#9b9486'); }
    ctx.globalAlpha = 1;
  } else if (act === 'fish') {
    const hx = 30.5, hy = 11.5, tx = 38.5, ty = 4;
    ctx.strokeStyle = '#8a6a3b'; ctx.lineWidth = 0.7 * U; ctx.beginPath(); ctx.moveTo(hx * U, hy * U); ctx.lineTo(tx * U, ty * U); ctx.stroke();
    const ph = t % 9, tug = ph > 7.4, by = 21 + (tug ? 1.1 * Math.sin(t * 30) : Math.sin(t * 2) * 0.3);
    ctx.strokeStyle = '#8d8778'; ctx.lineWidth = 0.25 * U; ctx.beginPath(); ctx.moveTo(tx * U, ty * U); ctx.lineTo(tx * U, by * U); ctx.stroke();
    r(tx - 0.6, by, 1.2, 1.2, '#e04b4b');
    if (ph > 8.3) { const p = (ph - 8.3) / 0.7, fx = tx - p * 7, fy = 21 - Math.sin(p * Math.PI) * 10; r(fx, fy, 2.6, 1.3, '#5aa9e6'); r(fx + 2.6, fy - 0.3, 0.9, 1.9, '#5aa9e6'); r(fx + 0.4, fy + 0.3, 0.4, 0.4, '#141211'); }
  } else if (act === 'juggle') {
    const cols = ['#ff6b8a', '#ffd166', '#6bd0ff'];
    for (let i = 0; i < 3; i++) { const a = t * 4.2 + i * 2.094; r(20 + Math.cos(a) * 6 - 0.9, 5.5 - Math.sin(a) * 3.2 - 0.9, 1.8, 1.8, cols[i]); }
  }
}

function wrap(text, maxW) {
  const words = text.split(' '), lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur);
  return lines;
}

function drawBubble(now) {
  const b = S.bubble;
  if (!b) return;
  const age = now - b.t0;
  if (age > b.dur) { S.bubble = null; return; }
  const a = Math.min(1, age / 180, (b.dur - age) / 300);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const walk = mode === 'walk';
  const font = walk ? 'bold 12px "Segoe UI", system-ui, sans-serif' : 'bold 11px "Segoe UI", system-ui, sans-serif';
  ctx.font = font; ctx.textBaseline = 'top';
  const maxW = (walk ? 176 : 196);
  const lines = wrap(b.text, maxW);
  const lh = 15, padX = 9, padY = 6;
  const w = Math.min(maxW, Math.max(...lines.map((l) => ctx.measureText(l).width))) + padX * 2, h = lines.length * lh + padY * 2;
  const cx = (walk ? FEET.x : 120) + S.shift * 0.9;
  const tailY = FEET.y - 52, top = walk ? tailY - 7 - h : 4;
  const x = Math.round(Math.max(4, Math.min(c.width - w - 4, cx - w / 2)));
  const y = Math.round(top + (1 - ease(a)) * 6);
  ctx.globalAlpha = a;
  const px = (X, Y, W, H, col) => { ctx.fillStyle = col; ctx.fillRect(X, Y, W, H); };
  // bordo + riempimento "a pixel" con angoli tagliati
  px(x + 2, y, w - 4, h, COL.body); px(x, y + 2, w, h - 4, COL.body); px(x + 1, y + 1, w - 2, h - 2, COL.body);
  px(x + 3, y + 1, w - 6, h - 2, '#FAF9F5'); px(x + 1, y + 3, w - 2, h - 6, '#FAF9F5'); px(x + 2, y + 2, w - 4, h - 4, '#FAF9F5');
  // codina
  const tx = Math.round(Math.max(x + 8, Math.min(x + w - 14, cx - 3)));
  px(tx, y + h - 1, 7, 2, '#FAF9F5'); px(tx + 1, y + h + 1, 5, 2, '#FAF9F5'); px(tx + 2, y + h + 3, 3, 2, '#FAF9F5');
  px(tx - 1, y + h - 1, 1, 2, COL.body); px(tx + 7, y + h - 1, 1, 2, COL.body); px(tx, y + h + 1, 1, 2, COL.body); px(tx + 6, y + h + 1, 1, 2, COL.body);
  px(tx + 1, y + h + 3, 1, 2, COL.body); px(tx + 5, y + h + 3, 1, 2, COL.body); px(tx + 2, y + h + 5, 3, 1, COL.body);
  ctx.fillStyle = '#3d3929';
  lines.forEach((l, i) => ctx.fillText(l, x + padX, y + padY + i * lh));
  ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic';
}

function draw(now) {
  const walk = mode === 'walk';
  const sleeping = walk ? S.state === 'sleep' : (now - S.lastAct) / 1000 > 20;
  const held = walk && S.state === 'held';
  const airborne = walk && (S.state === 'jump' || S.state === 'fall');
  const walking = walk && S.state === 'walk';
  const dancing = walk ? S.state === 'dance' : false;
  S.keyTimes = S.keyTimes.filter((t) => now - t < 1000);
  const happy = S.keyTimes.length >= 6;
  const em = emoteMods(now);
  const am = walk ? actMods(S.act) : {};
  const skating = walk && S.act === 'skate';

  // balli: 4 mosse che ruotano ogni 6 secondi
  let dHop = 0, dLean = 0, dAL = null, dAR = null, dFlip = 1;
  if (dancing) {
    const mv = Math.floor(S.t / 6) % 4, bt = S.t * Math.PI * 4;
    if (mv === 0) { dHop = Math.abs(Math.sin(bt / 2)) * 1.6; dAL = Math.sin(bt / 2) * 2.5; dAR = -Math.sin(bt / 2) * 2.5; }
    else if (mv === 1) { dLean = Math.sin(bt / 4) * 0.1; dHop = Math.abs(Math.sin(bt / 4)) * 0.6; dAL = -3 + Math.sin(bt / 2); dAR = 1; }
    else if (mv === 2) { dHop = Math.abs(Math.sin(bt / 2)) * 1.2; dAL = -6 + Math.sin(bt) * 1.5; dAR = -6 - Math.sin(bt) * 1.5; }
    else { dFlip = Math.cos(S.t * 4); dHop = Math.abs(Math.sin(S.t * 4)) * 0.8; dAL = -4; dAR = -4; }
  }

  const breath = Math.sin(S.t * (sleeping ? 1.6 : 2.4)) * (sleeping ? 0.03 : 0.018);
  const hop = (happy ? Math.abs(Math.sin(S.t * 9)) * 1.8 : 0) + (walking ? Math.abs(Math.sin(S.phase)) * 0.5 : 0) + em.hop + dHop + (am.hop || 0) + (skating ? 1.6 : 0);
  const sink = sleeping && !walk ? 1.2 : 0;
  let sy = 1 - S.by * 0.03 + breath, sx = 1 + S.by * 0.02 - breath * 0.5;
  if (airborne || held) { sy *= 1.12; sx *= 0.94; }
  if (sleeping && walk) sy *= 0.9;
  sx *= em.sxm * (am.sxm || 1); sy *= em.sym * (am.sym || 1);
  const lean = S.lean + em.lean + dLean + (am.lean || 0);
  const flipX = em.flip * dFlip;
  const px = 20 * U, py = 22.5 * U;
  const bodyT = () => {
    ctx.translate(px, py - hop * U + sink * U);
    if (em.rot) { ctx.translate(0, -7 * U); ctx.rotate(em.rot); ctx.translate(0, 7 * U); }
    ctx.transform(1, 0, lean, 1, 0, 0);
    ctx.scale(sx * (Math.abs(flipX) < 0.05 ? 0.05 : flipX), sy);
    ctx.translate(-px, -py);
  };

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, c.width, c.height);

  // corpo, zampette, occhi, cuffie
  base(true);
  if (skating) { drawBoard(airborne); }
  ctx.save(); bodyT();
  [13, 17, 21, 25].forEach((x, i) => {
    const lift = held ? 0.5 + 0.5 * Math.sin(S.t * 10 + i) : airborne ? 1 : walking ? Math.max(0, Math.sin(S.phase + (i % 2) * Math.PI)) : 0;
    r(x, 18.5, 2, (4.5 - lift * 1.8) * em.legs * (am.legs != null ? am.legs : 1), COL.body);
  });
  r(12, 9, 16, 10, COL.body);
  const eh = sleeping ? 0.15 : (happy || em.squint || am.squint) ? 0.55 : (1 - S.blinkP) * em.eyes;
  const ey = 11 + S.ly * 1 + (3 - 3 * eh) / 2;
  const look = (em.look != null ? em.look : am.look != null ? am.look : S.lx * (walk ? S.dir : 1)) * 1.6;
  r(16 + look, ey, 2, 3 * eh, COL.eye);
  r(22 + look, ey, 2, 3 * eh, COL.eye);
  if (walk && S.act) drawProps(S.act, am);
  if (S.music && !sleeping) { // cuffie: restano durante scrittura, carezze, ballo, tutto
    r(11, 7.5, 18, 1, COL.phones); r(11, 8, 1, 4, COL.phones); r(28, 8, 1, 4, COL.phones);
    r(9.5, 10, 2.5, 5, COL.cups); r(28, 10, 2.5, 5, COL.cups);
  }
  ctx.restore();

  // scrivania (in "cammina" sale da sotto quando scrivi)
  if (S.scene > 0.02) {
    base(false); ctx.save();
    ctx.translate(0, (1 - ease(S.scene)) * 9 * U);
    r(3, 23, 34, 2, COL.deskTop); r(3, 25, 34, 7, COL.deskFront);
    r(10, 23, 19, 2, COL.kb);
    for (let x = 11; x < 28; x += 2) r(x, 23, 1, 1, COL.key);
    S.flashKey.forEach((k) => r(Math.min(27, Math.max(11, k.x)), 23, 1, 1, COL.keyHit));
    r(32, 23, 4, 2, S.clickFx > 0.3 ? COL.mouseHit : COL.mouse);
    ctx.restore();
  }

  // braccia
  base(true); ctx.save(); bodyT();
  const swing = held ? -3 + Math.sin(S.t * 10) * 1.2 : walking ? Math.sin(S.phase) * 1.2 : airborne ? -2.5 : 0;
  arm(S.l, 12.5, 9.5, S.l.x, swing, em.aL != null ? em.aL : am.aL != null ? am.aL : dAL);
  arm(S.r, 27.5, 30.5, S.r.x, -swing, em.aR != null ? em.aR : am.aR != null ? am.aR : dAR);
  ctx.restore();

  // effetti (senza specchio)
  base(false);
  if (S.update) { // freccia gialla che pulsa: c'è un aggiornamento
    const bob = Math.round(Math.sin(S.t * 5) * 1);
    [[3, 0, 1], [2, 1, 3], [1, 2, 5], [0, 3, 7], [2, 4, 3], [2, 5, 3], [2, 6, 3]].forEach(([dx, dy, w]) => r(31 + dx, 6 + dy + bob, w, 1, COL.mark));
  }
  if (em.stars) for (let i = 0; i < 3; i++) { const a = S.t * 8 + i * 2.09; r(20 + Math.cos(a) * 7, 6.5 + Math.sin(a) * 1.6, 1.2, 1.2, COL.mark); }
  if (skating && S.state === 'skate') { ctx.globalAlpha = 0.5; for (let i = 0; i < 3; i++) r(2 + ((S.t * 40 + i * 3) % 7), 17 + i * 1.8, 4, 0.4, '#b9b2a3'); ctx.globalAlpha = 1; }
  if (em.mark === '!' || am.mark === '!') { r(30, 1, 2, 5, COL.mark); r(30, 7, 2, 1.5, COL.mark); }
  if (S.clickFx > 0 && S.scene > 0.5) {
    const s = 1 + (1 - S.clickFx) * 3;
    ctx.strokeStyle = COL.ring; ctx.lineWidth = 3; ctx.globalAlpha = S.clickFx;
    ctx.strokeRect((34 - s * 1.5) * U, (21 - s) * U, s * 3 * U, s * 2 * U);
    ctx.globalAlpha = 1;
  }
  if (em.hearts) {
    for (let i = 0; i < 3; i++) {
      const p = (S.t * 0.8 + i / 3) % 1;
      ctx.globalAlpha = Math.sin(p * Math.PI);
      heart(Math.round(12 + i * 8 + Math.sin(S.t * 3 + i) * 2), Math.round(6 - p * 5));
    }
    ctx.globalAlpha = 1;
  }
  // note musicali
  for (const l of S.letters) { ctx.globalAlpha = Math.max(0, Math.min(0.85, l.life * 1.4)); glyph(l.g, Math.round(l.x + Math.sin(S.t * 6 + l.ph) * 0.8), Math.round(l.y), l.col); }
  ctx.globalAlpha = 1;
  if (S.notes.length) {
    ctx.fillStyle = COL.note; ctx.font = `bold ${Math.round(3.5 * U)}px sans-serif`;
    for (const n of S.notes) { ctx.globalAlpha = Math.max(0, n.life); ctx.fillText(n.ch, n.x * U, n.y * U); }
    ctx.globalAlpha = 1;
  }
  if (sleeping) {
    ctx.fillStyle = COL.zzz; ctx.font = 'bold 18px monospace';
    const f = Math.floor(S.t * 1.5) % 3;
    ctx.fillText('z', 31 * U, 7 * U);
    if (f > 0) ctx.fillText('Z', 33 * U, 5 * U);
    if (f > 1) ctx.fillText('Z', 35 * U, 3 * U);
  }
  drawBubble(now);
  return sleeping;
}

let prev = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - prev) / 1000); prev = now; S.t += dt;
  const acc = -130 * S.by - 13 * S.bv;
  S.bv += acc * dt; S.by += S.bv * dt;
  S.lean += (0 - S.lean) * Math.min(1, dt * 9);
  [S.l, S.r].forEach((a) => {
    if (a.hold > 0) { a.hold -= dt; a.v = lerp(a.v, 1, Math.min(1, dt * 40)); }
    else a.v = Math.max(0, a.v - dt * 4.5);
  });
  if (mode === 'walk' && S.state === 'walk') S.phase += dt * (S.run ? 20 : S.act === 'chase' ? 14 : S.moon ? 6 : 9);
  const sceneTarget = mode === 'desk' || now - S.lastKey < 2500 ? 1 : 0;
  S.scene = lerp(S.scene, sceneTarget, Math.min(1, dt * 7));
  S.clickFx = Math.max(0, S.clickFx - dt * 3);
  S.scrollFx = Math.max(0, S.scrollFx - dt * 2);
  S.flashKey.forEach((k) => (k.l -= dt * 8)); S.flashKey = S.flashKey.filter((k) => k.l > 0);
  S.lx = lerp(S.lx, S.lookX, Math.min(1, dt * 8));
  S.ly = lerp(S.ly, S.lookY > 0.3 ? 1 : S.lookY < -0.3 ? -0.5 : 0, Math.min(1, dt * 8));
  S.nextBlink -= dt;
  if (S.nextBlink <= 0) { S.blinkT = 0.0001; S.nextBlink = 2 + Math.random() * 3.5; }
  if (S.blinkT > 0) { S.blinkT += dt; S.blinkP = Math.sin(Math.min(1, S.blinkT / 0.18) * Math.PI); if (S.blinkT > 0.18) { S.blinkT = 0; S.blinkP = 0; } }
  // note che salgono dalle cuffie
  if (S.act === 'skate' && (S.state === 'jump' || S.state === 'fall')) S.boardRot += dt * 14; else S.boardRot = 0;
  if (S.music && S.state !== 'sleep' && S.state !== 'held' && Math.random() < dt * (S.state === 'dance' ? 3 : 1.2)) S.notes.push({ x: Math.random() < 0.5 ? 8 + Math.random() * 3 : 29 + Math.random() * 3, y: 9, vx: (Math.random() - 0.5) * 3, life: 1, ch: Math.random() < 0.5 ? '♪' : '♫' });
  S.notes.forEach((n) => { n.y -= dt * 7; n.x += n.vx * dt; n.life -= dt * 0.55; });
  S.notes = S.notes.filter((n) => n.life > 0);
  S.letters.forEach((l) => { l.vy += dt * 3; l.y += l.vy * dt; l.x += l.vx * dt; l.vx *= 0.985; l.life -= dt * 1.1; });
  S.letters = S.letters.filter((l) => l.life > 0);
  const sleeping = draw(now);
  if (S.wasSleeping && !sleeping) { S.bv -= 22; playEmote('surprise'); } // si sveglia di soprassalto
  S.wasSleeping = sleeping;
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
