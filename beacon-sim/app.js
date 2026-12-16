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
const buildOptions = {};
let scene;
try {
  scene = buildScene($('viewport'), $('markers'));
} catch (e) {
  $('markers').replaceChildren();
  scene = Display.flat($('viewport'));
}
const ctx = $('camera').getContext('2d'),
  frame = ctx.createImageData(320, 180);
function renderFeed(s) {
  const pixels = frame.data;
  for (let i = 0; i < s.pixels.length; i++) {
    const shade = s.pixels[i];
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
  for (const { u, v, area } of s.spots) {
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
  set('spotcount', `IR  ·  ${s.spots.length} 个光斑${s.terminal ? ' · 末帧' : ''}`);
}
let countdownEnd = 0,
  sim,
  playing = false,
  mode = 'js',
  view = 'orbit',
  params = { ...Model },
  dirty = true,
  lastTime = 0,
  debt = 0,
  frameAt = -1;
const keys = new Set();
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
  set('buildBtn', sim.rig ? '装配台 ✓' : '装配台');
  debt = 0;
  frameAt = -1;
  running(false);
  $('result').hidden = true;
  $('pairs').replaceChildren(
    ...sim.pairs.map((v, i) => {
      const el = document.createElement('span');
      el.textContent = v;
      el.title = `第 ${i + 1} 组：${v[0]} 号和 ${v[1]} 号`;
      return el;
    }),
  );
  set('total', sim.pairs.length * 2);
}
function toggle() {
  if (mode === 'hil' && !Studio.ready()) return;
  if (sim.terminal) reset();
  running(!playing);
}
$('run').onclick = toggle;
$('resetBtn').onclick = reset;
$('layout').onchange = $('sequence').onchange = reset;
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
  set('hint', next === 'top' || next === 'follow' ? '滚轮缩放' : '拖动旋转 · 滚轮缩放');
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
  for (const [key, label, min, max, step, unit] of items) {
    const wrap = document.createElement('label');
    wrap.textContent = label;
    const input = document.createElement('input'),
      out = document.createElement('output');
    Object.assign(input, { id: 'param-' + key, type: 'range', min, max, step });
    input.oninput = () => (out.textContent = input.value + unit);
    wrap.append(out, input);
    $('sliders').append(wrap);
  }
}
function fill(values) {
  for (const [key] of settings) {
    const el = $('param-' + key);
    el.value = values[key];
    el.oninput();
  }
}
$('tune').onclick = () => {
  running(false);
  fill(params);
  $('params').returnValue = '';
  $('params').showModal();
};
$('defaults').onclick = () => fill(Model);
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
  buildOptions.rig = undefined;
  params = { ...Model, ...Profiles[$('profile').value].values };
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
  const rows = sim.trace,
    values = rows.map((r) => [a === 21 ? r[a] * 100 : r[a], b === -1 ? 100 : r[b]]);
  const min = Math.min(0, ...values.flat().filter(Number.isFinite)),
    max = Math.max(0.1, ...values.flat().filter(Number.isFinite));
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
        const x = X(rows[i][0]),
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
    `方案${sim.layout + 1} · ${$('sequence').selectedOptions[0].text} · ${$('profile').selectedOptions[0].text} · ${[...new Set(sim.controllers.map((c) => ({ js: 'JS', c: 'C', manual: '手动', hil: '串口', code: '自编' })[c.id]))].join(' / ')} · 种子 ${sim.config.seed} · ${sim.terminal ? sim.phase : '未完赛'}`,
  );
  $('stats').replaceChildren();
  for (const [title, val] of [
    ['用时', timestamp(sim.time)],
    ['灭灯 / 漏灯', `${sim.count} / ${sim.misses}`],
    ['峰值滑移', sim.peakSlip.toFixed(2) + ' m/s'],
    ['峰值磁吸负荷', Math.round(sim.peakLoad * 100) + '%'],
    ['累计滑移', sim.groundSlipTime.toFixed(2) + ' s'],
    ['耗电量', (sim.energy / 3600).toFixed(3) + ' Wh'],
    ['峰值电流', sim.peakCurrent.toFixed(2) + ' A'],
    ['实际丢包率', ((sim.dropped * 100) / sim.frames).toFixed(1) + '%'],
  ]) {
    const cell = document.createElement('div'),
      b = document.createElement('b');
    cell.textContent = title;
    b.textContent = val;
    cell.append(b);
    $('stats').append(cell);
  }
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
          : `第 ${e.group} 组 · ${e.id} 号${e.type === 'hit' ? '熄灭' : '经过未触发'}`),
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
