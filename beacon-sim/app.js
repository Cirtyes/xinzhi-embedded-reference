'use strict';
const $ = (id) => document.getElementById(id);
const set = (id, val) => {
  if ($(id).textContent !== String(val)) $(id).textContent = val;
};
const pad = (n) => String(n).padStart(2, '0');
function timestamp(s) {
  const n = Math.round(s * 100);
  return `${pad(Math.floor(n / 6000))}:${pad(Math.floor(n / 100) % 60)}.${pad(n % 100)}`;
}
const initialAssembly = BuildSettings.check(Parts.preset(), true);
const buildOptions = { rig: initialAssembly.rig };
let scene;
try {
  scene = buildScene($('viewport'), $('markers'));
} catch (e) {
  $('markers').replaceChildren();
  scene = Display.flat($('viewport'));
}
const ctx = $('camera').getContext('2d'),
  frame = ctx.createImageData(320, 180);
const auxCanvas = document.createElement('canvas');
auxCanvas.width = 320;
auxCanvas.height = 180;
const auxCtx = auxCanvas.getContext('2d');
const bars = ['前', '右前', '右', '右后', '后', '左后', '左', '左前'].map((label) => {
  const el = document.createElement('div');
  const bar = document.createElement('i'),
    value = document.createElement('b');
  el.append(bar, label, value);
  $('diodes').append(el);
  return { bar, value };
});
function drawCamera(ctx, image, spots) {
  const pixels = frame.data;
  for (let i = 0; i < image.length; i++) {
    const shade = image[i];
    pixels[4 * i] = shade * 0.85;
    pixels[4 * i + 1] = shade;
    pixels[4 * i + 2] = Math.min(255, shade + 10);
    pixels[4 * i + 3] = 255;
  }
  ctx.putImageData(frame, 0, 0);
  ctx.strokeStyle = '#c6e6ff40';
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(160, 0);
  ctx.lineTo(160, 180);
  ctx.moveTo(0, 90);
  ctx.lineTo(320, 90);
  ctx.stroke();
  ctx.setLineDash([]);
  for (const { u, v, area } of spots) {
    const a = Math.max(9, Math.sqrt(area) * 1.2);
    ctx.strokeStyle = '#57ecc3';
    ctx.strokeRect(
      Math.round(u - a) + 0.5,
      Math.round(v - a * 0.65) + 0.5,
      Math.round(a * 2),
      Math.round(a * 1.3),
    );
    ctx.font = '11px Consolas';
    ctx.fillStyle = '#91f4d6';
    ctx.fillText(`${Math.round(u)},${Math.round(v)}`, clamp(u - a, 2, 275), Math.max(12, v - a * 0.65 - 5));
  }
}
function receivedLabel(s) {
  if (s.lastFrame < 0) return '等待接收';
  if ((s.time - s.lastFrame) * 1000 > Math.max(200, s.config.latency + 100) + 1e-6) return '数据过期';
  if (!s.cue) return '未检出目标';
  const deg = Math.round((s.cue.bearing * 180) / Math.PI);
  return `${CueSources[s.cue.channel]} · ${deg === 0 ? '正前' : (deg > 0 ? '右' : '左') + Math.abs(deg) + '°'}`;
}
function renderFeed(s) {
  drawCamera(ctx, s.pixels, s.spots);
  set('spotcount', `前摄  ·  ${s.spots.length} 个光斑${s.terminal ? ' · 末帧' : ''}`);
  set('cueLabel', receivedLabel(s));
  if ($('visionDialog').open) vision(s);
}
function vision(s) {
  const c = $('bigCamera').getContext('2d');
  c.imageSmoothingEnabled = false;
  const age = s.lastFrame < 0 ? null : Math.round(1000 * (s.time - s.lastFrame));
  const stale = age === null || age > Math.max(200, s.config.latency + 100);
  c.strokeStyle = '#ffbd74';
  c.lineWidth = 3;
  const multi = s.config.searchMode === 3;
  const scale = multi ? 1.5 : 3;
  for (let i = 0; i <= s.extraFrames.length; i++) {
    const dx = (i % 2) * 480,
      dy = Math.floor(i / 2) * 270;
    if (i) drawCamera(auxCtx, s.extraFrames[i - 1], s.extraSpots[i - 1]);
    c.save();
    c.translate(dx, dy);
    c.beginPath();
    c.rect(0, 0, 320 * scale, 180 * scale);
    c.clip();
    c.drawImage(i ? auxCanvas : $('camera'), 0, 0, 320 * scale, 180 * scale);
    const received = i ? s.views?.[i - 1] : s.received;
    if (!stale)
      for (const spot of received.slice(0, 16)) {
        const x = spot.u * scale,
          y = spot.v * scale;
        c.beginPath();
        c.moveTo(x - 15, y);
        c.lineTo(x + 15, y);
        c.moveTo(x, y - 15);
        c.lineTo(x, y + 15);
        c.stroke();
      }
    if (multi) {
      const selected = !stale && s.cue?.channel === i;
      c.strokeStyle = selected ? '#65e0c2' : '#41586b';
      c.strokeRect(1.5, 1.5, 477, 267);
      c.fillStyle = selected ? '#18453f' : '#0b1824de';
      c.fillRect(0, 0, 86, 44);
      c.fillStyle = '#abf4e6';
      c.font = '26px sans-serif';
      c.fillText(CueSources[i], 14, 32);
    }
    c.restore();
  }
  $('diodes').hidden = s.config.searchMode !== 2;
  if (!$('diodes').hidden)
    bars.forEach(({ bar, value }, i) => {
      const adc = stale ? null : s.ring[i];
      value.textContent = adc ?? '—';
      bar.style.height = `${Math.round(44 * Math.sqrt((adc ?? 0) / 4095))}px`;
    });
  set(
    'visionCue',
    `接收方位：${receivedLabel(s)} · ${s.phase}${s.config.searchMode === 2 ? ' · 八路 ADC 0–4095' : ''}`,
  );
  set(
    'visionReadings',
    `${timestamp(s.time)} · 曝光 ${s.config.exposure} ms · ${s.config.readoutMs ? `卷帘 ${s.config.readoutMs} ms` : '全局快门'} · ${stale ? '图像未到或已过期' : `前摄收到 ${Math.min(16, s.received.length)} 个光斑 · 帧龄 ${age} ms`} · 丢帧 ${s.dropped}/${s.frames}`,
  );
  const h = s.headCell;
  set(
    'headLive',
    s.config.headPhysics
      ? `头部 ${(s.hardware.headKg * 1000).toFixed(1)} g · ${h.voltage.toFixed(2)} V / ${h.current.toFixed(2)} A · 剩余 ${(100 * h.soc).toFixed(1)}% · 单组处理 ${s.hardware.computeMs.toFixed(1)} ms · 最近发包 ${h.lastBytes} B\n${dropText(h)}`
      : '旧版对照 · 不计传感器增重、处理、传输与独立供电',
  );
  set('visionRun', $('run').querySelector('span').textContent);
}
function dropText(h) {
  return `丢帧：处理忙 ${h.cpuDrops} · 发送忙 ${h.txDrops} · 无线丢包 ${h.radioDrops} · 另丢弃乱序 ${h.outOfOrder}`;
}
$('feed').onclick = () => {
  $('visionDialog').showModal();
  vision(sim);
};
$('feed').onkeydown = (e) => {
  if (['Enter', ' '].includes(e.key)) {
    e.preventDefault();
    e.stopPropagation();
    $('feed').click();
  }
};
$('visionRun').onclick = () => {
  if (!countdownEnd) toggle();
  vision(sim);
};
$('closeVision').onclick = () => $('visionDialog').close();
let countdownEnd = 0,
  sim,
  playing = false,
  mode = 'js',
  view = 'orbit',
  params = { ...Model, ...initialAssembly.values, searchMode: 1, headPhysics: 1 },
  dirty = true,
  lastTime = 0,
  debt = 0,
  frameAt = -1;
