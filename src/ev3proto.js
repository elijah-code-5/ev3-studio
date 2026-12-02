/* LEGO EV3 "direct command" protocol (public EV3 Firmware / Communication docs) and a backend that lets
   the program runner drive a real brick over any transport that can write()/read() whole frames.
   NOTE: written from the public protocol description and tested against a mock brick only. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EV3Proto = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const OP = {
    UI_READ: 0x81, UI_WRITE: 0x82, SOUND: 0x94, INPUT_DEVICE: 0x99,
    OUT_STOP: 0xA3, OUT_POWER: 0xA4, OUT_START: 0xA6, OUT_CLR_COUNT: 0xB2, OUT_GET_COUNT: 0xB3,
  };
  const SUB = { SOUND_TONE: 0x01, SOUND_BREAK: 0x00, UI_GET_VBATT: 0x01, UI_LED: 0x1B, IN_CLR_CHANGES: 0x1A, IN_READY_SI: 0x1D };
  const TYPE = { touch: 16, color: 29, ultra: 30, gyro: 32, ir: 33 };
  const PORT_MASK = { A: 1, B: 2, C: 4, D: 8 };
  const PORT_INDEX = { A: 0, B: 1, C: 2, D: 3 };

  /* ---- parameter encoders ---- */
  const LC0 = (v) => [v & 0x3F];
  const LC1 = (v) => [0x81, v & 0xFF];
  const LC2 = (v) => [0x82, v & 0xFF, (v >> 8) & 0xFF];
  const LC4 = (v) => [0x83, v & 0xFF, (v >> 8) & 0xFF, (v >> 16) & 0xFF, (v >> 24) & 0xFF];
  const lc = (v) => (v >= -32 && v <= 31 ? LC0(v) : v >= -128 && v <= 127 ? LC1(v) : v >= -32768 && v <= 32767 ? LC2(v) : LC4(v));
  const GV0 = (off) => [0x60 | (off & 0x1F)];

  /* ---- framing ---- */
  function packet(msgCnt, { reply = true, globals = 0, locals = 0 } = {}, code = []) {
    const body = [msgCnt & 0xFF, (msgCnt >> 8) & 0xFF, reply ? 0x00 : 0x80,
      globals & 0xFF, ((locals & 0x3F) << 2) | ((globals >> 8) & 0x03), ...code];
    return Uint8Array.from([body.length & 0xFF, (body.length >> 8) & 0xFF, ...body]);
  }
  function parseReply(frame) {
    const len = frame[0] | (frame[1] << 8);
    if (frame.length < len + 2) throw new Error('short EV3 reply');
    const cnt = frame[2] | (frame[3] << 8);
    const status = frame[4];
    return { cnt, ok: status === 0x02, status, data: frame.slice(5, len + 2) };
  }
  const f32 = (d, o = 0) => new DataView(d.buffer, d.byteOffset, d.byteLength).getFloat32(o, true);
  const i32 = (d, o = 0) => new DataView(d.buffer, d.byteOffset, d.byteLength).getInt32(o, true);

  /* ---- command builders (bytecode only) ---- */
  const cmds = {
    motorPower: (mask, power) => [OP.OUT_POWER, ...lc(0), ...lc(mask), ...lc(Math.round(power))],
    motorStart: (mask) => [OP.OUT_START, ...lc(0), ...lc(mask)],
    motorStop: (mask, brake = 1) => [OP.OUT_STOP, ...lc(0), ...lc(mask), ...lc(brake)],
    motorClear: (mask) => [OP.OUT_CLR_COUNT, ...lc(0), ...lc(mask)],
    getCount: (idx) => [OP.OUT_GET_COUNT, ...lc(0), ...lc(idx), ...GV0(0)],
    tone: (vol, freq, ms) => [OP.SOUND, SUB.SOUND_TONE, ...lc(vol), ...lc(Math.round(freq)), ...lc(Math.round(ms))],
    led: (pattern) => [OP.UI_WRITE, SUB.UI_LED, ...lc(pattern)],
    readSI: (port, type, mode) => [OP.INPUT_DEVICE, SUB.IN_READY_SI, ...lc(0), ...lc(port - 1), ...lc(type), ...lc(mode), ...lc(1), ...GV0(0)],
    clrChanges: (port) => [OP.INPUT_DEVICE, SUB.IN_CLR_CHANGES, ...lc(0), ...lc(port - 1)],
    battery: () => [OP.UI_READ, SUB.UI_GET_VBATT, ...GV0(0)],
  };

  /* ---- link: one request in flight at a time ---- */
  class EV3Link {
    constructor(transport, { timeoutMs = 3000 } = {}) {
      this.t = transport; this.cnt = 1; this.timeoutMs = timeoutMs; this.chain = Promise.resolve();
    }
    _withTimeout(p) {
      let timer;
      const to = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('EV3 did not answer (timeout)')), this.timeoutMs); });
      return Promise.race([p, to]).finally(() => clearTimeout(timer));
    }
    send(code, { globals = 0, reply = true } = {}) {
      const job = async () => {
        const id = this.cnt = (this.cnt % 0xFFFF) + 1;
        await this.t.write(packet(id, { reply, globals }, code));
        if (!reply) return null;
        for (let i = 0; i < 6; i++) {
          const r = parseReply(await this._withTimeout(this.t.read()));
          if (r.cnt !== id) continue;            // stale frame, keep reading
          if (!r.ok) throw new Error('EV3 reported an error for the command');
          return r.data;
        }
        throw new Error('EV3 reply did not match the request');
      };
      const run = this.chain.then(job, job);
      this.chain = run.catch(() => {});
      return run;
    }
    async motorPower(mask, p) { await this.send(cmds.motorPower(mask, p), { reply: false }); }
    async motorStart(mask) { await this.send(cmds.motorStart(mask), { reply: false }); }
    async motorStop(mask, brake = 1) { await this.send(cmds.motorStop(mask, brake), { reply: false }); }
    async motorClear(mask) { await this.send(cmds.motorClear(mask), { reply: false }); }
    async getCount(port) { return i32(await this.send(cmds.getCount(PORT_INDEX[port]), { globals: 4 })); }
    async tone(vol, f, ms) { await this.send(cmds.tone(vol, f, ms), { reply: false }); }
    async led(pattern) { await this.send(cmds.led(pattern), { reply: false }); }
    async readSI(port, type, mode) { return f32(await this.send(cmds.readSI(port, type, mode), { globals: 4 })); }
    async battery() { return f32(await this.send(cmds.battery(), { globals: 4 })); }
    async close() { if (this.t.close) await this.t.close(); }
  }

  /* ---- runner backend that drives a real brick ---- */
  const LED = { Green: 1, Red: 2, Orange: 3, Off: 0 };
  function brickBackend(link, cfg = {}) {
    const c = Object.assign({ leftPort: 'B', rightPort: 'C', poll: 0.012, volume: 50 }, cfg);
    const t0 = Date.now();
    const real = (s) => new Promise((r) => setTimeout(r, Math.max(1, s * 1000)));
    const be = {
      aborted: false,
      now: () => (Date.now() - t0) / 1000,
      sleep: async (s) => { const end = Date.now() + s * 1000; while (!be.aborted && Date.now() < end) await real(Math.min(0.02, (end - Date.now()) / 1000)); },
      abort() { be.aborted = true; link.motorStop(0x0F, 1).catch(() => {}); },
      async stopAll() { await link.motorStop(0x0F, 1); },
      async runUntil(ports, powers, lead, degrees) {
        const mask = ports.reduce((m, p) => m | PORT_MASK[p], 0);
        const c0 = await link.getCount(lead);
        for (let i = 0; i < ports.length; i++) await link.motorPower(PORT_MASK[ports[i]], powers[i]);
        await link.motorStart(mask);
        // stop a little early: the motor keeps turning for about one polling period
        const lead_dps = Math.abs(powers[ports.indexOf(lead)]) / 100 * 2.6 * 360;
        const early = Math.min(degrees * 0.2, lead_dps * (c.poll + 0.02));
        for (;;) {
          if (be.aborted) break;
          const now = await link.getCount(lead);
          if (Math.abs(now - c0) >= degrees - early) break;
          await real(c.poll);
        }
        await link.motorStop(mask, 1);
      },
      async motor(port, power, mode, amount) {
        const m = PORT_MASK[port];
        if (mode === 'Off') { await link.motorStop(m, 1); return; }
        if (mode === 'On') { await link.motorPower(m, power); await link.motorStart(m); return; }
        if (mode === 'On for Seconds') { await link.motorPower(m, power); await link.motorStart(m); await be.sleep(amount); await link.motorStop(m, 1); return; }
        await be.runUntil([port], [power], port, Math.abs(amount) * 360);
      },
      async drive(l, r, mode, amount) {
        const L = c.leftPort, R = c.rightPort, mask = PORT_MASK[L] | PORT_MASK[R];
        if (mode === 'Off') { await link.motorStop(mask, 1); return; }
        if (mode === 'On' || mode === 'On for Seconds') {
          await link.motorPower(PORT_MASK[L], l); await link.motorPower(PORT_MASK[R], r); await link.motorStart(mask);
          if (mode === 'On for Seconds') { await be.sleep(amount); await link.motorStop(mask, 1); }
          return;
        }
        await be.runUntil([L, R], [l, r], Math.abs(l) >= Math.abs(r) ? L : R, Math.abs(amount) * 360);
      },
      async sensor(type, p) {
        const port = Number(p.port) || 1;
        switch (type) {
          case 'touch': return link.readSI(port, TYPE.touch, 0);
          case 'color': return link.readSI(port, TYPE.color, p.mode === 'Measure Color' ? 2 : p.mode === 'Measure Ambient Light' ? 1 : 0);
          case 'ultra': return link.readSI(port, TYPE.ultra, 0);
          case 'gyro': if (p.mode === 'Reset') { await link.send(cmds.clrChanges(port), { reply: false }); return 0; } return link.readSI(port, TYPE.gyro, p.mode === 'Measure Rate' ? 1 : 0);
          case 'ir': return link.readSI(port, TYPE.ir, 0);
          case 'rot': { const deg = await link.getCount(p.port || 'B'); return p.mode === 'Rotations' ? deg / 360 : deg; }
          case 'timer': return Math.round(be.now() * 1000);
          default: return 0;
        }
      },
      async sound(freq, dur) { await link.tone(c.volume, freq, dur * 1000); await be.sleep(dur); },
      async light(color, pulse) { await link.led((LED[color] ?? 0) + (pulse === 'Pulse' && color !== 'Off' ? 6 : 0)); },
      async display() { /* drawing on the brick screen is not implemented */ },
    };
    return be;
  }

  return { OP, SUB, TYPE, PORT_MASK, PORT_INDEX, lc, GV0, packet, parseReply, cmds, EV3Link, brickBackend, f32, i32 };
});
