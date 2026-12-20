// Clawd: sprite squadrato come l'originale, movimenti morbidi (molle, squash & stretch, ammortizzazione)
const U = 6, W = 40, H = 32;
const c = document.getElementById('c'), ctx = c.getContext('2d');
c.width = W * U; c.height = H * U;

const COL = {
  body: '#D77757', eye: '#141211',
  deskTop: '#b08a5e', deskFront: '#7d5f40', kb: '#34343a', key: '#5a5a63', keyHit: '#f5e6c8',
  mouse: '#e8e4dc', mouseHit: '#ffd166', ring: '#ffd166', zzz: '#ffffff', heart: '#ff6b8a',
};

const S = {
  // braccia: valore 0 (a riposo) .. 1 (sulla tastiera/mouse), con target e inseguimento morbido
  l: { v: 0, t: 0, x: 11, hold: 0 }, r: { v: 0, t: 0, x: 28, hold: 0 },
  by: 0, bv: 0,            // molla verticale del corpo (positivo = schiacciato)
  lean: 0,                 // inclinazione laterale
  lookX: 0, lookY: 0, lx: 0, ly: 0,
  blinkP: 0, blinkT: 0, nextBlink: 2,
  side: 0, keyTimes: [], flashKey: [], clickFx: 0, scrollFx: 0,
  lastAct: performance.now(), wasSleeping: false, t: 0,
};

function handle(ev) {
  const now = performance.now();
  S.lastAct = now;
  if (ev.t === 'key') {
    S.side ^= 1;
    const a = S.side ? S.l : S.r;
    a.v = 0.55; a.t = 1; a.hold = 0.09; a.x = S.side ? 10.5 + Math.random() * 2.5 : 26.5 + Math.random() * 2.5;
    S.bv += 16; S.lean = S.side ? -0.05 : 0.05;
    S.keyTimes.push(now);
    S.flashKey.push({ x: Math.round(a.x), l: 1 });
  } else if (ev.t === 'click') {
    S.r.v = 0.55; S.r.t = 1; S.r.hold = 0.12; S.r.x = 34; S.bv += 10; S.lean = 0.04; S.clickFx = 1;
  } else if (ev.t === 'wheel') {
    S.scrollFx = 1; S.bv += ev.d > 0 ? 7 : -7;
  } else if (ev.t === 'move') {
    const n = Math.hypot(ev.dx, ev.dy) || 1, k = Math.min(1, n / 400);
    S.lookX = (ev.dx / n) * k; S.lookY = (ev.dy / n) * k;
  }
}

if (window.api) window.api.onInput(handle);
if (new URLSearchParams(location.search).get('demo') || !window.api) {
  addEventListener('keydown', () => handle({ t: 'key' }));
  addEventListener('mousedown', (e) => handle({ t: 'click', b: e.button }));
  addEventListener('wheel', (e) => handle({ t: 'wheel', d: e.deltaY }));
  addEventListener('mousemove', (e) => handle({ t: 'move', dx: e.clientX - innerWidth / 2, dy: e.clientY - innerHeight / 2 }));
}
addEventListener('contextmenu', (e) => { e.preventDefault(); window.api && window.api.menu(); });

const r = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x * U, y * U, w * U, h * U); };
const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
const heart = (x, y) => HEART.forEach((row, j) => [...row].forEach((ch, i) => ch === '#' && r(x + i, y + j, 1, 1, COL.heart)));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (x) => 1 - Math.pow(1 - x, 3);

function arm(a, sx, restX, hand) {
  const e = ease(Math.min(1, a.v));
  const hx = lerp(restX, hand, e), hy = lerp(14.5, 21.5, e);
  ctx.strokeStyle = COL.body; ctx.lineWidth = 3 * U; ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.moveTo(sx * U, 14.5 * U); ctx.lineTo(hx * U, hy * U); ctx.stroke();
  if (e > 0.6) r(hx - 1.5, hy - 1, 3, 2.5, COL.body);
}

