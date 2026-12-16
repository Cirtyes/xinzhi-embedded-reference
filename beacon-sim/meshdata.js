'use strict';
// Unit-box coordinates: signed 16-bit XYZ per vertex, 3 vertices per triangle.
// Compact enough to persist a small STL within a standalone assembly JSON.
const MeshData = (() => {
  function encode(vertices) {
    if (vertices.length < 9 || vertices.length % 9 || vertices.length > 900000)
      throw Error('STL 需包含 1–100000 个三角面');
    const lo = [Infinity, Infinity, Infinity],
      hi = lo.map((n) => -n);
    for (const [i, v] of vertices.entries()) {
      if (!Number.isFinite(v)) throw Error('STL 有无效坐标');
      const k = i % 3;
      lo[k] = Math.min(lo[k], v);
      hi[k] = Math.max(hi[k], v);
    }
    const d = hi.map((v, i) => Math.max(0.1, +(v - lo[i]).toFixed(4)));
    if (d.some((x) => x > 2000)) throw Error('按毫米导入，单边不可超过 2000 mm');
    const buffer = new ArrayBuffer(vertices.length * 2),
      view = new DataView(buffer);
    for (const [i, v] of vertices.entries()) {
      const k = i % 3;
      view.setInt16(
        2 * i,
        Math.round(65534 * ((v - lo[k]) / (hi[k] - lo[k] || 1) - 0.5)) * (hi[k] === lo[k] ? 0 : 1),
        true,
      );
    }
    const raw = new Uint8Array(buffer);
    let str = '';
    for (let i = 0; i < raw.length; i += 16384) str += String.fromCharCode(...raw.subarray(i, i + 16384));
    return { d, mesh: btoa(str) };
  }
  function decode(mesh) {
    const str = atob(mesh),
      out = new Float32Array(str.length / 2);
    for (let i = 0; i < out.length; i++) {
      const n = str.charCodeAt(2 * i) + 256 * str.charCodeAt(2 * i + 1);
      out[i] = (n >= 32768 ? n - 65536 : n) / 65534;
    }
    return out;
  }
  function parse(bytes) {
    if (bytes.byteLength < 84 || bytes.byteLength > 12000000) throw Error('需有效 STL，最大 12 MB');
    const n = new DataView(bytes).getUint32(80, true),
      ascii = new TextDecoder().decode(bytes.slice(0, 12)).trimStart().startsWith('solid');
    if ((84 + n * 50 === bytes.byteLength && n > 100000) || (!ascii && 84 + n * 50 !== bytes.byteLength))
      throw Error('STL 面数过多或文件长度不符');
    const geo = new OfflineSTL().parse(bytes);
    try {
      return encode(geo.attributes.position.array);
    } finally {
      geo.dispose();
    }
  }
  return { encode, decode, parse };
})();
if (typeof module !== 'undefined') module.exports = MeshData;