const keys = new Set();
Searches.forEach(({ name }, i) => $('searchMode').add(new Option(name, i)));
function searchInfo() {
  $('searchMode').value = String(params.searchMode);
  $('searchMode').disabled = mode === 'hil';
  set(
    'searchHint',
    mode === 'js'
      ? Searches[params.searchMode].hint
      : mode === 'code'
        ? '自编中：预设提供 autoV / autoW，切换将复位至自动。'
        : mode === 'hil'
          ? '串口中：仅传前摄，不应用寻灯预设。'
          : '当前不使用预设，切换将复位至自动追光。',
  );
  set(
    'feedHint',
    params.searchMode === 2 ? '八路读数 ↗' : params.searchMode === 3 ? '四摄画面 ↗' : '放大 ↗',
  );
}
Field.sequences.forEach((v, i) =>
  $('sequence').add(new Option(`${i < 3 ? '预赛' : '决赛'} ${(i % 3) + 1} · ${i < 3 ? 14 : 20} 灯`, i)),
);
function running(value) {
  countdownEnd = 0;
  $('draw').textContent = '抽签发车';
  $('countdown').hidden = true;
  $('run').disabled = false;
  if (!value && mode === 'hil') Studio.pause();
  playing = value;
  dirty = true;
  lastTime = performance.now();
  $('run')
    .querySelector('use')
    .setAttribute('href', value ? '#pause' : '#play');
  $('run').querySelector('span').textContent = value
    ? '暂停仿真'
    : sim.terminal
      ? '再跑一次'
      : sim.time
        ? '继续仿真'
        : '开始仿真';
}
function reset() {
  Studio.clear();
  Studio.clearFit();
  keys.clear();
  if (mode === 'hil') Studio.rearm();
  sim = new Simulation(+$('layout').value, +$('sequence').value, params, mode, buildOptions);
  searchInfo();
  set('buildBtn', sim.rig ? '装配台 ✓' : '装配台');
  $('rule').value = String(params.single);
  for (const [i, option] of Array.from($('sequence').options).entries()) {
    const label = params.single ? ['短序', '长序'] : ['预赛', '决赛'];
    option.text = `${label[i < 3 ? 0 : 1]} ${(i % 3) + 1} · ${i < 3 ? 14 : 20} 灯`;
  }
  set(
    'frequency',
    `${params.headPhysics ? `${(sim.hardware.headKg * 1000).toFixed(1)} g` : '旧版'} · ${params.fps} Hz`,
  );
  $('frequency').title =
    `每路 320 × 180 · ${sim.hardware.cameras} 路相机${sim.hardware.ring ? ' + 八向光电' : ''}`;
  $('pairs').classList.toggle('single', !!params.single);
  $('pairs').style.setProperty('--count', params.single ? sim.pairs.length / 2 : sim.pairs.length);
  debt = 0;
  frameAt = -1;
  running(false);
  $('result').hidden = true;
  $('pairs').replaceChildren(
    ...sim.pairs.map((v, i) => {
      const el = document.createElement('span');
      el.textContent = v;
      el.title = `第 ${i + 1} 组：${[...v].join('、')} 号`;
      return el;
    }),
  );
  set('total', sim.targetCount);
}
function toggle() {
  if (mode === 'hil' && !Studio.ready()) return;
  if (sim.terminal) reset();
  running(!playing);
}
$('run').onclick = toggle;
$('resetBtn').onclick = reset;
$('layout').onchange = $('sequence').onchange = reset;
$('rule').onchange = () => {
  params.single = +$('rule').value;
  reset();
};
$('searchMode').onchange = () => {
  params.searchMode = +$('searchMode').value;
  if (mode !== 'js') document.querySelector('[data-mode=js]').click();
  reset();
};
$('trail').onchange = () => (dirty = true);
function choose(which, prop, cb) {
  $(which).onclick = (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    for (const other of $(which).children) other.classList.toggle('selected', btn === other);
    cb(btn.dataset[prop]);
    dirty = true;
  };
}
choose('views', 'view', (next) => {
  scene.select((view = next));
  set(
    'hint',
    next === 'rail'
      ? '场边视角 · 拖动换位 · 滚轮缩放'
      : next === 'top' || next === 'follow'
        ? '滚轮缩放'
        : '拖动旋转 · 滚轮缩放',
  );
});
$('fitView').onclick = () => scene.select(view);
choose('modes', 'mode', (next) => {
  try {
    if (mode === 'hil' && next !== 'hil') {
      running(false);
      Studio.disconnect();
    }
    sim.setController(next);
  } catch (err) {
    for (const btn of $('modes').children) btn.classList.toggle('selected', btn.dataset.mode === mode);
    alert('无法启动 C 算法：' + err.message);
    return;
  }
  mode = next;
  searchInfo();
  keys.clear();
  $('manual').hidden = mode !== 'manual';
});
const keyName = (e) =>
  ({ ArrowUp: 'w', ArrowLeft: 'a', ArrowDown: 's', ArrowRight: 'd' })[e.key] || e.key.toLowerCase();
