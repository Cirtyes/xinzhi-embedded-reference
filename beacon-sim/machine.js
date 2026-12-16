'use strict';
const Machine = (() => {
  const T = THREE,
    PI = Math.PI,
    steel = '#adc6de',
    dark = '#112032',
    ink = '#09131f',
    gold = '#ffb44d',
    mint = '#2de0bc',
    white = '#eef6ff';
  const stock = new Map();
  function geo(key, fn) {
    if (!stock.has(key)) stock.set(key, fn());
    return stock.get(key);
  }
  const cube = geo('cube', () => new T.BoxGeometry()),
    sphere = geo('sphere', () => new T.SphereGeometry(0.5, 36, 24)),
    dome = geo('dome', () => new T.SphereGeometry(0.5, 64, 36, 0, PI * 2, 0, PI / 2).rotateX(PI / 2));
  const cap = geo('cap', () =>
    new T.LatheGeometry(
      Array.from({ length: 25 }, (_, i) => new T.Vector2(i / 48, 1 - (i / 24) ** 2)).reverse(),
      72,
    ).rotateX(PI / 2),
  );
  const cylinder = (n) => geo('c' + n, () => new T.CylinderGeometry(0.5, 0.5, 1, n).rotateX(PI / 2));
  function make(p, see = true, lite = false) {
    const root = new T.Group(),
      [w, h, d] = p.d,
      shape = Parts.catalog[p.k].shape,
      c = p.color;
    root.userData.part = p;
    root.position.fromArray(p.pos);
    root.rotation.set(...p.rot.map((v) => (v * PI) / 180), 'ZYX');
    function mesh(g, col, x, y, z, sx, sy, sz, alpha = 1) {
      const material = new T.MeshStandardMaterial({
        color: col,
        roughness: col === steel ? 0.32 : 0.51,
        metalness: [steel, gold].includes(col) ? 0.45 : 0.09,
        side: alpha === 1 ? T.FrontSide : T.DoubleSide,
        transparent: alpha < 1,
        opacity: alpha,
        depthWrite: alpha === 1,
      });
      const m = new T.Mesh(g, material);
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      root.add(m);
      return m;
    }
    const box = (...a) => mesh(cube, ...a),
      disc = (col, x, y, z, a, b, n = 32) => mesh(cylinder(n), col, x, y, z, a, a, b),
      ax = (col, x, y, z, a, b) => {
        const m = disc(col, x, y, z, a, b);
        m.rotation.y = PI / 2;
        return m;
      },
      eye = (col, x, y, z, a, b) => {
        const m = disc(col, x, y, z, a, b);
        m.rotation.x = -PI / 2;
        return m;
      };
    function ring(col, x, y, z, size, t) {
      const ratio = Math.max(0.002, Math.min(0.42, Math.round((t / size) * 500) / 1000));
      const g = geo('ring' + ratio, () => new T.TorusGeometry(0.5 - ratio, ratio, 10, 96));
      return mesh(g, col, x, y, z, size, size, t / (2 * ratio));
    }
    function circle(n, r, fn) {
      for (let i = 0; i < n; i++) {
        const a = (i * 2 * PI) / n;
        fn(r * Math.cos(a), r * Math.sin(a), a, i);
      }
    }
    if (p.mesh) {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(MeshData.decode(p.mesh), 3));
      g.computeVertexNormals();
      g.userData.local = true;
      const m = mesh(g, c, 0, 0, 0, w, h, d);
      m.material.side = T.DoubleSide;
      return root;
    }
    switch (shape) {
      case 'dome':
        mesh(dome, c, 0, 0, 0, w, h, d * 2, see ? (p.k === 'ball' ? 0.105 : 0.19) : 1);
        ring(p.k === 'ball' ? steel : mint, 0, 0, 0, w, 1.1);
        if (p.k === 'ball') {
          for (const y of [-1, 1]) {
            const line = mesh(
              geo('arc', () => new T.TorusGeometry(0.5, 0.003, 6, 64, PI)),
              y === 1 ? mint : white,
              0,
              0,
              0,
              w,
              w,
              w,
            );
            line.rotation.set(PI / 2, 0, 0);
            line.rotateY((PI / 4) * y);
          }
        }
        break;
      case 'cap':
        mesh(cap, c, 0, 0, 0, w, h, d, see ? 0.15 : 0.88);
        ring(c, 0, 0, 1, w, 2);
        break;
      case 'plate':
        box(c, 0, 0, 0, w, h, d);
        for (const i of [-1, 1])
          for (const j of [-1, 1]) {
            disc(steel, i * w * 0.414, j * h * 0.41, d / 2, 4, 0.25);
            disc(ink, i * w * 0.414, j * h * 0.41, d / 2 + 0.2, 2.8, 0.24);
          }
        break;
      case 'wheel': {
        mesh(
          geo('tire', () => {
            const s = new T.Shape();
            s.absarc(0, 0, 0.48, 0, PI * 2, false);
            const hole = new T.Path();
            hole.absarc(0, 0, 0.332, 0, PI * 2, true);
            s.holes.push(hole);
            return new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 36 })
              .translate(0, 0, -0.5)
              .rotateY(PI / 2);
          }),
          c,
          0,
          0,
          0,
          w,
          h,
          d,
        );
        if (!lite)
          circle(36, h * 0.479, (y, z, a, i) => {
            const m = box(i % 3 === 0 ? '#39495b' : c, 0, y, z, w * 1.03, h * 0.042, h * 0.062);
            m.rotation.x = a;
          });
        break;
      }
      case 'hub':
        ax(c, 0, 0, 0, h, w);
        for (const s of [-1, 1]) {
          ax(dark, (s * w) / 2, 0, 0, h * 0.48, 1);
          ax(steel, s * (w / 2 + 0.55), 0, 0, h * 0.33, 1.2);
          ax(ink, s * (w / 2 + 1.2), 0, 0, h * 0.12, 0.3);
          circle(8, h * 0.365, (y, z) => ax(dark, (s * w) / 2, y, z, h * 0.17, 0.6));
        }
        break;
      case 'gear':
      case 'motor':
      case 'shaft':
      case 'enc':
      case 'bearing':
        ax(c, 0, 0, 0, h, w);
        for (const i of [-1, 1]) ax(shape === 'enc' ? gold : dark, i * w * 0.41, 0, 0, h * 1.02, w * 0.08);
        if (shape === 'motor') {
          circle(10, h * 0.491, (y, z, a) => (box('#52738b', 0, y, z, w * 0.5, 1, h * 0.1).rotation.x = a));
          box(gold, 0, 0, h / 2, w * 0.27, 3, 1);
        }
        if (shape === 'bearing') ax(dark, 0, 0, 0, h * 0.58, w + 0.2);
        break;
      case 'post':
      case 'round':
        mesh(cylinder(48), c, 0, 0, 0, w, h, d);
        if (shape === 'post') {
          for (const s of [-1, 1]) disc(gold, 0, 0, s * d * 0.46, w * 1.2, d * 0.065, 6);
        } else if (p.k === 'magnet') disc('#758aa1', 0, 0, d * 0.51, w * 0.64, 0.23);
        break;
      case 'caster':
        mesh(sphere, c, 0, 0, 0, w, h, d);
        disc(steel, 0, 0, d * 0.27, w * 1.2, d * 0.38);
        break;
      case 'sphere':
        mesh(sphere, c, 0, 0, 0, w, h, d);
        break;
      case 'ring':
        ring(c, 0, 0, 0, w, d).scale.y = h;
        break;
      case 'angle':
        box(c, 0, 0, -d / 2 + 1, w, h, 2);
        box(c, 0, -h / 2 + 1, 0, w, 2, d);
        for (const i of [-1, 1]) disc(ink, w * i * 0.32, 0, -d / 2 + 2, 3, 0.2);
        break;
      case 'board':
      case 'camera': {
        box(c, 0, 0, 0, w, h, d);
        const z = d / 2,
          a = Math.min(w, h) * 0.4;
        for (const i of [-1, 1])
          for (const j of [-1, 1]) {
            disc(gold, w * 0.427 * i, h * 0.41 * j, z, Math.min(3, a * 0.5), 0.2);
            disc(ink, w * 0.427 * i, h * 0.41 * j, z + 0.14, Math.min(2, a * 0.31), 0.2);
          }
        if (shape === 'camera') {
          box(ink, 0, 0, z + 2, 14, 14, 4);
          disc(steel, 0, 0, z + 4, 13, 1);
          disc('#176ca5', 0, 0, z + 5, 10, 1.5);
          break;
        }
        box(ink, 0, 0, z + 0.8, a, a, 1.6);
        box('#3c5063', 0, 0, z + 1.64, a * 0.58, a * 0.14, 0.1);
        if (lite) break;
        for (const i of [-1, 1]) {
          for (let j = -3; j < 4; j++) {
            const v = (a * j) / 8;
            box(steel, v, i * a * 0.54, z + 0.3, a * 0.064, a * 0.13, 0.55);
            box(steel, i * a * 0.54, v, z + 0.3, a * 0.13, a * 0.064, 0.55);
            box('#60b897', v, i * h * 0.32, z + 0.04, 0.21, h * 0.18, 0.08);
            box(gold, v, i * h * 0.437, z + 0.23, a * 0.09, a * 0.13, 0.48);
            box(ink, v, i * h * 0.437, z + 0.6, a * 0.055, a * 0.07, 0.6);
          }
          for (let j = -2; j <= 2; j++) {
            box(steel, i * w * 0.33, h * j * 0.118, z + 0.51, w * 0.111, h * 0.062, 1);
            box(j % 2 ? gold : ink, i * w * 0.33, h * j * 0.118, z + 0.57, w * 0.078, h * 0.067, 1.1);
          }
        }
        if (p.k === 'driver') for (let i = 0; i < 5; i++) box(steel, (i - 2) * 2.5, 0, z + 3, 1, 13, 5);
        break;
      }
      case 'lens':
      case 'filter':
        eye(c, 0, 0, 0, w, h);
        if (shape === 'lens') {
          for (const i of [-1, 1]) eye(steel, 0, i * h * 0.36, 0, w * 1.02, h * 0.09);
          eye(ink, 0, h * 0.5, 0, w * 0.84, 0.6);
          eye('#198eae', 0, h * 0.54, 0, w * 0.55, 0.7);
        } else {
          eye('#213d61', 0, h * 0.53, 0, w * 0.8, 0.16);
          eye(mint, -w * 0.16, h * 0.65, w * 0.12, w * 0.18, 0.17);
        }
        break;
      case 'battery':
        box(c, 0, 0, 0, w, h, d);
        for (const i of [-1, 1]) {
          box(dark, i * w * 0.405, 0, 0, w * 0.12, h + 0.5, d + 0.45);
          box(i > 0 ? '#fa653b' : dark, w * 0.28 * i, h * 0.5, 0, w * 0.1, 2, d * 0.4);
        }
        box(white, 0, 0, d / 2, w * 0.57, h * 0.57, 0.28);
        for (let i = 0; i < 4; i++)
          box(
            i === 0 ? c : dark,
            -w * 0.06,
            h * (0.17 - 0.11 * i),
            d / 2 + 0.18,
            w * (0.4 - i * 0.055),
            h * 0.057,
            0.14,
          );
        break;
      case 'bolt': {
        const [pitch, head] = { 2: [0.4, 3.8], 2.5: [0.45, 4.5], 3: [0.5, 5.5], 4: [0.7, 7] }[w] || [
          w / 6,
          1.8 * w,
        ];
        disc(c, 0, 0, -d / 2, w * 0.82, d);
        if (!lite) {
          const turns = Math.min(64, Math.max(1, Math.round(d / pitch)));
          const thread = geo(
            'thread' + turns,
            () =>
              new T.TubeGeometry(
                new T.CatmullRomCurve3(
                  Array.from(
                    { length: turns * 12 + 1 },
                    (_, i) =>
                      new T.Vector3(
                        0.43 * Math.cos((PI * i) / 6),
                        0.43 * Math.sin((PI * i) / 6),
                        i / (turns * 12) - 0.5,
                      ),
                  ),
                ),
                turns * 12,
                0.066,
                5,
                false,
              ),
          );
          mesh(thread, c, 0, 0, -d / 2, w, w, d);
        }
        disc(c, 0, 0, w / 2, head, w);
        disc('#d7e6f0', 0, 0, w, head * 0.94, 0.06);
        if (p.k === 'bolt') disc(ink, 0, 0, w + 0.04, head * 0.51, 0.08, 6);
        else
          for (const a of [0, PI / 2]) box(dark, 0, 0, w + 0.05, head * 0.67, w * 0.23, 0.1).rotation.z = a;
        break;
      }
      case 'washer':
      case 'nut':
        disc(c, 0, 0, 0, w, d, shape === 'nut' ? 6 : 28);
        disc(dark, 0, 0, 0, w * 0.53, d + 0.1);
        break;
      case 'sensor':
        disc(c, 0, 0, 0, w, d);
        disc(steel, 0, 0, d / 2, w * 0.94, 0.5);
        for (const i of [-1, 1]) disc(i > 0 ? ink : '#532b61', w * i * 0.204, 0, d / 2 + 0.6, w * 0.37, 1);
        break;
      case 'led':
        disc(white, 0, 0, -d * 0.32, w, d * 0.38);
        mesh(sphere, c, 0, 0, 0, w * 0.91, h * 0.91, d);
        break;
      case 'wire':
        mesh(
          geo(
            'wire',
            () =>
              new T.TubeGeometry(
                new T.CatmullRomCurve3([
                  new T.Vector3(0, 0, -0.5),
                  new T.Vector3(3, 4, -0.22),
                  new T.Vector3(3, 5, 0.24),
                  new T.Vector3(0, 0, 0.5),
                ]),
                32,
                0.48,
                8,
                false,
              ),
          ),
          c,
          0,
          0,
          0,
          w,
          h,
          d,
        );
        break;
      case 'plug':
        box(c, 0, 0, 0, w, h, d);
        for (const i of [-1, 1]) disc(dark, w * 0.23 * i, 0, d / 2, h * 0.56, 0.4);
        break;
      case 'switch':
        box(ink, 0, 0, 0, w, h, d);
        box(c, w * 0.14, 0, d * 0.6, w * 0.42, h * 0.72, d * 0.41);
        break;
      case 'chip':
        for (let i = -3; i < 4; i++) box(steel, w * i * 0.118, 0, 0, w * 0.07, h * 1.14, d * 0.45);
        box(c, 0, 0, 0, w, h, d);
        break;
      default:
        box(c, 0, 0, 0, w, h, d);
    }
    return root;
  }
  function release(g) {
    g.traverse((o) => {
      if (o.material) o.material.dispose();
      if (o.isLineSegments || o.geometry?.userData.local) o.geometry.dispose();
    });
    g.clear();
  }
  function race(rig) {
    const root = new T.Group(),
      body = new T.Group(),
      head = new T.Group(),
      shell = new T.Group(),
      wheels = [];
    root.scale.setScalar(0.001);
    root.add(body, head, shell);
    for (const p of rig.parts) {
      if (p.group === 'beacon') continue;
      const m = make(p, true, true);
      if (p.group === 'head')
        m.position.z += rig.parts.find((t) => t.group === 'shell' && t.k === 'ball').d[0] / 2;
      ({ body, head, shell })[p.group].add(m);
      if (['wheel', 'hub', 'shaft'].includes(p.k)) wheels.push([m, m.position.x > 0 ? 1 : 0, m.rotation.x]);
    }
    return {
      root,
      update(s) {
        shell.quaternion.fromArray(s.shellQ);
        head.rotation.set(-s.tilt, s.roll * 0.55, -s.headYaw, 'ZXY');
        body.rotation.set(s.pitch, s.roll, -s.yaw, 'ZXY');
        for (const [m, i, a] of wheels) m.rotation.x = a - s.wheelAngles[i];
      },
    };
  }
  return { make, release, race };
})();
