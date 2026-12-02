'use strict';

/* ---------- block definitions ---------- */
const CATS = {
  action: { name: 'Action Blocks', color: '#4aa43d', tint: '#e4e5e7' },
  flow:   { name: 'Flow Control', color: '#f7941d', tint: '#e4e5e7' },
  sensor: { name: 'Sensor Blocks', color: '#fbd000', tint: '#e4e5e7' },
  data:   { name: 'Data Operations', color: '#e3001b', tint: '#e4e5e7' },
  adv:    { name: 'Advanced', color: '#0072bc', tint: '#e4e5e7' },
  my:     { name: 'My Blocks', color: '#00a99d', tint: '#e4e5e7' },
};
const PORTS_OUT = ['A', 'B', 'C', 'D'];
const PORTS_IN = ['1', '2', '3', '4'];
const sel = (...o) => o;

const DEFS = {
  mmotor:  { cat: 'action', label: 'Medium Motor', ico: 'MM', params: [
    { k: 'port', t: 'select', o: PORTS_OUT, d: 'A' }, { k: 'mode', t: 'select', o: sel('On for Rotations', 'On for Seconds', 'On', 'Off'), d: 'On for Rotations' }, { k: 'power', t: 'num', d: 50, l: 'Power' }, { k: 'amount', t: 'num', d: 1, l: 'Amount' }] },
  lmotor:  { cat: 'action', label: 'Large Motor', ico: 'LM', params: [
    { k: 'port', t: 'select', o: PORTS_OUT, d: 'B' }, { k: 'mode', t: 'select', o: sel('On for Rotations', 'On for Seconds', 'On', 'Off'), d: 'On for Rotations' }, { k: 'power', t: 'num', d: 50, l: 'Power' }, { k: 'amount', t: 'num', d: 1, l: 'Amount' }] },
  steer:   { cat: 'action', label: 'Move Steering', ico: 'MS', params: [
    { k: 'mode', t: 'select', o: sel('On for Rotations', 'On for Seconds', 'On', 'Off'), d: 'On for Rotations' }, { k: 'steer', t: 'num', d: 0, l: 'Steering' }, { k: 'power', t: 'num', d: 50, l: 'Power' }, { k: 'amount', t: 'num', d: 2, l: 'Amount' }] },
  tank:    { cat: 'action', label: 'Move Tank', ico: 'MT', params: [
    { k: 'mode', t: 'select', o: sel('On for Rotations', 'On for Seconds', 'On', 'Off'), d: 'On for Rotations' }, { k: 'left', t: 'num', d: 50, l: 'Left' }, { k: 'right', t: 'num', d: 50, l: 'Right' }, { k: 'amount', t: 'num', d: 2, l: 'Amount' }] },
  display: { cat: 'action', label: 'Display', ico: 'DS', params: [
    { k: 'mode', t: 'select', o: sel('Text', 'Image', 'Shapes'), d: 'Text' }, { k: 'text', t: 'text', d: 'Hello', l: 'Text' }] },
  sound:   { cat: 'action', label: 'Sound', ico: 'SN', params: [
    { k: 'mode', t: 'select', o: sel('Play Tone', 'Play Note', 'Play File'), d: 'Play Tone' }, { k: 'freq', t: 'num', d: 440, l: 'Hz' }, { k: 'dur', t: 'num', d: 0.5, l: 'Seconds' }] },
  light:   { cat: 'action', label: 'Brick Status Light', ico: 'LT', params: [
    { k: 'color', t: 'select', o: sel('Green', 'Orange', 'Red', 'Off'), d: 'Green' }, { k: 'pulse', t: 'select', o: sel('Steady', 'Pulse'), d: 'Steady' }] },

  wait:    { cat: 'flow', label: 'Wait', ico: 'WT', params: [
    { k: 'mode', t: 'select', o: sel('Time', 'Touch Sensor', 'Color Sensor', 'Ultrasonic Sensor', 'Brick Buttons'), d: 'Time' },
    { k: 'secs', t: 'num', d: 1, l: 'Seconds', show: (p) => p.mode === 'Time' },
    { k: 'cmp', t: 'select', o: sel('<', '>'), d: '<', show: (p) => p.mode === 'Color Sensor' || p.mode === 'Ultrasonic Sensor' },
    { k: 'val', t: 'num', d: 20, l: 'Value', show: (p) => p.mode === 'Color Sensor' || p.mode === 'Ultrasonic Sensor' }] },
  loop:    { cat: 'flow', label: 'Loop', ico: 'LP', container: 'loop', params: [
    { k: 'mode', t: 'select', o: sel('Count', 'Forever', 'Time'), d: 'Count' }, { k: 'count', t: 'num', d: 3, l: 'Count / seconds' }] },
  switch:  { cat: 'flow', label: 'Switch', ico: 'SW', container: 'switch', params: [
    { k: 'cond', t: 'select', o: sel('Touch Sensor', 'Color Sensor', 'Ultrasonic Sensor', 'Logic'), d: 'Touch Sensor' }] },
  brk:     { cat: 'flow', label: 'Loop Interrupt', ico: 'LI', params: [] },

  touch:   { cat: 'sensor', label: 'Touch Sensor', ico: 'TS', params: [{ k: 'port', t: 'select', o: PORTS_IN, d: '1' }, { k: 'mode', t: 'select', o: sel('Compare State', 'Measure State'), d: 'Compare State' }] },
  color:   { cat: 'sensor', label: 'Color Sensor', ico: 'CS', params: [{ k: 'port', t: 'select', o: PORTS_IN, d: '3' }, { k: 'mode', t: 'select', o: sel('Measure Color', 'Measure Reflected Light', 'Measure Ambient Light'), d: 'Measure Color' }] },
  gyro:    { cat: 'sensor', label: 'Gyro Sensor', ico: 'GS', params: [{ k: 'port', t: 'select', o: PORTS_IN, d: '2' }, { k: 'mode', t: 'select', o: sel('Measure Angle', 'Measure Rate', 'Reset'), d: 'Measure Angle' }] },
  ultra:   { cat: 'sensor', label: 'Ultrasonic Sensor', ico: 'US', params: [{ k: 'port', t: 'select', o: PORTS_IN, d: '4' }, { k: 'mode', t: 'select', o: sel('Measure Distance (cm)', 'Presence'), d: 'Measure Distance (cm)' }] },
  ir:      { cat: 'sensor', label: 'Infrared Sensor', ico: 'IR', params: [{ k: 'port', t: 'select', o: PORTS_IN, d: '4' }, { k: 'mode', t: 'select', o: sel('Proximity', 'Beacon'), d: 'Proximity' }] },
  rot:     { cat: 'sensor', label: 'Motor Rotation', ico: 'MR', params: [{ k: 'port', t: 'select', o: PORTS_OUT, d: 'B' }, { k: 'mode', t: 'select', o: sel('Degrees', 'Rotations', 'Reset'), d: 'Degrees' }] },
  timer:   { cat: 'sensor', label: 'Timer', ico: 'TM', params: [{ k: 'mode', t: 'select', o: sel('Measure', 'Reset'), d: 'Measure' }] },
  buttons: { cat: 'sensor', label: 'Brick Buttons', ico: 'BB', params: [{ k: 'mode', t: 'select', o: sel('Compare', 'Measure'), d: 'Compare' }] },

  variable:{ cat: 'data', label: 'Variable', ico: 'VR', params: [{ k: 'name', t: 'text', d: 'x', l: 'Name' }, { k: 'mode', t: 'select', o: sel('Write', 'Read'), d: 'Write' }, { k: 'val', t: 'num', d: 0, l: 'Value' }] },
  constant:{ cat: 'data', label: 'Constant', ico: 'CN', params: [{ k: 'val', t: 'num', d: 1, l: 'Value' }] },
  math:    { cat: 'data', label: 'Math', ico: 'MA', params: [{ k: 'op', t: 'select', o: sel('Add', 'Subtract', 'Multiply', 'Divide'), d: 'Add' }, { k: 'a', t: 'num', d: 1, l: 'A' }, { k: 'b', t: 'num', d: 1, l: 'B' }] },
  compare: { cat: 'data', label: 'Compare', ico: 'CP', params: [{ k: 'op', t: 'select', o: sel('=', '≠', '>', '<'), d: '>' }, { k: 'a', t: 'num', d: 1, l: 'A' }, { k: 'b', t: 'num', d: 0, l: 'B' }] },
  random:  { cat: 'data', label: 'Random', ico: 'RN', params: [{ k: 'lo', t: 'num', d: 0, l: 'Min' }, { k: 'hi', t: 'num', d: 100, l: 'Max' }] },
  logic:   { cat: 'data', label: 'Logic', ico: 'LG', params: [{ k: 'op', t: 'select', o: sel('AND', 'OR', 'NOT'), d: 'AND' }] },

  file:    { cat: 'adv', label: 'File Access', ico: 'FA', params: [{ k: 'mode', t: 'select', o: sel('Read', 'Write', 'Delete'), d: 'Write' }, { k: 'name', t: 'text', d: 'log.txt', l: 'File' }] },
  message: { cat: 'adv', label: 'Messaging', ico: 'MG', params: [{ k: 'mode', t: 'select', o: sel('Send Text', 'Receive Text'), d: 'Send Text' }, { k: 'title', t: 'text', d: 'ABC', l: 'Title' }] },
  bt:      { cat: 'adv', label: 'Bluetooth', ico: 'BT', params: [{ k: 'mode', t: 'select', o: sel('On', 'Off', 'Visibility'), d: 'On' }] },
  keep:    { cat: 'adv', label: 'Keep Awake', ico: 'KA', params: [] },
  stopp:   { cat: 'adv', label: 'Stop Program', ico: 'SP', params: [] },
  raw:     { cat: 'adv', label: 'Raw Sensor', ico: 'RS', params: [{ k: 'port', t: 'select', o: PORTS_IN, d: '1' }] },
};

