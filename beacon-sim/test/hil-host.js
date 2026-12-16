'use strict';
const path = require('node:path'),
  { spawn } = require('node:child_process'),
  { createInterface } = require('node:readline');
const { Simulation } = require('../engine'),
  HIL = require('../hil');
if (!process.argv[2]) {
  console.log('Specify a compiled HIL host executable for the optional process test.');
  process.exit(0);
}
const child = spawn(path.resolve(process.argv[2]), [], { stdio: ['pipe', 'pipe', 'inherit'] });
const sim = new Simulation(0, 0, {}, 'hil');
let sent = 0;
function send() {
  child.stdin.write(HIL.request(++sent, sim.observe()));
}
const timeout = setTimeout(() => {
  child.kill();
  throw Error('Host HIL timeout');
}, 60000);
createInterface({ input: child.stdout }).on('line', (line) => {
  const cmd = HIL.parse(line, sent, sim.config.speed);
  if (!cmd) throw Error('Bad reply: ' + line);
  sim.step(null, cmd);
  if (!sim.terminal) return send();
  console.log(JSON.stringify(sim.summary()));
  child.stdin.end();
});
child.on('exit', (code) => {
  clearTimeout(timeout);
  if (code || !sim.done) process.exitCode = 1;
});
send();
