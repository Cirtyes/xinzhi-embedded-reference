'use strict';
// Reduced-order plant. World X right, Y away, +yaw clockwise. All computations SI.
// ux/uy = (omega_shell_y, -omega_shell_x)*R; these are NOT chassis velocity.
const Plant = (() => {
  const board = typeof module === 'undefined' ? DriveBoard : require('./board');
  const g = 9.81,
    limit = (x, b) => Math.max(-b, Math.min(b, x));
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
    s.shellQ = [0, 0, 0, 1];
    s.detached = false;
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
        return [h, x * m, y * m];
      }
    }
    return [0, 0, 0];
  }
  // DC motor speed servo with back EMF, voltage saturation and current limit.
  // Constants are referred to the geared output shaft; two independent wheels.
  function motor(v, duty, p, voltage, trim) {
    const amps = limit((voltage * duty * trim - (p.ke * v) / p.wheel) / p.resistance, p.ampLimit);
    return [(amps * p.ke * 0.84) / p.wheel, Math.max(0, amps * duty), Math.abs(amps)];
  }
  function advance(s, speed, turn, field) {
    const p = s.config,
      R = p.radius,
      M = p.mass,
      half = p.track / 2;
    const innerR = Math.sqrt((R - 0.003) ** 2 - half ** 2),
      ratio = innerR / R;
    const shellEquiv = (2 / 3) * p.shellMass,
      cart = M - p.shellMass - p.headMass;
    const Icart = cart * (p.cg ** 2 + 0.003),
      Iyaw = cart * 0.0058;
    board.command(s, speed, turn);
    const dt = p.dt / 5;
    for (let sub = 0; sub < 5; sub++) {
      const sn = Math.sin(s.yaw),
        cs = Math.cos(s.yaw);
      const [height, nx, ny] = support(s, field);
      const grounded = s.lift <= height + 0.00001;
      const motorL = motor(s.left, s.board.left.pwm, p, s.voltage, 1);
      const motorR = motor(s.right, s.board.right.pwm, p, s.voltage, 1 + p.trim / 100);
      s.current = 0.22 + motorL[1] + motorR[1];
      s.voltage = Math.max(
        p.voltage * 0.55,
        p.voltage - p.batteryR * s.current - 0.65 * Math.min(1, s.energy / 36000),
      );
      s.energy += s.voltage * s.current * dt;
      const wheelMass = p.inertia / (p.wheel * p.wheel);
      // Tire shear opposes relative motion of wheel tread and inner surface.
      const rolling = ratio * (s.ux * sn + s.uy * cs) + innerR * s.pitchRate;
      const diff = half * s.omega;
      const slipL = s.left - rolling - diff,
        slipR = s.right - rolling + diff;
      const normal = cart * g * 0.5 * Math.max(0.1, Math.cos(s.pitch));
      const fl = limit(36 * slipL, p.tire * normal),
        fr = limit(36 * slipR, p.tire * normal);
      s.tireSlip = Math.max(Math.abs(slipL), Math.abs(slipR));
      s.left += (dt * (motorL[0] - fl - 0.055 * s.left)) / wheelMass;
      s.right += (dt * (motorR[0] - fr - 0.055 * s.right)) / wheelMass;
      s.wheelAngles[0] += (dt * s.left) / p.wheel;
      s.wheelAngles[1] += (dt * s.right) / p.wheel;
      const drive = fl + fr;
      // Tangential ground contact impulse, capped by a 2-D Coulomb disk. The
      // internal force acts on shell rotation, never directly on vehicle speed.
      const slipX = s.ux - s.vx,
        slipY = s.uy - s.vy;
      s.slip = Math.hypot(slipX, slipY);
      const load = grounded ? M * Math.max(0, g - 1.55 * (s.vx * s.vx + s.vy * s.vy) * (height > 0)) : 0;
      const coeff = Math.min(80, (p.friction * load) / Math.max(0.00001, s.slip));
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
      s.rollRate += (dt * (-cart * p.cg * (g * Math.sin(s.roll) - across) - 0.11 * s.rollRate)) / Icart;
      s.roll += dt * s.rollRate;
      const yawError = Math.atan2(Math.sin(s.yaw - s.headYaw), Math.cos(s.yaw - s.headYaw));
      const yawAcc = 480 * yawError - 36 * s.headRate;
      s.headRate += dt * yawAcc;
      s.headYaw += dt * s.headRate;
      const spring = 580 * (-s.pitch - s.tilt) - 37 * s.tiltRate;
      s.tiltRate += dt * (spring - along / R);
      s.tilt += dt * s.tiltRate;
      const shear = p.headMass * Math.hypot(R * spring, across + 0.04 * yawAcc);
      const pull = p.headMass * Math.max(0, -g - s.az + R * s.tiltRate * s.tiltRate);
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
  return { init, advance, support };
})();
if (typeof module !== 'undefined') module.exports = Plant;
