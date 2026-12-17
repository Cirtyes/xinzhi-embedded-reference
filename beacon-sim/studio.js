'use strict';
const Studio = (() => {
  const csv = (rows, tag) =>
    download(rows.map((r) => r.join(',')).join('\r\n'), 'text/csv;charset=utf-8', 'csv', tag);
  $('imuExport').onclick = () => csv(sim.sensorRows(), '-传感器200Hz');
  const sleep = () => new Promise((done) => setTimeout(done, 0));
  const studio = $('studio');
  let job = 0,
    session = null,
    busy = false,
    serialGeneration = 0,
    nextFrame = 0;
  function status(text) {
    set('portStatus', text);
  }
  $('studioBtn').onclick = () => {
    running(false);
    set(
      'experiment',
      `${params.single ? '单灯' : '双灯'} · 方案 ${sim.layout + 1} · ${$('sequence').selectedOptions[0].text} · 种子 ${params.seed}`,
    );
    studio.showModal();
  };
  $('closeStudio').onclick = () => studio.close();
  choose('tabs', 'tab', (id) => {
    for (const panel of studio.querySelectorAll('section')) panel.hidden = panel.id !== id;
  });
  $('liveBtn').onclick = () => {
    $('scope').hidden = !$('scope').hidden;
    $('liveBtn').setAttribute('aria-pressed', String(!$('scope').hidden));
    dirty = true;
  };
  const colors = ['#5be2c2', '#ffbd74'];
  function update() {
    if ($('scope').hidden) return;
    const b = sim.board,
      c = $('livePlot').getContext('2d'),
      n = sim.raw.length;
    c.clearRect(0, 0, 460, 132);
    c.fillStyle = '#385565';
    for (let i = 0; i < 5; i++) c.fillRect(0, 6 + 30 * i, 460, 1);
    for (const k of [0, 1]) {
      c.beginPath();
      c.strokeStyle = colors[k];
      c.lineWidth = 2;
      for (let i = Math.max(0, n - 400); i < n; i++)
        c.lineTo((i - n + 400) * 1.15, 66 - 60 * sim.raw[i][13 + k]);
      c.stroke();
    }
    set(
      'livePairs',
      `左 PWM ${(b.left.pwm * 100).toFixed(1)}%     右 ${(b.right.pwm * 100).toFixed(1)}%\n轮速 ${b.left.v.toFixed(2)} / ${b.right.v.toFixed(2)} m/s\n角速度 ${b.gz.toFixed(1)} °/s\n俯仰 ${b.pitch.toFixed(1)}°   侧倾 ${b.roll.toFixed(1)}°\n航向漂移 ${DriveBoard.read(sim)[18].toFixed(1)}°\n绕组 ${sim.motors.map((m) => m.temperature.toFixed(1)).join(' / ')} °C\n右轮载荷 ${(sim.rightShare * 100).toFixed(1)}%\n回波 ${sim.probe.map((v) => v.toFixed(1)).join(' / ')} ×`,
    );
  }
  // Time-linked post-run map. No changing the state of the real simulation.
  let raf = 0;
  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    set('replayBtn', '回放');
  };
  function seek(t) {
    const idx = clamp(Math.round(t * 20), 0, sim.trace.length - 1),
      r = sim.trace[t >= sim.time ? sim.trace.length - 1 : idx];
    const exact = sim.events.find((e) => Math.abs(e.time - t) < 1e-7 && Number.isFinite(e.x));
    $('timeline').value = Math.round(t * 1000);
    set('replayTime', timestamp(t));
    set(
      'cursorInfo',
      `${r[12]}  ·  ${r[4].toFixed(2)} m/s  ·  ${r[10]} 灯  ·  磁吸 ${(100 * r[21]).toFixed(0)}%`,
    );
    const c = $('map').getContext('2d'),
      X = (x) => 15 + 60 * x,
      Y = (y) => 372 - 60 * y;
    c.clearRect(0, 0, 420, 384);
    c.fillStyle = '#14283a';
    c.fillRect(15, 12, 390, 360);
    c.strokeStyle = '#416581';
    c.strokeRect(15, 12, 390, 360);
    c.fillStyle = '#244e58';
    c.fillRect(X(2.85), Y(0.5), 48, 30);
    c.lineWidth = 2;
    c.strokeStyle = '#61e8c3';
    c.beginPath();
    for (const point of sim.trace) {
      if (point[0] > t) break;
      c.lineTo(X(point[1]), Y(point[2]));
    }
    c.stroke();
    for (const e of sim.events) {
      if (e.time > t) break;
      if (e.type === 'miss') {
        c.strokeStyle = '#ff9477';
        c.beginPath();
        c.arc(X(e.x), Y(e.y), 8, 0, Math.PI * 2);
        c.stroke();
      }
    }
    c.textAlign = 'center';
    c.font = 'bold 15px Consolas';
    sim.lamps.forEach(([x, y], i) => {
      c.fillStyle = r[11].includes(i + 1) ? '#ff7757' : '#b6d1e2';
      c.beginPath();
      c.arc(X(x), Y(y), 11, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#102235';
      c.fillText(i + 1, X(x), Y(y) + 5);
    });
    c.save();
    c.translate(X(exact?.x ?? r[1]), Y(exact?.y ?? r[2]));
    c.rotate(r[3]);
    c.fillStyle = '#63feda';
    c.beginPath();
    c.moveTo(0, -14);
    c.lineTo(9, 10);
    c.lineTo(0, 6);
    c.lineTo(-9, 10);
    c.closePath();
    c.fill();
    c.restore();
    $('needle').style.left = `${(100 * (76 + (918 * t) / Math.max(0.001, sim.time))) / 1024}%`;
  }
  function rewind() {
    stop();
    $('timeline').max = Math.round(sim.time * 1000);
    $('replayBtn').disabled = !sim.tick;
    seek(sim.time);
  }
  $('plot').onclick = (e) => {
    stop();
    seek(sim.time * clamp(((e.offsetX / $('plot').clientWidth) * 1024 - 76) / 918, 0, 1));
  };
  $('timeline').oninput = () => {
    stop();
    seek(+$('timeline').value / 1000);
  };
  $('replayBtn').onclick = () => {
    if (raf) return stop();
    const pos = +$('timeline').value / 1000,
      base = pos >= sim.time ? 0 : pos,
      start = performance.now();
    set('replayBtn', '暂停');
    function play(now) {
      const t = Math.min(sim.time, base + Math.max(0, now - start) * 0.002);
      seek(t);
      if (t >= sim.time) stop();
      else raf = requestAnimationFrame(play);
    }
    raf = requestAnimationFrame(play);
  };
  $('report').onclose = stop;
  // Cooperative batches: yield between chunks so cancellation works even in file:// mode.
  let logs = [],
    candidate = null,
    batching = false;
  function batchState(on) {
    batching = on;
    $('plan').disabled = on;
    set('batchRun', on ? '停止试车' : '一键试车');
    $('batchCsv').disabled = !logs.length || on;
    $('loadBest').disabled = on || !candidate;
  }
  function clear() {
    logs = [];
    candidate = null;
    $('runs').replaceChildren();
    $('batchHead').replaceChildren();
    $('batchHead').hidden = true;
    $('progress').value = 0;
    set(
      'batchTip',
      $('plan').value === 'search'
        ? '四种预设分别发车。近原地：实际平移低于 0.05 m/s 且转速超过 0.5 rad/s。指令与模拟车体运动分开计时。'
        : $('plan').value === 'tune'
          ? '同一布场与灯序，9 组参数各跑 3 个种子，再用 1 个独立种子复测候选。'
          : '自动追光使用当前寻灯预设，C 算法只用前摄。计时与前台播放倍率无关。',
    );
    set('choice', '');
    set('loadBest', $('plan').value === 'search' ? '应用最快移动方案并复位' : '应用候选并复位');
    batchState(false);
  }
  $('plan').onchange = clear;
  async function one(id, controller, layout, sequence, config) {
    const trial = new Simulation(layout, sequence, config, controller, buildOptions);
    while (!trial.terminal) {
      if (id !== job) throw Error('已停止');
      for (let i = 0; i < (controller === 'code' ? 400 : 2400) && !trial.terminal; i++) trial.step();
      await sleep();
    }
    if (id !== job) throw Error('已停止');
    const row = {
      controller,
      layout: layout + 1,
      sequence: sequence + 1,
      seed: config.seed,
      speed: config.speed,
      gain: config.gain,
      ...trial.summary(),
      ...config,
    };
    logs.push(row);
    const item = document.createElement('div');
    item.className = trial.done ? 'good' : 'bad';
    for (const val of $('plan').value === 'search'
      ? [
          Searches[config.searchMode].name,
          `${row.hits} / ${row.misses}`,
          `${trial.time.toFixed(2)} s`,
          `${row.spin_s.toFixed(3)} s`,
          `${row.pivotCommand_s.toFixed(3)} s`,
          `${row.reverseCommand_s.toFixed(2)} s`,
          trial.phase,
        ]
      : [
          controller.toUpperCase(),
          `方案 ${layout + 1} · ${(config.single ? ['短', '长'] : ['预', '决'])[sequence < 3 ? 0 : 1]}${(sequence % 3) + 1}`,
          `${config.speed.toFixed(2)} / ${config.gain.toFixed(1)}`,
          config.seed,
          `${row.hits} / ${row.misses}`,
          `${trial.time.toFixed(2)} s`,
          trial.phase,
        ]) {
      const cell = document.createElement('span');
      cell.textContent = val;
      item.append(cell);
    }
    $('runs').append(item);
    if ($('plan').value === 'search' && config.headPhysics) {
      $('batchHead').hidden = false;
      const line = document.createElement('div');
      const label = document.createElement('b');
      label.textContent = Searches[config.searchMode].name;
      line.append(
        label,
        `头部 ${row.runningHead_g.toFixed(1)} g · 峰值磁吸 ${(100 * row.peakLoad).toFixed(1)}% · 平均时延 ${row.meanDelay_ms === null ? '—' : row.meanDelay_ms.toFixed(1) + ' ms'} · 双电池 ${row.combinedEnergyWh.toFixed(4)} Wh · 丢 ${row.dropped} 帧`,
      );
      line.title = dropText(row);
      $('batchHead').append(line);
    }
    $('runs').scrollTop = $('runs').scrollHeight;
    $('progress').value = logs.length;
    return row;
  }
  $('batchRun').onclick = async () => {
    if (batching) {
      job++;
      candidate = null;
      batchState(false);
      set('batchTip', '已停止，保留本次已完成的结果。');
      return;
    }
    clear();
    batchState(true);
    const id = ++job,
      plan = $('plan').value,
      L = sim.layout,
      Q = sim.sequence,
      p = { ...params };
    const seed = (i) => 1 + ((p.seed - 1 + i * 137) % 9999);
    const header = document.createElement('div');
    $('runs').classList.toggle('searchResults', plan === 'search');
    for (const title of plan === 'search'
      ? ['寻灯预设', '灭 / 漏', '用时', '近原地', '原地指令', '倒车指令', '结果']
      : ['算法', '布场 / 灯序', '速度 / 增益', '种子', '灭 / 漏', '用时', '结果']) {
      const h = document.createElement('span');
      h.textContent = title;
      header.append(h);
    }
    $('runs').append(header);
    try {
      if (plan === 'search') {
        $('progress').max = Searches.length;
        for (const [searchMode, preset] of Searches.entries()) {
          set('batchTip', `正在试车 · ${preset.name} · ${searchMode + 1} / ${Searches.length}`);
          await one(id, 'js', L, Q, { ...p, searchMode });
        }
        const done = logs.filter((r) => r.result === 'done').sort((a, b) => a.elapsed_s - b.elapsed_s);
        const best = done.find((r) => r.searchMode !== 0 && r.pivotCommand_s === 0);
        if (best) {
          candidate = { ...p, searchMode: best.searchMode };
          const chosen = Searches[best.searchMode];
          set('choice', `${chosen.name} · ${chosen.hint}`);
        }
        set(
          'batchTip',
          `完赛 ${done.length}/${logs.length}${done.length ? ` · 本场最快：${Searches[done[0].searchMode].name}` : ''} · 近原地：平移 < 0.05 m/s 且转速 > 0.5 rad/s。`,
        );
      } else if (plan === 'tune') {
        const options = [];
        $('progress').max = 28;
        const pivot = clamp(p.speed, 0.45, 1.85),
          g = clamp(p.gain, 1.6, 8.4);
        for (const dv of [-0.15, 0, 0.15])
          for (const dg of [-0.6, 0, 0.6]) {
            const speed = +(pivot + dv).toFixed(2),
              gain = +(g + dg).toFixed(1),
              runs = [];
            for (let k = 0; k < 3; k++) {
              set('batchTip', `速度与转向试参 · ${logs.length + 1} / 27`);
              runs.push(await one(id, 'c', L, Q, { ...p, speed, gain, seed: seed(k) }));
            }
            options.push({
              speed,
              gain,
              done: runs.filter((a) => a.result === 'done').length,
              miss: runs.reduce((n, a) => n + a.misses, 0),
              avg: runs.reduce((n, a) => n + a.elapsed_s / 3, 0),
            });
          }
        const best = options.sort((a, b) => b.done - a.done || a.miss - b.miss || a.avg - b.avg)[0];
        if (best.done < 3) {
          $('progress').max = 27;
          set('batchTip', '没有全程通过 3 次试车的参数，不推荐应用。');
          return;
        }
        set('batchTip', '独立种子复测中…');
        const check = await one(id, 'c', L, Q, { ...p, speed: best.speed, gain: best.gain, seed: seed(3) });
        if (check.result === 'done') candidate = { ...p, speed: best.speed, gain: best.gain };
        set(
          'batchTip',
          `候选：${best.speed} m/s · 增益 ${best.gain} · 训练均时 ${best.avg.toFixed(2)} s · 漏灯 ${best.miss} 次`,
        );
        set('choice', `复测 ${check.seed} · ${States[check.result]} · ${check.elapsed_s.toFixed(2)} s`);
      } else {
        const n = ['cup', 'customCup'].includes(plan) ? 12 : 1;
        const pair = plan === 'customCup' ? ['js', 'code'] : ['js', 'c'];
        if (plan === 'customCup' && !buildOptions.program)
          throw Error('先在代码台应用你的程序，再试跑全部灯序。');
        $('progress').max = n * 2;
        for (let j = 0; j < n; j++)
          for (const ctl of pair) {
            set('batchTip', `独立试车中 · ${logs.length + 1} / ${2 * n}`);
            await one(id, ctl, n === 1 ? L : Math.floor(j / 6), n === 1 ? Q : j % 6, p);
          }
        set(
          'batchTip',
          pair
            .map((ctl) => {
              const done = logs.filter((r) => r.controller === ctl && r.result === 'done');
              return (
                `${ctl.toUpperCase()} 完赛 ${done.length}/${n} ` +
                (done.length
                  ? `· 均时 ${(done.reduce((t, r) => t + r.elapsed_s, 0) / done.length).toFixed(2)} s`
                  : '')
              );
            })
            .join('　|　'),
        );
      }
    } catch (e) {
      if (job === id) set('batchTip', e.message);
    } finally {
      if (job === id) batchState(false);
    }
  };
  $('batchCsv').onclick = () => csv([Object.keys(logs[0]), ...logs.map((r) => Object.values(r))], '-批量');
  $('loadBest').onclick = () => {
    if (!candidate) return;
    const search = $('plan').value === 'search';
    params = { ...candidate };
    if (!search) $('profile').value = 'custom';
    studio.close();
    document.querySelector(search ? '[data-mode=js]' : '[data-mode=c]').click();
    reset();
  };
  let fitResult = null,
    fitId = 0;
  function clearFit() {
    fitId++;
    set('fitInfo', '拟合后请用独立数据验证。运算仅在本机完成。');
    fitResult = null;
    $('fitSave').disabled = true;
  }
  $('realFile').onchange =
    $('validationFile').onchange =
    $('alignLog').onchange =
    $('fitKeys').onchange =
      clearFit;
  $('fitRun').onclick = async () => {
    clearFit();
    const revision = fitId;
    const file = $('realFile').files[0],
      validation = $('validationFile').files[0],
      align = $('alignLog').checked;
    if (!file || file.size > 22000000 || validation?.size > 22000000) {
      set('fitInfo', '请选择小于 22 MB 的 CSV。');
      return;
    }
    const keys = [...$('fitKeys').querySelectorAll('input:checked')].map((x) => x.value),
      base = { ...params },
      layout = sim.layout;
    $('fitRun').disabled = true;
    set('fitInfo', '正在对照指令与观测…');
    try {
      const raw = await file.text(),
        test = validation ? await validation.text() : null;
      if (test !== null && raw.trim() === test.trim())
        throw Error('验证记录与拟合记录相同，请换用独立的实车记录。');
      const log = FitTool.parse(raw, align),
        check = test === null ? null : FitTool.parse(test, align);
      await sleep();
      if (revision !== fitId || !studio.open) return;
      const before = FitTool.replay(log, base, layout);
      const iter = FitTool.trials(log, base, layout, keys, before);
      let next = iter.next();
      while (!next.done) {
        await sleep();
        if (revision !== fitId || !studio.open) return;
        set('fitInfo', '正在试算 ' + next.value + ' …');
        next = iter.next();
      }
      const res = next.value;
      const held = check
        ? {
            records: check.rows.length,
            maxShiftMs: check.maxShiftMs,
            before: FitTool.replay(check, base, layout),
            after: FitTool.replay(check, res.config, layout),
          }
        : null;
      fitResult = {
        layout: layout + 1,
        records: log.rows.length,
        maxShiftMs: log.maxShiftMs,
        before,
        ...res,
        validation: held,
      };
      $('fitSave').disabled = false;
      set(
        'fitInfo',
        [
          `${log.rows.length} 行 · RMSE（拟合前 → 拟合后）`,
          ...(align ? [`时间对齐最大改动 ${log.maxShiftMs.toFixed(3)} ms`] : []),
          ...Object.keys(before.rmse).map(
            (k) => `${k}   ${before.rmse[k].toPrecision(4)} → ${res.after.rmse[k].toPrecision(4)}`,
          ),
          ...keys.map((k) => `${k}   ${base[k]} → ${res.config[k]}`),
          ...(held
            ? [
                `独立验证 ${held.records} 行 · 最大对齐 ${held.maxShiftMs.toFixed(3)} ms`,
                ...Object.keys(held.before.rmse).map(
                  (k) =>
                    `${k}   ${held.before.rmse[k].toPrecision(4)} → ${held.after.rmse[k].toPrecision(4)}`,
                ),
                `验证集归一化误差 ${held.before.score.toPrecision(4)} → ${held.after.score.toPrecision(4)}`,
                held.after.score < held.before.score
                  ? '验证误差下降，仍需跨工况复测。'
                  : '验证误差未降低，不建议据此替换参数。',
              ]
            : ['尚未独立验证。可从仿真参数中导入保存的 JSON。']),
        ].join('\n'),
      );
    } catch (e) {
      set('fitInfo', e.message);
    } finally {
      $('fitRun').disabled = false;
    }
  };
  $('fitSave').onclick = () =>
    download(JSON.stringify(fitResult, null, 2), 'application/json', 'json', '-标定');
  studio.onclose = () => {
    fitId++;
    if (batching) $('batchRun').click();
  };
  function pause() {
    nextFrame = 0;
  }
  function rearm() {
    serialGeneration++;
    nextFrame = 0;
  }
  function ready() {
    if (session && !session.closed) return true;
    document.querySelector('[data-mode=js]').click();
    status('未连接，请重新选择主控。');
    $('studioBtn').click();
    document.querySelector('[data-tab=portPanel]').click();
    return false;
  }
  function stopLink(err) {
    running(false);
    if (!sim.terminal) {
      sim.finish('link');
      if (sim.trace.at(-1)[0] === sim.time) sim.trace.pop();
      sim.record();
    }
    document.querySelector('[data-mode=js]').click();
    status('联调中断：' + err.message);
    dirty = true;
  }
  async function pump(now) {
    if (busy || now < nextFrame) return;
    if (!session || session.closed) {
      stopLink(Error('串口已断开'));
      return;
    }
    busy = true;
    const original = sim,
      id = serialGeneration,
      link = session;
    try {
      const start = performance.now();
      do {
        const cmd = await link.exchange(original.observe());
        if (id !== serialGeneration || sim !== original || link !== session || mode !== 'hil') return;
        if (!playing) return;
        original.step(null, cmd);
        dirty = true;
        if (original.terminal) {
          running(false);
          return;
        }
        nextFrame = Math.max(nextFrame + 5, performance.now() - 25);
      } while (playing && performance.now() < start + 12 && nextFrame <= performance.now());
    } catch (e) {
      if (link === session && sim === original) stopLink(e);
    } finally {
      busy = false;
    }
  }
  async function disconnect() {
    const old = session;
    session = null;
    rearm();
    $('connect').disabled = false;
    $('disconnect').disabled = true;
    $('rate').disabled = false;
    document.querySelector('[data-mode=hil]').hidden = true;
    status('未连接 · 未经实体板验证');
    if (old) await old.close();
  }
  $('connect').onclick = async () => {
    if (!navigator.serial) {
      status('此环境未提供 Web Serial。可用桌面 Edge 或 Chrome 打开本地 HTML 再试。');
      return;
    }
    $('connect').disabled = true;
    let link;
    try {
      const port = await navigator.serial.requestPort();
      link = new HIL.Link(port);
      await link.start();
      if (!studio.open) {
        await link.close();
        return;
      }
      session = link;
      $('disconnect').disabled = false;
      $('rate').disabled = true;
      $('rate').value = '1';
      const chip = document.querySelector('[data-mode=hil]');
      chip.hidden = false;
      chip.click();
      reset();
      status('已连接 · 逐周期应答，点击开始仿真');
      studio.close();
    } catch (e) {
      if (link) await link.close();
      status('未连接：' + e.message);
    } finally {
      $('connect').disabled = !!session;
    }
  };
  $('disconnect').onclick = () => document.querySelector('[data-mode=js]').click();
  $('checkPort').onclick = () => {
    try {
      const a = new Simulation(0, 0, {}, 'hil'),
        control = buildTracker();
      for (let i = 1; i <= 400; i++) {
        const o = a.observe(),
          msg = HIL.unpack(HIL.request(i, o));
        if (!msg || +msg[1] !== i) throw Error('请求校验失败');
        const [v, w] = o.age < 0 ? [0, 0] : control(o.spots, a.config, o.travel);
        const cmd = HIL.parse(
          HIL.wrap(`C,${i},${Math.round(v * 1000)},${Math.round(w * 1000)}`),
          i,
          o.speed,
        );
        a.step(null, cmd);
      }
      status('软件回环通过 · 400 周期 / 2 s · 未使用实体板');
    } catch (e) {
      status(e.message);
    }
  };
  window.addEventListener('pagehide', () => {
    if (session) disconnect();
  });
  return {
    update,
    seek: (t) => {
      stop();
      seek(t);
    },
    rewind,
    pump,
    pause,
    disconnect,
    rearm,
    ready,
    clear,
    clearFit,
  };
})();
boot();
