'use strict';
(() => {
  const dlg = document.createElement('dialog');
  dlg.id = 'workshop';
  dlg.className = 'lab4';
  dlg.innerHTML = `
<div class="labHead"><strong><i>V5.2</i> 机械装配台</strong><div class="labBar"><button id="wsUndo" title="撤销 Ctrl Z">↶ 撤销</button><button id="wsRedo">↷ 重做</button><button id="wsDefault">样机</button><button id="wsEmpty">清空</button><button id="wsImport">导入</button><input id="wsFile" type="file" accept=".json" hidden><button id="wsExport">保存 JSON</button><button id="wsBom">BOM</button><button id="wsApply" class="primary">应用到赛场 ↗</button><button id="wsClose">关闭 ×</button></div></div>
<div class="wsGrid"><section class="wsTree"><div class="labBar" id="wsTabs"><button data-tab="tree">总成</button><button data-tab="library">零件库</button><button data-tab="tools">工具</button></div><button id="wsSTL">＋ 添加 STL 零件</button><input hidden id="wsModel" type="file" accept=".stl"><input id="wsSearch" placeholder="查名称、规格或编号…" aria-label="搜索零件"><div id="wsList"></div></section>
<section class="wsMiddle"><div class="labBar" id="wsGroups"><button data-gr="all">整车</button><button data-gr="head">头部</button><button data-gr="body">球内</button><button data-gr="shell">球壳</button><button data-gr="beacon">信标</button></div>
<div id="wsView"><div id="wsLabel"></div><div id="wsCube"><button id="wsFit">适配</button><button id="wsFront">正视</button><button id="wsOver">俯视</button><button id="wsFocus">聚焦</button></div><div id="wsHint">拖动旋转 · 右键平移 · 滚轮缩放 · 单击选件</div></div>
<div class="wsShelf"><div class="labBar"><button id="wsMove">拖移 XY</button><button id="wsSee">透壳</button><button id="wsCut">剖切</button><button id="wsSolo">单件</button><button id="wsMeasure">测距</button><button id="wsCheck">干涉初筛</button></div>
<div class="labBar"><label>爆炸 <input id="wsExplode" type="range" min="0" max="100" value="15"></label><label>吸附 <select id="wsSnap"><option value="0.1">0.1 mm</option><option value="1" selected>1 mm</option><option value="5">5 mm</option></select></label><span id="wsSaved"></span></div></div></section>
<section class="wsProps"><div class="labTitle"><b>零件属性</b><span id="wsId"></span></div><div id="wsEdit"></div>
<div class="wsInfo"><b>上场检查</b><div id="wsStats"></div><div id="wsAlert"></div><small>mm / g / ° · 样机为估算值。坐标原点：球心、头部球顶或灯底中心。信标按单灯编辑，应用至七灯。功能映射见说明。</small></div></section></div>`;
  document.body.append(dlg);
  const T = THREE,
    P = Parts,
    host = $('wsView'),
    key = 'beacon-assembly-4';
  let a = P.preset(),
    id = a.find((p) => p.k === 'cpu').id,
    group = 'all',
    tab = 'tree',
    see = true,
    cut = false,
    solo = false,
    moving = false,
    measure = false,
    from = null,
    drag = null,
    focus = false;
  try {
    const value = localStorage.getItem(key);
    if (value) {
      a = P.validate(JSON.parse(value));
      id = a.find((p) => p.group !== 'beacon')?.id;
    }
  } catch {}
  let past = [],
    future = [],
    meshes = new Map(),
    helper,
    renderer,
    scene3,
    camera,
    grid,
    drawPending = false;
  const target = new T.Vector3(),
    ray = new T.Raycaster(),
    up = new T.Vector3(0, 0, 1),
    plane = new T.Plane(new T.Vector3(-1, 0, 0), 0);
  let phi = 2.47,
    theta = 0.34,
    span = 395;
  const current = () => a.find((p) => p.id === id),
    unit = (p) => (group === 'all' ? p.group !== 'beacon' : p.group === group),
    radius = () => a.find((p) => p.k === 'ball' && p.group === 'shell')?.d[0] / 2 || 120,
    world = (p) =>
      new T.Vector3(...p.pos).add(
        new T.Vector3(0, 0, group === 'all' && p.group === 'head' ? radius() : 0),
      );
  const listEl = $('wsList'),
    edit = $('wsEdit');
  function add(parent, tag, text, cls) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (cls) el.className = cls;
    parent.append(el);
    return el;
  }
  function button(parent, label, fn) {
    const b = add(parent, 'button', label);
    b.onclick = fn;
    return b;
  }
  function notify(msg, bad = false) {
    set('wsAlert', msg);
    $('wsAlert').classList.toggle('labBad', bad);
  }
  function checked() {
    const r = BuildSettings.check(a, true);
    if (a.some((p) => p.mesh && !p.g)) r.notes.push('存在未填质量的 STL，按 0 g 估算');
    return r;
  }
  function stats() {
    const r = checked();
    const extra = params.headPhysics && !r.issues.length
      ? `\n选配 +${sim.hardware.addedG.toFixed(1)} g · 上场头部 ${(r.head + sim.hardware.addedG).toFixed(1)} g\n1S ${r.values.headCapacity} mAh · 力臂 ${r.values.magnetArm} mm\n处理 ${r.values.visionMs} ms/路 · ${r.values.linkKbps} kbit/s`
      : '';
    set(
      'wsStats',
      `基础 ${r.total.toFixed(2)} g · 头部 ${r.head.toFixed(1)} g${extra}\n壳 ${r.shell.toFixed(1)} g · 内架 ${r.body.toFixed(1)} g\n内架重心下偏 ${r.cg.toFixed(1)} mm${r.rig.magnets ? `\n横向偏心 ${r.cgRight.toFixed(1)} mm · 估高 ${r.height.toFixed(1)} mm\n磁吸 ${r.rig.magnets.length} 对 · 估算 ${r.values.magnet.toFixed(2)} N\n最大面隙 ${Math.max(...r.rig.magnets.map((m) => m.gap)).toFixed(1)} mm · 错位 ${Math.max(...r.rig.magnets.map((m) => m.offset)).toFixed(1)} mm` : ''}`,
    );
    notify(r.issues.join('；') || r.notes.join('；') || '可进入双轮仿真 · 非官方车检', !!r.issues.length);
    $('wsUndo').disabled = !past.length;
    $('wsRedo').disabled = !future.length;
  }
  function snapshot() {
    return JSON.stringify({ a, id, group });
  }
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(a));
      set('wsSaved', '草稿已存本机');
    } catch {
      set('wsSaved', '请导出 JSON 保存');
    }
  }
  function commit(prev) {
    try {
      P.validate(a);
    } catch (e) {
      restore(prev);
      notify(e.message, true);
      return;
    }
    past.push(prev);
    while (past.length > 60 || (past.length > 1 && past.reduce((n, t) => n + t.length, 0) > 12000000))
      past.shift();
    future = [];
    save();
    refresh();
  }
  function change(fn) {
    const prev = snapshot();
    fn();
    commit(prev);
  }
  function restore(data) {
    hidden.clear();
    ({ a, id, group } = JSON.parse(data));
    solo = false;
    from = null;
    save();
    refresh();
    fit();
  }
  function history(src, dst) {
    if (!src.length) return;
    dst.push(snapshot());
    restore(src.pop());
  }
  $('wsUndo').onclick = () => history(past, future);
  $('wsRedo').onclick = () => history(future, past);
  function renderList() {
    listEl.replaceChildren();
    const q = $('wsSearch').value.trim().toLowerCase();
    const match = (text) => text.toLowerCase().includes(q);
    for (const btn of $('wsTabs').children) btn.classList.toggle('chosen', btn.dataset.tab === tab);
    if (tab === 'tools') {
      add(listEl, 'b', '虚拟量具 · 当前选件');
      button(listEl, '卡尺 · 包围尺寸', () => {
        const m = meshes.get(id);
        if (!m) return;
        const sz = new T.Box3().setFromObject(m).getSize(new T.Vector3());
        notify(
          `装配坐标轴包围尺寸：${sz
            .toArray()
            .map((v) => v.toFixed(2))
            .join(' × ')} mm`,
        );
      });
      button(listEl, '电子秤 · 选件 / 总成', () => {
        const total = a.filter(unit).reduce((s, p) => s + p.g, 0);
        notify(`选件 ${(current()?.g || 0).toFixed(2)} g · 当前总成 ${total.toFixed(2)} g（按录入值）`);
      });
      button(listEl, '中心测距', () => $('wsMeasure').click());
      button(listEl, '紧固件配套', () => {
        const p = current();
        const size = p?.d[0];
        if (!['bolt', 'cross'].includes(p?.k)) return notify('先选中内六角或十字螺钉');
        const head =
          p.k === 'bolt' ? `内六角 ${{ 2: 1.5, 2.5: 2, 3: 2.5, 4: 3 }[size] ?? '需核对'} mm` : '十字批头';
        const fit = a.filter(
          (t) =>
            t.group === p.group &&
            ['nut', 'washer', 'spacer', 'insert'].includes(t.k) &&
            P.spec(t).label === `M${size}`,
        );
        notify(`${head} · 同组 M${size} 螺母、柱及垫圈共 ${fit.length} 件，未验证安装位置`);
      });
      for (const [title, tools] of Object.entries(P.tools)) {
        add(listEl, 'b', title + ' · 参考');
        for (const t of tools.filter(match)) add(listEl, 'div', t, 'wsTool');
      }
      return;
    }
    if (tab === 'library') {
      add(listEl, 'b', `${Object.keys(P.catalog).length} 类 · 点击添加到${P.sections[group] || '内车架'}`);
      for (const [k, entry] of Object.entries(P.catalog)) {
        const i = entry.variants.findIndex((v) => match(entry.name + ' ' + v.label + ' ' + k));
        if (i < 0) continue;
        const b = button(listEl, '＋ ' + entry.name, () =>
          change(() => {
            const p = P.create(
              next(),
              k,
              group === 'all' ? 'body' : group,
              [0, 0, group === 'head' ? 12 : group === 'beacon' ? 4 : 0],
              i,
            );
            id = p.id;
            a.push(p);
            tab = 'tree';
            $('wsSearch').value = '';
            solo = false;
          }),
        );
        add(b, 'small', entry.variants[i].label + ' · ' + entry.variants.length + ' 款');
      }
    } else {
      for (const [g, title] of Object.entries(P.sections)) {
        const rows = a.filter(
          (p) => p.group === g && unit(p) && match(`${p.name} ${p.id} ${P.spec(p).label} ${p.k}`),
        );
        if (!rows.length) continue;
        add(listEl, 'b', `${title}  /  ${rows.length}`);
        for (const p of rows) {
          const b = button(listEl, '', () => select(p.id));
          const dot = add(b, 'i');
          dot.style.background = p.color;
          add(b, 'span', p.name);
          add(b, 'small', '#' + p.id);
          if (p.id === id) b.classList.add('chosen');
          b.ondblclick = () => center(p);
        }
      }
    }
    if (!listEl.children.length) add(listEl, 'div', '无匹配项 · 从零件库添加', 'wsTool');
  }
  const next = () => Math.max(0, ...a.map((p) => p.id)) + 1;
  function select(which) {
    const p = a.find((p) => p.id === which);
    if (!p) return;
    let info = '';
    if (measure) {
      if (!from) {
        from = world(p);
        info = `已选 ${p.name}，再点另一件`;
      } else {
        info = `两件原点距离 ${from.distanceTo(world(p)).toFixed(2)} mm（装配态）`;
        from = null;
      }
    }
    id = which;
    renderList();
    props();
    highlight();
    if (info) notify(info);
    listEl.querySelector('.chosen')?.scrollIntoView({ block: 'nearest' });
  }
  function props() {
    edit.replaceChildren();
    const p = current();
    set('wsId', p ? '#' + id : '未选择');
    if (!p) {
      add(edit, 'p', '选择零件，或从左侧零件库开始搭建。');
      return;
    }
    function row(label) {
      const wrap = add(edit, 'label', label, 'wsRow');
      return wrap;
    }
    function input(parent, type, value, fn, label) {
      const el = add(parent, 'input');
      el.type = type;
      el.value = value;
      el.setAttribute('aria-label', label);
      if (type === 'number') el.step = 'any';
      el.onchange = () => {
        if (type === 'number' && !Number.isFinite(el.valueAsNumber)) {
          el.value = value;
          return;
        }
        change(() => fn(type === 'number' ? el.valueAsNumber : el.value));
      };
      return el;
    }
    input(row('名称'), 'text', p.name, (v) => (p.name = v || P.catalog[p.k].name), '名称').maxLength = 60;
    const which = add(row('替换'), 'select');
    which.id = 'wsVariant';
    P.catalog[p.k].variants.forEach((v, i) => which.add(new Option(v.label, i)));
    which.value = p.i;
    const swap = (all) =>
      change(() => {
        for (const item of a)
          if (item === p || (all && item.k === p.k && item.group === p.group))
            P.replace(item, +which.value);
      });
    which.onchange = () => swap(false);
    const peer = a.filter((t) => t.k === p.k && t.group === p.group);
    if (peer.length > 1)
      button(edit, `同步本组 ${peer.length} 件为当前规格`, () => swap(true)).className = 'wsWide';
    const container = add(row('归属'), 'select');
    for (const [g, title] of Object.entries(P.sections)) container.add(new Option(title, g));
    container.value = p.group;
    container.onchange = () =>
      change(() => {
        group = p.group = container.value;
        fit();
      });
    const fields = [
      ['pos', '位置'],
      ['rot', '旋转'],
      ['d', '尺寸'],
    ];
    for (const [key, label] of fields) {
      const parent = row(label);
      const box = add(parent, 'div', undefined, 'wsTriple');
      for (const [i, n] of p[key].entries()) {
        const axis = add(box, 'span', 'XYZ'[i]);
        const el = input(axis, 'number', n, (v) => (p[key][i] = v), label + 'XYZ'[i]);
        el.id = 'ws' + key + i;
      }
    }
    input(row('质量'), 'number', p.g, (v) => (p.g = v), '质量');
    input(row('配色'), 'color', p.color, (v) => (p.color = v), '配色');
    if (p.mesh) add(edit, 'small', `STL · ${p.mesh.length / 24} 面 · 换规格将恢复预置几何`);
    button(edit, p.mesh ? '更新 STL 外形' : '用 STL 替换外形', () => loadSTL(p.id)).className = 'wsWide';
    const meta = Object.entries(P.spec(p)).filter(([k]) => !['color', 'label', 'd', 'g'].includes(k));
    if (meta.length) add(edit, 'small', meta.map(([k, v]) => `${k} ${v}`).join(' · '));
    if (['bolt', 'cross'].includes(p.k))
      add(
        edit,
        'small',
        p.k === 'bolt'
          ? `内六角参考 ${{ 2: 1.5, 2.5: 2, 3: 2.5, 4: 3 }[p.d[0]] || '—'} mm · 原点在头下`
          : '十字批头 · 原点在头下',
      );
    const commands = add(edit, 'div', undefined, 'wsActs');
    function copy(mirror = false) {
      change(() => {
        const t = structuredClone(p);
        id = t.id = next();
        if (mirror) {
          t.pos[0] *= -1;
          t.rot[1] *= -1;
          t.rot[2] *= -1;
        } else t.pos[0] += 5;
        a.push(t);
      });
    }
    button(commands, '复制', () => copy());
    button(commands, '镜像 X', () => copy(true));
    button(commands, '居中 XY', () =>
      change(() => {
        p.pos[0] = p.pos[1] = 0;
      }),
    );
    button(commands, '环形阵列', () => {
      const n = Number(prompt('绕本组 Z 轴均布，总件数（包含原件，2–64）', '6'));
      if (!Number.isInteger(n) || n < 2 || n > 64) return;
      change(() => {
        for (let i = 1; i < n; i++) {
          const t = structuredClone(p);
          t.id = next();
          const rad = (i * 2 * Math.PI) / n,
            [x, y] = p.pos;
          t.pos[0] = +(x * Math.cos(rad) - y * Math.sin(rad)).toFixed(3);
          t.pos[1] = +(x * Math.sin(rad) + y * Math.cos(rad)).toFixed(3);
          t.rot[2] += (360 * i) / n;
          a.push(t);
        }
      });
    });
    button(commands, '删除', () =>
      change(() => {
        a.splice(a.indexOf(p), 1);
        id = a.find(unit)?.id;
        solo = false;
      }),
    );
    button(commands, '隐藏 / 显示', () => {
      if (hidden.has(id)) hidden.delete(id);
      else hidden.add(id);
      place();
    });
  }
  const hidden = new Set();
  function init() {
    if (renderer) return;
    renderer = Display.gpu() || Display.draft(meshes, () => id);
    if (Display.coarse && renderer.isWebGLRenderer) set('wsHint', '单指旋转 · 双指缩放 · 轻触选件');
    host.append(renderer.domElement);
    scene3 = new T.Scene();
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 10000);
    camera.up.copy(up);
    const key = new T.DirectionalLight(0xfff4e3, 2.4),
      rim = new T.DirectionalLight(0x8adfff, 2.1);
    key.position.set(5, 3, 9);
    rim.position.set(-4, -3, 5);
    scene3.add(key, rim, new T.HemisphereLight(0xf3f8ff, 0xb6c2da, 1.9));
    grid = new T.GridHelper(1800, 90, 0x397889, 0x254157);
    grid.rotation.x = Math.PI / 2;
    grid.material.transparent = true;
    grid.material.opacity = 0.36;
    scene3.add(grid);
    const axes = new T.AxesHelper(42);
    grid.add(axes);
    axes.rotation.x = -Math.PI / 2;
    new ResizeObserver(draw).observe(host);
    bind(renderer.domElement);
  }
  function draw() {
    if (drawPending || !dlg.open) return;
    drawPending = true;
    requestAnimationFrame(() => {
      drawPending = false;
      if (!dlg.open) return;
      const w = host.clientWidth,
        h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.left = (-span * w) / h / 2;
      camera.right = -camera.left;
      camera.top = span / 2;
      camera.bottom = -span / 2;
      camera.position
        .copy(target)
        .addScaledVector(
          new T.Vector3(Math.sin(phi) * Math.cos(theta), -Math.cos(phi) * Math.cos(theta), Math.sin(theta)),
          3500,
        );
      camera.lookAt(target);
      camera.updateProjectionMatrix();
      renderer.clippingPlanes = cut ? [plane] : [];
      renderer.render(scene3, camera);
    });
  }
  function highlight() {
    if (helper) {
      scene3.remove(helper);
      helper.dispose();
      helper = null;
    }
    for (const [i, m] of meshes) {
      m.visible = !hidden.has(i) && (!solo || id === i);
    }
    const m = meshes.get(id);
    if (m && m.visible) {
      helper = new T.BoxHelper(m, 0x53ffcf);
      helper.material.depthTest = false;
      helper.material.opacity = 0.7;
      helper.material.transparent = true;
      helper.renderOrder = 5;
      scene3.add(helper);
    }
    set(
      'wsLabel',
      `${P.sections[group] || '整车'}   /   ${meshes.size} 件   ·   ${current()?.name || '未选择'}`,
    );
    draw();
  }
  function place() {
    const f = +$('wsExplode').value / 100;
    for (const m of meshes.values()) {
      const p = m.userData.part;
      const q = world(p);
      q.x *= 1 + f * 0.65;
      q.y *= 1 + f * 0.65;
      q.z *= 1 + f * (group === 'beacon' ? 7 : 0.78);
      if (p.k === 'ball') q.z += f * (p.rot[0] ? -95 : 95);
      if (['cap', 'hood'].includes(p.k)) q.z += f * 65;
      if (['bolt', 'cross'].includes(p.k)) q.z += f * 18;
      if (p.k === 'wheel' || p.k === 'hub') q.x += Math.sign(q.x) * f * (p.k === 'wheel' ? 52 : 85);
      m.position.copy(q);
    }
    grid.position.z = group === 'all' || group === 'shell' ? -radius() - 3 : group === 'body' ? -115 : -3;
    grid.visible = !focus;
    highlight();
  }
  function refresh() {
    if (!dlg.open) return;
    for (const m of meshes.values()) {
      scene3.remove(m);
      Machine.release(m);
    }
    meshes.clear();
    for (const p of a.filter(unit)) {
      const m = Machine.make(p, see);
      meshes.set(p.id, m);
      scene3.add(m);
    }
    for (const b of $('wsGroups').children) b.classList.toggle('chosen', b.dataset.gr === group);
    renderList();
    props();
    stats();
    place();
    buttons();
  }
  function fit() {
    focus = false;
    phi = 2.51;
    theta = group === 'beacon' ? 0.85 : 0.32;
    const f = +$('wsExplode').value / 100;
    span =
      { all: 340, body: 290, head: 132, shell: 287, beacon: 260 }[group] *
      (1 + f * 0.87) *
      Math.max(1, (host.clientHeight / (host.clientWidth || 1)) * 1.14);
    target.set(0, 0, { all: 28, body: 0, head: 24, shell: 0, beacon: 9 }[group] * (1 + f));
    if (grid) grid.visible = true;
    draw();
  }
  function center(p) {
    const m = meshes.get(p?.id);
    if (!m) return;
    focus = true;
    grid.visible = false;
    const bounds = new T.Box3().setFromObject(m);
    bounds.getCenter(target);
    span = Math.max(3, bounds.getSize(new T.Vector3()).length() * 1.42);
    draw();
  }
  function bind(el) {
    function point(e) {
      const b = el.getBoundingClientRect();
      ray.setFromCamera(
        { x: (2 * (e.clientX - b.left)) / b.width - 1, y: 1 - (2 * (e.clientY - b.top)) / b.height },
        camera,
      );
    }
    function hit(e) {
      point(e);
      const hits = ray
        .intersectObjects(
          [...meshes.values()].filter((m) => m.visible),
          true,
        )
        .filter((h) => !cut || h.point.x <= 0);
      return (hits.find((h) => !h.object.material.transparent) || hits[0])?.object.parent.userData.part;
    }
    Display.pinch(
      el,
      (ratio) => {
        span = clamp(span / ratio, 1, 3800);
        draw();
      },
      () => {
        if (drag?.flat && drag.moved) {
          drag.p.pos = drag.org;
          place();
          props();
        }
        drag = null;
      },
    );
    el.oncontextmenu = (e) => e.preventDefault();
    el.onwheel = (e) => {
      e.preventDefault();
      span = clamp(span * Math.exp(e.deltaY * 0.001), 1, 3800);
      draw();
    };
    el.ondblclick = (e) => center(hit(e));
    el.onpointerdown = (e) => {
      el.setPointerCapture(e.pointerId);
      const p = hit(e);
      drag = { x: e.clientX, y: e.clientY, p, pan: e.button !== 0 || e.shiftKey };
      if (p && moving && !drag.pan) {
        select(p.id);
        const z = world(p).z;
        drag.flat = new T.Plane(up, -z);
        drag.start = ray.ray.intersectPlane(drag.flat, new T.Vector3());
        drag.prev = snapshot();
        drag.org = [...p.pos];
      }
    };
    el.onpointermove = (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 3) return;
      drag.moved = true;
      drag.x = e.clientX;
      drag.y = e.clientY;
      if (drag.pan) {
        const k = span / host.clientHeight;
        target.addScaledVector(new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), -dx * k);
        target.addScaledVector(new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 1), dy * k);
      } else if (drag.flat) {
        point(e);
        const pt = ray.ray.intersectPlane(drag.flat, new T.Vector3());
        if (!pt || !drag.start) return;
        const delta = pt.sub(drag.start),
          snap = +$('wsSnap').value;
        for (const i of [0, 1]) {
          const value = +(Math.round((drag.org[i] + delta.getComponent(i)) / snap) * snap).toFixed(2);
          drag.p.pos[i] = value;
          $('wspos' + i).value = value;
        }
        place();
      } else {
        phi -= dx * 0.008;
        theta = clamp(theta + dy * 0.008, -1.55, 1.55);
      }
      draw();
    };
    el.onlostpointercapture = () => {
      if (!drag) return;
      if (drag.flat && drag.moved) commit(drag.prev);
      else if (!drag.moved && drag.p && !drag.pan && !drag.flat) select(drag.p.id);
      drag = null;
    };
  }
  function buttons() {
    for (const [k, on] of Object.entries({
      See: see,
      Cut: cut,
      Move: moving,
      Solo: solo,
      Measure: measure,
    }))
      $('ws' + k).classList.toggle('chosen', on);
  }
  $('wsGroups').onclick = (e) => {
    if (!e.target.dataset.gr) return;
    group = e.target.dataset.gr;
    id =
      a.find((p) => unit(p) && p.k === { head: 'lens', beacon: 'sensor', body: 'motor' }[group])?.id ||
      a.find(unit)?.id;
    solo = false;
    from = null;
    hidden.clear();
    $('wsSearch').value = '';
    if (group === 'all') id = a.find((p) => unit(p) && p.k === 'cpu')?.id || id;
    refresh();
    fit();
  };
  $('wsTabs').onclick = (e) => {
    if (!e.target.dataset.tab) return;
    tab = e.target.dataset.tab;
    $('wsSearch').value = '';
    renderList();
  };
  $('wsSearch').oninput = renderList;
  $('wsFit').onclick = fit;
  $('wsFront').onclick = () => {
    phi = Math.PI;
    theta = 0.001;
    draw();
  };
  $('wsOver').onclick = () => {
    phi = 0;
    theta = 1.5707;
    draw();
  };
  $('wsFocus').onclick = () => center(current());
  $('wsExplode').oninput = () => {
    moving = false;
    buttons();
    place();
    fit();
  };
  $('wsSee').onclick = () => {
    see = !see;
    refresh();
  };
  $('wsCut').onclick = () => {
    cut = !cut;
    buttons();
    draw();
  };
  $('wsSolo').onclick = () => {
    solo = !solo;
    buttons();
    highlight();
    if (solo) center(current());
    else fit();
  };
  $('wsMove').onclick = () => {
    moving = !moving;
    measure = false;
    if (moving) {
      $('wsExplode').value = 0;
      if (Math.abs(theta) < 0.15) theta = 0.6;
      place();
    }
    buttons();
  };
  $('wsMeasure').onclick = () => {
    measure = !measure;
    moving = false;
    from = null;
    buttons();
    notify(measure ? '依次点两件，测量装配原点间距' : '测距已关闭');
  };
  $('wsCheck').onclick = () => {
    const p = current(),
      m = meshes.get(id);
    if (!m) return;
    const box = (mesh) => {
      const b = new T.Box3().setFromObject(mesh);
      return b.translate(world(mesh.userData.part).sub(mesh.position));
    };
    const b = box(m).expandByScalar(-0.05),
      hits = [];
    for (const [i, t] of meshes) {
      if (i === p.id || ['dome', 'cap', 'ring'].includes(P.catalog[t.userData.part.k].shape)) continue;
      if (b.intersectsBox(box(t))) hits.push(t.userData.part.name + ' #' + i);
    }
    notify(`装配态包围盒交叠 ${hits.length} 件（忽略外罩和环，含正常配合）：${hits.join('、')}`);
  };
  function load(data) {
    change(() => {
      a = data;
      group = 'all';
      tab = 'tree';
      id = a.find((p) => unit(p) && p.k === 'cpu')?.id || a.find(unit)?.id;
      hidden.clear();
      solo = false;
      from = null;
      $('wsSearch').value = '';
    });
    fit();
  }
  $('wsDefault').onclick = () => load(P.preset());
  $('wsEmpty').onclick = () => {
    if (confirm('清空全部总成？可撤销。')) load([]);
  };
  let stencil = null;
  function loadSTL(which) {
    stencil = which;
    $('wsModel').click();
  }
  $('wsSTL').onclick = () => loadSTL(null);
  $('wsModel').onchange = async (e) => {
    try {
      const f = e.target.files[0];
      if (!f) return;
      if (f.size > 12000000) throw Error('STL 最大 12 MB');
      const piece = MeshData.parse(await f.arrayBuffer());
      const existing = a.find((p) => p.id === stencil);
      if (stencil !== null && !existing) throw Error('目标零件已删除');
      const p = existing ? { ...existing } : P.create(next(), 'free', group === 'all' ? 'body' : group);
      if (!existing) {
        p.name = f.name.slice(0, -4).slice(0, 60) || 'STL';
        p.g = 0;
        Object.assign(p, piece);
      } else {
        p.mesh = piece.mesh;
        if (confirm('使用 STL 的原始包围盒尺寸（mm）？取消则保留当前尺寸。')) p.d = piece.d;
      }
      const proposed = existing ? a.map((t) => (t.id === p.id ? p : t)) : [...a, p];
      P.validate(proposed);
      change(() => {
        a = proposed;
        id = p.id;
        tab = 'tree';
        solo = false;
        $('wsSearch').value = '';
      });
      center(p);
      notify(`已导入 ${p.mesh.length / 24} 面，原点为包围盒中心。请核对尺寸并填写实测质量。`);
    } catch (err) {
      notify(err.message, true);
    } finally {
      e.target.value = '';
    }
  };
  $('wsExport').onclick = () =>
    download(
      JSON.stringify({ format: 'beacon-build/4', parts: a }, null, 2),
      'application/json',
      'json',
      '-装配',
    );
  $('wsImport').onclick = () => $('wsFile').click();
  $('wsFile').onchange = async (e) => {
    try {
      const f = e.target.files[0];
      if (!f) return;
      if (f.size > 12e6) throw Error('文件过大');
      const doc = JSON.parse(await f.text());
      load(P.validate(doc.parts || doc.rig?.parts));
    } catch (e) {
      notify(e.message, true);
    } finally {
      e.target.value = '';
    }
  };
  $('wsBom').onclick = () => {
    const rows = [
      [
        '编号',
        '总成',
        '名称',
        '规格',
        '质量_g',
        'X_mm',
        'Y_mm',
        'Z_mm',
        'Rx_deg',
        'Ry_deg',
        'Rz_deg',
        '尺寸X',
        '尺寸Y',
        '尺寸Z',
        '赛场用量',
      ],
      ...a.map((p) => [
        p.id,
        P.sections[p.group],
        "'" + p.name,
        (p.mesh ? 'STL / ' : '') + P.spec(p).label,
        p.g,
        ...p.pos,
        ...p.rot,
        ...p.d,
        p.group === 'beacon' ? 7 : 1,
      ]),
    ];
    if (params.headPhysics && (sim.hardware.ring || sim.hardware.cameras > 1)) {
      const ring = sim.hardware.ring;
      rows.push(['选配', '头部', ring ? '八向光电环' : '增设镜组', '等效负载 · 非草稿实体',
        ring ? params.ringG : params.extraCameraG, ...Array(9).fill(''), ring ? 1 : sim.hardware.cameras - 1]);
    }
    download(
      rows.map((row) => row.map((x) => '"' + String(x).replaceAll('"', '""') + '"').join(',')).join('\r\n'),
      'text/csv',
      'csv',
      '-BOM',
    );
  };
  $('wsApply').onclick = () => {
    const r = checked();
    if (r.issues.length) {
      notify(r.issues.join('；'), true);
      return;
    }
    if (mode === 'hil') document.querySelector('[data-mode=js]').click();
    buildOptions.rig = structuredClone(r.rig);
    Object.assign(params, r.values);
    $('profile').value = 'custom';
    reset();
    dlg.close();
    const bodyView = document.querySelector('[data-view=body]');
    if (!bodyView.hidden) bodyView.click();
  };
  $('wsClose').onclick = () => dlg.close();
  $('buildBtn').onclick = () => {
    running(false);
    dlg.showModal();
    init();
    refresh();
    fit();
  };
  dlg.onkeydown = (e) => {
    if (e.target.matches('input,select')) return;
    if (e.ctrlKey && ['z', 'y'].includes(e.key)) {
      e.preventDefault();
      $(e.key === 'z' ? 'wsUndo' : 'wsRedo').click();
    }
  };
})();
