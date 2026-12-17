'use strict';
(() => {
  const dlg = document.createElement('dialog');
  dlg.id = 'pilotLab';
  dlg.className = 'lab4';
  dlg.innerHTML = `
<div class="labHead"><strong><i>&lt;/&gt;</i> 控制代码台</strong><div class="labBar"><button id="plImport">导入 JS</button><input hidden type="file" id="plFile" accept=".js,.txt"><button id="plExport">导出 JS</button><button id="plClose">返回赛场 ×</button></div></div>
<div class="plGrid">
<section class="plSource"><div class="labBar"><select id="plPreset" aria-label="示例"></select><button id="plLoad">载入示例</button><button id="plRestore">已应用版</button></div>
<div class="plText"><pre id="plNums"></pre><textarea id="plText" spellcheck="false" autocorrect="off" autocomplete="off" wrap="off" aria-label="控制程序"></textarea></div>
<div id="plError" role="status"></div>
<div class="labBar"><button id="plCheck">检查</button><select id="plTime"><option value="10">10 s</option><option value="30">30 s</option><option value="300">整场</option></select><button id="plTest">对照试跑</button><button id="plApply" class="primary">应用并发车 ↗</button></div></section>
<section class="plOutput"><div class="labTitle"><b>同场对照</b><span id="plField"></span></div>
<div class="plNumbers"><div><b>● 自编程序</b><span id="plMine">—</span></div><div><b>● 自动追光</b><span id="plRef">—</span></div></div>
<canvas id="plMap" width="800" height="420"></canvas><input id="plCursor" type="range" min="0" max="0" value="0" aria-label="对照回放"><div id="plFrame"></div>
<details id="plProbe"><summary>变量监视 · 逐帧查看自编程序</summary><pre id="plDebug"></pre></details>
<details open><summary>接口速查 · 200 Hz / 受限 JS</summary><p>写函数体，每周期必须返回 <code>[速度 m/s, 角速度 rad/s]</code>，正值右转，限幅 ±speed、±3；或 <code>pwm(左, 右)</code>，占空比 −1～1，绕过轮速环。Ctrl + Enter 对照试跑。</p>
<p><code>n, u(i), v(i), area(i)</code>：前摄延迟光斑数量、中心与面积，编号从 0 起，320 × 180；无帧时 n=0、age=−1，过期时仍执行代码。<code>autoV, autoW</code> 是当前寻灯预设的建议。</p>
<p><code>hasCue, cueRad, cueCam</code>：检测有效、相对方位（弧度，右正）、来源（−1 无，0～3 前右后左，4 光电）。<code>ir(i)</code>：八路 ADC，由前向右每隔 45° 一路。<code>camN(k), camU(k,i), camV(k,i), camArea(k,i)</code>：第 k 路相机的数量、质心与面积。未配备或已过期时读数为零。</p>
<p><code>t, dt, age, speed, gain, track, ratio, volts</code>：秒、步长、帧龄 ms、限速、增益、轮距 m、滚动比、电压。<code>travel, vl, vr, encL, encR</code>：本步行程 m、左右轮速 m/s、累计计数。<code>gz,gp,gr, af,ar,au, yaw,pitch,roll</code>：角速度 °/s、加速度 m/s²、估计角 °。</p>
<p>使用 let / const、if、for（每步最多 128 次循环）、三元表达式和数值运算；变量名在同一程序中只声明一次。<code>m0…m15</code> 跨步保存，复位清零。数学函数直接写 min、max、clamp、abs、sin、cos、tan、atan、atan2、sqrt、hypot、pow、exp、log、floor、ceil、round、sign、PI。不支持任意 JS、外部设备或网络。</p></details>
</section></div>`;
  document.body.append(dlg);
  const text = $('plText'),
    saved = 'beacon-v4-pilot';
  let generation = 0,
    trial = null;
  for (const key of Object.keys(Pilot.samples)) $('plPreset').add(new Option(key, key));
  function message(msg, bad = false) {
    set('plError', msg);
    $('plError').classList.toggle('labBad', bad);
  }
  function lines() {
    set(
      'plNums',
      text.value
        .split('\n')
        .map((_, i) => i + 1)
        .join('\n'),
    );
    $('plNums').scrollTop = text.scrollTop;
  }
  function cancel() {
    generation++;
    $('plTest').textContent = '对照试跑';
    $('plApply').disabled = false;
  }
  function changed() {
    cancel();
    lines();
    try {
      localStorage.setItem(saved, text.value);
    } catch {}
    message('草稿未应用 · 对照图为上次结果');
  }
  text.oninput = changed;
  text.onscroll = () => ($('plNums').scrollTop = text.scrollTop);
  text.onkeydown = (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      text.setRangeText('  ', text.selectionStart, text.selectionEnd, 'end');
      changed();
    } else if (e.ctrlKey && e.key === 'Enter') {
      e.preventDefault();
      test();
    }
  };
  text.value = Object.values(Pilot.samples)[1];
  $('plPreset').selectedIndex = 1;
  try {
    text.value = localStorage.getItem(saved) ?? text.value;
  } catch {}
  $('plClose').onclick = () => dlg.close();
  dlg.onclose = cancel;
  $('plLoad').onclick = () => {
    text.value = Pilot.samples[$('plPreset').value];
    changed();
    text.focus();
  };
  $('plRestore').onclick = () => {
    if (buildOptions.source) {
      text.value = buildOptions.source;
      changed();
    }
  };
  $('plImport').onclick = () => $('plFile').click();
  $('plFile').onchange = async (e) => {
    try {
      const f = e.target.files[0];
      if (!f) return;
      if (f.size > 64000) throw Error('文件过大');
      text.value = await f.text();
      changed();
    } catch (e) {
      message(e.message, true);
    } finally {
      e.target.value = '';
    }
  };
  $('plExport').onclick = () => download(text.value, 'text/javascript', 'js', '-控制器');
  function make() {
    const program = Pilot.compile(text.value);
    return { program, source: text.value, rig: buildOptions.rig };
  }
  function run(opts, id = 'code') {
    const s = new Simulation(+$('layout').value, +$('sequence').value, params, id, opts);
    if (id === 'code') s.watch = [];
    return s;
  }
  function watch(s) {
    const r = s.trace.at(-1),
      o = s.watch.at(-1);
    if (o && o.t === r[0]) return;
    s.watch.push({ t: r[0], mem: Array.from({ length: 16 }, (_, i) => s.brain['m' + i] ?? 0) });
  }
  function verify() {
    const opts = make(),
      check = run(opts);
    for (let i = 0; i < 50 && !check.terminal; i++) check.step();
    if (check.codeError) throw Error(check.codeError);
    return opts;
  }
  $('plCheck').onclick = () => {
    cancel();
    try {
      verify();
      message('语法通过，已试算前 250 ms · 不保证后续分支无误');
    } catch (e) {
      message(e.message, true);
    }
  };
  $('plApply').onclick = () => {
    try {
      const opts = verify();
      if (mode === 'hil') document.querySelector('[data-mode=js]').click();
      Object.assign(buildOptions, opts);
      sim.program = opts.program;
      sim.source = opts.source;
      const btn = document.querySelector('[data-mode=code]');
      btn.hidden = false;
      btn.click();
      reset();
      dlg.close();
      if ($('scope').hidden && innerWidth>760) $('liveBtn').click();
      running(true);
    } catch (e) {
      message(e.message, true);
    }
  };
  const plot = $('plMap'),
    ctx = plot.getContext('2d'),
    slider = $('plCursor');
  slider.oninput = paint;
  function paint() {
    if (!trial) return;
    const tick = +slider.value,
      [mine, ref] = trial,
      shade = ['#58e5bf', '#ffb25b'];
    ctx.fillStyle = '#0c1620';
    ctx.fillRect(0, 0, 800, 420);
    ctx.font = '18px Consolas';
    const x = (v) => 29 + v * 60,
      y = (v) => 389 - v * 60;
    ctx.strokeStyle = '#344451';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 13; i++) {
      ctx.beginPath();
      ctx.moveTo(x(i / 2), y(0));
      ctx.lineTo(x(i / 2), y(6));
      ctx.stroke();
      if (i > 12) continue;
      ctx.beginPath();
      ctx.moveTo(x(0), y(i / 2));
      ctx.lineTo(x(6.5), y(i / 2));
      ctx.stroke();
    }
    mine.lamps.forEach(([a, b], i) => {
      ctx.fillStyle = '#9db1c8';
      ctx.beginPath();
      ctx.arc(x(a), y(b), 7, 0, 7);
      ctx.fill();
      ctx.fillText(i + 1, x(a) + 9, y(b) - 5);
    });
    for (const [j, title] of ['V  m/s', 'PWM  L'].entries()) {
      const cy = 118 + 184 * j;
      ctx.fillStyle = '#94a9bd';
      ctx.fillText(title, 462, cy - 72);
      ctx.strokeStyle = '#344451';
      ctx.strokeRect(461, cy - 58, 312, 116);
      ctx.beginPath();
      ctx.moveTo(461, cy);
      ctx.lineTo(773, cy);
      ctx.stroke();
    }
    for (const j of [1, 0]) {
      const s = trial[j],
        end = Math.min(tick, s.trace.length - 1),
        r = s.trace[end];
      ctx.strokeStyle = ctx.fillStyle = shade[j];
      ctx.lineWidth = j === 0 ? 4 : 3;
      ctx.setLineDash(j ? [6, 4] : []);
      for (const k of [0, 1, 2]) {
        ctx.beginPath();
        for (let i = 0; i <= end; i++) {
          const a = s.trace[i];
          ctx.lineTo(
            k ? 461 + (i * 312) / Math.max(1, +slider.max) : x(a[1]),
            k ? 118 + 184 * (k - 1) - 58 * clamp(a[k === 1 ? 4 : 43] / (k === 1 ? 2 : 1), -1, 1) : y(a[2]),
          );
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(x(r[1]), y(r[2]), 5, 0, 7);
      ctx.fill();
      set(
        j ? 'plRef' : 'plMine',
        `${s.count} 灯 · ${s.distance.toFixed(2)} m · ${s.time.toFixed(2)} s${s.terminal ? ' · ' + s.phase : ''}`,
      );
      if (!j) {
        const snap = s.watch[end];
        const lines = [
          `t ${r[0].toFixed(3)} s · 角速度 ${r[34].toFixed(2)} °/s · 帧龄 ${r[25] ?? '—'} ms`,
          `编码器 ${r[30]} / ${r[31]} · 轮速 ${r[32].toFixed(3)} / ${r[33].toFixed(3)} m/s`,
        ];
        if (snap)
          for (let start = 0; start < 16; start += 4)
            lines.push(
              snap.mem
                .slice(start, start + 4)
                .map((x, i) => `m${start + i} ${Number(x.toPrecision(4))}`)
                .join('   '),
            );
        set('plDebug', lines.join('\n'));
      }
      if (!j)
        set(
          'plFrame',
          `${r[0].toFixed(2)} s   │   ${r[4].toFixed(2)} m/s   │   PWM  ${r[43].toFixed(2)} / ${r[44].toFixed(2)}   │   ${r[12]}`,
        );
    }
  }
  async function test() {
    if ($('plTest').textContent === '停止') {
      cancel();
      message('试跑已停止');
      return;
    }
    const token = ++generation;
    try {
      const opts = make();
      trial = [run(opts), run(opts, 'js')];
      watch(trial[0]);
      const seconds = +$('plTime').value;
      $('plApply').disabled = true;
      $('plTest').textContent = '停止';
      message('正在以相同种子对照试跑…');
      for (;;) {
        if (token !== generation) return;
        for (const s of trial) {
          for (let i = 0; i < 400 && !s.terminal && s.time < seconds; i++) {
            s.step();
            if (s.watch && (s.tick % 10 === 0 || s.terminal)) watch(s);
          }
          if (s.codeError) throw Error(`${s.time.toFixed(3)} s · ${s.codeError}`);
        }
        slider.max = Math.max(...trial.map((t) => t.trace.length)) - 1;
        slider.value = slider.max;
        paint();
        if (trial.every((s) => s.terminal || s.time >= seconds)) break;
        await new Promise((r) => setTimeout(r, 0));
      }
      message(
        `试跑完成 · 相对基准 ${trial[0].count - trial[1].count} 灯，里程差 ${(trial[0].distance - trial[1].distance).toFixed(2)} m · 拖动回看`,
      );
    } catch (e) {
      message(e.message, true);
    } finally {
      if (token === generation) cancel();
    }
  }
  $('plTest').onclick = test;
  $('pilotBtn').onclick = () => {
    running(false);
    dlg.showModal();
    lines();
    $('plRestore').disabled = !buildOptions.source;
    set('plField', `方案 ${sim.layout + 1} · 种子 ${params.seed} · ${Searches[params.searchMode].name}`);
    if (sim.codeError) message(sim.codeError, true);
    else test();
  };
})();
