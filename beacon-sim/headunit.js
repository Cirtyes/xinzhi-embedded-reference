'use strict';
// An independent 1S supply, serial image processor and centroid radio.
// All loads and timings below are engineering estimates, not product ratings.
const HeadUnit = (() => {
  const defaults = {
    headPhysics: 0, // legacy offline/API runs; the web app enables this by default
    headInertiaPct: 58,
    headCapacity: 350,
    headStartPct: 85,
    headR: 0.16,
    magnetArm: 21,
    headBaseW: 0.45,
    cameraW: 0.3,
    extraCameraG: 11,
    ringW: 0.12,
    ringG: 8,
    visionMs: 3,
    visionW: 0.65,
    linkKbps: 250,
  };
  const efficiency = 0.9,
    transmitW = 0.2,
    brownoutV = 3.2;
  const referenceInertia = 0.08 * 0.58 * 0.05 ** 2;
  function describe(p) {
    if (
      ![0, 1].includes(p.headPhysics) ||
      !Object.keys(defaults).every((k) => Number.isFinite(p[k]) && p[k] >= 0) ||
      !p.linkKbps ||
      !p.headCapacity ||
      !p.magnetArm ||
      !p.headInertiaPct ||
      p.headStartPct > 100 ||
      p.headMass <= 0 ||
      p.headRadius <= 0
    )
      throw new RangeError('头部硬件参数无效');
    const cameras = p.searchMode === 3 ? 4 : 1,
      ring = p.searchMode === 2;
    const addedG = p.headPhysics ? (cameras - 1) * p.extraCameraG + (ring ? p.ringG : 0) : 0;
    const headKg = p.headMass + addedG / 1000;
    const inertia =
      ((p.headInertiaPct / 100) * p.headMass + (addedG / 1000) * (ring ? 1 : 0.8 ** 2)) * p.headRadius ** 2;
    const computeMs = p.headPhysics ? cameras * p.visionMs + (ring ? 0.4 : 0) : 0;
    const steadyW = p.headPhysics ? p.headBaseW + cameras * p.cameraW + (ring ? p.ringW : 0) : 0;
    return {
      cameras,
      ring,
      addedG,
      headKg,
      totalKg: p.mass + addedG / 1000,
      inertia,
      yawScale: p.headPhysics ? referenceInertia / inertia : 1,
      pitchScale: p.headPhysics ? 0.08 / headKg : 1,
      computeMs,
      steadyW,
    };
  }
  // One count byte per lens, 16-bit u/v/area, 16-bit ADC channels, 12 B framing.
  function bytes(hw, count) {
    return 12 + hw.cameras + 6 * count + (hw.ring ? 16 : 0);
  }
  function preview(p) {
    const hw = describe(p),
      cpu = (hw.computeMs * p.fps) / 1000;
    const airMs = p.headPhysics ? (bytes(hw, hw.cameras) * 8) / p.linkKbps : 0;
    const air = (airMs * p.fps) / 1000;
    const requestedW = (hw.steadyW + p.visionW * cpu + transmitW * air) / efficiency;
    return { ...hw, cpu, air, airMs, requestedW, nominalMs: p.latency + hw.computeMs + airMs };
  }
  // Piecewise OCV approximation versus remaining fraction. Replace with a measured curve for a real cell.
  function ocv(soc) {
    if (soc < 0.1) return 3.15 + 4.5 * soc;
    if (soc < 0.8) return 3.6 + (soc - 0.1) * 0.4;
    return 3.88 + (soc - 0.8) * 1.6;
  }
  function init(s) {
    const p = s.config,
      soc = p.headStartPct / 100;
    s.hardware = describe(p);
    s.headCell = {
      soc,
      voltage: ocv(soc),
      minVoltage: ocv(soc),
      windowMinV: ocv(soc),
      windowPeakA: 0,
      current: 0,
      energy: 0,
      usedMah: 0,
      peakCurrent: 0,
      lowTime: 0,
      cutoff: false,
      clock: 0,
      cpuEnd: 0,
      txEnd: 0,
      bursts: [],
      cpuSeconds: 0,
      txSeconds: 0,
      cpuDrops: 0,
      txDrops: 0,
      radioDrops: 0,
      outOfOrder: 0,
      delivered: 0,
      delayTotal: 0,
      maxDelay: 0,
      lastBytes: 0,
      lastAirMs: 0,
    };
  }
  // A synchronized set of images either enters the processor now or is discarded.
  // Processing and RF transmission can overlap, but neither has an unbounded FIFO.
  function schedule(s) {
    const h = s.headCell,
      hw = s.hardware,
      t = s.time;
    if (!s.config.headPhysics) return t;
    if (t + 1e-9 < h.cpuEnd) {
      h.cpuDrops++;
      return null;
    }
    h.cpuEnd = t + hw.computeMs / 1000;
    if (h.cpuEnd + 1e-9 < h.txEnd) {
      h.txDrops++;
      return null;
    }
    let count = s.spots.length;
    for (const spots of s.extraSpots) count += spots.length;
    h.lastBytes = bytes(hw, count);
    h.lastAirMs = (h.lastBytes * 8) / s.config.linkKbps;
    h.txEnd = h.cpuEnd + h.lastAirMs / 1000;
    h.bursts.push([h.cpuEnd, h.txEnd]);
    return h.txEnd;
  }
  // Integrate the actual busy windows, including sub-ms transmissions. The load
  // at the cell terminals is constant-power behind an approximate converter.
  function advance(s, dt) {
    const h = s.headCell,
      p = s.config;
    if (!p.headPhysics || h.cutoff) return;
    let start = h.clock;
    const end = start + dt;
    h.clock = end;
    // Split at each transition: averaging short RF bursts over a full millisecond
    // would hide the worst voltage sag and could change the brownout decision.
    while (start < end && !h.cutoff) {
      while (h.bursts.length && h.bursts[0][1] <= start) h.bursts.shift();
      const cpu = start < h.cpuEnd,
        b = h.bursts[0],
        tx = b && start >= b[0];
      const next = Math.min(end, cpu ? h.cpuEnd : end, b ? b[tx ? 1 : 0] : end);
      const duration = next - start;
      if (cpu) h.cpuSeconds += duration;
      if (tx) h.txSeconds += duration;
      const power = (s.hardware.steadyW + (cpu ? p.visionW : 0) + (tx ? transmitW : 0)) / efficiency;
      discharge(h, p, power, duration);
      start = next;
    }
  }
  function discharge(h, p, power, dt) {
    const open = ocv(h.soc),
      disc = open * open - 4 * p.headR * power;
    // High-voltage branch of V = Voc - R*P/V. Collapse at the max-power point.
    h.voltage = (open + Math.sqrt(Math.max(0, disc))) / 2;
    h.current = disc < 0 ? open / (2 * p.headR) : power / h.voltage;
    h.energy += h.current * h.voltage * dt;
    h.usedMah += (h.current * dt) / 3.6;
    h.soc = Math.max(0, p.headStartPct / 100 - h.usedMah / p.headCapacity);
    h.minVoltage = Math.min(h.minVoltage, h.voltage);
    h.peakCurrent = Math.max(h.peakCurrent, h.current);
    h.windowMinV = Math.min(h.windowMinV, h.voltage);
    h.windowPeakA = Math.max(h.windowPeakA, h.current);
    h.lowTime = h.voltage < brownoutV ? h.lowTime + dt : 0;
    if (h.lowTime >= 0.02 - 1e-10 || h.soc <= 0) h.cutoff = true;
  }
  function summary(s) {
    const h = s.headCell,
      hw = s.hardware;
    return {
      runningMass_g: hw.totalKg * 1000,
      runningHead_g: hw.headKg * 1000,
      addedHead_g: hw.addedG,
      headEnergyWh: h.energy / 3600,
      combinedEnergyWh: (s.energy + h.energy) / 3600,
      headMin_V: s.config.headPhysics ? h.minVoltage : null,
      headPeak_A: h.peakCurrent,
      headUsed_mAh: h.usedMah,
      headRemaining_pct: s.config.headPhysics ? h.soc * 100 : null,
      cpuBusy_pct: s.time ? (100 * h.cpuSeconds) / s.time : 0,
      txBusy_pct: s.time ? (100 * h.txSeconds) / s.time : 0,
      cpuDrops: h.cpuDrops,
      txDrops: h.txDrops,
      radioDrops: h.radioDrops,
      outOfOrder: h.outOfOrder,
      receivedFrames: h.delivered,
      meanDelay_ms: h.delivered ? h.delayTotal / h.delivered : null,
      maxDelay_ms: h.delivered ? h.maxDelay : null,
    };
  }
  return { defaults, describe, preview, init, schedule, advance, summary, brownoutV };
})();
if (typeof module !== 'undefined') module.exports = HeadUnit;
