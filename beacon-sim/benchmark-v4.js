'use strict';
// Offline V4 assembly regression, same parameter quantization as the UI.
const { Simulation } = require('./engine');
const Pilot = require('./pilot');
const Parts = require('./parts');
const { check } = require('./settings');
const { rig, values, issues } = check(Parts.preset());
if (issues.length) throw Error(issues.join('；'));
const list = Object.values(Pilot.samples);
const rows = [
  [
    'controller',
    'layout',
    'sequence',
    'seed',
    'result',
    'hits',
    'misses',
    'time_s',
    'distance_m',
    'energy_Wh',
  ],
];
for (const [name, source] of [
  ['baseline', null],
  ['code-tracker', list[0]],
  ['code-limit', list[1]],
  ['code-pwm', list[3]],
]) {
  const program = source ? Pilot.compile(source) : null;
  for (let l = 0; l < 2; l++)
    for (let q = 0; q < 6; q++) {
      const s = new Simulation(l, q, { ...values, single: 0, seed: 22 }, program ? 'code' : 'js', {
        rig,
        program,
        source,
      });
      while (!s.terminal) s.step();
      if (s.codeError) throw Error(s.codeError);
      rows.push([
        name,
        l + 1,
        q + 1,
        s.config.seed,
        s.terminal,
        s.count,
        s.misses,
        s.time.toFixed(3),
        s.distance.toFixed(4),
        (s.energy / 3600).toFixed(5),
      ]);
    }
}
const path = process.argv[2];
const text = rows.map((r) => r.join(',')).join('\n') + '\n';
if (path) require('node:fs').writeFileSync(path, text);
else process.stdout.write(text);