/* ---------- icons ---------- */
const P = {
  mmotor: '<circle cx="12" cy="12" r="4"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
  steer: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M12 14v7M10 11L3.5 9.5M14 11l6.5-1.5"/>',
  tank: '<rect x="3" y="7" width="18" height="10" rx="5"/><path d="M8 12h8"/>',
  display: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12"/>',
  light: '<path d="M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z"/>',
  wait: '<circle cx="12" cy="13" r="8"/><path d="M12 8v5l3 2M9 2h6"/>',
  loop: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 01-3 3H3"/>',
  switch: '<circle cx="6" cy="5" r="2"/><circle cx="18" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M6 7v3a4 4 0 004 4h4a4 4 0 014 4M18 7v5"/>',
  brk: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
  touch: '<rect x="4" y="12" width="16" height="8" rx="2"/><rect x="8" y="5" width="8" height="7" rx="1"/>',
  color: '<path d="M12 3s6 6.5 6 11a6 6 0 01-12 0c0-4.5 6-11 6-11z"/>',
  gyro: '<circle cx="12" cy="12" r="9"/><path d="M12 12l4-6"/><circle cx="12" cy="12" r="1.2"/>',
  ultra: '<path d="M4 12h2M8 7v10M12 4v16M16 7v10M20 12h-2"/>',
  ir: '<path d="M3 12h4M10 8l8-4v16l-8-4z"/>',
  rot: '<path d="M20 12a8 8 0 11-3-6.2"/><path d="M20 3v5h-5"/>',
  timer: '<circle cx="12" cy="14" r="7"/><path d="M12 10v4M9 2h6M19 6l-1.5 1.5"/>',
  buttons: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  variable: '<path d="M5 6l6 12M11 6L5 18M15 9h5M15 15h5"/>',
  constant: '<path d="M8 4l-2 16M16 4l-2 16M4 9h16M3 15h16"/>',
  math: '<path d="M12 5v14M5 12h14"/>',
  compare: '<path d="M5 9h14M5 15h14"/>',
  random: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1"/><circle cx="15" cy="15" r="1"/><circle cx="15" cy="9" r="1"/><circle cx="9" cy="15" r="1"/>',
  logic: '<path d="M7 5a7 7 0 000 14M17 5a7 7 0 010 14M7 12h10"/>',
  file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',
  message: '<path d="M4 5h16v11H9l-5 4z"/>',
  bt: '<path d="M7 7l10 10-5 4V3l5 4L7 17"/>',
  keep: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  stopp: '<rect x="5" y="5" width="14" height="14" rx="2"/>',
  raw: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
};
P.lmotor = P.mmotor;
const ICON_OF = { ...P };
function icon(type) {
  return `<svg class="gi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ICON_OF[type] || P.keep}</svg>`;
}

