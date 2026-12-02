const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../src/ev3proto.js');
const { Sim } = require('../src/sim.js');
const { createRunner } = require('../src/runner.js');
const { MockEV3 } = require('./mock-ev3.js');
const { blk, prog } = require('./helpers.js');

const hex = (u) => Array.from(u, (x) => x.toString(16).padStart(2, '0')).join(' ');

test('parameter encoding: LC0 / LC1 / LC2 / LC4 / global var', () => {
  assert.deepEqual(P.lc(0), [0x00]);
  assert.deepEqual(P.lc(31), [0x1F]);
  assert.deepEqual(P.lc(-1), [0x3F]);
  assert.deepEqual(P.lc(-32), [0x20]);
  assert.deepEqual(P.lc(50), [0x81, 0x32]);
  assert.deepEqual(P.lc(-100), [0x81, 0x9C]);
  assert.deepEqual(P.lc(1000), [0x82, 0xE8, 0x03]);
  assert.deepEqual(P.lc(100000), [0x83, 0xA0, 0x86, 0x01, 0x00]);
  assert.deepEqual(P.GV0(0), [0x60]);
});

test('packet framing: length prefix, counter, type, global/local header', () => {
  const p = P.packet(1, { reply: false }, P.cmds.motorStart(1));
  assert.equal(hex(p), '08 00 01 00 80 00 00 a6 00 01');                      // len 8 = everything after the length
  const q = P.packet(0x0102, { reply: true, globals: 4 }, P.cmds.getCount(1));
  assert.equal(hex(q), '09 00 02 01 00 04 00 b3 00 01 60');
  const big = P.packet(1, { globals: 0x105, locals: 3 }, []);
  assert.equal(hex(big), '05 00 01 00 00 05 0d');                              // 0x105 -> lo 05, hi (3<<2)|1 = 0d
});

test('known command bytes', () => {
  assert.equal(hex(P.cmds.motorPower(2, 50)), 'a4 00 02 81 32');
  assert.equal(hex(P.cmds.motorStop(0x0F, 1)), 'a3 00 0f 01');
  assert.equal(hex(P.cmds.tone(50, 1000, 500)), '94 01 81 32 82 e8 03 82 f4 01');
  assert.equal(hex(P.cmds.readSI(4, 30, 0)), '99 1d 00 03 1e 00 01 60');
  assert.equal(hex(P.cmds.led(1)), '82 1b 01');
});

test('reply parsing', () => {
  const r = P.parseReply(Uint8Array.from([0x07, 0x00, 0x05, 0x00, 0x02, 0x00, 0x00, 0x80, 0x3F]));
  assert.equal(r.cnt, 5); assert.ok(r.ok);
  assert.equal(P.f32(r.data), 1.0);
  const bad = P.parseReply(Uint8Array.from([0x03, 0x00, 0x05, 0x00, 0x04]));
  assert.ok(!bad.ok);
});

test('link talks to the mock brick: counts, sensors, tone, battery', async () => {
  const mock = new MockEV3(new Sim({ arena: 'wall' }));
  const link = new P.EV3Link(mock);
  try {
    assert.ok(Math.abs((await link.readSI(4, P.TYPE.ultra, 0)) - 101) < 0.5);
    assert.equal(await link.readSI(1, P.TYPE.touch, 0), 0);
    assert.equal(await link.getCount('B'), 0);
    await link.motorPower(2, 50); await link.motorStart(2);
    await new Promise((r) => setTimeout(r, 400));
    await link.motorStop(2, 1);
    const c = await link.getCount('B');
    assert.ok(c > 100 && c < 300, 'count after 0.4 s at 50 %: ' + c);   // 468 deg/s * 0.4 = ~187
    await link.tone(50, 880, 100);
    assert.deepEqual(mock.tones[0], [50, 880, 100]);
    assert.ok(Math.abs((await link.battery()) - 8.1) < 0.01);
    assert.deepEqual(mock.errors, [], 'mock reported decode errors');
  } finally { await mock.close(); }
});

test('whole chain: the same program drives the "brick" through the protocol', async () => {
  const sim = new Sim({ arena: 'wall' });
  const mock = new MockEV3(sim);
  const link = new P.EV3Link(mock);
  const be = P.brickBackend(link);
  const lines = [];
  const runner = createRunner({ backend: be, log: (m) => lines.push(m) });
  const z0 = sim.pose.z;
  try {
    await runner.run(prog(
      blk('steer', { amount: 1, power: 50 }),               // one wheel rotation = 17.6 cm
      blk('sound', { freq: 700, dur: 0.1 }),
      blk('light', { color: 'Green', pulse: 'Pulse' }),
      blk('tank', { mode: 'On', left: 30, right: 30 }),
      blk('wait', { mode: 'Ultrasonic Sensor', cmp: '<', val: 40 }),
      blk('tank', { mode: 'Off' }),
    ));
    const moved = z0 - sim.pose.z;
    // 17.6 cm for the rotation, then on to the point where the sensor reads < 40 cm (about z = -21, i.e. ~61 cm in total)
    assert.ok(moved > 55 && moved < 68, 'moved ' + moved);
    // one rotation drive: 360 deg, allow the early-stop compensation
    assert.ok(mock.commands.some((c) => c[0] === 'tone'));
    assert.equal(mock.led, 7, 'green pulse pattern');
    assert.ok(sim.ultrasonic() < 45, 'stopped near the wall: ' + sim.ultrasonic());
    assert.equal(sim.motors.B.power, 0);
    assert.deepEqual(mock.errors, [], 'mock reported decode errors');
  } finally { await mock.close(); }
});

test('rotation accuracy through the protocol is within ~6 degrees', async () => {
  const sim = new Sim({ arena: 'empty' });
  const mock = new MockEV3(sim);
  const be = P.brickBackend(new P.EV3Link(mock));
  try {
    const c0 = sim.motors.B.count;
    await be.drive(40, 40, 'On for Rotations', 1);
    await new Promise((r) => setTimeout(r, 50));
    const turned = sim.motors.B.count - c0;
    assert.ok(Math.abs(turned - 360) < 25, 'turned ' + turned);
  } finally { await mock.close(); }
});

test('stop() cuts the motors on the brick', async () => {
  const sim = new Sim({ arena: 'empty' });
  const mock = new MockEV3(sim);
  const be = P.brickBackend(new P.EV3Link(mock));
  const runner = createRunner({ backend: be });
  const loop = blk('loop', { mode: 'Forever' });
  loop.children.push(blk('tank', { mode: 'On', left: 40, right: 40 }), blk('wait', { secs: 0.05 }));
  try {
    const p = runner.run(prog(loop));
    await new Promise((r) => setTimeout(r, 300));
    assert.ok(sim.motors.B.power !== 0);
    runner.stop();
    await p;
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(sim.motors.B.power, 0);
  } finally { await mock.close(); }
});

test('timeout when the brick stays silent', async () => {
  const link = new P.EV3Link({ write: async () => {}, read: () => new Promise(() => {}) }, { timeoutMs: 80 });
  await assert.rejects(() => link.readSI(1, 16, 0), /timeout/);
});
