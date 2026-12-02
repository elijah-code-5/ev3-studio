/* Reads BrickLink Studio ".io" files. They are ordinary zip archives protected with the classic
   ZipCrypto scheme and a fixed, publicly known password. Node-only (uses zlib). */
const zlib = require('zlib');

const STUDIO_PASSWORD = 'soho0909';

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
const crc32Update = (crc, b) => (CRC[(crc ^ b) & 0xFF] ^ (crc >>> 8)) >>> 0;

function decryptZipCrypto(data, password) {
  let k0 = 0x12345678, k1 = 0x23456789, k2 = 0x34567890;
  const update = (b) => {
    k0 = crc32Update(k0, b);
    k1 = (Math.imul((k1 + (k0 & 0xFF)) >>> 0, 134775813) + 1) >>> 0;
    k2 = crc32Update(k2, k1 >>> 24);
  };
  for (const ch of Buffer.from(password, 'latin1')) update(ch);
  const out = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i++) {
    const t = (k2 | 2) >>> 0;
    const c = data[i] ^ ((Math.imul(t, t ^ 1) >>> 8) & 0xFF);
    out[i] = c;
    update(c);
  }
  return out.subarray(12);          // drop the 12-byte encryption header
}

function listEntries(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Not a zip/.io file');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const entries = [];
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Corrupt zip directory');
    const flags = buf.readUInt16LE(p + 8), method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24);
    const nlen = buf.readUInt16LE(p + 28), elen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
    const off = buf.readUInt32LE(p + 42);
    entries.push({ name: buf.toString('utf8', p + 46, p + 46 + nlen), flags, method, csize, usize, off });
    p += 46 + nlen + elen + clen;
  }
  return entries;
}

function readEntry(buf, e, password = STUDIO_PASSWORD) {
  if (buf.readUInt32LE(e.off) !== 0x04034b50) throw new Error('Corrupt zip entry');
  const start = e.off + 30 + buf.readUInt16LE(e.off + 26) + buf.readUInt16LE(e.off + 28);
  let data = buf.subarray(start, start + e.csize);
  if (e.flags & 1) data = decryptZipCrypto(data, password);
  if (e.method === 0) return Buffer.from(data);
  if (e.method === 8) return zlib.inflateRawSync(data);
  throw new Error('Unsupported zip compression method ' + e.method);
}

/* Returns the LDraw text of a Studio model. */
function extractStudioModel(buf) {
  const entries = listEntries(buf);
  const pick = ['modelv2.ldr', 'model.ldr', 'model2.ldr'].map((n) => entries.find((e) => e.name.toLowerCase() === n)).find(Boolean)
    || entries.find((e) => /\.(ldr|mpd)$/i.test(e.name));
  if (!pick) throw new Error('No model found inside this .io file');
  return readEntry(buf, pick).toString('utf8');
}

module.exports = { extractStudioModel, listEntries, readEntry, decryptZipCrypto, STUDIO_PASSWORD };
