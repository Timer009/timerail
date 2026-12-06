/* 时间轨 TimeRail · 手感原型 v0.2
 * 目的：在一台没有 node / Android SDK 的 Windows 机器上，用零构建的方式验证
 *       "一天 24 小时 = 一条蜿蜒的路" 在真机上的观感与手感。
 * 不含：顺延池、班次轮转、导出导入、离线。正式版在 TRAE 里重做。
 */
(function () {
'use strict';

/* ===== 常量 ===== */
var KEY = 'timerail.proto.v2';
var ROW_H  = { 30: 64, 60: 88, 120: 132 };   // 每种粒度的行高
var NODE_D = { 30: 44, 60: 56, 120: 70 };    // 每种粒度的节点直径
var TOP_PAD = 56;
var BOTTOM_PAD = 56;
var GLYPH = { done: '✓', doing: '▶', missed: '!', overdue: '!', canceled: '—', todo: '', empty: '' };

/* ===== 小工具 ===== */
function pad(n) { return (n < 10 ? '0' : '') + n; }
function fmt(min) { min = ((min % 1440) + 1440) % 1440; return pad(Math.floor(min / 60)) + ':' + pad(min % 60); }
function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function iso() { return new Date().toISOString(); }
function uid() { return 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function nowMin() {
  if (fakeNow != null) return fakeNow;   // 仅用于截图/自检：?now=570
  var d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}
function el(tag, cls, text) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function haptic() {
  try { if (navigator.vibrate) navigator.vibrate(8); } catch (e) {}
}

/* ===== 存储 ===== */
var fakeNow = null;   // 调试用：把"现在"钉在某个时刻，便于截图复现

function defaultData() {
  return { v: 2, settings: { g: 60, dayStart: 0, shiftName: '常规日' }, days: {} };
}
function loadData() {
  try {
    var raw = localStorage.getItem(KEY);
    if (raw) {
      var d = JSON.parse(raw);
      if (d && d.settings && d.days && d.settings.g) return d;
    }
  } catch (e) {}
  return defaultData();
}
var data = loadData();
function cfg() { return data.settings; }
function saveData() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); }
  catch (e) { toast('保存失败：浏览器隐私模式或存储空间不足'); }
}

/* ===== 日期与时段 =====
 * item.start 存的是「一天中的绝对分钟数」（0–1439），不是相对起点的偏移。
 * 这样改"一天的起点"时，事项仍钉在真实钟点上。
 */
function shiftDateOf(d, startMin) {
  var t = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  if (d.getHours() * 60 + d.getMinutes() < startMin) t.setDate(t.getDate() - 1);
  return t;
}
function todayKey() { return ymd(shiftDateOf(new Date(), cfg().dayStart)); }
function viewKey() { return ymd(view.date); }
function isToday() { return viewKey() === todayKey(); }

function dayData(key, create) {
  if (!data.days[key]) {
    if (!create) return null;
    data.days[key] = { items: [] };
  }
  return data.days[key];
}
function itemsOfDay() {
  var d = dayData(viewKey(), false);
  return d ? d.items : [];
}
function blockStartClock(i) { return (cfg().dayStart + i * cfg().g) % 1440; }
function blocks() { return 1440 / cfg().g; }
function offsetOf(it) { return (((it.start - cfg().dayStart) % 1440) + 1440) % 1440; }
function itemBlock(it) { return Math.floor(offsetOf(it) / cfg().g); }
function itemsInBlock(i) {
  return itemsOfDay().filter(function (it) { return itemBlock(it) === i; });
}
function nowOffset() { return (((nowMin() - cfg().dayStart) % 1440) + 1440) % 1440; }
function isPastBlock(i) {
  var k = viewKey(), tk = todayKey();
  if (k < tk) return true;
  if (k > tk) return false;
  return (i + 1) * cfg().g <= nowOffset();
}

/* 一个时段的状态由它下面的事项聚合而来 */
function blockState(i, list) {
  if (!list.length) return 'empty';
  var n = list.length, done = 0, doing = 0, missed = 0, cancel = 0;
  list.forEach(function (it) {
    if (it.status === 'done') done++;
    else if (it.status === 'doing') doing++;
    else if (it.status === 'canceled') cancel++;
    else if (it.status === 'missed') missed++;
  });
  if (doing) return 'doing';
  if (missed) return 'missed';
  if (done === n) return 'done';
  if (cancel === n) return 'canceled';
  if (done > 0) return 'done';
  return isPastBlock(i) ? 'overdue' : 'todo';
}

