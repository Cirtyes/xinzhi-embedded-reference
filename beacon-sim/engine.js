// Distances in metres. The drawing's bottom left is (0,0); yaw 0 faces +Y.
'use strict';
const Field = {
  width: 6.5,
  depth: 6,
  start: { cx: 3.25, y: 0, width: 0.8, depth: 0.5 },
  layouts: [
    [
      [1.6, 1.7],
      [3.4, 2.0],
      [4.7, 2.7],
      [3.2, 3.4],
      [1.6, 3.5],
      [2.7, 5.1],
      [4.7, 4.7],
    ],
    [
      [1.5, 1.8],
      [3.8, 1.8],
      [3.5, 3.3],
      [4.7, 4.4],
      [3.0, 5.0],
      [1.0, 4.3],
      [2.1, 3.3],
    ],
  ],
  sequences: [
    '12 45 67 34 25 14 23',
    '15 46 37 24 15 34 12',
    '23 14 25 34 67 45 21',
    '21 54 67 43 52 14 23 47 56 24',
    '14 25 46 37 24 56 14 23 47 65',
    '15 24 37 46 25 14 23 45 67 34',
  ],
  lamp: {
    radius: 0.13,
    height: 0.015,
    holeRadius: 0.0075,
    sensorRange: 0.08,
    holes: [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3].map((a) => [0.054 * Math.sin(a), 0.054 * Math.cos(a)]),
  },
};
const newTracker = typeof module === 'undefined' ? buildTracker : require('./controller/bridge');
const dynamics = typeof module === 'undefined' ? Plant : require('./plant');
const headModel = typeof module === 'undefined' ? HeadUnit : require('./headunit');
// Tunable engineering estimates, not mandated race specifications.
const sensors = typeof module === 'undefined' ? DriveBoard : require('./board');
const Model = {
  ...sensors.defaults,
  ...dynamics.defaults,
  single: 1,
  searchMode: 0,
  reflectPct: 100,
  fps: 25,
  readoutMs: 0,
  flashHz: 200,
  dutyPct: 80,
  cameraPitch: 0.34,
  focalPx: 112,
  radius: 0.12,
  headRadius: 0.05,
  track: 0.104,
  wheel: 0.032,
  mass: 1.35,
  speed: 1.05,
  friction: 0.57,
  latency: 40,
  gain: 4.2,
  dt: 0.005,
  shellMass: 0.32,
  headMass: 0.085,
  cg: 0.048,
  tire: 0.75,
  rolling: 0.013,
  inertia: 0.000115,
  voltage: 11.4,
  batteryR: 0.13,
  ampLimit: 2.8,
  ke: 0.115,
  resistance: 2.35,
  trim: 1.5,
  magnet: 1.65,
  jitter: 8,
  loss: 2,
  noise: 7,
  exposure: 5,
  distortion: -0.035,
  glare: 2,
  threshold: 170,
  sensorMM: 58,
  dwell: 20,
  switchMs: 120,
  timeout: 180,
  offset: 0,
  heading: 0,
  seed: 22,
};
const Optics = { width: 320, height: 180, focal: 112, pitch: 0.34, offset: 0.047, heightAGL: 0.265 };
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
const dome = (d) => Field.lamp.height * Math.max(0, 1 - (d / Field.lamp.radius) ** 2);

