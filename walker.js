// Logica di movimento di Clawdy (pura, senza Electron: testabile da sola).
// Coordinate in pixel logici (DIP). y = posizione dei piedi, x = centro del corpo.
const G = 1800;        // gravità
const WALK = 80;       // velocità di camminata
const HALF = 30;       // mezza larghezza dello sprite (per i muri)
const BODY_H = 45;     // altezza dello sprite
const STEP = 14;       // gradino che si supera senza saltare
const MAXV0 = 1300;    // salto massimo
const MAXVX = 260;     // velocità orizzontale massima in salto
const REACH = 460;     // dislivello massimo che affronta saltando

const rnd = (a, b) => a + Math.random() * (b - a);

class Walker {
  constructor() {
    this.x = 0; this.y = 0; this.vx = 0; this.vy = 0;
    this.dir = 1; this.state = 'fall'; this.ground = null;
    this.action = 'idle'; this.timer = 1; this.dropOk = false; this.started = false;
  }

  place(wa) { this.x = wa.x + wa.w - 120; this.y = wa.y; this.vy = 0; this.ground = null; this.started = true; }

  // Prova a pianificare un salto verso la piattaforma q. Ritorna true se fattibile.
  planJump(q, platforms) {
    const dy = this.y - q.top; // >0: la meta è più in alto
    if (dy < 4 || dy > REACH) return false;
    const v0 = Math.min(MAXV0, Math.sqrt(2 * G * (dy + 40)));
    if (v0 * v0 < 2 * G * dy) return false;
    const t = (v0 + Math.sqrt(v0 * v0 - 2 * G * dy)) / G;
    const lo = q.l + 24, hi = q.r - 24;
    if (hi <= lo) return false;
    const tx = Math.min(hi, Math.max(lo, this.x));
    const vx = (tx - this.x) / t;
    if (Math.abs(vx) > MAXVX) return false;
    this.vx = vx; this.vy = -v0; this.ground = null; this.jumped = true;
    if (Math.abs(vx) > 5) this.dir = Math.sign(vx);
    return true;
  }

  chooseAction(env) {
    const r = Math.random();
    if (r < 0.45) {
      this.action = 'walk'; this.dir = Math.random() < 0.5 ? -1 : 1;
      this.timer = rnd(1.5, 4); this.dropOk = Math.random() < 0.5;
    } else if (r < 0.65) {
      this.action = 'idle'; this.timer = rnd(1, 3);
    } else {
      const cands = env.platforms.filter((q) => q.id !== (this.ground && this.ground.id) && this.y - q.top > 20 && this.y - q.top < REACH);
      for (let i = cands.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [cands[i], cands[j]] = [cands[j], cands[i]]; }
      for (const q of cands) if (this.planJump(q, env.platforms)) { this.action = 'idle'; this.timer = 1; return; }
      // saltello sul posto
      this.vy = -450; this.vx = rnd(-60, 60); this.ground = null; this.jumped = true;
      if (Math.abs(this.vx) > 5) this.dir = Math.sign(this.vx);
    }
  }

  tick(dt, env) {
    const { wa, platforms } = env;
    const minX = wa.x + HALF, maxX = wa.x + wa.w - HALF;
    if (!this.started) this.place(wa);
    this.landed = false; this.jumped = false; this.impact = 0;

    // 1. segue la piattaforma su cui sta (se la finestra si sposta, lui viaggia con lei)
    if (this.ground) {
      const p = platforms.find((q) => q.id === this.ground.id);
      if (!p || this.x < p.l - 6 || this.x > p.r + 6) { this.ground = null; this.vy = 0; }
      else {
        if (p.id !== 'floor') this.x += p.l - this.ground.l;
        this.y = p.top; this.ground = { id: p.id, l: p.l, r: p.r, top: p.top };
      }
    }

    if (this.ground) {
      const p = platforms.find((q) => q.id === this.ground.id);
      this.vy = 0;
      if (env.asleep) { this.state = 'sleep'; this.vx = 0; }
      else if (env.typing) { this.state = 'bongo'; this.vx = 0; }
      else {
        this.timer -= dt;
        if (this.timer <= 0) this.chooseAction(env);
        if (this.ground && this.action === 'walk') {
          this.vx = this.dir * WALK;
          const nx = this.x + this.vx * dt;
          let blocked = false;
          if (nx < minX || nx > maxX) blocked = true;
          else if (nx < p.l - 4 || nx > p.r + 4) {
            if (p.id !== 'floor' && this.dropOk) { this.ground = null; this.vy = 0; }
            else blocked = true;
          }
          if (this.ground && !blocked) {
            for (const q of platforms) {
              if (q.id === p.id || q.id === 'floor') continue;
              const wall = q.top < this.y - STEP && q.bottom > this.y - BODY_H;
              const entering = nx > q.l - HALF * 0.6 && nx < q.r + HALF * 0.6;
              const inside = this.x > q.l - HALF * 0.6 && this.x < q.r + HALF * 0.6;
              if (wall && entering && !inside) {
                if (Math.random() < 0.7 && this.planJump(q, platforms)) { blocked = false; break; }
                blocked = true; break;
              }
            }
          }
          if (blocked && this.ground) { this.dir = -this.dir; this.vx = 0; }
          else if (this.ground) this.x = nx;
        } else this.vx = 0;
        if (this.ground) this.state = this.action === 'walk' && Math.abs(this.vx) > 1 ? 'walk' : 'idle';
      }
    }

    // 2. in aria
    if (!this.ground) {
      const py = this.y;
      this.vy += G * dt;
      this.y += this.vy * dt;
      this.x += this.vx * dt;
      if (this.x < minX) { this.x = minX; this.vx = 0; }
      if (this.x > maxX) { this.x = maxX; this.vx = 0; }
      if (this.vy > 0) {
        let best = null;
        for (const q of platforms) {
          if (this.x >= q.l + 4 && this.x <= q.r - 4 && py <= q.top + 0.5 && this.y >= q.top) {
            if (!best || q.top < best.top) best = q;
          }
        }
        if (best) {
          this.impact = this.vy; this.y = best.top; this.vy = 0; this.vx = 0; this.landed = true;
          this.ground = { id: best.id, l: best.l, r: best.r, top: best.top };
          this.action = 'idle'; this.timer = rnd(0.4, 1.5); this.state = 'idle';
        }
      }
      if (!this.ground) this.state = this.vy < 0 ? 'jump' : 'fall';
    }
    return { x: this.x, y: this.y, dir: this.dir, state: this.state, vy: this.vy, landed: this.landed, jumped: this.jumped, impact: this.impact };
  }
}

module.exports = { Walker };