/* ===== DOM ===== */
var wrap = document.getElementById('wrap');
var track = document.getElementById('track');
var svg = document.getElementById('svg');
var layer = document.getElementById('layer');
var backdrop = document.getElementById('backdrop');
var sheet = document.getElementById('sheet');
var chooser = document.getElementById('chooser');
var settingsSheet = document.getElementById('settings');
var addForm = document.getElementById('add-form');
var addInput = document.getElementById('add-input');
var shiftInput = document.getElementById('shift-name');

var view = { date: shiftDateOf(new Date(), cfg().dayStart), block: 0 };
var activeSheet = null;

/* ===== 渲染 ===== */
function render() {
  var g = cfg().g, rowH = ROW_H[g], nodeD = NODE_D[g], B = blocks();
  var W = track.clientWidth || 360;
  var H = TOP_PAD + B * rowH + BOTTOM_PAD;
  track.style.height = H + 'px';
  svg.innerHTML = '';
  layer.innerHTML = '';
  svg.setAttribute('width', W);
  svg.setAttribute('height', H);
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);

  var swing = W * 0.24;
  var period = 20.42 / B;   // 让不同粒度下总摆动周期数保持一致
  var pts = [];
  var idx = [];
  for (var i = 0; i < B; i++) {
    idx.push(i);
    pts.push({
      x: W / 2 + swing * Math.sin(i * period),
      y: TOP_PAD + i * rowH + rowH / 2
    });
  }

  // 路径：第 i 段代表第 i 个时段的流逝
  idx.forEach(function (i) {
    if (i >= B - 1) return;
    var a = pts[i], b = pts[i + 1], my = (a.y + b.y) / 2;
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d',
      'M ' + a.x.toFixed(1) + ' ' + a.y.toFixed(1) +
      ' C ' + a.x.toFixed(1) + ' ' + my.toFixed(1) +
      ', ' + b.x.toFixed(1) + ' ' + my.toFixed(1) +
      ', ' + b.x.toFixed(1) + ' ' + b.y.toFixed(1));
    p.setAttribute('class', 'seg st-' + blockState(i, itemsInBlock(i)));
    svg.appendChild(p);
  });

  var nowBlock = isToday() ? Math.floor(nowOffset() / g) : -1;

  idx.forEach(function (i) {
    var x = pts[i].x, y = pts[i].y;
    var list = itemsInBlock(i);
    var st = blockState(i, list);
    var clock = blockStartClock(i);
    var side = x < W / 2 ? 'left' : 'right';   // 节点靠左 → 时间贴左、分支向右

    // 时间标签
    var lb = el('span', 'tlabel' +
      (clock % 60 === 0 ? ' hour' : '') +
      (clock < cfg().dayStart ? ' second' : ''), fmt(clock));
    lb.style.top = y + 'px';
    if (side === 'left') lb.style.right = (W - x + nodeD / 2 + 8) + 'px';
    else lb.style.left = (x + nodeD / 2 + 8) + 'px';
    layer.appendChild(lb);

    // 节点
    var nd = el('button', 'node st-' + st + (i === nowBlock ? ' now' : ''));
    nd.type = 'button';
    nd.style.left = x + 'px';
    nd.style.top = y + 'px';
    nd.style.width = nodeD + 'px';
    nd.style.height = nodeD + 'px';

    var txt = '';
    if (list.length > 1) {
      var doneN = list.filter(function (it) { return it.status === 'done'; }).length;
      txt = doneN + '/' + list.length;
      nd.style.fontSize = Math.round(nodeD * 0.23) + 'px';
    } else if (list.length === 1) {
      txt = GLYPH[st] || '';
      nd.style.fontSize = Math.round(nodeD * 0.32) + 'px';
    } else {
      txt = (g === 30 && clock % 60 !== 0) ? '·' : '';
      nd.style.fontSize = '16px';
    }
    nd.textContent = txt;
    nd.setAttribute('aria-label', fmt(clock) + ' 时段' + (list.length ? '，' + list.length + ' 项' : ''));
    nd.addEventListener('click', function () { openBlock(i); });
    layer.appendChild(nd);

    // 事项分支
    if (!list.length) return;
    var box = el('div', 'chips ' + (side === 'left' ? 'on-right' : 'on-left'));
    box.style.top = y + 'px';
    if (side === 'left') {
      box.style.left = (x + nodeD / 2 + 10) + 'px';
      box.style.maxWidth = Math.max(90, W - (x + nodeD / 2 + 10) - 12) + 'px';
    } else {
      box.style.right = (W - x + nodeD / 2 + 10) + 'px';
      box.style.maxWidth = Math.max(90, x - nodeD / 2 - 22) + 'px';
    }
    var maxChips = rowH >= 110 ? 3 : 2;
    list.slice(0, maxChips).forEach(function (it) {
      var chip = el('button', 'chip' + (it.status === 'done' ? ' done' : ''));
      chip.type = 'button';
      chip.appendChild(el('i', 'dot d-' + it.status));
      chip.appendChild(el('span', 't', it.title));
      chip.addEventListener('click', function () { openBlock(i); });
      box.appendChild(chip);
    });
    if (list.length > maxChips) {
      var more = el('button', 'chip more', '+' + (list.length - maxChips));
      more.type = 'button';
      more.addEventListener('click', function () { openBlock(i); });
      box.appendChild(more);
    }
    layer.appendChild(box);
  });

  // 次日分隔线
  if (cfg().dayStart > 0 && (1440 - cfg().dayStart) % g === 0) {
    var di = (1440 - cfg().dayStart) / g;
    if (di < B) {
      var dv = el('div', 'divider');
      dv.style.top = (TOP_PAD + di * rowH) + 'px';
      dv.appendChild(el('span', '', '次日'));
      layer.appendChild(dv);
    }
  }

  // 现在时刻线
  if (isToday()) {
    var nl = el('div', 'nowline');
    nl.style.top = (TOP_PAD + (nowOffset() / g) * rowH) + 'px';
    nl.appendChild(el('span', '', '现在 ' + fmt(nowMin())));
    layer.appendChild(nl);
  }

  // 空状态
  if (!itemsOfDay().length) {
    layer.appendChild(el('div', 'hint', (isToday() ? '今天' : '这天') + '还空着 · 点任意时段加第一件事'));
  }

  updateHeader();
}

