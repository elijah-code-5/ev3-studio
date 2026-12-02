/* Program interpreter. Pure logic: talks to a "backend" (log-only, 3D simulator, or a real EV3 brick),
   so the very same program runs anywhere. No DOM access: highlighting and logging come in as callbacks. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EV3Runner = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const DEFAULT_PORT = { touch: '1', gyro: '2', color: '3', ultra: '4', ir: '4' };

  /* steering block -> left/right power (EV3 rule: 0 straight, +-50 pivots on one wheel, +-100 spins) */
  function steerPowers(power, steer) {
    let l = power, r = power;
    if (steer > 0) r = power * (1 - steer / 50);
    else if (steer < 0) l = power * (1 + steer / 50);
    const cl = (v) => Math.max(-100, Math.min(100, v));
    return [cl(l), cl(r)];
  }

  function createRunner(opts) {
    const be = opts.backend;
    const log = opts.log || (() => {});
    const hl = opts.highlight || (() => {});
    let stopped = false;
    const vars = {};

    const isStopped = () => stopped || (be.aborted === true);
    const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

    async function sensorOf(type, p) {
      return be.sensor(type, Object.assign({ port: DEFAULT_PORT[type] }, p || {}));
    }

    async function condition(b) {
      switch (b.p.cond) {
        case 'Touch Sensor': return (await sensorOf('touch')) > 0;
        case 'Color Sensor': return (await sensorOf('color', { mode: 'Measure Reflected Light' })) < 30;
        case 'Ultrasonic Sensor': return (await sensorOf('ultra')) < 20;
        default: return true;
      }
    }

    async function waitFor(b) {
      const p = b.p;
      if (p.mode === 'Time') { await be.sleep(num(p.secs, 1)); return; }
      if (p.mode === 'Brick Buttons') { await be.sleep(0.5); return; }
      const read = () => (p.mode === 'Touch Sensor' ? sensorOf('touch')
        : p.mode === 'Color Sensor' ? sensorOf('color', { mode: 'Measure Reflected Light' })
          : sensorOf('ultra'));
      const test = (v) => (p.mode === 'Touch Sensor' ? v > 0 : (p.cmp === '>' ? v > num(p.val, 20) : v < num(p.val, 20)));
      while (!isStopped()) {
        if (test(await read())) return;
        await be.sleep(0.03);
      }
    }

    async function exec(list, ctx) {
      for (const b of list) {
        if (isStopped() || ctx.halt) return;
        hl(b.id, true);
        try { await step(b, ctx); } finally { hl(b.id, false); }
      }
    }

    async function step(b, ctx) {
      const p = b.p;
      switch (b.type) {
        case 'mmotor': case 'lmotor': {
          if (p.mode === 'Off') { log(`Motor ${p.port}: off`); await be.motor(p.port, 0, 'Off', 0); break; }
          log(`Motor ${p.port}: ${p.mode} @ ${p.power}%${p.mode.startsWith('On for') ? ' x ' + p.amount : ''}`);
          await be.motor(p.port, num(p.power), p.mode, num(p.amount));
          break;
        }
        case 'steer': {
          const [l, r] = p.mode === 'Off' ? [0, 0] : steerPowers(num(p.power), num(p.steer));
          log(`Move Steering: steer ${p.steer}, power ${p.power}, ${p.mode} ${p.mode === 'On' || p.mode === 'Off' ? '' : p.amount}`);
          await be.drive(l, r, p.mode, num(p.amount));
          break;
        }
        case 'tank': {
          const [l, r] = p.mode === 'Off' ? [0, 0] : [num(p.left), num(p.right)];
          log(`Move Tank: L ${p.left} / R ${p.right}, ${p.mode} ${p.mode === 'On' || p.mode === 'Off' ? '' : p.amount}`);
          await be.drive(l, r, p.mode, num(p.amount));
          break;
        }
        case 'display': log(`Display: "${p.text}"`); await be.display(String(p.text)); break;
        case 'sound': log(`Sound: ${p.freq} Hz for ${p.dur}s`); await be.sound(num(p.freq, 440), num(p.dur, 0.5)); break;
        case 'light': log(`Status light: ${p.color} (${p.pulse})`); await be.light(p.color, p.pulse); break;
        case 'wait': log(`Wait: ${p.mode}${p.mode === 'Time' ? ' ' + p.secs + 's' : ''}`); await waitFor(b); break;
        case 'loop': {
          const inner = { halt: false };
          if (p.mode === 'Forever') {
            log('Loop forever (press stop to end)');
            while (!isStopped() && !inner.halt) { await exec(b.children, inner); await be.sleep(0.01); }
          } else if (p.mode === 'Time') {
            const t0 = be.now();
            while (!isStopped() && !inner.halt && be.now() - t0 < num(p.count, 3)) { await exec(b.children, inner); await be.sleep(0.01); }
          } else {
            const n = num(p.count, 3);
            for (let i = 0; i < n && !isStopped() && !inner.halt; i++) { log(`Loop pass ${i + 1}`); await exec(b.children, inner); }
          }
          break;
        }
        case 'switch': {
          const v = await condition(b);
          log(`Switch (${p.cond}) -> ${v ? 'true' : 'false'}`);
          await exec(b.cases[v ? 0 : 1], ctx);
          break;
        }
        case 'brk': log('Loop interrupt'); ctx.halt = true; break;
        case 'stopp': log('Stop program'); stopped = true; break;
        case 'touch': case 'color': case 'gyro': case 'ultra': case 'ir': case 'timer': case 'rot': case 'buttons': case 'raw': {
          const v = await sensorOf(b.type, p);
          log(`${b.type} ${p.port ? '(port ' + p.port + ') ' : ''}= ${v}`);
          vars.last = v;
          break;
        }
        case 'variable': if (p.mode === 'Write') vars[p.name] = num(p.val); else log(`${p.name} = ${vars[p.name] ?? 0}`); break;
        case 'math': { const a = num(p.a), c = num(p.b); vars.last = p.op === 'Add' ? a + c : p.op === 'Subtract' ? a - c : p.op === 'Multiply' ? a * c : (c ? a / c : 0); log(`Math: ${vars.last}`); break; }
        case 'compare': { const a = num(p.a), c = num(p.b); vars.last = p.op === '=' ? a === c : p.op === '≠' ? a !== c : p.op === '>' ? a > c : a < c; log(`Compare: ${vars.last}`); break; }
        case 'random': vars.last = Math.round(num(p.lo) + Math.random() * (num(p.hi) - num(p.lo))); log(`Random: ${vars.last}`); break;
        default: log(b.type); await be.sleep(0.05);
      }
    }

    return {
      vars,
      async run(program) {
        stopped = false; if ('aborted' in be) be.aborted = false;
        log('Program started: ' + (program.name || ''));
        try { await exec(program.seq, { halt: false }); }
        catch (e) { log('Error: ' + (e && e.message ? e.message : e)); throw e; }
        finally { try { await be.stopAll(); } catch (_) { /* ignore */ } }
        log(isStopped() ? 'Stopped' : 'Program finished');
      },
      stop() { stopped = true; if (be.abort) be.abort(); },
      get stopped() { return isStopped(); },
    };
  }

  /* ----- backends ----- */

  /* Log-only: no robot at all, plausible fake sensor numbers, real-time sleeps (compressed). */
  function logBackend(scale = 0.35) {
    const t0 = Date.now();
    const be = {
      aborted: false,
      now: () => (Date.now() - t0) / 1000,
      sleep: (s) => new Promise((r) => setTimeout(r, Math.max(1, s * 1000 * scale))),
      abort() { be.aborted = true; },
      async motor() { await be.sleep(0.3); },
      async drive() { await be.sleep(0.4); },
      async stopAll() {},
      async sensor() { return Math.round(Math.random() * 100); },
      async sound() { await be.sleep(0.2); },
      async light() {}, async display() {},
    };
    return be;
  }

  /* 3D simulator backend. The UI (or a test) must keep calling sim.tick(dt). */
  function simBackend(sim) {
    const be = {
      aborted: false,
      now: () => sim.time,
      sleep: (s) => sim.sleep(s),
      abort() { be.aborted = true; sim.abort(); },
      async stopAll() { sim.stop(); },
      async sensor(type, p) { return sim.read(type, p.mode); },
      async sound(freq, dur) { if (be.onSound) be.onSound(freq, dur); await sim.sleep(dur); },
      async light(c, pulse) { if (be.onLight) be.onLight(c, pulse); },
      async display(t) { if (be.onDisplay) be.onDisplay(t); },
      async motor(port, power, mode, amount) {
        if (mode === 'Off') { sim.stop(port); return; }
        sim.setPower(port, power);
        if (mode === 'On') return;
        if (mode === 'On for Seconds') { await sim.sleep(amount); sim.stop(port); return; }
        await sim.runJob([port], [power], port, Math.abs(amount) * 360);
        sim.stop(port);
      },
      async drive(l, r, mode, amount) {
        const { leftPort, rightPort } = sim.cfg;
        if (mode === 'Off') { sim.stop(leftPort); sim.stop(rightPort); return; }
        sim.setPower(leftPort, l); sim.setPower(rightPort, r);
        if (mode === 'On') return;
        if (mode === 'On for Seconds') { await sim.sleep(amount); sim.stop(leftPort); sim.stop(rightPort); return; }
        const lead = Math.abs(l) >= Math.abs(r) ? leftPort : rightPort;
        await sim.runJob([leftPort, rightPort], [l, r], lead, Math.abs(amount) * 360);
        sim.stop(leftPort); sim.stop(rightPort);
      },
    };
    return be;
  }

  return { createRunner, steerPowers, logBackend, simBackend };
});
