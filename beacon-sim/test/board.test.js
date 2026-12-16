'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Simulation, Profiles, Columns, Model } = require('../engine');
const board = require('../board'),
  HIL = require('../hil');
function steps(sim, n, cmd) {
  for (let i = 0; i < n && !sim.terminal; i++) sim.step(cmd);
  return sim;
}
test('IMU static gravity and integrated zero bias, no encoder creep', () => {
  const s = steps(new Simulation(0, 0, { gyroBias: 1.25, gyroNoise: 0, accNoise: 0 }), 400, [0, 0]);
  const b = s.board;
  assert.equal(b.au, 9.81);
  assert.equal(b.af, 0);
  assert.equal(b.ar, 0);
  assert.equal(b.left.ticks, 0);
  assert.equal(s.distance, 0);
  assert.ok(Math.abs(b.yaw - 2.5) < 1e-7);
});
test('encoder positions retain fractional ticks and direction, PWM is discrete and bounded', () => {
  const s = steps(new Simulation(0, 0, { cpr: 1024, pwmBits: 8 }), 550, [0, 1]);
  for (const [i, m] of [s.board.left, s.board.right].entries()) {
    assert.equal(m.ticks, Math.round((s.wheelAngles[i] * 1024) / (2 * Math.PI)));
    assert.ok(m.ticks * (i ? -1 : 1) > 0);
  }
  for (const row of s.raw)
    for (const u of row.slice(13, 15)) {
      assert.ok(Math.abs(u) <= 1);
      assert.ok(Math.abs(u * 255 - Math.round(u * 255)) < 1e-8);
    }
});
test('PID integrator bounded and cleared on zero target; gyro feedback affects differential drive', () => {
  const a = new Simulation(0, 0, { gyroBias: 4, yawK: 1, ki: 80, deadband: 0 });
  const b = new Simulation(0, 0, { gyroBias: 4, yawK: 0, ki: 80, deadband: 0 });
  for (const s of [a, b]) {
    steps(s, 120, [0.6, 0]);
    assert.ok(Math.abs(s.board.left.i) <= 1.4);
  }
  assert.notEqual(a.board.left.pwm, b.board.left.pwm);
  a.step([0, 0]);
  assert.equal(a.board.left.i, 0);
});
test('quaternion stays normalized through changes in direction, sensor columns stay aligned', () => {
  const s = steps(new Simulation(), 2300);
  assert.ok(Math.abs(Math.hypot(...s.shellQ) - 1) < 1e-9);
  assert.ok(Math.abs(s.shellQ[2]) > 1e-6);
  assert.equal(s.raw.length, s.tick);
  assert.equal(s.sensorRows().length, s.tick + 1);
  assert.equal(s.sensorRows()[0].length, s.sensorRows()[1].length);
  assert.deepEqual(Columns.slice(-board.columns.length), board.columns);
  assert.equal(s.trace.at(-1)[Columns.indexOf('pwm_l')], s.board.left.pwm);
  assert.equal(s.sensorRows()[1][0], 0);
  assert.equal(s.sensorRows()[2][0], 0.005);
});
test('glare in the lower image is not sufficient for a blind crossing', () => {
  for (const ctl of ['js', 'c']) {
    const s = new Simulation(0, 0, { loss: 100 }, ctl);
    s.lastFrame = 0;
    s.received = [{ u: 160, v: 162, area: 6 }];
    s.step();
    assert.equal(s.phase, '搜索');
    assert.equal(s.commandV, 0);
  }
});
test('strong glare regression: layout 2 final 1 seed 73', () => {
  const s = steps(new Simulation(1, 3, { ...Profiles.light.values, single: 0, seed: 73 }), 36001);
  assert.equal(s.terminal, 'done');
  assert.equal(s.count, 20);
});
test('HIL sends observations only, invalid commands cannot advance the clock, stale camera overrides speed', () => {
  const s = new Simulation(0, 0, { loss: 100 }, 'hil');
  const o = s.observe();
  assert.equal(o.age, -1);
  assert.equal(o.imu.length, 6);
  assert.deepEqual(Object.keys(o), ['tick', 'age', 'travel', 'speed', 'gain', 'enc', 'imu', 'spots']);
  for (const bad of [null, [NaN, 0], [1, Infinity], [1.07, 0], [0, -3.01]])
    assert.throws(() => s.step(null, bad));
  assert.equal(s.tick, 0);
  s.step(null, [1, 2]);
  assert.equal(s.commandV, 0);
  assert.equal(s.commandW, 0);
  const fresh = new Simulation(0, 0, { loss: 0, latency: 0, jitter: 0 }, 'hil');
  assert.ok(fresh.observe().spots.length);
  fresh.step(null, [0.6, -0.1]);
  assert.equal(fresh.commandV, 0.6);
});
test('serial codec rejects stale, corrupt, out-of-range and malformed replies', () => {
  const r = HIL.wrap('C,21,550,-1200');
  assert.deepEqual(HIL.parse(r, 21, 1), [0.55, -1.2]);
  for (const bad of [
    r.replace('550', '450'),
    HIL.wrap('C,20,550,-1200'),
    HIL.wrap('C,21,1001,0'),
    HIL.wrap('C,21,0,-3001'),
    HIL.wrap('C,21,NaN,50'),
  ])
    assert.equal(HIL.parse(bad, 21, 1), null);
});
test('virtual serial handles fragmented lines, skips stale reply and releases locks', async () => {
  let source;
  const enc = new TextEncoder();
  const port = {
    open: async (opts) => assert.equal(opts.baudRate, 921600),
    close: async () => {},
    readable: new ReadableStream({
      start(c) {
        source = c;
      },
    }),
    writable: new WritableStream({
      write(bytes) {
        const id = HIL.unpack(new TextDecoder().decode(bytes))[1];
        const reply = HIL.wrap(`C,${id},100,500`);
        source.enqueue(enc.encode('bad\n' + reply.slice(0, 3)));
        source.enqueue(enc.encode(reply.slice(3)));
      },
    }),
  };
  const link = new HIL.Link(port);
  await link.start();
  assert.deepEqual(await link.exchange(new Simulation().observe()), [0.1, 0.5]);
  assert.equal(link.errors, 1);
  await link.close();
  assert.ok(!port.readable.locked && !port.writable.locked);
});
test('configurable focal length changes camera measurements; geometry changes rolling ratio', () => {
  const a = new Simulation(0, 0, { ...Profiles.clean.values }),
    b = new Simulation(0, 0, { ...Profiles.clean.values, focalPx: 140, radius: 0.115, track: 0.09 });
  assert.notDeepEqual(a.spots, b.spots);
  assert.notEqual(a.board.ratio, b.board.ratio);
  assert.equal(b.export().optics.focal, 140);
});
