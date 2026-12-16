'use strict';
const buildTracker = (() => {
  let compiled;
  return function () {
    if (!compiled) {
      const data = typeof module === 'undefined' ? trackerBytes : require('./tracker-bytes');
      compiled = new WebAssembly.Module(Uint8Array.from(atob(data), (x) => x.charCodeAt(0)));
    }
    const c = new WebAssembly.Instance(compiled).exports;
    c.reset_tracker();
    return (spots, config, travel) => {
      const n = Math.min(spots.length, 16);
      for (let i = 0; i < n; i++) {
        const p = spots[i];
        c.set_spot(i, p.u, p.v, p.area);
      }
      const phase = c.control(n, travel, config.speed, config.gain);
      const speed = c.speed_out(),
        turn = c.turn_out();
      if (!Number.isFinite(speed + turn)) throw Error('C 控制器输出非有限数值');
      return [
        Math.max(-2, Math.min(2, speed)),
        Math.max(-3, Math.min(3, turn)),
        ['搜索', '对准', '追光', '越灯'][phase] || 'C 控制',
      ];
    };
  };
})();
if (typeof module !== 'undefined') module.exports = buildTracker;
