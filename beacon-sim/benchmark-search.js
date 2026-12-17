'use strict';
// Same field, order, build, and random seeds, independent controller states.
const { Simulation, Searches, Field } = require('./engine');
const { check } = require('./settings');
const { preset } = require('./parts');
const { rig, values, issues } = check(preset());
if (issues.length) throw Error(issues.join(';'));
const rows = [];
for (const seed of [22, 73, 207])
  for (const single of [1, 0])
    for (const searchMode of Searches.keys())
      for (const layout of Field.layouts.keys())
        for (const sequence of Field.sequences.keys()) {
          const s = new Simulation(layout, sequence, { ...values, seed, single, searchMode }, 'js', {
            rig,
          });
          while (!s.terminal) s.step();
          const { result, elapsed_s, hits, misses, distance, spin_s, pivotCommand_s, reverseCommand_s } =
            s.summary();
          const row = {
            seed,
            single,
            searchMode,
            layout: layout + 1,
            sequence: sequence + 1,
            result,
            elapsed_s,
            hits,
            misses,
            distance,
            spin_s,
            pivotCommand_s,
            reverseCommand_s,
          };
          if (!rows.length) rows.push(Object.keys(row));
          rows.push(Object.values(row).map((v) => (typeof v === 'number' ? +v.toFixed(6) : v)));
        }
const csv = rows.map((r) => r.join(',')).join('\n') + '\n';
if (process.argv[2]) require('node:fs').writeFileSync(process.argv[2], csv);
else process.stdout.write(csv);
