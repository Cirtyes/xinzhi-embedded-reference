'use strict';
const FitTool = (() => {
  const plant = typeof module === 'undefined' ? Plant : require('./plant');
  const { Simulation: Run, Field: arena } =
    typeof module === 'undefined' ? { Simulation, Field } : require('./engine');
  const scales = {
    speed_m_s: 0.1,
    yaw_rad: 0.15,
    voltage_V: 0.2,
    current_A: 0.4,
    x_m: 0.15,
    y_m: 0.15,
    enc_l_m_s: 0.1,
    enc_r_m_s: 0.1,
    gyro_yaw_deg_s: 5,
    winding_left_A: 0.4,
    winding_right_A: 0.4,
    winding_left_C: 3,
    winding_right_C: 3,
  };
  const variables = {
    rolling: [0.003, 0.05, 0.001],
    trim: [-12, 12, 0.5],
    friction: [0.05, 1, 0.01],
    batteryR: [0.02, 0.5, 0.01],
    ke: [0.05, 0.25, 0.005],
    resistance: [0.5, 5, 0.05],
    polarizationR: [0, 0.4, 0.005],
    gyroBias: [-4, 4, 0.05],
  };
  function parse(text, align = false) {
    const [header, ...body] = text.trim().split(/\r?\n/);
    const names = header.split(',').map((x) => x.trim());
    if (new Set(names).size !== names.length || (names.includes('t_s') && names.includes('t_ms')))
      throw Error('表头重复或包含两种时间列');
    const observed = Object.keys(scales).filter((k) => names.includes(k));
    const timeKey = align && names.includes('t_ms') ? 't_ms' : 't_s';
    if (!observed.length || ![timeKey, 'command_m_s', 'command_rad_s'].every((k) => names.includes(k)))
      throw Error('缺少时间、指令或观测列，见 README');
    const extra = names.includes('direct_pwm') ? ['direct_pwm', 'duty_l', 'duty_r'] : [];
    let prev = -1,
      origin = 0,
      maxShiftMs = 0;
    const rows = body.map((line, i) => {
      const parts = line.split(',');
      const values = {};
      for (const key of [timeKey, 'command_m_s', 'command_rad_s', ...observed, ...extra]) {
        const val = parts[names.indexOf(key)]?.trim();
        if (!val || !Number.isFinite(+val)) throw Error(`第 ${i + 2} 行 ${key} 不是数值`);
        values[key] = +val;
      }
      if (align) {
        if (i === 0) origin = values[timeKey];
        const elapsed = (values[timeKey] - origin) / (timeKey === 't_ms' ? 1000 : 1);
        values.t_s = Math.round(elapsed * 200) / 200;
        maxShiftMs = Math.max(maxShiftMs, Math.abs(elapsed - values.t_s) * 1000);
        if (values.t_s <= prev)
          throw Error(`第 ${i + 2} 行时间倒序或对齐后重合，请先重采样到 200 Hz 或更低`);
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
    return { rows, observed, maxShiftMs };
  }
  function replay(log, config = {}, layout = 0) {
    const s = new Run(layout, 0, config),
      { rows, observed } = log;
    const errors = Object.fromEntries(observed.map((k) => [k, 0]));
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
        enc_l_m_s: s.board.left.v,
        enc_r_m_s: s.board.right.v,
        gyro_yaw_deg_s: s.board.gz,
        winding_left_A: s.motors[0].amps,
        winding_right_A: s.motors[1].amps,
        winding_left_C: s.motors[0].temperature,
        winding_right_C: s.motors[1].temperature,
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
