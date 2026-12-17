'use strict';
const Parts = (() => {
  const sections = { body: '内车架', head: '头部', shell: '转动球壳', beacon: '信标' };
  const catalog = Object.create(null);
  function add(key, name, shape, color, d, g, labels, props = [], sizes = []) {
    catalog[key] = {
      name,
      shape,
      variants: labels.split('|').map((label, i) => ({
        label,
        color,
        d: sizes[i] || d,
        g: Array.isArray(g) ? g[i] : +(g * [1, 0.82, 1.18][i]).toFixed(2),
        ...props[i],
      })),
    };
  }
  const steel = '#afc5d9',
    black = '#253248',
    teal = '#13b9a8',
    gold = '#eda648',
    blue = '#1758ad',
    green = '#08796b',
    white = '#edf6ff',
    red = '#fb573e';
  add(
    'ball',
    '滚动半球',
    'dome',
    '#a1ddff',
    [240, 240, 120],
    [154, 133, 170, 195, 225],
    'PC Ø240|PETG Ø220|PC Ø250|PC Ø270|PC Ø290',
    [{ friction: 0.57 }, { friction: 0.49 }, { friction: 0.62 }, { friction: 0.57 }, { friction: 0.57 }],
    [null, [220, 220, 110], [250, 250, 125], [270, 270, 135], [290, 290, 145]],
  );
  add(
    'seal',
    '锁合环',
    'ring',
    teal,
    [239, 239, 3],
    [12, 10, 14, 15, 16],
    '弹性 Ø239|轻型 Ø219|加厚 Ø249|弹性 Ø269|弹性 Ø289',
    [],
    [null, [219, 219, 2], [249, 249, 4], [269, 269, 3], [289, 289, 3]],
  );
  add(
    'hood',
    '头罩',
    'dome',
    white,
    [100, 100, 50],
    [18, 13, 23],
    'ABS 100|尼龙 90|PC 110',
    [],
    [null, [90, 90, 45], [110, 110, 55]],
  );
  add('disk', '安装盘', 'round', black, [85, 85, 2], 7, '碳板|镂空尼龙|铝板', [
    {},
    { color: teal },
    { color: steel },
  ]);
  add('deck', '承载底板', 'plate', black, [83, 124, 4], 68, '碳纤维|玻纤|铝合金', [
    {},
    { color: '#236485' },
    { color: steel },
  ]);
  add('post', '支撑杆', 'post', steel, [6, 6, 128], 7, '铝管|碳管|不锈钢', [
    {},
    { color: black },
    { color: '#dce8ef' },
  ]);
  add(
    'wheel',
    '驱动轮胎',
    'wheel',
    black,
    [16, 64, 64],
    [31, 24, 36],
    '硅胶 Ø64|海绵 Ø56|橡胶 Ø72',
    [{ tire: 0.75 }, { tire: 0.62, color: '#536175' }, { tire: 0.9, color: '#1c2730' }],
    [null, [14, 56, 56], [17, 72, 72]],
  );
  add('hub', '轮毂', 'hub', gold, [18, 44, 44], 14, '铝合金|尼龙|黄铜', [
    {},
    { color: teal },
    { color: '#cb8423' },
  ]);
  add(
    'motor',
    '直流电机',
    'motor',
    steel,
    [27, 25, 25],
    [62, 54, 68],
    '25 型 · 标准|25 型 · 高速|25 型 · 高扭',
    [
      { ke: 0.115, resistance: 2.35, inductance: 0.65, heatCapacity: 12 },
      { ke: 0.085, resistance: 1.85, inductance: 0.4, heatCapacity: 10, color: blue },
      { ke: 0.145, resistance: 2.8, inductance: 0.95, heatCapacity: 14, color: '#3e567b' },
    ],
  );
  add('gear', '减速箱', 'gear', gold, [11, 25, 25], 21, '行星 20:1|直齿 15:1|行星 25:1', [
    { ratio: 1 },
    { ratio: 0.75, color: steel },
    { ratio: 1.25, color: teal },
  ]);
  add(
    'shaft',
    '输出轴',
    'shaft',
    steel,
    [22, 4, 4],
    2,
    'D 轴 4|光轴 3|六角 5',
    [],
    [null, [20, 3, 3], [25, 5, 5]],
  );
  add(
    'bearing',
    '滚珠轴承',
    'bearing',
    steel,
    [4, 12, 12],
    3,
    '604|623|625',
    [],
    [null, [4, 10, 10], [5, 16, 16]],
  );
  add('encoder', '编码器', 'enc', green, [3, 19, 19], 4, '霍尔 2048|光电 1024|磁编 4096', [
    { cpr: 2048 },
    { cpr: 1024, color: blue },
    { cpr: 4096, color: red },
  ]);
  add('weight', '配重', 'plate', '#566579', [50, 22, 12], [92, 40, 118], '钢块|铝块|黄铜块', [
    {},
    { color: steel },
    { color: gold },
  ]);
  add(
    'battery',
    '动力电池',
    'battery',
    '#234a82',
    [66, 35, 22],
    [191, 139, 218],
    '3S · 11.4 V|2S · 7.6 V|3S · 12.6 V',
    [
      { voltage: 11.4, batteryR: 0.13, capacity: 1500 },
      { voltage: 7.6, batteryR: 0.09, capacity: 1200, color: teal },
      { voltage: 12.6, batteryR: 0.16, capacity: 2200, color: red },
    ],
    [null, [62, 34, 18], [70, 36, 24]],
  );
  add(
    'cell',
    '小型锂电',
    'battery',
    steel,
    [34, 19, 6],
    10,
    '1S 350|1S 250|1S 500',
    [
      { headCapacity: 350, headR: 0.16 },
      { headCapacity: 250, headR: 0.22 },
      { headCapacity: 500, headR: 0.12 },
    ],
    [null, [28, 18, 6], [38, 22, 7]],
  );
  add(
    'magnet',
    '磁吸块',
    'round',
    '#c1cddd',
    [14, 14, 4],
    [4, 3, 5],
    '标准 · 0.55 N|小型 · 0.35 N|强磁 · 0.80 N',
    [{ force: 0.55 }, { force: 0.35 }, { force: 0.8 }],
    [null, [12, 12, 3], [16, 16, 5]],
  );
  add(
    'caster',
    '随动滚珠',
    'caster',
    white,
    [8, 8, 8],
    1,
    'POM Ø8|钢珠 Ø6|尼龙 Ø10',
    [],
    [null, [6, 6, 6], [10, 10, 10]],
  );
  add('camera', '图像模组', 'camera', green, [24, 20, 5], 5, '灰度全局快门|灰度卷帘|高速单色', [
    { noise: 7, fps: 25, readoutMs: 0, cameraW: 0.3 },
    { noise: 12, fps: 25, readoutMs: 16, color: blue, cameraW: 0.2 },
    { noise: 4, fps: 50, readoutMs: 0, color: black, cameraW: 0.45 },
  ]);
  add(
    'lens',
    '镜头',
    'lens',
    black,
    [17, 13, 17],
    5,
    '广角 112 px|超广 90 px|窄角 148 px',
    [{ focalPx: 112 }, { focalPx: 90 }, { focalPx: 148 }],
    [null, [16, 10, 16], [18, 17, 18]],
  );
  add('filter', '光学滤片', 'filter', '#622e62', [13, 1, 13], 0.3, '红外长通|窄带|透明', [
    { gain: 1 },
    { gain: 0.86, color: '#204487' },
    { gain: 1.05, color: '#54ccc3' },
  ]);
  add('bracket', '固定角码', 'angle', steel, [22, 13, 14], 3, '折弯铝|尼龙|钢件', [
    {},
    { color: teal },
    { color: black },
  ]);
  add(
    'cpu',
    '控制主板',
    'board',
    green,
    [67, 45, 2],
    [24, 19.68, 28.32, 24],
    'TC264 类|RT1064 类|STM32 类|NXP i.MX RT1180 系列',
    [{}, { color: blue }, { color: black }, { color: '#17785d', rt1180: true }],
  );
  add('vision', '视觉处理板', 'board', blue, [38, 26, 1.6], 6, 'M7 类|双核 RISC-V 类|端侧视觉模组', [
    { visionMs: 3, visionW: 0.65 },
    { visionMs: 4, visionW: 0.55, color: green },
    { visionMs: 1.5, visionW: 1, color: black },
  ]);
  add(
    'radio',
    '无线收发',
    'board',
    '#193756',
    [22, 13, 1.6],
    2,
    '2.4 G · 40 ms|低延迟 · 15 ms|低功耗 · 65 ms',
    [
      { latency: 40, linkKbps: 250 },
      { latency: 15, linkKbps: 1000, color: green },
      { latency: 65, linkKbps: 125, color: blue },
    ],
  );
  add(
    'imu',
    '惯导模块',
    'board',
    '#683dcc',
    [17, 15, 1.6],
    [3, 2.46, 3.54, 3, 3],
    '六轴 · 标准|六轴 · 低噪|九轴 · 经济|ST LSM6DSV16XTR|ST LSM6DSRTR',
    [
      { gyroNoise: 0.45 },
      { gyroNoise: 0.2, color: blue },
      { gyroNoise: 0.9, color: green },
      { gyroNoise: 0.45, st: true, color: '#244b8a' },
      { gyroNoise: 0.45, st: true, color: '#356fad' },
    ],
  );
  add('driver', '电机驱动', 'board', '#a53539', [61, 30, 2], 18, '双桥 2.8 A|双桥 1.8 A|双桥 4 A', [
    { ampLimit: 2.8 },
    { ampLimit: 1.8, color: green },
    { ampLimit: 4, color: black },
  ]);
  for (const [key, name, d, l] of [
    ['buck', '稳压模块', [24, 15, 2], '同步降压|线性稳压|升降压'],
    ['charger', '充电管理', [18, 12, 2], 'USB-C|触点充电|平衡接口'],
    ['display', '显示模块', [27, 20, 2], 'OLED|LCD|数码管'],
    ['receiver', '信标通信', [21, 12, 1], '射频|蓝牙|串口'],
    ['debug', '调试接口', [16, 9, 2], 'SWD|串口|JTAG'],
    ['ir', '光电探头板', [14, 10, 2], '光敏管|光电二极管|线阵'],
    ['bms', '电池保护', [28, 11, 2], '2S|3S|单节'],
    ['ledDriver', '恒流驱动', [26, 14, 1.2], '单路|双路|四路'],
  ])
    add(key, name, 'board', green, d, 4, l, [{}, { color: blue }, { color: '#6044ac' }]);
  add('servo', '舵机', 'motor', blue, [26, 13, 13], 12, '微型|金属齿|数字型', [
    {},
    { color: gold },
    { color: black },
  ]);
  add('base', '灯底板', 'round', '#172d45', [254, 254, 1], 114, 'ABS|PET|铝板', [
    {},
    { color: blue },
    { color: steel },
  ]);
  add('cap', '透光灯罩', 'cap', '#ff745d', [260, 260, 15], 102, '乳白透红|红色扩散|磨砂透明', [
    { gain: 1 },
    { gain: 0.9, color: red },
    { gain: 1.08, color: white },
  ]);
  add('lightboard', '信标 PCB', 'round', green, [186, 186, 1.2], 44, '环形 FR4|铝基|玻纤', [
    {},
    { color: steel },
    { color: blue },
  ]);
  add('sensor', '反射检测', 'sensor', black, [15, 15, 9.5], 2, '58 mm|40 mm|80 mm', [
    { reach: 58 },
    { reach: 40, color: blue },
    { reach: 80, color: green },
  ]);
  add('led', '信标发光管', 'led', red, [5, 5, 3], 0.2, '红外标准|红外高亮|红外低功耗', [
    { gain: 1 },
    { gain: 1.22, color: '#ff8d45' },
    { gain: 0.7, color: '#be294e' },
  ]);
  add(
    'bolt',
    '内六角螺钉',
    'bolt',
    steel,
    [3, 3, 8],
    [0.64, 0.23, 0.4, 1.43, 0.89, 0.52],
    'M3×8|M2×6|M2.5×6|M4×10|M3×12|M3×6',
    [],
    [null, [2, 2, 6], [2.5, 2.5, 6], [4, 4, 10], [3, 3, 12], [3, 3, 6]],
  );
  add(
    'cross',
    '十字螺钉',
    'bolt',
    '#66778d',
    [2, 2, 6],
    [0.22, 0.31, 0.53],
    'M2×6|M2.5×5|M3×6',
    [],
    [null, [2.5, 2.5, 5], [3, 3, 6]],
  );
  for (const [k, n, z, g] of [
    ['nut', '六角螺母', 2, 0.21],
    ['washer', '平垫圈', 0.5, 0.09],
    ['spacer', '铜柱', 12, 1.5],
    ['insert', '热熔螺母', 4, 0.45],
  ])
    add(
      k,
      n,
      k === 'washer' ? 'washer' : 'nut',
      k === 'nut' || k === 'washer' ? steel : gold,
      [5.5, 5.5, z],
      g,
      'M3|M2|M2.5',
      [],
      [null, [4, 4, z * 0.8], [5, 5, z * 0.9]],
    );
  for (const [k, n, l, d, c, g] of [
    ['plug', '接插件', 'XT30|PH2.0|排针', [11, 6, 5], gold, 1],
    ['switch', '电源开关', '拨动|按键|滑动', [10, 6, 5], red, 1],
    ['fuse', '保险器', '自恢复|贴片|插片', [8, 4, 3], gold, 0.4],
    ['buzzer', '蜂鸣器', '有源|无源|贴片', [10, 10, 5], black, 1],
    ['resistor', '电阻', '0603|0805|1206', [1.6, 0.8, 0.45], black, 0.01],
    ['capacitor', '电容', '陶瓷|电解|钽', [3, 2, 1], gold, 0.04],
    ['chip', '集成电路', 'QFN|QFP|SOP', [7, 7, 1.6], black, 0.2],
    ['wire', '导线', '硅胶红|硅胶黑|信号黄', [2, 2, 54], red, 1],
    ['tie', '扎带', '尼龙|魔术贴|硅胶', [4, 40, 1], black, 0.6],
    ['pad', '减震垫', '泡棉|硅胶|橡胶', [20, 18, 2], black, 1],
    ['free', '自定义方件', '树脂|铝材|碳纤维', [20, 20, 5], teal, 3],
    ['round', '自定义圆柱', '树脂|铝材|碳纤维', [18, 18, 8], teal, 3],
    ['ring', '自定义环', '树脂|铝材|碳纤维', [20, 20, 3], teal, 3],
    ['sphere', '自定义球', '树脂|铝材|碳纤维', [12, 12, 12], teal, 3],
  ])
    add(
      k,
      n,
      ['round', 'ring', 'sphere', 'plug', 'wire', 'switch', 'chip'].includes(k) ? k : 'box',
      c,
      d,
      g,
      l,
      [{}, { color: k === 'wire' ? black : steel }, { color: k === 'wire' ? gold : '#485474' }],
    );
  const tools = {
    紧固: [
      '内六角 1.5 / 2 / 2.5 / 3 mm',
      '十字 PH00 / PH0 / PH1',
      '套筒 4 / 5 / 5.5 / 7 mm',
      '扭矩起子 / 精密批头',
      '尖嘴钳 / 平口钳 / 镊子',
    ],
    尺寸与加工: [
      '游标卡尺 / 数显卡尺',
      '千分尺 / 塞尺 / 角尺',
      '电子秤 / 弹簧测力计',
      '台钳 / 手钻 / 台钻',
      '丝锥 / 倒角刀 / 锉刀',
      '切割垫 / 手锯 / 美工刀',
      '3D 打印机 / 热熔嵌件头',
    ],
    线束与焊接: [
      '恒温烙铁 / 热风台',
      '吸锡带 / 吸锡器 / 助焊剂',
      '剥线钳 / 斜口钳 / 压线钳',
      '热缩管 / 绝缘胶带 / 扎带',
      '防静电垫 / 护目镜 / 排烟器',
    ],
    测量与调试: [
      '万用表 / 直流钳表',
      '示波器 / 逻辑分析仪',
      '限流稳压电源 / 电子负载',
      '平衡充电器 / 电池检测仪',
      '串口适配器 / 调试探针',
      '转速表 / 红外观察卡 / 照度计',
    ],
  };
  const spec = (p) => catalog[p.k].variants[p.i];
  function create(id, k, group, pos = [0, 0, 0], i = 0, rot = [0, 0, 0]) {
    const v = catalog[k].variants[i];
    return {
      id,
      k,
      group,
      i,
      pos: pos.map((n) => (n === 0 ? 0 : n)),
      rot: [...rot],
      d: [...v.d],
      g: v.g,
      color: v.color,
      name: catalog[k].name,
    };
  }
  function replace(p, i) {
    delete p.mesh;
    Object.assign(p, create(p.id, p.k, p.group, p.pos, i, p.rot), { name: p.name });
  }
  function preset() {
    const all = [];
    let group = 'body';
    const put = (k, x, y, z, i = 0, rot = [0, 0, 0]) =>
      all.push(create(all.length + 1, k, group, [x, y, z], i, rot));
    const ring = (n, r, fn) => {
      for (let i = 0; i < n; i++) {
        const a = (i * 360) / n;
        fn(
          +(r * Math.sin((a * Math.PI) / 180)).toFixed(3),
          +(r * Math.cos((a * Math.PI) / 180)).toFixed(3),
          a,
        );
      }
    };
    put('deck', 0, 0, -54);
    put('weight', 0, 28, -76);
    put('weight', 0, -28, -76);
    put('battery', 0, -29, -40);
    put('driver', 0, 30, -47);
    put('cpu', 0, 5, -14, 3);
    put('imu', 0, 35, -14, 3);
    put('radio', 0, -34, -14);
    put('buck', -23, -34, -14);
    put('plug', 24, -32, -11);
    put('switch', 24, -46, -10);
    put('disk', 0, 0, 106);
    put('disk', 0, 0, 28);
    for (const x of [-1, 1]) {
      put('motor', 17 * x, 0, -73);
      put('encoder', 2 * x, 0, -73);
      put('gear', 36 * x, 0, -73);
      put('shaft', 51 * x, 0, -73);
      put('bearing', 43 * x, 0, -73);
      put('wheel', 52 * x, 0, -73);
      put('hub', 52 * x, 0, -73);
      put('wire', x * 28, 24, 6, x < 0 ? 0 : 1, [0, 0, 0]);
      for (const y of [-1, 1]) {
        put('post', x * 21, y * 21, 42);
        put('bolt', x * 21, y * 21, 108);
        put('washer', x * 21, y * 21, 107.5);
        put('nut', x * 21, y * 21, 25);
        put('spacer', x * 34, y * 46, -36);
        put('spacer', x * 34, y * 46, -24);
        put('bolt', x * 34, y * 46, -16);
        put('bracket', x * 25, y * 14, -63, 0, [180, 0, 0]);
        put('cross', x * 33, y * 53, -51);
      }
    }
    ring(3, 21, (x, y) => put('magnet', x, y, 110));
    group = 'shell';
    put('ball', 0, 0, 0);
    put('ball', 0, 0, 0, 0, [180, 0, 0]);
    put('seal', 0, 0, 0);
    group = 'head';
    put('hood', 0, 0, 7);
    put('disk', 0, 0, 6);
    put('ring', 0, 0, 8);
    Object.assign(all.at(-1), { d: [98, 98, 3], name: '头罩压圈' });
    put('cell', 0, -19, 13);
    put('vision', 0, -2, 22);
    put('radio', 0, -14, 31);
    put('camera', 0, 30, 31, 0, [-109.48, 0, 0]);
    put('lens', 0, 47, 25, 0, [-19.48, 0, 0]);
    put('filter', 0, 53.6, 22.7, 0, [-19.48, 0, 0]);
    put('bracket', 0, 26, 14);
    put('switch', 0, -34, 11);
    ring(3, 21, (x, y) => put('magnet', x, y, 3));
    ring(3, 34, (x, y) => put('caster', -x, -y, 0));
    for (const x of [-1, 1])
      for (const y of [-1, 1]) {
        put('spacer', x * 16, y * 10, 15, 1);
        put('bolt', x * 16, y * 10, 23, 1);
        put('washer', x * 16, y * 10, 22.8, 1);
        put('cross', x * 29, y * 24, 8);
      }
    group = 'beacon';
    put('base', 0, 0, 0.5);
    put('cap', 0, 0, 0);
    put('lightboard', 0, 0, 1.7);
    put('receiver', 0, -23, 3);
    put('ledDriver', 0, 19, 3);
    put('buck', 0, 0, 3);
    put('plug', -27, 1, 5);
    put('switch', 27, 1, 5);
    ring(3, 54, (x, y) => put('sensor', x, y, 7.7));
    ring(24, 78, (x, y) => put('led', x, y, 3.9));
    ring(12, 38, (x, y) => put('led', x, y, 3.9));
    ring(6, 88, (x, y) => put('cross', x, y, 3, 1));
    return all;
  }
  function validate(a) {
    if (!Array.isArray(a) || a.length > 600) throw Error('文档应包含 0–600 件');
    const ids = new Set();
    let meshSize = 0;
    return a.map((p) => {
      if (
        !p ||
        !Number.isSafeInteger(p.id) ||
        p.id < 1 ||
        p.id > 1e8 ||
        ids.has(p.id) ||
        typeof p.k !== 'string' ||
        !catalog[p.k] ||
        !Number.isInteger(p.i) ||
        !spec(p) ||
        !Object.hasOwn(sections, p.group) ||
        typeof p.group !== 'string' ||
        typeof p.name !== 'string' ||
        p.name.length > 60 ||
        typeof p.color !== 'string' ||
        !/^#[0-9a-f]{6}$/i.test(p.color) ||
        !Number.isFinite(p.g) ||
        p.g < 0 ||
        p.g > 5000
      )
        throw Error('零件标识、规格或质量异常');
      for (const k of ['pos', 'rot', 'd'])
        if (
          !Array.isArray(p[k]) ||
          p[k].length !== 3 ||
          p[k].some((n) => !Number.isFinite(n) || Math.abs(n) > 2000 || (k === 'd' && n < 0.1))
        )
          throw Error('坐标或尺寸无效');
      if (p.mesh !== undefined) {
        if (
          typeof p.mesh !== 'string' ||
          !p.mesh.length ||
          p.mesh.length % 24 ||
          p.mesh.length > 2400000 ||
          (meshSize += p.mesh.length) > 4800000 ||
          !/^[A-Za-z0-9+/]+$/.test(p.mesh)
        )
          throw Error('STL 数据异常或总计超过 20 万三角面');
      }
      ids.add(p.id);
      const { id, k, i, group, name, pos, rot, d, g, color } = p;
      return { id, k, i, group, name, pos, rot, d, g, color, ...(p.mesh ? { mesh: p.mesh } : {}) };
    });
  }
  // Squared distance averaged over the part, about the head's vertical axis.
  // Thin hemispherical cover and circular plate/rim; otherwise a rotated solid box.
  function radialMoment(p) {
    const [x, y] = p.pos,
      [w, d, h] = p.d;
    const [rx, ry] = p.rot.map((deg) => (deg * Math.PI) / 180);
    const z = [-Math.sin(ry), Math.cos(ry) * Math.sin(rx), Math.cos(ry) * Math.cos(rx)];
    const axis = (w * w) / 4;
    let self;
    if (!p.mesh && p.k === 'hood') self = (2 * axis) / 3;
    else if (!p.mesh && ['disk', 'ring', 'magnet'].includes(p.k)) {
      const transverse = axis / (p.k === 'ring' ? 2 : 4);
      self = transverse * (1 + z[2] ** 2) + ((h * h) / 12) * (1 - z[2] ** 2);
    } else self = [w, d, h].reduce((sum, n, i) => sum + (n * n * (1 - z[i] ** 2)) / 12, 0);
    return p.g * (x * x + y * y + self);
  }
  function inspect(a) {
    const inGroup = (g) => a.filter((p) => p.group === g),
      mass = (g) => inGroup(g).reduce((s, p) => s + p.g, 0);
    const head = mass('head'),
      body = mass('body'),
      shell = mass('shell'),
      total = head + body + shell;
    const cg = -inGroup('body').reduce((s, p) => s + p.g * p.pos[2], 0) / (body || 1),
      issues = [],
      notes = [];
    const get = (k, g = 'body') => inGroup(g).filter((p) => p.k === k);
    const rig = { parts: a, holes: [] };
    const result = { total, head, body, shell, cg, issues, notes, rig, values: {} };
    for (const [g, needs] of Object.entries({
      shell: { ball: 2 },
      body: {
        wheel: 2,
        motor: 2,
        gear: 2,
        encoder: 2,
        driver: 1,
        battery: 1,
        imu: 1,
        cpu: 1,
        magnet: -1,
        radio: 1,
      },
      head: { lens: 1, camera: 1, hood: 1, magnet: -1, radio: 1, cell: 1 },
      beacon: { cap: 1, sensor: 3, led: -1 },
    }))
      for (const [k, n] of Object.entries(needs))
        if (n < 0 ? !get(k, g).length : get(k, g).length !== n)
          issues.push(`${sections[g]} · ${catalog[k].name}需${n < 0 ? '至少 1' : n}件`);
    if (issues.length) return result;
    const v = (k, g) => spec(get(k, g)[0]);
    const [l, r] = get('wheel').sort((a, b) => a.pos[0] - b.pos[0]),
      [top, bottom] = get('ball', 'shell'),
      lens = get('lens', 'head')[0],
      cap = get('cap', 'beacon')[0];
    const rad = top.d[0] / 2,
      track = r.pos[0] - l.pos[0];
    const pole = (p) => [
      Math.sin((p.rot[1] * Math.PI) / 180) * Math.cos((p.rot[0] * Math.PI) / 180),
      -Math.sin((p.rot[0] * Math.PI) / 180),
      Math.cos((p.rot[1] * Math.PI) / 180) * Math.cos((p.rot[0] * Math.PI) / 180),
    ];
    if (Math.abs(pole(top)[2] + pole(bottom)[2]) > 0.001 || Math.abs(pole(top)[2]) < 0.999)
      issues.push('上下半球需水平合拢且朝向相反');
    if (
      [top, bottom].some(
        (p) => p.d[0] !== 2 * rad || p.d[1] !== 2 * rad || p.d[2] !== rad || p.pos.some(Boolean),
      )
    )
      issues.push('两半球须同径、同心且位于原点');
    if (l.d[1] !== r.d[1] || l.d[1] !== l.d[2] || r.d[1] !== r.d[2]) issues.push('两轮须为等径圆轮');
    if (cap.d.join() !== '260,260,15' || cap.pos.some(Boolean) || cap.rot.some(Boolean))
      issues.push('赛场灯罩需位于原点、Ø260 × 15 mm 且水平');
    if (get('sensor', 'beacon').some((p) => Math.hypot(...p.pos.slice(0, 2)) > 120))
      issues.push('探头超出灯面');
    if (get('led', 'beacon').some((p) => Math.hypot(p.pos[0], p.pos[1]) > 130))
      issues.push('发光管超出灯面');
    for (const k of ['motor', 'gear', 'encoder', 'wheel'])
      if (get(k)[0].i !== get(k)[1].i) issues.push(`左右${catalog[k].name}须同规格`);
    if (
      Math.abs(l.pos[0] + r.pos[0]) > 1 ||
      [l, r].some(
        (p) =>
          Math.abs(p.pos[1]) > 1 ||
          Math.abs(p.pos[2] - p.d[1] / 2 + Math.sqrt(Math.max(0, (rad - 3) ** 2 - (track / 2) ** 2))) > 2,
      )
    )
      notes.push('内轮偏离理论接触点，上场按对称接触计算');
    if (inGroup('body').some((p) => Math.hypot(...p.pos) > rad - 3)) notes.push('存在中心超出球内壁的零件');
    const sensor = get('sensor', 'beacon'),
      led = get('led', 'beacon');
    rig.holes = sensor.map((p) => [p.pos[0] / 1000, p.pos[1] / 1000, spec(p).reach / 1000]);
    if (
      sensor.some((p) => Math.abs(Math.hypot(...p.pos.slice(0, 2)) - 54) > 0.1) ||
      sensor.some(
        (p, i) =>
          Math.abs(
            Math.hypot(p.pos[0] - sensor[(i + 1) % 3].pos[0], p.pos[1] - sensor[(i + 1) % 3].pos[1]) -
              54 * Math.sqrt(3),
          ) > 0.2,
      )
    )
      notes.push('探头偏离上届三孔位置：仅作自定义训练');
    const flux = led.reduce((s, p) => s + spec(p).gain, 0);
    rig.emitter = [0, 1].map((i) => led.reduce((s, p) => s + p.pos[i] * spec(p).gain, 0) / flux / 1000);
    rig.light =
      (flux / 36) * v('cap', 'beacon').gain * (get('filter', 'head')[0] ? v('filter', 'head').gain : 1);
    rig.eye = [...lens.pos.map((n) => n / 1000), (lens.rot[2] * Math.PI) / 180];
    // Greedy 1:1 association: no magnet can provide its rated force to two mates.
    // Relative loss vs. the 9 mm nominal face gap, not a magnetic field solver.
    const upper = get('magnet', 'head'),
      lower = get('magnet');
    const candidates = [];
    for (const a of upper)
      for (const b of lower) {
        const gap = rad + a.pos[2] - b.pos[2] - (a.d[2] + b.d[2]) / 2;
        const offset = Math.hypot(a.pos[0] - b.pos[0], a.pos[1] - b.pos[1]);
        const alignment = Math.abs(pole(a)[2] * pole(b)[2]);
        const efficiency = (alignment * (13 / (Math.max(9, gap) + 4)) ** 2) / (1 + (offset / 8) ** 2);
        const force = Math.min(spec(a).force, spec(b).force) * efficiency;
        candidates.push({ a: a.id, b: b.id, gap, offset, force });
      }
    const paired = new Set();
    rig.magnets = candidates
      .sort((a, b) => b.force - a.force)
      .filter((m) => {
        if (paired.has(m.a) || paired.has(m.b)) return false;
        paired.add(m.a);
        paired.add(m.b);
        return true;
      });
    const magnet = rig.magnets.reduce((sum, m) => sum + m.force, 0);
    const magnetArm =
      rig.magnets.reduce((sum, m) => {
        const [x, y] = upper.find((p) => p.id === m.a).pos;
        return sum + m.force * Math.hypot(x, y);
      }, 0) / (magnet || 1);
    if (magnetArm < 5) notes.push('磁块靠近中心，抗扭力臂很小（按至少 1 mm 估算）');
    if (rig.magnets.some((m) => m.gap < 3)) issues.push('配对磁块面间距小于假设壳厚 3 mm');
    if (magnet < 0.15) issues.push('有效磁吸不足，检查磁块间距、偏心及方向');
    if (paired.size !== upper.length + lower.length) notes.push('未配对磁块不计入抗剪力');
    if (rig.magnets.some((m) => m.gap > 10 || m.offset > 2))
      notes.push('磁块存在间隙增大或错位，已折减抗剪力');
    if (!v('cpu').rt1180) notes.push('主控不是 RT1180 系列');
    if (!v('imu').st) notes.push('惯导未选用 LSM6DSV16XTR / LSM6DSRTR');
    result.cgRight = inGroup('body').reduce((sum, p) => sum + p.g * p.pos[0], 0) / (body || 1);
    result.height =
      rad * 2 + Math.max(...inGroup('head').map((p) => p.pos[2] + p.d[2] * (p.k === 'hood' ? 1 : 0.5)));
    if (rad > 135 || result.height > 350) notes.push('超出编辑稿标称尺寸，请复核公差和实物包络');
    if (result.height > 370) notes.push('估算高度超过 370 mm');
    if (Math.abs(result.cgRight) > track * 0.1) notes.push('内架横向偏载明显，检查配重');
    const vision = get('vision', 'head').length ? v('vision', 'head') : catalog.vision.variants[0];
    if (!get('vision', 'head').length) notes.push('未安装独立视觉板，按基础处理参数估算');
    const headRadius = get('hood', 'head')[0].d[0] / 2;
    const headInertiaPct =
      (100 * inGroup('head').reduce((sum, p) => sum + radialMoment(p), 0)) / (head * headRadius ** 2);
    const motor = v('motor'),
      battery = v('battery');
    result.values = {
      mass: total / 1000,
      headMass: head / 1000,
      shellMass: shell / 1000,
      cg: cg / 1000,
      cgRight: result.cgRight,
      radius: rad / 1000,
      headRadius: headRadius / 1000,
      headInertiaPct,
      track: track / 1000,
      wheel: l.d[1] / 2000,
      magnet,
      magnetArm: Math.max(1, magnetArm),
      headCapacity: v('cell', 'head').headCapacity,
      headR: v('cell', 'head').headR,
      cameraW: v('camera', 'head').cameraW,
      visionMs: vision.visionMs,
      visionW: vision.visionW,
      linkKbps: Math.min(v('radio').linkKbps, v('radio', 'head').linkKbps),
      tire: v('wheel').tire,
      friction: v('ball', 'shell').friction,
      ke: motor.ke * v('gear').ratio,
      resistance: motor.resistance,
      inductance: motor.inductance,
      heatCapacity: motor.heatCapacity,
      capacity: battery.capacity,
      voltage: battery.voltage,
      batteryR: battery.batteryR,
      ampLimit: v('driver').ampLimit,
      cpr: v('encoder').cpr,
      gyroNoise: v('imu').gyroNoise,
      noise: v('camera', 'head').noise,
      fps: v('camera', 'head').fps,
      readoutMs: v('camera', 'head').readoutMs,
      latency: Math.max(v('radio').latency, v('radio', 'head').latency),
      focalPx: v('lens', 'head').focalPx,
      cameraPitch: (-lens.rot[0] * Math.PI) / 180,
      sensorMM: spec(sensor[0]).reach,
    };
    return result;
  }
  return { sections, catalog, tools, spec, create, replace, preset, validate, inspect };
})();
if (typeof module !== 'undefined') module.exports = Parts;