function draw(now) {
  const idle = (now - S.lastAct) / 1000;
  const sleeping = idle > 20;
  S.keyTimes = S.keyTimes.filter((t) => now - t < 1000);
  const happy = S.keyTimes.length >= 6;

  // respiro (più lento e profondo quando dorme) + saltelli quando è felice
  const breath = Math.sin(S.t * (sleeping ? 1.6 : 2.4)) * (sleeping ? 0.03 : 0.018);
  const hop = happy ? Math.abs(Math.sin(S.t * 9)) * 1.8 : 0;
  const sink = sleeping ? 1.2 : 0;
  const sy = 1 - S.by * 0.03 + breath, sx = 1 + S.by * 0.02 - breath * 0.5;
  const px = 20 * U, py = 22.5 * U;

  ctx.clearRect(0, 0, c.width, c.height);

  ctx.save();
  ctx.translate(px, py - hop * U + sink * U);
  ctx.transform(1, 0, S.lean, 1, 0, 0);
  ctx.scale(sx, sy);
  ctx.translate(-px, -py);
  // zampette
  [13, 17, 21, 25].forEach((x) => r(x, 18.5, 2, 4.5, COL.body));
  // corpo squadrato
  r(12, 9, 16, 10, COL.body);
  // occhi
  const eh = sleeping ? 0.15 : happy ? 0.55 : 1 - S.blinkP;
  const ey = 11 + S.ly * 1 + (3 - 3 * eh) / 2;
  r(16 + S.lx * 1.6, ey, 2, 3 * eh, COL.eye);
  r(22 + S.lx * 1.6, ey, 2, 3 * eh, COL.eye);
  ctx.restore();

  // scrivania e tastiera
  r(3, 23, 34, 2, COL.deskTop);
  r(3, 25, 34, 7, COL.deskFront);
  r(10, 23, 19, 2, COL.kb);
  for (let x = 11; x < 28; x += 2) r(x, 23, 1, 1, COL.key);
  S.flashKey.forEach((k) => r(Math.min(27, Math.max(11, k.x)), 23, 1, 1, COL.keyHit));
  r(32, 23, 4, 2, S.clickFx > 0.3 ? COL.mouseHit : COL.mouse);

  // braccia (davanti alla scrivania)
  ctx.save();
  ctx.translate(px, py - hop * U + sink * U);
  ctx.transform(1, 0, S.lean, 1, 0, 0);
  ctx.scale(sx, sy);
  ctx.translate(-px, -py);
  arm(S.l, 12.5, 9.5, S.l.x);
  arm(S.r, 27.5, 30.5, S.r.x);
  ctx.restore();

  if (S.clickFx > 0) {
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
  // molla del corpo (ammortizzata)
  const acc = -130 * S.by - 13 * S.bv;
  S.bv += acc * dt; S.by += S.bv * dt;
  S.lean += (0 - S.lean) * Math.min(1, dt * 9);
  // braccia: tengono un attimo, poi tornano su morbide
  [S.l, S.r].forEach((a) => {
    if (a.hold > 0) { a.hold -= dt; a.v = lerp(a.v, 1, Math.min(1, dt * 40)); }
    else a.v = Math.max(0, a.v - dt * 4.5);
  });
  S.clickFx = Math.max(0, S.clickFx - dt * 3);
  S.scrollFx = Math.max(0, S.scrollFx - dt * 2);
  S.flashKey.forEach((k) => (k.l -= dt * 8)); S.flashKey = S.flashKey.filter((k) => k.l > 0);
  // sguardo morbido
  S.lx = lerp(S.lx, S.lookX, Math.min(1, dt * 8));
  S.ly = lerp(S.ly, S.lookY > 0.3 ? 1 : S.lookY < -0.3 ? -0.5 : 0, Math.min(1, dt * 8));
  // ammiccamento a onda
  S.nextBlink -= dt;
  if (S.nextBlink <= 0) { S.blinkT = 0.0001; S.nextBlink = 2 + Math.random() * 3.5; }
  if (S.blinkT > 0) { S.blinkT += dt; S.blinkP = Math.sin(Math.min(1, S.blinkT / 0.18) * Math.PI); if (S.blinkT > 0.18) { S.blinkT = 0; S.blinkP = 0; } }
  const sleeping = draw(now);
  if (S.wasSleeping && !sleeping) S.bv -= 22; // saltello al risveglio
  S.wasSleeping = sleeping;
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
