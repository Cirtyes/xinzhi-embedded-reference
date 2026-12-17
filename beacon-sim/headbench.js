'use strict';
// Compare hardware without running a search algorithm. Both single-camera
// presets share the same electronics and fixed manoeuvre.
(() => {
  const variants = [
    [1, '单摄'],
    [2, '八向光电 + 前摄'],
    [3, '四摄环视'],
  ];
  const knobs = ['visionMs', 'linkKbps', 'headStartPct', 'headR'];
  const controls = knobs.map((key) => {
    const [, name, min, max, step, unit] = BuildSettings.settings.find((row) => row[0] === key);
    const label = document.createElement('label');
    const value = document.createElement('input');
    Object.assign(value, { type: 'number', id: 'test-' + key, min, max, step, required: true });
    label.append(name + ' · ' + unit.trim(), value);
    $('headKnobs').append(label);
    return value;
  });
  let source,
    records = [];
  function config() {
    return {
      ...params,
      headPhysics: 1,
      ...Object.fromEntries(knobs.map((k, i) => [k, controls[i].valueAsNumber])),
    };
  }
  function restore() {
    source = sim;
    controls.forEach((input, i) => (input.value = params[knobs[i]]));
    set('headSetup', `${params.fps} Hz · 1S ${params.headCapacity} mAh · 种子 ${params.seed}`);
    display();
  }
  function test(p) {
    const s = new Simulation(sim.layout, sim.sequence, p, 'manual', { rig: sim.rig });
    const action = $('headAction').value;
    while (s.tick < 400 && !s.terminal) {
      const moving = action === 'arc' && s.tick >= 40 && s.tick < 300;
      s.step(moving ? [0.35, s.tick < 160 ? 0.52 : -0.52] : [0, 0]);
    }
    return {
      action,
      layout: s.layout + 1,
      sequence: s.sequence + 1,
      ...p,
      ...s.summary(),
      result: s.terminal || 'sampled',
    };
  }
  function apply(searchMode) {
    if (sim.time && !confirm('应用头部参数和寻灯方案将复位主场，是否继续？')) return;
    params = { ...config(), searchMode };
    $('profile').value = 'custom';
    $('studio').close();
    document.querySelector('[data-mode=js]').click();
    reset();
  }
  function display(sample = false) {
    records = [];
    $('headCards').replaceChildren();
    const invalid = controls.some((el) => !el.validity.valid);
    $('headRun').disabled = invalid;
    $('headCsv').disabled = true;
    if (invalid) {
      const bad = controls.find((el) => !el.validity.valid);
      set(
        'headVerdict',
        `请填写${bad.parentElement.firstChild.textContent}：${bad.min}–${bad.max}，步长 ${bad.step}。`,
      );
      return;
    }
    const p = config();
    const notices = new Set();
    for (const [searchMode, name] of variants) {
      const settings = { ...p, searchMode };
      const hw = HeadUnit.preview(settings);
      const card = document.createElement('div');
      const caption = document.createElement('strong');
      caption.textContent = name;
      card.classList.toggle('mounted', searchMode === (params.searchMode || 1));
      card.append(caption);
      function line(label, value, warn = false) {
        const row = document.createElement('div'),
          v = document.createElement('b');
        v.textContent = value;
        if (warn) v.className = 'over';
        row.append(label, v);
        card.append(row);
      }
      line('上场头部', `${(hw.headKg * 1000).toFixed(1)} g`);
      line('处理 / 发送', `${hw.computeMs.toFixed(1)} / ${hw.airMs.toFixed(1)} ms`);
      for (const [key, title] of [
        ['cpu', '处理需求'],
        ['air', '发送需求'],
      ]) {
        const ratio = hw[key];
        line(title, `${(ratio * 100).toFixed(1)}%`, ratio > 1);
        const bar = document.createElement('meter');
        bar.min = 0;
        bar.max = 1;
        bar.value = Math.min(1, ratio);
        bar.setAttribute('aria-label', title);
        if (ratio > 1) {
          bar.className = 'over';
          notices.add(
            key === 'cpu' ? '处理超预算：可降帧率或缩短处理时间' : '发送超预算：可提高净传输速率',
          );
        }
        card.append(bar);
      }
      if (sample) {
        const r = test(settings);
        records.push(r);
        const stopped = r.result !== 'sampled';
        line('采样时长', `${r.elapsed_s.toFixed(3)} s`, stopped);
        line('头部平均功率', `${((3600 * r.headEnergyWh) / r.elapsed_s).toFixed(2)} W`);
        line('最低电压', `${r.headMin_V.toFixed(2)} V`, r.headMin_V < HeadUnit.brownoutV);
        line('峰值磁吸', `${(r.peakLoad * 100).toFixed(1)}%`, r.peakLoad > 1);
        line(
          '平均时延',
          r.meanDelay_ms === null ? '未收到' : `${r.meanDelay_ms.toFixed(1)} ms`,
          !r.receivedFrames,
        );
        line('接收 / 采集', `${r.receivedFrames} / ${r.frames}`);
        line('处理忙 / 发送忙', `${r.cpuDrops} / ${r.txDrops}`, r.cpuDrops + r.txDrops > 0);
        line('无线丢包 / 乱序', `${r.radioDrops} / ${r.outOfOrder}`);
        if (stopped) {
          line('中止', States[r.result], true);
          notices.add(`${name}：${States[r.result]}`);
        }
      } else {
        line('满帧所需功率', `${hw.requestedW.toFixed(2)} W`);
        line('名义时延', `${hw.nominalMs.toFixed(1)} ms`);
      }
      const btn = document.createElement('button');
      btn.textContent = `应用${['', '弧搜', '光电', '四摄'][searchMode]}并复位`;
      btn.onclick = () => apply(searchMode);
      btn.disabled = mode === 'hil';
      card.append(btn);
      $('headCards').append(card);
    }
    $('headCsv').disabled = !records.length;
    set(
      'headVerdict',
      `${sample ? '台架仿真' : '负载预估'} · ${Array.from(notices).join('；') || (sample ? '三组已完成，可导出分项结果。' : '名义处理和发送需求均在帧周期内。')}`,
    );
  }
  $('headRun').onclick = () => display(true);
  $('headReset').onclick = restore;
  $('headKnobs').oninput = $('headAction').onchange = () => display();
  $('headCsv').onclick = () =>
    download(
      [Object.keys(records[0]), ...records.map((r) => Object.values(r))]
        .map((row) => row.join(','))
        .join('\r\n'),
      'text/csv;charset=utf-8',
      'csv',
      '-头部台架',
    );
  $('studioBtn').addEventListener('click', () => {
    if (source !== sim) restore();
  });
})();
