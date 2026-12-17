'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Simulation, Model, Profiles, Columns } = require('../engine');
const Head = require('../headunit');
const Parts = require('../parts');
const { check, settings } = require('../settings');
const fit = require('../fit');
const { values, rig } = check(Parts.preset(), true);
function run(searchMode, overrides = {}, ctl = 'manual') {
  return new Simulation(
    0,
    0,
    { ...values, headPhysics: 1, searchMode, loss: 0, jitter: 0, ...overrides },
    ctl,
    { rig },
  );
}
function step(s, n, manual) {
  for (let i = 0; i < n && !s.terminal; i++) s.step(manual);
  return s;
}
function near(a, b, epsilon = 1e-9) {
  assert.ok(Math.abs(a - b) < epsilon, `${a} ≠ ${b}`);
}
test('precise masses survive assembly and record roundtrip; attachments only counted once', () => {
  assert.equal(values.mass, 1.25932);
  assert.equal(values.headMass, 0.0823);
  for (const [mode, g] of [0, 0, 8, 33].entries()) {
    const s = run(mode);
    const log = JSON.parse(JSON.stringify(s.export()));
    const copy = new Simulation(0, 0, log.config);
    for (const hw of [s.hardware, copy.hardware, log.hardware]) {
      near(hw.headKg, values.headMass + g / 1000);
      near(hw.totalKg, values.mass + g / 1000);
      near(hw.totalKg - hw.headKg, values.mass - values.headMass);
    }
    assert.equal(log.config.mass, values.mass);
    assert.equal(s.rig.parts.length, 157);
  }
  assert.equal(Model.headPhysics, 0);
  const old = step(run(3, { headPhysics: 0 }), 60);
  assert.equal(old.hardware.addedG, 0);
  assert.equal(old.headCell.energy, 0);
  assert.equal(old.summary().headMin_V, null);
  near(old.summary().meanDelay_ms, old.config.latency);
  for (const k of Object.keys(Head.defaults)) assert.ok(settings.some(([key]) => key === k));
  for (const k of ['linkKbps', 'magnetArm', 'headCapacity', 'headInertiaPct'])
    assert.throws(() => run(0, { [k]: 0 }));
});
test('placement and variant selection affect inertia, radio bottleneck and electrical estimates', () => {
  const parts = Parts.preset();
  const find = (k) => parts.find((p) => p.k === k && p.group === 'head');
  find('cell').pos[1] -= 7;
  const moved = check(parts, true).values;
  assert.equal(moved.headMass, values.headMass);
  assert.ok(moved.headInertiaPct > values.headInertiaPct);
  for (const k of ['cell', 'radio', 'camera', 'vision']) Parts.replace(find(k), 2);
  const changed = check(parts, true);
  assert.deepEqual(changed.issues, []);
  const p = changed.values;
  assert.equal(p.linkKbps, 125);
  assert.equal(p.headCapacity, 500);
  assert.ok(p.headR < values.headR && p.cameraW > values.cameraW);
  assert.equal(p.visionMs, 1.5);
  assert.equal(p.visionW, 1);
  assert.equal(p.fps, 50);
  assert.equal(
    check(
      parts.filter((t) => t.k !== 'vision'),
      true,
    ).values.visionMs,
    Model.visionMs,
  );
});
test('magnetic load responds to moment arm and added optics; sufficient sustained overload stops the run', () => {
  const turn = (m, arm) => step(run(m, { magnetArm: arm }), 100, [0, 1]);
  const single = turn(1, 21),
    quad = turn(3, 21),
    short = turn(3, 10);
  assert.ok(quad.hardware.inertia > single.hardware.inertia && quad.peakLoad > single.peakLoad);
  assert.notEqual(quad.omega, single.omega);
  assert.ok(short.peakLoad > quad.peakLoad * 2);
  assert.equal(turn(3, 1).terminal, 'head');
  assert.equal(quad.terminal, '');
});
test('power is integrated over actual processing and radio windows, separately from drive bus', () => {
  const a = step(run(1), 200),
    b = step(run(3), 200);
  assert.equal(a.energy, b.energy);
  assert.ok(b.headCell.energy > a.headCell.energy * 2);
  for (const s of [a, b]) {
    const h = s.headCell,
      p = s.config,
      r = s.summary();
    near(h.cpuSeconds, (25 * s.hardware.computeMs) / 1000);
    near(h.energy, (s.hardware.steadyW * s.time + p.visionW * h.cpuSeconds + 0.2 * h.txSeconds) / 0.9);
    near(r.headRemaining_pct, p.headStartPct - (100 * h.usedMah) / p.headCapacity);
    near(r.combinedEnergyWh, r.energyWh + r.headEnergyWh);
    assert.ok(h.minVoltage > Head.brownoutV && h.minVoltage < h.voltage);
  }
  const fast = run(1, { visionMs: 0.5, linkKbps: 1000 });
  const bytes = fast.headCell.lastBytes;
  fast.step();
  near(fast.headCell.txSeconds, (bytes * 8) / 1e6);
  near(fast.headCell.cpuSeconds, 0.0005);
});
test('short voltage dips recover, sustained undervoltage terminates only the head supply', () => {
  const a = step(run(1, Profiles.weakCell.values), 100);
  assert.ok(a.headCell.minVoltage < Head.brownoutV && a.headCell.voltage > Head.brownoutV);
  assert.equal(a.terminal, '');
  const b = step(run(3, Profiles.weakCell.values), 3);
  assert.equal(b.terminal, '');
  b.step();
  assert.equal(b.terminal, 'headPower');
  assert.equal(b.time, 0.02);
  assert.equal(b.cutoff, false);
  assert.equal(b.events.at(-1).type, 'headPower');
  assert.equal(b.summary().receivedFrames, 0);
  assert.equal(b.summary().meanDelay_ms, null);
});
test('processing and packet serialization delay the first actuation, not just the HUD', () => {
  const s = run(3, { latency: 0 }, 'js');
  const h = s.headCell;
  const spots = [s.spots, ...s.extraSpots].reduce((n, view) => n + view.length, 0);
  assert.equal(h.lastBytes, 16 + 6 * spots);
  near(s.queue[0].at, 0.012 + (h.lastBytes * 8) / 250000);
  step(s, 3);
  assert.equal(s.distance, 0);
  assert.equal(s.commandW, 0);
  assert.equal(s.lastFrame, -1);
  s.step();
  assert.equal(s.lastFrame, 0);
  near(s.summary().meanDelay_ms, 15);
  assert.notEqual(s.commandV, 0);
  const ring = run(2);
  assert.equal(ring.headCell.lastBytes, 29 + 6 * ring.spots.length);
});
test('busy CPU, busy transmitter, radio loss and out-of-order arrivals are disjoint', () => {
  const cpu = step(run(3, Profiles.slowVision.values), 400);
  const radio = step(run(2, Profiles.slowLink.values), 400);
  const lost = step(run(2, { loss: 100 }), 400);
  const jitter = step(run(3, { latency: 125, jitter: 120 }), 1000);
  assert.equal(cpu.headCell.cpuDrops, 25);
  assert.equal(cpu.headCell.txDrops, 0);
  assert.ok(radio.headCell.txDrops > 0);
  assert.equal(radio.headCell.cpuDrops, 0);
  assert.equal(lost.headCell.radioDrops, lost.frames);
  assert.ok(lost.headCell.txSeconds > 0);
  assert.ok(jitter.headCell.outOfOrder > 0);
  for (const s of [cpu, radio, lost, jitter]) {
    const r = s.summary();
    assert.equal(r.dropped, r.cpuDrops + r.txDrops + r.radioDrops);
    assert.equal(r.frames, r.dropped + r.outOfOrder + r.receivedFrames + s.queue.length);
    assert.ok(r.cpuBusy_pct <= 100 + 1e-7 && r.txBusy_pct <= 100 + 1e-7);
    assert.ok(s.headCell.bursts.length <= 2);
  }
});
test('CSV channels align; extra load does not break open-loop command replay', () => {
  const s = step(run(3, Profiles.slowVision.values, 'js'), 400);
  const rows = s.sensorRows();
  near(rows[100][rows[0].indexOf('head_voltage_V')], s.raw[99][Columns.indexOf('head_voltage_V') - 30]);
  near(s.trace.at(-1)[Columns.indexOf('head_energy_J')], s.headCell.energy);
  assert.equal(s.trace.at(-1)[Columns.indexOf('cpu_drops')], s.headCell.cpuDrops);
  for (const log of [rows, s.replayRows()]) {
    const parsed = fit.parse(log.map((r) => r.join(',')).join('\n'));
    assert.equal(fit.replay(parsed, s.config).score, 0);
  }
});
test('short CPU and RF pulses appear in the 5 ms envelope even if the point sample misses them', () => {
  const s = step(run(1, { visionMs: 0.5, linkKbps: 1000 }), 10);
  const [header, ...data] = s.sensorRows();
  const value = (i, k) => data[i][header.indexOf(k)];
  assert.ok(value(1, 'head_peak_5ms_A') > value(1, 'head_current_A'));
  assert.ok(value(1, 'head_min_5ms_V') < value(1, 'head_voltage_V'));
  near(value(2, 'head_peak_5ms_A'), value(2, 'head_current_A'), 1e-6);
  near(Math.max(...data.map((r) => r[header.indexOf('head_peak_5ms_A')])), s.headCell.peakCurrent);
  near(Math.min(...data.map((r) => r[header.indexOf('head_min_5ms_V')])), s.headCell.minVoltage);
});
test('all four stock configurations finish single-light layout 1 sequence 1; overload reverses the ranking', () => {
  const race = (m, visionMs = 3) => step(run(m, { loss: 2, jitter: 8, visionMs }, 'js'), 36000);
  const [base, arc, ring, quad] = [0, 1, 2, 3].map((m) => race(m));
  for (const s of [base, arc, ring, quad]) {
    assert.equal(s.terminal, 'done');
    if (s !== base) assert.equal(s.pivotTicks, 0);
  }
  assert.ok(quad.time < ring.time && quad.summary().combinedEnergyWh > ring.summary().combinedEnergyWh);
  const slowQuad = race(3, 14),
    slowRing = race(2, 14);
  assert.equal(slowQuad.terminal, 'done');
  assert.equal(slowRing.terminal, 'done');
  assert.ok(slowQuad.time > slowRing.time);
});
