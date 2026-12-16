'use strict';
// Run the exact UI assembly in both training modes. No fitting or seed selection.
const { Simulation } = require('./engine');
const { check } = require('./settings');
const { preset } = require('./parts');
const { rig, values, issues } = check(preset());
if (issues.length) throw Error(issues.join(';'));
const rows = [];
for (const seed of [22, 73, 207])
  for (const single of [0, 1])
    for (const controller of ['js', 'c']) {
      for (let layout = 0; layout < 2; layout++)
        for (let sequence = 0; sequence < 6; sequence++) {
          const s = new Simulation(layout, sequence, { ...values, seed, single }, controller, { rig });
          while (!s.terminal) s.step();
          const row = {
            single,
            controller,
            layout: layout + 1,
            sequence: sequence + 1,
            seed,
            ...s.summary(),
          };
          if (!rows.length) rows.push(Object.keys(row));
          rows.push(Object.values(row).map((v) => (typeof v === 'number' ? +v.toFixed(6) : v)));
        }
    }
const csv = rows.map((r) => r.join(',')).join('\n') + '\n';
if (process.argv[2]) require('node:fs').writeFileSync(process.argv[2], csv);
else process.stdout.write(csv);
