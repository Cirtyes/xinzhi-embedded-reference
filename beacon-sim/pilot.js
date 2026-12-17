'use strict';
// Controller programs are parsed, never evaluated as host JS. All variables are
// numeric, and the only callable names are in the fixed tables below.
const Pilot = (() => {
  const parser = typeof module === 'undefined' ? acorn : require('./vendor/acorn.min');
  const samples = {
    '完整追光 · 编码越灯': `// 每 5 ms 调用一次，m0 记录还需盲走的米数
if (m0 > 0) {
  m0 -= max(0, travel);
  return [min(speed, 0.52), 0];
}
let best = 999, error = 0, range = 0, pixels = 0;
for (let i = 0; i < n; i++) {
  let x = (u(i) - 160) / 112;
  let y = (v(i) - 90) / 112;
  let forward = cos(0.34) - y * sin(0.34);
  let d = 0.25 * forward / max(0.02, sin(0.34) + y * cos(0.34));
  let e = atan2(x, forward);
  let cost = abs(e) + 0.12 * min(6, d);
  if ((d >= 0.45 || area(i) >= 18) && cost < best) {
    best = cost; error = e; range = d; pixels = area(i);
  }
}
if (best === 999) return [0, 1.85];
if (range < 0.35 && abs(error) < (pixels > 800 ? 0.26 : 0.15)) {
  m0 = range + 0.072;
}
let drive = min(speed, max(0.43, range * 1.04));
return [drive * clamp(1 - abs(error) * 2.8, 0, 1),
        clamp(gain * error, -2.7, 2.7)];`,
    '限速试验 · 改这里看效果': `// 只修改 limit，再按 Ctrl + Enter 比较轨迹
const limit = 0.35;
return [clamp(autoV, -limit, limit), autoW];`,
    '陀螺反馈 · 最大光斑': `if (n === 0) return [0, 1.3];
let target = 0;
for (let i = 1; i < n; i++) {
  if (area(i) > area(target)) target = i;
}
let e = (u(target) - 160) / 112;
return [abs(e) < 0.15 ? 0.52 : 0, e * 4 - gz * 0.002];`,
    '轮速 PI · 直接 PWM': `// 覆写双轮速度环。速度 m/s，角速度 rad/s
let l = autoV * ratio + autoW * track / 2;
let r = autoV * ratio - autoW * track / 2;
m0 = clamp(m0 + (l - vl) * dt, -0.2, 0.2);
m1 = clamp(m1 + (r - vr) * dt, -0.2, 0.2);
return pwm((l * 3.6 + 6 * (l - vl) + 14 * m0) / volts,
           (r * 3.6 + 6 * (r - vr) + 14 * m1) / volts);`,
    '定点旋转 · 不追光': `// 单位 rad/s，正值右转
return [0, 1.2];`,
    '移动寻灯 · 自定弧速': `// 可搭配任一预设。用 arc 调整低速转向的前进量
const arc = 0.23;
if (age < 0) return [0, 0];
if (hasCue) m0 = 0;
else m0 += dt;
if (m0 > 2.85) return [0, 0];
if (abs(autoW) > 0.6 && abs(autoV) < arc) {
  return [autoV < 0 ? -arc : arc, autoW];
}
return [autoV, autoW];`,
    '八向光电 · 自定转向': `// 主场选八向光电；否则沿用当前预设
if (age < 0) return [0, 0];
if (cueCam === 4 && autoV > 0) {
  // 仅由光电管引导时，按最强通道调速
  let peak = 0;
  for (let i = 0; i < 8; i++) peak = max(peak, ir(i));
  let crawl = peak < 150 ? 0.15 : 0.22;
  return [crawl, clamp(cueRad * 3.2, -2.5, 2.5)];
}
return [autoV, autoW];`,
  };
  const ops = {
    '+': (a, b) => a + b,
    '-': (a, b) => a - b,
    '*': (a, b) => a * b,
    '/': (a, b) => a / b,
    '%': (a, b) => a % b,
    '**': (a, b) => a ** b,
    '<': (a, b) => +(a < b),
    '>': (a, b) => +(a > b),
    '>=': (a, b) => +(a >= b),
    '<=': (a, b) => +(a <= b),
    '===': (a, b) => +(a === b),
    '!==': (a, b) => +(a !== b),
    '==': (a, b) => +(a === b),
    '!=': (a, b) => +(a !== b),
  };
  const math = Object.assign(
    Object.create(null),
    Object.fromEntries(
      'min max abs sin cos tan atan atan2 exp sqrt hypot floor ceil round sign log pow'
        .split(' ')
        .map((k) => [k, Math[k]]),
    ),
    { clamp: (x, l, h) => Math.max(l, Math.min(h, x)) },
  );
  const inputs =
    't dt age speed gain travel vl vr encL encR gz gp gr af ar au pitch roll yaw volts n track ratio autoV autoW hasCue cueRad cueCam PI'.split(
      ' ',
    );
  function compile(source) {
    if (typeof source !== 'string' || source.length > 16000) throw Error('源代码上限 16000 字符');
    const ast = parser.parse(source, {
      ecmaVersion: 2022,
      allowReturnOutsideFunction: true,
      locations: true,
    });
    const writable = Array.from({ length: 16 }, (_, i) => 'm' + i),
      names = new Set([...inputs, ...writable]),
      constants = new Set(inputs);
    const fail = (a, msg) => {
      throw Error(`第 ${a.loc.start.line} 行：${msg}`);
    };
    const check = (a, x) => (Number.isFinite(x) ? x : fail(a, '不是有限数，请检查除零、变量和函数输入'));
    const assign = (a) => {
      if (a.type !== 'Identifier' || !names.has(a.name) || constants.has(a.name))
        fail(a, '只能修改已声明的变量或 m0…m15');
      return a.name;
    };
    function expr(a) {
      const f = build(a);
      return (c) => {
        if (--c.$ops < 0) fail(a, '单周期运算超过 8192 次');
        return f(c);
      };
    }
    function build(a) {
      if (!a) throw Error('缺少表达式');
      switch (a.type) {
        case 'Literal':
          if (!['number', 'boolean'].includes(typeof a.value) || !Number.isFinite(+a.value))
            fail(a, '仅支持有限数值和布尔值');
          return () => +a.value;
        case 'Identifier':
          if (!names.has(a.name)) fail(a, '未知变量 ' + a.name);
          return (c) => check(a, c[a.name]);
        case 'UnaryExpression': {
          const v = expr(a.argument);
          if (!['+', '-', '!'].includes(a.operator)) fail(a, '不支持该一元运算');
          return (c) => (a.operator === '!' ? +!v(c) : a.operator === '-' ? -v(c) : v(c));
        }
        case 'LogicalExpression': {
          const l = expr(a.left),
            r = expr(a.right);
          if (a.operator === '&&') return (c) => l(c) && r(c);
          if (a.operator === '||') return (c) => l(c) || r(c);
          break;
        }
        case 'BinaryExpression': {
          const l = expr(a.left),
            r = expr(a.right),
            op = ops[a.operator];
          if (!Object.hasOwn(ops, a.operator)) fail(a, '不支持该运算');
          return (c) => check(a, op(l(c), r(c)));
        }
        case 'ConditionalExpression': {
          const t = expr(a.test),
            y = expr(a.consequent),
            n = expr(a.alternate);
          return (c) => (t(c) ? y(c) : n(c));
        }
        case 'AssignmentExpression': {
          const k = assign(a.left),
            r = expr(a.right);
          if (a.operator === '=') return (c) => (c[k] = r(c));
          if (!['+=', '-=', '*=', '/=', '%='].includes(a.operator)) fail(a, '不支持该赋值');
          return (c) => (c[k] = check(a, ops[a.operator[0]](c[k], r(c))));
        }
        case 'UpdateExpression': {
          const k = assign(a.argument),
            d = a.operator === '++' ? 1 : -1;
          return (c) => {
            const old = c[k];
            c[k] = check(a, old + d);
            return a.prefix ? c[k] : old;
          };
        }
        case 'CallExpression': {
          const k = a.callee.name,
            args = a.arguments.map(expr);
          if (['area', 'u', 'v'].includes(k) && args.length === 1)
            return (c) => c.$spots[args[0](c)]?.[k] ?? 0;
          if (k === 'ir' && args.length === 1) return (c) => c.$ring?.[args[0](c)] ?? 0;
          if (k === 'camN' && args.length === 1) return (c) => c.$cams[args[0](c)]?.length ?? 0;
          if (['camU', 'camV', 'camArea'].includes(k) && args.length === 2) {
            const field = k.slice(3).toLowerCase();
            return (c) => c.$cams[args[0](c)]?.[args[1](c)]?.[field] ?? 0;
          }
          if (!math[k] || a.callee.type !== 'Identifier') fail(a, '仅可调用接口列出的数学和光斑函数');
          return (c) => check(a, math[k](...args.map((f) => f(c))));
        }
      }
      fail(a, '不支持 ' + a.type + '，请参考接口');
    }
    function stmt(a) {
      switch (a.type) {
        case 'EmptyStatement':
          return () => {};
        case 'BlockStatement':
        case 'Program': {
          const fs = a.body.map(stmt);
          return (c) => {
            for (const f of fs) {
              if (--c.$budget < 0) fail(a, '单周期语句超限');
              const result = f(c);
              if (result) return result;
            }
          };
        }
        case 'VariableDeclaration': {
          const fs = a.declarations.map((d) => {
            const k = d.id.name;
            if (!k || names.has(k) || k.startsWith('$')) fail(d, '重复或保留变量名：' + k);
            const r = d.init ? expr(d.init) : () => 0;
            names.add(k);
            if (a.kind === 'const') constants.add(k);
            return (c) => (c[k] = r(c));
          });
          return (c) => {
            for (const f of fs) f(c);
          };
        }
        case 'ExpressionStatement': {
          const f = expr(a.expression);
          return (c) => {
            f(c);
          };
        }
        case 'IfStatement': {
          const test = expr(a.test),
            yes = stmt(a.consequent),
            no = a.alternate ? stmt(a.alternate) : () => {};
          return (c) => (test(c) ? yes(c) : no(c));
        }
        case 'ForStatement': {
          const start = a.init?.type === 'VariableDeclaration' ? stmt(a.init) : expr(a.init),
            test = expr(a.test),
            update = expr(a.update),
            body = stmt(a.body);
          return (c) => {
            for (start(c); test(c); update(c)) {
              if (--c.$loops < 0) fail(a, '单周期循环超过 128 次');
              const r = body(c);
              if (r) return r;
            }
          };
        }
        case 'ReturnStatement': {
          const v = a.argument,
            pwm = v?.type === 'CallExpression' && v.callee.name === 'pwm',
            pair = pwm ? v.arguments : v?.elements;
          if (pair?.length !== 2) fail(a, '请返回 [速度, 角速度] 或 pwm(左, 右)');
          const l = expr(pair[0]),
            r = expr(pair[1]);
          return (c) => [l(c), r(c), pwm];
        }
        default:
          fail(a, '不支持 ' + a.type + '，请用有限 for 循环等数值语句');
      }
    }
    const run = stmt(ast);
    return (s, auto, stale) => {
      const b = s.board,
        p = s.config,
        spots = stale ? [] : s.received.slice(0, 16),
        cue = stale ? null : s.cue;
      const c = Object.assign(Object.create(null), {
        t: s.time,
        dt: p.dt,
        age: stale ? -1 : s.age,
        speed: p.speed,
        gain: p.gain,
        travel: b.travel,
        vl: b.left.v,
        vr: b.right.v,
        encL: b.left.ticks,
        encR: b.right.ticks,
        gz: b.gz,
        gp: b.gp,
        gr: b.gr,
        af: b.af,
        ar: b.ar,
        au: b.au,
        pitch: b.pitch,
        roll: b.roll,
        yaw: b.yaw,
        volts: s.voltage,
        n: spots.length,
        track: p.track,
        ratio: b.ratio,
        autoV: auto[0],
        autoW: auto[1],
        hasCue: +!!cue,
        cueRad: cue?.bearing ?? 0,
        cueCam: cue?.channel ?? -1,
        PI: Math.PI,
        $spots: spots,
        $ring: stale ? null : s.ring,
        $cams: [spots, ...(stale ? [] : s.views.map((view) => view.slice(0, 16)))],
        $loops: 128,
        $budget: 2048,
        $ops: 8192,
      });
      for (const k of writable) c[k] = s.brain[k] ?? 0;
      const out = run(c);
      if (!out) throw Error('有执行路径没有 return');
      for (const k of writable) s.brain[k] = c[k];
      const [l, r, direct] = out,
        clip = (x, m) => math.clamp(x, -m, m);
      if (direct) {
        s.pwmOverride = [clip(l, 1), clip(r, 1)];
        return [0, 0, '代码 PWM'];
      }
      return [clip(l, p.speed), clip(r, 3), '代码控制'];
    };
  }
  return { compile, samples };
})();
if (typeof module !== 'undefined') module.exports = Pilot;
