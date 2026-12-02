const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const L = require('../src/ldraw.js');
const IO = require('../src/iozip.js');

// Identity matrix part lines: "1 colour x y z a b c d e f g h i file"
const part = (color, x, y, z, file, rot = '1 0 0 0 1 0 0 0 1') => `1 ${color} ${x} ${y} ${z} ${rot} ${file}`;

const MODEL = [
  '0 FILE robot.ldr',
  part(16, 0, 0, 0, 'chassis.ldr'),
  part(4, 0, -24, 0, '3001.dat'),           // red 2x4 brick sitting on the chassis plate (y up is negative)
  '0 STEP',
  '0 FILE chassis.ldr',
  part(7, 0, 0, 0, '3020.dat'),             // 2x4 plate
  part(7, 60, 0, 0, '3020.dat'),            // another plate 60 LDU to the side
  part(0, 100, 0, 0, '99999.dat'),          // unknown part
].join('\n');

test('parses .mpd sub-models and flattens them', () => {
  const doc = L.parseDocument(MODEL);
  assert.equal(doc.main, 'robot.ldr');
  assert.deepEqual(Object.keys(doc.files).sort(), ['chassis.ldr', 'robot.ldr']);
  const inst = L.flatten(doc);
  assert.equal(inst.length, 4);
  assert.deepEqual(inst.map((i) => i.file).sort(), ['3001.dat', '3020.dat', '3020.dat', '99999.dat']);
  assert.equal(inst.find((i) => i.file === '3001.dat').color, 4);
  assert.equal(inst.filter((i) => i.color === 7).length, 2);          // colour 7 given by the sub-model line
});

test('transform chain: translation and rotation are applied in the right order', () => {
  const doc = L.parseDocument([
    '0 FILE a.ldr', part(16, 100, 0, 0, 'b.ldr', '0 0 -1 0 1 0 1 0 0'), // rotate 90 degrees about Y, move +100 in x
    '0 FILE b.ldr', part(1, 20, 0, 0, '3005.dat'),
  ].join('\n'));
  const [i] = L.flatten(doc);
  // point (20,0,0) in b -> rotation maps x to -z... (a b c; d e f; g h i) = (0 0 -1; 0 1 0; 1 0 0): x' = -z, z' = x
  const p = L.xf(i.m, 0, 0, 0);
  assert.deepEqual(p.map((v) => Math.round(v)), [100, 0, 20]);
});

test('self-referencing sub-models do not loop forever', () => {
  const doc = L.parseDocument(['0 FILE a.ldr', part(16, 0, 0, 0, 'a.ldr'), part(16, 0, 0, 0, '3005.dat')].join('\n'));
  assert.equal(L.flatten(doc).length, 1);
});

test('buildModel without a part library: known parts become correct boxes, unknown ones are counted', async () => {
  const m = await L.buildModel(MODEL);
  assert.equal(m.stats.parts, 4);
  assert.equal(m.stats.approx, 3);
  assert.equal(m.stats.unknown, 1);
  assert.deepEqual(m.stats.unknownNames[0], ['99999.dat', 1]);
  // plates are 80 x 40 LDU = 3.2 x 1.6 cm; two of them 60 LDU apart -> 140 LDU = 5.6 cm wide; unknown part at x=100 (+/-10)
  const [w, h, d] = m.bbox.size;
  assert.ok(Math.abs(w - 6.0) < 1e-6, 'width ' + w);   // from x=-40 (first plate) to x=110 (unknown part box)
  assert.ok(Math.abs(d - 1.6) < 1e-6, 'depth ' + d);
  assert.ok(Math.abs(h - 48 * 0.04) < 1e-6, 'height ' + h);   // brick above (24) + the unknown part's 24 LDU box hanging below y=0
  assert.ok(m.byColor[L.colorHex(4)], 'red brick present');
  // Y is flipped: the red brick (y = -24) must sit ABOVE the plates (higher Y)
  const red = m.byColor[L.colorHex(4)];
  const grey = m.byColor[L.colorHex(7)];
  const top = (a) => Math.max(...a.filter((_, i) => i % 3 === 1));
  assert.ok(top(red) > top(grey));
});

test('buildModel with a part library: real triangles, nested primitives and colour 16 inheritance', async () => {
  const lib = {
    'simple.dat': ['0 simple', '3 16 0 0 0 10 0 0 0 0 10', part(16, 0, 0, 0, 'prim.dat')].join('\n'),
    'prim.dat': '4 24 0 0 0 10 0 0 10 0 10 0 0 10\n4 16 0 -5 0 10 -5 0 10 -5 10 0 -5 10',
  };
  const readPart = async (n) => (lib[n] !== undefined ? lib[n] : null);
  const m = await L.buildModel(part(14, 0, 0, 0, 'simple.dat') + '\n' + part(15, 50, 0, 0, '3005.dat'), { readPart });
  assert.equal(m.stats.exact, 1);       // simple.dat loaded from the library
  assert.equal(m.stats.approx, 1);      // 3005 not in the library -> fallback box
  const yellow = m.byColor[L.colorHex(14)];
  assert.equal(yellow.length / 9, 1 + 2 + 0, 'one triangle + the 16-coloured quad (2 triangles); 24-coloured edge colour quad is kept under its own colour');
});

test('direct colours (0x2RRGGBB) are honoured', () => {
  assert.equal(L.colorHex(0x2FF8800), 0xFF8800);
  assert.equal(L.colorHex(4), 0xb40000);
});

test('rejects empty / non-LDraw input', async () => {
  await assert.rejects(() => L.buildModel('hello world'), /no parts|does not contain/);
});

test('Studio .io (ZipCrypto, password soho0909) is unpacked', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'io-'));
  fs.writeFileSync(path.join(dir, 'model.ldr'), '0 old model\n' + part(16, 0, 0, 0, '3001.dat') + '\n');
  fs.writeFileSync(path.join(dir, 'modelv2.ldr'), MODEL);
  fs.writeFileSync(path.join(dir, '.info'), 'x');
  execFileSync('zip', ['-q', '-P', IO.STUDIO_PASSWORD, '../test.io', 'model.ldr', 'modelv2.ldr', '.info'], { cwd: dir });
  const buf = fs.readFileSync(path.join(dir, '..', 'test.io'));
  const text = IO.extractStudioModel(buf);
  assert.equal(text, MODEL);
  // stored (method 0) and deflate (method 8) entries both work; wrong password gives garbage / error, not a crash
  const names = IO.listEntries(buf).map((e) => e.name).sort();
  assert.deepEqual(names, ['.info', 'model.ldr', 'modelv2.ldr']);
  assert.throws(() => IO.readEntry(buf, IO.listEntries(buf).find((e) => e.name === 'modelv2.ldr'), 'wrong'));
});

test('a file that is not a zip gives a clear error', () => {
  assert.throws(() => IO.extractStudioModel(Buffer.from('not a zip at all, just text')), /Not a zip/);
});
