// Clawdy: sprite squadrato come l'originale, movimenti morbidi (molle, squash & stretch).
const U = 6;
const c = document.getElementById('c'), ctx = c.getContext('2d');
let mode = 'desk';
const SIZE = { desk: [240, 192], walk: [120, 90] };
function setMode(m) { mode = m; c.width = SIZE[m][0]; c.height = SIZE[m][1]; }
setMode('desk');

const COL = {
  body: '#D77757', eye: '#141211',
  deskTop: '#b08a5e', deskFront: '#7d5f40', kb: '#34343a', key: '#5a5a63', keyHit: '#f5e6c8',
  mouse: '#e8e4dc', mouseHit: '#ffd166', ring: '#ffd166', zzz: '#ffffff', heart: '#ff6b8a',
};

const S = {
  l: { v: 0, x: 11, hold: 0 }, r: { v: 0, x: 28, hold: 0 },
  by: 0, bv: 0, lean: 0,
  lookX: 0, lookY: 0, lx: 0, ly: 0,
  blinkP: 0, blinkT: 0, nextBlink: 2,
  side: 0, keyTimes: [], flashKey: [], clickFx: 0, scrollFx: 0,
  lastAct: performance.now(), lastKey: -1e9, wasSleeping: false, t: 0,
  dir: 1, state: 'idle', phase: 0, scene: 1,
};

function handle(ev) {
  const now = performance.now();
  S.lastAct = now;
  if (ev.t === 'key') {
    S.lastKey = now;
    S.side ^= 1;
    const a = S.side ? S.l : S.r;
    a.v = 0.55; a.hold = 0.09; a.x = S.side ? 10.5 + Math.random() * 2.5 : 26.5 + Math.random() * 2.5;
    S.bv += 16; S.lean = S.side ? -0.05 : 0.05;
    S.keyTimes.push(now);
    S.flashKey.push({ x: Math.round(a.x), l: 1 });
  } else if (ev.t === 'click') {
    S.lastKey = now;
    S.r.v = 0.55; S.r.hold = 0.12; S.r.x = 34; S.bv += 10; S.lean = 0.04; S.clickFx = 1;
  } else if (ev.t === 'wheel') {
    S.scrollFx = 1; S.bv += ev.d > 0 ? 7 : -7;
  } else if (ev.t === 'move') {
    const n = Math.hypot(ev.dx, ev.dy) || 1, k = Math.min(1, n / 400);
    S.lookX = (ev.dx / n) * k; S.lookY = (ev.dy / n) * k;
  }
}

if (window.api) {
  window.api.onInput(handle);
  window.api.onMode(setMode);
  window.api.onPose((p) => {
    S.dir = p.dir; S.state = p.state;
    if (p.landed) S.bv += Math.min(26, 8 + p.impact / 60);
    if (p.jumped) S.bv -= 14;
  });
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
addEventListener('contextmenu', (e) => { e.preventDefault(); window.api && window.api.menu(); });

const r = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x * U, y * U, w * U, h * U); };
const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
const heart = (x, y) => HEART.forEach((row, j) => [...row].forEach((ch, i) => ch === '#' && r(x + i, y + j, 1, 1, COL.heart)));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (x) => 1 - Math.pow(1 - x, 3);

// Sistema di coordinate: in "walk" i piedi (grid 20,23) vanno a (60,84) a metà scala, e si specchia con la direzione.
function base(flip) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (mode === 'walk') {
    ctx.translate(60, 84);
    ctx.scale(0.5 * (flip ? S.dir : 1), 0.5);
    ctx.translate(-20 * U, -23 * U);
  }
}

function arm(a, sx, restX, hand, restDy) {
  const e = ease(Math.min(1, a.v));
  const hx = lerp(restX, hand, e), hy = lerp(14.5 + restDy, 21.5, e);
  ctx.strokeStyle = COL.body; ctx.lineWidth = 3 * U; ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.moveTo(sx * U, 14.5 * U); ctx.lineTo(hx * U, hy * U); ctx.stroke();
  if (e > 0.6) r(hx - 1.5, hy - 1, 3, 2.5, COL.body);
}

