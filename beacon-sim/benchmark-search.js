'use strict';
// Same field, order, build, and random seeds, independent controller states.
const { Simulation, Searches, Field, Profiles } = require('./engine');
const { check } = require('./settings');
const { preset } = require('./parts');
const stress = process.argv.includes('--stress');
const hardware = stress || process.argv.includes('--hardware');
const { rig, values, issues } = check(preset(), hardware);
if (issues.length) throw Error(issues.join(';'));
const rows = [];
for (const profile of stress ? ['slowVision', 'slowLink', 'weakCell'] : ['normal'])
  for (const seed of stress ? [22] : [22, 73, 207])
    for (const single of stress ? [1] : [1, 0])
      for (const searchMode of Searches.keys())
        for (const layout of Field.layouts.keys())
          for (const sequence of Field.sequences.keys()) {
            const s = new Simulation(
              layout,
              sequence,
              { ...values, seed, single, searchMode, headPhysics: +hardware, ...Profiles[profile].values },
              'js',
              {
                rig,
              },
            );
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
            if (stress) row.profile = profile;
            if (hardware) Object.assign(row, s.summary());
            if (!rows.length) rows.push(Object.keys(row));
            rows.push(Object.values(row).map((v) => (typeof v === 'number' ? +v.toFixed(6) : v)));
          }
const csv = rows.map((r) => r.join(',')).join('\n') + '\n';
const output = process.argv.slice(2).find((arg) => !arg.startsWith('--'));
if (output) require('node:fs').writeFileSync(output, csv);
else process.stdout.write(csv);
