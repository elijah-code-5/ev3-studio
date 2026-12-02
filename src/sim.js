/* EV3 robot simulator core: pure JS, no DOM and no Three.js, so it can be tested headless.
   Units: centimetres, seconds, degrees. Floor plane is (x, z). Heading 0 = facing -z ("north"),
   heading grows clockwise seen from above. Forward vector = (sin h, -cos h). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EV3Sim = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const RAD = Math.PI / 180;
  const COLOR_IDS = { none: 0, black: 1, blue: 2, green: 3, yellow: 4, red: 5, white: 6, brown: 7 };
  const COLOR_NAMES = Object.keys(COLOR_IDS);
  const REFLECT = { none: 0, black: 4, blue: 20, green: 30, yellow: 75, red: 60, white: 95, brown: 15 };

  /* ----- arenas ----- */
  const ARENAS = {
    empty: { name: 'Empty floor', size: [240, 240], boxes: [], lines: [], patches: [] },
    wall: { name: 'Wall ahead', size: [240, 240], boxes: [{ x: 0, z: -70, w: 120, d: 6, h: 12, color: 'red' }], lines: [], patches: [] },
    line: {
      name: 'Line track', size: [240, 240], boxes: [],
      lines: (() => {
        // a rounded-rectangle loop drawn as segments, 3 cm wide black tape
        const pts = [[-70, -50], [70, -50], [70, 50], [-70, 50], [-70, -50]];
        const out = [];
        for (let i = 0; i < pts.length - 1; i++) out.push({ x1: pts[i][0], z1: pts[i][1], x2: pts[i + 1][0], z2: pts[i + 1][1], width: 3, color: 'black' });
        return out;
      })(),
      patches: [{ x: 0, z: 50, w: 10, d: 10, color: 'green' }],
    },
    maze: {
      name: 'Box maze', size: [240, 240],
      boxes: [
        { x: -40, z: -30, w: 6, d: 90, h: 12, color: 'blue' },
        { x: 40, z: 30, w: 6, d: 90, h: 12, color: 'blue' },
        { x: 0, z: -75, w: 60, d: 6, h: 12, color: 'blue' },
      ],
      lines: [], patches: [],
    },
  };

  function rayBox(ox, oz, dx, dz, b) {
    // slab test against axis-aligned box centred at (b.x, b.z) of size (w, d). Returns distance or Infinity.
    const minx = b.x - b.w / 2, maxx = b.x + b.w / 2, minz = b.z - b.d / 2, maxz = b.z + b.d / 2;
    let t0 = 0, t1 = Infinity;
    for (const [o, d, mn, mx] of [[ox, dx, minx, maxx], [oz, dz, minz, maxz]]) {
      if (Math.abs(d) < 1e-9) { if (o < mn || o > mx) return Infinity; continue; }
      let a = (mn - o) / d, c = (mx - o) / d;
      if (a > c) [a, c] = [c, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, c);
      if (t0 > t1) return Infinity;
    }
    return t0;
  }

  function distToSegment(px, pz, s) {
    const vx = s.x2 - s.x1, vz = s.z2 - s.z1;
    const l2 = vx * vx + vz * vz || 1;
    let t = ((px - s.x1) * vx + (pz - s.z1) * vz) / l2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (s.x1 + t * vx), pz - (s.z1 + t * vz));
  }

  class Sim {
    constructor(opts = {}) {
      this.cfg = Object.assign({
        wheelDiameter: 5.6,   // cm
        track: 12,            // cm between wheels
        radius: 8,            // cm, body circle used for collisions
        leftPort: 'B', rightPort: 'C',
        maxRps: 2.6,          // motor revolutions per second at 100 % power
        usOffset: 6,          // ultrasonic sensor ahead of centre (cm)
        colorOffset: 7,       // colour sensor ahead of centre (cm), looks at the floor
        ports: { touch: '1', gyro: '2', color: '3', ultra: '4' },
      }, opts.cfg || {});
      this.setArena(opts.arena || 'empty');
      this.reset();
    }

    setArena(name) {
      this.arenaName = ARENAS[name] ? name : 'empty';
      this.arena = ARENAS[this.arenaName];
    }

    reset() {
      this.pose = { x: 0, z: 40, h: 0 };
      this.time = 0;
      this.motors = { A: this._m(), B: this._m(), C: this._m(), D: this._m() };
      this.waiters = [];
      this.jobs = [];
      this.gyroBias = 0;
      this.rate = 0;
      this.touching = false;
      this.log = [];
    }
    _m() { return { power: 0, on: false, count: 0 }; }

    setPower(port, power) { const m = this.motors[port]; if (m) { m.power = Math.max(-100, Math.min(100, power)); m.on = power !== 0; } }
    stop(port) { if (port) { const m = this.motors[port]; if (m) { m.power = 0; m.on = false; } } else Object.keys(this.motors).forEach((p) => this.stop(p)); }
    resetCount(port) { this.motors[port].count = 0; }

    /* Run motors at the given powers until the lead motor has turned `degrees`, then stop them. */
    runJob(ports, powers, lead, degrees) {
      return new Promise((resolve) => {
        ports.forEach((q, i) => this.setPower(q, powers[i]));
        this.jobs.push({ ports, lead, remaining: Math.max(0, degrees), resolve });
      });
    }

    /* ----- physics ----- */
    tick(dt) {
      // sub-step so fast motion cannot tunnel through walls
      const n = Math.max(1, Math.ceil(dt / (1 / 120)));
      const h = dt / n;
      for (let i = 0; i < n; i++) this._step(h);
      this.time += dt;
      const ready = [];
      this.waiters = this.waiters.filter((w) => (w.until <= this.time + 1e-9 ? (ready.push(w), false) : true));
      ready.forEach((w) => w.resolve());
    }

    _step(dt) {
      const c = this.cfg, R = c.wheelDiameter / 2;
      const degPerSec = (m) => (m.power / 100) * c.maxRps * 360;
      // a "run for N degrees" job ends exactly on target, like the real motor controller
      let f = 1;
      for (const j of this.jobs) {
        const sp = Math.abs(degPerSec(this.motors[j.lead])) * dt;
        if (sp > j.remaining) f = Math.min(f, j.remaining / sp);
      }
      const e = dt * f;
      const L = this.motors[c.leftPort], Rm = this.motors[c.rightPort];
      for (const m of Object.values(this.motors)) m.count += degPerSec(m) * e;
      const vl = degPerSec(L) * RAD * R, vr = degPerSec(Rm) * RAD * R;
      const v = (vl + vr) / 2;
      const dh = ((vl - vr) / c.track) / RAD; // deg/s, clockwise positive
      const p = this.pose;
      p.h += dh * e;
      this.rate = dh;
      const fx = Math.sin(p.h * RAD), fz = -Math.cos(p.h * RAD);
      p.x += fx * v * e;
      p.z += fz * v * e;
      this._collide();
      for (const j of this.jobs.slice()) {
        j.remaining -= Math.abs(degPerSec(this.motors[j.lead])) * e;
        if (j.remaining <= 1e-6) {
          this.jobs.splice(this.jobs.indexOf(j), 1);
          j.ports.forEach((q) => this.stop(q));
          j.resolve();
        }
      }
    }

    _collide() {
      const p = this.pose, r = this.cfg.radius;
      const half = this.arena.size.map((s) => s / 2);
      // arena border
      if (p.x < -half[0] + r) p.x = -half[0] + r;
      if (p.x > half[0] - r) p.x = half[0] - r;
      if (p.z < -half[1] + r) p.z = -half[1] + r;
      if (p.z > half[1] - r) p.z = half[1] - r;
      for (const b of this.arena.boxes) {
        const cx = Math.max(b.x - b.w / 2, Math.min(p.x, b.x + b.w / 2));
        const cz = Math.max(b.z - b.d / 2, Math.min(p.z, b.z + b.d / 2));
        let dx = p.x - cx, dz = p.z - cz;
        const d = Math.hypot(dx, dz);
        if (d < r) {
          if (d < 1e-6) { dx = 0; dz = -1; } else { dx /= d; dz /= d; }
          p.x = cx + dx * r; p.z = cz + dz * r;
        }
      }
    }

    /* ----- sensors ----- */
    _fwd() { const h = this.pose.h * RAD; return [Math.sin(h), -Math.cos(h)]; }

    touch() {
      const [fx, fz] = this._fwd();
      const px = this.pose.x + fx * (this.cfg.radius + 0.6), pz = this.pose.z + fz * (this.cfg.radius + 0.6);
      const half = this.arena.size.map((s) => s / 2);
      if (Math.abs(px) >= half[0] || Math.abs(pz) >= half[1]) return 1;
      for (const b of this.arena.boxes) {
        if (px >= b.x - b.w / 2 && px <= b.x + b.w / 2 && pz >= b.z - b.d / 2 && pz <= b.z + b.d / 2) return 1;
      }
      return 0;
    }

    ultrasonic() {
      const [fx, fz] = this._fwd();
      const ox = this.pose.x + fx * this.cfg.usOffset, oz = this.pose.z + fz * this.cfg.usOffset;
      let best = Infinity;
      for (const b of this.arena.boxes) best = Math.min(best, rayBox(ox, oz, fx, fz, b));
      // arena border as four thin boxes
      const [hw, hd] = this.arena.size.map((s) => s / 2);
      for (const b of [{ x: 0, z: -hd - 1, w: hw * 2 + 4, d: 2 }, { x: 0, z: hd + 1, w: hw * 2 + 4, d: 2 }, { x: -hw - 1, z: 0, w: 2, d: hd * 2 + 4 }, { x: hw + 1, z: 0, w: 2, d: hd * 2 + 4 }]) best = Math.min(best, rayBox(ox, oz, fx, fz, b));
      return Math.min(255, Math.round(best * 10) / 10);
    }

    floorColor() {
      const [fx, fz] = this._fwd();
      const x = this.pose.x + fx * this.cfg.colorOffset, z = this.pose.z + fz * this.cfg.colorOffset;
      for (const p of this.arena.patches) if (Math.abs(x - p.x) <= p.w / 2 && Math.abs(z - p.z) <= p.d / 2) return p.color;
      for (const s of this.arena.lines) if (distToSegment(x, z, s) <= s.width / 2) return s.color;
      return 'white';
    }
    colorId() { return COLOR_IDS[this.floorColor()] || 0; }
    reflected() { return REFLECT[this.floorColor()]; }
    gyroAngle() { return Math.round((this.pose.h - this.gyroBias) * 10) / 10; }
    gyroReset() { this.gyroBias = this.pose.h; }

    /* generic reading used by the runner */
    read(type, mode) {
      switch (type) {
        case 'touch': return this.touch();
        case 'ultra': return mode === 'Presence' ? (this.ultrasonic() < 100 ? 1 : 0) : this.ultrasonic();
        case 'color': return mode === 'Measure Color' ? this.colorId() : this.reflected();
        case 'gyro': return mode === 'Measure Rate' ? Math.round(this.rate) : this.gyroAngle();
        case 'ir': return Math.min(100, Math.round(this.ultrasonic() / 2.5));
        case 'timer': return Math.round(this.time * 1000);
        default: return 0;
      }
    }

    /* ----- time ----- */
    sleep(sec) {
      return new Promise((resolve) => { this.waiters.push({ until: this.time + Math.max(0, sec), resolve }); });
    }
    abort() {
      const w = this.waiters; this.waiters = []; w.forEach((x) => x.resolve());
      const j = this.jobs; this.jobs = []; j.forEach((x) => x.resolve());
    }
  }

  return { Sim, ARENAS, COLOR_IDS, COLOR_NAMES, REFLECT };
});
