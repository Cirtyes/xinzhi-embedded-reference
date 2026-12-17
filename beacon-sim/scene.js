'use strict';
function buildScene(host, labels) {
  const T = THREE,
    scene = new T.Scene(),
    V = (...args) => new T.Vector3(...args);
  const renderer = Display.gpu();
  if (!renderer) return Display.flat(host);
  host.append(renderer.domElement);
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
  const chase = new T.PerspectiveCamera(52, 1, 0.012, 70);
  const light = new T.DirectionalLight(0xfff8ed, 2.4);
  light.position.set(-4, -3, 8);
  scene.add(light, new T.HemisphereLight(0xe8f6ff, 0x9ba5c5, 1.85));
  const surface = (color, props) => new T.MeshStandardMaterial({ color, roughness: 0.56, ...props });
  const flat = (color, props) => new T.MeshBasicMaterial({ color, ...props });
  const put = (root, obj, x = 0, y = 0, z = 0) => {
    obj.position.set(x, y, z);
    root.add(obj);
    return obj;
  };
  const mesh = (root, geo, mat, ...args) => put(root, new T.Mesh(geo, mat), ...args);
  const box = (root, sz, mat, ...pos) => mesh(root, new T.BoxGeometry(...sz), mat, ...pos);
  const disc = (root, r, h, mat, ...pos) =>
    mesh(root, new T.CylinderGeometry(r, r, h, 48).rotateX(Math.PI / 2), mat, ...pos);
  const ring = (root, r, d, mat, ...pos) => mesh(root, new T.TorusGeometry(r, d, 10, 80), mat, ...pos);
  const group = (root, ...args) => put(root, new T.Group(), ...args);
  const { width: W, depth: D, start, lamp } = Field;
  function texture(w, h, paint) {
    const el = document.createElement('canvas');
    el.width = w;
    el.height = h;
    paint(el.getContext('2d'));
    const tex = new T.CanvasTexture(el);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }
  const floor = texture(1664, 1536, (c) => {
    const g = c.createLinearGradient(0, 0, 1664, 1536);
    g.addColorStop(0, '#204672');
    g.addColorStop(0.65, '#1d5084');
    g.addColorStop(1, '#143660');
    c.fillStyle = g;
    c.fillRect(0, 0, 1664, 1536);
    const detail = randomStream(319);
    const pixels = c.getImageData(0, 0, 1664, 1536);
    for (let n = 0; n < pixels.data.length; n += 4) {
      const v = (detail() - 0.5) * 17;
      for (let i = 0; i < 3; i++) pixels.data[n + i] += v;
    }
    c.putImageData(pixels, 0, 0);
    for (const [x, y] of [
      [510, 920],
      [1190, 535],
    ]) {
      const light = c.createRadialGradient(x, y, 0, x, y, 800);
      light.addColorStop(0, '#9ed8ff2d');
      light.addColorStop(1, '#9ed8ff00');
      c.fillStyle = light;
      c.fillRect(0, 0, 1664, 1536);
    }
    c.lineWidth = 1.6;
    for (let j = 0; j <= 26; j++) {
      c.strokeStyle = j % 4 ? '#b0dcff0e' : '#c0dfff24';
      c.beginPath();
      c.moveTo(j * 64, 0);
      c.lineTo(j * 64, 1536);
      c.stroke();
      c.beginPath();
      c.moveTo(0, 1536 - j * 64);
      c.lineTo(1664, 1536 - j * 64);
      c.stroke();
    }
    c.strokeStyle = '#baddff';
    c.lineWidth = 6;
    c.strokeRect(4, 4, 1656, 1528);
    c.fillStyle = '#d7edff';
    for (let i = 0; i < 26; i++) {
      let len = i % 4 ? 10 : 20;
      for (const y of [7, 1529 - len]) c.fillRect(i * 64 - 2, y, 4, len);
      for (const x of [7, 1657 - len]) c.fillRect(x, 1536 - i * 64 - 2, len, 4);
    }
    const startX = (start.cx - start.width / 2) * 256,
      sy = 1536 - start.depth * 256;
    c.fillStyle = '#46e7bf47';
    c.fillRect(startX, sy, start.width * 256, start.depth * 256);
    c.strokeStyle = '#83ffdc';
    c.lineWidth = 6;
    c.strokeRect(startX, sy, start.width * 256, start.depth * 256 - 3);
    c.font = 'bold 27px sans-serif';
    c.textAlign = 'center';
    c.fillStyle = '#abffe7';
    c.fillText('发车区', 832, sy - 22);
  });
  box(scene, [W + 0.045, D + 0.045, 0.115], surface(0x253a58), W / 2, D / 2, -0.062);
  box(scene, [W + 0.04, D + 0.04, 0.012], flat(0x7195bd), W / 2, D / 2, -0.018);
  mesh(scene, new T.PlaneGeometry(W, D), flat(0xffffff, { map: floor }), W / 2, D / 2, 0);
  // Off-mat scenery is purely visual. Only the measured rectangle enters the referee.
  const room = group(scene);
  const wood = texture(512, 512, (c) => {
    const random = randomStream(49);
    for (let i = 0; i < 16; i++) {
      c.fillStyle = `hsl(32,28%,${35 + random() * 8}%)`;
      c.fillRect(0, i * 32, 512, 31);
      for (let j = 0; j < 80; j++) {
        c.fillStyle = '#48321a16';
        c.fillRect(random() * 512, i * 32 + random() * 31, random() * 90, 1);
      }
    }
  });
  wood.wrapS = wood.wrapT = T.RepeatWrapping;
  wood.repeat.set(8, 8);
  mesh(room, new T.PlaneGeometry(24, 24), surface(0xf4efeb, { map: wood }), W / 2, D / 2, -0.028);
  const fabric = surface(0x21344a),
    trim = surface(0x435872);
  for (const side of [-1, 1])
    for (const axis of [0, 1]) {
      const wall = group(room, W / 2, D / 2);
      wall.rotation.z = (axis * Math.PI) / 2;
      box(wall, [17, 0.16, 5], fabric, 0, side * 8, 2.46);
      box(wall, [17, 0.18, 0.12], trim, 0, side * 8, 0.06);
      for (let j = -7; j <= 7; j++) box(wall, [0.07, 0.22, 5], trim, j, side * 8, 2.46);
    }
  const glow = texture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, '#fff');
    g.addColorStop(0.45, '#ffffff86');
    g.addColorStop(1, '#fff0');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const lampMat = surface(0xbfd2e2, { roughness: 0.35 }),
    litMat = surface(0xff7651, { emissive: 0xff301a, emissiveIntensity: 0.75 }),
    dark = surface(0x132337),
    metal = surface(0xa4bfd8, { metalness: 0.48 });
  const lamps = Array.from({ length: 7 }, () => {
    const root = group(scene),
      r = lamp.radius;
    mesh(
      root,
      new T.PlaneGeometry(0.41, 0.41),
      flat(0x061528, { map: glow, transparent: true, opacity: 0.8, depthWrite: false }),
      0.01,
      0.008,
      0.0003,
    );
    disc(root, r, 0.002, metal, 0, 0, 0.001);
    const cap = mesh(
      root,
      new T.LatheGeometry(
        Array.from({ length: 21 }, (_, i) => new T.Vector2((r * i) / 20, dome((r * i) / 20))).reverse(),
        48,
      ).rotateX(Math.PI / 2),
      lampMat,
    );
    cap.geometry.computeVertexNormals();
    const halo = mesh(
      root,
      new T.PlaneGeometry(0.76, 0.76),
      flat(0xff4331, { map: glow, transparent: true, opacity: 0.85, depthWrite: false }),
      0,
      0,
      0.003,
    );
    const rim = ring(root, 0.16, 0.007, flat(0xff9789), 0, 0, 0.006);
    const inner = ring(root, 0.099, 0.006, flat(0xffd6ad), 0, 0, 0.009);
    const holes = lamp.holes.map(([x, y]) =>
      disc(root, lamp.holeRadius, 0.002, dark, x, y, dome(0.054) + 0.001),
    );
    const leds = mesh(
      root,
      new T.PlaneGeometry(2 * r, 2 * r),
      flat(0xffefbf, { transparent: true, depthWrite: false }),
      0,
      0,
      0.0155,
    );
    return { root, cap, halo, rim, inner, holes, leds };
  });
  const robot = group(scene),
    shell = group(robot),
    base = group(robot),
    head = group(robot);
  const white = surface(0xeaf2fa),
    teal = surface(0x16c7a9),
    amber = surface(0xffac36),
    lens = flat(0x5dfbe6);
  const glass = surface(0x96e6ff, {
    transparent: true,
    opacity: 0.32,
    roughness: 0.17,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const r = Model.radius;
  mesh(shell, new T.SphereGeometry(r, 64, 42), glass);
  ring(shell, r, 0.002, white);
  ring(shell, r, 0.0012, metal).rotation.y = Math.PI / 2;
  for (const sign of [-1, 1]) ring(shell, 0.099, 0.0015, teal, sign * 0.068, 0, 0).rotation.y = Math.PI / 2;
  box(base, [0.085, 0.118, 0.014], dark, 0, 0, -0.047);
  box(base, [0.074, 0.096, 0.006], teal, 0, 0, -0.034);
  box(base, [0.047, 0.057, 0.026], surface(0x273b4d), 0, -0.009, -0.017);
  for (let i = 0; i < 5; i++) box(base, [0.007, 0.015, 0.006], amber, 0.026 - i * 0.013, 0.031, -0.028);
  const wheels = [];
  for (const side of [-1, 1]) {
    const a = (side * Model.track) / 2;
    const wheel = disc(base, Model.wheel, 0.016, dark, a, 0, -0.072);
    wheels.push(wheel);
    disc(wheel, 0.021, 0.018, amber);
    disc(wheel, 0.008, 0.019, metal);
    box(wheel, [0.005, 0.016, 0.02], dark, 0, 0.01, 0);
    disc(base, 0.004, 0.125, metal, side * 0.022, 0, 0.035);
  }
  disc(base, 0.036, 0.009, dark, 0, 0, 0.1);
  disc(base, 0.031, 0.007, amber, 0, 0, 0.108);
  disc(head, 0.042, 0.008, dark, 0, 0, r + 0.003);
  const hood = new T.SphereGeometry(Model.headRadius, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(
    Math.PI / 2,
  );
  mesh(head, hood, white, 0, 0, r + 0.007);
  ring(head, 0.049, 0.003, teal, 0, 0, r + 0.01);
  const eye = disc(head, 0.014, 0.018, dark, 0, 0.042, r + 0.023);
  eye.rotation.x = -Math.PI / 2 - Optics.pitch;
  disc(eye, 0.009, 0.004, metal, 0, 0, 0.01);
  disc(eye, 0.007, 0.004, dark, 0, 0, 0.012);
  disc(eye, 0.003, 0.002, lens, 0, 0, 0.015);
  // Extra optics are schematic overlays, not edits to the user's CAD assembly.
  const attachments = group(robot),
    diodes = group(attachments),
    cameras = group(attachments);
  ring(diodes, 0.05, 0.0015, dark);
  for (let i = 0; i < 8; i++) {
    const pod = group(diodes);
    pod.rotation.z = (-i * Math.PI) / 4;
    box(pod, [0.009, 0.005, 0.007], dark, 0, 0.049, 0);
    disc(pod, 0.0024, 0.002, amber, 0, 0.052, 0).rotation.x = -Math.PI / 2;
  }
  const optics = Array.from({ length: 3 }, (_, i) => {
    const mount = group(cameras);
    mount.rotation.z = (-(i + 1) * Math.PI) / 2;
    const optic = group(mount);
    box(optic, [0.024, 0.02, 0.005], teal, 0, 0, -0.014);
    disc(optic, 0.0085, 0.013, dark);
    disc(optic, 0.0065, 0.001, metal, 0, 0, 0.0065);
    disc(optic, 0.0055, 0.001, lens, 0, 0, 0.007);
    return optic;
  });
  const shadow = mesh(
    scene,
    new T.PlaneGeometry(0.48, 0.48),
    flat(0x071120, { map: glow, transparent: true, depthWrite: false, opacity: 0.95 }),
  );
  const arrow = mesh(scene, new T.ConeGeometry(0.052, 0.107, 3).rotateY(Math.PI), flat(0x85ffdb));
  const pathGeo = new T.BufferGeometry(),
    pathAttr = new T.BufferAttribute(new Float32Array(30000 * 3), 3);
  pathGeo.setAttribute('position', pathAttr);
  const path = new T.Line(pathGeo, new T.LineBasicMaterial({ color: 0x7affcd }));
  scene.add(path);
  path.frustumCulled = false;
  let drawn = 0,
    lastSim = null;
  const badges = Array.from({ length: 9 }, (_, i) => {
    const el = document.createElement('div');
    el.className = 'marker' + (i > 6 ? ' measure' : '');
    el.textContent = i === 7 ? '6.50 m' : i === 8 ? '6.00 m' : i + 1;
    labels.append(el);
    return el;
  });
  let w = 0,
    h = 0,
    azimuth = 0,
    pitch = 0,
    zoom = 1,
    view = 'orbit',
    drag = null,
    dirty = true;
  function select(id) {
    view = id;
    azimuth = view === 'body' ? 2.5 : view === 'rail' ? 0.58 : 0;
    pitch = view === 'body' ? 0.28 : 0.88;
    zoom = 1;
    dirty = true;
  }
  select(view);
  const el = renderer.domElement;
  Display.pinch(
    el,
    (ratio) => {
      zoom = clamp(zoom * ratio, 0.65, 3);
      dirty = true;
    },
    () => (drag = null),
  );
  el.onpointerdown = (e) => {
    if (view === 'orbit' || view === 'body' || view === 'rail') {
      drag = e;
      el.setPointerCapture(e.pointerId);
    }
  };
  el.onpointermove = (e) => {
    if (drag) {
      azimuth -= (e.clientX - drag.clientX) * 0.007;
      pitch = clamp(pitch + (e.clientY - drag.clientY) * 0.006, 0.12, 1.56);
      drag = e;
      dirty = true;
    }
  };
  el.onlostpointercapture = () => (drag = null);
  el.onwheel = (e) => {
    e.preventDefault();
    zoom = clamp(zoom * Math.exp(-0.001 * e.deltaY), 0.65, 3);
    dirty = true;
  };
  new ResizeObserver(() => (dirty = true)).observe(host);
  let detailed, installed, ledMap;
  function paint(s, showTrail) {
    if (w !== host.clientWidth || h !== host.clientHeight) {
      w = host.clientWidth;
      h = host.clientHeight;
      renderer.setSize(w, h);
    }
    if (!w || !h) return;
    if (lastSim !== s) {
      lastSim = s;
      drawn = 0;
      if (installed !== s.rig || !ledMap) {
        if (detailed) {
          robot.remove(detailed.root);
          Machine.release(detailed.root);
        }
        installed = s.rig;
        detailed = installed ? Machine.race(installed) : null;
        if (detailed) robot.add(detailed.root);
        ledMap?.dispose();
        const leds = (installed?.parts || initialAssembly.rig.parts).filter(
          (p) => p.group === 'beacon' && p.k === 'led',
        );
        ledMap = texture(260, 260, (c) => {
          for (const p of leds) {
            const x = 130 + p.pos[0],
              y = 130 - p.pos[1],
              r = 5 + Parts.spec(p).gain * 8;
            const g = c.createRadialGradient(x, y, 1, x, y, r);
            g.addColorStop(0, '#ffffffe0');
            g.addColorStop(1, '#ffffff00');
            c.fillStyle = g;
            c.fillRect(x - r, y - r, r * 2, r * 2);
          }
        });
        for (const lamp of lamps) {
          lamp.leds.material.map = ledMap;
          lamp.holes.forEach((hole, i) => {
            const [x, y] = (installed?.holes || Field.lamp.holes)[i];
            hole.position.set(x, y, dome(Math.hypot(x, y)) + 0.001);
          });
        }
      }
      const p = s.config;
      shell.scale.setScalar(p.radius / r);
      base.scale.setScalar(p.radius / r);
      const scale = p.headRadius / Model.headRadius;
      head.scale.setScalar(scale);
      for (const part of head.children) {
        part.userData.restZ ??= part.position.z;
        part.position.z = p.radius / scale + part.userData.restZ - r;
      }
      eye.rotation.x = -Math.PI / 2 - p.cameraPitch;
      attachments.visible = !!p.headPhysics && p.searchMode >= 2;
      diodes.visible = s.hardware.ring;
      cameras.visible = s.hardware.cameras > 1;
      diodes.scale.setScalar(scale);
      diodes.position.z = p.radius + 0.013;
      const [x, y, z, azimuth] = s.rig?.eye || [0, Optics.offset, 0.025, 0];
      for (const optic of optics) {
        optic.position.set(x, y, p.radius + z);
        optic.rotation.set(-Math.PI / 2 - p.cameraPitch, 0, azimuth, 'ZYX');
      }
      for (const [i, wheel] of wheels.entries()) {
        const k = r / p.radius;
        wheel.scale.setScalar((k * p.wheel) / Model.wheel);
        wheel.position.set(
          (i - 0.5) * k * p.track,
          0,
          k * (p.wheel - Math.sqrt((p.radius - 0.003) ** 2 - (p.track / 2) ** 2)),
        );
      }
    }
    const rail = view === 'rail';
    room.visible = rail || view === 'follow';
    const detail = !!detailed && (view === 'body' || view === 'follow' || rail);
    if (detailed) {
      detailed.root.visible = detail;
      if (detail) detailed.update(s);
    }
    shell.visible = head.visible = base.visible = !detail;
    shell.quaternion.fromArray(s.shellQ);
    wheels.forEach((wheel, i) => wheel.rotation.set(0, Math.PI / 2, -s.wheelAngles[i]));
    robot.position.set(s.x, s.y, s.lift + s.config.radius);
    base.rotation.set(s.pitch, s.roll, -s.yaw, 'ZXY');
    head.rotation.set(-s.tilt, s.roll * 0.55, -s.headYaw, 'ZXY');
    attachments.quaternion.copy(head.quaternion);
    shadow.position.set(s.x, s.y, s.lift + 0.003);
    arrow.position.set(s.x + 0.224 * Math.sin(s.yaw), s.y + 0.224 * Math.cos(s.yaw), s.lift + 0.045);
    arrow.rotation.z = -s.yaw;
    arrow.visible = view !== 'body' && !rail;
    for (let i = 0; i < lamps.length; i++) {
      const on = s.active.includes(i + 1),
        l = lamps[i];
      l.root.position.set(...s.lamps[i], 0);
      l.cap.material = on ? litMat : lampMat;
      l.rim.visible = l.inner.visible = on && !rail;
      l.leds.visible = l.halo.visible = on;
      badges[i].classList.toggle('on', on);
    }
    while (drawn < Math.min(s.trace.length, pathAttr.count)) {
      const a = s.trace[drawn];
      pathAttr.setXYZ(drawn++, a[1], a[2], a[9] + 0.005);
    }
    pathGeo.setDrawRange(0, drawn);
    pathAttr.needsUpdate = true;
    path.visible = showTrail && view !== 'body' && !rail;
    const inset = view === 'orbit' && !document.getElementById('scope').hidden && w > 820 ? 235 : 0;
    const aspect = (w - inset) / h,
      cam = view === 'follow' || rail ? chase : camera;
    if (rail) {
      chase.aspect = aspect;
      chase.zoom = zoom * 1.55;
      cam.up.set(0, 0, 1);
      cam.position.set(
        W / 2 + 5.8 * Math.sin(azimuth),
        D / 2 - 5.8 * Math.cos(azimuth),
        0.55 + pitch * 1.3,
      );
      cam.lookAt(s.x, s.y, s.config.radius);
    } else if (view === 'follow') {
      const sn = Math.sin(s.yaw),
        cs = Math.cos(s.yaw);
      chase.aspect = aspect;
      chase.zoom = zoom;
      cam.position.set(s.x - 1.08 * sn, s.y - 1.08 * cs, 0.98);
      cam.up.set(0, 0, 1);
      cam.lookAt(s.x + 0.55 * sn, s.y + 0.55 * cs, 0.09);
    } else {
      const close = view === 'body',
        top = view === 'top',
        a = top ? 0 : azimuth,
        p = top ? Math.PI / 2 : pitch;
      const target = close ? V(s.x, s.y, s.config.radius + 0.03 + s.lift) : V(W / 2, D / 2, 0);
      const wide = W * Math.abs(Math.cos(a)) + D * Math.abs(Math.sin(a));
      const tall = (D * Math.abs(Math.cos(a)) + W * Math.abs(Math.sin(a))) * Math.sin(p);
      const span =
        (close
          ? Math.max(0.48, 0.51 / aspect)
          : Math.max((wide + 0.88) / aspect, ((tall + 0.45) * h) / Math.max(h - 124, 140))) / zoom;
      cam.right = (span * aspect) / 2;
      cam.left = -cam.right - (span * inset) / h;
      cam.top = span / 2;
      cam.bottom = -cam.top;
      cam.position
        .copy(target)
        .addScaledVector(V(Math.sin(a) * Math.cos(p), -Math.cos(a) * Math.cos(p), Math.sin(p)), 11);
      cam.up.set(0, top ? 1 : 0, top ? 0 : 1);
      cam.lookAt(target);
    }
    cam.updateProjectionMatrix();
    renderer.render(scene, cam);
    badges.forEach((el, i) => {
      const v = (
        i === 7 ? V(W / 2, D + 0.28, 0) : i === 8 ? V(-0.29, D / 2, 0) : V(...s.lamps[i], 0.08)
      ).project(cam);
      const nearCar = i < 7 && Math.hypot(s.x - s.lamps[i][0], s.y - s.lamps[i][1]) < 0.28;
      el.hidden =
        view === 'body' ||
        rail ||
        (view === 'follow' && nearCar) ||
        (i > 6 && w < 540) ||
        v.z > 1 ||
        v.z < -1 ||
        (i > 6 && view === 'follow');
      el.style.left = ((1 + v.x) * w) / 2 + 'px';
      el.style.top = ((1 - v.y) * h) / 2 - (i < 7 ? Math.min(22, Math.max(11, h * 0.019)) : 0) + 'px';
    });
    dirty = false;
  }
  return {
    paint,
    select,
    get dirty() {
      return dirty;
    },
  };
}
