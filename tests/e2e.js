/* End-to-end test in a real Chromium: the actual app page, a real WebGL 3D view, the real transports and runner.
   Only the USB / Bluetooth devices are fakes, and they are wired to the mock brick (tests/mock-ev3.js).
   Run:  node tests/e2e.js [screenshotDir] */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const { MockEV3 } = require('./mock-ev3.js');
const { Sim } = require('../src/sim.js');

const shots = process.argv[2] || null;
if (shots) fs.mkdirSync(shots, { recursive: true });
const results = [];
async function check(name, fn) {
  try { await fn(); results.push(['PASS', name]); console.log('PASS ', name); }
  catch (e) { results.push(['FAIL', name, e.message]); console.log('FAIL ', name, '\n      ', String(e.message).split('\n')[0]); }
}

// A small robot built from plates and bricks, written the way BrickLink Studio exports LDraw (.ldr)
const ROBOT_LDR = [
  '0 Test robot', '0 Name: robot.ldr', '0 Author: test',
  '1 71 0 0 0 1 0 0 0 1 0 0 0 1 3795.dat',            // 2x6 plate, light grey
  '1 71 0 0 80 1 0 0 0 1 0 0 0 1 3795.dat',
  '1 4 0 -24 0 1 0 0 0 1 0 0 0 1 3001.dat',           // red 2x4 brick on top
  '1 0 -80 8 40 1 0 0 0 1 0 0 0 1 3010.dat',          // black 1x4 (wheel stand-ins)
  '1 0 80 8 40 1 0 0 0 1 0 0 0 1 3010.dat',
  '1 14 0 -24 80 1 0 0 0 1 0 0 0 1 3003.dat',         // yellow 2x2
  '1 7 0 0 160 1 0 0 0 1 0 0 0 1 99999.dat',          // a part that is not in the table
].join('\n');