/* ===== 顶栏 / 底栏 ===== */
function doneCount() {
  return itemsOfDay().filter(function (it) { return it.status === 'done'; }).length;
}
function activeCount() {
  return itemsOfDay().filter(function (it) { return it.status !== 'canceled'; }).length;
}
function plannedHours() {
  var m = 0;
  itemsOfDay().forEach(function (it) { if (it.status !== 'canceled') m += it.dur || 0; });
  return (m / 60).toFixed(1).replace(/\.0$/, '');
}

function updateHeader() {
  var d = view.date;
  var week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
  document.getElementById('date-label').textContent =
    (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + week;

  var sub = cfg().shiftName || '常规日';
  if (isToday()) sub += ' · 现在 ' + fmt(nowMin());
  else sub += viewKey() < todayKey() ? ' · 历史' : ' · 未来';
  document.getElementById('sub-label').textContent = sub;

  document.getElementById('stat-done').textContent = '完成 ' + doneCount() + '/' + activeCount();
  document.getElementById('stat-plan').textContent = '已规划 ' + plannedHours() + 'h';

  Array.prototype.forEach.call(document.querySelectorAll('#gseg button'), function (b) {
    b.classList.toggle('active', +b.dataset.g === cfg().g);
  });
  Array.prototype.forEach.call(document.querySelectorAll('#startseg button'), function (b) {
    b.classList.toggle('active', +b.dataset.start === cfg().dayStart);
  });
  if (document.activeElement !== shiftInput) shiftInput.value = cfg().shiftName || '';
}

/* ===== 时间锚点 ===== */
function scrollToNow(smooth) {
  if (!isToday()) return;
  var y = TOP_PAD + (nowOffset() / cfg().g) * ROW_H[cfg().g];
  var top = Math.max(0, y - wrap.clientHeight * 0.42);
  if (smooth && wrap.scrollTo) wrap.scrollTo({ top: top, behavior: 'smooth' });
  else wrap.scrollTop = top;
}

/* ===== 面板 ===== */
function showSheet(s) {
  if (activeSheet && activeSheet !== s) {
    activeSheet.classList.remove('open');
    activeSheet.setAttribute('aria-hidden', 'true');
  }
  activeSheet = s;
  s.classList.add('open');
  s.setAttribute('aria-hidden', 'false');
  backdrop.classList.add('open');
}
function hideSheet() {
  if (activeSheet) {
    activeSheet.classList.remove('open');
    activeSheet.setAttribute('aria-hidden', 'true');
  }
  activeSheet = null;
  backdrop.classList.remove('open');
}

function openBlock(i) {
  view.block = i;
  renderSheet();
  addInput.value = '';
  showSheet(sheet);
}

function renderSheet() {
  var i = view.block, g = cfg().g;
  var s = blockStartClock(i), e = (s + g) % 1440;
  var list = itemsInBlock(i);

  document.getElementById('sheet-title').textContent =
    fmt(s) + ' – ' + fmt(e) + (e <= s ? ' 次日' : '');
  document.getElementById('sheet-sub').textContent =
    list.length ? list.length + ' 项 · 点圆圈打钩' : '这个时段还空着';

  var ul = document.getElementById('sheet-list');
  ul.innerHTML = '';
  if (!list.length) {
    ul.appendChild(el('li', 'empty-row', '在下面输入框里加第一件事'));
  }
  list.forEach(function (it) {
    var li = el('li', 'row');
    var chkState = (it.status === 'todo' && isPastBlock(i)) ? 'overdue' : it.status;
    var chk = el('button', 'check st-' + chkState, GLYPH[it.status] || '');
    chk.type = 'button';
    chk.setAttribute('aria-label', '切换完成');
    chk.addEventListener('click', function () { toggleDone(it); });

    var t = el('div', 'rowtitle' + (it.status === 'canceled' ? ' struck' : ''), it.title);

    var more = el('button', 'icon', '⋯');
    more.type = 'button';
    more.setAttribute('aria-label', '更多操作');
    more.addEventListener('click', function () { itemMenu(it); });

    li.appendChild(chk);
    li.appendChild(t);
    li.appendChild(more);
    ul.appendChild(li);
  });
}

function toggleDone(it) {
  it.status = it.status === 'done' ? 'todo' : 'done';
  it.updatedAt = iso();
  saveData();
  renderSheet();
  render();
  haptic();
}

/* 通用选择器 */
var chooserCb = null;
function choose(title, opts, cb) {
  document.getElementById('chooser-title').textContent = title;
  var ul = document.getElementById('chooser-list');
  ul.innerHTML = '';
  chooserCb = cb;
  opts.forEach(function (o) {
    var li = document.createElement('li');
    var b = el('button', 'opt' + (o.danger ? ' danger' : ''));
    b.type = 'button';
    b.appendChild(el('span', '', o.t));
    if (o.hint) b.appendChild(el('span', 'hint-text', o.hint));
    b.addEventListener('click', function () {
      var f = chooserCb;
      chooserCb = null;
      hideSheet();
      if (f) f(o.v);
    });
    li.appendChild(b);
    ul.appendChild(li);
  });
  showSheet(chooser);
  ul.scrollTop = 0;
}

function itemMenu(it) {
  function hint(v) {
    var cur = v === 'cancel' ? 'canceled' : v;
    return cur === it.status ? '当前' : '';
  }
  choose('「' + it.title + '」', [
    { v: 'doing', t: '标记为进行中', hint: hint('doing') },
    { v: 'missed', t: '标记为未完成', hint: hint('missed') },
    { v: 'cancel', t: '取消此事', hint: hint('cancel') },
    { v: 'move', t: '移动到其他时段' },
    { v: 'del', t: '删除', danger: true }
  ], function (v) {
    if (v === 'move') { pickBlock(it); return; }
    if (v === 'del') {
      if (!confirm('删除「' + it.title + '」？')) { showSheet(sheet); return; }
      var day = dayData(viewKey(), false);
      if (day) {
        day.items = day.items.filter(function (x) { return x.id !== it.id; });
      }
    } else if (v === 'cancel') {
      it.status = 'canceled';
    } else {
      it.status = v;
    }
    it.updatedAt = iso();
    saveData();
    renderSheet();
    render();
    showSheet(sheet);
    haptic();
  });
}

function pickBlock(it) {
  var g = cfg().g, B = blocks(), cur = itemBlock(it);
  var opts = [];
  for (var i = 0; i < B; i++) {
    if (i === cur) continue;
    opts.push({
      v: i,
      t: fmt(blockStartClock(i)) + ' – ' + fmt((blockStartClock(i) + g) % 1440),
      hint: i === cur ? '当前' : ''
    });
  }
  choose('移动「' + it.title + '」到', opts, function (i) {
    it.start = blockStartClock(i);
    it.updatedAt = iso();
    saveData();
    view.block = i;
    renderSheet();
    render();
    showSheet(sheet);
    haptic();
  });
}

/* ===== 事件 ===== */
document.getElementById('prev').addEventListener('click', function () { shiftDay(-1); });
document.getElementById('next').addEventListener('click', function () { shiftDay(1); });
document.getElementById('go-now').addEventListener('click', function () {
  view.date = shiftDateOf(new Date(), cfg().dayStart);
  render();
  scrollToNow(true);
});
document.getElementById('gear').addEventListener('click', function () { showSheet(settingsSheet); });
document.getElementById('sheet-close').addEventListener('click', hideSheet);
document.getElementById('chooser-close').addEventListener('click', hideSheet);
document.getElementById('set-close').addEventListener('click', hideSheet);
backdrop.addEventListener('click', hideSheet);
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hideSheet(); });

