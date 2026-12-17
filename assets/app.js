/* 芯知 · 嵌入式速查 —— 前端逻辑（无依赖） */
(function () {
  'use strict';

  var K = window.KNOWLEDGE;
  var ALGOS = window.ALGOS || [];
  var CAT = window.MCU_TARGETS || { targets: [] };
  var TARGETS = CAT.targets || [];
  var DEPTHS = [
    { id: 'brief', name: '精简说明', tip: '一两句话抓住重点' },
    { id: 'detail', name: '详细说明', tip: '原理、取舍与常见坑' },
    { id: 'board', name: '小白板', tip: '一句大白话 + 一个比喻' }
  ];
  var FAV_KEY = 'xinzhi.favs.v1';
  var PREF_KEY = 'xinzhi.prefs.v1';

  var state = {
    route: 'knowledge',
    param: '',
    depth: 'brief',
    cat: 'all',
    query: '',
    openTarget: null,
    openTopic: null,
    openFile: null,
    showAll: {},
    mode: 'trim',
    pinChip: null,
    pinSel: 10
  };

  var prefs = loadPrefs();
  state.depth = prefs.depth || 'brief';
  if (prefs.theme) document.documentElement.dataset.theme = prefs.theme;
  // 支持 ?mode=annot 直接以中文注释视图打开，便于分享
  var qmode = (location.search.match(/[?&]mode=(trim|annot|full)/) || [])[1];
  if (qmode) state.mode = qmode;
  var qq = (location.search.match(/[?&]q=([^&]*)/) || [])[1];
  if (qq) state.query = decodeURIComponent(qq.replace(/\+/g, ' '));

  var favs = loadFavs();
  var main = document.getElementById('main');
  var view = document.getElementById('view');
  var hero = document.getElementById('hero');
  var searchEl = document.getElementById('search');
  var clearEl = document.getElementById('clear-search');
  var crumbEl = document.getElementById('crumb');
  var themeBtn = document.getElementById('theme');
  var toastEl = document.getElementById('toast');

  /* ---------------- 工具函数 ---------------- */
  function el(tag, attrs, kids) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === false || v === null || v === undefined) return;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k === 'html') node.innerHTML = v;
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v);
      });
    }
    (kids || []).forEach(function (kid) {
      if (kid === null || kid === undefined || kid === false) return;
      node.appendChild(typeof kid === 'string' ? document.createTextNode(kid) : kid);
    });
    return node;
  }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { toastEl.classList.remove('show'); }, 1800);
  }

  function loadPrefs() {
    try { return JSON.parse(localStorage.getItem(PREF_KEY) || '{}'); } catch (e) { return {}; }
  }
  function savePrefs() {
    try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (e) { /* 忽略存储异常 */ }
  }
  function loadFavs() {
    try { return new Set(JSON.parse(localStorage.getItem(FAV_KEY) || '[]')); } catch (e) { return new Set(); }
  }
  function saveFavs() {
    try { localStorage.setItem(FAV_KEY, JSON.stringify(Array.from(favs))); } catch (e) { /* 忽略存储异常 */ }
  }
  function favKey(type, id) { return type + ':' + id; }
  function isFav(type, id) { return favs.has(favKey(type, id)); }
  function toggleFav(type, id) {
    var k = favKey(type, id);
    if (favs.has(k)) { favs.delete(k); toast('已取消收藏'); }
    else { favs.add(k); toast('已加入收藏'); }
    saveFavs();
    render();
  }

  function bytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1024 / 1024).toFixed(2) + ' MB';
  }

  function kindOf(name) {
    if (/\.h$/i.test(name)) return 'h';
    if (/\.c$/i.test(name)) return 'c';
    if (/\.syscfg$/i.test(name)) return 'cfg';
    if (/\.md$/i.test(name)) return 'md';
    return 'txt';
  }

  function findTarget(id) {
    for (var i = 0; i < TARGETS.length; i++) if (TARGETS[i].id === id) return TARGETS[i];
    return null;
  }
  function findItem(id) {
    for (var i = 0; i < K.items.length; i++) if (K.items[i].id === id) return K.items[i];
    return null;
  }
  function catName(id) {
    for (var i = 0; i < K.categories.length; i++) if (K.categories[i].id === id) return K.categories[i].name;
    return id;
  }

  function statusText(t) {
    if (t.status !== 'mirrored') return '仅官方入口';
    return t.group === 'community' ? '社区开源 · 已收录' : '官方原件 · 已收录';
  }

  function shortLib(lib) {
    if (!lib) return '';
    if (lib.indexOf('HAL') >= 0) return 'HAL';
    if (lib.indexOf('SPL') >= 0) return 'SPL';
    if (lib.indexOf('DriverLib') >= 0) return 'DriverLib';
    if (lib.indexOf('ESP-IDF') >= 0) return 'ESP-IDF';
    if (lib.indexOf('MCUXpresso') >= 0) return 'SDK';
    if (lib.indexOf('逐飞') >= 0) return '逐飞';
    if (lib.indexOf('演示代码') >= 0) return '演示代码';
    return lib.replace(/（.*?）/g, '').trim();
  }

  function socketName(t) {
    var n = t.name.replace('（型号待确认）', '').replace('逐飞 ', '');
    if (n.length > 9) n = n.slice(0, 9) + '…';
    return n;
  }
  function matchQuery(text) {
    if (!state.query) return true;
    return String(text).toLowerCase().indexOf(state.query.toLowerCase()) >= 0;
  }

  function algoById(id) {
    for (var i = 0; i < ALGOS.length; i++) if (ALGOS[i].id === id) return ALGOS[i];
    return null;
  }

  function algosForTarget(id) {
    return ALGOS.filter(function (a) {
      return (a.links || []).some(function (l) { return l.target === id; });
    });
  }

  function algoCard(a, compact) {
    var fbox = el('div', { class: 'formulas' }, (a.formulas || []).map(function (f) {
      return el('div', { class: 'formula' }, [
        el('span', { class: 'f-label', text: f.label }),
        el('code', { text: f.expr })
      ]);
    }));
    var kids = [
      el('div', { class: 'algo-head' }, [
        el('h3', { text: a.title }),
        el('span', { class: 'algo-sub', text: a.sub })
      ]),
      fbox
    ];
    if (!compact) {
      (a.principles || []).forEach(function (p) { kids.push(el('p', { class: 'algo-p', text: p })); });
      if (a.steps && a.steps.length) {
        kids.push(el('h4', { class: 'algo-h4', text: '整定步骤' }));
        kids.push(el('ol', { class: 'algo-steps' }, a.steps.map(function (s) { return el('li', { text: s }); })));
      }
      if (a.params && a.params.length) {
        kids.push(el('h4', { class: 'algo-h4', text: '常用参数' }));
        kids.push(el('table', { class: 'sha' }, [
          el('thead', {}, [el('tr', {}, [
            el('th', { text: '参数' }), el('th', { text: '典型值' }), el('th', { text: '说明' })
          ])]),
          el('tbody', {}, a.params.map(function (p) {
            return el('tr', {}, [
              el('td', { text: p.name }), el('td', { text: p.value }), el('td', { text: p.note })
            ]);
          }))
        ]));
      }
      if (a.caveat) kids.push(el('p', { class: 'note', text: '说明：' + a.caveat }));
    }
    return el('article', { class: 'algo-card' }, kids);
  }

  function algoStrip() {
    var wrap = el('section', { class: 'algo-strip' }, [
      el('div', { class: 'algo-strip-head' }, [
        el('h2', { text: '算法速览' }),
        el('p', { text: 'PID、串级、电机测速、OLED、IMU、温湿度 / 地磁 / 气压：公式与整定步骤先看这里，代码去「官方代码库」。' })
      ]),
      el('div', { class: 'algo-grid' }, ALGOS.map(function (a) {
        return el('button', {
          class: 'algo-chip',
          onclick: function () { openAlgo(a.id); }
        }, [
          el('strong', { text: a.title }),
          el('span', { text: (a.formulas && a.formulas[0]) ? a.formulas[0].expr : a.sub })
        ]);
      }))
    ]);
    return wrap;
  }

  function openAlgo(id) {
    var a = algoById(id);
    if (!a) return;
    var body = el('div', {}, [algoCard(a, false)]);
    showModal(a.title, a.sub, body);
  }

  function showModal(title, sub, body) {
    var old = document.querySelector('.modal-backdrop');
    if (old) old.remove();
    var modal = el('div', {
      class: 'modal-backdrop',
      onclick: function (e) { if (e.target === modal) modal.remove(); }
    }, [
      el('div', { class: 'modal' }, [
        el('div', { class: 'modal-head' }, [
          el('div', {}, [
            el('h2', { text: title }),
            el('p', { text: sub || '' })
          ]),
          el('button', { class: 'icon-btn', onclick: function () { modal.remove(); } }, ['✕'])
        ]),
        el('div', { class: 'modal-body' }, [body])
      ])
    ]);
    document.body.appendChild(modal);
  }

  /* ---------------- 路由 ---------------- */
  function parseHash() {
    var raw = (location.hash || '#/home').replace(/^#\/?/, '');
    var parts = raw.split('/').filter(Boolean);
    var route = parts[0] || 'home';
    state.openTarget = null;
    state.openTopic = null;
    state.openFile = null;
    state.param = '';

    if (route === 'code') {
      state.openTarget = parts[1] || null;
      state.openTopic = parts[2] || null;
      state.openFile = parts[3] ? decodeURIComponent(parts[3]) : null;
    } else if (route === 'knowledge') {
      var p = parts[1] || '';
      if (p === 'algo') { state.cat = 'algo'; p = ''; }
      state.param = p;
    } else if (route === 'pinout') {
      state.pinChip = parts[1] || state.pinChip || null;
      state.pinSel = parts[2] ? Number(parts[2]) : state.pinSel;
    }
    state.route = route;
  }

  function go(hash) { location.hash = hash; }

  window.addEventListener('hashchange', function () {
    var prev = routeKey();
    parseHash();
    render();
    if (routeKey() !== prev) window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  function routeKey() {
    return state.route + '|' + (state.openTarget || '') + '|' + (state.param || '');
  }

  /* ---------------- 渲染入口 ---------------- */
  function render() {
    clear(view);
    var titles = { home: '首页', knowledge: '知识速查', code: '官方代码库', pinout: '引脚图', sources: '资料与来源', saved: '我的收藏' };
    crumbEl.textContent = titles[state.route] || '首页';
    document.body.classList.toggle('is-home', state.route === 'home');
    Array.prototype.forEach.call(document.querySelectorAll('.nav-item'), function (b) {
      b.classList.toggle('active', b.dataset.route === state.route);
    });
    hero.hidden = true;
    clearEl.hidden = !state.query;

    if (state.route === 'home') renderHome();
    else if (state.route === 'knowledge') renderKnowledge();
    else if (state.route === 'code') renderCode();
    else if (state.route === 'pinout') renderPinout();
    else if (state.route === 'sources') renderSources();
    else if (state.route === 'saved') renderSaved();
    else renderHome();

    buildSideChips();
  }

  /* ------------------------------ 首页 ------------------------------ */
  function counts() {
    var mods = 0, files = 0;
    TARGETS.forEach(function (t) {
      mods += (t.examples || []).length;
      (t.examples || []).forEach(function (e) { files += (e.files || []).length; });
    });
    return { knowledge: K.items.length, targets: TARGETS.length, mods: mods, files: files, algos: ALGOS.length };
  }

  function boardChip() {
    var pins = function (cls, n) {
      var kids = [];
      for (var i = 0; i < n; i++) kids.push(el('i'));
      return el('div', { class: 'pins ' + cls }, kids);
    };
    return el('div', { class: 'chip-wrap' }, [
      el('span', { class: 'chip-dim top', text: '— 42.0 mm —' }),
      el('div', { class: 'schip' }, [
        pins('t', 10), pins('b', 10), pins('l', 9), pins('r', 9),
        el('div', { class: 'body' }),
        el('div', { class: 'die' }, [
          el('small', { text: 'EMBEDDED' }),
          el('h1', { text: '芯知' }),
          el('em', { text: 'U1 · ' + counts().files + ' FILES' })
        ])
      ]),
      el('div', { class: 'chip-leds' }, [el('i'), el('i'), el('i')]),
      el('span', { class: 'chip-dim bot', text: '— 42.0 mm —' })
    ]);
  }

  function renderHome() {
    var c = counts();
    var wrap = el('div', { class: 'board' });

    var svgNS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'board-bg');
    svg.setAttribute('viewBox', '0 0 1440 1000');
    svg.setAttribute('preserveAspectRatio', 'none');
    var paths = [
      'M0 150 H300 L340 190 H520', 'M0 740 H260 L320 680 H560',
      'M1440 200 H1160 L1120 240 H960', 'M1440 780 H1180 L1140 740 H960',
      'M120 1050 V900 L180 840 H400', 'M1320 1050 V920 L1260 860 H1040',
      'M720 0 V90 L680 130 V210', 'M700 1050 V930 L740 890 V800',
      'M300 150 V300 L360 360 V470', 'M1140 200 V340 L1080 400 V500'
    ];
    var g = document.createElementNS(svgNS, 'g');
    g.setAttribute('fill', 'none');
    g.setAttribute('stroke', 'rgba(34,211,238,.18)');
    g.setAttribute('stroke-width', '1.1');
    paths.forEach(function (d) {
      var p = document.createElementNS(svgNS, 'path');
      p.setAttribute('d', d);
      g.appendChild(p);
    });
    svg.appendChild(g);
    wrap.appendChild(svg);
    wrap.appendChild(el('div', { class: 'board-grid' }));
    ['h1', 'h2', 'h3', 'h4'].forEach(function (h) {
      wrap.appendChild(el('div', { class: 'hole ' + h }));
    });

    var picker = el('div', { class: 'board-picker' }, [
      el('div', { class: 'board-ph' }, [
        el('span', { text: 'SELECT MODULE / 选择模块' }),
        el('span', { text: '03 PADS' })
      ]),
      el('div', { class: 'board-pads' }, [
        el('a', { class: 'board-pad', href: '#/knowledge' }, [
          el('small', { text: 'PAD 01 · KNOWLEDGE' }),
          el('h3', { text: '知识速查' }),
          el('p', { text: c.knowledge + ' 个概念，三种读法，带常见坑与参数取值。' }),
          el('span', { class: 'go', text: 'ENTER →' })
        ]),
        el('a', { class: 'board-pad', href: '#/code' }, [
          el('small', { text: 'PAD 02 · FIRMWARE' }),
          el('h3', { text: '官方代码库' }),
          el('p', { text: c.targets + ' 个系列 · ' + c.mods + ' 个模块 · ' + c.files + ' 份官方原件。' }),
          el('span', { class: 'go', text: 'ENTER →' })
        ]),
        el('a', { class: 'board-pad', href: '#/knowledge/algo' }, [
          el('small', { text: 'PAD 03 · ALGORITHM' }),
          el('h3', { text: '算法与公式' }),
          el('p', { text: 'PID、串级、编码器测速、姿态融合、气压高度。' }),
          el('span', { class: 'go', text: 'ENTER →' })
        ])
      ])
    ]);

    var sockets = el('div', { class: 'board-sockets' }, TARGETS.map(function (t, i) {
      return el('a', { class: 'socket', href: '#/code/' + t.id, title: t.name + ' · ' + t.lib }, [
        el('span', { text: 'U' + (i + 2) }),
        el('b', { text: socketName(t) }),
        el('i', { text: shortLib(t.lib) + ' ' + (t.examples || []).length })
      ]);
    }));

    var quickIds = ['open-drain', 'pid-cascade', 'oled-display', 'motor-speed'];
    var quick = el('div', { class: 'board-quick' }, quickIds.map(function (id, i) {
      var item = findItem(id);
      if (!item) return null;
      return el('a', { class: 'bq', href: '#/knowledge/' + id }, [
        el('span', { text: 'QUICK · Q' + (i + 1) }),
        el('b', { text: item.title }),
        el('i', { text: item.cat.toUpperCase() })
      ]);
    }));

    var frame = el('div', { class: 'board-frame' }, [
      el('div', { class: 'silkbar' }, [
        el('b', { text: 'XINZHI · 芯知' }),
        el('span', { text: 'EMBEDDED REFERENCE BOARD · REV 1.3' }),
        el('span', { class: 'live', text: '● SYSTEM ONLINE' })
      ]),
      boardSearch(),
      el('div', { class: 'board-hero' }, [
        el('div', { class: 'board-side' }, [
          el('b', { text: '知识速查 ' + c.knowledge }),
          el('span', { text: '开漏 · 推挽 · 上拉下拉' }), el('br'),
          el('span', { text: '时钟树 · DMA · 低功耗 · 中断' }), el('br'),
          el('em', { text: '精简 / 详细 / 小白板' }),
          el('div', {}, [el('a', { class: 'go', href: '#/knowledge', text: '进入 KNOWLEDGE →' })])
        ]),
        boardChip(),
        el('div', { class: 'board-side right' }, [
          el('b', { text: '官方代码库 ' + c.mods }),
          el('span', { text: c.targets + ' 个系列 · ' + c.files + ' 份原件' }), el('br'),
          el('span', { text: 'HAL / SPL / DriverLib / ESP-IDF' }), el('br'),
          el('em', { text: '逐飞 STC8H · STC32G · MSPM0' }),
          el('div', {}, [el('a', { class: 'go', href: '#/code', text: '← 进入 FIRMWARE' })])
        ])
      ]),
      picker,
      sockets,
      quick,
      el('div', { class: 'board-foot' }, [
        el('span', { text: '知识讲解本站整理 · 固件仅收官方原件' }),
        el('span', { text: 'U1 = 芯知 · ' + c.files + ' FILES VERIFIED · 100%' })
      ])
    ]);

    wrap.appendChild(frame);
    view.appendChild(wrap);
  }

  function boardSearch() {
    var input = el('input', {
      class: 'gsearch-input', type: 'search',
      placeholder: '全局搜索：开漏 / PID / 八邻域 / 信标 / PA2 …',
      value: state.query, 'aria-label': '全局搜索'
    });
    var box = el('div', { class: 'gsearch-results' });
    input.addEventListener('input', function () {
      state.query = input.value.trim();
      renderSearchResults(box);
    });
    renderSearchResults(box);
    return el('div', { class: 'gsearch' }, [
      el('span', { class: 'gsearch-ico', text: '⌕' }),
      input,
      el('kbd', { text: '/' }),
      box
    ]);
  }

  function searchAll(q) {
    var needle = String(q || '').trim().toLowerCase();
    if (!needle) return [];
    var out = [];
    K.items.forEach(function (i) {
      var hay = [i.title, i.en, i.brief, i.board, (i.tags || []).join(' '), (i.detail || []).join(' ')].join(' ');
      if (hay.toLowerCase().indexOf(needle) >= 0) {
        out.push({ group: '知识', title: i.title, sub: i.brief, href: '#/knowledge/' + i.id });
      }
    });
    ALGOS.forEach(function (a) {
      var hay = [a.title, a.sub, (a.formulas || []).map(function (f) { return f.expr; }).join(' '),
        (a.principles || []).join(' '), (a.steps || []).join(' ')].join(' ');
      if (hay.toLowerCase().indexOf(needle) >= 0) {
        var has = findItem(a.id);
        var rel = (a.links && a.links[0]) ? a.links[0] : null;
        var href = has ? '#/knowledge/' + a.id : (rel ? '#/code/' + rel.target + '/' + rel.topic : '#/knowledge/algo');
        out.push({ group: '算法', title: a.title, sub: a.sub, href: href });
      }
    });
    TARGETS.forEach(function (t) {
      (t.examples || []).forEach(function (ex) {
        var hay = [t.name, t.lib, t.chip, t.vendor, ex.title, ex.desc, ex.topic, ex.repo].join(' ');
        if (hay.toLowerCase().indexOf(needle) >= 0) {
          out.push({ group: '模块', title: t.name + ' · ' + ex.title, sub: ex.desc,
            href: '#/code/' + t.id + '/' + ex.topic });
        }
        (ex.files || []).forEach(function (f) {
          if ((f.name + ' ' + (f.upstream_path || '')).toLowerCase().indexOf(needle) >= 0) {
            out.push({ group: '文件', title: f.name, sub: t.name + ' · ' + ex.title,
              href: '#/code/' + t.id + '/' + ex.topic + '/' + encodeURIComponent(f.name) });
          }
        });
      });
    });
    ((window.PINOUT && window.PINOUT.chips) || []).forEach(function (c) {
      c.pins.forEach(function (p) {
        var hay = p.name + ' ' + (p.funcs || []).map(function (f) { return f.join(' '); }).join(' ');
        if (hay.toLowerCase().indexOf(needle) >= 0) {
          out.push({ group: '引脚', title: c.name + ' · ' + p.name, sub: (p.funcs || []).map(function (f) { return f[1]; }).join(' / '),
            href: '#/pinout/' + c.id + '/' + p.n });
        }
      });
    });
    return out;
  }

  function renderSearchResults(box) {
    clear(box);
    var q = state.query;
    if (!q) return;
    var res = searchAll(q);
    box.appendChild(el('div', { class: 'sr-head' }, [
      el('span', { text: 'GLOBAL SEARCH' }),
      el('span', { text: q + ' · ' + res.length + ' 条结果' })
    ]));
    if (!res.length) {
      box.appendChild(el('div', { class: 'sr-empty', text: '没有匹配结果，换个关键词试试（如 开漏 / PID / 八邻域 / PA2）。' }));
      return;
    }
    var groups = { '知识': [], '算法': [], '模块': [], '文件': [], '引脚': [] };
    res.forEach(function (r) { if (groups[r.group]) groups[r.group].push(r); });
    Object.keys(groups).forEach(function (g) {
      if (!groups[g].length) return;
      box.appendChild(el('div', { class: 'sr-group' }, [
        el('span', { class: 'sr-g', text: g + ' · ' + groups[g].length })
      ]));
      groups[g].slice(0, 8).forEach(function (r) {
        box.appendChild(el('a', { class: 'sr-item', href: r.href }, [
          el('b', { text: r.title }),
          el('span', { text: r.sub || '' })
        ]));
      });
      if (groups[g].length > 8) {
        box.appendChild(el('div', { class: 'sr-more', text: '还有 ' + (groups[g].length - 8) + ' 条，输入更精确的关键词缩小范围。' }));
      }
    });
  }

  function buildSideChips() {
    var box = document.getElementById('side-chips');
    clear(box);
    TARGETS.forEach(function (t) {
      var ok = t.status === 'mirrored';
      box.appendChild(el('button', {
        class: 'side-chip',
        title: t.desc,
        onclick: function () { go('#/code/' + t.id); }
      }, [
        el('span', { class: 's-name', text: t.name + ' · ' + shortLib(t.lib) }),
        el('span', { class: 's-state' + (ok ? '' : ' link'), text: ok ? '官方' : '入口' })
      ]));
    });
  }

  /* ---------------- 知识速查视图 ---------------- */
  function renderKnowledge() {
    if (state.param) return renderKnowledgeDetail(state.param);

    view.appendChild(el('div', { class: 'section-head' }, [
      el('div', {}, [
        el('h2', { text: '知识速查' }),
        el('p', { text: '同一个概念，三种理解方式。默认「精简说明」，需要深挖就切「详细说明」。' })
      ]),
      el('div', { class: 'segmented', role: 'tablist' }, DEPTHS.map(function (d) {
        return el('button', {
          class: state.depth === d.id ? 'selected' : '',
          title: d.tip,
          onclick: function () { state.depth = d.id; prefs.depth = d.id; savePrefs(); render(); }
        }, [d.name]);
      }))
    ]));

    var filters = el('div', { class: 'filters' });
    var all = el('button', {
      class: 'filter' + (state.cat === 'all' ? ' active' : ''),
      onclick: function () { state.cat = 'all'; render(); }
    }, ['全部 ' + K.items.length]);
    filters.appendChild(all);
    K.categories.forEach(function (c) {
      var n = K.items.filter(function (i) { return i.cat === c.id; }).length;
      filters.appendChild(el('button', {
        class: 'filter' + (state.cat === c.id ? ' active' : ''),
        onclick: function () { state.cat = c.id; render(); }
      }, [c.name + ' ' + n]));
    });
    if (!state.query && state.cat === 'all' && !state.param) view.appendChild(algoStrip());

    view.appendChild(filters);

    var items = K.items.filter(function (i) {
      if (state.cat !== 'all' && i.cat !== state.cat) return false;
      if (!state.query) return true;
      var hay = [i.title, i.en, i.brief, (i.tags || []).join(' '), (i.detail || []).join(' '), i.board].join(' ');
      return matchQuery(hay);
    });

    if (!items.length) {
      view.appendChild(el('div', { class: 'empty' }, [
        el('strong', { text: '没有匹配的知识点' }),
        '换个关键词，或点「全部」返回完整列表。'
      ]));
      return;
    }

    var grid = el('div', { class: 'grid' });
    items.forEach(function (item) { grid.appendChild(knowledgeCard(item)); });
    view.appendChild(grid);
  }

  function knowledgeCard(item) {
    var body = el('div', { class: 'card-body' });
    if (state.depth === 'detail') {
      (item.detail || []).forEach(function (p) { body.appendChild(el('p', { text: p })); });
      if (item.pitfalls && item.pitfalls.length) {
        var ul = el('ul', { class: 'pitfalls' });
        item.pitfalls.forEach(function (p) { ul.appendChild(el('li', { text: p })); });
        body.appendChild(ul);
      }
    } else if (state.depth === 'board') {
      body.appendChild(el('div', { class: 'board-line', text: item.board || item.brief }));
    } else {
      body.appendChild(el('p', { text: item.brief }));
    }

    var foot = el('div', { class: 'card-foot' }, [
      el('div', { class: 'tags' }, [el('span', { class: 'tag cat', text: catName(item.cat) })]),
      el('div', { style: 'display:flex;gap:8px;align-items:center' }, [
        item.related ? jumpLink(item.related, '看官方代码 →') : null,
        el('button', {
          class: 'fav' + (isFav('k', item.id) ? ' on' : ''),
          onclick: function () { toggleFav('k', item.id); }
        }, [isFav('k', item.id) ? '★ 已收藏' : '☆ 收藏'])
      ])
    ]);

    return el('article', { class: 'card' }, [
      el('div', { class: 'card-head' }, [
        el('div', {}, [
          el('h3', { class: 'card-title', text: item.title }),
          el('div', { class: 'card-en', text: item.en })
        ])
      ]),
      body,
      el('div', { class: 'tags' }, (item.tags || []).map(function (t) {
        return el('span', { class: 'tag', text: t });
      })),
      foot
    ]);
  }

  function jumpLink(related, label) {
    return el('button', {
      class: 'jump',
      onclick: function () { go('#/code/' + related.target + '/' + related.topic); }
    }, [label]);
  }

  function renderKnowledgeDetail(id) {
    var item = findItem(id);
    if (!item) { go('#/knowledge'); return; }
    view.appendChild(el('button', { class: 'back-link', onclick: function () { go('#/knowledge'); } }, ['← 返回知识列表']));
    view.appendChild(el('div', { class: 'detail-head' }, [
      el('h2', { text: item.title }),
      el('span', { class: 'card-en', text: item.en })
    ]));
    view.appendChild(el('div', { class: 'filters' }, [el('span', { class: 'tag cat', text: catName(item.cat) })].concat(
      (item.tags || []).map(function (t) { return el('span', { class: 'tag', text: t }); })
    )));

    var algo = item.algo ? algoById(item.algo) : null;
    if (algo) {
      view.appendChild(el('section', { class: 'algo-inline' }, [
        el('div', { class: 'algo-strip-head' }, [
          el('h2', { text: '公式与原理' }),
          el('p', { text: algo.sub })
        ]),
        algoCard(algo, false)
      ]));
    }

    var wrap = el('div', { class: 'grid' });
    DEPTHS.forEach(function (d) {
      var body = el('div', { class: 'card-body' });
      if (d.id === 'brief') body.appendChild(el('p', { text: item.brief }));
      if (d.id === 'board') body.appendChild(el('div', { class: 'board-line', text: item.board }));
      if (d.id === 'detail') {
        (item.detail || []).forEach(function (p) { body.appendChild(el('p', { text: p })); });
        if (item.pitfalls && item.pitfalls.length) {
          var ul = el('ul', { class: 'pitfalls' });
          item.pitfalls.forEach(function (p) { ul.appendChild(el('li', { text: p })); });
          body.appendChild(ul);
        }
      }
      wrap.appendChild(el('article', { class: 'card' }, [
        el('div', { class: 'card-head' }, [
          el('h3', { class: 'card-title', text: d.name }),
          el('span', { class: 'card-en', text: d.tip })
        ]),
        body
      ]));
    });
    view.appendChild(wrap);

    if (item.related) {
      var t = findTarget(item.related.target);
      var ex = t && t.examples.filter(function (e) { return e.topic === item.related.topic; })[0];
      if (ex) {
        view.appendChild(el('div', { class: 'section-head' }, [
          el('div', {}, [
            el('h2', { text: '对应的官方代码' }),
            el('p', { text: (t.name + ' · ' + ex.title + ' —— ' + (ex.repo || '')) })
          ]),
          el('div', {}, [jumpLink(item.related, '打开例程 →')])
        ]));
      }
    }
  }

  /* ---------------- 代码库视图 ---------------- */
  function renderCode() {
    if (!state.openTarget) return renderTargetList();
    var t = findTarget(state.openTarget);
    if (!t) return renderTargetList();
    if (!state.openTopic) return renderTargetTOC(t);
    var ex = t.examples.filter(function (e) { return e.topic === state.openTopic; })[0];
    if (!ex) return renderTargetTOC(t);
    renderModulePage(t, ex);
  }

  function renderTargetTOC(t) {
    renderTargetDetail(t);
  }

  function renderTargetList() {
    view.appendChild(el('div', { class: 'section-head' }, [
      el('div', {}, [
        el('h2', { text: '官方代码库' }),
        el('p', { text: '按芯片系列分组，STM32 再分 HAL 与标准外设库；示例按 点灯 / 定时器 / PWM / 串口 / ADC / SPI / I2C / 中断 分类，文件按 .c 与 .h 分开。' })
      ])
    ]));

    var grid = el('div', { class: 'grid' });
    TARGETS.forEach(function (t) {
      if (state.query) {
        var hay = [t.name, t.lib, t.chip, t.vendor, t.stack, t.desc].join(' ');
        if (!matchQuery(hay)) return;
      }
      var topics = t.examples.length
        ? t.examples.map(function (e) { return el('span', { class: 'topic-pill', text: e.title }); })
        : (t.splMap || []).map(function (m) { return el('span', { class: 'topic-pill', text: m.topic }); });

      grid.appendChild(el('a', {
        class: 'target-card',
        href: '#/code/' + t.id
      }, [
        el('div', { class: 'target-top' }, [
          el('span', { class: 'target-name', text: t.name }),
          el('span', { class: 'badge ' + (t.status === 'mirrored' ? 'ok' : 'link'),
            text: statusText(t) })
        ]),
        el('div', { class: 'target-sub', text: t.lib + ' · ' + t.chip }),
        el('div', { class: 'target-chip', text: t.stack }),
        el('div', { class: 'topic-pills' }, topics)
      ]));
    });
    if (!grid.childNodes.length) {
      view.appendChild(el('div', { class: 'empty' }, [
        el('strong', { text: '没有匹配的芯片系列' }), '试试 STM32、TI、STC 或 RT1180。'
      ]));
      return;
    }
    view.appendChild(grid);
  }

  function renderTargetDetail(t) {
    view.appendChild(el('button', { class: 'back-link', onclick: function () { go('#/code'); } }, ['← 返回芯片列表']));

    view.appendChild(el('div', { class: 'detail-head' }, [
      el('h2', { text: t.name }),
      el('span', { class: 'badge ' + (t.status === 'mirrored' ? 'ok' : 'link'),
        text: statusText(t) })
    ]));
    view.appendChild(el('p', { class: 'detail-desc', text: t.desc }));

    var dl = el('dl', { class: 'meta-strip' });
    [
      ['开发库', t.lib],
      ['芯片 / 板卡', t.chip],
      ['厂商', t.vendor],
      ['软件栈', t.stack]
    ].forEach(function (pair) {
      dl.appendChild(el('div', { class: 'meta-cell' }, [
        el('dt', { text: pair[0] }), el('dd', { text: pair[1] })
      ]));
    });
    if (t.libTip) {
      dl.appendChild(el('div', { class: 'meta-cell' }, [
        el('dt', { text: '说明' }), el('dd', { text: t.libTip })
      ]));
    }
    view.appendChild(dl);

    if (t.docs && t.docs.length) {
      view.appendChild(el('div', { class: 'doc-list' }, t.docs.map(function (d) {
        return el('div', { class: 'doc-row' }, [
          el('span', { class: 'who', text: 'OFFICIAL' }),
          el('a', { href: d.url, target: '_blank', rel: 'noopener', text: d.label })
        ]);
      })));
    }

    var targetAlgos = algosForTarget(t.id);
    if (targetAlgos.length) {      view.appendChild(el('section', { class: 'algo-inline' }, [
        el('div', { class: 'algo-strip-head' }, [
          el('h2', { text: '相关算法：公式与原理' }),
          el('p', { text: '先看公式和整定顺序，再对照下面的官方例程。' })
        ]),
        el('div', { class: 'algo-grid' }, targetAlgos.map(function (a) {
          return el('button', { class: 'algo-chip', onclick: function () { openAlgo(a.id); } }, [
            el('strong', { text: a.title }),
            el('span', { text: (a.formulas && a.formulas[0]) ? a.formulas[0].expr : a.sub })
          ]);
        }))
      ]));
    }

    if (t.id !== 'pid') {
      view.appendChild(el('div', { class: 'xref' }, [
        el('span', { class: 'xref-k', text: '控制算法' }),
        el('div', { class: 'xref-b' }, [
          el('b', { text: 'PID / 串级 PID 通用源码' }),
          el('span', { text: '与芯片无关的 C 实现，可直接嵌进本系列的定时器中断里；串级怎么接见算法页。' })
        ]),
        el('a', { class: 'xref-go', href: '#/code/pid', text: '打开 →' })
      ]));
    }

    var cands = (CAT.candidates || []);
    if (t.id === 'pid' || t.id === 'sensors') {
      var picked = cands.filter(function (c) {
        return t.id === 'pid' ? c.cat.indexOf('PID') >= 0 : c.cat.indexOf('PID') < 0;
      });
      if (picked.length) {
        view.appendChild(el('div', { class: 'section-head' }, [
          el('div', {}, [
            el('h2', { text: '候选方案（按 star 排序）' }),
            el('p', { text: '同类实现里评分与可行性最高的几份，当前收录其中一份，其余可点进仓库自取。' })
          ])
        ]));
        picked.forEach(function (c) {
          view.appendChild(el('div', { class: 'topic-block' }, [
            el('div', { class: 'topic-head' }, [el('h3', { text: c.cat })]),
            el('div', { style: 'padding:6px 14px 14px' }, [
              el('table', { class: 'sha' }, [
                el('thead', {}, [el('tr', {}, [
                  el('th', { text: '仓库' }), el('th', { text: 'star' }),
                  el('th', { text: '许可' }), el('th', { text: '备注' })
                ])]),
                el('tbody', {}, c.items.map(function (it) {
                  return el('tr', {}, [
                    el('td', {}, [el('a', {
                      href: 'https://github.com/' + it.repo, target: '_blank', rel: 'noopener',
                      style: 'color:var(--teal)', text: it.repo
                    })]),
                    el('td', { text: String(it.stars) }),
                    el('td', { text: it.license }),
                    el('td', { text: it.note })
                  ]);
                }))
              ])
            ])
          ]));
        });
      }
    }

    if (t.status !== 'mirrored') {
      view.appendChild(el('div', { class: 'policy' }, [
        el('h3', { text: '为什么这里没有代码副本' }),
        el('p', { text: t.desc }),
        el('p', { text: (t.splNote || '') })
      ]));
      if (t.splMap && t.splMap.length) {
        var tbl = el('table', { class: 'sha' }, [
          el('thead', {}, [el('tr', {}, [
            el('th', { text: '功能' }), el('th', { text: '官方包内路径' })
          ])]),
          el('tbody', {}, t.splMap.map(function (m) {
            return el('tr', {}, [el('td', { text: m.topic }), el('td', { text: m.inner })]);
          }))
        ]);
        view.appendChild(el('div', { class: 'topic-block' }, [
          el('div', { class: 'topic-head' }, [
            el('h3', { text: '官方包内示例位置（V3.5.0）' }),
            el('span', { class: 'desc', text: '下载 STSW-STM32054 解压后按此路径查找，即为 ST 官方原始工程。' })
          ]),
          el('div', { style: 'padding:6px 14px 16px' }, [tbl])
        ]));
      }
      return;
    }

    if (!t.examples.length) return;

    view.appendChild(el('div', { class: 'section-head' }, [
      el('div', {}, [
        el('h2', { text: '功能目录' }),
        el('p', { text: '本系列收录的每个功能模块单独一页，点一下直接跳过去。' })
      ]),
      el('span', { class: 'toc-count', text: t.examples.length + ' 个模块' })
    ]));
    view.appendChild(tocList(t, t.examples));
  }

  function tocList(t, examples) {
    var wrap = el('div', { class: 'toc' });
    examples.forEach(function (ex, i) {
      var files = ex.files || [];
      var treeCount = (ex.tree || []).length;
      wrap.appendChild(el('a', {
        class: 'toc-row',
        href: '#/code/' + t.id + '/' + ex.topic
      }, [
        el('span', { class: 'toc-index', text: String(i + 1).padStart(2, '0') }),
        el('span', { class: 'toc-main' }, [
          el('span', { class: 'toc-title', text: ex.title }),
          el('span', { class: 'toc-desc', text: ex.desc || '' })
        ]),
        el('span', { class: 'toc-meta' }, [
          el('span', { class: 'tag', text: files.length + ' 个源文件' }),
          treeCount ? el('span', { class: 'tag', text: treeCount + ' 个工程文件' }) : null
        ]),
        el('span', { class: 'toc-go', text: '→' })
      ]));
    });
    return wrap;
  }

  function renderModulePage(t, ex) {
    var idx = -1;
    t.examples.forEach(function (e, i) { if (e.topic === ex.topic) idx = i; });

    view.appendChild(el('div', { class: 'module-nav' }, [
      el('button', { class: 'back-link', onclick: function () { go('#/code/' + t.id); } },
        ['← ' + t.name + ' · 功能目录'])
    ]));

    view.appendChild(el('div', { class: 'module-head' }, [
      el('div', {}, [
        el('span', { class: 'eyebrow', text: t.name + ' / ' + t.lib }),
        el('h2', { text: ex.title })
      ]),
      el('div', { class: 'module-files',
        text: (ex.files || []).length + ' 个源文件' + ((ex.tree || []).length ? ' · ' + ex.tree.length + ' 个工程文件' : '') })
    ]));
    view.appendChild(el('p', { class: 'detail-desc', text: ex.desc }));

    view.appendChild(topicBlock(t, ex));

    var prev = idx > 0 ? t.examples[idx - 1] : null;
    var next = idx >= 0 && idx < t.examples.length - 1 ? t.examples[idx + 1] : null;
    view.appendChild(el('div', { class: 'module-pager' }, [
      prev ? el('a', { class: 'pager prev', href: '#/code/' + t.id + '/' + prev.topic }, [
        el('span', { text: '上一个模块' }),
        el('strong', { text: prev.title })
      ]) : el('span', {}),
      next ? el('a', { class: 'pager next', href: '#/code/' + t.id + '/' + next.topic }, [
        el('span', { text: '下一个模块' }),
        el('strong', { text: next.title })
      ]) : el('span', {})
    ]));

    view.appendChild(el('div', { class: 'section-head' }, [
      el('div', {}, [el('h2', { text: '本系列其它模块' })])
    ]));
    view.appendChild(tocList(t, t.examples.filter(function (e) { return e.topic !== ex.topic; })));
  }

  function topicBlock(t, ex) {
    var files = ex.files;
    var active = state.openTopic === ex.topic && state.openFile
      ? files.filter(function (f) { return f.name === state.openFile; })[0]
      : null;
    var file = active || files[0];

    var tabs = el('div', { class: 'tabs' }, files.map(function (f) {
      var label = (f.rel && f.rel.indexOf('/') >= 0) ? f.rel : f.name;
      return el('button', {
        class: 'tab' + (f.name === file.name ? ' active' : '') + ' ext-' + kindOf(f.name),
        title: f.rel || f.name,
        onclick: function () {
          state.openTopic = ex.topic;
          state.openFile = f.name;
          go('#/code/' + t.id + '/' + ex.topic + '/' + encodeURIComponent(f.name));
        }
      }, [label]);
    }));

    var favKeyFile = 'f:' + t.id + '|' + ex.topic + '|' + file.name;
    var annotKey = t.id + '|' + ex.topic + '|' + file.name;
    var mode = state.mode;
    var body;
    if (mode === 'full') {
      body = file.text;
    } else if (mode === 'annot') {
      var annotated = annotateText(file, ex, annotKey);
      body = annotated || ('// 该文件的中文注释待补，当前显示精简代码。\n\n' + trimmedText(file, ex));
    } else {
      body = trimmedText(file, ex);
    }
    var MODE_LABEL = { trim: '精简代码', annot: '中文注释', full: '官方原件' };
    var MODE_NEXT = { trim: 'annot', annot: 'full', full: 'trim' };
    var tools = el('div', { class: 'code-tools' }, [
      el('span', { text: bytes(file.bytes) }),
      el('span', { text: 'sha256 ' + file.sha256.slice(0, 12) + '…' }),
      el('span', { class: 'spacer' }),
      el('button', {
        class: mode === 'full' ? 'is-fav' : '',
        title: '三种视图循环：精简代码 → 中文注释 → 官方原件',
        onclick: function () { state.mode = MODE_NEXT[mode]; render(); }
      }, [MODE_LABEL[mode]]),
      el('button', { onclick: function () { copyText(body, file.name); } }, ['复制']),
      el('button', { onclick: function () { download(file, body, mode); } }, ['下载']),
      el('button', {
        class: isFav('f', favKeyFile.slice(2)) ? 'is-fav' : '',
        onclick: function () { toggleFav('f', favKeyFile.slice(2)); }
      }, [isFav('f', favKeyFile.slice(2)) ? '★ 已收藏' : '☆ 收藏']),
      el('a', { class: 'src-link', href: file.blob_url, target: '_blank', rel: 'noopener' }, ['上游原文 ↗'])
    ]);

    var longText = body.length > 60000;
    var key = t.id + '/' + ex.topic + '/' + file.name;
    var shown = (!longText || state.showAll[key]) ? body : body.slice(0, 4000);
    var pre = el('pre', { class: 'code' }, [el('code', { text: shown })]);
    var codeWrap = el('div', {}, [pre]);

    if (longText && !state.showAll[key]) {
      codeWrap.appendChild(el('div', { style: 'padding:10px 18px;background:var(--code-bg);border-top:1px solid var(--line)' }, [
        el('button', {
          class: 'fav',
          onclick: function () { state.showAll[key] = true; render(); }
        }, ['文件较大，仅显示前 4000 字符 · 显示全部'])
      ]));
    }

    var setup = null;
    if (ex.setup && ex.setup.length) {
      setup = el('div', { class: 'setup' }, [
        el('h4', { text: '如何运行这份官方例程' }),
        el('ol', {}, ex.setup.map(function (s) { return el('li', { text: s }); }))
      ]);
    }

    var prov = el('div', { class: 'prov', style: 'padding:0 18px 14px;background:var(--code-bg)' }, [
      el('span', {}, [el('b', { text: '仓库 ' }), ex.repo || '—']),
      el('span', {}, [el('b', { text: '提交 ' }), ex.commit || '—']),
      el('span', {}, [el('b', { text: '原始路径 ' }), file.upstream_path])
    ]);

    return el('section', { class: 'topic-block', id: 'topic-' + ex.topic }, [
      el('div', { class: 'topic-head' }, [
        el('h3', { text: ex.title }),
        el('span', { class: 'desc', text: ex.desc }),
        el('a', { class: 'src-link', href: ex.project_url, target: '_blank', rel: 'noopener' }, ['官方工程 ↗'])
      ]),
      treeBlock(ex, file.name),
      topicFormulaBar(topicAlgo(ex.topic)),
      tabs,
      tools,
      codeWrap,
      prov,
      ex.note ? el('p', { class: 'note', text: '注意：' + ex.note }) : null,
      setup
    ]);
  }

  function trimmedText(file, ex) {
    var s = file.plain || file.text || '';
    // 去掉文件开头的注释块（版权、作者、版本等非代码内容）
    var guard = 0;
    while (guard++ < 20) {
      var m = s.match(/^\s*(\/\*[\s\S]*?\*\/|\/\/[^\n]*\n)/);
      if (!m) break;
      s = s.slice(m[0].length);
    }
    s = s.replace(/^\s+/, '');
    return '// 来源：' + (ex.repo || '') + ' · ' + (file.upstream_path || file.name) + '\n'
      + '// 精简视图：已去掉注释与文件头，切换「官方原件」可看逐字节原文。\n\n'
      + s;
  }

  function tokenHint(name) {
    var toks = window.ANNO_TOKENS || [];
    var up = String(name).toUpperCase();
    var best = '';
    var bestLen = 0;
    for (var i = 0; i < toks.length; i++) {
      var k = toks[i].k;
      if (up.indexOf(k) >= 0 && k.length > bestLen) { best = toks[i].t; bestLen = k.length; }
    }
    return best;
  }

  function typeHint(type) {
    var types = window.ANNO_TYPES || [];
    var t = String(type).replace(/\s+/g, ' ').trim();
    for (var i = 0; i < types.length; i++) {
      if (t === types[i].k || t.indexOf(types[i].k + ' ') === 0) return types[i].t;
    }
    return '';
  }

  function annotateText(file, ex, key) {
    var dict = window.ANNO_DICT || [];
    var perFile = (window.ANNOTATIONS || {})[key];
    var lines = trimmedText(file, ex).split('\n');
    var usedPer = {};
    var usedKey = {};
    var usedName = {};
    var out = [];
    var count = 0;
    var MAX = 140;
    var LOW = { '#include': 1, '#define': 1, 'typedef': 1, 'static ': 1, 'while (1)': 1, 'while(1)': 1, 'volatile': 1 };

    function boundaryHit(line, k) {
      var at = line.indexOf(k);
      if (at < 0) return false;
      var before = at === 0 ? '' : line[at - 1];
      var after = line[at + k.length] || '';
      var ident = /[A-Za-z0-9_]/;
      if (/^[A-Za-z_]/.test(k) && (ident.test(before) || ident.test(after))) return false;
      return true;
    }

    for (var idx = 0; idx < lines.length; idx++) {
      var line = lines[idx];
      var t = line.trim();
      var note = null;
      var isComment = /^(\/\/|\/\*|\*)/.test(t);

      if (t && !isComment && count < MAX) {
        // 1) 逐文件补充注释优先
        if (perFile) {
          for (var i = 0; i < perFile.length; i++) {
            if (!usedPer[i] && (t === perFile[i].a || t.indexOf(perFile[i].a) === 0)) {
              usedPer[i] = true; note = perFile[i].t; break;
            }
          }
        }
        // 2) 宏定义：逐条解释名字
        if (!note) {
          var dm = t.match(/^#define\s+([A-Za-z_]\w*)\b(.*)$/);
          if (dm && !usedName[dm[1]]) {
            usedName[dm[1]] = 1;
            var h = tokenHint(dm[1]);
            note = '宏 ' + dm[1] + '：' + (h || '编译期常量') + (dm[2] ? '' : '');
          }
        }
        // 3) 函数定义：优先用词典里的精确说明
        if (!note) {
          var fm = t.match(/^(?:static\s+|void\s+|int\s+|esp_err_t\s+)?([A-Za-z_][\w \t\*]*?)\s+\**([A-Za-z_]\w*)\s*\([^;]*\)\s*\{?\s*$/);
          var nextIsBrace = idx + 1 < lines.length && lines[idx + 1].trim() === '{';
          if (fm && (t.slice(-1) === '{' || nextIsBrace) && !usedName[fm[2]]) {
            usedName[fm[2]] = 1;
            var exact = '';
            for (var dq = 0; dq < dict.length; dq++) {
              if (dict[dq].k === fm[2]) { exact = dict[dq].t; break; }
            }
            if (fm[2] === 'main') exact = '程序入口：初始化硬件后进入主循环';
            var fh = tokenHint(fm[2]);
            note = '函数 ' + fm[2] + '：' + (exact || (fh ? '处理' + fh + '相关逻辑' : '本模块的一步处理'));
          }
        }
        // 4) 变量定义：解释类型与用途（允许 __IO 等修饰符）
        if (!note) {
          var decl = t.replace(/^(?:(?:static|const|volatile|extern|register|__IO|__I|__O|__IM|__OM|__IOM)\s+)+/, '');
          var vm = decl.match(/^([A-Za-z_]\w*(?:\s*\*)?)\s+([A-Za-z_]\w*)\s*(\[[^\]]*\])?\s*(=.*)?;$/);
          if (vm && vm[1] !== 'return' && !usedName[vm[2]]) {
            usedName[vm[2]] = 1;
            var th = typeHint(vm[1]);
            var vh = tokenHint(vm[2]);
            note = '变量 ' + vm[2] + '：' + (th ? th + '，' : '') + (vh || (vm[3] ? '数组/缓冲区' : '本函数内使用'));
          }
        }
        // 5) 常见 API 调用
        if (!note) {
          for (var j = 0; j < dict.length; j++) {
            var d = dict[j];
            var cap = LOW[d.k] || 2;
            if ((usedKey[d.k] || 0) >= cap) continue;
            if (boundaryHit(t, d.k)) {
              note = d.t;
              usedKey[d.k] = (usedKey[d.k] || 0) + 1;
              break;
            }
          }
        }
      }

      if (note) {
        var indent = (line.match(/^\s*/) || [''])[0];
        out.push(indent + '// ' + note);
        count++;
      }
      out.push(line);
    }

    return count ? out.join('\n') : null;
  }

  function topicAlgo(topic) {
    var map = { motor: 'motor-speed', encoder: 'motor-speed', oled: 'oled-display', imu: 'imu-attitude' };
    return map[topic] ? algoById(map[topic]) : null;
  }

  function topicFormulaBar(a) {
    if (!a) return null;
    return el('div', { class: 'formula-bar' }, [
      el('span', { class: 'fb-label', text: '原理' }),
      el('div', { class: 'fb-body' }, [
        el('strong', { text: a.title + ' · ' }),
        el('span', { text: (a.formulas[0] || {}).expr || a.sub })
      ]),
      el('button', { class: 'fb-btn', onclick: function () { openAlgo(a.id); } }, ['公式与整定 →'])
    ]);
  }

  function treeBlock(ex, currentName) {    var tree = ex.tree || [];
    var mirrored = {};
    (ex.files || []).forEach(function (f) { mirrored[f.rel || f.name] = true; });
    if (!tree.length) return null;

    var list = el('div', { class: 'tree-list' }, tree.map(function (p) {
      var depth = (p.match(/\//g) || []).length;
      var isFile = /\./.test(p);
      var rel = p;
      var base = rel.replace(/^.*\//, '');
      var on = !!mirrored[rel];
      return el('div', {
        class: 'tree-row' + (on ? ' has' : ''),
        style: 'padding-left:' + (10 + depth * 14) + 'px'
      }, [
        el('span', { class: 'tree-ico', text: on ? '●' : isFile ? '·' : '▸' }),
        el('span', { class: 'tree-name' + (on ? ' on' : ''), text: base }),
        on ? el('span', { class: 'tree-tag', text: base === currentName ? '当前' : '已收录' }) : null
      ]);
    }));

    return el('details', { class: 'tree' }, [
      el('summary', {}, [
        el('span', { text: '完整目录' }),
        el('span', { class: 'tree-count', text: tree.length + ' 个文件 · 已收录 ' + Object.keys(mirrored).length })
      ]),
      el('div', { class: 'tree-body' }, [
        el('div', { class: 'tree-root', text: ex.project_path }),
        list
      ])
    ]);
  }

  function copyText(text, name) {
    var done = function () { toast(name + ' 已复制'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
    } else fallbackCopy(text, done);
  }

  function fallbackCopy(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { toast('复制失败，请手动选择'); }
    document.body.removeChild(ta);
  }

  function download(file, text, mode) {
    var blob = new Blob([text || file.text], { type: 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    var suffix = mode === 'annot' ? '.annot' : mode === 'trim' ? '.trim' : '';
    a.download = suffix ? file.name.replace(/(\.[^.]+)$/, suffix + '$1') : file.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    toast('已下载 ' + a.download);
  }

  /* ---------------- 引脚图视图 ---------------- */
  function pinSide(n) {
    if (n <= 12) return 'left';
    if (n <= 24) return 'bottom';
    if (n <= 36) return 'right';
    return 'top';
  }

  function renderPinout() {
    var chips = (window.PINOUT && window.PINOUT.chips) || [];
    if (!chips.length) {
      view.appendChild(el('div', { class: 'empty' }, [el('strong', { text: '暂无引脚数据' })]));
      return;
    }
    var chip = chips.filter(function (c) { return c.id === state.pinChip; })[0] || chips[0];
    state.pinChip = chip.id;
    var sel = chip.pins.filter(function (p) { return p.n === state.pinSel; })[0] || chip.pins[0];
    state.pinSel = sel.n;

    view.appendChild(el('div', { class: 'section-head' }, [
      el('div', {}, [
        el('h2', { text: '引脚图' }),
        el('p', { text: '点任意引脚，查看它可配置的功能、默认复用与限制。' })
      ])
    ]));

    view.appendChild(el('div', { class: 'chip-tabs' }, chips.map(function (c) {
      return el('button', {
        class: 'chip-tab' + (c.id === chip.id ? ' active' : ''),
        onclick: function () {
          state.pinChip = c.id;
          state.pinSel = c.pins[0].n;
          go('#/pinout/' + c.id + '/' + c.pins[0].n);
        }
      }, [c.name, el('span', { text: c.package })]);
    })));

    var stage = el('div', { class: 'pin-stage' });

    if (chip.layout === 'quad') {
      var sides = { left: [], bottom: [], right: [], top: [] };
      chip.pins.forEach(function (p) { sides[pinSide(p.n)].push(p); });
      var pinBtn = function (p) {
        return el('button', {
          class: 'pkg-pin t-' + p.type + (p.n === sel.n ? ' on' : ''),
          title: p.name,
          onclick: function () { state.pinSel = p.n; go('#/pinout/' + chip.id + '/' + p.n); }
        }, [el('span', { text: String(p.n) }), el('b', { text: p.name })]);
      };
      stage.appendChild(el('div', { class: 'pkg' }, [
        el('div', { class: 'pkg-row top' }, sides.top.map(pinBtn)),
        el('div', { class: 'pkg-mid' }, [
          el('div', { class: 'pkg-col left' }, sides.left.map(pinBtn)),
          el('div', { class: 'pkg-body' }, [
            el('span', { class: 'pkg-ico', text: '⊞' }),
            el('strong', { text: chip.name }),
            el('em', { text: chip.package })
          ]),
          el('div', { class: 'pkg-col right' }, sides.right.map(pinBtn))
        ]),
        el('div', { class: 'pkg-row bottom' }, sides.bottom.map(pinBtn))
      ]));
    } else {
      stage.appendChild(el('div', { class: 'pin-grid' }, chip.pins.map(function (p) {
        return el('button', {
          class: 'gpio-cell t-' + p.type + (p.n === sel.n ? ' on' : ''),
          onclick: function () { state.pinSel = p.n; go('#/pinout/' + chip.id + '/' + p.n); }
        }, [el('b', { text: p.name }), el('span', { text: (p.funcs[0] || [])[1] || '' })]);
      })));
    }

    stage.appendChild(el('div', { class: 'pin-detail' }, [
      el('div', { class: 'pin-detail-head' }, [
        el('span', { class: 'pin-no', text: 'PIN ' + sel.n }),
        el('h3', { text: sel.name }),
        el('span', { class: 'pin-type t-' + sel.type, text: ({ io: 'GPIO', power: '电源', debug: '调试', system: '系统' })[sel.type] || 'GPIO' })
      ]),
      el('div', { class: 'pin-funcs' }, sel.funcs.map(function (f) {
        return el('div', { class: 'pin-func' }, [
          el('span', { class: 'pf-k', text: f[0] }),
          el('span', { class: 'pf-v', text: f[1] })
        ]);
      })),
      el('p', { class: 'pin-note', text: chip.note }),
      el('a', { class: 'pin-ds', href: chip.datasheet, target: '_blank', rel: 'noopener' }, ['官方数据手册 ↗'])
    ]));

    view.appendChild(stage);
  }

  /* ---------------- 资料与来源视图 ---------------- */
  function renderSources() {
    view.appendChild(el('div', { class: 'section-head' }, [
      el('div', {}, [
        el('h2', { text: '资料与来源' }),
        el('p', { text: '每一条固件代码都能追到官方仓库的具体提交与文件路径，并附 sha256 便于核对。' })
      ])
    ]));

    view.appendChild(el('div', { class: 'policy' }, [
      el('h3', { text: '收录原则' }),
      el('ul', {}, [
        el('li', { text: '固件代码只收厂商官方发布的原始文件，逐字节保持原样，不做改写、拼接或“等效重写”。' }),
        el('li', { text: '每个文件记录上游仓库、提交哈希、原始路径、字节数与 sha256；克隆后可用 sha256 校验。' }),
        el('li', { text: '官方未公开提供代码的（如 ST 标准外设库只以账号下载形式发布），只给官方入口与包内路径，不提供第三方副本。' }),
        el('li', { text: '知识讲解是本站整理的技术解释，与厂商代码严格分开，页面上分别标注。' }),
        el('li', { text: '所有示例仅完成源码级核对，未在硬件上实测；上板前请按自己的板子核对引脚、时钟与供电。' })
      ])
    ]));

    var repoRows = [];
    Object.keys(CAT.generated_from || {}).forEach(function (repo) {
      repoRows.push(el('tr', {}, [
        el('td', { text: repo }),
        el('td', {}, [el('a', {
          href: 'https://github.com/' + repo + '/commit/' + CAT.generated_from[repo],
          target: '_blank', rel: 'noopener', style: 'color:var(--teal)',
          text: CAT.generated_from[repo]
        })])
      ]));
    });
    view.appendChild(el('div', { class: 'topic-block' }, [
      el('div', { class: 'topic-head' }, [
        el('h3', { text: '本次收录对应的上游提交' }),
        el('span', { class: 'desc', text: '文件 URL 中的提交号与下表一致，可据此定位到收录当时的版本。' })
      ]),
      el('div', { style: 'padding:8px 16px 16px' }, [
        el('table', { class: 'sha' }, [
          el('thead', {}, [el('tr', {}, [el('th', { text: '官方仓库' }), el('th', { text: '提交' })])]),
          el('tbody', {}, repoRows)
        ])
      ])
    ]));

    var lic = CAT.licenses || [];
    if (lic.length) {
      view.appendChild(el('div', { class: 'topic-block' }, [
        el('div', { class: 'topic-head' }, [
          el('h3', { text: '许可证副本' }),
          el('span', { class: 'desc', text: '随代码一同保存的官方许可证文件。' })
        ]),
        el('div', { style: 'padding:8px 16px 16px' }, [
          el('table', { class: 'sha' }, [
            el('thead', {}, [el('tr', {}, [
              el('th', { text: '文件' }), el('th', { text: '来源' }), el('th', { text: 'sha256' })
            ])]),
            el('tbody', {}, lic.map(function (l) {
              return el('tr', {}, [
                el('td', { text: l.file }),
                el('td', { text: l.repo + ' · ' + l.path }),
                el('td', { text: l.sha256.slice(0, 16) + '…' })
              ]);
            }))
          ])
        ])
      ]));
    }

    var fileRows = [];
    TARGETS.forEach(function (t) {
      t.examples.forEach(function (ex) {
        ex.files.forEach(function (f) {
          fileRows.push(el('tr', {}, [
            el('td', { text: t.name + ' / ' + ex.title }),
            el('td', { text: f.name }),
            el('td', { text: (f.sha256 || '').slice(0, 20) + '…' }),
            el('td', {}, [el('a', {
              href: f.blob_url, target: '_blank', rel: 'noopener',
              style: 'color:var(--teal)', text: '打开 ↗'
            })])
          ]));
        });
      });
    });

    view.appendChild(el('div', { class: 'topic-block' }, [
      el('div', { class: 'topic-head' }, [
        el('h3', { text: '已收录文件清单（' + fileRows.length + '）' }),
        el('span', { class: 'desc', text: '本地 examples/ 目录下的文件与这些上游文件逐字节相同。' })
      ]),
      el('div', { style: 'padding:8px 16px 16px;max-height:420px;overflow:auto' }, [
        el('table', { class: 'sha' }, [
          el('thead', {}, [el('tr', {}, [
            el('th', { text: '系列 / 例程' }), el('th', { text: '文件' }),
            el('th', { text: 'sha256' }), el('th', { text: '上游' })
          ])]),
          el('tbody', {}, fileRows)
        ])
      ])
    ]));

    var allDocs = el('div', { class: 'doc-list' });
    TARGETS.forEach(function (t) {
      (t.docs || []).forEach(function (d) {
        allDocs.appendChild(el('div', { class: 'doc-row' }, [
          el('span', { class: 'who', text: t.name + ' · ' + t.lib }),
          el('a', { href: d.url, target: '_blank', rel: 'noopener', text: d.label })
        ]));
      });
    });
    view.appendChild(el('div', { class: 'section-head' }, [
      el('div', {}, [el('h2', { text: '官方文档入口' })])
    ]));
    view.appendChild(allDocs);
  }

  /* ---------------- 收藏视图 ---------------- */
  function renderSaved() {
    view.appendChild(el('div', { class: 'section-head' }, [
      el('div', {}, [
        el('h2', { text: '我的收藏' }),
        el('p', { text: '存在本机浏览器里，不上传、不需要账号。' })
      ])
    ]));

    var list = Array.from(favs);
    if (!list.length) {
      view.appendChild(el('div', { class: 'empty' }, [
        el('strong', { text: '还没有收藏' }),
        '在知识点卡片或代码页点「☆ 收藏」即可加到这里。'
      ]));
      return;
    }

    var grid = el('div', { class: 'grid' });
    list.forEach(function (key) {
      var parts = key.split(':');
      if (parts[0] === 'k') {
        var item = findItem(parts[1]);
        if (!item) return;
        grid.appendChild(el('article', { class: 'card' }, [
          el('div', { class: 'card-head' }, [
            el('h3', { class: 'card-title', text: item.title }),
            el('span', { class: 'card-en', text: catName(item.cat) })
          ]),
          el('div', { class: 'card-body' }, [el('p', { text: item.brief })]),
          el('div', { class: 'card-foot' }, [
            el('button', { class: 'jump', onclick: function () { go('#/knowledge/' + item.id); } }, ['查看三种说明 →']),
            el('button', { class: 'fav on', onclick: function () { toggleFav('k', item.id); } }, ['★ 取消'])
          ])
        ]));
      } else if (parts[0] === 'f') {
        var seg = parts.slice(1).join(':').split('|');
        var t = findTarget(seg[0]);
        if (!t) return;
        var ex = t.examples.filter(function (e) { return e.topic === seg[1]; })[0];
        if (!ex) return;
        var f = ex.files.filter(function (x) { return x.name === seg[2]; })[0];
        if (!f) return;
        grid.appendChild(el('article', { class: 'card' }, [
          el('div', { class: 'card-head' }, [
            el('h3', { class: 'card-title', text: f.name }),
            el('span', { class: 'card-en', text: t.name + ' · ' + ex.title })
          ]),
          el('div', { class: 'card-body' }, [
            el('p', { text: bytes(f.bytes) + ' · sha256 ' + f.sha256.slice(0, 16) + '…' })
          ]),
          el('div', { class: 'card-foot' }, [
            el('button', {
              class: 'jump',
              onclick: function () { go('#/code/' + t.id + '/' + ex.topic + '/' + encodeURIComponent(f.name)); }
            }, ['打开代码 →']),
            el('button', { class: 'fav on', onclick: function () { toggleFav('f', seg[0] + '|' + seg[1] + '|' + seg[2]); } }, ['★ 取消'])
          ])
        ]));
      }
    });
    view.appendChild(grid);
  }

  /* ---------------- 事件绑定 ---------------- */
  document.querySelectorAll('.nav-item').forEach(function (b) {
    b.addEventListener('click', function () {
      go('#/' + b.dataset.route);
    });
  });

  searchEl.addEventListener('input', function () {
    state.query = searchEl.value.trim();
    clearEl.hidden = !state.query;
    render();
  });
  clearEl.addEventListener('click', function () {
    searchEl.value = '';
    state.query = '';
    render();
    searchEl.focus();
  });

  document.addEventListener('keydown', function (e) {
    var tag = (document.activeElement && document.activeElement.tagName) || '';
    if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA') {
      e.preventDefault();
      var gs = document.querySelector('.gsearch-input');
      if (gs) gs.focus(); else searchEl.focus();
    }
    if (e.key === 'Escape' && document.activeElement === searchEl) {
      searchEl.value = '';
      state.query = '';
      render();
    }
  });

  themeBtn.addEventListener('click', function () {
    var cur = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = cur;
    prefs.theme = cur;
    savePrefs();
  });

  parseHash();
  render();
})();