/* ---------- state ---------- */
let uid = 1;
const nid = () => 'b' + uid++;
const mk = (type) => {
  const def = DEFS[type];
  const b = { id: nid(), type, p: {} };
  def.params.forEach((q) => (b.p[q.k] = q.d));
  if (def.container === 'loop') b.children = [];
  if (def.container === 'switch') b.cases = [[], []];
  return b;
};
const newProgram = (name) => ({ id: nid(), name, seq: [] });

let programs = [newProgram('Program')];
let active = 0;
let selected = null;
let palCat = 'action';
let running = false;
const portVals = { 1: 0, 2: 0, 3: 0, 4: 0, A: 0, B: 0, C: 0, D: 0 };

const $ = (s) => document.querySelector(s);
const cur = () => programs[active];

/* ---------- tree helpers ---------- */
function arrays(prog) {
  // every sequence array in a program
  const out = [prog.seq];
  const walk = (list) => list.forEach((b) => {
    if (b.children) { out.push(b.children); walk(b.children); }
    if (b.cases) b.cases.forEach((c) => { out.push(c); walk(c); });
  });
  walk(prog.seq);
  return out;
}
function find(id) {
  for (const arr of arrays(cur())) {
    const i = arr.findIndex((b) => b.id === id);
    if (i >= 0) return { arr, i, b: arr[i] };
  }
  return null;
}
function contains(block, id) {
  const kids = [...(block.children || []), ...(block.cases ? block.cases.flat() : [])];
  return kids.some((k) => k.id === id || contains(k, id));
}

/* ---------- rendering ---------- */
function render() {
  renderTabs(); renderCanvas(); renderPalette(); renderBrick();
}

