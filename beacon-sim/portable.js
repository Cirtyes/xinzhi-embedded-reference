'use strict';
// Build a portable offline HTML without a web server, installer or package manager.
const path = require('node:path'),
  fs = require('node:fs');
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
const html = load('index.html')
  .replace(
    '<head>',
    /^[0-9a-f]{40}$/.test(revision)
      ? `<head>\n    <meta name="build-revision" content="${revision}" />`
      : '<head>',
  )
  .replace(/<link rel="stylesheet" href="style.css"\s*\/>/, () => `<style>${load('style.css')}</style>`)
  .replace(
    /<script src="([\w./-]+\.js)"><\/script>/g,
    (_, src) =>
      `<script>\n${src === 'vendor/three.min.js' ? '/*\n' + load('vendor/three.LICENSE.txt') + '\n*/' : src === 'vendor/acorn.min.js' ? `/*\n${load('vendor/acorn.LICENSE.txt')}\n*/` : ''}\n${load(src).replace(/<\/script/gi, '<\\/script')}\n</script>`,
  );
if (html.includes('<script src=') || html.includes('href="style.css"')) throw Error('存在未内嵌的本地资源');
fs.writeFileSync(out, html);
console.log(out);
