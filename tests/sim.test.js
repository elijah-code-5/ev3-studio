const test = require('node:test');
const assert = require('node:assert/strict');
const { Sim } = require('../src/sim.js');
const { createRunner, simBackend, steerPowers } = require('../src/runner.js');
const { blk, prog, pump } = require('./helpers.js');

function setup(arena = 'empty', cfg) {
  const sim = new Sim({ arena, cfg });
  const be = simBackend(sim);
  const lines = [];
  const runner = createRunner({ backend: be, log: (m) => lines.push(m) });
  return { sim, be, runner, lines };
}
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} expected ${b} +-${tol}, got ${a}`);

test('steering rules match the EV3 blocks', () => {
  assert.deepEqual(steerPowers(50, 0), [50, 50]);
  assert.deepEqual(steerPowers(50, 50), [50, 0]);
  assert.deepEqual(steerPowers(50, 100), [50, -50]);
  assert.deepEqual(steerPowers(50, -50), [0, 50]);
  assert.deepEqual(steerPowers(50, -100), [-50, 50]);
});

test('driving 2 wheel rotations moves one wheel circumference x2 straight ahead', async () => {
  const { sim, runner } = setup();
  const z0 = sim.pose.z;
  await pump(sim, runner.run(prog(blk('steer', { amount: 2, power: 50 }))));
  const expected = 2 * Math.PI * 5.6;           // 35.19 cm
  near(z0 - sim.pose.z, expected, 0.8, 'distance');
  near(sim.pose.x, 0, 0.01, 'sideways drift');
  near(sim.pose.h, 0, 0.01, 'heading drift');
});

test('reverse power drives backwards', async () => {
  const { sim, runner } = setup();
  const z0 = sim.pose.z;
  await pump(sim, runner.run(prog(blk('steer', { amount: 1, power: -50 }))));
  near(sim.pose.z - z0, Math.PI * 5.6, 0.8, 'backward distance');
});

test('tank spin: opposite wheels turn the robot clockwise by the expected angle', async () => {
  const { sim, runner } = setup();
  await pump(sim, runner.run(prog(blk('tank', { mode: 'On for Seconds', left: 30, right: -30, amount: 1 }))));
  // 30 % -> 280.8 deg/s wheel speed -> 13.7 cm/s each side -> (27.4 / 12 cm) rad/s = 130.8 deg/s
  near(sim.pose.h, 130.8, 2, 'heading');
});

test('robot stops at a wall and the touch sensor fires', async () => {
  const { sim, runner } = setup('wall');
  await pump(sim, runner.run(prog(blk('steer', { amount: 10, power: 60 }))));   // would be 176 cm without the wall
  // wall front face at z = -67, body radius 8 -> centre rests at z = -59
  near(sim.pose.z, -59, 0.6, 'stop position');
  assert.equal(sim.touch(), 1);
});

test('ultrasonic reads the distance to the wall', () => {
  const { sim } = setup('wall');
  // sensor is 6 cm ahead of centre (z 34); wall face at z -67 -> 101 cm
  near(sim.ultrasonic(), 101, 0.3);
  sim.pose.z = -20;
  near(sim.ultrasonic(), 41, 0.3);   // sensor at z -26, wall face at z -67
});

test('ultrasonic sees the arena border and nothing farther than 255', () => {
  const { sim } = setup('empty');
  near(sim.ultrasonic(), 154, 0.3);   // border at z -120, sensor at z 34
  sim.pose.h = 90; // face east
  assert.ok(sim.ultrasonic() <= 255);
});

test('colour sensor tells white floor, black tape and the green patch apart', () => {
  const { sim } = setup('line');
  sim.pose = { x: 0, z: -40, h: 0 };                  // sensor looks at z -47: white
  assert.equal(sim.floorColor(), 'white');
  assert.equal(sim.read('color', 'Measure Color'), 6);
  sim.pose.z = -43.5;                                  // sensor at z -50.5: on the tape
  assert.equal(sim.floorColor(), 'black');
  assert.equal(sim.read('color', 'Measure Color'), 1);
  assert.ok(sim.read('color', 'Measure Reflected Light') < 10);
  sim.pose = { x: 0, z: 40, h: 0 };                    // sensor at z 33: nothing there (patch is at z 50)
  assert.equal(sim.floorColor(), 'white');
  sim.pose = { x: 0, z: 57, h: 180 };                  // facing south, sensor at z 64? -> outside patch; move onto it
  sim.pose.z = 43;                                     // sensor at z 50 -> green patch
  assert.equal(sim.floorColor(), 'green');
});

test('gyro follows heading and can be reset', async () => {
  const { sim, runner } = setup();
  await pump(sim, runner.run(prog(blk('tank', { mode: 'On for Seconds', left: 30, right: -30, amount: 0.5 }))));
  near(sim.read('gyro', 'Measure Angle'), 65.4, 2);
  sim.gyroReset();
  assert.equal(sim.read('gyro', 'Measure Angle'), 0);
});

test('Loop (count) runs its body the right number of times', async () => {
  const { sim, runner, lines } = setup();
  const loop = blk('loop', { count: 4 });
  loop.children.push(blk('steer', { amount: 0.25 }));
  await pump(sim, runner.run(prog(loop)));
  assert.equal(lines.filter((l) => l.startsWith('Loop pass')).length, 4);
  near(sim.motors.B.count, 4 * 90, 2);                 // 4 x quarter rotation
});

test('Wait for ultrasonic < 30 stops the robot in front of the wall', async () => {
  const { sim, runner } = setup('wall');
  await pump(sim, runner.run(prog(
    blk('steer', { mode: 'On', power: 50 }),
    blk('wait', { mode: 'Ultrasonic Sensor', cmp: '<', val: 30 }),
    blk('steer', { mode: 'Off' }),
  )));
  // sensor is 6 cm ahead: (z - 6) + 67 < 30  ->  centre z < -31
  assert.ok(sim.pose.z < -31 && sim.pose.z > -36, 'stopped at z=' + sim.pose.z);
  assert.equal(sim.motors.B.power, 0);
});

test('Switch on the touch sensor takes the right branch', async () => {
  const a = setup('wall'); a.sim.pose.z = -59;          // touching the wall
  const sw = blk('switch'); sw.cases[0].push(blk('display', { text: 'HIT' })); sw.cases[1].push(blk('display', { text: 'FREE' }));
  await pump(a.sim, a.runner.run(prog(sw)));
  assert.ok(a.lines.includes('Display: "HIT"'));
  const b = setup('wall');                              // far from the wall
  const sw2 = blk('switch'); sw2.cases[0].push(blk('display', { text: 'HIT' })); sw2.cases[1].push(blk('display', { text: 'FREE' }));
  await pump(b.sim, b.runner.run(prog(sw2)));
  assert.ok(b.lines.includes('Display: "FREE"'));
});

test('line follower: turns toward the tape and stays on it', async () => {
  const { sim, runner } = setup('line');
  sim.pose = { x: 0, z: -48, h: 90 };                   // on the top edge of the loop, facing east
  const loop = blk('loop', { mode: 'Time', count: 6 });
  const sw = blk('switch', { cond: 'Color Sensor' });   // true when dark (on the line)
  sw.cases[0].push(blk('tank', { mode: 'On', left: 40, right: 15 }));  // on line -> curve right (away)
  sw.cases[1].push(blk('tank', { mode: 'On', left: 15, right: 40 }));  // off line -> curve left (back)
  loop.children.push(sw, blk('wait', { secs: 0.05 }));
  await pump(sim, runner.run(prog(loop)));
  assert.ok(Math.abs(sim.pose.z - -48) < 8, 'drifted off the line: z=' + sim.pose.z);
  assert.ok(sim.pose.x > 15, 'did not progress along the line: x=' + sim.pose.x);
});

test('stop button ends a forever loop', async () => {
  const { sim, runner } = setup();
  const loop = blk('loop', { mode: 'Forever' });
  loop.children.push(blk('steer', { mode: 'On for Seconds', amount: 0.2, power: 30 }));
  const p = runner.run(prog(loop));
  for (let i = 0; i < 120; i++) { sim.tick(1 / 60); await new Promise((r) => setImmediate(r)); }   // 2 simulated seconds
  assert.ok(sim.pose.z < 40, 'robot should be driving');
  runner.stop();
  await pump(sim, p, { maxSeconds: 5 });
  assert.equal(sim.motors.B.power, 0, 'motors must be stopped');
});

test('Stop Program block ends the run immediately', async () => {
  const { sim, runner, lines } = setup();
  await pump(sim, runner.run(prog(blk('display'), blk('stopp'), blk('display', { text: 'never' }))));
  assert.ok(!lines.includes('Display: "never"'));
});

test('motors on other ports count rotations without moving the robot', async () => {
  const { sim, runner } = setup();
  await pump(sim, runner.run(prog(blk('mmotor', { port: 'A', amount: 2, power: 80 }))));
  near(sim.motors.A.count, 720, 6);
  near(sim.pose.z, 40, 0.001);
});