function renderTabs() {
  const t = $('#tabs');
  t.innerHTML = '';
  const wr = el('button', 'stab wrench');
  wr.title = 'Project properties';
  wr.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a4 4 0 00-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 005.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/></svg>';
  wr.onclick = () => log('Project properties are not available yet.');
  t.append(wr);
  programs.forEach((p, i) => {
    const b = el('button', 'stab' + (i === active ? ' active' : ''));
    const ic = el('span', 'sico'); ic.innerHTML = icon('display');
    const name = el('span', '', p.name);
    name.ondblclick = () => { const n = prompt('Rename program', p.name); if (n) { p.name = n; render(); } };
    const x = el('span', 'x', '×');
    x.onclick = (e) => { e.stopPropagation(); if (programs.length > 1) { programs.splice(i, 1); active = Math.max(0, Math.min(active, programs.length - 1)); selected = null; render(); } };
    b.append(ic, name, x);
    b.onclick = () => { active = i; selected = null; render(); };
    t.append(b);
  });
  const plus = el('button', 'stab plus', '+');
  plus.onclick = () => { programs.push(newProgram('Program ' + (programs.length + 1))); active = programs.length - 1; render(); };
  t.append(plus);
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function renderCanvas() {
  const c = $('#canvas');
  c.innerHTML = '';
  const row = el('div', 'seq');
  const start = el('div', 'startblock');
  start.innerHTML = '<div class="sstrip"></div><svg viewBox="0 0 24 24"><path d="M6 3l15 9-15 9z"/></svg>';
  start.title = 'Run program';
  start.onclick = run;
  row.append(start);
  fillSeq(row, cur().seq);
  c.append(row);
}

function fillSeq(row, arr) {
  row.append(slot(arr, 0));
  arr.forEach((b, i) => {
    row.append(renderBlock(b));
    row.append(slot(arr, i + 1));
  });
}

function slot(arr, index) {
  const s = el('div', 'slot');
  s.ondragover = (e) => { e.preventDefault(); e.stopPropagation(); s.classList.add('over'); };
  s.ondragleave = () => s.classList.remove('over');
  s.ondrop = (e) => {
    e.preventDefault(); e.stopPropagation();
    const data = e.dataTransfer.getData('text/plain');
    if (data.startsWith('new:')) {
      const b = mk(data.slice(4));
      arr.splice(index, 0, b);
      selected = b.id;
    } else if (data.startsWith('move:')) {
      const id = data.slice(5);
      const f = find(id);
      if (!f) return;
      if (arraysIn(f.b).includes(arr)) return; // can't drop a container into itself
      f.arr.splice(f.i, 1);
      if (f.arr === arr && f.i < index) index--;
      arr.splice(index, 0, f.b);
      selected = id;
    }
    render();
  };
  return s;
}
function arraysIn(b) {
  const out = [];
  const walk = (x) => { if (x.children) { out.push(x.children); x.children.forEach(walk); } if (x.cases) x.cases.forEach((c) => { out.push(c); c.forEach(walk); }); };
  walk(b);
  return out;
}

function paramFields(b, container) {
  const def = DEFS[b.type];
  const frag = document.createDocumentFragment();
  def.params.forEach((q) => {
    if (b.type === 'loop' && q.k === 'count' && b.p.mode === 'Forever') return;
    if (q.show && !q.show(b.p)) return;
    const wrap = el('div', 'pfield' + (q.t === 'select' ? ' w100' : ''));
    if (!container) wrap.append(el('label', '', q.l || q.k));
    let f;
    if (q.t === 'select') {
      f = document.createElement('select');
      q.o.forEach((o) => { const op = el('option', '', o); op.value = o; if (o === b.p[q.k]) op.selected = true; f.append(op); });
      f.onchange = () => { b.p[q.k] = f.value; render(); };
    } else {
      f = document.createElement('input');
      f.type = q.t === 'num' ? 'number' : 'text';
      f.value = b.p[q.k];
      f.oninput = () => { b.p[q.k] = q.t === 'num' ? Number(f.value) : f.value; };
    }
    f.onmousedown = (e) => e.stopPropagation();
    f.draggable = false;
    // keep drag handle usable: stop drag starting from fields
    f.ondragstart = (e) => e.preventDefault();
    if (container) frag.append(f); else { wrap.append(f); frag.append(wrap); }
  });
  return frag;
}

function wireDrag(node, b) {
  node.draggable = true;
  node.ondragstart = (e) => { e.stopPropagation(); e.dataTransfer.setData('text/plain', 'move:' + b.id); e.dataTransfer.effectAllowed = 'move'; };
  node.onclick = (e) => { e.stopPropagation(); selected = b.id; renderCanvas(); };
}

function renderBlock(b) {
  const def = DEFS[b.type];
  const cat = CATS[def.cat];
  if (def.container) {
    const box = el('div', 'container' + (selected === b.id ? ' sel' : ''));
    box.dataset.id = b.id;
    box.style.setProperty('--c', cat.color);
    const head = el('div', 'chead');
    const hi = el('span', 'hico'); hi.innerHTML = icon(b.type);
    head.append(hi, el('span', 'hname', def.label));
    head.append(paramFields(b, true));
    wireDrag(head, b);
    box.append(head);
    box.onclick = (e) => { e.stopPropagation(); selected = b.id; renderCanvas(); };
    if (def.container === 'loop') {
      const row = el('div', 'seq'); fillSeq(row, b.children); box.append(row);
    } else {
      ['True / Touched', 'False / Released'].forEach((lbl, i) => {
        box.append(el('div', 'case-label', lbl));
        const row = el('div', 'seq'); fillSeq(row, b.cases[i]); box.append(row);
      });
    }
    return box;
  }
  const n = el('div', 'block cat-' + def.cat + (selected === b.id ? ' sel' : ''));
  n.dataset.id = b.id;
  n.style.setProperty('--c', cat.color);
  const strip = el('div', 'bstrip');
  strip.append(el('span', 'bname', def.label), el('span', 'bsum', summary(b)));
  const body = el('div', 'bbody');
  const ic = el('div', 'bico'); ic.innerHTML = icon(b.type);
  body.append(ic);
  if (def.params.length) { const f = el('div', 'bfields'); f.append(paramFields(b, false)); body.append(f); }
  n.append(strip, body);
  wireDrag(n, b);
  return n;
}

function summary(b) {
  const p = b.p;
  if (p.port) return p.port;
  if (b.type === 'steer' || b.type === 'tank') return 'B+C';
  if (b.type === 'wait') return p.mode === 'Time' ? p.secs + 's' : '';
  return '';
}

function renderPalette() {
  const cat = CATS[palCat];
  const p = $('#palette');
  p.innerHTML = '';
  Object.entries(DEFS).filter(([, d]) => d.cat === palCat).forEach(([type, d]) => {
    const it = el('div', 'pitem cat-' + d.cat);
    it.style.setProperty('--c', cat.color);
    it.title = d.label + ' (drag onto the program, or double-click)';
    const tile = el('div', 'ptile');
    tile.append(el('div', 'pstrip'));
    const ic = el('div', 'pico'); ic.innerHTML = icon(type);
    tile.append(ic);
    it.append(tile, el('div', 'nm', d.label));
    it.draggable = true;
    it.ondragstart = (e) => { e.dataTransfer.setData('text/plain', 'new:' + type); e.dataTransfer.effectAllowed = 'copy'; };
    it.ondblclick = () => { const b = mk(type); cur().seq.push(b); selected = b.id; render(); };
    p.append(it);
  });
  if (palCat === 'my') p.append(el('div', 'empty', 'No My Blocks yet.'));
  const tabs = $('#palette-tabs');
  tabs.innerHTML = '';
  Object.entries(CATS).forEach(([k, c]) => {
    const t = el('button', 'ptab ' + k + (k === palCat ? ' active' : ''), c.name);
    t.style.setProperty('--c', c.color);
    t.onclick = () => { palCat = k; renderPalette(); };
    tabs.append(t);
  });
}

let hwView = 'info';
let runTarget = 'log';          // 'log' | 'sim' | 'brick'
let link = null;                // EV3Link while a brick is connected
let brickInfo = null;
let brickConfirmed = false;
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function renderBrick() {
  const body = $('#hwbody');
  $('#hwInfoBtn').classList.toggle('on', hwView === 'info');
  $('#hwPortsBtn').classList.toggle('on', hwView === 'ports');
  if (hwView === 'info') {
    const row = link
      ? `<div class="brickrow"><span class="dot"></span><b>${esc(brickInfo.name)}</b><span>battery ${brickInfo.battery.toFixed(1)} V</span></div>`
      : '<div class="nobrick">No Brick Connected</div>';
    body.innerHTML = `<div class="hwhead"><span class="hwcol"></span>
      <span class="hwcol c1"><svg viewBox="0 0 24 24" fill="none" stroke="#555" stroke-width="2"><path d="M20 12a8 8 0 11-3-6.2M20 3v5h-5"/></svg></span>
      <span class="hwcol c2">USB</span><span class="hwcol c3">BT</span><span class="hwcol c4">Wi-Fi</span></div>
      <div class="hwlist">${row}</div>
      <div class="hwconn">
        <button class="pbtn" data-c="usb" title="Connect with the USB cable">USB</button>
        <button class="pbtn" data-c="bt" title="Connect over Bluetooth (pair the brick in your system settings first)">Bluetooth</button>
        <button class="pbtn" data-c="serial" title="Any serial port, e.g. /dev/rfcomm0">Serial</button>
        ${link ? '<button class="pbtn" data-c="test">Test brick</button><button class="pbtn" data-c="off">Disconnect</button>' : ''}
        <select id="runTarget" title="Where the green play button runs the program">
          <option value="log">Run: log only</option><option value="sim">Run: 3D simulator</option><option value="brick">Run: on the brick</option></select>
      </div>`;
    body.querySelectorAll('[data-c]').forEach((btn) => { btn.onclick = () => brickAction(btn.dataset.c); });
    const sel2 = body.querySelector('#runTarget');
    sel2.value = runTarget;
    sel2.onchange = () => { runTarget = sel2.value; };
    return;
  }
  const cell = (list, cls) => list.map((p) => {
    const on = Number(portVals[p]) !== 0;
    return `<div class="prt ${cls}${on ? ' on' : ''}"><b>${p}</b><span>${portVals[p]}</span></div>`;
  }).join('');
  body.innerHTML = `<div class="ports"><div class="prow">${cell(PORTS_OUT, 'o')}</div>
    <div class="lcd"><div>EV3 Studio</div><small>${running ? 'running…' : 'ready'}</small></div>
    <div class="prow">${cell(PORTS_IN, 'i')}</div></div>`;
}

/* ---------- logging ---------- */
function log(msg) {
  for (const id of ['#console', '#simLog']) {
    const c = $(id);
    if (!c) continue;
    c.append(el('div', '', msg));
    c.scrollTop = c.scrollHeight;
  }
}

/* ---------- running programs ---------- */
const lit = (id, on) => { const n = document.querySelector(`[data-id="${id}"]`); if (n) n.classList.toggle('running', on); };
let activeRunner = null;

let audio;
function beep(freq, dur) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = freq; g.gain.value = 0.05;
    o.connect(g); g.connect(audio.destination);
    o.start(); o.stop(audio.currentTime + Math.min(dur, 1.5));
  } catch (_) { /* no audio */ }
}

