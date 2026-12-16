'use strict';
const { Simulation, Profiles } = require('./engine');
const seeds = process.argv.slice(2).map(Number);
if (!seeds.length) seeds.push(22);
if (!seeds.every((n) => Number.isInteger(n) && n >= 1 && n <= 9999)) throw Error('随机种子范围 1–9999');
let header = false;
for (const controller of ['js', 'c'])
  for (const seed of seeds)
    for (const [profile, description] of Object.entries(Profiles))
      for (const layout of [0, 1])
        for (let seq = 0; seq < 6; seq++) {
          const s = new Simulation(layout, seq, { ...description.values, seed }, controller);
          while (!s.terminal) s.step();
          const row = { controller, seed, profile, layout: layout + 1, sequence: seq + 1, ...s.summary() };
          if (!header) {
            console.log(Object.keys(row).join(','));
            header = true;
          }
          console.log(
            Object.values(row)
              .map((v) => (typeof v === 'number' ? +v.toFixed(5) : v))
              .join(','),
          );
        }
