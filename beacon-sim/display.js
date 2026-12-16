'use strict';
// Canvas compatibility views for older GPUs, browser privacy modes and disabled WebGL.
const Display = (() => {
  const simple = new URLSearchParams(location.search).get('view') === '2d';
  const coarse = matchMedia('(pointer: coarse)').matches;
  function gpu() {
    if (simple) return null;
    const canvas = document.createElement('canvas');
    try {
      const options = { antialias: true, alpha: true };
      const context = canvas.getContext('webgl2', options) || canvas.getContext('webgl', options);
      if (!context) return null;
      const gl = new THREE.WebGLRenderer({ canvas, context, ...options });
      gl.setPixelRatio(Math.min(devicePixelRatio, coarse ? 1.35 : 1.75));
      return gl;
    } catch {
      return null;
    }
  }
  function size(el, w, h) {
    const scale = Math.min(2, devicePixelRatio || 1);
    const W = Math.round(w * scale),
      H = Math.round(h * scale);
    if (el.width !== W || el.height !== H) {
      el.width = W;
      el.height = H;
    }
    const c = el.getContext('2d');
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.clearRect(0, 0, w, h);
    return c;
  }
  function flat(host) {
    const el = document.createElement('canvas');
    el.style.cssText = 'width:100%;height:100%;touch-action:pan-y;cursor:default';
    host.replaceChildren(el);
    const views = document.getElementById('views');
    for (const b of views.children) {
      b.hidden = b.dataset.view !== 'top';
      b.classList.toggle('selected', !b.hidden);
    }
    const label = views.querySelector('[data-view=top]');
    label.textContent = '二维兼容';
    label.disabled = true;
    document.getElementById('fitView').hidden = true;
    document.getElementById('hint').textContent = '二维俯视 · 同一动力学模型';
    let dirty = true;
    new ResizeObserver(() => (dirty = true)).observe(host);
    function paint(s, trail) {
      const w = host.clientWidth,
        h = host.clientHeight;
      if (!w || !h) return;
      const c = size(el, w, h),
        k = Math.min((w - 30) / Field.width, (h - 112) / Field.depth),
        x = (v) => (w - k * Field.width) / 2 + v * k,
        y = (v) => (h + k * Field.depth) / 2 + 6 - v * k;
      const rect = (a, b, d, e) => [x(a), y(b + e), d * k, e * k];
      c.fillStyle = '#1b4d87';
      c.fillRect(...rect(0, 0, Field.width, Field.depth));
      c.strokeStyle = '#ffffff26';
      c.lineWidth = 1;
      c.beginPath();
      for (let i = 0; i <= 13; i++) {
        c.moveTo(x(i / 2), y(0));
        c.lineTo(x(i / 2), y(6));
        if (i < 13) {
          c.moveTo(x(0), y(i / 2));
          c.lineTo(x(6.5), y(i / 2));
        }
      }
      c.stroke();
      c.strokeStyle = '#aed4ff';
      c.strokeRect(...rect(0, 0, Field.width, Field.depth));
      const a = Field.start;
      c.fillStyle = '#58e5bf44';
      c.fillRect(...rect(a.cx - a.width / 2, 0, a.width, a.depth));
      c.strokeStyle = '#58e5bf';
      c.strokeRect(...rect(a.cx - a.width / 2, 0, a.width, a.depth));
      function dot(X, Y, r, color) {
        c.beginPath();
        c.arc(X, Y, r, 0, 2 * Math.PI);
        c.fillStyle = color;
        c.fill();
      }
      if (trail) {
        c.beginPath();
        c.strokeStyle = '#65f2d1';
        c.lineWidth = 2;
        for (const r of s.trace) c.lineTo(x(r[1]), y(r[2]));
        c.stroke();
      }
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = 'bold 12px sans-serif';
      s.lamps.forEach(([u, v], i) => {
        const on = s.active.includes(i + 1),
          r = Math.max(9, k * Field.lamp.radius);
        if (on) dot(x(u), y(v), r + 5, '#ff554766');
        dot(x(u), y(v), r, on ? '#ff5348' : '#d2e7fb');
        c.fillStyle = on ? 'white' : '#0d2741';
        c.fillText(i + 1, x(u), y(v));
      });
      c.save();
      c.translate(x(s.x), y(s.y));
      c.rotate(s.yaw);
      const r = Math.max(6, s.config.radius * k);
      dot(0, 0, r + 1.5, '#0c1b30');
      dot(0, 0, r, '#52e9bd');
      c.fillStyle = '#fff';
      c.beginPath();
      c.moveTo(0, -r * 1.9);
      c.lineTo(-r * 0.55, 0);
      c.lineTo(r * 0.55, 0);
      c.fill();
      c.restore();
      dirty = false;
    }
    return {
      paint,
      select() {
        dirty = true;
      },
      get dirty() {
        return dirty;
      },
    };
  }
  // Project each part's local envelope into the same camera used by the selection ray.
  function draft(meshes, getId) {
    const el = document.createElement('canvas');
    let w, h;
    document.getElementById('wsHint').textContent = '二维兼容 · 零件外包络 · 可旋转和选件';
    for (const id of ['wsCut', 'wsSee']) document.getElementById(id).hidden = true;
    const v = new THREE.Vector3();
    return {
      domElement: el,
      setSize(a, b) {
        w = a;
        h = b;
      },
      render(scene, camera) {
        scene.updateMatrixWorld();
        camera.updateMatrixWorld();
        const c = size(el, w, h),
          items = [];
        for (const m of meshes.values()) {
          if (!m.visible) continue;
          const p = m.userData.part;
          const box = new THREE.Box3().setFromObject(m);
          const mid = box.getCenter(new THREE.Vector3()).project(camera);
          const points = [];
          for (const a of [box.min.x, box.max.x])
            for (const b of [box.min.y, box.max.y])
              for (const d of [box.min.z, box.max.z]) {
                v.set(a, b, d).project(camera);
                points.push([((1 + v.x) * w) / 2, ((1 - v.y) * h) / 2]);
              }
          items.push({ p, z: mid.z, points });
        }
        const cross = (a, b, t) => (b[0] - a[0]) * (t[1] - a[1]) - (b[1] - a[1]) * (t[0] - a[0]);
        function hull(points) {
          const out = [];
          for (const t of points) {
            while (out.length >= 2 && cross(out.at(-2), out.at(-1), t) <= 0) out.pop();
            out.push(t);
          }
          out.pop();
          return out;
        }
        for (const { p, points } of items.sort((a, b) => b.z - a.z)) {
          const sel = p.id === getId();
          c.beginPath();
          if (['ball', 'hood', 'cap'].includes(p.k)) {
            const xx = points.map((q) => q[0]),
              yy = points.map((q) => q[1]);
            const minX = Math.min(...xx),
              maxX = Math.max(...xx),
              minY = Math.min(...yy),
              maxY = Math.max(...yy);
            c.ellipse(
              (minX + maxX) / 2,
              (minY + maxY) / 2,
              (maxX - minX) / 2,
              (maxY - minY) / 2,
              0,
              0,
              2 * Math.PI,
            );
            c.fillStyle = p.color + '16';
          } else {
            points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
            for (const q of [...hull(points), ...hull(points.reverse())]) c.lineTo(...q);
            c.closePath();
            c.fillStyle = p.color + 'ba';
          }
          c.fill();
          c.lineWidth = sel ? 2.5 : 1;
          c.strokeStyle = sel ? '#63ffcb' : '#b1ccdd88';
          c.stroke();
        }
      },
    };
  }
  // Keep one-finger native mouse/drag semantics. A second contact owns zoom until both lift.
  function pinch(el, zoom, cancel) {
    const points = new Map();
    let multi = false;
    const distance = () => {
      const [a, b] = points.values();
      return Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY));
    };
    el.addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType !== 'touch') return;
        points.set(e.pointerId, e);
        el.setPointerCapture(e.pointerId);
        if (points.size > 1) {
          multi = true;
          cancel();
        }
        if (multi) e.stopImmediatePropagation();
      },
      true,
    );
    el.addEventListener(
      'pointermove',
      (e) => {
        if (!points.has(e.pointerId)) return;
        const before = points.size === 2 ? distance() : 0;
        points.set(e.pointerId, e);
        if (!multi) return;
        e.stopImmediatePropagation();
        if (before) zoom(distance() / before);
      },
      true,
    );
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
      el.addEventListener(
        event,
        (e) => {
          if (!points.delete(e.pointerId)) return;
          if (!points.size) multi = false;
        },
        true,
      );
  }
  return { gpu, flat, draft, pinch, coarse };
})();