function shiftDay(n) {
  var d = new Date(view.date);
  d.setDate(d.getDate() + n);
  view.date = d;
  wrap.scrollTop = 0;
  render();
}

document.getElementById('gseg').addEventListener('click', function (e) {
  var b = e.target.closest('button');
  if (!b || !ROW_H[+b.dataset.g] || +b.dataset.g === cfg().g) return;
  cfg().g = +b.dataset.g;
  saveData();
  render();
  scrollToNow(true);
});

document.getElementById('startseg').addEventListener('click', function (e) {
  var b = e.target.closest('button');
  if (!b) return;
  cfg().dayStart = +b.dataset.start;
  if (cfg().dayStart > 0 && (!cfg().shiftName || cfg().shiftName === '常规日')) {
    cfg().shiftName = cfg().dayStart >= 1200 ? '夜班' : '白班';
  }
  saveData();
  view.date = shiftDateOf(new Date(), cfg().dayStart);
  render();
  scrollToNow(true);
  renderSheet();
});

shiftInput.addEventListener('input', function () {
  cfg().shiftName = shiftInput.value.trim();
  saveData();
  document.getElementById('sub-label').textContent =
    (cfg().shiftName || '常规日') + (isToday() ? ' · 现在 ' + fmt(nowMin()) : '');
});

