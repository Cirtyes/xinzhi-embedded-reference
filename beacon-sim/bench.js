'use strict';
// Kinematic jig: sweep the mounted probe pattern without running a navigation controller.
const Crossing = (() => {
  const plant = typeof module === 'undefined' ? Plant : require('./plant');
  const engine = typeof module === 'undefined' ? { Field, probeReturn } : require('./engine');
  function sweep(s, offsetMM, speed, heading, reflectPct) {
    if (![offsetMM, speed, heading, reflectPct].every(Number.isFinite) || speed < 0.1 || speed > 2.5)
      throw Error('无效的台架输入');
    const p = s.config,
      a = (heading * Math.PI) / 180,
      sn = Math.sin(a),
      cs = Math.cos(a),
      b = offsetMM / 1000;
    const jig = { config: p, lamps: [[0, 0]], vx: sn * speed, vy: cs * speed };
    const rows = [],
      dwell = [0, 0, 0],
      peak = [0, 0, 0],
      maxHold = [0, 0, 0];
    let hit = null,
      approach = false;
    // Symmetric samples centred on the closest point, keeping the same 5 ms clock as the referee.
    const steps = Math.ceil(0.24 / (speed * p.dt));
    for (let n = -steps; n <= steps; n++) {
      const d = n * speed * p.dt;
      jig.x = b * cs + d * sn;
      jig.y = -b * sn + d * cs;
      if (Math.hypot(d, b) < 0.2) approach = true;
      if (Math.hypot(d, b) > 0.24) approach = false;
      const lift = plant.support(jig, engine.Field)[0];
      const signals = s.holes.map(([x, y, reach, z], i) => {
        const v = !approach
          ? 0
          : engine.probeReturn(x - jig.x, y - jig.y, p.radius + lift, p.radius, reach, reflectPct / 100, z);
        peak[i] = Math.max(peak[i], v);
        dwell[i] = v >= 1 ? dwell[i] + 1 : 0;
        const ms = dwell[i] * p.dt * 1000;
        maxHold[i] = Math.max(maxHold[i], ms);
        if (!hit && ms >= p.dwell) hit = { index: rows.length, probe: i + 1, d };
        return v;
      });
      rows.push([n * p.dt, d, jig.x, jig.y, lift, ...signals, ...dwell.map((x) => x * p.dt * 1000)]);
    }
    return { hit, peak, maxHold, rows };
  }
  return { sweep };
})();
if (typeof module !== 'undefined') module.exports = Crossing;
else
  (() => {
    const colors = ['#58e5bf', '#ffbd74', '#85baff'];
    const knobs = ['passOffset', 'passSpeed', 'passYaw', 'passEcho'];
    let sample, run;
    function paint() {
      const values = knobs.map((key, i) => {
        const control = $(key);
        control.previousElementSibling.textContent = control.value + [' mm', ' m/s', '°', ' %'][i];
        return +control.value;
      });
      sample = Crossing.sweep(sim, ...values);
      const { rows, hit, maxHold, peak } = sample;
      set(
        'probeSetup',
        `球径 ${Math.round(sim.config.radius * 2000)} mm · 连续 ${sim.config.dwell} ms · 200 Hz`,
      );
      const message = hit
        ? `触发 · ${hit.probe} 号探头 · 纵向位置 ${Math.round(hit.d * 1000)} mm`
        : Math.max(...peak) < 1
          ? '漏灯 · 回波没有达到阈值'
          : '漏灯 · 同一探头的连续时间不足';
      set(
        'passVerdict',
        message +
          `\n最长连续 ${maxHold.map((n) => Math.round(n)).join(' / ')} ms　峰值 ${peak.map((n) => n.toFixed(2)).join(' / ')} ×`,
      );
      $('passVerdict').classList.toggle('failed', !hit);
      $('passApply').disabled = sim.config.reflectPct === values[3];
      const c = $('passPlan').getContext('2d');
      c.clearRect(0, 0, 480, 480);
      const disk = (x, y, r, fill, stroke) => {
        c.beginPath();
        c.arc(240 + x * 955, 240 - y * 955, r * 955, 0, 2 * Math.PI);
        if (fill) {
          c.fillStyle = fill;
          c.fill();
        }
        if (stroke) {
          c.strokeStyle = stroke;
          c.lineWidth = 3;
          c.stroke();
        }
      };
      disk(0, 0, Field.lamp.radius, '#21384f', '#6d91ac');
      const r = rows[hit?.index ?? Math.floor(rows.length / 2)];
      disk(r[2], r[3], sim.config.radius, '#52e3bd18', '#58e5bf88');
      c.strokeStyle = '#dbeaff';
      c.lineWidth = 3;
      c.beginPath();
      for (const row of [rows[0], rows.at(-1)]) c.lineTo(240 + row[2] * 955, 240 - row[3] * 955);
      c.stroke();
      const dir = (values[2] * Math.PI) / 180;
      c.save();
      c.translate(240 + r[2] * 955, 240 - r[3] * 955);
      c.rotate(dir);
      c.beginPath();
      c.moveTo(0, -17);
      c.lineTo(11, 10);
      c.lineTo(-11, 10);
      c.closePath();
      c.fillStyle = 'white';
      c.fill();
      c.restore();
      sim.holes.forEach(([x, y], i) => disk(x, y, Field.lamp.holeRadius, colors[i], null));
      c.font = '22px Segoe UI';
      c.fillStyle = '#b0c6d9';
      c.fillText('俯视 · ' + (hit ? '触发时刻' : '最近时刻'), 18, 35);
      const plot = $('passPlot').getContext('2d');
      plot.clearRect(0, 0, 820, 480);
      const hi = Math.max(2, Math.ceil(Math.max(...peak) * 1.08));
      const X = (t) => 427 + t * 1450,
        Y = (v) => 400 - (v / hi) * 350;
      plot.font = '23px Segoe UI';
      plot.lineWidth = 2;
      for (const x of [-200, -100, 0, 100, 200]) {
        plot.strokeStyle = '#304158';
        plot.beginPath();
        plot.moveTo(X(x / 1000), 38);
        plot.lineTo(X(x / 1000), 400);
        plot.stroke();
        plot.fillStyle = '#bbcddd';
        plot.fillText(`${x}`, X(x / 1000) - 18, 430);
      }
      plot.fillText('纵向位置 / mm', 348, 465);
      for (const t of hi > 11 ? [1, Math.round(hi / 2), hi] : [0, 1, hi]) {
        plot.strokeStyle = t === 1 ? '#ed947f' : '#43556d';
        plot.setLineDash(t === 1 ? [9, 8] : []);
        plot.beginPath();
        plot.moveTo(67, Y(t));
        plot.lineTo(785, Y(t));
        plot.stroke();
        plot.fillText(`${t}×`, 12, Y(t) + 6);
      }
      plot.lineWidth = 4;
      plot.setLineDash([]);
      for (const [i, color] of colors.entries()) {
        plot.beginPath();
        plot.strokeStyle = color;
        for (const row of rows) plot.lineTo(X(row[1]), Y(row[i + 5]));
        plot.stroke();
      }
      if (hit) {
        plot.fillStyle = '#f4fcff';
        plot.fillRect(X(hit.d) - 1.5, 36, 3, 363);
        plot.fillText('触发', X(hit.d) - 20, 28);
      }
    }
    function restore() {
      run = sim;
      $('passEcho').value = sim.config.reflectPct;
      $('passYaw').value = $('passOffset').value = 0;
      $('passSpeed').value = Math.min(0.52, sim.config.speed);
      paint();
    }
    $('probeKnobs').oninput = paint;
    $('passReset').onclick = restore;
    $('passCsv').onclick = () =>
      download(
        [
          't_relative_s,along_m,x_m,y_m,lift_m,signal_1,signal_2,signal_3,hold_1_ms,hold_2_ms,hold_3_ms',
          ...sample.rows.map((row) => row.join(',')),
        ].join('\r\n'),
        'text/csv',
        'csv',
        '-越灯扫测',
      );
    $('passApply').onclick = () => {
      if (sim.time && !confirm('应用相对回波将复位主场，是否继续？')) return;
      params.reflectPct = +$('passEcho').value;
      $('profile').value = 'custom';
      $('studio').close();
      reset();
    };
    $('studioBtn').addEventListener('click', () => {
      if (run !== sim) restore();
    });
  })();