(async () => {
  const mock = new MockEV3(new Sim({ arena: 'wall' }));
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 860 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text()); });
  page.on('dialog', (d) => d.accept());                          // "this will move the real robot" etc.

  // bridge: the page's fake USB / Bluetooth devices talk to the mock brick living in Node
  await page.exposeFunction('mockBrickWrite', (arr) => {
    mock.write(Uint8Array.from(arr));
    const reply = mock.inbox.shift();
    return reply ? Array.from(reply) : null;
  });
  await page.addInitScript(() => {
    const fakeHid = {
      async requestDevice(o) {
        window.__hidFilters = o.filters;
        const et = new EventTarget();
        const dev = {
          productName: 'EV3 (fake USB)', opened: false,
          addEventListener: (n, f) => et.addEventListener(n, f), removeEventListener: (n, f) => et.removeEventListener(n, f),
          async open() { dev.opened = true; }, async close() { dev.opened = false; },
          async sendReport(id, data) {
            window.__hidReports = (window.__hidReports || 0) + 1;
            const len = data[0] | (data[1] << 8);
            const reply = await window.mockBrickWrite(Array.from(data.slice(0, len + 2)));
            if (reply) { const full = new Uint8Array(1024); full.set(reply); const ev = new Event('inputreport'); ev.data = new DataView(full.buffer); et.dispatchEvent(ev); }
          },
        };
        return [dev];
      },
    };
    const fakeSerial = {
      async requestPort(o) {
        window.__serialOpts = o;
        let ctl;
        const readable = new ReadableStream({ start(c) { ctl = c; } });
        const writable = new WritableStream({
          async write(bytes) {
            const len = bytes[0] | (bytes[1] << 8);
            const reply = await window.mockBrickWrite(Array.from(bytes.slice(0, len + 2)));
            if (reply) for (let i = 0; i < reply.length; i += 4) ctl.enqueue(new Uint8Array(reply.slice(i, i + 4)));
          },
        });
        return { readable, writable, async open() {}, async close() {} };
      },
    };
    Object.defineProperty(navigator, 'hid', { value: fakeHid, configurable: true });
    Object.defineProperty(navigator, 'serial', { value: fakeSerial, configurable: true });
  });

  await page.goto('file://' + path.resolve(__dirname, '../src/index.html'));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const waitIdle = async (ms = 60000) => { await page.waitForFunction(() => running === false, null, { timeout: ms }); };
  const logText = () => ev(() => $('#console').innerText + '\n' + $('#simLog').innerText);

  await check('app starts without errors and shows the editor', async () => {
    assert.ok(await page.isVisible('#palette'));
    assert.equal(await ev(() => programs.length), 1);
    assert.deepEqual(errors, []);
  });

  await check('3D tab opens and WebGL renders', async () => {
    await page.click('#tab3D');
    await page.waitForTimeout(600);
    assert.equal(await ev(() => View3D.failed), false);
    assert.ok(await page.isVisible('#simview canvas'));
    const nonBlank = await ev(() => { const d = View3D.screenshotDataURL(); return d.length > 5000; });
    assert.ok(nonBlank, 'canvas looks empty');
    if (shots) await page.screenshot({ path: path.join(shots, '1-3d-default.png') });
  });

  await check('import an LDraw/Studio model through the file picker', async () => {
    await page.setInputFiles('#simFile', { name: 'robot.ldr', mimeType: 'text/plain', buffer: Buffer.from(ROBOT_LDR) });
    await page.waitForFunction(() => $('#simModelInfo').textContent.includes('robot.ldr:'), null, { timeout: 8000 });
    const info = await ev(() => $('#simModelInfo').textContent);
    assert.match(info, /7 parts/);
    assert.match(info, /1 not recognised/);
    assert.equal(await ev(() => View3D.hasModel), true);
    // robot size is derived from the model: it is about 16 cm long (3 x 2x6 plates + extra) so the sim settings changed
    const cfg = await ev(() => ({ track: simInst.cfg.track, radius: simInst.cfg.radius, front: simInst.cfg.usOffset }));
    assert.ok(cfg.track !== 12 && cfg.radius > 3, JSON.stringify(cfg));
    if (shots) await page.screenshot({ path: path.join(shots, '2-3d-imported.png') });
  });

  await check('the imported robot drives: program runs in the 3D simulator and the pose changes', async () => {
    await page.selectOption('#simSpeed', '4');
    const z0 = await ev(() => simInst.pose.z);
    await page.click('#simRun');
    await waitIdle();
    const z1 = await ev(() => simInst.pose.z);
    assert.ok(z0 - z1 > 20, `robot should have moved forward, z ${z0} -> ${z1}`);
    const t = await logText();
    assert.match(t, /Program finished/);
    assert.match(t, /Move Steering/);
    if (shots) await page.screenshot({ path: path.join(shots, '3-3d-after-run.png') });
  });

  await check('the robot stops at the wall (collision) with the model radius', async () => {
    const z = await ev(() => simInst.pose.z), r = await ev(() => simInst.cfg.radius);
    assert.ok(z >= -67 + r - 0.7, `centre ${z} must not be inside the wall (radius ${r})`);
  });

  await check('drive by hand with the keyboard', async () => {
    await page.click('#simReset');
    const z0 = await ev(() => simInst.pose.z);
    await page.keyboard.down('w');
    await page.waitForTimeout(500);
    await page.keyboard.up('w');
    await page.waitForTimeout(100);
    const z1 = await ev(() => simInst.pose.z);
    assert.ok(z0 - z1 > 3, `W should drive forward (${z0} -> ${z1})`);
    assert.equal(await ev(() => simInst.motors.B.power), 0, 'motors stop when the key is released');
    await page.keyboard.down('d'); await page.waitForTimeout(400); await page.keyboard.up('d');
    assert.ok(await ev(() => simInst.pose.h) > 5, 'D turns right (clockwise)');
  });

  await check('arena change and sensor readout update', async () => {
    await page.selectOption('#simArena', 'line');
    assert.ok(await ev(() => simInst.arena.lines.length) > 0);
    await page.waitForTimeout(300);
    assert.match(await ev(() => $('#simReadout').innerText), /Ultrasonic/);
  });

  await check('program with a loop and a switch (touch sensor) runs on the 3D robot', async () => {
    await page.selectOption('#simArena', 'wall');
    await ev(() => {
      const sw = mk('switch'); sw.p.cond = 'Touch Sensor';
      const d1 = mk('display'); d1.p.text = 'HIT'; const d2 = mk('display'); d2.p.text = 'FREE';
      sw.cases[0].push(d1); sw.cases[1].push(d2);
      const st = mk('steer'); st.p.mode = 'On'; st.p.power = 60;
      const w = mk('wait'); w.p.mode = 'Touch Sensor';
      const off = mk('steer'); off.p.mode = 'Off';
      programs[0].seq = [st, w, sw, off];
    });
    await page.click('#simReset');
    await page.click('#simRun');
    await waitIdle();
    const t = await logText();
    assert.match(t, /Display: "HIT"/);
    assert.ok(await ev(() => simInst.touch()) === 1);
  });

  await check('stop button halts a forever loop on the simulator', async () => {
    await ev(() => {
      const l = mk('loop'); l.p.mode = 'Forever';
      const t = mk('tank'); t.p.mode = 'On'; t.p.left = 30; t.p.right = 30;
      const w = mk('wait'); w.p.secs = 0.2;
      l.children.push(t, w); programs[0].seq = [l];
    });
    await page.click('#simReset');
    await page.click('#simRun');
    await page.waitForTimeout(600);
    assert.equal(await ev(() => running), true);
    await page.click('#simStop');
    await waitIdle(5000);
    assert.equal(await ev(() => simInst.motors.B.power), 0);
  });

  await check('editor tab comes back and hides the 3D page', async () => {
    await page.click('#tabFile');
    assert.equal(await ev(() => $('#simpage').hidden), true);
    assert.ok(await page.isVisible('#canvas'));
  });

  await check('"on the brick" without a connection explains what to do', async () => {
    await page.click('#hwInfoBtn');
    await page.selectOption('#runTarget', 'brick');
    await ev(() => { programs[0].seq = [mk('steer')]; render(); });
    await page.click('#runBtn');
    assert.match(await logText(), /No brick connected/);
  });

  await check('USB: connect shows the brick, battery and uses the EV3 filter', async () => {
    await page.click('#hwInfoBtn');
    await page.click('[data-c="usb"]');
    await page.waitForFunction(() => link !== null, null, { timeout: 5000 });
    assert.deepEqual(await ev(() => window.__hidFilters), [{ vendorId: 0x0694, productId: 0x0005 }]);
    assert.match(await ev(() => $('#hwbody').innerText), /battery 8\.1 V/);
    assert.equal(await ev(() => runTarget), 'brick');
    assert.ok((await ev(() => window.__hidReports)) >= 1);
  });

  await check('USB: the same program runs on the "brick" (mock) and the robot moves', async () => {
    mock.sim.reset(); mock.commands.length = 0;
    await ev(() => { const s = mk('steer'); s.p.amount = 1; s.p.power = 50; const so = mk('sound'); so.p.dur = 0.1; programs[0].seq = [s, so]; });
    const z0 = mock.sim.pose.z;
    await page.click('#runBtn');
    await waitIdle(20000);
    await page.waitForTimeout(100);
    assert.ok(z0 - mock.sim.pose.z > 14 && z0 - mock.sim.pose.z < 22, 'moved ' + (z0 - mock.sim.pose.z));   // one wheel rotation = 17.6 cm
    assert.ok(mock.commands.some((c) => c[0] === 'tone'), 'tone sent');
    assert.equal(mock.sim.motors.B.power, 0);
    assert.deepEqual(mock.errors, []);
  });

  await check('USB: sensors are read from the brick (Wait for ultrasonic)', async () => {
    mock.sim.reset();
    await ev(() => {
      const st = mk('tank'); st.p.mode = 'On'; st.p.left = 40; st.p.right = 40;
      const w = mk('wait'); w.p.mode = 'Ultrasonic Sensor'; w.p.cmp = '<'; w.p.val = 40;
      const off = mk('tank'); off.p.mode = 'Off'; programs[0].seq = [st, w, off];
    });
    await page.click('#runBtn');
    await waitIdle(30000);
    await page.waitForTimeout(100);
    const us = mock.sim.ultrasonic();
    assert.ok(us < 45 && us > 25, 'stopped with ' + us + ' cm to the wall');
  });

  await check('Stop button cuts the real motors even in the middle of a loop', async () => {
    mock.sim.reset();
    await ev(() => {
      const l = mk('loop'); l.p.mode = 'Forever';
      const t = mk('tank'); t.p.mode = 'On'; t.p.left = 30; t.p.right = 30;
      const w = mk('wait'); w.p.secs = 0.1; l.children.push(t, w); programs[0].seq = [l];
    });
    await page.click('#runBtn');
    await page.waitForTimeout(500);
    assert.ok(mock.sim.motors.B.power !== 0);
    await page.click('#stopBtn');
    await waitIdle(5000);
    await page.waitForTimeout(150);
    assert.equal(mock.sim.motors.B.power, 0);
  });

  await check('Test brick (self-test) passes every step against the mock', async () => {
    await page.click('[data-c="test"]');
    await page.waitForFunction(() => $('#console').innerText.includes('Self-test finished'), null, { timeout: 20000 });
    const t = await logText();
    assert.ok(!/FAIL/.test(t), t);
    assert.match(t, /PASS  battery: 8\.10 V/);
    assert.match(t, /PASS  speaker/);
    assert.match(t, /PASS  motor B: turned/);
  });

  await check('disconnect returns to "No Brick Connected"', async () => {
    await page.click('[data-c="off"]');
    assert.equal(await ev(() => link), null);
    assert.match(await ev(() => $('#hwbody').innerText), /No Brick Connected/);
  });

  await check('Bluetooth: Serial Port Profile request, chunked replies, program runs', async () => {
    mock.sim.reset(); mock.commands.length = 0;
    await page.click('[data-c="bt"]');
    await page.waitForFunction(() => link !== null, null, { timeout: 5000 });
    const o = await ev(() => window.__serialOpts);
    assert.deepEqual(o.filters, [{ bluetoothServiceClassId: '00001101-0000-1000-8000-00805f9b34fb' }]);
    assert.match(await ev(() => $('#hwbody').innerText), /Bluetooth/);
    await ev(() => { const s = mk('steer'); s.p.amount = 1; programs[0].seq = [s]; });
    const z0 = mock.sim.pose.z;
    await page.click('#runBtn');
    await waitIdle(20000);
    await page.waitForTimeout(100);
    assert.ok(z0 - mock.sim.pose.z > 14, 'moved over Bluetooth ' + (z0 - mock.sim.pose.z));
    assert.deepEqual(mock.errors, []);
  });

  await check('no uncaught errors during the whole session', async () => {
    assert.deepEqual(errors, []);
  });

  await browser.close();
  await mock.close();
  const failed = results.filter((r) => r[0] === 'FAIL');
  console.log(`\n${results.length - failed.length}/${results.length} end-to-end checks passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('E2E crashed:', e); process.exit(2); });
