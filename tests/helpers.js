// Shared test helpers: build blocks like the app does, and drive a simulation to completion.
const DEFAULTS = {
  mmotor: { port: 'A', mode: 'On for Rotations', power: 50, amount: 1 },
  lmotor: { port: 'B', mode: 'On for Rotations', power: 50, amount: 1 },
  steer: { mode: 'On for Rotations', steer: 0, power: 50, amount: 2 },
  tank: { mode: 'On for Rotations', left: 50, right: 50, amount: 2 },
  display: { mode: 'Text', text: 'Hello' },
  sound: { mode: 'Play Tone', freq: 440, dur: 0.5 },
  light: { color: 'Green', pulse: 'Steady' },
  wait: { mode: 'Time', secs: 1, cmp: '<', val: 20 },
  loop: { mode: 'Count', count: 3 },
  switch: { cond: 'Touch Sensor' },
  brk: {}, stopp: {},
  touch: { port: '1', mode: 'Compare State' },
  ultra: { port: '4', mode: 'Measure Distance (cm)' },
  color: { port: '3', mode: 'Measure Color' },
  gyro: { port: '2', mode: 'Measure Angle' },
};
let n = 1;
function blk(type, p = {}) {
  const b = { id: 't' + n++, type, p: Object.assign({}, DEFAULTS[type], p) };
  if (type === 'loop') b.children = [];
  if (type === 'switch') b.cases = [[], []];
  return b;
}
const prog = (...seq) => ({ name: 'test', seq });

// Run a promise that needs sim time to pass: tick the sim until it settles.
async function pump(sim, promise, { dt = 1 / 60, maxSeconds = 120 } = {}) {
  let done = false, err = null;
  promise.then(() => { done = true; }, (e) => { done = true; err = e; });
  const limit = Math.ceil(maxSeconds / dt);
  for (let i = 0; i < limit && !done; i++) {
    sim.tick(dt);
    await new Promise((r) => setImmediate(r));
  }
  if (!done) throw new Error('program did not finish within ' + maxSeconds + ' simulated seconds');
  if (err) throw err;
}
module.exports = { blk, prog, pump };
