'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Pilot = require('../pilot'),
  Parts = require('../parts'),
  MeshData = require('../meshdata');
const { Simulation, Model, Field, triggered } = require('../engine');
const { check } = require('../settings');
const { parse, replay } = require('../fit');
const samples = Object.values(Pilot.samples);
function custom(source, p = {}, rig) {
  return new Simulation(0, 0, p, 'code', { program: Pilot.compile(source), source, rig });
}
function steps(s, n = 2000) {
  for (let i = 0; i < n && !s.terminal; i++) s.step();
  return s;
}
test('all part variants are valid; the sample is a complete independent assembly', () => {
  const a = Parts.preset();
  assert.deepEqual(Parts.validate(JSON.parse(JSON.stringify(a))), a);
  const r = check(a);
  assert.deepEqual(r.issues, []);
  assert.deepEqual(r.notes, []);
  assert.equal(r.values.mass, 1.26);
  assert.equal(r.values.track, Model.track);
  assert.equal(r.values.cameraPitch, 0.34);
  assert.equal(r.rig.holes.length, 3);
  assert.equal(r.rig.light, 1);
  for (const [k, v] of Object.entries(Parts.catalog)) {
    assert.ok(v.variants.length > 1);
    const p = Parts.create(10, k, 'body', [12, 34, 56]);
    for (let i = 0; i < v.variants.length; i++) {
      Parts.replace(p, i);
      Parts.validate([p]);
      assert.deepEqual(p.pos, [12, 34, 56]);
      assert.equal(p.i, i);
    }
  }
});
test('missing or incompatible parts block racing, not document storage', () => {
  const a = Parts.preset();
  assert.ok(check([]).issues.length);
  const lens = a.find((p) => p.k === 'lens');
  lens.rot[0] = 120;
  assert.match(check(a).issues.join(), /镜头/);
  lens.rot[0] = -19.48;
  Parts.replace(
    a.find((p) => p.k === 'wheel'),
    2,
  );
  assert.match(check(a).issues.join(), /等径/);
  assert.throws(() => Parts.validate([lens, lens]));
  assert.throws(() => Parts.validate([{ ...lens, g: Infinity }]));
  assert.throws(() => Parts.validate([{ ...lens, k: 'constructor' }]));
});
test('STL compact coordinates round-trip in mm and invalid meshes are rejected', () => {
  const { mesh, d } = MeshData.encode([0, 1, 2, 0, 4, 10, 5, 2, 14]);
  assert.deepEqual(d, [5, 3, 12]);
  const raw = MeshData.decode(mesh);
  assert.equal(raw[0], -0.5);
  assert.equal(raw[8], 0.5);
  const part = { ...Parts.create(2, 'free', 'head'), mesh, d };
  assert.deepEqual(Parts.validate([part])[0], part);
  assert.throws(() => Parts.validate([{ ...part, mesh: '!!!' }]));
  assert.throws(() => MeshData.encode([]));
  assert.throws(() => MeshData.encode([0, 1, 2, 0, 4, Infinity, 5, 2, 14]));
});
test('lens and LED changes affect actual image; holes affect trigger, not shared field', () => {
  const a = Parts.preset();
  const run = () => {
    const { values, rig } = check(a);
    return new Simulation(0, 0, { ...values, glare: 0 }, 'js', { rig });
  };
  const original = run();
  assert.ok(original.spots.length > 0);
  Parts.replace(
    a.find((p) => p.k === 'lens'),
    2,
  );
  assert.notDeepEqual(run().spots, original.spots);
  const one = a.find((p) => p.k === 'led');
  const { rig, values } = check(a.filter((p) => p.k !== 'led' || p === one));
  const dim = new Simulation(0, 0, { ...values, glare: 0 }, 'js', { rig });
  assert.equal(dim.spots.length, 0);
  const q = [0, 0, 0.135, 0.12, [0, 0], 0.058];
  assert.ok(triggered(...q));
  assert.ok(!triggered(...q, [[0.115, 0, 0.005]]));
  assert.equal(Field.lamp.holes.length, 3);
});
test('motor, wheel, battery and CG reach the plant', () => {
  const a = Parts.preset();
  const before = check(a);
  for (const p of a) {
    if (['motor', 'wheel', 'battery'].includes(p.k)) Parts.replace(p, 1);
    if (p.k === 'weight') p.pos[2] += 24;
  }
  const after = check(a);
  assert.deepEqual(after.issues, []);
  for (const k of ['voltage', 'ke', 'wheel', 'mass', 'cg'])
    assert.notEqual(after.values[k], before.values[k]);
  const drive = (r) => steps(custom('return pwm(.30,.30);', r.values, r.rig), 120);
  assert.notEqual(drive(before).distance, drive(after).distance);
});
test('numeric program cannot access browser, simulation truth or unbounded loops', () => {
  for (const src of [
    'return [sim.x,0]',
    'return [window,0]',
    'alert(1);',
    'while (true) {}',
    'return [Function(""),0]',
    'return [m0.constructor,0]',
    'speed=0;',
    'let $budget=1;',
    'return [0];',
  ])
    assert.throws(() => Pilot.compile(src));
  for (const src of [
    'for(let i=0;i<9999;i++) {} return [0,0]',
    'return [1/0,0]',
    'let a=42;',
    'return [sqrt(-1),0]',
  ]) {
    const s = steps(custom(src), 1);
    assert.equal(s.terminal, 'codeError');
    assert.ok(s.codeError);
    assert.equal(s.board.left.pwm, 0);
  }
});
test('memory is per run and gets reset on controller change; stale frame is explicit', () => {
  const s = steps(custom('m0+=dt;return [m0,age];', { loss: 100 }), 5);
  assert.equal(s.commandV, 0.025);
  assert.equal(s.commandW, -1);
  s.setController('js');
  s.setController('code');
  s.step();
  assert.equal(s.commandV, 0.005);
  const j = custom('return [autoV,autoW];');
  assert.deepEqual(steps(j, 800).inputs, steps(new Simulation(), 800).inputs);
});
test('signed PWM bypasses speed PID, saturates and releases on mode change', () => {
  const s = steps(custom('return pwm(2,-2);'), 1);
  assert.equal(s.board.left.pwm, 1);
  assert.equal(s.board.right.pwm, -1);
  s.setController('manual');
  s.step();
  assert.equal(s.pwmOverride, null);
  assert.notEqual(s.board.left.pwm, 1);
});
test('mixed PWM/velocity control replay is bit-exact and includes original source', () => {
  const src = 'if(t<.25)return pwm(.05,.12);return [0.27, .9];';
  const s = steps(custom(src), 275);
  assert.equal(s.export().code, src);
  const log = parse(
    s
      .replayRows()
      .map((r) => r.join(','))
      .join('\n'),
  );
  assert.equal(replay(log, s.config).score, 0);
  assert.equal(log.rows[10].direct_pwm, 1);
  assert.equal(log.rows[100].direct_pwm, 0);
});
test('all editable templates run on the assembled car; limiting speed changes trajectory', () => {
  const { values, rig } = check(Parts.preset());
  const trials = samples.map((s) => steps(custom(s, values, rig)));
  for (const t of trials) assert.equal(t.codeError, undefined);
  assert.ok(trials[0].count > trials[1].count);
  assert.ok(trials[4].distance < 0.05);
  assert.ok(trials[3].hasDirectPWM);
});
