'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Field, Model, Simulation, triggered, dome, detect, Optics } = require('../engine');

test('marked dimensions, IDs and coordinate frame', () => {
  assert.deepEqual([Field.width, Field.depth], [6.5, 6]);
  assert.deepEqual(Field.start, { cx: 3.25, y: 0, width: 0.8, depth: 0.5 });
  assert.equal(Field.layouts.length, 2);
  assert.equal(Field.sequences.length, 6);
  for (const lamps of Field.layouts) {
    assert.equal(lamps.length, 7);
    for (const [x, y] of lamps)
      assert.ok(Math.min(x, y, Field.width - x, Field.depth - y) > Field.lamp.radius);
  }
});
test('three upward sensors: centre hit, near miss, excessive height', () => {
  const r = Model.radius;
  assert.equal(dome(0), 0.015);
  assert.equal(dome(0.13), 0);
  assert.ok(triggered(0, 0, r + 0.015, r, [0, 0]));
  assert.ok(!triggered(0.18, 0, r, r, [0, 0]));
  assert.ok(!triggered(0, 0, r + 0.1, r, [0, 0]));
});
test('group changes only after both hits, no duplicate or unlit hit', () => {
  const s = new Simulation(0, 0, { single: 0 });
  const visit = (id) => {
    [s.x, s.y] = s.lamps[id - 1];
    for (let i = 0; i < 4; i++) s.step([0, 0]);
  };
  visit(6);
  assert.equal(s.count, 0);
  visit(2);
  visit(2);
  assert.deepEqual(s.active, [1]);
  assert.equal(s.count, 1);
  visit(1);
  assert.deepEqual(s.active, []);
  while (s.nextGroup !== null && !s.terminal) s.step([0, 0]);
  assert.deepEqual(s.active, [4, 5]);
  assert.equal(s.count, 2);
});
test('image row edges are not neighbours, and single pixels are rejected', () => {
  const p = new Uint8Array(Optics.width * Optics.height);
  p.fill(255, 318, 322);
  p[11] = 255;
  assert.deepEqual(detect(p), []);
});
test('camera link queues only centroid observations and obeys configured latency', () => {
  const s = new Simulation(0, 0, { single: 0, latency: 40, jitter: 0, loss: 0 });
  assert.equal(s.spots.length, 2);
  assert.deepEqual(Object.keys(s.spots[0]).sort(), ['area', 'u', 'v']);
  for (let j = 0; j < 8; j++) s.step();
  assert.equal(s.received.length, 0);
  s.step();
  assert.equal(s.received.length, 2);
});
test('manual reverse stops at boundary, terminal state is frozen', () => {
  const s = new Simulation();
  for (let i = 0; i < 150; i++) s.step([-1, 0]);
  assert.ok(s.out);
  const t = s.time;
  s.step();
  assert.equal(s.time, t);
  assert.equal(s.count, 0);
});
for (const controller of ['js', 'c'])
  for (const layout of [0, 1])
    for (let sequence = 0; sequence < 6; sequence++) {
      test(`${controller} layout ${layout + 1} / sequence ${sequence + 1}: full closed loop`, () => {
        const s = new Simulation(layout, sequence, { single: 0 }, controller);
        while (!s.terminal && s.time < 150) s.step();
        assert.ok(s.done && !s.out);
        assert.equal(s.count, sequence < 3 ? 14 : 20);
        for (let j = 0; j < s.pairs.length; j++) {
          const ids = s.events
            .filter((e) => e.type === 'hit' && e.group === j + 1)
            .map((e) => e.id)
            .sort();
          assert.deepEqual(ids, s.pairs[j].split('').map(Number).sort());
        }
        assert.equal(s.trace.at(-1)[0], s.time);
      });
    }

