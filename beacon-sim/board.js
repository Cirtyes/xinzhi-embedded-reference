'use strict';
// Sensor board: one synchronized sample at the start of each 5 ms control period.
// Distances come from cumulative encoder counts (fractional ticks are not lost).
const DriveBoard = (() => {
  const defaults = {
    cpr: 2048,
    gyroBias: 0.25,
    gyroNoise: 0.45,
    accNoise: 0.08,
    kp: 6,
    ki: 14,
    kd: 0.004,
    yawK: 0.18,
    pwmBits: 10,
    deadband: 1.5,
  };
  const columns = [
    'enc_l',
    'enc_r',
    'enc_l_m_s',
    'enc_r_m_s',
    'gyro_yaw_deg_s',
    'gyro_pitch_deg_s',
    'gyro_roll_deg_s',
    'acc_forward_m_s2',
    'acc_right_m_s2',
    'acc_up_m_s2',
    'est_pitch_deg',
    'est_roll_deg',
    'est_yaw_deg',
    'pwm_l',
    'pwm_r',
    'yaw_rate_deg_s',
    'pitch_deg',
    'roll_deg',
    'imu_yaw_err_deg',
    'odom_m_s',
    'winding_left_A',
    'winding_right_A',
    'winding_left_C',
    'winding_right_C',
    'used_mAh',
    'polarization_V',
    'right_load_pct',
    'probe_1_ratio',
    'probe_2_ratio',
    'probe_3_ratio',
    'probe_hold_ms',
    'probe_lamp',
    'supply_drop_V',
    'head_voltage_V',
    'head_current_A',
    'head_soc_pct',
    'head_energy_J',
    'cpu_drops',
    'tx_drops',
    'radio_drops',
    'out_of_order',
    'head_min_5ms_V',
    'head_peak_5ms_A',
  ];
  const DEG = 180 / Math.PI,
    clip = (x, m) => Math.max(-m, Math.min(m, x));
  function init(s) {
    const p = s.config;
    let seed = (p.seed ^ 0x3243f6a8) >>> 0;
    const uniform = () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const noise = () => (uniform() + uniform() + uniform() - 1.5) * 2;
    const wheel = () => ({ ticks: 0, v: 0, prev: 0, i: 0, d: 0, pwm: 0 });
    s.board = {
      left: wheel(),
      right: wheel(),
      noise,
      travel: 0,
      pitch: 0,
      roll: 0,
      yaw: p.heading,
      ratio: Math.sqrt((p.radius - 0.003) ** 2 - (p.track / 2) ** 2) / p.radius,
    };
    sample(s);
  }
  function sample(s) {
    const b = s.board,
      p = s.config,
      dt = p.dt;
    const metres = (2 * Math.PI * p.wheel) / p.cpr;
    const enc = (w, angle) => {
      const ticks = Math.round((angle * p.cpr) / (2 * Math.PI));
      w.v = ((ticks - w.ticks) * metres) / dt;
      w.ticks = ticks;
    };
    enc(b.left, s.wheelAngles[0]);
    enc(b.right, s.wheelAngles[1]);
    b.travel = (b.left.v + b.right.v) * 0.5 * dt;
    const gyro = (rate) => Math.round(100 * clip(rate * DEG + b.noise() * p.gyroNoise, 2000)) / 100;
    b.gz = gyro(s.omega) + p.gyroBias;
    b.gp = gyro(s.pitchRate);
    b.gr = gyro(s.rollRate);
    const x = s.ax * Math.cos(s.yaw) - s.ay * Math.sin(s.yaw),
      y = s.ax * Math.sin(s.yaw) + s.ay * Math.cos(s.yaw),
      z = 9.81 + s.az;

    // Rz(-yaw) Rx(pitch) Ry(roll) is the carriage attitude in the viewer.
    const vert = z * Math.cos(s.pitch) - y * Math.sin(s.pitch);
    const accel = (v) => Math.round(1000 * clip(v + b.noise() * p.accNoise, 78.48)) / 1000;
    b.af = accel(y * Math.cos(s.pitch) + z * Math.sin(s.pitch));
    b.ar = accel(x * Math.cos(s.roll) - vert * Math.sin(s.roll));
    b.au = accel(x * Math.sin(s.roll) + vert * Math.cos(s.roll));
    const k = dt / (0.45 + dt);
    b.pitch = (1 - k) * (b.pitch + b.gp * dt) + k * DEG * Math.atan2(b.af, Math.hypot(b.ar, b.au));
    b.roll = (1 - k) * (b.roll + b.gr * dt) - k * DEG * Math.atan2(b.ar, b.au);
    if (s.board.started) b.yaw = ((b.yaw + b.gz * dt + 540) % 360) - 180;
    b.started = true;
  }
  function command(s, v, w) {
    const p = s.config,
      b = s.board,
      dt = p.dt;
    if (s.pwmOverride) {
      const levels = (1 << p.pwmBits) - 1;
      for (const [i, m] of [b.left, b.right].entries()) {
        m.i = m.d = 0;
        m.prev = m.v;
        m.pwm = Math.round(clip(s.pwmOverride[i], 1) * levels) / levels;
        if (Math.abs(m.pwm) < p.deadband * 0.01) m.pwm = 0;
      }
      return;
    }
    const idle = v === 0 && w === 0;
    const angular = idle ? 0 : w + p.yawK * (w - b.gz / DEG);
    function pid(m, goal) {
      const err = goal - m.v;
      m.d += 0.3 * ((m.v - m.prev) / dt - m.d);
      m.prev = m.v;
      const ff = (goal * p.ke) / p.wheel;
      const u = ff + p.kp * err - p.kd * m.d;
      if (idle) m.i = 0;
      else if (Math.abs(u + m.i) < s.voltage || err * (u + m.i) < 0) m.i = clip(m.i + p.ki * dt * err, 1.4);
      const levels = (1 << p.pwmBits) - 1;
      m.pwm = Math.round(clip((u + m.i) / s.voltage, 1) * levels) / levels;
      if (Math.abs(m.pwm) < p.deadband * 0.01) m.pwm = 0;
    }
    pid(b.left, v * b.ratio + angular * p.track * 0.5);
    pid(b.right, v * b.ratio - angular * p.track * 0.5);
  }
  function read(s) {
    const b = s.board;
    return [
      b.left.ticks,
      b.right.ticks,
      b.left.v,
      b.right.v,
      b.gz,
      b.gp,
      b.gr,
      b.af,
      b.ar,
      b.au,
      b.pitch,
      b.roll,
      b.yaw,
      b.left.pwm,
      b.right.pwm,
      s.omega * DEG,
      s.pitch * DEG,
      s.roll * DEG,
      ((b.yaw - s.yaw * DEG + 540) % 360) - 180,
      b.travel / (s.config.dt * b.ratio),
      s.motors[0].amps,
      s.motors[1].amps,
      s.motors[0].temperature,
      s.motors[1].temperature,
      s.usedMah,
      s.polarization,
      100 * s.rightShare,
      ...s.probe,
      s.holdMs,
      s.probeId,
      s.config.voltage - s.voltage,
      s.config.headPhysics ? s.headCell.voltage : null,
      s.config.headPhysics ? s.headCell.current : null,
      s.config.headPhysics ? 100 * s.headCell.soc : null,
      s.headCell.energy,
      s.headCell.cpuDrops,
      s.headCell.txDrops,
      s.headCell.radioDrops,
      s.headCell.outOfOrder,
      s.config.headPhysics ? s.headCell.windowMinV : null,
      s.config.headPhysics ? s.headCell.windowPeakA : null,
    ];
  }
  return { defaults, columns, init, sample, command, read };
})();
if (typeof module !== 'undefined') module.exports = DriveBoard;