window.onkeydown = (e) => {
  if (
    document.querySelector('dialog[open]') ||
    countdownEnd ||
    $('params').open ||
    ['INPUT', 'SELECT'].includes(e.target.tagName)
  )
    return;
  const k = keyName(e);
  if (k === ' ') {
    e.preventDefault();
    if (!e.repeat) toggle();
  } else if (k === 'r' && !e.ctrlKey && !e.metaKey) reset();
  else if (mode === 'manual' && ['w', 's', 'a', 'd'].includes(k)) {
    keys.add(k);
    e.preventDefault();
  }
};
window.onkeyup = (e) => keys.delete(keyName(e));
window.onblur = () => keys.clear();
document.onvisibilitychange = () => {
  if (document.hidden) running(false);
};
for (const btn of document.querySelectorAll('[data-key]')) {
  btn.onpointerdown = (e) => {
    btn.setPointerCapture(e.pointerId);
    keys.add(btn.dataset.key);
  };
  btn.onlostpointercapture = () => keys.delete(btn.dataset.key);
}
const groups = BuildSettings.groups;
const settings = groups.flatMap((g) => g[1]);
for (const [title, items] of groups) {
  const h = document.createElement('h3');
  h.textContent = title;
  $('sliders').append(h);
  if (items[0][0] === 'headPhysics') {
    const hint = document.createElement('div');
    hint.id = 'headPreview';
    hint.className = 'headNote';
    $('sliders').append(hint);
  }
  for (const [key, label, min, max, step, unit] of items) {
    const wrap = document.createElement('label');
    wrap.textContent = label;
    const input = document.createElement('input'),
      out = document.createElement('output');
    Object.assign(input, { id: 'param-' + key, type: 'range', min, max, step });
    input.oninput = () =>
      (out.textContent =
        key === 'single'
          ? +input.value
            ? '单灯训练'
            : '双灯练习'
          : key === 'searchMode'
            ? Searches[+input.value].name
            : key === 'headPhysics'
              ? +input.value
                ? '启用'
                : '旧版对照'
              : input.value + unit);
    wrap.append(out, input);
    $('sliders').append(wrap);
  }
}
function previewHead() {
  const p = Object.fromEntries(settings.map(([key]) => [key, +$('param-' + key).value]));
  const hw = HeadUnit.preview(p);
  const warnings = [hw.cpu > 1 ? '算力不足' : '', hw.air > 1 ? '链路可能拥堵' : ''].filter(Boolean);
  $('headPreview').classList.toggle('over', !!warnings.length);
  set(
    'headPreview',
    p.headPhysics
      ? `上场整车 ${(1000 * hw.totalKg).toFixed(2)} g · 头部 ${(1000 * hw.headKg).toFixed(2)} g（含选配 ${hw.addedG.toFixed(1)} g）\n按每路一个光斑：处理 ${hw.computeMs.toFixed(1)} ms + 发送 ${hw.airMs.toFixed(2)} ms + 链路 ${p.latency} ms${warnings.length ? ' · ' + warnings.join(' / ') : ''}`
      : '旧版对照：不计选配增重、视觉运算和发送时间，关闭头部电源仿真。',
  );
}
$('sliders').addEventListener('input', previewHead);
function fill(values) {
  for (const [key] of settings) {
    const el = $('param-' + key);
    el.value = values[key];
    el.oninput();
  }
  previewHead();
}
$('tune').onclick = () => {
  running(false);
  fill(params);
  $('params').returnValue = '';
  $('params').showModal();
};
$('defaults').onclick = () =>
  fill({
    ...Model,
    ...(buildOptions.rig ? BuildSettings.check(buildOptions.rig.parts, true).values : {}),
    headPhysics: 1,
    single: params.single,
    searchMode: params.searchMode,
  });
