'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Simulation, Model, Field, pulse, Columns, Profiles } = require('../engine');
const plant = require('../plant');
const parts = require('../parts');
const { settings, check } = require('../settings');
const { sweep } = require('../bench');
const fit = require('../fit');
const Pilot = require('../pilot');
const preset = check(parts.preset());
const sample = (p = {}, id = 'js') =>
  new Simulation(0, 0, { ...preset.values, ...p }, id, { rig: preset.rig });
const steps = (s, n, act) => {
  for (let i = 0; i < n && !s.terminal; i++) s.step(act);
  return s;
};
const csv = (rows) => rows.map((r) => r.join(',')).join('\n');

test('single-lamp training is sequential, dark gap is respected, unchanged V4 floor', () => {
  for (let i = 0; i < 6; i++) {
    const sim = new Simulation(0, i);
    const expected = Field.sequences[i].replaceAll(' ', '');
    assert.equal(sim.pairs.join(''), expected);
    assert.equal(sim.targetCount, expected.length);
    for (const id of expected) {
      assert.deepEqual(sim.active, [+id]);
      [sim.x, sim.y] = sim.lamps[+id - 1];
      steps(sim, 4, [0, 0]);
      assert.deepEqual(sim.active, []);
      if (sim.done) break;
      steps(sim, 23, [0, 0]);
      assert.deepEqual(sim.active, []);
      sim.step([0, 0]);
    }
    assert.ok(sim.done);
    assert.equal(sim.count, sim.targetCount);
  }
});
for (const id of ['js', 'c'])
  test(`assembled single-light closed loop ${id}`, () => {
    const sim = steps(sample({}, id), 36000);
    assert.equal(sim.terminal, 'done');
    assert.equal(sim.count, 14);
    assert.equal(
      sim.events
        .filter((e) => e.type === 'hit')
        .map((e) => e.id)
        .join(''),
      sim.pairs.join(''),
    );
    assert.ok(
      sim.events
        .filter((e) => e.type === 'hit')
        .every((e) => e.holdMs >= 20 && e.peakReturn > 1 && e.probe),
    );
    assert.ok(sim.capTime > 0 && sim.peakTemp > sim.config.ambient && sim.minVoltage < sim.config.voltage);
    assert.equal(sim.export().trainingMode, 'single');
    assert.ok(sim.trace.every((r) => r.length === Columns.length));
  });
