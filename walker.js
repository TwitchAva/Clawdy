// Logica di movimento di Clawdy (pura, senza Electron: testabile da sola).
// Coordinate in pixel logici (DIP). y = piedi, x = centro del corpo.
const G = 1800, WALK = 80, HALF = 30, BODY_H = 45, STEP = 14, MAXV0 = 1300, MAXVX = 260, REACH = 460;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

class Walker {
  constructor() {
    this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.dir = 1; this.state = 'fall';
    this.ground = null; this.action = 'idle'; this.timer = 1; this.dropOk = false; this.started = false; this.held = false; this.bounces = 0;
  }

  place(x, y) { this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.ground = null; this.started = true; }

  hold(x, y) { this.follow = null; this.bounces = 0; this.held = true; this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.ground = null; this.state = 'held'; }
  release(vx, vy) { this.held = false; this.vx = clamp(vx, -3000, 3000); this.vy = clamp(vy, -2600, 2600); this.ground = null; }
  poke() { if (this.ground && !this.held) { this.vy = -650; this.vx = rnd(-50, 50); this.ground = null; this.follow = null; this.jumped = true; } }

  planJump(q) {
    const dy = this.y - q.top;
    if (dy < 4 || dy > REACH) return false;
    const v0 = Math.min(MAXV0, Math.sqrt(2 * G * (dy + 40)));
    if (v0 * v0 < 2 * G * dy) return false;
    const t = (v0 + Math.sqrt(v0 * v0 - 2 * G * dy)) / G;
    const lo = q.l + 24, hi = q.r - 24;
    if (hi <= lo) return false;
    const tx = clamp(this.x, lo, hi);
    const vx = (tx - this.x) / t;
    if (Math.abs(vx) > MAXVX) return false;
    this.vx = vx; this.vy = -v0; this.ground = null; this.follow = null; this.jumped = true;
    if (Math.abs(vx) > 5) this.dir = Math.sign(vx);
    return true;
  }

  chooseAction(env) {
    const r = Math.random();
    if (r < 0.58) {
      this.action = 'walk'; this.dir = Math.random() < 0.5 ? -1 : 1; this.timer = rnd(2, 6); this.dropOk = Math.random() < 0.5;
    } else if (r < 0.78) {
      this.action = 'idle'; this.timer = rnd(0.8, 2.2);
    } else {
      const cands = env.platforms.filter((q) => q.id !== (this.ground && this.ground.id) && this.y - q.top > 20 && this.y - q.top < REACH);
      for (let i = cands.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [cands[i], cands[j]] = [cands[j], cands[i]]; }
      for (const q of cands) if (this.planJump(q)) { this.action = 'idle'; this.timer = 1; return; }
      this.vy = -450; this.vx = rnd(-60, 60); this.ground = null; this.follow = null; this.jumped = true;
      if (Math.abs(this.vx) > 5) this.dir = Math.sign(this.vx);
    }
  }

  out(extra) {
    return Object.assign({ x: this.x, y: this.y, dir: this.dir, state: this.state, vy: this.vy,
      landed: this.landed, jumped: this.jumped, impact: this.impact, onWindow: !!(this.ground && !this.ground.floor) }, extra);
  }