test('Webots static worlds are consistent with the training field', () => {
  const fs = require('node:fs'),
    path = require('node:path');
  for (let n = 0; n < 2; n++) {
    const text = fs.readFileSync(path.resolve(__dirname, `../webots/worlds/arena-${n + 1}.wbt`), 'utf8');
    const found = [...text.matchAll(/DEF BEACON_(\d) Solid \{\s+translation (\S+) (\S+) 0/g)];
    assert.deepEqual(
      found.map((m) => [+m[2], +m[3]]),
      Field.layouts[n],
    );
    assert.equal(text.match(/\{/g).length, text.match(/\}/g).length);
    assert.equal(text.match(/\[/g).length, text.match(/\]/g).length);
    assert.equal(text.match(/height 0.0150000/g).length, 7);
  }
});
const { Profiles, Columns } = require('../engine');
const plant = require('../plant');
function run(params = {}, duration = 3, manual = null) {
  const s = new Simulation(0, 0, params);
  while (!s.terminal && s.time < duration) s.step(manual);
  return s;
}
test('fixed seed repeats the actual sensor stream, not only the final count', () => {
  const a = run(),
    b = run(),
    c = run({ seed: 33 });
  assert.deepEqual(a.trace, b.trace);
  assert.deepEqual(a.pixels, b.pixels);
  assert.notDeepEqual(a.pixels, c.pixels);
  assert.equal(a.trace[0].length, Columns.length);
});
test('DC motor droop and slip at launch, ground impulse independent of wheel spin', () => {
  const a = run({}, 0.25, [1, 0]),
    b = run({ friction: 0.1 }, 0.25, [1, 0]);
  assert.ok(a.energy > 0 && a.voltage < a.config.voltage && a.current > 0);
  assert.ok(b.peakSlip > a.peakSlip * 2 && b.distance < a.distance);
  const c = run({ friction: 0 }, 0.45, [1, 0]);
  assert.equal(c.distance, 0);
  assert.ok(Math.abs(c.rotX) > 0.1);
});
test('unpowered release, no phantom drift on flat ground', () => {
  const s = run({}, 2, [0, 0]);
  assert.equal(s.distance, 0);
  assert.equal(s.lift, 0);
  assert.equal(s.peakLoad, 0);
});
test('sphere contact starts outside the cap; peak height and slope are continuous at centre', () => {
  const s = new Simulation();
  const [x, y] = s.lamps[0];
  s.x = x;
  s.y = y;
  const [h, dx, dy] = plant.support(s, Field);
  assert.ok(Math.abs(h - 0.015) < 1e-8 && Math.hypot(dx, dy) < 1e-8);
  s.x += 0.135;
  assert.ok(plant.support(s, Field)[0] > 0);
  s.x += 0.04;
  assert.equal(plant.support(s, Field)[0], 0);
});
test('short flashes do not accumulate toward a continuous dwell', () => {
  const s = new Simulation();
  const [x, y] = s.lamps[0];
  s.x = x;
  s.y = y;
  for (let i = 0; i < 3; i++) s.referee();
  s.x += 0.4;
  s.referee();
  s.x = x;
  for (let i = 0; i < 3; i++) s.referee();
  assert.equal(s.count, 0);
  assert.equal(s.misses, 1);
  s.referee();
  assert.equal(s.count, 1);
});
test('total link loss stops motion; stale and out-of-order packets cannot steer', () => {
  const s = run({ loss: 100, timeout: 1 });
  assert.equal(s.distance, 0);
  assert.equal(s.terminal, 'timeout');
  assert.equal(s.dropped, s.frames);
  const r = new Simulation(0, 0, { loss: 100 });
  r.time = 0.3;
  r.tick = 60;
  r.queue = [
    { t: 0.26, at: 0.29, spots: [] },
    { t: 0.12, at: 0.3, spots: [{ u: 40, v: 80, area: 24 }] },
  ];
  r.step();
  assert.equal(r.lastFrame, 0.26);
  assert.equal(r.received.length, 0);
  while (r.time < 0.5) r.step();
  assert.equal(r.phase, '等待图像');
  assert.equal(r.commandV, 0);
  assert.equal(r.commandW, 0);
});
test('threshold and under-exposure alter detections before control', () => {
  const s = run({ noise: 0, glare: 0, exposure: 1, loss: 0 }, 1);
  assert.equal(s.spots.length, 0);
  assert.equal(s.count, 0);
  const pixels = new Uint8Array([156, 155, 159, 10]);
  assert.equal(detect(pixels, 150).length, 1);
});
test('magnetic overload is terminal; weak attachment is not a guaranteed pass', () => {
  const s = run(Profiles.weak.values);
  assert.equal(s.terminal, 'head');
  assert.ok(s.peakLoad > 1);
  const n = s.tick;
  s.step();
  assert.equal(s.tick, n);
});
test('different integration playback batches do not change outcomes', () => {
  const s = new Simulation();
  for (let i = 0; i < 30; i++) for (let j = 0; j < 20; j++) s.step();
  assert.deepEqual(s.summary(), run().summary());
});

test('replaying synthetic commands recovers planted resistance; rejects malformed timestamps', () => {
  const { parse, replay, fit } = require('../calibrate');
  const s = new Simulation(0, 0, { batteryR: 0.19 });
  const rows = ['t_s,command_m_s,command_rad_s,voltage_V'];
  for (let i = 0; i <= 200; i++) {
    const v = i < 80 ? 0.85 : 0;
    rows.push([i / 200, v, 0, s.voltage].join(','));
    plant.advance(s, v, 0, Field);
  }
  const log = parse(rows.join('\n'));
  assert.equal(replay(log, s.config).score, 0);
  const trial = fit(log, Model, 0, ['batteryR']);
  assert.equal(trial.config.batteryR, 0.19);
  assert.equal(trial.after.score, 0);
  assert.throws(() => parse(rows.join('\n').replace('0.005,', '0.001,')));
});
test('WASM instances have independent encoder-only crossing state', () => {
  const create = require('../controller/bridge');
  const a = create(),
    b = create();
  assert.equal(a([{ u: 160, v: 155, area: 25 }], Model, 0)[2], '追光');
  assert.equal(a([], Model, 0.01)[2], '越灯');
  assert.equal(b([], Model, 0.01)[2], '搜索');
  assert.equal(a([], Model, 0.4)[2], '越灯');
  assert.equal(a([], Model, 0)[2], '搜索');
});
test('manual never silently resumes autonomous motion, changes are logged', () => {
  const s = new Simulation(0, 0, { single: 0 }, 'manual');
  for (let i = 0; i < 50; i++) s.step();
  assert.equal(s.distance, 0);
  s.setController('c');
  s.setController('c');
  s.step();
  assert.ok(s.commandV > 0);
  s.setController('manual');
  s.step();
  assert.equal(s.commandV, 0);
  s.setController('js');
  s.step();
  assert.deepEqual(
    s.export().controllers.map((c) => c.id),
    ['manual', 'c', 'manual', 'js'],
  );
  assert.throws(() => s.setController('other'));
  assert.equal(s.controller, 'js');
});
test('zero switch interval lights the next pair on the final hit, without counting it twice', () => {
  const s = new Simulation(0, 0, { single: 0, switchMs: 0, dwell: 5 });
  for (const lamp of s.lamps.slice(0, 2)) {
    [s.x, s.y] = lamp;
    s.step([0, 0]);
  }
  assert.equal(s.count, 2);
  assert.deepEqual(s.active, [4, 5]);
  assert.equal(s.events.at(-1).type, 'on');
  assert.equal(s.events.at(-1).time, s.events.at(-2).time);
});
test('200 Hz pre-command export reproduces the telemetry without access to the controller', () => {
  const { parse, replay } = require('../calibrate');
  const s = new Simulation(1, 4, Profiles.radio.values);
  s.setController('c');
  assert.deepEqual(s.controllers, [{ time: 0, id: 'c' }]);
  for (let i = 0; i < 1200; i++) s.step();
  const rows = s.replayRows();
  assert.equal(rows.length, 1202);
  assert.equal(replay(parse(rows.map((r) => r.join(',')).join('\n')), s.config, 1).score, 0);
});