function draw(now) {
  const walk = mode === 'walk';
  const sleeping = walk ? S.state === 'sleep' : (now - S.lastAct) / 1000 > 20;
  const airborne = walk && (S.state === 'jump' || S.state === 'fall');
  const walking = walk && S.state === 'walk';
  S.keyTimes = S.keyTimes.filter((t) => now - t < 1000);
  const happy = S.keyTimes.length >= 6;

  const breath = Math.sin(S.t * (sleeping ? 1.6 : 2.4)) * (sleeping ? 0.03 : 0.018);
  const hop = (happy ? Math.abs(Math.sin(S.t * 9)) * 1.8 : 0) + (walking ? Math.abs(Math.sin(S.phase)) * 0.5 : 0);
  const sink = sleeping && !walk ? 1.2 : 0;
  let sy = 1 - S.by * 0.03 + breath, sx = 1 + S.by * 0.02 - breath * 0.5;
  if (airborne) { sy *= 1 + 0.12; sx *= 0.94; }       // allungato in volo
  if (sleeping && walk) sy *= 0.9;
  const px = 20 * U, py = 22.5 * U;
  const bodyT = () => {
    ctx.translate(px, py - hop * U + sink * U);
    ctx.transform(1, 0, S.lean, 1, 0, 0);
    ctx.scale(sx, sy);
    ctx.translate(-px, -py);
  };

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, c.width, c.height);

  // corpo, zampette, occhi
  base(true); ctx.save(); bodyT();
  [13, 17, 21, 25].forEach((x, i) => {
    const lift = airborne ? 1 : walking ? Math.max(0, Math.sin(S.phase + (i % 2) * Math.PI)) : 0;
    r(x, 18.5, 2, 4.5 - lift * 1.8, COL.body);
  });
  r(12, 9, 16, 10, COL.body);
  const eh = sleeping ? 0.15 : happy ? 0.55 : 1 - S.blinkP;
  const ey = 11 + S.ly * 1 + (3 - 3 * eh) / 2;
  const look = S.lx * (walk ? S.dir : 1) * 1.6;
  r(16 + look, ey, 2, 3 * eh, COL.eye);
  r(22 + look, ey, 2, 3 * eh, COL.eye);
  ctx.restore();

  // scrivania (in "cammina" sale da sotto quando scrivi)
  if (S.scene > 0.02) {
    base(false); ctx.save();
    ctx.translate(0, (1 - ease(S.scene)) * 9 * U);
    r(3, 23, 34, 2, COL.deskTop);
    r(3, 25, 34, 7, COL.deskFront);
    r(10, 23, 19, 2, COL.kb);
    for (let x = 11; x < 28; x += 2) r(x, 23, 1, 1, COL.key);
    S.flashKey.forEach((k) => r(Math.min(27, Math.max(11, k.x)), 23, 1, 1, COL.keyHit));
    r(32, 23, 4, 2, S.clickFx > 0.3 ? COL.mouseHit : COL.mouse);
    ctx.restore();
  }

  // braccia
  base(true); ctx.save(); bodyT();
  const swing = walking ? Math.sin(S.phase) * 1.2 : airborne ? -2.5 : 0;
  arm(S.l, 12.5, 9.5, S.l.x, swing);
  arm(S.r, 27.5, 30.5, S.r.x, -swing);
  ctx.restore();

  // effetti (senza specchio)
  base(false);
  if (S.clickFx > 0 && S.scene > 0.5) {
    const s = 1 + (1 - S.clickFx) * 3;
    ctx.strokeStyle = COL.ring; ctx.lineWidth = 3; ctx.globalAlpha = S.clickFx;
    ctx.strokeRect((34 - s * 1.5) * U, (21 - s) * U, s * 3 * U, s * 2 * U);
    ctx.globalAlpha = 1;
  }
  if (happy) {
    for (let i = 0; i < 3; i++) {
      const p = (S.t * 0.8 + i / 3) % 1;
      ctx.globalAlpha = Math.sin(p * Math.PI);
      heart(Math.round(12 + i * 8 + Math.sin(S.t * 3 + i) * 2), Math.round(6 - p * 5));
    }
    ctx.globalAlpha = 1;
  }
  if (sleeping) {
    ctx.fillStyle = COL.zzz; ctx.font = 'bold 18px monospace';
    const f = Math.floor(S.t * 1.5) % 3;
    ctx.fillText('z', 31 * U, 7 * U);
    if (f > 0) ctx.fillText('Z', 33 * U, 5 * U);
    if (f > 1) ctx.fillText('Z', 35 * U, 3 * U);
  }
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
  if (mode === 'walk' && S.state === 'walk') S.phase += dt * 9;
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
  const sleeping = draw(now);
  if (S.wasSleeping && !sleeping) S.bv -= 22;
  S.wasSleeping = sleeping;
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
