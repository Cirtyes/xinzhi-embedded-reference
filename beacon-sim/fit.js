'use strict';
const FitTool = (() => {
  const plant = typeof module === 'undefined' ? Plant : require('./plant');
  const { Simulation: Run, Field: arena } =
    typeof module === 'undefined' ? { Simulation, Field } : require('./engine');
  const metrics = ['speed_m_s', 'yaw_rad', 'voltage_V', 'current_A', 'x_m', 'y_m'];
  const variables = {
    rolling: [0.003, 0.05, 0.001],
    trim: [-12, 12, 0.5],
    friction: [0.05, 1, 0.01],
    batteryR: [0.02, 0.5, 0.01],
    ke: [0.05, 0.25, 0.005],
  };
  function parse(text) {
    const [header, ...body] = text.trim().split(/\r?\n/);
    const names = header.split(',').map((x) => x.trim());
    const observed = metrics.filter((k) => names.includes(k));
    if (!observed.length || !['t_s', 'command_m_s', 'command_rad_s'].every((k) => names.includes(k)))
      throw Error('缺少时间、指令或观测列，见 README');
    const extra = names.includes('direct_pwm') ? ['direct_pwm', 'duty_l', 'duty_r'] : [];
    let prev = -1;
    const rows = body.map((line, i) => {
      const parts = line.split(',');
      const values = {};
      for (const key of ['t_s', 'command_m_s', 'command_rad_s', ...observed, ...extra]) {
        const val = parts[names.indexOf(key)]?.trim();
        if (!val || !Number.isFinite(+val)) throw Error(`第 ${i + 2} 行 ${key} 不是数值`);
        values[key] = +val;
      }
      if (
        (i === 0 && values.t_s !== 0) ||
        values.t_s <= prev ||
        values.t_s > 300 ||
        Math.abs(values.t_s * 200 - Math.round(values.t_s * 200)) > 1e-6
      )
        throw Error('时间须从 0 开始、严格递增、步长为 5 ms 的整数倍且不超过 300 s');
      if (
        extra.length &&
        (![0, 1].includes(values.direct_pwm) || Math.abs(values.duty_l) > 1 || Math.abs(values.duty_r) > 1)
      )
        throw Error('PWM 指令范围错误');
      prev = values.t_s;
      return values;
    });
    if (rows.length < 3) throw Error('至少需要三行采样');
    return { rows, observed };
  }
  function replay(log, config = {}, layout = 0) {
    const s = new Run(layout, 0, config),
      { rows, observed } = log;
    const errors = Object.fromEntries(observed.map((k) => [k, 0]));
    const scales = { speed_m_s: 0.1, yaw_rad: 0.15, voltage_V: 0.2, current_A: 0.4, x_m: 0.15, y_m: 0.15 };
    let tick = 0;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i],
        cmd = rows[i - 1];
      while (tick < Math.round(row.t_s * 200)) {
        s.pwmOverride = cmd.direct_pwm ? [cmd.duty_l, cmd.duty_r] : null;
        plant.advance(s, cmd.command_m_s, cmd.command_rad_s, arena);
        tick++;
      }
      const model = {
        speed_m_s: s.v,
        yaw_rad: s.yaw,
        voltage_V: s.voltage,
        current_A: s.current,
        x_m: s.x,
        y_m: s.y,
      };
      for (const k of observed) {
        const d = row[k] - model[k];
        errors[k] += (k === 'yaw_rad' ? Math.atan2(Math.sin(d), Math.cos(d)) : d) ** 2;
      }
    }
    let score = 0;
    for (const k of observed) {
      errors[k] = Math.sqrt(errors[k] / rows.length);
      score += (errors[k] / scales[k]) ** 2;
    }
    return { rmse: errors, score: Math.sqrt(score / observed.length) };
  }
  function* trials(log, config, layout, keys, initial) {
    const best = { ...config };
    let result = initial ?? replay(log, best, layout);
    for (const step of [8, 4, 2, 1])
      for (const key of keys) {
        if (!Object.hasOwn(variables, key)) throw Error(`不支持拟合 ${key}`);
        const [lo, hi, unit] = variables[key],
          start = best[key];
        for (const sign of [-1, 1]) {
          const trial = Number((start + sign * step * unit).toFixed(5));
          if (trial < lo || trial > hi) continue;
          yield key;
          const alt = replay(log, { ...best, [key]: trial }, layout);
          if (alt.score < result.score - 1e-9) {
            best[key] = trial;
            result = alt;
          }
        }
      }
    return { config: best, after: result };
  }
  function fit(...args) {
    const it = trials(...args);
    let r = it.next();
    while (!r.done) r = it.next();
    return r.value;
  }
  return { parse, replay, fit, trials };
})();
if (typeof module !== 'undefined') module.exports = FitTool;