test('the nominal assembly and profiles are representable by the UI controls', () => {
  for (const profile of Object.values(Profiles))
    for (const [key, , lo, hi, step] of settings) {
      const n = profile.values[key] ?? preset.values[key] ?? Model[key];
      const u = (n - lo) / step;
      assert.ok(n >= lo && n <= hi && Math.abs(u - Math.round(u)) < 1e-6, key);
    }
});
test('probe sweep agrees with the referee and is isolated from the real run', () => {
  const sim = sample(),
    result = sweep(sim, 35, 0.6, 32, sim.config.reflectPct);
  assert.equal(sim.time, 0);
  assert.equal(sim.count, 0);
  assert.ok(result.hit);
  assert.equal(sweep(sim, 0, 0.6, 0, 0).hit, null);
  assert.equal(sweep(sim, 170, 0.6, 0, 100).hit, null);
  assert.equal(sweep(sample({ dwell: 250 }), 0, 2, 0, 100).hit, null);
  for (let i = 0; i <= result.hit.index; i++) {
    const r = result.rows[i];
    sim.x = sim.lamps[0][0] + r[2];
    sim.y = sim.lamps[0][1] + r[3];
    sim.lift = r[4];
    sim.referee();
    assert.equal(sim.count, +(i === result.hit.index));
  }
  assert.equal(sim.events[0].probe, result.hit.probe);
});
test('a different probe cannot reuse another probe dwell; the referee explains misses', () => {
  const s = sample({ reflectPct: 10 });
  const [x, y] = s.lamps[0];
  for (const [dx, dy] of s.holes) {
    s.x = x + dx;
    s.y = y + dy;
    s.lift = plant.support(s, Field)[0];
    for (let i = 0; i < 3; i++) s.referee();
    assert.equal(s.count, 0);
  }
  s.x += 0.5;
  s.referee();
  assert.equal(s.events[0].type, 'miss');
  assert.equal(s.events[0].holdMs, 15);
});
test('pulse integration handles wrap-around, partial duty and rolling shutter bands', () => {
  assert.ok(Math.abs(pulse(0.002, 0.005, 200, 0.8) - 0.8) < 1e-10);
  assert.equal(pulse(0.008, 0.002, 100, 0.5), 0);
  assert.equal(pulse(0.004, 0.002, 100, 0.5), 1);
  const control = sample({ dutyPct: 45, flashHz: 136, noise: 0, glare: 0, readoutMs: 0 });
  const scan = sample({ ...control.config, readoutMs: 17 });
  assert.notDeepEqual(control.pixels, scan.pixels);
  assert.equal(steps(sample({ fps: 45 }), 200, [0, 0]).frames, 46);
});
test('magnet pairing reacts to assembly offset and spacing; hardware hints do not rename old assemblies', () => {
  const a = parts.preset(),
    m = a.find((p) => p.k === 'magnet' && p.group === 'head');
  assert.equal(check(a).rig.magnets.length, 3);
  m.pos[0] += 10;
  assert.ok(check(a).values.magnet < preset.values.magnet);
  m.pos[2] += 10;
  assert.ok(check(a).values.magnet < 1.3);
  for (const k of ['imu', 'cpu'])
    parts.replace(
      a.find((t) => t.k === k),
      0,
    );
  assert.match(check(a).notes.join(), /RT1180/);
  assert.match(check(a).notes.join(), /LSM6/);
});
test('camera type and pack selection drive timing and capacity; lateral mass changes tyre limits', () => {
  const a = parts.preset();
  parts.replace(
    a.find((p) => p.k === 'camera'),
    1,
  );
  parts.replace(
    a.find((p) => p.k === 'battery'),
    1,
  );
  const before = check(a).values;
  assert.equal(before.readoutMs, 16);
  assert.equal(before.capacity, 1200);
  a.find((p) => p.k === 'weight').pos[0] += 30;
  const after = check(a).values;
  assert.ok(after.cgRight > before.cgRight);
  const s = new Simulation(0, 0, after);
  assert.ok(s.rightShare > 0.5);
  assert.ok(steps(s, 40, [1, 0]).rightShare > 0.5);
});
test('RC dynamic sag relaxes toward the idle voltage, charge and heat are nonnegative', () => {
  const a = sample({ polarizationR: 0.3, recovery: 0.15 });
  steps(a, 40, [1, 0]);
  const used = a.usedMah,
    heat = a.motors[0].heat,
    polar = a.polarization;
  assert.ok(used > 0 && heat > 0 && polar > 0.066);
  steps(a, 390, [0, 0]);
  assert.ok(a.usedMah > used && a.motors[0].heat >= heat);
  assert.ok(a.polarization < polar && a.polarization >= 0.066);
  assert.ok(a.minVoltage < a.voltage);
});
test('inductance slows current rise, both limits are respected and low voltage requires persistence', () => {
  const large = sample({ inductance: 5, ampLimit: 5 }),
    small = sample({ inductance: 0.05, ampLimit: 5 });
  for (const s of [small, large]) {
    s.pwmOverride = [1, 1];
    plant.advance(s, 0, 0, Field);
  }
  assert.ok(large.usedMah < small.usedMah);
  const lim = sample({ ampLimit: 0.4 });
  steps(lim, 10, [1, 0]);
  assert.ok(lim.motors.every((m) => m.limitTime > 0 && Math.abs(m.amps) <= 0.4 + 1e-9));
  const low = sample({ cutoffPct: 98, batteryR: 0.5, voltage: 7 });
  steps(low, 9, [1, 0]);
  assert.equal(low.terminal, '');
  steps(low, 4, [1, 0]);
  assert.equal(low.terminal, 'power');
});
test('mixed PWM sensor export replays motor currents, encoders and gyro without privileged input', () => {
  const s = new Simulation(0, 0, {}, 'code', {
    program: Pilot.compile('if(t<0.6)return pwm(.3,.25);return [0.45,0.5];'),
  });
  steps(s, 300);
  const log = fit.parse(csv(s.sensorRows()));
  assert.equal(fit.replay(log, s.config).score, 0);
  assert.ok(log.observed.includes('winding_left_A'));
  assert.ok(log.rows[0].direct_pwm);
  assert.equal(log.rows.at(-1).direct_pwm, 0);
});
test('jittered t_ms alignment is opt-in, rejects duplicate bins and validates independent gyro runs', () => {
  const source = 't_ms,command_m_s,command_rad_s,gyro_yaw_deg_s\n102,0,0,0.4\n107.1,0,0,0.4\n111.9,0,0,0.4';
  assert.throws(() => fit.parse(source));
  assert.throws(() => fit.parse(source.replace('107.1', '103'), true));
  const log = fit.parse(source, true);
  assert.ok(log.maxShiftMs < 0.11 && log.maxShiftMs > 0.09);
  const base = { ...Model, gyroNoise: 0 };
  const r = fit.fit(log, base, 0, ['gyroBias']);
  assert.equal(r.config.gyroBias, 0.4);
  const valid = fit.parse(source.replace('111.9', '146.9'), true);
  assert.equal(fit.replay(valid, r.config).score, 0);
});
test('moving LED clusters shifts the measured spot; lateral ballast tilts the carriage toward it', () => {
  const a = parts.preset();
  for (const p of a) if (p.k === 'led') p.pos[0] += 30;
  const r = check(a),
    shifted = new Simulation(0, 0, r.values, 'js', { rig: r.rig });
  assert.ok(Math.abs(r.rig.emitter[0] - 0.03) < 1e-8);
  assert.ok(shifted.spots[0].u > sample().spots[0].u);
  const s = steps(sample({ cgRight: 5 }), 100, [0, 0]);
  assert.ok(s.roll > 0 && s.rightShare > 0.5);
});
test('late near-field image in single-lamp mode gives one bounded encoder extension, not an infinite crossing', () => {
  const isolated = new Simulation(0, 0, { loss: 100 });
  isolated.brain.blind = 0.07;
  isolated.lastFrame = 0;
  isolated.received = [{ u: 142, v: 153, area: 1764 }];
  isolated.step();
  assert.equal(isolated.brain.blind, 0.17);
  isolated.brain.blind = 0.07;
  isolated.step();
  assert.ok(isolated.brain.blind <= 0.07);
  const s = new Simulation(0, 1, { ...preset.values, seed: 73 }, 'js', { rig: preset.rig });
  while (!s.terminal) s.step();
  assert.equal(s.terminal, 'done');
  assert.equal(s.count, 14);
});