/* one shared simulator: the 3D tab shows it, the editor can run programs on it */
const simInst = new EV3Sim.Sim({ arena: 'wall' });
const simBe = EV3Runner.simBackend(simInst);
simBe.onSound = (f, d) => beep(f, d);
let simSpeed = 1;
let lastTick = performance.now();
setInterval(() => {
  const n = performance.now();
  const dt = Math.min(0.1, (n - lastTick) / 1000);
  lastTick = n;
  simInst.tick(dt * simSpeed);
}, 16);

function blockLabel(id) {
  for (const prog of programs) for (const arr of arrays(prog)) { const b = arr.find((x) => x.id === id); if (b) return DEFS[b.type].label; }
  return '';
}

async function runWith(be, program) {
  if (running) return;
  running = true; renderBrick(); updateSimButtons();
  $('#console').innerHTML = ''; $('#simLog').innerHTML = '';
  activeRunner = EV3Runner.createRunner({
    backend: be, log,
    highlight: (id, on) => { lit(id, on); const n = $('#simNow'); if (n && on) n.textContent = 'Running: ' + blockLabel(id); },
  });
  try { await activeRunner.run(program); }
  catch (e) { log('Stopped by an error: ' + (e && e.message ? e.message : e)); }
  finally {
    running = false; activeRunner = null;
    document.querySelectorAll('.running').forEach((n) => n.classList.remove('running'));
    const n = $('#simNow'); if (n) n.textContent = 'Drive by hand with W A S D or the arrow keys.';
    renderBrick(); updateSimButtons();
  }
}

async function run() {
  if (running) return;
  if (runTarget === 'brick') {
    if (!link) { log('No brick connected. Use USB or Bluetooth in the Hardware panel first.'); return; }
    if (!brickConfirmed) {
      if (!confirm('This will move the real robot. Put it somewhere with room around it, then press OK.')) return;
      brickConfirmed = true;
    }
    return runWith(EV3Proto.brickBackend(link, { leftPort: simInst.cfg.leftPort, rightPort: simInst.cfg.rightPort }), cur());
  }
  if (runTarget === 'sim') { showSim(); return runWith(simBe, cur()); }
  const be = EV3Runner.logBackend();
  be.sound = async (f, d) => { beep(f, d); await be.sleep(d); };
  return runWith(be, cur());
}

function stopAll() {
  if (activeRunner) activeRunner.stop();
  simInst.stop();
  if (link) link.motorStop(0x0F, 1).catch(() => {});
}

/* ---------- real brick: USB / Bluetooth ---------- */
async function brickAction(kind) {
  if (kind === 'off') { await disconnectBrick(); return; }
  if (kind === 'test') { await testBrick(); return; }
  if (link) await disconnectBrick();
  try {
    log('Connecting…');
    const tr = kind === 'usb' ? await EV3Transport.connectUSB()
      : kind === 'bt' ? await EV3Transport.connectBluetooth() : await EV3Transport.connectSerial();
    const l = new EV3Proto.EV3Link(tr);
    const volts = await l.battery();
    link = l; brickInfo = { name: tr.name, battery: volts, kind };
    runTarget = 'brick'; brickConfirmed = false;
    log(`Connected to ${tr.name}. Battery ${volts.toFixed(1)} V. The play button now runs programs on the brick.`);
  } catch (e) {
    link = null; brickInfo = null;
    if (e && e.name === 'NotFoundError') log('No brick chosen. USB: plug the cable in and switch the brick on. Bluetooth: pair the brick in your system settings first (PIN 1234).');
    else log('Could not connect: ' + (e && e.message ? e.message : e) + (kind === 'usb' ? '  (If this says "access denied", your system needs permission to use the USB device.)' : ''));
  }
  renderBrick();
}