document.getElementById('reset').addEventListener('click', function () {
  if (!confirm('清空全部数据？此操作不可撤销')) return;
  data = defaultData();
  saveData();
  view.date = shiftDateOf(new Date(), 0);
  hideSheet();
  render();
  scrollToNow(false);
});

addForm.addEventListener('submit', function (e) {
  e.preventDefault();
  var t = addInput.value.trim();
  if (!t) { addInput.focus(); return; }
  dayData(viewKey(), true).items.push({
    id: uid(),
    title: t,
    start: blockStartClock(view.block),
    dur: cfg().g,
    status: 'todo',
    note: '',
    createdAt: iso(),
    updatedAt: iso()
  });
  saveData();
  addInput.value = '';
  renderSheet();
  render();
  addInput.focus();
  haptic();
});

window.addEventListener('resize', function () { render(); });

/* ===== Toast ===== */
var toastEl = document.getElementById('toast');
var toastTimer = null;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2200);
}

/* ===== 调试参数（?g=30&start=1200&demo=1） ===== */
function seedDemo() {
  var day = dayData(todayKey(), true);
  if (day.items.length) return;
  [
    ['周会纪要', 450, 'missed'],
    ['交接班：设备读数与遗留问题', 480, 'done'],
    ['写巡检脚本', 540, 'doing'],
    ['设备点检（3 号机）', 630, 'todo'],
    ['整理交接文档', 660, 'todo']
  ].forEach(function (r) {
    day.items.push({
      id: uid(),
      title: r[0],
      start: (((r[1] % 1440) + 1440) % 1440),
      dur: 30,
      status: r[2],
      note: '',
      createdAt: iso(),
      updatedAt: iso()
    });
  });
  saveData();
}

(function devOverrides() {
  try {
    var q = new URLSearchParams(location.search);
    if (q.has('g') && ROW_H[+q.get('g')]) cfg().g = +q.get('g');
    if (q.has('start')) {
      var s = +q.get('start');
      if (s >= 0 && s < 1440) cfg().dayStart = s;
    }
    if (q.has('now')) {
      var n = +q.get('now');
      if (n >= 0 && n < 1440) fakeNow = n;
    }
    if (q.get('name')) cfg().shiftName = q.get('name');
    if (q.get('demo') === '1') seedDemo();
  } catch (e) {}
})();

/* ===== 启动 ===== */
view.date = shiftDateOf(new Date(), cfg().dayStart);
render();
requestAnimationFrame(function () { scrollToNow(false); });
setInterval(function () { render(); }, 30000);

})();
