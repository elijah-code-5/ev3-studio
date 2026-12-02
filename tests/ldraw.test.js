const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const L = require('../src/ldraw.js');
const IO = require('../src/iozip.js');

const part = (color, x, y, z, file, rot = '1 0 0 0 1 0 0 0 1') => `1 ${color} ${x} ${y} ${z} ${rot} ${file}`;
const MODEL = [
  '0 FILE robot.ldr', part(16, 0, 0, 0, 'chassis.ldr'), part(4, 0, -24, 0, '3001.dat'), '0 STEP',
  '0 FILE chassis.ldr', part(7, 0, 0, 0, '3020.dat'), part(7, 60, 0, 0, '3020.dat'), part(0, 100, 0, 0, '99999.dat'),
].join('\n');

test('parses .mpd sub-models and flattens them', () => {
  const doc = L.parseDocument(MODEL);
  assert.equal(doc.main, 'robot.ldr');
  assert.deepEqual(Object.keys(doc.files).sort(), ['chassis.ldr', 'robot.ldr']);
  const inst = L.flatten(doc);
  assert.equal(inst.length, 4);
  assert.deepEqual(inst.map((i) => i.file).sort(), ['3001.dat', '3020.dat', '3020.dat', '99999.dat']);
  assert.equal(inst.find((i) => i.file === '3001.dat').color, 4);
  assert.equal(inst.filter((i) => i.color === 7).length, 2);
});

test('chooses the populated MPD model when Studio places an empty placeholder first', () => {
  const text = ['0 FILE placeholder.ldr', '0 FILE assembled.ldr', part(4, 0, 0, 0, '3001.dat')].join('\n');
  const doc = L.parseDocument(text);
  assert.equal(doc.main, 'assembled.ldr');
  assert.equal(L.flatten(doc).length, 1);
});

test('loads geometry-only LDraw models rather than reporting no parts', async () => {
  const text = '\uFEFF0 FILE triangle.ldr\n3 4 0 0 0 20 0 0 0 20 0';
  const model = await L.buildModel(text);
  assert.equal(model.stats.parts, 1);
  assert.equal(model.stats.exact, 1);
  assert.ok(model.byColor[L.colorHex(4)].length > 0);
});

test('transform chain: translation and rotation are applied in the right order', () => {
  const doc = L.parseDocument(['0 FILE a.ldr', part(16, 100, 0, 0, 'b.ldr', '0 0 -1 0 1 0 1 0 0'), '0 FILE b.ldr', part(1, 20, 0, 0, '3005.dat')].join('\n'));
  const [i] = L.flatten(doc);
  assert.deepEqual(L.xf(i.m, 0, 0, 0).map((v) => Math.round(v)), [100, 0, 20]);
});
test('self-referencing sub-models do not loop forever', () => {
  const doc = L.parseDocument(['0 FILE a.ldr', part(16, 0, 0, 0, 'a.ldr'), part(16, 0, 0, 0, '3005.dat')].join('\n'));
  assert.equal(L.flatten(doc).length, 1);
});
test('buildModel without a part library: known parts become correct boxes, unknown ones are counted', async () => {
  const m = await L.buildModel(MODEL);
  assert.equal(m.stats.parts, 4); assert.equal(m.stats.approx, 3); assert.equal(m.stats.unknown, 1);
  assert.deepEqual(m.stats.unknownNames[0], ['99999.dat', 1]);
  const [w, h, d] = m.bbox.size;
  assert.ok(Math.abs(w - 6.0) < 1e-6); assert.ok(Math.abs(d - 1.6) < 1e-6); assert.ok(Math.abs(h - 48 * 0.04) < 1e-6);
  assert.ok(m.byColor[L.colorHex(4)]);
  const top = (a) => Math.max(...a.filter((_, i) => i % 3 === 1));
  assert.ok(top(m.byColor[L.colorHex(4)]) > top(m.byColor[L.colorHex(7)]));
});
test('buildModel with a part library: real triangles, nested primitives and colour 16 inheritance', async () => {
  const lib = { 'simple.dat': ['0 simple', '3 16 0 0 0 10 0 0 0 0 10', part(16, 0, 0, 0, 'prim.dat')].join('\n'), 'prim.dat': '4 24 0 0 0 10 0 0 10 0 10 0 0 10\n4 16 0 -5 0 10 -5 0 10 -5 10 0 -5 10' };
  const readPart = async (n) => (lib[n] !== undefined ? lib[n] : null);
  const m = await L.buildModel(part(14, 0, 0, 0, 'simple.dat') + '\n' + part(15, 50, 0, 0, '3005.dat'), { readPart });
  assert.equal(m.stats.exact, 1); assert.equal(m.stats.approx, 1);
  assert.equal(m.byColor[L.colorHex(14)].length / 9, 3);
});
test('direct colours are honoured', () => { assert.equal(L.colorHex(0x2FF8800), 0xFF8800); assert.equal(L.colorHex(4), 0xb40000); });
test('rejects empty / non-LDraw input', async () => { await assert.rejects(() => L.buildModel('hello world'), /no supported LDraw parts|does not contain/); });
test('Studio .io (ZipCrypto) is unpacked', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'io-'));
  fs.writeFileSync(path.join(dir, 'model.ldr'), '0 old model\n' + part(16, 0, 0, 0, '3001.dat') + '\n');
  fs.writeFileSync(path.join(dir, 'modelv2.ldr'), MODEL); fs.writeFileSync(path.join(dir, '.info'), 'x');
  execFileSync('zip', ['-q', '-P', IO.STUDIO_PASSWORD, '../test.io', 'model.ldr', 'modelv2.ldr', '.info'], { cwd: dir });
  const buf = fs.readFileSync(path.join(dir, '..', 'test.io'));
  assert.equal(IO.extractStudioModel(buf), MODEL);
  const names = IO.listEntries(buf).map((e) => e.name).sort(); assert.deepEqual(names, ['.info', 'model.ldr', 'modelv2.ldr']);
  assert.throws(() => IO.readEntry(buf, IO.listEntries(buf).find((e) => e.name === 'modelv2.ldr'), 'wrong'));
});
test('a file that is not a zip gives a clear error', () => { assert.throws(() => IO.extractStudioModel(Buffer.from('not a zip at all, just text')), /Not a zip/); });