async function disconnectBrick() {
  try { if (link) { await link.motorStop(0x0F, 1).catch(() => {}); await link.close(); } } catch (_) { /* ignore */ }
  link = null; brickInfo = null; if (runTarget === 'brick') runTarget = 'log';
  log('Disconnected.');
  renderBrick();
}

async function testBrick() {
  if (!link) { log('Connect a brick first.'); return; }
  log('--- Brick self-test ---');
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const step = async (name, fn) => {
    try { const r = await fn(); log('PASS  ' + name + (r !== undefined ? ': ' + r : '')); return true; }
    catch (e) { log('FAIL  ' + name + ': ' + (e && e.message ? e.message : e)); return false; }
  };
  await step('battery', async () => (await link.battery()).toFixed(2) + ' V');
  await step('status light', async () => { await link.led(1); await wait(300); await link.led(2); await wait(300); await link.led(1); });
  await step('speaker', async () => { await link.tone(40, 660, 250); await wait(300); });
  for (const port of [1, 2, 3, 4]) await step(`sensor port ${port}`, async () => `reads ${(await link.readSI(port, 0, 0)).toFixed(1)} (0 if nothing is plugged in)`);
  if (confirm('Motor test: each plugged-in motor will turn briefly. Keep the robot lifted or clear of obstacles. Continue?')) {
    for (const p of ['A', 'B', 'C', 'D']) {
      await step(`motor ${p}`, async () => {
        const m = EV3Proto.PORT_MASK[p], c0 = await link.getCount(p);
        await link.motorPower(m, 25); await link.motorStart(m); await wait(350); await link.motorStop(m, 1); await wait(100);
        const d = (await link.getCount(p)) - c0;
        return Math.abs(d) > 5 ? `turned ${d} degrees` : 'did not move (fine if no motor is plugged into this port)';
      });
    }
  }
  log('--- Self-test finished ---');
}

/* ---------- 3D test tab ---------- */
let simReady = false;
let lastModel = null;     // { name, text } of the last imported model
let libDir = null;

function hideSim() { const p = $('#simpage'); if (p && !p.hidden) { p.hidden = true; View3D.hide(); } }
function refreshSimPrograms() {
  const sel2 = $('#simProgram'); const keep = sel2.value;
  sel2.innerHTML = '';
  programs.forEach((p, i) => { const o = el('option', '', p.name); o.value = i; sel2.append(o); });
  sel2.value = keep && programs[keep] ? keep : String(active);
}
function showSim() {
  $('#page').hidden = true;
  setTop('3D');
  $('#simpage').hidden = false;
  if (!simReady) {
    simReady = true;
    const sel3 = $('#simArena');
    Object.entries(EV3Sim.ARENAS).forEach(([k, a]) => { const o = el('option', '', a.name); o.value = k; sel3.append(o); });
    sel3.value = simInst.arenaName;
    View3D.init($('#simview'), simInst);
    window.api && window.api.ldrawInfo().then((d) => { libDir = typeof d === 'string' ? d : null; showLib(); });
  }
  refreshSimPrograms();
  View3D.show();
}
function showLib() {
  $('#simLibInfo').textContent = libDir ? 'Using library: ' + libDir : 'No part library chosen: known parts are drawn as exact-size blocks, other parts as small blocks.';
  $('#simLibClear').hidden = !libDir;
}

function syncCfgFields() {
  const c = simInst.cfg;
  $('#cfgWheel').value = c.wheelDiameter; $('#cfgTrack').value = c.track; $('#cfgRadius').value = c.radius;
  $('#cfgFront').value = c.usOffset; $('#cfgLeft').value = c.leftPort; $('#cfgRight').value = c.rightPort;
}
function readCfgFields() {
  const c = simInst.cfg, n = (id, d) => (Number($(id).value) > 0 ? Number($(id).value) : d);
  c.wheelDiameter = n('#cfgWheel', 5.6); c.track = n('#cfgTrack', 12); c.radius = n('#cfgRadius', 8);
  c.usOffset = c.colorOffset = Number($('#cfgFront').value) >= 0 ? Number($('#cfgFront').value) : 6;
  c.leftPort = $('#cfgLeft').value; c.rightPort = $('#cfgRight').value;
  if (!View3D.hasModel) View3D.useDefaultRobot();
}

async function buildAndShow(name, text) {
  const readPart = libDir && window.api ? (n) => window.api.ldrawPart(n) : null;
  const note = $('#simModelInfo');
  note.className = 'note'; note.textContent = 'Reading ' + name + '…';
  try {
    const built = await LDraw.buildModel(text, { readPart });
    View3D.setModel(built, name);
    const st = built.stats, [w, h, l] = View3D.footprint();
    const r5 = (v) => Math.round(v * 2) / 2;
    const c = simInst.cfg;
    c.track = Math.max(4, r5(w * 0.8)); c.radius = Math.max(3, r5(Math.max(w, l) / 2 * 0.9));
    c.usOffset = c.colorOffset = Math.max(1, r5(l / 2 - 0.5));
    syncCfgFields(); simInst.reset(); View3D.update(); View3D.focusRobot();
    let msg = `${name}: ${st.parts} parts, ${w.toFixed(1)} x ${l.toFixed(1)} x ${h.toFixed(1)} cm.`;
    if (st.exact) msg += ` ${st.exact} drawn exactly.`;
    if (st.approx) msg += ` ${st.approx} drawn as exact-size blocks.`;
    if (st.unknown) { msg += ` ${st.unknown} not recognised (small blocks): ` + st.unknownNames.slice(0, 4).map((x) => x[0]).join(', ') + '. Choose an LDraw library for exact shapes.'; note.className = 'note warn'; }
    if (Math.max(w, l) > 60) { msg += ' This model is big for the arena; try a smaller size scale.'; note.className = 'note warn'; }
    note.textContent = msg;
    log(msg);
  } catch (e) { note.className = 'note warn'; note.textContent = 'Could not read the model: ' + e.message; log('Could not read the model: ' + e.message); }
}

