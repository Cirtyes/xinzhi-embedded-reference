// Shared ranges for the sliders, assembly validation and repeatable offline trials.
'use strict';
const BuildSettings = (() => {
  const groups = [
    [
      '运行与发车',
      [
        ['single', '信标模式', 0, 1, 1, ''],
        ['searchMode', '寻灯预设', 0, 3, 1, ''],
        ['speed', '目标速度', 0.3, 2, 0.05, ' m/s'],
        ['gain', '转向增益', 1, 9, 0.1, ''],
        ['offset', '起点横移', -270, 270, 5, ' mm'],
        ['heading', '起始航向', -90, 90, 1, '°'],
        ['timeout', '练习时限', 30, 300, 5, ' s'],
        ['seed', '随机种子', 1, 9999, 1, ''],
      ],
    ],
    [
      '球壳与内架',
      [
        ['radius', '球壳半径', 0.1, 0.145, 0.001, ' m'],
        ['headRadius', '头部半径', 0.035, 0.06, 0.001, ' m'],
        ['wheel', '内轮半径', 0.022, 0.038, 0.001, ' m'],
        ['track', '内轮轮距', 0.08, 0.12, 0.001, ' m'],
        ['mass', '基础整车质量', 0.9, 2.6, 0.00001, ' kg'],
        ['shellMass', '球壳质量', 0.15, 0.5, 0.00001, ' kg'],
        ['cg', '内架重心下偏', 0.02, 0.08, 0.001, ' m'],
        ['cgRight', '内架重心右偏', -35, 35, 0.1, ' mm'],
        ['headMass', '基础头部质量', 0.03, 0.18, 0.00001, ' kg'],
        ['magnet', '磁吸抗剪上限', 0.15, 4, 0.01, ' N'],
        ['tire', '内轮摩擦系数', 0.05, 1.2, 0.01, ''],
        ['friction', '地面摩擦系数', 0.05, 1, 0.01, ''],
        ['capFriction', '灯罩摩擦系数', 0.05, 1, 0.01, ''],
        ['rolling', '滚阻系数', 0.003, 0.05, 0.001, ''],
      ],
    ],
    [
      '头部负载与独立供电',
      [
        ['headPhysics', '头部硬件模型', 0, 1, 1, ''],
        ['headInertiaPct', '基础转动惯量 / mR²', 5, 400, 0.1, '%'],
        ['magnetArm', '磁块等效力臂', 1, 60, 0.1, ' mm'],
        ['extraCameraG', '每个增设镜组', 0, 40, 0.1, ' g'],
        ['ringG', '八向阵列增重', 0, 60, 0.1, ' g'],
        ['headCapacity', '头部电池容量', 50, 1000, 10, ' mAh'],
        ['headStartPct', '头部初始电量', 1, 100, 1, '%'],
        ['headR', '头部电池内阻', 0.02, 1, 0.01, ' Ω'],
        ['headBaseW', '主板与待机功率', 0.1, 3, 0.05, ' W'],
        ['cameraW', '每路相机功率', 0.05, 2, 0.05, ' W'],
        ['ringW', '八向阵列功率', 0.01, 1, 0.01, ' W'],
        ['visionW', '视觉运算增量功率', 0.1, 3, 0.05, ' W'],
        ['visionMs', '单路处理时长', 0.5, 40, 0.5, ' ms'],
        ['linkKbps', '净传输速率', 1, 1000, 1, ' kbit/s'],
      ],
    ],
    [
      '驱动与电源',
      [
        ['voltage', '电池开路电压', 7, 13, 0.1, ' V'],
        ['batteryR', '电源内阻', 0.02, 0.5, 0.01, ' Ω'],
        ['capacity', '剩余可用容量', 10, 5000, 10, ' mAh'],
        ['polarizationR', '极化电阻', 0, 0.4, 0.005, ' Ω'],
        ['recovery', '极化恢复时间常数', 0.1, 12, 0.1, ' s'],
        ['cutoffPct', '欠压阈值 / 初始电压', 55, 98, 1, ' %'],
        ['ampLimit', '单电机电流上限', 0.4, 5, 0.1, ' A'],
        ['trim', '右轮驱动偏差', -12, 12, 0.5, ' %'],
        ['ke', '输出轴反电势常数', 0.05, 0.25, 0.005, ' V·s/rad'],
        ['resistance', '电机电阻', 0.5, 5, 0.05, ' Ω'],
        ['inductance', '绕组电感', 0.05, 5, 0.05, ' mH'],
        ['ambient', '环境与初始温度', 0, 55, 1, ' °C'],
        ['heatCapacity', '单电机等效热容', 1, 60, 1, ' J/K'],
        ['cooling', '单电机散热系数', 0.01, 1, 0.01, ' W/K'],
      ],
    ],
    [
      '编码器、惯导与轮速环',
      [
        ['cpr', '每圈编码计数', 128, 8192, 128, ''],
        ['gyroBias', '航向陀螺零偏', -4, 4, 0.05, ' °/s'],
        ['gyroNoise', '陀螺噪声', 0, 5, 0.05, ' °/s'],
        ['accNoise', '加速度噪声', 0, 1, 0.01, ' m/s²'],
        ['kp', '轮速 Kp', 0, 16, 0.1, ''],
        ['ki', '轮速 Ki', 0, 80, 1, ''],
        ['kd', '微分阻尼 Kd', 0, 0.02, 0.001, ''],
        ['yawK', '角速度反馈', 0, 1, 0.01, ''],
        ['pwmBits', 'PWM 分辨率', 6, 14, 1, ' bit'],
        ['deadband', '驱动死区', 0, 10, 0.5, ' %'],
      ],
    ],
    [
      '相机与无线链路',
      [
        ['cameraPitch', '镜头俯角', 0.18, 0.55, 0.005, ' rad'],
        ['focalPx', '等效焦距', 85, 170, 1, ' px'],
        ['fps', '采集帧率', 10, 50, 5, ' Hz'],
        ['readoutMs', '卷帘扫描 · 0 为全局', 0, 20, 1, ' ms'],
        ['noise', '图像噪声', 0, 35, 1, ''],
        ['glare', '干扰光斑概率', 0, 100, 1, ' %'],
        ['exposure', '曝光时间', 1, 16, 0.5, ' ms'],
        ['threshold', '灰度阈值', 100, 250, 1, ''],
        ['distortion', '径向畸变 k1', -0.09, 0.09, 0.005, ''],
        ['latency', '链路附加延迟', 0, 240, 5, ' ms'],
        ['jitter', '延迟抖动 ±', 0, 120, 1, ' ms'],
        ['loss', '丢包率', 0, 100, 1, ' %'],
      ],
    ],
    [
      '信标与判定',
      [
        ['sensorMM', '有效触发距离', 5, 80, 1, ' mm'],
        ['reflectPct', '球壳相对回波增益', 0, 200, 1, ' %'],
        ['flashHz', '训练脉冲频率', 10, 1000, 1, ' Hz'],
        ['dutyPct', '发光占空比', 1, 100, 1, ' %'],
        ['dwell', '连续触发时间', 5, 300, 5, ' ms'],
        ['switchMs', '换组间隔', 0, 800, 10, ' ms'],
      ],
    ],
  ];

  const settings = groups.flatMap((g) => g[1]);
  function check(parts, precise = false) {
    const lib = typeof module === 'undefined' ? Parts : require('./parts');
    const r = lib.inspect(parts);
    for (const [k, label, min, max, step] of settings) {
      const n = r.values[k];
      if (n === undefined) continue;
      if (!Number.isFinite(n) || n < min - 1e-8 || n > max + 1e-8)
        r.issues.push(`${label}超出模型范围 ${min}–${max}`);
      else {
        // Retain historical mass quantization for old benchmark scripts.
        const unit = precise ? step : ({ mass: 0.01, headMass: 0.005, shellMass: 0.01 }[k] ?? step);
        r.values[k] = +(min + Math.round((n - min) / unit) * unit).toFixed(6);
      }
    }
    return r;
  }
  return { groups, settings, check };
})();
if (typeof module !== 'undefined') module.exports = BuildSettings;
