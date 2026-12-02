/* 3D view of the simulator (Three.js). Draws the arena, the robot (built-in or imported model) and the
   sensor beams. It only reads the simulator state; the physics live in sim.js. */
const View3D = (function () {
  const RAD = Math.PI / 180;
  let renderer, scene, camera, controls, sim, container;
  let robot, yawG, modelG, arenaG, beam, marker, defaultRobot;
  let wheelMeshes = [];
  let follow = false, running = false, visible = false, raf = 0, failed = false;
  let yaw = 0, scale = 1, modelBox = null;
  const state = { modelName: null };

  function init(el, simulator) {
    sim = simulator; container = el;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    } catch (e) {
      failed = true;
      container.innerHTML = '<div class="nogl">3D graphics are not available on this computer.</div>';
      return false;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.appendChild(renderer.domElement);
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xdde4ec);
    camera = new THREE.PerspectiveCamera(48, 1, 0.5, 2000);
    camera.position.set(0, 120, 170);
    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, 0);
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.update();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 0.85));
    const sun = new THREE.DirectionalLight(0xffffff, 0.8);
    sun.position.set(80, 160, 60);
    scene.add(sun);

    robot = new THREE.Group(); yawG = new THREE.Group(); modelG = new THREE.Group();
    yawG.add(modelG); robot.add(yawG); scene.add(robot);

    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    beam = new THREE.Line(bg, new THREE.LineBasicMaterial({ color: 0xe3001b }));
    beam.frustumCulled = false;
    scene.add(beam);
    marker = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.15, 24), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    scene.add(marker);

    setArena(sim.arenaName);
    useDefaultRobot();
    new ResizeObserver(resize).observe(container);
    resize();
    return true;
  }

  function resize() {
    if (failed || !container) return;
    const w = Math.max(10, container.clientWidth), h = Math.max(10, container.clientHeight);
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }

  const COLORS = { black: 0x15181b, blue: 0x1e5aa8, green: 0x2f9e3f, yellow: 0xf2c500, red: 0xc0392b, white: 0xf7f7f7, brown: 0x6b4423 };

  function setArena(name) {
    if (failed) return;
    sim.setArena(name);
    if (arenaG) { scene.remove(arenaG); arenaG.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    arenaG = new THREE.Group();
    const [W, D] = sim.arena.size;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 1, D), new THREE.MeshStandardMaterial({ color: 0xf6f6f4, roughness: 0.9 }));
    floor.position.y = -0.5;
    arenaG.add(floor);
    const grid = new THREE.GridHelper(Math.max(W, D), Math.max(W, D) / 10, 0xbfc6ce, 0xdfe3e8);
    grid.position.y = 0.02;
    arenaG.add(grid);
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x8e99a6, roughness: 0.7 });
    [[0, -D / 2 - 1, W + 4, 2], [0, D / 2 + 1, W + 4, 2], [-W / 2 - 1, 0, 2, D], [W / 2 + 1, 0, 2, D]].forEach(([x, z, w, d]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 6, d), wallMat); m.position.set(x, 3, z); arenaG.add(m);
    });
    for (const b of sim.arena.boxes) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), new THREE.MeshStandardMaterial({ color: COLORS[b.color] || 0xcc3333, roughness: 0.6 }));
      m.position.set(b.x, b.h / 2, b.z); arenaG.add(m);
    }
    for (const p of sim.arena.patches) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(p.w, 0.1, p.d), new THREE.MeshStandardMaterial({ color: COLORS[p.color] || 0x00aa00 }));
      m.position.set(p.x, 0.06, p.z); arenaG.add(m);
    }
    for (const s of sim.arena.lines) {
      const len = Math.hypot(s.x2 - s.x1, s.z2 - s.z1) + s.width;
      const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, s.width), new THREE.MeshStandardMaterial({ color: COLORS[s.color] || 0x111111 }));
      m.position.set((s.x1 + s.x2) / 2, 0.07, (s.z1 + s.z2) / 2);
      m.rotation.y = -Math.atan2(s.z2 - s.z1, s.x2 - s.x1);
      arenaG.add(m);
    }
    scene.add(arenaG);
  }

  function clearModel() {
    while (modelG.children.length) { const c = modelG.children.pop(); c.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    wheelMeshes = [];
  }

  /* The built-in robot: a simple two-wheel drive base with a brick, so everything works before importing. */
  function useDefaultRobot() {
    if (failed) return;
    clearModel();
    const c = sim.cfg;
    const g = new THREE.Group();
    const mat = (col) => new THREE.MeshStandardMaterial({ color: col, roughness: 0.55 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(c.track - 2.4, 5, 15), mat(0x9aa3ad)); body.position.set(0, 4.5, 1); g.add(body);
    const brick = new THREE.Mesh(new THREE.BoxGeometry(c.track - 3, 4, 10), mat(0xd9dcdf)); brick.position.set(0, 9, 1.5); g.add(brick);
    const lcd = new THREE.Mesh(new THREE.BoxGeometry(c.track - 6, 0.3, 4), mat(0x9fb08b)); lcd.position.set(0, 11.2, 1.5); g.add(lcd);
    const us = new THREE.Mesh(new THREE.BoxGeometry(6, 3, 2.5), mat(0xf0f0f0)); us.position.set(0, 5.5, -(c.usOffset + 1)); g.add(us);
    for (const dx of [-1.4, 1.4]) { const e = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.8, 16), mat(0x222222)); e.rotation.x = Math.PI / 2; e.position.set(dx, 5.5, -(c.usOffset + 2.4)); g.add(e); }
    const cs = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3, 2.4), mat(0xfbd000)); cs.position.set(0, 3.2, -c.colorOffset); g.add(cs);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1.4, 16, 12), mat(0x888888)); ball.position.set(0, 1.4, 7); g.add(ball);
    const R = c.wheelDiameter / 2;
    const tireMat = mat(0x1d1d1d), rimMat = mat(0xe8e8e8);
    [-1, 1].forEach((side) => {
      const w = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 2.2, 28), tireMat);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.6, R * 0.6, 2.3, 20), rimMat);
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(R * 1.1, 2.4, 0.5), mat(0x555555));
      w.add(tire, rim, spoke);
      w.rotation.z = Math.PI / 2;
      const holder = new THREE.Group();
      holder.add(w);
      holder.position.set(side * (c.track / 2), R, 0);
      g.add(holder);
      wheelMeshes.push({ spin: w, port: side < 0 ? 'L' : 'R' });
    });
    modelG.add(g);
    defaultRobot = g;
    modelBox = null;
    state.modelName = null;
    yawG.rotation.y = 0; yawG.scale.set(1, 1, 1);
    modelG.position.set(0, 0, 0);
  }

  /* Show an imported model (result of LDraw.buildModel). */
  function setModel(built, name) {
    if (failed) return;
    clearModel();
    for (const [hex, arr] of Object.entries(built.byColor)) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(arr), 3));
      geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({ color: Number(hex), roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide, flatShading: true });
      modelG.add(new THREE.Mesh(geo, mat));
    }
    const { min, max } = built.bbox;
    modelBox = { min, max, size: built.bbox.size };
    state.modelName = name || 'model';
    applyTransform();
  }

  function applyTransform() {
    if (!modelBox) return;
    const { min, max } = modelBox;
    // centre the model over the robot origin and sit it on the floor; yaw/scale pivot at the centre
    modelG.position.set(-(min[0] + max[0]) / 2, -min[1], -(min[2] + max[2]) / 2);
    yawG.rotation.y = -yaw * RAD;
    yawG.scale.set(scale, scale, scale);
  }
  function setYaw(deg) { yaw = deg; applyTransform(); }
  function setScale(s) { scale = Math.max(0.05, s || 1); applyTransform(); }
  function footprint() {                                   // size after yaw/scale, in cm: [width, height, length]
    if (!modelBox) return null;
    const [sx, sy, sz] = modelBox.size;
    const swap = Math.round(yaw / 90) % 2 !== 0;
    return [(swap ? sz : sx) * scale, sy * scale, (swap ? sx : sz) * scale];
  }

  function update() {
    if (failed) return;
    const p = sim.pose;
    robot.position.set(p.x, 0, p.z);
    robot.rotation.y = -p.h * RAD;
    const L = sim.motors[sim.cfg.leftPort], Rm = sim.motors[sim.cfg.rightPort];
    wheelMeshes.forEach((w) => { w.spin.rotation.y = -((w.port === 'L' ? L : Rm).count * RAD); });
    // sensor beam and colour-sensor spot
    const fx = Math.sin(p.h * RAD), fz = -Math.cos(p.h * RAD);
    const ox = p.x + fx * sim.cfg.usOffset, oz = p.z + fz * sim.cfg.usOffset;
    const d = Math.min(sim.ultrasonic(), 300);
    const pos = beam.geometry.attributes.position;
    pos.setXYZ(0, ox, 4, oz); pos.setXYZ(1, ox + fx * d, 4, oz + fz * d); pos.needsUpdate = true;
    marker.position.set(p.x + fx * sim.cfg.colorOffset, 0.2, p.z + fz * sim.cfg.colorOffset);
    marker.material.color.setHex(COLORS[sim.floorColor()] || 0xffffff);
    marker.material.color.lerp(new THREE.Color(0x888888), 0.0);
    if (follow) controls.target.lerp(new THREE.Vector3(p.x, 3, p.z), 0.12);
    controls.update();
  }

  function frame() {
    raf = 0;
    if (!visible || failed) return;
    update();
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  function show() { visible = true; if (!failed) { resize(); if (!raf) raf = requestAnimationFrame(frame); } }
  function hide() { visible = false; if (raf) { cancelAnimationFrame(raf); raf = 0; } }
  function focusRobot() { if (failed) return; const p = sim.pose; controls.target.set(p.x, 3, p.z); camera.position.set(p.x + 22, 28, p.z + 38); controls.update(); }
  function resetCamera() { if (failed) return; camera.position.set(0, 120, 170); controls.target.set(0, 0, 0); controls.update(); }
  function screenshotDataURL() { update(); renderer.render(scene, camera); return renderer.domElement.toDataURL('image/png'); }

  return {
    init, show, hide, resize, setArena, useDefaultRobot, setModel, setYaw, setScale, footprint, update, resetCamera, focusRobot,
    screenshotDataURL, state,
    set follow(v) { follow = !!v; }, get failed() { return failed; },
    rebuildDefault() { if (!modelBox) useDefaultRobot(); },
    get hasModel() { return !!modelBox; },
  };
})();
if (typeof window !== 'undefined') window.View3D = View3D;