async function importModel() {
  if (window.api && window.api.openModel) {
    const r = await window.api.openModel();
    if (!r) return;
    if (r.error) { $('#simModelInfo').className = 'note warn'; $('#simModelInfo').textContent = r.name + ': ' + r.error; return; }
    lastModel = r; await buildAndShow(r.name, r.text);
  } else $('#simFile').click();
}

/* live sensor panel */
function updateReadout() {
  if ($('#simpage').hidden) return;
  const s = simInst, p = s.pose, m = s.motors;
  const row = (k, v) => `<b>${k}</b><span>${v}</span>`;
  $('#simReadout').innerHTML = [
    row('Ultrasonic', s.ultrasonic() + ' cm'), row('Colour', s.floorColor() + ' (' + s.colorId() + ')'), row('Reflected', s.reflected() + ' %'),
    row('Touch', s.touch() ? 'pressed' : 'released'), row('Gyro', s.gyroAngle() + '°'),
    row('Motors', ['A', 'B', 'C', 'D'].map((q) => q + ' ' + Math.round(m[q].count) + '°').join('  ')),
    row('Position', p.x.toFixed(1) + ', ' + p.z.toFixed(1) + ' cm'), row('Heading', ((p.h % 360) + 360) % 360 > 0 ? (((p.h % 360) + 360) % 360).toFixed(0) + '°' : '0°'),
    row('Time', s.time.toFixed(1) + ' s'),
  ].join('');
}
setInterval(updateReadout, 120);

function updateSimButtons() {
  const r = $('#simRun'); if (r) { r.disabled = running; $('#simStop').disabled = !running; }
}

/* manual driving (W A S D / arrows) */
const keysDown = new Set();
let manual = false;
function applyManual() {
  if (running || $('#simpage').hidden) return;
  let l = 0, r = 0;
  if (keysDown.has('w') || keysDown.has('arrowup')) { l += 50; r += 50; }
  if (keysDown.has('s') || keysDown.has('arrowdown')) { l -= 50; r -= 50; }
  if (keysDown.has('a') || keysDown.has('arrowleft')) { l -= 25; r += 25; }
  if (keysDown.has('d') || keysDown.has('arrowright')) { l += 25; r -= 25; }
  const c = simInst.cfg;
  if (l || r) { simInst.setPower(c.leftPort, l); simInst.setPower(c.rightPort, r); manual = true; }
  else if (manual) { simInst.stop(c.leftPort); simInst.stop(c.rightPort); manual = false; }
}
window.addEventListener('keydown', (e) => {
  const t = (e.target.tagName || '').toLowerCase();
  if (t === 'input' || t === 'select' || t === 'textarea') return;
  if (e.key === 'Escape') { stopAll(); return; }
  const k = e.key.toLowerCase();
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k) && !$('#simpage').hidden) { e.preventDefault(); keysDown.add(k); applyManual(); }
});
window.addEventListener('keyup', (e) => { keysDown.delete(e.key.toLowerCase()); applyManual(); });
window.addEventListener('blur', () => { keysDown.clear(); applyManual(); });

function wireSim() {
  $('#tab3D').onclick = showSim;
  $('#simImport').onclick = importModel;
  $('#simFile').onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (/\.io$/i.test(f.name)) { $('#simModelInfo').className = 'note warn'; $('#simModelInfo').textContent = 'Studio .io files can only be opened in the desktop app. In BrickLink Studio you can also use File > Export As > LDraw (.ldr).'; return; }
    lastModel = { name: f.name, text: await f.text() };
    await buildAndShow(lastModel.name, lastModel.text);
  };
  $('#simDefault').onclick = () => { lastModel = null; View3D.useDefaultRobot(); Object.assign(simInst.cfg, { wheelDiameter: 5.6, track: 12, radius: 8, usOffset: 6, colorOffset: 7 }); syncCfgFields(); simInst.reset(); $('#simModelInfo').className = 'note'; $('#simModelInfo').textContent = 'Built-in robot.'; };
  $('#simYaw').onchange = () => { View3D.setYaw(Number($('#simYaw').value)); if (lastModel) buildAndShow(lastModel.name, lastModel.text); };
  $('#simScale').onchange = () => { View3D.setScale(Number($('#simScale').value)); if (lastModel) buildAndShow(lastModel.name, lastModel.text); };
  $('#simLib').onclick = async () => {
    if (!window.api) { $('#simLibInfo').textContent = 'Choosing a library works in the desktop app.'; return; }
    const d = await window.api.ldrawChoose();
    if (d && d.error) { $('#simLibInfo').textContent = d.error; return; }
    libDir = typeof d === 'string' ? d : null; showLib();
    if (lastModel) buildAndShow(lastModel.name, lastModel.text);
  };
  $('#simLibClear').onclick = async () => { await window.api.ldrawClear(); libDir = null; showLib(); if (lastModel) buildAndShow(lastModel.name, lastModel.text); };
  ['#cfgWheel', '#cfgTrack', '#cfgRadius', '#cfgFront', '#cfgLeft', '#cfgRight'].forEach((id) => { $(id).onchange = readCfgFields; });
  $('#simArena').onchange = () => { View3D.setArena($('#simArena').value); simInst.reset(); };
  $('#simSpeed').onchange = () => { simSpeed = Number($('#simSpeed').value); };
  $('#simZoom').onclick = () => View3D.focusRobot();
  $('#simCam').onclick = () => View3D.resetCamera();
  $('#simFollow').onchange = () => { View3D.follow = $('#simFollow').checked; };
  $('#simRun').onclick = () => { const prog = programs[Number($('#simProgram').value)] || cur(); runWith(simBe, prog); };
  $('#simStop').onclick = stopAll;
  $('#simReset').onclick = () => { stopAll(); simInst.reset(); View3D.update(); $('#simLog').innerHTML = ''; };
  syncCfgFields(); updateSimButtons();
}