  // env: { bounds:{x,y,w,h}, spawn:{x,y}, platforms, typing, asleep, dancing, petting }
  tick(dt, env) {
    const { bounds: b, platforms } = env;
    const minX = b.x + HALF, maxX = b.x + b.w - HALF;
    if (!this.started || !Number.isFinite(this.x) || !Number.isFinite(this.y) || !Number.isFinite(this.vx) || !Number.isFinite(this.vy)) this.place(env.spawn.x, env.spawn.y);   // difesa: mai posizioni non valide
    this.landed = false; this.jumped = false; this.impact = 0;
    if (this.held) { this.state = 'held'; return this.out(); }

    // segue la piattaforma su cui sta: se la finestra sale lo porta con sé, se scende resta a mezz'aria e cade
    if (this.ground) {
      const p = platforms.find((q) => q.id === this.ground.id);
      if (!p) { this.ground = null; this.vy = 0; }
      else {
        if (!p.floor) this.x += p.l - this.ground.l;
        if (this.x < p.l - 6 || this.x > p.r + 6) { this.ground = null; this.vy = 0; }
        else if (!p.floor && p.top - this.y > 3) { this.follow = { id: p.id, l: p.l, t: 0 }; this.ground = null; this.vy = 0; }
        else { this.y = p.top; this.ground = { id: p.id, l: p.l, r: p.r, top: p.top, floor: !!p.floor }; }
      }
    }

    if (this.ground) {
      const p = platforms.find((q) => q.id === this.ground.id);
      this.vy = 0;
      if (env.asleep) { this.state = 'sleep'; this.vx = 0; }
      else if (env.typing) { this.state = 'bongo'; this.vx = 0; }
      else if (env.petting) { this.state = 'idle'; this.vx = 0; }
      else if (env.dancing) { this.state = 'dance'; this.vx = 0; }
      else {
        this.timer -= dt;
        if (this.timer <= 0) this.chooseAction(env);
        if (this.ground && this.action === 'walk') {
          this.vx = this.dir * WALK;
          const nx = this.x + this.vx * dt;
          let blocked = false;
          if (nx < minX || nx > maxX) blocked = true;
          else if (nx < p.l - 4 || nx > p.r + 4) {
            // bordo della piattaforma: c'è una vicina?
            const nb = platforms.find((q) => q.id !== p.id && nx >= q.l && nx <= q.r && (this.dir > 0 ? q.l <= p.r + 8 : q.r >= p.l - 8));
            if (nb && Math.abs(nb.top - this.y) <= STEP) { this.ground = { id: nb.id, l: nb.l, r: nb.r, top: nb.top, floor: !!nb.floor }; this.y = nb.top; }
            else if (nb && nb.top < this.y - STEP) { if (!(Math.random() < 0.7 && this.planJump(nb))) blocked = true; }
            else if (p.floor) { if (nb) { this.ground = null; this.vy = 0; } else blocked = true; }
            else if (this.dropOk) { this.ground = null; this.vy = 0; }
            else blocked = true;
          }
          if (this.ground && !blocked) {
            for (const q of platforms) {
              if (q.id === p.id || q.floor) continue;
              const wall = q.top < this.y - STEP && q.bottom > this.y - BODY_H;
              const entering = nx > q.l - HALF * 0.6 && nx < q.r + HALF * 0.6;
              const inside = this.x > q.l - HALF * 0.6 && this.x < q.r + HALF * 0.6;
              if (wall && entering && !inside) { if (!(Math.random() < 0.7 && this.planJump(q))) blocked = true; break; }
            }
          }
          if (blocked && this.ground) { this.dir = -this.dir; this.vx = 0; }
          else if (this.ground) this.x = nx;
        } else this.vx = 0;
        if (this.ground) this.state = this.action === 'walk' && Math.abs(this.vx) > 1 ? 'walk' : 'idle';
      }
    }

    if (!this.ground) {
      if (this.follow) { // in caduta da una finestra che si muove: continua a seguirla in orizzontale
        const fp = platforms.find((q) => q.id === this.follow.id);
        this.follow.t += dt;
        if (fp && this.follow.t < 2) { this.x += fp.l - this.follow.l; this.follow.l = fp.l; } else this.follow = null;
      }
      const py = this.y;
      this.vy += G * dt; this.y += this.vy * dt; this.x += this.vx * dt;
      if (this.x < minX) { this.x = minX; this.vx = Math.abs(this.vx) > 80 ? Math.abs(this.vx) * 0.5 : 0; }   // rimbalza sulle pareti dello schermo
      if (this.x > maxX) { this.x = maxX; this.vx = Math.abs(this.vx) > 80 ? -Math.abs(this.vx) * 0.5 : 0; }
      if (Math.abs(this.vx) > 5) this.dir = Math.sign(this.vx);
      if (this.y - BODY_H < b.y) { this.y = b.y + BODY_H; this.vy = Math.abs(this.vy) * 0.5; }   // soffitto: rimbalza
      if (this.vy > 0) {
        let best = null;
        for (const q of platforms) if (this.x >= q.l + 4 && this.x <= q.r - 4 && py <= q.top + 0.5 && this.y >= q.top) { if (!best || q.top < best.top) best = q; }
        if (best) {
          const imp = this.vy;
          this.impact = imp; this.y = best.top; this.landed = true;
          this.follow = null;
          if (imp > 520 && this.bounces < 3) {          // rimbalzo: risale con meno energia
            this.bounces++; this.vy = -imp * 0.45; this.vx *= 0.7; this.state = 'jump';
          } else {
            this.bounces = 0; this.vy = 0; this.vx = 0;
            this.ground = { id: best.id, l: best.l, r: best.r, top: best.top, floor: !!best.floor };
            this.action = 'idle'; this.timer = rnd(0.3, 1.0); this.state = 'idle';
          }
        }
      }
      if (!this.ground) {
        this.state = this.vy < 0 ? 'jump' : 'fall';
        if (this.y > b.y + b.h + 400) { this.place(env.spawn.x, env.spawn.y); } // caduto fuori dal mondo: ricomincia dall'alto
      }
    }
    return this.out();
  }
}

module.exports = { Walker };
