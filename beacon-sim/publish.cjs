'use strict';
// Publish only reviewed, tracked simulator files. Never add user-created models or logs automatically.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..'),
  site = 'https://cirtyes.github.io/xinzhi-embedded-reference/beacon-sim/';
function call(cmd, args, output = false) {
  const result = spawnSync(cmd, args, {
    cwd: root,
    encoding: 'utf8',
    stdio: output ? 'inherit' : ['ignore', 'pipe', 'inherit'],
    windowsHide: true,
  });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw Error(`${path.basename(cmd)} ${args[0] === '-c' ? args[2] : args[0]} 失败，请检查上面的提示。`);
  return result.stdout?.trim() || '';
}
const git = (...args) => call('git', ['-c', 'core.quotepath=false', ...args]);
const lines = (s) => (s ? s.split(/\r?\n/) : []);
const approved = (name) => name.startsWith('beacon-sim/') && !name.includes('..');
async function publish() {
  if (Number(process.versions.node.split('.')[0]) < 22) throw Error('请使用 Node.js 22 或以上版本。');
  if (git('branch', '--show-current') !== 'main') throw Error('仅在项目 main 分支上使用。');
  for (const url of [
    git('remote', 'get-url', 'origin'),
    git('remote', 'get-url', '--push', '--all', 'origin'),
  ])
    if (!/^https:\/\/github\.com\/Cirtyes\/xinzhi-embedded-reference(?:\.git)?$/i.test(url))
      throw Error('远程仓库不是预期的 Cirtyes/xinzhi-embedded-reference，已停止。');
  if (git('diff', '--cached', '--name-only')) throw Error('暂存区有内容，请先处理，再单独发布仿真台。');
  if (git('ls-files', '-u')) throw Error('有未解决的 Git 冲突。');
  git('fetch', '--no-tags', 'origin', 'main');
  const current = git('rev-parse', 'HEAD'),
    remote = git('rev-parse', 'origin/main');
  if (current !== remote) {
    if (git('merge-base', current, remote) !== remote)
      throw Error('远程已有更新，请先同步 main，脚本不会强制覆盖。');
    if (
      git('rev-list', '--merges', remote + '..HEAD') ||
      !lines(
        git('log', '--no-merges', '--no-renames', '--name-only', '--pretty=format:', remote + '..HEAD'),
      )
        .filter(Boolean)
        .every(approved)
    )
      throw Error('本机有其他未推送的提交，请手工检查，已停止。');
  }
  const extra = lines(git('ls-files', '--others', '--exclude-standard', '--', 'beacon-sim/'));
  if (extra.length)
    console.log('不会上传未跟踪的新文件，如需加入请先人工审查并提交：\n' + extra.join('\n'));
  const changed = lines(git('diff', '--name-only', '--no-renames', '--', 'beacon-sim/'));
  if (!changed.every(approved) || git('diff', '--diff-filter=DT', '--name-only', '--', 'beacon-sim/'))
    throw Error('文件删除、移动或类型变化需人工审查。');
  const output = path.join(root, '_work', 'beacon-sim-v5.html');
  fs.mkdirSync(path.dirname(output), { recursive: true });
  console.log('正在检验仿真代码…');
  const compute = [...lines(git('ls-files', '--', 'beacon-sim/test/*.test.js'))];
  if (!compute.length) throw Error('未找到自动测试。');
  call(process.execPath, ['--test', '--test-reporter=dot', ...compute], true);
  call(process.execPath, ['beacon-sim/portable.js', output, '--tracked-only'], true);
  if (changed.length) {
    console.log('仅更新下列已纳入版本管理的文件：\n' + changed.join('\n'));
    call(
      'git',
      [
        '-c',
        'user.name=Cirtyes',
        '-c',
        'user.email=Cirtyes@users.noreply.github.com',
        'commit',
        '--only',
        '-m',
        '更新珠走玉盘仿真台',
        '--',
        ...changed,
      ],
      true,
    );
  }
  const sha = git('rev-parse', 'HEAD');
  if (sha !== remote) call('git', ['push', 'origin', `${sha}:refs/heads/main`], true);
  else console.log('没有待推送的新版本。');
  console.log('版本 ' + sha.slice(0, 8) + ' · ' + site);
  console.log('等待 GitHub Pages 返回对应版本，关闭窗口不会取消已推送的部署。');
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      const r = await fetch(site + '?v=' + sha.slice(0, 10) + '&check=' + attempt, {
        signal: AbortSignal.timeout(8000),
      });
      if (r.ok && (await r.text()).includes(`name="build-revision" content="${sha}"`)) {
        console.log('已验证公网版本：' + site + '?v=' + sha.slice(0, 10));
        return;
      }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 6000));
  }
  console.warn(
    'Git 版本已推送，但暂未确认网页更新。查看 https://github.com/Cirtyes/xinzhi-embedded-reference/actions',
  );
  process.exitCode = 2;
}
publish().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
