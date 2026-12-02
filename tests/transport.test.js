// The transports are tested with fake WebHID / Web Serial devices that sit in front of the mock brick.
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../src/transport.js');
const P = require('../src/ev3proto.js');
const { Sim } = require('../src/sim.js');
const { MockEV3 } = require('./mock-ev3.js');

function fakeHID(mock, log) {
  const et = new EventTarget();
  const dev = {
    productName: 'EV3', vendorId: 0x0694, productId: 0x0005, opened: false,
    addEventListener: (n, f) => et.addEventListener(n, f),
    removeEventListener: (n, f) => et.removeEventListener(n, f),
    async open() { dev.opened = true; },
    async close() { dev.opened = false; },
    async sendReport(id, data) {
      log.push({ id, size: data.length });
      const len = data[0] | (data[1] << 8);
      await mock.write(data.slice(0, len + 2));
      // the real brick answers with a 1024-byte input report
      const reply = mock.inbox.shift() || null;   // the mock answers synchronously inside write()
      if (reply) {
        const full = new Uint8Array(1024); full.set(reply);
        const ev = new Event('inputreport'); ev.data = new DataView(full.buffer); ev.reportId = 0;
        et.dispatchEvent(ev);
      }
    },
  };
  return dev;
}

function fakeSerialPort(mock, chunk = 3) {
  // replies are delivered in small chunks to prove the frame re-assembly works
  let ctl;
  const readable = new ReadableStream({ start(c) { ctl = c; } });
  const writable = new WritableStream({
    async write(bytes) {
      const len = bytes[0] | (bytes[1] << 8);
      await mock.write(bytes.slice(0, len + 2));
      const reply = mock.inbox.shift() || null;   // the mock answers synchronously inside write()
      if (reply) for (let i = 0; i < reply.length; i += chunk) ctl.enqueue(reply.slice(i, i + chunk));
    },
  });
  return { readable, writable, async open() {}, async close() {} };
}

test('USB: requestDevice filter is the EV3 VID/PID and reports are 1024 bytes', async () => {
  const mock = new MockEV3(new Sim({ arena: 'wall' }));
  const log = []; let filters = null;
  const hid = { async requestDevice(o) { filters = o.filters; return [fakeHID(mock, log)]; } };
  try {
    const tr = await T.connectUSB(hid);
    assert.deepEqual(filters, [{ vendorId: 0x0694, productId: 0x0005 }]);
    const link = new P.EV3Link(tr);
    const d = await link.readSI(4, P.TYPE.ultra, 0);
    assert.ok(Math.abs(d - 101) < 0.5, 'ultrasonic over USB: ' + d);
    assert.deepEqual(log[0], { id: 0, size: 1024 });
    assert.deepEqual(mock.errors, []);
    await link.close();
  } finally { await mock.close(); }
});

test('USB: no device chosen gives a helpful error', async () => {
  await assert.rejects(() => T.connectUSB({ requestDevice: async () => [] }), /No EV3 selected/);
});

test('Bluetooth: Serial Port Profile filter, chunked replies are re-assembled', async () => {
  const mock = new MockEV3(new Sim({ arena: 'wall' }));
  let opts = null;
  const serial = { async requestPort(o) { opts = o; return fakeSerialPort(mock); } };
  try {
    const tr = await T.connectBluetooth(serial);
    assert.deepEqual(opts.filters, [{ bluetoothServiceClassId: T.SPP_UUID }]);
    assert.equal(T.SPP_UUID, '00001101-0000-1000-8000-00805f9b34fb');
    const link = new P.EV3Link(tr);
    for (let k = 0; k < 5; k++) {                         // several round trips in a row
      const d = await link.readSI(4, P.TYPE.ultra, 0);
      assert.ok(Math.abs(d - 101) < 0.5);
    }
    await link.motorPower(2, 40); await link.motorStart(2);
    await new Promise((r) => setTimeout(r, 150));
    assert.ok((await link.getCount('B')) > 20);
    assert.deepEqual(mock.errors, []);
    await link.close();
  } finally { await mock.close(); }
});

test('missing browser APIs give clear errors', async () => {
  await assert.rejects(() => T.connectUSB(null), /not available/);
  await assert.rejects(() => T.connectBluetooth(null), /not available/);
});
