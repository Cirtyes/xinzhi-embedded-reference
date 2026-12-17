'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Simulation, Searches, Profiles } = require('../engine');
const { check } = require('../settings');
const { preset } = require('../parts');
const { compile } = require('../pilot');
const { values, rig } = check(preset());
const clean = { ...Profiles.clean.values, latency: 0 };

function start(searchMode, params = {}, source) {
  const options = { rig };
  if (source) options.program = compile(source);
  return new Simulation(
    0,
    0,
    { ...values, ...clean, searchMode, ...params },
    source ? 'code' : 'js',
    options,
  );
}
function advance(s, ticks) {
  while (ticks-- && !s.terminal) s.step();
  return s;
}
test('single camera does not see through the shell; ring and rear camera resolve the same hidden lamp', () => {
  const [arc, ring, quad] = [1, 2, 3].map((mode) => advance(start(mode, { heading: 90 }), 1));
  for (const s of [arc, ring, quad]) assert.deepEqual(s.received, []);
  assert.equal(arc.cue, null);
  assert.ok(arc.commandW < 0 && arc.commandV > 0);
  assert.equal(ring.cue.channel, 4);
  assert.equal(ring.ring.length, 8);
  assert.ok(ring.ring.every((x) => Number.isInteger(x) && x >= 0 && x <= 4095));
  assert.ok(ring.commandW < 0 && ring.commandV > 0);
  assert.equal(quad.cue.channel, 2);
  assert.ok(quad.commandV < 0);
  assert.ok(Math.abs(quad.cue.bearing - ring.cue.bearing) < 0.1);
  assert.equal(quad.views[1].length, 1);
  assert.equal(quad.extraFrames.length, 3);
  assert.ok(quad.extraFrames[1].some((v) => v > 170));
  assert.deepEqual(Object.keys(quad.views[1][0]).sort(), ['area', 'u', 'v']);
  assert.deepEqual(quad.observe().spots, []);
});
test('side lens drives an arc, not a crossing; opposite-side cue survives delay but not a lost link', () => {
  for (const searchMode of [2, 3]) {
    const s = start(searchMode, { heading: 45, latency: 40 });
    advance(s, 8);
    assert.equal(s.cue, null);
    assert.equal(s.commandW, 0);
    s.step();
    assert.equal(s.cue.channel, searchMode === 2 ? 4 : 3);
    assert.equal(s.brain.blind, 0);
    assert.ok(s.commandV > 0 && s.commandW < 0);
    s.config.loss = 100;
    advance(s, 60);
    assert.equal(s.phase, '等待图像');
    assert.equal(s.commandV, 0);
    assert.equal(s.commandW, 0);
    assert.equal(s.brain.heading, undefined);
  }
});
test('late ring packet cannot replace a newer exposure; isolated ADC spike is rejected', () => {
  const s = start(2, { heading: 90 });
  const older = s.queue[0];
  s.time = 0.04;
  s.queue = [
    { ...older, t: 0.04, at: 0.04, ring: [24, 24, 24, 4095, 24, 24, 24, 24] },
    { ...older, at: 0.04 },
  ];
  s.receive();
  assert.equal(s.lastFrame, 0.04);
  assert.equal(s.cue, null);
  assert.equal(s.ring[3], 4095);
});
test('auxiliary sensors consume neither the front camera RNG nor the radio stream', () => {
  const sims = Searches.map(
    (_, searchMode) => new Simulation(0, 0, { searchMode, loss: 25, jitter: 70 }, 'manual'),
  );
  for (let k = 0; k < 160; k++) {
    for (const s of sims) s.step([0.25, 0.45]);
    for (const s of sims.slice(1)) {
      assert.deepEqual(s.spots, sims[0].spots);
      assert.equal(s.lastFrame, sims[0].lastFrame);
      assert.equal(s.dropped, sims[0].dropped);
    }
  }
  for (const s of sims.slice(1)) assert.deepEqual(s.pixels, sims[0].pixels);
});
test('missing light: bounded launch arc or hold; stationary scanning stays available as control', () => {
  for (const searchMode of Searches.keys()) {
    const s = new Simulation(0, 0, { ...clean, searchMode }, 'js', { rig: { ...rig, light: 0 } });
    advance(s, 620);
    assert.equal(s.terminal, '');
    if (!searchMode) {
      assert.ok(s.summary().spin_s > 2.9 && s.summary().pivotCommand_s > 3);
    } else {
      assert.equal(s.commandV, 0);
      assert.equal(s.commandW, 0);
      assert.equal(s.phase, '无光停车');
      assert.equal(s.summary().pivotCommand_s, 0);
      if (searchMode > 1) assert.equal(s.distance, 0);
    }
  }
  for (const invalid of [-1, 1.5, 4, '2']) assert.throws(() => start(invalid), RangeError);
});
test('short dropout uses the IMU; switching controller clears the predictor and crossing state', () => {
  const s = advance(start(1), 1);
  s.active = [];
  s.nextGroup = 10;
  advance(s, 8);
  assert.equal(s.phase, '短时预测');
  assert.ok(s.commandV > 0 && s.commandW < 0);
  advance(s, 40);
  assert.equal(s.phase, '弧线寻灯');
  s.setController('manual');
  s.setController('js');
  assert.deepEqual(s.brain, { blind: 0 });
});
test('editable controllers see only delivered diode and lens readings, and preserve signed auto outputs', () => {
  for (const searchMode of [2, 3]) {
    const source = `m0=hasCue;m1=cueRad;m2=cueCam;m3=ir(5);m4=camN(2);m5=camU(2,0);m6=camV(2,0);m7=camArea(2,0);return [autoV,autoW];`;
    const params = { heading: 90, latency: 40 };
    const s = advance(start(searchMode, params, source), 8);
    assert.equal(s.brain.m0, 0);
    assert.equal(s.brain.m2, -1);
    s.step();
    assert.equal(s.brain.m1, s.cue.bearing);
    assert.equal(s.brain.m2, s.cue.channel);
    if (searchMode === 2) assert.equal(s.brain.m3, s.ring[5]);
    else {
      const { u, v, area } = s.views[1][0];
      assert.deepEqual([s.brain.m4, s.brain.m5, s.brain.m6, s.brain.m7], [1, u, v, area]);
    }
    advance(s, 200);
    assert.deepEqual(s.inputs, advance(start(searchMode, params), 209).inputs);
    s.config.loss = 100;
    advance(s, 100);
    assert.deepEqual(
      [s.brain.m0, s.brain.m1, s.brain.m2, s.brain.m3, s.brain.m4, s.brain.m5],
      [0, 0, -1, 0, 0, 0],
    );
  }
});
for (const searchMode of [1, 2, 3]) {
  test(`${Searches[searchMode].name}: full single and double courses, no zero-speed turn commands`, () => {
    for (const single of [1, 0]) {
      const s = new Simulation(0, 0, { ...values, searchMode, single }, 'js', { rig });
      while (!s.terminal) s.step();
      assert.ok(s.done, `${s.phase} after ${s.count} hits`);
      assert.equal(s.export().config.searchMode, searchMode);
      assert.equal(s.summary().pivotCommand_s, 0);
      assert.ok(s.summary().spin_s < 1);
      assert.equal(s.summary().reverseCommand_s > 0, searchMode === 3);
      for (const [, v, w] of s.inputs) {
        assert.ok(Math.abs(v) <= s.config.speed);
        assert.ok(!w || Math.abs(v) >= 0.19);
      }
    }
  });
}
