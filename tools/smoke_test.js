/* 最小 DOM 垫片：在 Node 中跑一遍 app.js 的各视图渲染，捕获运行时异常。
   仅用于自检，不参与站点运行。 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

class Node {
  constructor(tag) {
    this.tagName = (tag || 'div').toUpperCase();
    this.children = [];
    this.attrs = {};
    this.listeners = {};
    this._text = '';
    this.className = '';
    this.style = {};
    this.dataset = {};
    this.hidden = false;
    this.value = '';
    this.parent = null;
    const self = this;
    this.classList = {
      add(c) { const s = new Set(self.className.split(/\s+/).filter(Boolean)); s.add(c); self.className = [...s].join(' '); },
      remove(c) { const s = new Set(self.className.split(/\s+/).filter(Boolean)); s.delete(c); self.className = [...s].join(' '); },
      toggle(c, on) { if (on === undefined) on = !this.contains(c); on ? this.add(c) : this.remove(c); },
      contains(c) { return self.className.split(/\s+/).includes(c); }
    };
  }
  appendChild(child) {
    if (child === null || child === undefined) return child;
    this.children.push(child);
    if (child instanceof Node) child.parent = this;
    return child;
  }
  removeChild(child) {
    const i = this.children.indexOf(child);
    if (i >= 0) this.children.splice(i, 1);
    return child;
  }
  get childNodes() { return this.children; }
  get firstChild() { return this.children[0] || null; }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() {
    return this._text + this.children.map(c => (c instanceof Node ? c.textContent : String(c))).join('');
  }
  set innerHTML(v) { this._text = String(v); this.children = []; }
  get innerHTML() { return this._text; }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
    if (k === 'class') this.className = String(v);
    if (k === 'hidden') this.hidden = true;
    if (k === 'href' || k === 'value' || k === 'title') this[k] = String(v);
  }
  getAttribute(k) { return this.attrs[k]; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  dispatch(type, ev) { (this.listeners[type] || []).forEach(f => f(ev || {})); }
  focus() {}
  select() {}
  click() {}
  close() {}
  querySelectorAll() { return []; }
  querySelector() { return null; }
}

const registry = {};
['main', 'view', 'hero', 'search', 'clear-search', 'crumb', 'theme', 'toast'].forEach(id => {
  registry[id] = new Node(id === 'search' ? 'input' : 'div');
});
registry['side-chips'] = new Node('div');

const documentElement = new Node('html');
documentElement.dataset = {};

const document = {
  documentElement,
  body: new Node('body'),
  createElement: t => new Node(t),
  createElementNS: (ns, t) => new Node(t),
  createTextNode: t => t,
  getElementById: id => registry[id] || (registry[id] = new Node('div')),
  querySelectorAll: () => [],
  querySelector: () => null,
  addEventListener: () => {},
  activeElement: { tagName: 'BODY' }
};

const storage = {
  _d: {},
  getItem(k) { return this._d[k] === undefined ? null : this._d[k]; },
  setItem(k, v) { this._d[k] = String(v); }
};

const windowListeners = {};
const window = {
  addEventListener(t, f) { (windowListeners[t] = windowListeners[t] || []).push(f); },
  scrollTo() {},
  KNOWLEDGE: null,
  MCU_TARGETS: null
};
const location = {
  _hash: '',
  search: '',
  get hash() { return this._hash; },
  set hash(v) {
    if (v === this._hash) return;
    this._hash = v;
    (windowListeners.hashchange || []).forEach(f => f());
  }
};

const sandbox = {
  window, document, location, console,
  navigator: {},
  localStorage: storage,
  setTimeout, clearTimeout,
  Blob: class { constructor(parts) { this.parts = parts; } },
  URL: { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} },
  Set, Map, JSON, Math, Object, Array, String, Number, Date, parseInt, parseFloat, isNaN, encodeURIComponent
};
window.document = document;

vm.createContext(sandbox);
for (const f of ['data/knowledge.js', 'data/algorithms.js', 'data/catalog.js', 'data/annotations.js', 'data/pinout.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sandbox, { filename: f });
}
vm.runInContext(fs.readFileSync(path.join(ROOT, 'assets/app.js'), 'utf8'), sandbox, { filename: 'app.js' });

const view = registry.view;
function countNodes(n) {
  let c = 1;
  (n.children || []).forEach(k => { if (k instanceof Node) c += countNodes(k); });
  return c;
}
function route(hash) {
  location.hash = hash;
  const nodes = countNodes(view);
  if (nodes < 3) throw new Error('视图为空: ' + hash + ' (' + nodes + ' nodes)');
  console.log(('  ' + hash).padEnd(34), nodes, 'nodes', view.textContent.length, 'chars');
}

function findAll(root, pred, out = []) {
  (root.children || []).forEach(k => {
    if (k instanceof Node) {
      if (pred(k)) out.push(k);
      findAll(k, pred, out);
    }
  });
  return out;
}

console.log('== 路由渲染自检 ==');
['#/home', '#/knowledge', '#/knowledge/pwm', '#/knowledge/open-drain', '#/code',
 '#/code/stm32-hal', '#/code/stm32-hal/pwm', '#/code/stm32-spl',
 '#/code/ti-mspm0/uart', '#/code/stc8h/pwm', '#/code/nxp-rt1180/timer',
 '#/sources', '#/saved'].forEach(route);

console.log('== 搜索自检 ==');
const search = registry.search;
function searchIn(hash, q) {
  location.hash = hash;
  search.value = q;
  search.dispatch('input');
  console.log('  ' + hash + ' query=' + q + ' ->', countNodes(view), 'nodes,', view.textContent.length, 'chars');
  return view.textContent;
}
const t1 = searchIn('#/knowledge', '开漏');
if (!t1.includes('开漏输出')) throw new Error('知识搜索未命中');
searchIn('#/knowledge', 'uart');
const t2 = searchIn('#/code', 'STC');
if (!t2.includes('STC')) throw new Error('代码搜索未命中');
searchIn('#/code', 'zzz-不存在');

console.log('== 深度切换自检 ==');
search.value = '';
search.dispatch('input');
location.hash = '#/knowledge';
['detail', 'board', 'brief'].forEach(d => {
  const btn = findAll(view, n => n.tagName === 'BUTTON' && '详细说明|小白板|精简说明'.split('|').includes(n.textContent));
  btn.find(b => b.textContent === (d === 'detail' ? '详细说明' : d === 'board' ? '小白板' : '精简说明')).dispatch('click');
  console.log('  depth=' + d, '->', countNodes(view), 'nodes,', view.textContent.length, 'chars');
});

console.log('== 收藏自检 ==');
location.hash = '#/knowledge';
const favBtn = findAll(view, n => n.tagName === 'BUTTON' && n.textContent.indexOf('☆ 收藏') === 0)[0];
if (!favBtn) throw new Error('未找到收藏按钮');
favBtn.dispatch('click');
console.log('  收藏后 localStorage:', storage.getItem('xinzhi.favs.v1'));
location.hash = '#/saved';
console.log('  收藏页 ->', countNodes(view), 'nodes,', view.textContent.length, 'chars');
if (!view.textContent.includes('取消')) throw new Error('收藏页未渲染条目');

console.log('== 层级返回自检 ==');
location.hash = '#/code/esp32/pwm';
const deep = countNodes(view);
location.hash = '#/code/esp32';
const back = countNodes(view);
console.log('  模块页', deep, 'nodes → 目录页', back, 'nodes', back < deep ? '(已回到功能目录)' : '');
if (!view.textContent.includes('功能目录')) throw new Error('返回芯片目录失败');

console.log('\nOK：全部视图渲染无异常。');

console.log('== 逐飞系列自检 ==');
['#/code/sf-stc8h', '#/code/sf-stc8h/oled', '#/code/sf-stc32g/motor', '#/code/sf-mspm0/imu'].forEach(route);

console.log('== 注释切换 / 目录树自检 ==');
location.hash = '#/code/sf-stc8h/led';
const toggle = findAll(view, n => n.tagName === 'BUTTON' && /精简代码|官方原件/.test(n.textContent))[0];
if (!toggle) throw new Error('未找到视图切换按钮');
const before = view.textContent.length;
toggle.dispatch('click');               // 精简 → 中文注释
const mid = view.textContent.length;
const toggle2 = findAll(view, n => n.tagName === 'BUTTON' && /精简代码|中文注释|官方原件/.test(n.textContent))[0];
toggle2.dispatch('click');              // 中文注释 → 官方原件
const after = view.textContent.length;
console.log('  精简', before, '→ 中文注释', mid, '→ 原件', after, mid > before ? '(注释版更长，符合预期)' : '');
const tree = findAll(view, n => n.tagName === 'DETAILS')[0];
if (!tree) throw new Error('未找到目录树');
console.log('  目录树节点:', countNodes(tree));

console.log('== 算法弹窗自检 ==');
location.hash = '#/knowledge';
const chip = findAll(view, n => n.tagName === 'BUTTON' && /单环 PID|串级 PID/.test(n.textContent))[0];
if (!chip) throw new Error('未找到算法入口');
chip.dispatch('click');
const modal = document.body.children.filter(c => c.className === 'modal-backdrop')[0];
if (!modal) throw new Error('弹窗未创建');
console.log('  弹窗内容长度', modal.textContent.length, 'chars，含公式:', /Kp/.test(modal.textContent));


console.log('== 关联链接自检 ==');
const K = window.KNOWLEDGE;
const T = window.MCU_TARGETS.targets;
let broken = 0;
K.items.forEach(it => {
  if (!it.related) return;
  const t = T.find(x => x.id === it.related.target);
  if (!t) { console.log('  目标不存在:', it.id, it.related); broken++; return; }
  if (!t.examples.some(e => e.topic === it.related.topic)) {
    console.log('  例程不存在:', it.id, it.related); broken++;
  }
});
console.log(broken ? '  断链 ' + broken + ' 个' : '  所有关联链接均有效（' + K.items.filter(i => i.related).length + ' 条）');

console.log('== 算法关联自检 ==');
let abad = 0;
(window.ALGOS || []).forEach(a => {
  (a.links || []).forEach(l => {
    const t = T.find(x => x.id === l.target);
    if (!t || !t.examples.some(e => e.topic === l.topic)) { console.log('  断链:', a.id, l); abad++; }
  });
});
console.log(abad ? '  算法链接断 ' + abad + ' 个' : '  算法链接全部有效');

console.log('== 首页全局搜索自检 ==');
location.hash = '#/home';
const gs = findAll(view, n => n.className && String(n.className).indexOf('gsearch-input') >= 0)[0];
if (!gs) throw new Error('首页未找到全局搜索框');
gs.value = '八邻域';
gs.dispatch('input');
console.log('  搜「八邻域」→', countNodes(view), '节点，包含结果:', (view.textContent.indexOf('八邻域扫线') >= 0));
if (view.textContent.indexOf('八邻域') < 0) throw new Error('全局搜索无结果');
gs.value = '';
gs.dispatch('input');

console.log('== 引脚图与视觉路由自检 ==');
['#/pinout/stm32f103c8/12', '#/pinout/esp32/0', '#/code/vision', '#/code/vision/eight-neighbor', '#/code/pid', '#/code/sensors'].forEach(route);
if (broken) throw new Error('关联链接失效');