$('params').onclose = () => {
  if ($('params').returnValue !== 'apply') return;
  const rig = buildOptions.rig;
  if (rig) {
    const changed = (key) => params[key] !== +$('param-' + key).value;
    if (['radius', 'headRadius', 'track', 'wheel', 'cameraPitch'].some(changed)) {
      if (!confirm('修改几何参数将切换回参数车，装配草稿仍保留。继续吗？')) return;
      buildOptions.rig = undefined;
    } else if (changed('sensorMM'))
      buildOptions.rig = {
        ...rig,
        holes: rig.holes.map(([x, y]) => [x, y, +$('param-sensorMM').value / 1000]),
      };
  }
  for (const [key] of settings) params[key] = +$('param-' + key).value;
  $('profile').value = 'custom';
  reset();
};
$('importBtn').onclick = () => $('importFile').click();
$('importFile').onchange = async (e) => {
  try {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 12000000) throw Error('记录文件过大');
    const data = JSON.parse(await file.text());
    const values = data.config || data;
    const next = { ...params };
    if (data.format === 'beacon-practice/3') next.single = 0;
    if (data.format?.startsWith('beacon-practice/') && !Object.hasOwn(values, 'searchMode'))
      next.searchMode = 0;
    if (data.format?.startsWith('beacon-practice/') && !Object.hasOwn(values, 'headPhysics'))
      next.headPhysics = 0;
    let n = 0;
    for (const [key, , min, max, step] of settings)
      if (Object.hasOwn(values, key)) {
        const value = values[key];
        if (
          !Number.isFinite(value) ||
          value < min ||
          value > max ||
          Math.abs((value - min) / step - Math.round((value - min) / step)) > 1e-6
        )
          throw Error('参数超出范围或步长不符：' + key);
        next[key] = value;
        n++;
      }
    if (!n) throw Error('未找到可用参数');
    fill(next);
  } catch (err) {
    alert('参数导入失败：' + err.message);
  } finally {
    e.target.value = '';
  }
};
function download(text, type, ext, suffix = '') {
  const url = URL.createObjectURL(new Blob([ext === 'csv' ? '\uFEFF' : '', text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `珠走玉盘-方案${sim.layout + 1}-灯序${sim.sequence + 1}-种子${sim.config.seed}${suffix}.${ext}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
$('save').onclick = () => download(JSON.stringify(sim.export()), 'application/json', 'json');
$('commands').onclick = () =>
  download(
    sim
      .replayRows()
      .map((r) => r.join(','))
      .join('\r\n'),
    'text/csv;charset=utf-8',
    'csv',
    '-控制回放200Hz',
  );
$('csv').onclick = () =>
  download([Columns, ...sim.trace].map((r) => r.join(',')).join('\r\n'), 'text/csv;charset=utf-8', 'csv');
for (const [key, p] of Object.entries(Profiles)) $('profile').add(new Option(p.name, key));
const custom = new Option('自定义参数', 'custom');
custom.disabled = true;
$('profile').add(custom);
$('profile').onchange = () => {
  const assembled = buildOptions.rig ? BuildSettings.check(buildOptions.rig.parts, true) : null;
  if (assembled) buildOptions.rig = assembled.rig;
  params = {
    ...Model,
    ...assembled?.values,
    headPhysics: 1,
    single: params.single,
    searchMode: params.searchMode,
    ...Profiles[$('profile').value].values,
  };
  reset();
};
$('draw').onclick = () => {
  if (countdownEnd) {
    reset();
    return;
  }
  if (mode === 'hil' && !Studio.ready()) return;
  const choose = (n) => Math.floor(Math.random() * n);
  $('layout').value = choose(2);
  $('sequence').value = choose(3) + (+$('sequence').value >= 3 ? 3 : 0);
  params.seed = 1 + choose(9999);
  reset();
  countdownEnd = performance.now() + 3000;
  $('draw').textContent = '取消发车';
  $('countdown').hidden = false;
  $('run').disabled = true;
};
const signal = {
  headV: [Columns.indexOf('head_min_5ms_V'), null, '前 5 ms 最低电压', '欠压线'],
  headA: [
    Columns.indexOf('head_current_A'),
    Columns.indexOf('head_peak_5ms_A'),
    '采样电流',
    '前 5 ms 峰值',
  ],
  headSoc: [Columns.indexOf('head_soc_pct'), null, '头部剩余电量'],
  drops: [Columns.indexOf('cpu_drops'), Columns.indexOf('tx_drops'), '处理忙', '发送忙'],
  temp: [Columns.indexOf('winding_left_C'), Columns.indexOf('winding_right_C'), '左电机', '右电机'],
  motorAmps: [Columns.indexOf('winding_left_A'), Columns.indexOf('winding_right_A'), '左电机', '右电机'],
  drop: [Columns.indexOf('supply_drop_V'), Columns.indexOf('polarization_V'), '总压降', '极化电压'],
  balance: [Columns.indexOf('right_load_pct'), null, '右轮载荷占比'],
  echo: [Columns.indexOf('probe_1_ratio'), null, '最强探头', '触发阈值'],
  hold: [Columns.indexOf('probe_hold_ms'), null, '最长连续触发', '所需时长'],
  speed: [4, 28, '实际纵速', '速度指令'],
  slip: [19, 20, '地面滑移', '内轮滑移'],
  load: [21, -1, '磁吸负荷', '负荷上限'],
  power: [23, null, '电流'],
  age: [25, null, '帧龄'],
  pwm: [43, 44, '左轮 PWM', '右轮 PWM'],
  enc: [32, 33, '左轮', '右轮'],
  gyro: [34, 45, '陀螺测量', '真实角速度'],
  pitch: [40, 46, '互补滤波', '内架俯仰'],
  roll: [41, 47, '互补滤波', '内架侧倾'],
  drift: [48, null, '积分航向误差'],
  odom: [49, 4, '编码推算', '实际纵速'],
};
function chart() {
  const canvas = $('plot'),
    c = canvas.getContext('2d'),
    W = canvas.width,
    H = canvas.height;
  const [a, b, one, two] = signal[$('signal').value],
    colors = ['#5be2c2', '#ffbd74'];
  const name = $('signal').value,
    detailed = [
      'echo',
      'hold',
      'motorAmps',
      'drop',
      'balance',
      'headV',
      'headA',
      'headSoc',
      'drops',
    ].includes(name);
  const rows = detailed ? [...sim.raw, DriveBoard.read(sim)] : sim.trace,
    values = rows.map((r) => {
      if (name === 'echo') return [Math.max(r[a - 30], r[a - 29], r[a - 28]), 1];
      if (name === 'hold') return [r[a - 30], sim.config.dwell];
      if (name === 'headV') return [r[a - 30], HeadUnit.brownoutV];
      if (detailed) return [r[a - 30], b === null ? null : r[b - 30]];
      return [a === 21 ? r[a] * 100 : r[a], b === -1 ? 100 : r[b]];
    });
  let min = name === 'headSoc' || name === 'headV' ? Infinity : 0,
    max = 0.1;
  for (const pair of values)
    for (const v of pair)
      if (Number.isFinite(v)) {
        min = Math.min(min, v);
        max = Math.max(max, v);
      }
  if (!Number.isFinite(min)) min = 0;
  if (name === 'headV' || name === 'headSoc') {
    const margin = Math.max(0.02, (max - min) * 0.1);
    min = Math.max(0, min - margin);
    max += margin;
  }
  const X = (t) => 76 + ((W - 106) * t) / Math.max(sim.time, 0.01),
    Y = (v) => H - 40 - ((H - 64) * (v - min)) / (max - min);
  c.clearRect(0, 0, W, H);
  c.font = '18px Consolas';
  c.fillStyle = '#a4bacb';
  c.textAlign = 'right';
  for (let i = 0; i <= 4; i++) {
    const v = min + ((max - min) * i) / 4;
    c.strokeStyle = '#213344';
    c.beginPath();
    c.moveTo(76, Y(v));
    c.lineTo(W - 30, Y(v));
    c.stroke();
    c.fillText(v.toFixed(2), 68, Y(v) + 5);
    const t = (sim.time * i) / 4;
    c.fillText(t.toFixed(1) + 's', X(t) + 22, H - 10);
  }
  for (const e of sim.events)
    if (['hit', 'miss'].includes(e.type)) {
      c.fillStyle = e.type === 'hit' ? '#58e5bf55' : '#ff7755';
      c.fillRect(X(e.time), 16, 2, H - 55);
    }
  $('series').replaceChildren();
  for (const [index, label] of [one, two].entries())
    if (label) {
      const el = document.createElement('b');
      el.style.color = colors[index];
      el.textContent = '━ ' + label;
      $('series').append(el);
      c.beginPath();
      c.strokeStyle = colors[index];
      c.lineWidth = 2;
      let start = true;
      values.forEach((v, i) => {
        if (v[index] == null) {
          start = true;
          return;
        }
        const x = X(detailed ? i * sim.config.dt : rows[i][0]),
          y = Y(v[index]);
        if (start) c.moveTo(x, y);
        else c.lineTo(x, y);
        start = false;
      });
      c.stroke();
    }
}
$('signal').onchange = chart;
$('review').onclick = () => {
  running(false);
  $('commands').disabled = sim.tick < 2;
  $('report').showModal();
  set(
    'reportName',
    `方案${sim.layout + 1} · ${sim.config.single ? '单灯' : '双灯'} · ${$('sequence').selectedOptions[0].text} · ${$('profile').selectedOptions[0].text} · ${[...new Set(sim.controllers.map((c) => ({ js: 'JS', c: 'C', manual: '手动', hil: '串口', code: '自编' })[c.id]))].join(' / ')} · 种子 ${sim.config.seed} · ${sim.terminal ? sim.phase : '未完赛'}`,
  );
  $('stats').replaceChildren();
  const summary = sim.summary();
  set(
    'searchStats',
    `${sim.controllers.some((c) => ['js', 'code'].includes(c.id)) ? Searches[sim.config.searchMode].name + ' · ' : ''}近原地转动 ${summary.spin_s.toFixed(3)} s · 原地转向指令 ${summary.pivotCommand_s.toFixed(3)} s · 倒车指令 ${summary.reverseCommand_s.toFixed(2)} s`,
  );
  for (const [title, val] of [
    ['用时', timestamp(sim.time)],
    ['灭灯 / 漏灯', `${sim.count} / ${sim.misses}`],
    ['峰值滑移', sim.peakSlip.toFixed(2) + ' m/s'],
    ['峰值磁吸负荷', Math.round(sim.peakLoad * 100) + '%'],
    ['累计滑移', sim.groundSlipTime.toFixed(2) + ' s'],
    ['动力电耗', (sim.energy / 3600).toFixed(3) + ' Wh'],
    ['峰值电流', sim.peakCurrent.toFixed(2) + ' A'],
    ['综合丢帧率', ((sim.dropped * 100) / sim.frames).toFixed(1) + '%'],
    ['最低端电压', sim.minVoltage.toFixed(2) + ' V'],
    ['估计绕组峰温', sim.peakTemp.toFixed(2) + ' °C'],
    ['左 / 右限流', sim.motors.map((m) => Math.round(1000 * m.limitTime)).join(' / ') + ' ms'],
    ['接触灯罩 / 腾空', `${sim.capTime.toFixed(2)} / ${sim.airtime.toFixed(3)} s`],
  ]) {
    const cell = document.createElement('div'),
      b = document.createElement('b');
    cell.textContent = title;
    b.textContent = val;
    cell.append(b);
    $('stats').append(cell);
  }
  for (const opt of $('signal').options) {
    if (opt.value.startsWith('head') || opt.value === 'drops') {
      opt.disabled = !sim.config.headPhysics;
      if (opt.disabled && opt.selected) $('signal').value = 'speed';
    }
  }
  const d = summary.meanDelay_ms;
  set(
    'headStats',
    sim.config.headPhysics
      ? `头部 ${summary.runningHead_g.toFixed(1)} g · 最低 ${summary.headMin_V.toFixed(2)} V · 峰值 ${summary.headPeak_A.toFixed(2)} A · 剩余 ${summary.headRemaining_pct.toFixed(2)}% · 头部 ${summary.headEnergyWh.toFixed(4)} Wh · 合计 ${summary.combinedEnergyWh.toFixed(4)} Wh\n处理占用 ${summary.cpuBusy_pct.toFixed(1)}% · 发送占用 ${summary.txBusy_pct.toFixed(1)}% · 接收 ${summary.receivedFrames} 帧 · ${d === null ? '暂无时延' : `平均 / 最长 ${d.toFixed(1)} / ${summary.maxDelay_ms.toFixed(1)} ms`}\n${dropText(summary)}`
      : '旧版对照 · 未启用头部硬件负载',
  );
  $('events').replaceChildren();
  for (const e of sim.events) {
    const row = document.createElement('div'),
      t = document.createElement('span');
    t.textContent = timestamp(e.time);
    if (!['hit', 'done', 'on'].includes(e.type)) row.className = 'bad';
    row.append(
      t,
      States[e.type] ||
        (e.type === 'on'
          ? `第 ${e.group} 组点亮 · ${e.ids.join('、')} 号`
          : `第 ${e.group} 组 · ${e.id} 号${e.type === 'hit' ? `熄灭 · 探头 ${e.probe}` : e.peakReturn < 1 ? '漏灯 · 回波不足' : '漏灯 · 保持不足'} · ${e.peakReturn.toFixed(2)}× / ${e.holdMs.toFixed(0)} ms`),
    );
    row.tabIndex = 0;
    row.setAttribute('role', 'button');
    row.title = '定位到此事件';
    row.onclick = () => Studio.seek(e.time);
    row.onkeydown = (ev) => {
      if (ev.key === 'Enter') row.click();
    };
    $('events').append(row);
  }
  if (!sim.events.length) set('events', '暂未触发信标');
  $('events').scrollTop = 0;
  Studio.rewind();
  chart();
};
function render() {
  scene.paint(sim, $('trail').checked);
  if (frameAt !== sim.tick) {
    renderFeed(sim);
    frameAt = sim.tick;
  }
  set('timer', timestamp(sim.time));
  set('hits', sim.count);
  set('group', `第 ${sim.group + 1} / ${sim.pairs.length} 组`);
  set(
    'active',
    sim.done ? '已全部熄灭' : sim.nextGroup !== null ? '等待下一组' : `亮灯：${sim.active.join('、')} 号`,
  );
  Array.from($('pairs').children).forEach((el, i) => {
    el.className = i < sim.group || sim.done ? 'past' : i === sim.group ? 'now' : '';
  });
  Studio.update();
  set('speed', sim.v.toFixed(2));
  set('dist', sim.distance.toFixed(2));
  set('yaw', ((sim.yaw * 180) / Math.PI).toFixed(1));
  set('angle', ((wrap(sim.headYaw - sim.yaw) * 180) / Math.PI).toFixed(1));
  set('state', !playing && sim.time && !sim.terminal ? '已暂停' : sim.phase);
  set('xy', `X ${sim.x.toFixed(2)}  Y ${sim.y.toFixed(2)} m`);
  set('link', sim.age === null ? '等待接收' : `帧龄 ${sim.age} ms`);
  for (const [key, value, warning] of [
    ['slip', sim.slip.toFixed(2), sim.slip > 0.12],
    ['load', Math.round(sim.headLoad * 100), sim.headLoad > 0.8],
    ['volt', sim.voltage.toFixed(2)],
    ['amps', sim.current.toFixed(2)],
    ['lost', sim.dropped],
    ['miss', sim.misses, sim.misses > 0],
  ]) {
    set(key, value);
    $(key).classList.toggle('warn', Boolean(warning));
  }
  if (sim.terminal) {
    $('result').hidden = false;
    set('result', `${sim.codeError || sim.phase} · ${sim.count} 灯 · ${timestamp(sim.time)}`);
  }
  dirty = false;
}
function animate(now) {
  if (countdownEnd) {
    const left = Math.min(3, Math.ceil((countdownEnd - now) / 1000));
    if (left <= 0) running(true);
    else
      $('countdown').innerHTML =
        `方案 ${sim.layout + 1} · ${$('sequence').selectedOptions[0].text}<b>${left}</b>随机种子 ${sim.config.seed}`;
  }
  if (playing && mode === 'hil') {
    Studio.pump(now);
  } else if (playing) {
    debt += clamp((now - lastTime) / 1000, 0, 0.2) * Number($('rate').value);
    lastTime = now;
    const manual =
      mode === 'manual' ? [+keys.has('w') - keys.has('s'), +keys.has('d') - keys.has('a')] : null;
    while (debt >= params.dt) {
      sim.step(manual);
      debt -= params.dt;
      if (sim.terminal) {
        running(false);
        break;
      }
    }
    dirty = true;
  }
  if (dirty || scene.dirty) render();
  requestAnimationFrame(animate);
}
function boot() {
  reset();
  requestAnimationFrame(animate);
}
