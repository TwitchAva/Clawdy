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

  hold(x, y) { this.activity = null; this.follow = null; this.bounces = 0; this.held = true; this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.ground = null; this.state = 'held'; }
  release(vx, vy) { this.held = false; this.vx = clamp(vx, -3000, 3000); this.vy = clamp(vy, -2600, 2600); this.ground = null; }
  // colpito da qualcosa (notifica, menu Start): schizza via nella direzione dx
  knock(dx, up, sp) { this.held = false; this.activity = null; this.follow = null; this.ground = null; this.bounces = 0; this.vx = dx * (sp != null ? sp : 1100 + rnd(0, 500)); this.vy = -(up || 650) - rnd(0, 200); this.dir = dx > 0 ? -1 : 1; this.jumped = true; }
  poke() { if (this.ground && !this.held) { this.vy = -650; this.vx = rnd(-50, 50); this.ground = null; this.follow = null; this.jumped = true; } }

  planJump(q, want) {
    const dy = this.y - q.top;
    if (dy < 4 || dy > REACH) return false;
    const v0 = Math.min(MAXV0, Math.sqrt(2 * G * (dy + 40)));
    if (v0 * v0 < 2 * G * dy) return false;
    const t = (v0 + Math.sqrt(v0 * v0 - 2 * G * dy)) / G;
    const lo = q.l + 24, hi = q.r - 24;
    if (hi <= lo) return false;
    const tx = want != null ? clamp(want, lo, hi) : clamp(this.x, lo, hi);
    const vx = (tx - this.x) / t;
    if (Math.abs(vx) > MAXVX) return false;
    this.vx = vx; this.vy = -v0; this.ground = null; this.follow = null; this.jumped = true;
    if (Math.abs(vx) > 5) this.dir = Math.sign(vx);
    return true;
  }

  // giunzione fra due monitor vicini (pavimenti attaccati): dove sono e quale pavimento c'è dall'altra parte
  seams(platforms, p) {
    const out = [];
    if (!p || !p.floor) return out;
    for (const q of platforms) {
      if (!q.floor || q.id === p.id) continue;
      // monitor attaccato a destra o a sinistra (anche con un po' di gioco o di dislivello fra i due)
      if (q.l >= p.r - 40 && q.l <= p.r + 40) out.push({ x: p.r, q, side: 1, land: q.l + HALF + 18 });
      else if (q.r <= p.l + 40 && q.r >= p.l - 40) out.push({ x: p.l, q, side: -1, land: q.r - HALF - 18 });
    }
    return out;
  }
  // salto lungo e giocoso: raggiunge qualsiasi piattaforma vicina (anche più bassa o alla stessa altezza), con un arco ampio
  planLongJump(q) {
    const lo = q.l + 28, hi = q.r - 28;
    if (hi <= lo) return false;
    const tx = clamp(this.x + rnd(-40, 40), lo, hi), dx = tx - this.x, dy = this.y - q.top;   // dy > 0: la meta è più in alto
    if (Math.abs(dx) < 50 || Math.abs(dx) > 900 || dy > REACH) return false;
    for (let k = 0; k < 6; k++) {
      const v0 = rnd(Math.sqrt(2 * G * Math.max(0, dy + 30)), MAXV0);
      const disc = v0 * v0 - 2 * G * dy;
      if (disc < 0) continue;
      const t = (v0 + Math.sqrt(disc)) / G, vx = dx / t;
      if (Math.abs(vx) > 620) continue;
      this.vx = vx; this.vy = -v0; this.ground = null; this.follow = null; this.jumped = true;
      if (Math.abs(vx) > 5) this.dir = Math.sign(vx);
      return true;
    }
    return false;
  }
  // piccolo salto fino a tx (non resta mai a cavallo di due schermi)
  hopTo(tx) {
    const T = 2 * 420 / G;
    this.vy = -420; this.vx = (tx - this.x) / T; this.ground = null; this.follow = null; this.activity = null;
    this.jumped = true; this.state = 'jump'; if (Math.abs(this.vx) > 5) this.dir = Math.sign(this.vx);
  }
  // un passo a terra: gestisce bordi, finestre vicine e muri. Ritorna false se bloccato.
  walkStep(dt, env, p, speed, canDrop, canJumpWall) {
    const { bounds: b, platforms } = env;
    const minX = b.x + HALF, maxX = b.x + b.w - HALF;
    this.vx = this.dir * speed;
    for (const sm of this.seams(platforms, p)) {      // sta per attraversare un monitor: salta oltre la giunzione
      if (this.keep && p.id === this.keep && sm.q.id !== this.keep && sm.side === this.dir && Math.abs(sm.x - this.x) < HALF + 10) { this.dir = -this.dir; this.vx = 0; return false; }   // resta dove stai lavorando
      if (sm.side === this.dir && Math.abs(sm.x - this.x) < HALF + 10 && this.ground) {
        if (sm.q.top < this.y - 30) {                               // l'altro monitor è più in alto: salto lungo, se non ci arriva torna indietro
          if (this.planJump(sm.q, sm.land)) return true;
          this.dir = -this.dir; this.vx = 0; return false;
        }
        this.hopTo(sm.land); return true;
      }
    }
    const nx = this.x + this.vx * dt;
    let blocked = false;
    if (nx < minX || nx > maxX) blocked = true;
    else if (nx < p.l - 4 || nx > p.r + 4) {
      const nb = platforms.find((q) => q.id !== p.id && nx >= q.l && nx <= q.r && (this.dir > 0 ? q.l <= p.r + 8 : q.r >= p.l - 8));
      if (nb && Math.abs(nb.top - this.y) <= STEP) { this.ground = { id: nb.id, l: nb.l, r: nb.r, top: nb.top, floor: !!nb.floor }; this.y = nb.top; }
      else if (nb && nb.top < this.y - STEP) { if (!(canJumpWall && Math.random() < 0.7 && this.planJump(nb))) blocked = true; }
      else if (p.floor) { if (nb && canDrop !== false) { this.ground = null; this.vy = 0; } else blocked = true; }
      else if (canDrop) { this.ground = null; this.vy = 0; }
      else blocked = true;
    }
    if (this.ground && !blocked) {
      for (const q of platforms) {
        if (q.id === p.id || q.floor) continue;
        const wall = q.top < this.y - STEP && q.bottom > this.y - BODY_H;
        const entering = nx > q.l - HALF * 0.6 && nx < q.r + HALF * 0.6;
        const inside = this.x > q.l - HALF * 0.6 && this.x < q.r + HALF * 0.6;
        if (wall && entering && !inside) { if (!(canJumpWall && Math.random() < 0.7 && this.planJump(q))) blocked = true; break; }
      }
    }
    if (blocked && this.ground) { this.dir = -this.dir; this.vx = 0; return false; }
    if (this.ground) this.x = nx;
    return true;
  }

  startActivity(env) {
    const pool = ['skate', 'skate', 'read', 'fish', 'juggle', 'coffee', 'jacks', 'moonwalk'];
    if (env.cursor) pool.push('chase', 'chase');
    const name = pool[Math.floor(Math.random() * pool.length)];
    const dur = { skate: [9, 15], chase: [6, 10], moonwalk: [4, 7], read: [8, 14], fish: [10, 16], juggle: [6, 9], coffee: [6, 9], jacks: [4, 7] }[name];
    this.activity = name; this.actT = rnd(dur[0], dur[1]); this.actStart = name; this.ollieT = rnd(1, 2.5);
    this.dir = name === 'chase' && env.cursor ? (Math.sign(env.cursor.x - this.x) || 1) : (Math.random() < 0.5 ? -1 : 1);
  }
  endAct(reason) { if (this.activity) this.actEnd = { name: this.activity, reason }; this.activity = null; this.timer = rnd(0.6, 1.6); this.action = 'idle'; }

  chooseAction(env) {
    if (env.bored && env.activities && Math.random() < 0.55) { this.startActivity(env); return; }
    const r = Math.random();
    if (env.playful && r >= 0.42 && env.platforms.length > 1) {        // voglia di giocare: salta in giro fra le finestre
      const here = this.ground && this.ground.id;
      const cands = env.platforms.filter((q) => q.id !== here && q.id !== 'toast' && Math.abs(((q.l + q.r) / 2) - this.x) < 1100);
      for (let i = cands.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [cands[i], cands[j]] = [cands[j], cands[i]]; }
      cands.sort((a, b) => (a.floor ? 1 : 0) - (b.floor ? 1 : 0) + (Math.random() - 0.5) * 0.6);   // preferisce le finestre al pavimento
      for (const q of cands.slice(0, 6)) if (this.planLongJump(q)) { this.action = 'idle'; this.timer = rnd(0.6, 1.4); return; }
    }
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
      landed: this.landed, jumped: this.jumped, impact: this.impact, onWindow: !!(this.ground && !this.ground.floor),
      activity: this.activity, moon: this.activity === 'moonwalk', actStart: this.actStart, actEnd: this.actEnd,
      onToast: !!(this.ground && this.ground.id === 'toast'), toastFall: this.toastFall, running: this.running }, extra);
  }

  // env: { bounds:{x,y,w,h}, spawn:{x,y}, platforms, typing, asleep, dancing, petting }
  tick(dt, env) {
    const { bounds: b, platforms } = env;
    const minX = b.x + HALF, maxX = b.x + b.w - HALF;
    if (!this.started || !Number.isFinite(this.x) || !Number.isFinite(this.y) || !Number.isFinite(this.vx) || !Number.isFinite(this.vy)) this.place(env.spawn.x, env.spawn.y);   // difesa: mai posizioni non valide
    this.landed = false; this.jumped = false; this.impact = 0; this.actStart = null; this.actEnd = null; this.toastFall = false; this.running = false;
    if (this.held) { this.state = 'held'; return this.out(); }

    // segue la piattaforma su cui sta: se la finestra sale lo porta con sé, se scende resta a mezz'aria e cade
    if (this.ground) {
      const p = platforms.find((q) => q.id === this.ground.id);
      if (!p) { if (this.ground.id === 'toast') this.toastFall = true; this.ground = null; this.vy = 0; }
      else if (p.toast && p.l - (this.ground.l0 != null ? this.ground.l0 : p.l) > 18) {    // la notifica scivola via: cade giù
        this.toastFall = true; this.ground = null; this.vy = 0; this.vx = 50 + rnd(0, 60); this.dir = 1;
      } else {
        if (!p.floor) this.x += p.l - this.ground.l;
        if (this.x < p.l - 6 || this.x > p.r + 6) { this.ground = null; this.vy = 0; }
        else if (!p.floor && p.top - this.y > 3) { this.follow = { id: p.id, l: p.l, t: 0 }; this.ground = null; this.vy = 0; }
        else { this.y = p.top; this.ground = { id: p.id, l: p.l, r: p.r, top: p.top, floor: !!p.floor, l0: this.ground.l0 != null ? this.ground.l0 : p.l }; }
      }
    }

    if (this.ground && this.ground.floor) {      // fermo o appena atterrato sulla giunzione: fa un saltino da una parte
      const gp = platforms.find((q) => q.id === this.ground.id);
      for (const sm of this.seams(platforms, gp)) {
        if (Math.abs(sm.x - this.x) < HALF + 4) { this.hopTo(sm.x - sm.side * (HALF + 18)); break; }
      }
    }

    if (this.ground) {
      const p = platforms.find((q) => q.id === this.ground.id);
      this.vy = 0;
      // incuriosito: se il cursore è su un altro monitor, lo raggiunge (e non va mai sul monitor dove non stai lavorando)
      const floors = platforms.filter((q) => q.floor);
      const cf = env.cursor ? floors.find((q) => env.cursor.x >= q.l && env.cursor.x < q.r) : null;
      const mf = floors.find((q) => this.x >= q.l && this.x < q.r);
      this.keep = cf && env.follow !== false ? cf.id : null;
      const curious = !!(env.follow !== false && cf && mf && cf.id !== mf.id && !env.asleep && !env.petting && floors.length > 1);
      if (curious) { this.curiousT = (this.curiousT || 0) + dt; } else this.curiousT = 0;
      const goalOn = !!(env.goal && !env.asleep && !env.petting);        // la notifica ha la precedenza su ballo e scrittura
      if (env.asleep || env.typing || env.petting || env.dancing) this.activity = null;
      if (curious) this.activity = null;
      if (curious && this.curiousT > 7 && cf) {          // nessuna strada a piedi (monitor sfalsati): ricompare dall'alto sul monitor giusto
        this.x = clamp(env.cursor.x, cf.l + HALF + 10, cf.r - HALF - 10); this.y = Math.max(env.bounds.y + BODY_H + 10, cf.top - 400); this.ground = null; this.vy = 0; this.vx = 0; this.curiousT = 0;
      } else if (curious) {
        this.dir = Math.sign((cf.l + cf.r) / 2 - this.x) || 1;
        this.walkStep(dt, env, p, 190, true, false); this.running = true;
        if (this.ground) this.state = 'walk';
      }
      else if (env.asleep) { this.state = 'sleep'; this.vx = 0; }
      else if (env.typing && !goalOn) { this.state = 'bongo'; this.vx = 0; }
      else if (env.petting) { this.state = 'idle'; this.vx = 0; }
      else if (env.dancing && !goalOn) { this.state = 'dance'; this.vx = 0; }
      else {
        const goalQ = env.goal ? platforms.find((q) => q.id === env.goal) : null;
        if (this.ground.id === 'toast') { this.activity = null; this.vx = 0; this.state = 'idle'; }   // resta in piedi sulla notifica finché c'è
        else if (goalQ && this.ground.id !== goalQ.id && this.y - goalQ.top > 10 && this.y - goalQ.top < REACH) {
          // corre verso la notifica e ci salta sopra appena può
          this.activity = null;
          if (this.planJump(goalQ)) { this.action = 'idle'; this.timer = 1; }
          else { this.dir = Math.sign((goalQ.l + goalQ.r) / 2 - this.x) || 1; this.walkStep(dt, env, p, 460, false, false); this.running = true; if (this.ground) this.state = 'walk'; }
        } else {
        // attività di noia (skate, lettura, pesca...)
        if (this.activity) {
          this.actT -= dt;
          const a = this.activity;
          if (this.actT <= 0) this.endAct('done');
          else if (a === 'skate' || a === 'moonwalk') {
            this.walkStep(dt, env, p, a === 'skate' ? 230 : 55, false, false);
            if (this.ground) {
              this.state = a === 'skate' ? 'skate' : 'walk';
              if (a === 'skate') {
                this.ollieT -= dt;
                if (this.ollieT <= 0) { this.vy = -480; this.vx = this.dir * 230; this.ground = null; this.jumped = true; this.ollieT = rnd(1.6, 3.8); }
              }
            }
          } else if (a === 'chase') {
            const cur = env.cursor;
            if (!cur) this.endAct('stuck');
            else if (Math.abs(cur.x - this.x) < 36) { this.poke(); this.endAct('caught'); }
            else {
              this.dir = Math.sign(cur.x - this.x) || 1;
              if (!this.walkStep(dt, env, p, 150, false, true)) this.endAct('stuck');
              else if (this.ground) this.state = 'walk';
            }
          } else { this.vx = 0; this.state = 'act'; }
        }
        if (!this.activity) {
          this.timer -= dt;
          if (this.timer <= 0) this.chooseAction(env);
          if (!this.activity && this.ground && this.action === 'walk') this.walkStep(dt, env, p, WALK, this.dropOk, true);
          else if (!this.activity) this.vx = 0;
          if (!this.activity && this.ground) this.state = this.action === 'walk' && Math.abs(this.vx) > 1 ? 'walk' : 'idle';
        }
        }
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
      if (this.y > b.y + b.h + 300 || !(this.y < 1e6)) {   // caduto fuori da ogni schermo (tra due monitor, sotto tutto): ricompare dall'alto sul pavimento più vicino
        const fl = platforms.filter((q) => q.floor);
        let f = null;
        for (const q of fl) { const d = this.x < q.l ? q.l - this.x : this.x > q.r ? this.x - q.r : 0; if (!f || d < f.d) f = { q, d }; }
        this.x = f ? clamp(this.x, f.q.l + HALF + 10, f.q.r - HALF - 10) : clamp(this.x, minX, maxX);
        this.y = b.y + BODY_H + 5; this.vy = 0; this.vx = 0; this.follow = null; this.ground = null;
      }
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
