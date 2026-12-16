'use strict';
// Bundle the locally compiled controller so file:// works without a server or fetch.
const fs = require('node:fs'),
  path = require('node:path');
const bytes = fs.readFileSync(process.argv[2]);
const mod = new WebAssembly.Module(bytes);
if (WebAssembly.Module.imports(mod).length) throw Error('Controller must be freestanding');
const names = WebAssembly.Module.exports(mod).map((e) => e.name);
for (const n of ['reset_tracker', 'set_spot', 'control', 'speed_out', 'turn_out'])
  if (!names.includes(n)) throw Error(`Missing ${n}`);
fs.writeFileSync(
  path.join(__dirname, 'tracker-bytes.js'),
  `// Generated from tracker.c. Rebuild with bundle.js.\nconst trackerBytes='${bytes.toString('base64')}';\nif(typeof module!=='undefined')module.exports=trackerBytes;\n`,
);