// Independent referee: approximate the three upward photocouplers as vertical rays.
function triggered(x, y, z, r, [lx, ly], range = Field.lamp.sensorRange, holes = Field.lamp.holes) {
  return holes.some(([u, v, reach = range]) => {
    const q = r * r - (x - lx - u) ** 2 - (y - ly - v) ** 2;
    return q >= 0 && z - Math.sqrt(q) - dome(Math.hypot(u, v)) <= reach;
  });
}
// Return relative to threshold, averaged over a seven-point circular aperture.
// The distance softening and cosine response are empirical, not optical ray tracing.
const aperture = [
  [0, 0],
  ...Array.from({ length: 6 }, (_, i) => {
    const a = (i * Math.PI) / 3,
      d = Field.lamp.holeRadius * Math.sqrt(7 / 12);
    return [Math.sin(a) * d, Math.cos(a) * d];
  }),
];
function probeReturn(dx, dy, z, r, reach, reflect, offset) {
  let total = 0;
  for (const [u, v] of aperture) {
    const q = r * r - (dx + u) ** 2 - (dy + v) ** 2;
    if (q <= 0) continue;
    const gap = Math.max(0, z - Math.sqrt(q) - offset);
    total += (q / (r * r)) * ((reach + 0.012) / (gap + 0.012)) ** 2;
  }
  return (total * reflect) / aperture.length;
}
// Integrate pulsed illumination across the actual shutter window, including partial periods.
function pulse(end, exposure, hz, duty) {
  const integral = (x) => {
    const cycle = Math.floor(x);
    return cycle * duty + Math.min(duty, x - cycle);
  };
  return clamp((integral(end * hz) - integral((end - exposure) * hz)) / (exposure * hz), 0, 1);
}
// Auxiliary lenses are copies of the front mount at quarter turns. Project
// head pitch and roll into the local frame of each lens.
function cameraPose(s, quarter = 0) {
  const mount = s.rig?.eye || [0, Optics.offset, 0.025, 0];
  const yaw = s.headYaw + (quarter * Math.PI) / 2,
    tilt = [s.tilt, 0.55 * s.roll, -s.tilt, -0.55 * s.roll][quarter],
    pitch = s.config.cameraPitch + tilt;
  const roll = [0.55 * s.roll, -s.tilt, -0.55 * s.roll, s.tilt][quarter],
    arm = s.config.radius + mount[2];
  const side = arm * Math.sin(roll) + mount[0] * Math.cos(roll),
    forward = mount[1] * Math.cos(tilt) + arm * Math.cos(roll) * Math.sin(tilt);
  return {
    x: s.x + forward * Math.sin(yaw) + side * Math.cos(yaw),
    y: s.y + forward * Math.cos(yaw) - side * Math.sin(yaw),
    z: s.config.radius + s.lift + arm * Math.cos(roll) * Math.cos(tilt) - mount[1] * Math.sin(tilt),
    yaw: yaw - mount[3],
    pitch,
    roll,
  };
}
function blocked(s, p, dx, dy, down) {
  const ox = s.x - p.x,
    oy = s.y - p.y,
    oz = p.z - s.config.radius - s.lift;
  const t = clamp((ox * dx + oy * dy + oz * down) / (dx * dx + dy * dy + down * down), 0, 1);
  return (ox - t * dx) ** 2 + (oy - t * dy) ** 2 + (oz - t * down) ** 2 < s.config.radius ** 2;
}
function illumination(s, t) {
  const c = s.config,
    dt = Math.min(c.exposure / 1000, t - s.activatedAt);
  return dt > 0 ? (pulse(t, dt, c.flashHz, c.dutyPct / 100) * dt * 1000) / c.exposure : 0;
}
// A virtual ring of eight baffled photodiodes. This is a separate optical
// measurement, NOT access to the referee's three upward-facing probes.
function sampleRing(s) {
  const c = s.config,
    rnd = s.auxRandom;
  const power = 3100 * (s.rig?.light ?? 1) * illumination(s, s.time);
  const adc = Array.from({ length: 8 }, () => 24 + (rnd() + rnd() - 1) * c.noise);
  if (rnd() * 100 < c.glare) adc[Math.floor(rnd() * 8)] += 120;
  for (const id of s.active) {
    const [x, y] = s.lamps[id - 1];
    for (let i = 0; i < 8; i++) {
      const yaw = s.headYaw + (i * Math.PI) / 4,
        sn = Math.sin(yaw),
        cs = Math.cos(yaw);
      const a = (i * Math.PI) / 4,
        tilt = c.headPhysics ? s.tilt * Math.cos(a) + 0.55 * s.roll * Math.sin(a) : 0;
      const roll = c.headPhysics ? 0.55 * s.roll * Math.cos(a) - s.tilt * Math.sin(a) : 0;
      const arm = c.radius + (c.headPhysics ? 0.013 : 0.025);
      const forward = c.headRadius * Math.cos(tilt) + arm * Math.sin(tilt) * Math.cos(roll),
        side = arm * Math.sin(roll);
      const p = {
        x: s.x + forward * sn + side * cs,
        y: s.y + forward * cs - side * sn,
        z: c.radius + s.lift + arm * Math.cos(roll) * Math.cos(tilt) - c.headRadius * Math.sin(tilt),
      };
      const dx = x + (s.rig?.emitter?.[0] ?? 0) - p.x,
        dy = y + (s.rig?.emitter?.[1] ?? 0) - p.y;
      const down = p.z - Field.lamp.height,
        d2 = dx * dx + dy * dy + down * down;
      const incidence = ((dx * sn + dy * cs) * Math.cos(tilt) + down * Math.sin(tilt)) / Math.sqrt(d2);
      if (incidence > 0 && !blocked(s, p, dx, dy, down)) adc[i] += (power * incidence ** 4) / d2;
    }
  }
  return adc.map((x) => clamp(Math.round(x), 0, 4095));
}
// Rasterize the IR channel only. No lamp IDs or world coordinates cross the link.
function expose(s, pixels, quarter = 0) {
  const { width: w, height: h } = Optics,
    f = s.config.focalPx,
    p = cameraPose(s, quarter),
    random = quarter ? s.auxRandom : s.random;
  const sn = Math.sin(p.yaw),
    cs = Math.cos(p.yaw),
    sp = Math.sin(p.pitch),
    cp = Math.cos(p.pitch);
  const c = s.config;
  // Seeded fixed-pattern read noise with a rolling window. Both display and
  // threshold detector use this exact grayscale image, not a separate HUD model.
  const begin = Math.floor(random() * pixels.length);
  pixels.set(s.background.subarray(begin, begin + pixels.length));
  if (random() * 100 < c.glare) {
    const k = Math.floor(random() * (pixels.length - w - 3));
    pixels.fill(245, k, k + 3);
    pixels.fill(245, k + w, k + w + 3);
  }
  for (const id of s.active) {
    const [x, y] = s.lamps[id - 1],
      dx = x + (s.rig?.emitter?.[0] ?? 0) - p.x,
      dy = y + (s.rig?.emitter?.[1] ?? 0) - p.y,
      down = p.z - Field.lamp.height;
    const forward = dx * sn + dy * cs,
      depth = forward * cp + down * sp;
    if (forward <= 0 || depth <= 0.01) continue;
    // A line of sight through the near side of the shell is unusable.
    if (blocked(s, p, dx, dy, down)) continue;
    const a = (dx * cs - dy * sn) / depth,
      b = (down * cp - forward * sp) / depth;
    const u = a * Math.cos(p.roll) + b * Math.sin(p.roll),
      v = b * Math.cos(p.roll) - a * Math.sin(p.roll);
    const gain = 1 + c.distortion * (u * u + v * v);
    if (Math.abs(u) > 2.05 || Math.abs(v) > 1.8) continue;
    const noise = () => c.noise * (random() + random() - 1) * 0.17;
    const velocity = s.headRate * f * (1 + u * u);
    const blur = Math.abs(velocity) * c.exposure * 0.001;
    const cx = w / 2 + f * u * gain + noise() + velocity * c.exposure * 0.0005,
      cy = h / 2 + f * v * gain + noise();
    const rad = Math.max(1.7, (0.075 * f) / depth);
    const rx = rad + blur / 2,
      ry = Math.max(1.55, (rad * down) / Math.hypot(down, forward));
    const peak = (288 * (s.rig?.light ?? 1) * c.exposure) / 4 / (1 + 0.009 * depth * depth + blur * 0.043);
    const globalOn = illumination(s, s.time);
    for (let j = Math.max(0, Math.ceil(cy - ry)); j <= Math.min(h - 1, cy + ry); j++) {
      const skew = ((1 - j / (h - 1)) * c.readoutMs) / 1000;
      const center = cx + velocity * skew;
      const intensity = Math.min(255, peak * (skew ? illumination(s, s.time - skew) : globalOn));
      for (let i = Math.max(0, Math.ceil(center - rx)); i <= Math.min(w - 1, center + rx); i++) {
        if (((i - center) / rx) ** 2 + ((j - cy) / ry) ** 2 <= 1) {
          const k = j * w + i;
          pixels[k] = clamp(Math.round(intensity + pixels[k] - 26), 0, 255);
        }
      }
    }
  }
}
function detect(pixels, threshold = 200) {
  const { width: w } = Optics,
    spots = [],
    queue = [];
  // In-place threshold + 4-connected component centroids. 0 marks visited pixels.
  for (let i = 0; i < pixels.length; i++) {
    if (pixels[i] < threshold) continue;
    queue.length = 0;
    queue.push(i);
    pixels[i] = 0;
    let x = 0,
      y = 0;
    for (let k = 0; k < queue.length; k++) {
      const n = queue[k];
      x += n % w;
      y += Math.floor(n / w);
      for (const m of [n - w, n + w, n - 1, n + 1]) {
        if (pixels[m] >= threshold && Math.abs((n % w) - (m % w)) <= 1) {
          queue.push(m);
          pixels[m] = 0;
        }
      }
    }
    if (queue.length >= 3) spots.push({ u: x / queue.length, v: y / queue.length, area: queue.length });
  }
  return spots;
}
const Searches = [
  { name: '单摄 · 原地扫描', hint: '原版基准：无光斑时原地右转。' },
  { name: '单摄 · 记忆弧搜', hint: '无需加装。前摄丢灯后用惯导预测，沿弧线找回。' },
  { name: '八向光电 · 前摄精追', hint: '另需八路光电管，先测方位再用前摄对准。' },
  { name: '四摄环视 · 双向追光', hint: '另需左、右、后摄，后方来灯可倒车追。' },
];
const CueSources = ['前摄', '右摄', '后摄', '左摄', '光电'];
// Resolve the strongest local lobe; summing the whole ring can cancel two
// opposite lamps. Require a neighbouring response to reject isolated spikes.
function ringBearing(adc) {
  const a = adc.map((x) => Math.max(0, x - 24)),
    peak = Math.max(...a);
  const i = a.indexOf(peak),
    left = a[(i + 7) % 8],
    right = a[(i + 1) % 8];
  if (peak < 42 || left + right < Math.max(12, peak * 0.12)) return null;
  return wrap((i * Math.PI) / 4 + Math.atan2(right - left, Math.SQRT2 * peak + right + left));
}
function locate(spots, filterSpecks) {
  // Estimate bearing and range from delayed centroids using nominal tilt.
  const { pitch: a, focal: f, width: w, height: h } = Optics;
  return spots
    .map(({ u, v, area }) => {
      const tx = (u - w / 2) / f,
        ty = (v - h / 2) / f;
      const forward = Math.cos(a) - ty * Math.sin(a);
      const range =
        ((Optics.heightAGL - Field.lamp.height) * forward) / Math.max(0.02, Math.sin(a) + ty * Math.cos(a));
      const error = Math.atan2(tx, forward);
      return { range, error, area, cost: Math.abs(error) + 0.12 * Math.min(6, range) };
    })
    .filter(({ range, area }) => (!filterSpecks || area >= 7) && (range >= 0.45 || area >= 18))
    .sort((a, b) => a.cost - b.cost)[0];
}
// Only consumes received measurements. A side view or diode peak is a
// direction cue, never enough to start an encoder crossing by itself.
function guidance(spots, mode, adc, views) {
  const front = locate(spots, mode !== 0);
  const rear = mode === 3 && locate(views[1], true);
  if (rear && (!front || rear.cost < front.cost))
    return { ...rear, bearing: wrap(rear.error + Math.PI), channel: 2 };
  if (front) return { ...front, bearing: front.error, channel: 0 };
  if (mode === 2) {
    const bearing = ringBearing(adc);
    if (bearing !== null) return { bearing, channel: 4 };
  }
  if (mode === 3) {
    const r = locate(views[0], true),
      l = locate(views[2], true);
    if (r && (!l || r.cost <= l.cost)) return { bearing: wrap(Math.PI / 2 + r.error), channel: 1 };
    if (l) return { bearing: wrap(-Math.PI / 2 + l.error), channel: 3 };
  }
  return null;
}
function navigate(spots, brain, params, travel, cue, board, age) {
  const mode = params.searchMode,
    moving = mode !== 0;
  // Commit to a short encoder-only run when the beacon will leave the lower image.
  if (brain.blind > 0) {
    const sign = brain.reverse ? -1 : 1;
    brain.blind -= Math.max(0, travel * sign);
    // A pitch transient can make a distant lamp look near. If the crossing budget
    // is already running out while a large centred blob is still at the bottom,
    // permit one bounded encoder extension. Never use the referee or lamp IDs.
    if (
      params.single &&
      !brain.extended &&
      brain.blind < 0.09 &&
      spots.some((p) => p.area >= 800 && p.v >= 146 && Math.abs(p.u - Optics.width / 2) < 28)
    ) {
      brain.blind = 0.17;
      brain.extended = true;
    }
    return [sign * Math.min(params.speed, 0.52), 0, brain.reverse ? '倒车越灯' : '越灯'];
  }
  const crawl = Math.min(params.speed, 0.19);
  if (!cue) {
    if (!moving) return [0, 1.85, '搜索'];
    brain.lost = (brain.lost || 0) + params.dt;
    if (brain.lost < 0.18 && brain.heading !== undefined) {
      const predicted = wrap(brain.heading - (board.yaw * Math.PI) / 180);
      return [brain.reverse ? -crawl : crawl, clamp(params.gain * predicted, -2.4, 2.4), '短时预测'];
    }
    // A full-azimuth sensor need not scan blindly. The front-only variant
    // makes one bounded arc, initially turning towards the IMU zero heading.
    if (mode !== 1 || brain.lost > 2.85) return [0, 0, '无光停车'];
    brain.side ??= board.yaw > 0 ? -1 : 1;
    if (!brain.seen && brain.side * board.yaw > 75) return [0, 0, '无光停车'];
    return [Math.min(params.speed, 0.31), brain.side * 2.25, '弧线寻灯'];
  }
  if (moving) {
    brain.seen = true;
    brain.lost = 0;
    brain.reverse =
      cue.channel === 2 ||
      (mode === 3 && cue.range === undefined && Math.abs(cue.bearing) > (brain.reverse ? 1.4 : 1.74));
    let e = wrap(cue.bearing - (brain.reverse ? Math.PI : 0));
    if (Math.abs(e) > 2.94 && brain.side) e = brain.side * Math.abs(e);
    if (Math.abs(e) > 0.1) brain.side = Math.sign(e);
    brain.heading = (board.yaw * Math.PI) / 180 + e - (((board.gz * Math.PI) / 180) * age) / 1000;
    if (cue.range === undefined) {
      brain.guiding = (brain.guiding || 0) + params.dt;
      if (brain.guiding > 2.5) return [0, 0, '待相机确认'];
      return [
        brain.reverse ? -crawl : crawl,
        clamp(params.gain * e, -2.7, 2.7),
        CueSources[cue.channel] + '引导',
      ];
    }
    brain.guiding = 0;
  }
  const { error, range, area } = cue;
  const turn = clamp(params.gain * error, -2.7, 2.7);
  if (range < 0.35 && Math.abs(error) < (area > 800 ? 0.26 : 0.15)) {
    brain.blind = range + Optics.offset + 0.025;
    brain.extended = false;
    brain.heading = undefined;
  }
  const speed =
    Math.min(params.speed, Math.max(0.43, range * 1.04)) * clamp(1 - Math.abs(error) * 2.8, 0, 1);
  return [
    (brain.reverse ? -1 : 1) * Math.max(moving ? crawl : 0, speed),
    turn,
    brain.reverse ? '倒车追光' : Math.abs(error) > 0.23 ? '对准' : '追光',
  ];
}
const Profiles = {
  normal: { name: '比赛模拟', values: {} },
  slowVision: { name: '视觉算力受限', values: { headPhysics: 1, visionMs: 14 } },
  slowLink: { name: '低带宽链路', values: { headPhysics: 1, linkKbps: 4 } },
  weakCell: { name: '头部低电量', values: { headPhysics: 1, headStartPct: 5, headR: 0.42 } },
  dimShell: { name: '低回波球壳', values: { reflectPct: 14 } },
  scan: { name: '卷帘与频闪', values: { readoutMs: 16, flashHz: 137, dutyPct: 55, exposure: 3.5 } },
  tired: {
    name: '电池衰减',
    values: {
      voltage: 10.5,
      capacity: 250,
      batteryR: 0.41,
      polarizationR: 0.22,
      recovery: 3,
      cutoffPct: 85,
    },
  },
  clean: { name: '理想基准', values: { noise: 0, jitter: 0, loss: 0, glare: 0, distortion: 0, trim: 0 } },
  slick: { name: '低附着地面', values: { friction: 0.16, tire: 0.38, rolling: 0.018, trim: 4 } },
  radio: { name: '无线干扰', values: { latency: 120, jitter: 80, loss: 18, glare: 8 } },
  light: { name: '强光干扰', values: { noise: 27, glare: 28, distortion: -0.065, exposure: 3.5 } },
  weak: { name: '弱磁吸', values: { magnet: 0.36, headMass: 0.13 } },
};
const States = {
  power: '电量耗尽或持续欠压',
  headPower: '头部电池耗尽或持续欠压',
  done: '练习完成',
  out: '球壳越界',
  head: '头部脱落风险',
  timeout: '练习超时',
  tip: '内架失稳',
  link: '串口中断',
  codeError: '代码异常',
};
const Columns = [
  't_s',
  'x_m',
  'y_m',
  'yaw_rad',
  'speed_m_s',
  'left_m_s',
  'right_m_s',
  'head_yaw_rad',
  'pitch_offset_rad',
  'lift_m',
  'count',
  'active',
  'state',
  'shell_vx',
  'shell_vy',
  'vx',
  'vy',
  'cart_pitch_rad',
  'cart_roll_rad',
  'ground_slip_m_s',
  'tire_slip_m_s',
  'magnet_load_ratio',
  'voltage_V',
  'current_A',
  'energy_J',
  'age_ms',
  'dropped',
  'misses',
  'command_m_s',
  'command_rad_s',
  ...sensors.columns,
];
function randomStream(seed) {
  let x = seed >>> 0;
  return () => {
    x = (Math.imul(1664525, x) + 1013904223) >>> 0;
    return x / 4294967296;
  };
}
class Simulation {
  constructor(layout = 0, sequence = 0, params = {}, controller = 'js', options = {}) {
    this.rig = options.rig;
    this.program = options.program;
    this.source = options.source;
    this.layout = layout;
    this.sequence = sequence;
    this.lamps = Field.layouts[layout];
    const p = (this.config = { ...Model, ...params });
    if (
      !this.lamps ||
      !Field.sequences[sequence] ||
      p.radius <= 0.003 + p.track / 2 ||
      p.wheel <= 0 ||
      p.cpr < 1 ||
      p.pwmBits < 1 ||
      p.pwmBits > 16
    )
      throw new RangeError('无效的布场、机械或传感器参数');
    if (p.mass <= p.shellMass + p.headMass + 0.05 || p.dt !== 0.005 || p.threshold < 1 || p.threshold > 255)
      throw new RangeError('无效的质量、时间步长或图像阈值');
    if (
      ![0, 1].includes(p.single) ||
      !Number.isInteger(p.searchMode) ||
      !Searches[p.searchMode] ||
      ![
        p.capacity,
        p.inductance,
        p.recovery,
        p.heatCapacity,
        p.flashHz,
        p.fps,
        p.resistance,
        p.ampLimit,
      ].every((n) => Number.isFinite(n) && n > 0)
    )
      throw new RangeError('无效的供电、相机、寻灯或灯序参数');
    const double = Field.sequences[sequence].split(' ');
    this.pairs = p.single ? double.join('').split('') : double;
    this.activatedAt = -1; // initial beacon illuminated before the first sample
    this.targetCount = double.join('').length;
    this.group = 0;
    this.active = this.pairs[0].split('').map(Number);
    this.x = Field.start.cx + p.offset * 0.001;
    this.y = Field.start.y + Field.start.depth / 2;
    this.yaw = this.headYaw = (p.heading * Math.PI) / 180;
    this.tilt = this.tiltRate = this.lift = 0;
    this.wheelAngles = [0, 0];
    this.v = this.omega = this.left = this.right = this.distance = this.time = this.tick = 0;
    this.count = this.dropped = this.frames = this.misses = this.commandV = this.commandW = 0;
    this.spinTicks = this.pivotTicks = this.reverseTicks = 0;
    this.done = this.out = false;
    this.terminal = '';
    this.phase = '就绪';
    this.nextGroup = null;
    this.controllers = [];
    this.setController(controller);
    this.queue = [];
    this.received = [];
    this.ring = this.views = this.cue = null;
    this.events = [];
    this.trace = [];
    this.inputs = [];
    this.hasDirectPWM = false;
    this.raw = [];
    this.lastFrame = -1;
    this.age = null;
    this.dwell = new Uint16Array(8 * 3);
    this.approach = new Map();
    this.probe = [0, 0, 0];
    this.holdMs = 0;
    this.probeId = 0;
    this.holes = (this.rig?.holes || Field.lamp.holes).map(([x, y, reach]) => [
      x,
      y,
      reach ?? p.sensorMM / 1000,
      dome(Math.hypot(x, y)),
    ]);
    this.random = randomStream(p.seed);
    this.auxRandom = randomStream(p.seed ^ 0x9ec10637);
    this.radio = randomStream(p.seed ^ 0x5a827999);
    this.pixels = new Uint8Array(Optics.width * Optics.height);
    this.scratch = new Uint8Array(this.pixels.length);
    this.extraFrames =
      p.searchMode === 3 ? Array.from({ length: 3 }, () => new Uint8Array(this.pixels.length)) : [];
    const rnd = randomStream(p.seed + 37);
    this.background = Uint8Array.from({ length: 2 * this.pixels.length }, () =>
      clamp(26 + (rnd() + rnd() - 1) * p.noise * 2, 0, 255),
    );
    dynamics.init(this);
    this.capture();
    this.record();
  }
  setController(id) {
    if (!['js', 'c', 'manual', 'hil', 'code'].includes(id)) throw new RangeError('未知控制器');
    if (this.controller === id || this.terminal) return;
    if (id === 'code' && !this.program) throw Error('请先在代码台应用程序');
    const fn = id === 'c' ? newTracker() : null;
    this.controller = id;
    this.tracker = fn;
    this.brain = { blind: 0 };
    if (this.controllers.at(-1)?.time === this.time) this.controllers.pop();
    this.controllers.push({ time: this.time, id });
  }
  capture() {
    expose(this, this.pixels);
    this.scratch.set(this.pixels);
    this.spots = detect(this.scratch, this.config.threshold);
    this.frames++;
    const p = this.config;
    const ring = p.searchMode === 2 ? sampleRing(this) : null;
    this.extraSpots = this.extraFrames.map((image, i) => {
      expose(this, image, i + 1);
      this.scratch.set(image);
      return detect(this.scratch, p.threshold);
    });
    const ready = headModel.schedule(this);
    const lost = this.radio() * 100 < p.loss;
    const delay = lost ? 0 : Math.max(0, p.latency + (this.radio() * 2 - 1) * p.jitter);
    if (ready === null || lost) {
      if (ready !== null) this.headCell.radioDrops++;
      this.dropped++;
      return;
    }
    const packet = {
      at: ready + delay * 0.001,
      t: this.time,
      spots: this.spots,
      ring,
      views: this.extraSpots,
    };
    let i = this.queue.length;
    while (i && this.queue[i - 1].at > packet.at) i--;
    this.queue.splice(i, 0, packet);
  }
  record() {
    this.trace.push([
      this.time,
      this.x,
      this.y,
      this.yaw,
      this.v,
      this.left,
      this.right,
      this.headYaw,
      this.tilt,
      this.lift,
      this.count,
      this.active.join(''),
      this.phase,
      this.ux,
      this.uy,
      this.vx,
      this.vy,
      this.pitch,
      this.roll,
      this.slip,
      this.tireSlip,
      this.headLoad,
      this.voltage,
      this.current,
      this.energy,
      this.age,
      this.dropped,
      this.misses,
      this.commandV,
      this.commandW,
      ...sensors.read(this),
    ]);
  }
  finish(reason) {
    this.terminal = reason;
    this.done = reason === 'done';
    this.out = reason === 'out';
    this.phase = States[reason];
    this.events.push({ time: this.time, type: reason, x: this.x, y: this.y, count: this.count });
  }
  activateNext() {
    this.activatedAt = this.time;
    this.active = this.pairs[++this.group].split('').map(Number);
    this.nextGroup = null;
    this.events.push({ time: this.time, type: 'on', group: this.group + 1, ids: this.active.slice() });
  }
  referee() {
    const p = this.config;
    if (this.cutoff) return this.finish('power');
    if (this.headCell.cutoff) return this.finish('headPower');
    if (this.detached) return this.finish('head');
    if (Math.max(Math.abs(this.pitch), Math.abs(this.roll)) > 1.15) return this.finish('tip');
    if (Math.min(this.x, this.y, Field.width - this.x, Field.depth - this.y) < p.radius)
      return this.finish('out');
    if (this.nextGroup !== null && this.time + 1e-9 >= this.nextGroup) {
      this.activateNext();
    }
    this.probe.fill(0);
    this.holdMs = 0;
    this.probeId = 0;
    for (const id of this.active.slice()) {
      const [x, y] = this.lamps[id - 1],
        dx = x - this.x,
        dy = y - this.y,
        d2 = dx * dx + dy * dy;
      if (d2 > 0.24 ** 2) {
        if (this.approach.has(id)) {
          this.misses++;
          this.events.push({
            time: this.time,
            type: 'miss',
            group: this.group + 1,
            id,
            x: this.x,
            y: this.y,
            ...this.approach.get(id),
          });
          this.approach.delete(id);
        }
        this.dwell.fill(0, id * 3, id * 3 + 3);
        continue;
      }
      if (d2 < 0.2 ** 2 && !this.approach.has(id))
        this.approach.set(id, { peakReturn: 0, holdMs: 0, closestMM: Infinity });
      const approach = this.approach.get(id);
      if (!approach) continue;
      approach.closestMM = Math.min(approach.closestMM, Math.sqrt(d2) * 1000);
      this.probeId = id;
      let hit = 0;
      for (let i = 0; i < 3; i++) {
        const [u, v, range, offset] = this.holes[i];
        const signal = probeReturn(
          dx + u,
          dy + v,
          p.radius + this.lift,
          p.radius,
          range,
          p.reflectPct / 100,
          offset,
        );
        this.probe[i] = signal;
        const k = id * 3 + i;
        this.dwell[k] = signal >= 1 ? this.dwell[k] + 1 : 0;
        const held = this.dwell[k] * p.dt * 1000;
        this.holdMs = Math.max(this.holdMs, held);
        approach.peakReturn = Math.max(approach.peakReturn, signal);
        approach.holdMs = Math.max(approach.holdMs, held);
        if (!hit && held >= p.dwell) hit = i + 1;
      }
      if (!hit) continue;
      this.dwell.fill(0, id * 3, id * 3 + 3);
      this.approach.delete(id);
      this.count++;
      this.active = this.active.filter((n) => n !== id);
      this.events.push({
        time: this.time,
        type: 'hit',
        group: this.group + 1,
        id,
        x: this.x,
        y: this.y,
        probe: hit,
        ...approach,
      });
    }
    if (!this.active.length && this.nextGroup === null) {
      if (this.group + 1 === this.pairs.length) return this.finish('done');
      if (p.switchMs === 0) this.activateNext();
      else this.nextGroup = this.time + p.switchMs / 1000;
    }
    if (this.time + 1e-9 >= p.timeout) this.finish('timeout');
  }
  receive() {
    while (this.queue.length && this.queue[0].at <= this.time + 1e-9) {
      const packet = this.queue.shift();
      if (packet.t > this.lastFrame) {
        this.received = packet.spots;
        this.ring = packet.ring;
        this.views = packet.views;
        this.cue = guidance(packet.spots, this.config.searchMode, this.ring, this.views);
        this.lastFrame = packet.t;
        const delay = (this.time - packet.t) * 1000;
        this.headCell.delivered++;
        this.headCell.delayTotal += delay;
        this.headCell.maxDelay = Math.max(this.headCell.maxDelay, delay);
      } else this.headCell.outOfOrder++;
    }
    this.age = this.lastFrame < 0 ? null : Math.round((this.time - this.lastFrame) * 1000);
    return this.age === null || this.age > Math.max(200, this.config.latency + 100);
  }
  automatic() {
    const spots = this.brain.reverse ? this.views[1] : this.received;
    return navigate(spots, this.brain, this.config, this.board.travel, this.cue, this.board, this.age);
  }
  observe() {
    const stale = this.receive(),
      b = this.board,
      p = this.config;
    return {
      tick: this.tick,
      age: stale ? -1 : this.age,
      travel: b.travel,
      speed: p.speed,
      gain: p.gain,
      enc: [b.left.ticks, b.right.ticks],
      imu: [b.gz, b.gp, b.gr, b.af, b.ar, b.au],
      spots: stale ? [] : this.received.slice(0, 16).map(({ u, v, area }) => ({ u, v, area })),
    };
  }
  step(manual = null, external = null) {
    if (this.terminal) return;
    const p = this.config,
      dt = p.dt,
      stale = this.receive();
    if (this.controller === 'hil') {
      if (
        !external ||
        !Number.isFinite(external[0]) ||
        !Number.isFinite(external[1]) ||
        Math.abs(external[0]) > p.speed + 1e-6 ||
        Math.abs(external[1]) > 3
      )
        throw new Error('无效的外部控制指令');
      manual = null;
    }
    const travel = this.board.travel;
    if (stale) this.brain.heading = undefined;
    if (!manual && this.controller === 'manual') manual = [0, 0];
    this.pwmOverride = null;
    let custom;
    if (this.controller === 'code') {
      try {
        custom = this.program(this, stale ? [0, 0] : this.automatic(), stale);
      } catch (e) {
        this.codeError = e.message;
        this.board.left.pwm = this.board.right.pwm = 0;
        this.commandV = this.commandW = 0;
        this.finish('codeError');
        if (this.trace.at(-1)?.[0] === this.time) this.trace.pop();
        this.record();
        return;
      }
    }
    const [speed, turn, phase] = custom
      ? custom
      : manual
        ? [manual[0] * p.speed, manual[1] * 2.5, '手动']
        : stale
          ? [0, 0, '等待图像']
          : this.controller === 'hil'
            ? [external[0], external[1], '串口控制']
            : this.tracker
              ? this.tracker(this.received, p, travel)
              : this.automatic();
    this.commandV = speed;
    this.commandW = turn;
    this.phase = phase;
    this.hasDirectPWM ||= !!this.pwmOverride;
    this.inputs.push(this.sampleInput(speed, turn, this.pwmOverride));
    const raw = sensors.read(this);
    dynamics.advance(this, speed, turn, Field);
    if (Math.hypot(this.vx, this.vy) < 0.05 && Math.abs(this.omega) > 0.5) this.spinTicks++;
    if (speed === 0 && turn !== 0) this.pivotTicks++;
    if (speed < 0) this.reverseTicks++;
    raw[13] = this.board.left.pwm;
    raw[14] = this.board.right.pwm;
    this.raw.push(raw);
    this.time = ++this.tick * dt;
    this.referee();
    if (!this.headCell.cutoff && this.tick * p.fps >= this.frames * 200) this.capture();
    if (this.tick % 10 === 0 || this.terminal) this.record();
  }
  // Unlike the 20 Hz dashboard, a row is the state BEFORE this command is applied.
  sampleInput(v, w, pwm = null) {
    return [
      this.time,
      v,
      w,
      this.v,
      this.yaw,
      this.voltage,
      this.current,
      this.x,
      this.y,
      +!!pwm,
      ...(pwm || [0, 0]),
    ];
  }
  replayRows() {
    const rows = [
      [
        't_s',
        'command_m_s',
        'command_rad_s',
        'speed_m_s',
        'yaw_rad',
        'voltage_V',
        'current_A',
        'x_m',
        'y_m',
        'direct_pwm',
        'duty_l',
        'duty_r',
      ],
      ...this.inputs,
      this.sampleInput(0, 0),
    ];
    return this.hasDirectPWM ? rows : rows.map((row) => row.slice(0, 9));
  }
  sensorRows() {
    return [
      ['t_s', 'command_m_s', 'command_rad_s', ...sensors.columns, 'direct_pwm', 'duty_l', 'duty_r'],
      ...this.raw.map((r, i) => [
        this.inputs[i][0],
        this.inputs[i][1],
        this.inputs[i][2],
        ...r,
        ...this.inputs[i].slice(9, 12),
      ]),
    ];
  }
  summary() {
    return {
      result: this.terminal || 'incomplete',
      elapsed_s: this.time,
      hits: this.count,
      misses: this.misses,
      peakSlip: this.peakSlip,
      slipSeconds: this.groundSlipTime,
      peakLoad: this.peakLoad,
      peakCurrent: this.peakCurrent,
      energyWh: this.energy / 3600,
      ...headModel.summary(this),
      dropped: this.dropped,
      frames: this.frames,
      distance: this.distance,
      spin_s: this.spinTicks * this.config.dt,
      pivotCommand_s: this.pivotTicks * this.config.dt,
      reverseCommand_s: this.reverseTicks * this.config.dt,
      yawErrorDeg: sensors.read(this)[18],
      airtime_s: this.airtime,
      onCap_s: this.capTime,
      minVoltage_V: this.minVoltage,
      peakSag_V: this.peakSag,
      used_mAh: this.usedMah,
      peakWinding_C: this.peakTemp,
      limitLeft_s: this.motors[0].limitTime,
      limitRight_s: this.motors[1].limitTime,
      copperLoss_J: this.motors[0].heat + this.motors[1].heat,
    };
  }
  export() {
    return {
      format: 'beacon-practice/5',
      trainingMode: this.config.single ? 'single' : 'double',
      controllers: this.controllers,
      rig: this.rig,
      code: this.controllers.some((c) => c.id === 'code') ? this.source : undefined,
      codeError: this.codeError,
      layout: this.layout + 1,
      sequence: this.sequence + 1,
      points_m: this.lamps,
      pairs: this.pairs,
      config: this.config,
      hardware: this.hardware,
      optics: {
        ...Optics,
        focal: this.config.focalPx,
        pitch: this.config.cameraPitch,
        offset: this.rig?.eye[1] ?? Optics.offset,
        heightAGL: 2 * this.config.radius + (this.rig?.eye[2] ?? 0.025),
      },
      elapsed_s: this.time,
      completed: this.done,
      out: this.out,
      summary: this.summary(),
      events: this.events,
      columns: Columns,
      samples: this.trace,
    };
  }
}
if (typeof module !== 'undefined')
  module.exports = {
    Field,
    Model,
    Optics,
    Simulation,
    triggered,
    probeReturn,
    pulse,
    detect,
    dome,
    Profiles,
    Searches,
    States,
    Columns,
  };
