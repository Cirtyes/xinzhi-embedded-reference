'use strict';
// Reduced-order plant. World X right, Y away, +yaw clockwise. All computations SI.
// ux/uy = (omega_shell_y, -omega_shell_x)*R; these are NOT chassis velocity.
const Plant = (() => {
  const board = typeof module === 'undefined' ? DriveBoard : require('./board');
  const head = typeof module === 'undefined' ? HeadUnit : require('./headunit');
  const g = 9.81,
    limit = (x, b) => Math.max(-b, Math.min(b, x));
  const defaults = {
    ...head.defaults,
    capacity: 1500,
    polarizationR: 0.055,
    recovery: 1.8,
    cutoffPct: 78,
    inductance: 0.65,
    ambient: 25,
    heatCapacity: 12,
    cooling: 0.24,
    cgRight: 0,
    capFriction: 0.38,
  };
  function winding(p) {
    return { amps: 0, temperature: p.ambient, limitTime: 0, heat: 0, bus: 0, force: 0 };
  }
  function init(s) {
    for (const k of [
      'vx',
      'vy',
      'ux',
      'uy',
      'vz',
      'pitch',
      'pitchRate',
      'roll',
      'rollRate',
      'headLoad',
      'overload',
      'slip',
      'tireSlip',
      'current',
      'energy',
      'peakSlip',
      'peakLoad',
      'peakCurrent',
      'groundSlipTime',
      'airtime',
      'rotX',
      'rotY',
      'ax',
      'ay',
      'az',
      'headRate',
    ])
      s[k] = 0;
    s.voltage = s.config.voltage;
    s.minVoltage = s.voltage;
    s.motors = [winding(s.config), winding(s.config)];
    s.peakTemp = s.config.ambient;
    s.polarization = s.usedMah = s.undervoltage = s.peakSag = 0;
    s.cutoff = false;
    s.rightShare = 0.5 + limit((s.config.cgRight * 0.001) / s.config.track, 0.5);
    s.capTime = 0;
    s.shellQ = [0, 0, 0, 1];
    s.detached = false;
    head.init(s);
    board.init(s);
  }
  // Find the point on a parabolic cap supporting a sphere. The contact point
  // is on the radial line joining their centres. Flat ground can also support it.
  function support(s, field) {
    const { height: H, radius: A } = field.lamp,
      R = s.config.radius,
      k = (2 * H) / (A * A);
    for (const [cx, cy] of s.lamps) {
      const x = s.x - cx,
        y = s.y - cy,
        d2 = x * x + y * y;
      if (d2 > (A + R * k * A) ** 2) continue;
      const d = Math.sqrt(d2);
      let q = d / (1 + k * R);
      for (let i = 0; i < 3; i++) q = d / (1 + (k * R) / Math.sqrt(1 + (k * q) ** 2));
      if (q > A) continue;
      const h = H - 0.5 * k * q * q + Math.sqrt(R * R - (d - q) ** 2) - R;
      if (h > 0) {
        const m = (k * q) / (d || 1);
        // Vertical curvature of the sphere-centre path in the radial and transverse directions.
        const radial = k / (1 + (k * R) / (1 + (k * q) ** 2) ** 1.5);
        const vr = d ? (s.vx * x + s.vy * y) / d : 0;
        const drop = radial * vr ** 2 + (d ? m : radial) * (s.vx ** 2 + s.vy ** 2 - vr ** 2);
        return [h, x * m, y * m, drop];
      }
    }
    return [0, 0, 0];
  }
  // Average PWM voltage, non-regenerative bridge. Exact RL response at constant shaft speed
  // within this substep. Integrate current and copper loss up to the current-limit crossing.
  function motor(m, v, duty, p, voltage, dt) {
    const R = p.resistance * (1 + 0.00393 * (m.temperature - 25));
    const emf = (p.ke * v) / p.wheel,
      u = limit(duty, 1);
    const target = (voltage * u - emf) / R;
    const i0 = m.amps,
      delta = i0 - target,
      tau = (p.inductance * 0.001) / R;
    let active = dt;
    if (Math.abs(target) > p.ampLimit) {
      const bound = Math.sign(target) * p.ampLimit;
      active = Math.max(0, Math.min(dt, -tau * Math.log((bound - target) / delta)));
    }
    const capped = dt - active;
    const rise = -Math.expm1(-active / tau);
    m.amps = capped ? Math.sign(target) * p.ampLimit : i0 - delta * rise;
    const integral = target * active + delta * tau * rise;
    const square = target * target * active + tau * rise * delta * (2 * target + delta * (1 - rise / 2));
    const joules = R * Math.max(0, square + capped * m.amps ** 2);
    m.heat += joules;
    m.temperature += (joules - dt * p.cooling * (m.temperature - p.ambient)) / p.heatCapacity;
    m.limitTime += capped;
    const hold = limit((emf + R * m.amps) / voltage, 1);
    m.bus = Math.max(0, integral * u + capped * hold * m.amps) / dt;
    m.force = (((integral + capped * m.amps) / dt) * p.ke * 0.84) / p.wheel;
  }
  function supply(s, dt) {
    const p = s.config,
      [l, r] = s.motors;
    s.current = 0.22 + l.bus + r.bus;
    s.usedMah += (s.current * dt) / 3.6;
    s.polarization += (p.polarizationR * s.current - s.polarization) * -Math.expm1(-dt / p.recovery);
    // Local approximation, not a measured cell discharge curve. capacity = remaining usable mAh.
    const open = p.voltage * (1 - 0.2 * Math.min(1, s.usedMah / p.capacity));
    const sag = p.batteryR * s.current + s.polarization;
    s.voltage = Math.max(0.01, open - sag);
    s.peakSag = Math.max(s.peakSag, sag);
    s.minVoltage = Math.min(s.minVoltage, s.voltage);
    s.peakTemp = Math.max(s.peakTemp, l.temperature, r.temperature);
    s.undervoltage = s.voltage < (p.voltage * p.cutoffPct) / 100 ? s.undervoltage + dt : 0;
    if (s.undervoltage >= 0.05 || s.usedMah >= p.capacity) s.cutoff = true;
    s.energy += s.voltage * s.current * dt;
  }
  function advance(s, speed, turn, field) {
    const p = s.config,
      R = p.radius,
      hw = s.hardware,
      M = hw.totalKg,
      half = p.track / 2;
    const innerR = Math.sqrt((R - 0.003) ** 2 - half ** 2),
      ratio = innerR / R;
    const shellEquiv = (2 / 3) * p.shellMass,
      cart = p.mass - p.shellMass - p.headMass;
    const Icart = cart * (p.cg ** 2 + 0.003),
      Iyaw = cart * 0.0058;
    board.command(s, speed, turn);
    const dt = p.dt / 5;
    // Report extrema for this control interval, even if a burst starts and
    // ends between two 200 Hz samples.
    if (p.headPhysics && !s.headCell.cutoff) {
      s.headCell.windowMinV = Infinity;
      s.headCell.windowPeakA = 0;
    }
    for (let sub = 0; sub < 5; sub++) {
      const sn = Math.sin(s.yaw),
        cs = Math.cos(s.yaw);
      const [height, nx, ny, drop = 0] = support(s, field);
      const grounded = s.lift <= height + 0.00001;
      const [motorL, motorR] = s.motors;
      motor(motorL, s.left, s.board.left.pwm, p, s.voltage, dt);
      motor(motorR, s.right, s.board.right.pwm * (1 + p.trim / 100), p, s.voltage, dt);
      supply(s, dt);
      head.advance(s, dt);
      const wheelMass = p.inertia / (p.wheel * p.wheel);
      // Tire shear opposes relative motion of wheel tread and inner surface.
      const rolling = ratio * (s.ux * sn + s.uy * cs) + innerR * s.pitchRate;
      const diff = half * s.omega;
      const slipL = s.left - rolling - diff,
        slipR = s.right - rolling + diff;
      const normal = cart * g * 0.5 * Math.max(0.1, Math.cos(s.pitch));
      const lateralAcc = s.ax * cs - s.ay * sn;
      const arm = Math.max(0, innerR - p.cg);
      s.rightShare = 0.5 + limit((p.cgRight * 0.001 - (arm * lateralAcc) / g) / p.track, 0.5);
      const fl = limit(36 * slipL, 2 * p.tire * normal * (1 - s.rightShare)),
        fr = limit(36 * slipR, 2 * p.tire * normal * s.rightShare);
      s.tireSlip = Math.max(Math.abs(slipL), Math.abs(slipR));
      s.left += (dt * (motorL.force - fl - 0.055 * s.left)) / wheelMass;
      s.right += (dt * (motorR.force - fr - 0.055 * s.right)) / wheelMass;
      s.wheelAngles[0] += (dt * s.left) / p.wheel;
      s.wheelAngles[1] += (dt * s.right) / p.wheel;
      const drive = fl + fr;
      // Tangential ground contact impulse, capped by a 2-D Coulomb disk. The
      // internal force acts on shell rotation, never directly on vehicle speed.
      const slipX = s.ux - s.vx,
        slipY = s.uy - s.vy;
      s.slip = Math.hypot(slipX, slipY);
      const load = grounded ? (M * Math.max(0, g - drop)) / (1 + nx * nx + ny * ny) : 0;
      if (height > 0 && load > 0) s.capTime += dt;
      const coeff = Math.min(
        80,
        ((height > 0 ? p.capFriction : p.friction) * load) / Math.max(0.00001, s.slip),
      );
      const gx = coeff * slipX,
        gy = coeff * slipY;
      const lateral = s.ux * cs - s.uy * sn,
        side = limit(-7 * lateral, 2 * normal * p.tire);
      const resistance = (p.rolling * load) / Math.max(0.075, Math.hypot(s.ux, s.uy));
      s.ux += (dt * (ratio * drive * sn + side * cs - gx - resistance * s.ux)) / shellEquiv;
      s.uy += (dt * (ratio * drive * cs - side * sn - gy - resistance * s.uy)) / shellEquiv;
      s.rotX -= (dt * s.uy) / R;
      s.rotY += (dt * s.ux) / R;
      // Integrate a unit quaternion in world axes at the physics rate, not per rendered frame.
      const q = s.shellQ,
        dx = (-dt * s.uy) / (2 * R),
        dy = (dt * s.ux) / (2 * R),
        norm = 1 / Math.sqrt(1 + dx * dx + dy * dy);
      const qx = q[0],
        qy = q[1],
        qz = q[2],
        qw = q[3];
      q[0] = (qx + dx * qw + dy * qz) * norm;
      q[1] = (qy + dy * qw - dx * qz) * norm;
      q[2] = (qz + dx * qy - dy * qx) * norm;
      q[3] = (qw - dx * qx - dy * qy) * norm;
      const ax = (gx + nx * load) / M,
        ay = (gy + ny * load) / M;
      s.vx += dt * ax;
      s.vy += dt * ay;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.distance += Math.hypot(s.vx, s.vy) * dt;
      const prevVz = s.vz;
      s.vz -= g * dt;
      s.lift += s.vz * dt;
      const [nextHeight] = support(s, field);
      if (s.lift <= nextHeight) {
        s.lift = nextHeight;
        s.vz = Math.max(s.vz, (nextHeight - height) / dt);
      } else s.airtime += dt;
      // Finite compliance of the structure filters contact impulses felt by the head.
      s.az += (((s.vz - prevVz) / dt - s.az) * dt) / 0.015;
      s.ax += ((ax - s.ax) * dt) / 0.015;
      s.ay += ((ay - s.ay) * dt) / 0.015;
      s.omega += (dt * ((fl - fr) * half - 0.004 * s.omega)) / Iyaw;
      s.yaw += dt * s.omega;
      s.v = s.vx * sn + s.vy * cs;
      const along = s.ax * sn + s.ay * cs,
        across = s.ax * cs - s.ay * sn;
      // Reaction torque on a low-CG carriage. Pitch is independent of shell spin.
      s.pitchRate +=
        (dt *
          (innerR * drive -
            cart * p.cg * (g * Math.sin(s.pitch) + along * Math.cos(s.pitch)) -
            0.096 * s.pitchRate)) /
        Icart;
      s.pitch += dt * s.pitchRate;
      // A mass at positive X produces positive roll about the forward (+Y) axis.
      s.rollRate +=
        (dt *
          (-cart * (p.cg * (g * Math.sin(s.roll) - across) - g * p.cgRight * 0.001 * Math.cos(s.roll)) -
            0.11 * s.rollRate)) /
        Icart;
      s.roll += dt * s.rollRate;
      const yawError = Math.atan2(Math.sin(s.yaw - s.headYaw), Math.cos(s.yaw - s.headYaw));
      // Same magnetic spring/damping with a different head inertia. Apply the
      // opposite torque to the carriage, not to the rolling shell.
      const yawAcc = (480 * yawError - 36 * s.headRate) * hw.yawScale;
      s.headRate += dt * yawAcc;
      if (p.headPhysics) s.omega -= (dt * hw.inertia * yawAcc) / Iyaw;
      s.headYaw += dt * s.headRate;
      const spring = (580 * (-s.pitch - s.tilt) - 37 * s.tiltRate) * hw.pitchScale;
      s.tiltRate += dt * (spring - along / R);
      s.tilt += dt * s.tiltRate;
      // RMS tangential demand across a symmetric ring of magnets; yaw torque
      // has a different direction at each pole, so it cannot cancel lateral force.
      const shear = p.headPhysics
        ? Math.hypot(
            hw.headKg * R * spring,
            hw.headKg * across,
            ((hw.inertia * yawAcc) / p.magnetArm) * 1000,
          )
        : p.headMass * Math.hypot(R * spring, across + 0.04 * yawAcc);
      const pull = hw.headKg * Math.max(0, -g - s.az + R * s.tiltRate * s.tiltRate);
      s.headLoad = Math.hypot(shear / p.magnet, pull / (p.magnet * 2.5));
      s.overload = s.headLoad > 1 ? s.overload + dt : 0;
      if (s.overload >= 0.012) s.detached = true;
      if (s.slip > 0.12 && grounded) s.groundSlipTime += dt;
      s.peakSlip = Math.max(s.peakSlip, s.slip);
      s.peakLoad = Math.max(s.peakLoad, s.headLoad);
      s.peakCurrent = Math.max(s.peakCurrent, s.current);
    }
    for (const k of ['yaw', 'headYaw']) s[k] = Math.atan2(Math.sin(s[k]), Math.cos(s[k]));
    board.sample(s);
  }
  return { defaults, init, advance, support };
})();
if (typeof module !== 'undefined') module.exports = Plant;
