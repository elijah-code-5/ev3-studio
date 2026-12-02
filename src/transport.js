/* Browser-side transports for the EV3: USB (WebHID) and Bluetooth / serial (Web Serial).
   Each transport exposes write(bytes) and read() -> one whole EV3 frame (2-byte length prefix + body). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EV3Transport = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const EV3_VID = 0x0694, EV3_PID = 0x0005;
  const SPP_UUID = '00001101-0000-1000-8000-00805f9b34fb';
  const HID_REPORT = 1024;

  function frameQueue() {
    const frames = [], waiters = [];
    return {
      push(f) { if (waiters.length) waiters.shift()(f); else frames.push(f); },
      next() { return frames.length ? Promise.resolve(frames.shift()) : new Promise((r) => waiters.push(r)); },
      clear() { frames.length = 0; },
    };
  }

  /* ---- USB: the EV3 shows up as a HID device with 1024-byte reports ---- */
  function hidTransport(device) {
    const q = frameQueue();
    const onReport = (e) => {
      const d = new Uint8Array(e.data.buffer, e.data.byteOffset, e.data.byteLength);
      const len = d[0] | (d[1] << 8);
      if (len > 0) q.push(d.slice(0, Math.min(len + 2, d.length)));
    };
    device.addEventListener('inputreport', onReport);
    return {
      kind: 'usb',
      name: device.productName || 'EV3 (USB)',
      async write(bytes) {
        const buf = new Uint8Array(HID_REPORT);
        buf.set(bytes);
        await device.sendReport(0, buf);
      },
      read: () => q.next(),
      async close() { device.removeEventListener('inputreport', onReport); if (device.opened) await device.close(); },
    };
  }

  async function connectUSB(hid) {
    hid = hid || (typeof navigator !== 'undefined' && navigator.hid);
    if (!hid) throw new Error('USB (WebHID) is not available in this window');
    const devices = await hid.requestDevice({ filters: [{ vendorId: EV3_VID, productId: EV3_PID }] });
    if (!devices.length) throw new Error('No EV3 selected. Plug the brick in with the USB cable and switch it on.');
    const d = devices[0];
    if (!d.opened) await d.open();
    return hidTransport(d);
  }

  /* ---- Bluetooth classic (serial port profile) or any serial port such as /dev/rfcomm0 ---- */
  async function serialTransport(port, label) {
    await port.open({ baudRate: 115200 });
    const writer = port.writable.getWriter();
    const reader = port.readable.getReader();
    let buf = new Uint8Array(0);
    let closed = false;
    async function fill(n) {
      while (buf.length < n) {
        const { value, done } = await reader.read();
        if (done) throw new Error('Bluetooth connection closed');
        const merged = new Uint8Array(buf.length + value.length);
        merged.set(buf); merged.set(value, buf.length); buf = merged;
      }
    }
    return {
      kind: 'bluetooth',
      name: label || 'EV3 (Bluetooth)',
      async write(bytes) { await writer.write(bytes); },
      async read() {
        await fill(2);
        const len = buf[0] | (buf[1] << 8);
        await fill(len + 2);
        const frame = buf.slice(0, len + 2);
        buf = buf.slice(len + 2);
        return frame;
      },
      async close() {
        if (closed) return; closed = true;
        try { await reader.cancel(); } catch (_) { /* ignore */ }
        try { reader.releaseLock(); writer.releaseLock(); } catch (_) { /* ignore */ }
        try { await port.close(); } catch (_) { /* ignore */ }
      },
    };
  }

  async function connectBluetooth(serial) {
    serial = serial || (typeof navigator !== 'undefined' && navigator.serial);
    if (!serial) throw new Error('Bluetooth (Web Serial) is not available in this window');
    // The EV3 must already be paired in the system Bluetooth settings (PIN 1234).
    const port = await serial.requestPort({
      allowedBluetoothServiceClassIds: [SPP_UUID],
      filters: [{ bluetoothServiceClassId: SPP_UUID }],
    });
    return serialTransport(port, 'EV3 (Bluetooth)');
  }

  /* Any serial port, e.g. a manually bound /dev/rfcomm0. */
  async function connectSerial(serial) {
    serial = serial || (typeof navigator !== 'undefined' && navigator.serial);
    if (!serial) throw new Error('Serial is not available in this window');
    return serialTransport(await serial.requestPort(), 'EV3 (serial port)');
  }

  return { EV3_VID, EV3_PID, SPP_UUID, hidTransport, connectUSB, serialTransport, connectBluetooth, connectSerial };
});