/* ---------- project files ---------- */
function snapshot() { return JSON.stringify({ app: 'ev3-studio', v: 1, programs }, null, 2); }
function restore(json) {
  const d = JSON.parse(json);
  if (!d || !Array.isArray(d.programs) || !d.programs.length) throw new Error('Not an EV3 Studio project');
  programs = d.programs; active = 0; selected = null;
  uid = 1000 + programs.length * 1000;
}
async function save() {
  const json = snapshot();
  if (window.api) { const f = await window.api.save(json, cur().name + '.ev3s'); if (f) log('Saved: ' + f); }
  else { try { localStorage.setItem('ev3studio', json); log('Saved in browser storage'); } catch (_) { log('Could not save'); } }
}
async function open() {
  try {
    const json = window.api ? await window.api.open() : localStorage.getItem('ev3studio');
    if (!json) return;
    restore(json); render(); log('Project loaded');
  } catch (e) { log('Open failed: ' + e.message); }
}

/* ---------- wiring ---------- */
$('#hwInfoBtn').onclick = () => { hwView = 'info'; renderBrick(); };
$('#hwPortsBtn').onclick = () => { hwView = 'ports'; renderBrick(); };
/* ---------- Lobby & Project pages ---------- */
function setTop(which) {
  ['tabLobby', 'tabProject', 'tab3D', 'tabFile'].forEach((id) => $('#' + id).classList.toggle('active', id === 'tab' + which));
}
function hidePage() { $('#page').hidden = true; hideSim(); setTop('File'); }
function tile(color, ico, title, sub, onclick, disabled) {
  const t = el('button', 'ltile' + (disabled ? ' off' : ''));
  t.style.setProperty('--c', color);
  const ic = el('div', 'lico'); ic.innerHTML = icon(ico);
  t.append(el('div', 'lstrip'), ic, el('div', 'lt', title), el('div', 'ls', disabled ? 'Not available yet' : sub));
  if (!disabled) t.onclick = onclick;
  return t;
}
function showLobby() {
  hideSim();
  setTop('Lobby');
  const pg = $('#page'); pg.hidden = false; pg.innerHTML = '';
  pg.append(el('h1', '', 'Lobby'), el('p', 'psub', 'Start a program, or open one you saved earlier.'));
  const grid = el('div', 'lgrid');
  grid.append(
    tile('#4aa43d', 'display', 'New program', 'Add a blank program to this project', () => { programs.push(newProgram('Program ' + (programs.length + 1))); active = programs.length - 1; selected = null; hidePage(); render(); }),
    tile('#f7941d', 'file', 'Open project', 'Load a saved .ev3s file', async () => { await open(); hidePage(); }),
    tile('#0072bc', 'wait', 'Current program', 'Go back to what you were building', hidePage),
    tile('#fbd000', 'gyro', 'Robot Educator', 'Guided lessons', null, true),
    tile('#e3001b', 'message', 'Content Editor', 'Notes and documentation', null, true),
    tile('#00a99d', 'bt', 'Connect a brick', 'USB and Bluetooth', null, true),
  );
  pg.append(grid);
}
function showProject() {
  hideSim();
  setTop('Project');
  const pg = $('#page'); pg.hidden = false; pg.innerHTML = '';
  pg.append(el('h1', '', 'Project'), el('p', 'psub', 'Programs in this project. Click a name to open it.'));
  const list = el('div', 'plist');
  programs.forEach((p, i) => {
    const row = el('div', 'prow2');
    const n = el('button', 'pname', p.name); n.onclick = () => { active = i; selected = null; hidePage(); render(); };
    const cnt = el('span', 'pcount', arraysCount(p) + ' blocks');
    const rn = el('button', 'pbtn', 'Rename'); rn.onclick = () => { const v = prompt('Rename program', p.name); if (v) { p.name = v; showProject(); render(); } };
    const dl = el('button', 'pbtn danger', 'Delete'); dl.onclick = () => { if (programs.length > 1) { programs.splice(i, 1); active = Math.min(active, programs.length - 1); showProject(); render(); } };
    row.append(n, cnt, rn, dl); list.append(row);
  });
  pg.append(list);
}
function arraysCount(p) { return arrays(p).reduce((n, a) => n + a.length, 0); }
$('#tabLobby').onclick = showLobby;
$('#tabProject').onclick = showProject;
$('#tabFile').onclick = hidePage;
let zoomLevel = 1;
const setZoom = (z) => { zoomLevel = Math.max(0.5, Math.min(1.6, z)); $('#canvas').style.zoom = zoomLevel; };
$('#zoomIn').onclick = () => setZoom(zoomLevel + 0.1);
$('#zoomOut').onclick = () => setZoom(zoomLevel - 0.1);
$('#zoom1').onclick = () => setZoom(1);
$('#runBtn').onclick = run;
$('#stopBtn').onclick = stopAll;
$('#delBtn').onclick = deleteSelected;
$('#btnSave').onclick = save;
$('#btnOpen').onclick = open;
$('#canvas-wrap').onclick = () => { selected = null; renderCanvas(); };

function deleteSelected() {
  if (!selected) return;
  const f = find(selected);
  if (f) { f.arr.splice(f.i, 1); selected = null; render(); }
}
document.addEventListener('keydown', (e) => {
  const tag = (document.activeElement || {}).tagName;
  if ((e.key === 'Delete' || e.key === 'Backspace') && tag !== 'INPUT' && tag !== 'SELECT') deleteSelected();
  if (e.ctrlKey && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
  if (e.ctrlKey && e.key.toLowerCase() === 'o') { e.preventDefault(); open(); }
  if (e.key === 'F5' && !e.ctrlKey) { e.preventDefault(); run(); }
});

wireSim();

// Starter program so the first launch isn't an empty page
(() => {
  const s = cur().seq;
  const a = mk('steer'); const l = mk('loop'); l.p.count = 2;
  l.children.push(mk('steer'), mk('sound'));
  s.push(a, l);
})();
render();
log('EV3 Studio ready. Drag blocks from the palette onto the program line, then press ▶ (or F5).');
