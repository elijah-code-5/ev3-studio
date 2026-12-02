/* A pretend EV3 brick. It decodes the byte stream with its own parser (written independently of the
   encoder) and applies the commands to a Sim, so we can test the whole chain with no hardware. */
const { Sim } = require('../src/sim.js');

class MockEV3 {
  constructor(sim) {
    this.sim = sim || new Sim({ arena: 'empty' });
    this.inbox = []; this.waiters = [];
    this.commands = [];          // decoded commands, for assertions
    this.errors = [];
    this.tones = []; this.led = null;
    this.last = Date.now();
    this.timer = setInterval(() => { const n = Date.now(); this.sim.tick(Math.min(0.1, (n - this.last) / 1000)); this.last = n; }, 5);
    this.closed = false;
  }
  async close() { clearInterval(this.timer); this.closed = true; }

  async write(bytes) {
    const reply = this._handle(Uint8Array.from(bytes));
    if (reply) { this.inbox.push(reply); this._flush(); }
  }
  read() { return new Promise((resolve) => { this.waiters.push(resolve); this._flush(); }); }
  _flush() { while (this.inbox.length && this.waiters.length) this.waiters.shift()(this.inbox.shift()); }

  _handle(b) {
    const len = b[0] | (b[1] << 8);
    if (len !== b.length - 2) { this.errors.push(`length field ${len} != actual ${b.length - 2}`); return null; }
    const cnt = b[2] | (b[3] << 8);
    const type = b[4];
    if (type !== 0x00 && type !== 0x80) { this.errors.push('bad command type ' + type); return null; }
    const globals = b[5] | ((b[6] & 3) << 8);
    const out = new Uint8Array(globals);
    let i = 7;
    const dv = new DataView(out.buffer);
    const u8 = () => b[i++];
    const param = () => {                      // decode one parameter
      const x = u8();
      if ((x & 0xC0) === 0x00) { const v = x & 0x3F; return v & 0x20 ? v - 64 : v; }          // LC0
      if (x === 0x81) { const v = u8(); return v > 127 ? v - 256 : v; }                       // LC1
      if (x === 0x82) { const v = u8() | (u8() << 8); return v > 32767 ? v - 65536 : v; }     // LC2
      if (x === 0x83) { return u8() | (u8() << 8) | (u8() << 16) | (u8() << 24); }            // LC4
      this.errors.push('unsupported parameter byte 0x' + x.toString(16)); return 0;
    };
    const gv = () => { const x = u8(); if ((x & 0xE0) !== 0x60) this.errors.push('expected global var'); return x & 0x1F; };
    const ports = (mask) => ['A', 'B', 'C', 'D'].filter((_, k) => mask & (1 << k));
    const sim = this.sim;
    try {
      while (i < b.length) {
        const op = u8();
        switch (op) {
          case 0xA4: { param(); const m = param(), p = param(); this.commands.push(['power', m, p]); ports(m).forEach((q) => { sim.motors[q].pendingPower = p; }); break; }
          case 0xA6: { param(); const m = param(); this.commands.push(['start', m]); ports(m).forEach((q) => sim.setPower(q, sim.motors[q].pendingPower || 0)); break; }
          case 0xA3: { param(); const m = param(), br = param(); this.commands.push(['stop', m, br]); ports(m).forEach((q) => sim.stop(q)); break; }
          case 0xB2: { param(); const m = param(); this.commands.push(['clear', m]); ports(m).forEach((q) => sim.resetCount(q)); break; }
          case 0xB3: { param(); const idx = param(), off = gv(); this.commands.push(['getcount', idx]); dv.setInt32(off, Math.round(sim.motors['ABCD'[idx]].count), true); break; }
          case 0x94: { const sub = u8(); if (sub === 1) { const v = param(), f = param(), d = param(); this.tones.push([v, f, d]); this.commands.push(['tone', v, f, d]); } break; }
          case 0x82: { const sub = u8(); if (sub === 0x1B) { this.led = param(); this.commands.push(['led', this.led]); } break; }
          case 0x81: { const sub = u8(); const off = gv(); if (sub === 1) dv.setFloat32(off, 8.1, true); this.commands.push(['battery']); break; }
          case 0x99: {
            const sub = u8();
            if (sub === 0x1A) { param(); const no = param(); this.commands.push(['clrchanges', no]); sim.gyroReset(); break; }
            if (sub === 0x1D) {
              param(); const no = param(); let ty = param(); const mo = param(); param(); const off = gv();
              this.commands.push(['readsi', no, ty, mo]);
              let v = 0;
              if (ty === 0) { const pt = sim.cfg.ports; ty = String(no + 1) === pt.touch ? 16 : String(no + 1) === pt.gyro ? 32 : String(no + 1) === pt.color ? 29 : String(no + 1) === pt.ultra ? 30 : -1; if (ty < 0) { dv.setFloat32(off, 0, true); this.commands.push(['readsi', no, 0, mo]); break; } }
              if (ty === 16) v = sim.touch();
              else if (ty === 29) v = mo === 2 ? sim.colorId() : sim.reflected();
              else if (ty === 30) v = sim.ultrasonic();
              else if (ty === 32) v = mo === 1 ? sim.rate : sim.gyroAngle();
              else if (ty === 33) v = sim.read('ir');
              else this.errors.push('unknown sensor type ' + ty);
              dv.setFloat32(off, v, true);
              break;
            }
            this.errors.push('unknown input_device sub ' + sub); i = b.length; break;
          }
          default: this.errors.push('unknown opcode 0x' + op.toString(16)); i = b.length;
        }
      }
    } catch (e) { this.errors.push('decode error: ' + e.message); }
    if (type === 0x80) return null;
    const body = [cnt & 0xFF, cnt >> 8, this.errors.length ? 0x04 : 0x02, ...out];
    return Uint8Array.from([body.length & 0xFF, body.length >> 8, ...body]);
  }
}
module.exports = { MockEV3 };
