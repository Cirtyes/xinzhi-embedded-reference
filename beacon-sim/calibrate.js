'use strict';
// Replay time-stamped reference inputs against the plant, independent of vision.
// The fit is deliberately limited to a few identifiable parameters. A separate
// recording should always be reserved for validation.
const fs = require('node:fs');
const { Model } = require('./engine');
const { parse, replay, fit } = require('./fit');
if (require.main === module) {
  const [file, base, keys] = process.argv.slice(2);
  if (!file) throw Error('node calibrate.js real.csv [base.json] [rolling,trim,friction,batteryR,ke]');
  const data = base ? JSON.parse(fs.readFileSync(base, 'utf8').replace(/^\uFEFF/, '')) : {};
  const log = parse(fs.readFileSync(file, 'utf8')),
    layout = (data.layout ?? 1) - 1;
  const config = { ...Model, ...(data.config ?? data) };
  for (const k of Object.keys(Model)) if (!Number.isFinite(config[k])) throw Error('参数不是数值：' + k);
  const result = {
    layout: layout + 1,
    records: log.rows.length,
    before: replay(log, config, layout),
    ...fit(log, config, layout, keys ? keys.split(',') : []),
  };
  console.log(JSON.stringify(result, null, 2));
}
module.exports = { parse, replay, fit };
