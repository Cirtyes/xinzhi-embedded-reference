'use strict';
// Build a portable offline HTML without a web server, installer or package manager.
const path = require('node:path'),
  fs = require('node:fs'),
  { Script } = require('node:vm');
const tracked = process.argv.includes('--tracked-only')
  ? new Set(
      require('node:child_process')
        .execFileSync('git', ['ls-files', '-z', '--', '.'], { cwd: __dirname, encoding: 'utf8' })
        .split('\0'),
    )
  : null;
function load(rel) {
  if (rel.split('/').includes('..') || (tracked && !tracked.has(rel)))
    throw Error(`无法发布：${rel} 不在仿真台已跟踪文件中，请先检查并提交。`);
  return fs.readFileSync(path.join(__dirname, rel), 'utf8');
}
const out = path.resolve(process.argv[2] || 'beacon-sim-v4.html');
if (path.extname(out) !== '.html' || out === path.join(__dirname, 'index.html'))
  throw Error('请选择独立的 HTML 输出文件');
const revision = process.env.GITHUB_SHA;
function inlineScript(_, src) {
  const license = {
    'vendor/three.min.js': 'vendor/three.LICENSE.txt',
    'vendor/acorn.min.js': 'vendor/acorn.LICENSE.txt',
  }[src];
  const notice = license ? `/*\n${load(license)}\n*/` : '';
  const script = `${notice}\n${load(src).replace(/<\/script/gi, '<\\/script')}`;
  // Parse every browser script (including UI code outside the engine tests) without executing it.
  new Script(script, { filename: src });
  return `<script>\n${script}\n</script>`;
}
const html = load('index.html')
  .replace(
    '<head>',
    /^[0-9a-f]{40}$/.test(revision)
      ? `<head>\n    <meta name="build-revision" content="${revision}" />`
      : '<head>',
  )
  .replace(/<link rel="stylesheet" href="style.css"\s*\/>/, () => `<style>${load('style.css')}</style>`)
  .replace(/<script src="([\w./-]+\.js)"><\/script>/g, inlineScript);
if (html.includes('<script src=') || html.includes('href="style.css"')) throw Error('存在未内嵌的本地资源');
fs.writeFileSync(out, html);
console.log(out);
