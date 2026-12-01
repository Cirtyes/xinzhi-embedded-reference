/* 统计中文注释覆盖率：每个文件能插入多少条注释。用法：node tools/check_annotations.js */
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
global.window = {};
for (const f of ['data/catalog.js', 'data/annotations.js']) {
  require(path.join(ROOT, f));
}
const dict = window.ANNO_DICT || [];
const T = window.MCU_TARGETS.targets;

function trimmed(file) {
  let s = file.plain || file.text || '';
  let guard = 0;
  while (guard++ < 20) {
    const m = s.match(/^\s*(\/\*[\s\S]*?\*\/|\/\/[^\n]*\n)/);
    if (!m) break;
    s = s.slice(m[0].length);
  }
  return s.replace(/^\s+/, '');
}
function hits(file) {
  const lines = trimmed(file).split('\n');
  let n = 0;
  for (const line of lines) {
    const t = line.trim();
    if (!t || /^(\/\/|\/\*|\*)/.test(t)) continue;
    if (dict.some(d => {
      const at = t.indexOf(d.k);
      if (at < 0) return false;
      const b = at === 0 ? '' : t[at - 1];
      const a = t[at + d.k.length] || '';
      const ident = /[A-Za-z0-9_]/;
      return !(/^[A-Za-z_]/.test(d.k) && (ident.test(b) || ident.test(a)));
    })) n++;
  }
  return n;
}

let files = 0, covered = 0, totalNotes = 0;
const bare = [];
for (const t of T) {
  for (const ex of t.examples || []) {
    for (const f of ex.files || []) {
      files++;
      const n = hits(f);
      if (n > 0) { covered++; totalNotes += n; }
      else bare.push(t.id + '|' + ex.topic + '|' + f.name);
    }
  }
}
console.log(`文件 ${files} 个，可加中文注释 ${covered} 个（${(covered / files * 100).toFixed(1)}%），注释条目 ${totalNotes} 条`);
if (bare.length) {
  console.log('无注释（多为纯头文件/寄存器定义）：');
  bare.slice(0, 12).forEach(b => console.log('  ' + b));
  if (bare.length > 12) console.log('  ...另有 ' + (bare.length - 12) + ' 个');
}
