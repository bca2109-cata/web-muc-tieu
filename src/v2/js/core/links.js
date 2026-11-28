/* V2 · liên kết Ghi chú với bước công việc (sheet DocLinks) và hộp chọn việc dùng chung cho Agenda (Giấy nhớ) và Ghi chú.
   ref_type: routine_item (bước mẫu của Daily, nên ngày nào cũng hiện) | task_step (bước của Ad-hoc / Personal) | routine | task.
   Một ghi chú gắn được nhiều bước; một bước có nhiều ghi chú. Gỡ liên kết = xóa mềm dòng DocLinks.
   LP.links.resolve(type, id)      -> { group, parent, step, text, type, id } hoặc null nếu đích không còn
   LP.links.forDoc(docId)          -> [{ row, info }] liên kết còn dùng được của một ghi chú
   LP.links.docsFor(refs)          -> [{ doc, row }] ghi chú gắn vào một trong các ref ({ t, id }), không trùng tài liệu
   LP.links.attach / detach        ghi / gỡ liên kết
   LP.links.tree(opts)             -> cây DAILY / AD-HOC / PERSONAL -> việc lớn -> bước
   LP.links.openPicker(opts)       hộp chọn có ô tìm, dấu ✓ cho mục đã chọn */
var LP = window.LP || (window.LP = {});

LP.links = (function () {
  var esc = LP.util.esc, num = LP.util.num, fold = LP.util.fold, D = LP.date;
  function S() { return LP.store.get(); }
  function find(sheet, id) { return LP.store.find(sheet, id); }
  function groupOfTask(t) { return t.kind === 'canhan' ? 'Personal' : 'Ad-hoc'; }

  function resolve(type, id) {
    var g, parent, step = '';
    if (type === 'routine_item') {
      var it = find('RoutineItems', id), r = it && find('Routines', it.routine_id);
      if (!it || !r) return null;
      g = 'Daily'; parent = r.name; step = it.title;
    } else if (type === 'routine') {
      var r2 = find('Routines', id); if (!r2) return null;
      g = 'Daily'; parent = r2.name;
    } else if (type === 'task_step') {
      var st = find('TaskSteps', id), t = st && find('Tasks', st.task_id);
      if (!st || !t) return null;
      g = groupOfTask(t); parent = t.title; step = st.title;
    } else if (type === 'task') {
      var t2 = find('Tasks', id); if (!t2) return null;
      g = groupOfTask(t2); parent = t2.title;
    } else return null;
    var short = step ? parent + ' › ' + step : parent;
    return { type: type, id: id, group: g, parent: parent, step: step, short: short, text: g + ' · ' + short };
  }

  function forDoc(docId) {
    return S().docLinks.filter(function (l) { return l.doc_id === docId; }).map(function (l) {
      return { row: l, info: resolve(l.ref_type, l.ref_id) };
    }).filter(function (x) { return x.info; });
  }
  function docById(id) { return S().docs.filter(function (d) { return d.id === id; })[0] || null; }
  // refs: [{ t: ref_type, id }]. Mỗi tài liệu chỉ xuất hiện một lần
  function docsFor(refs) {
    var out = [], seen = {};
    S().docLinks.forEach(function (l) {
      if (!refs.some(function (r) { return r.t === l.ref_type && r.id === l.ref_id; })) return;
      var k = l.doc_id + '|' + (l.heading_id || '');
      if (seen[k]) return;
      var d = docById(l.doc_id); if (!d || LP.util.truthy(d.deleted)) return;
      seen[k] = 1; out.push({ doc: d, row: l, hid: l.heading_id || '' });
    });
    // Đã gắn cả ghi chú thì không lặp thêm các mục của chính ghi chú đó
    var whole = {}; out.forEach(function (x) { if (!x.hid) whole[x.doc.id] = 1; });
    return out.filter(function (x) { return !x.hid || !whole[x.doc.id]; });
  }
  function has(docId, type, id) {
    return S().docLinks.filter(function (l) { return l.doc_id === docId && l.ref_type === type && l.ref_id === id; })[0] || null;
  }
  // hid (tùy chọn): mục (heading) trong ghi chú mà liên kết trỏ tới
  function attach(docId, type, id, hid) {
    var cur = has(docId, type, id);
    if (cur) return hid && cur.heading_id !== hid ? LP.store.upsert('DocLinks', Object.assign({}, cur, { heading_id: hid })) : null;
    return LP.store.upsert('DocLinks', { doc_id: docId, ref_type: type, ref_id: id, heading_id: hid || '' });
  }
  function detach(row) { return LP.store.remove('DocLinks', row.id); }
  function countFor(docId) { return forDoc(docId).length; }

  /* ---------- Cây việc để chọn ---------- */
  // Mọi Daily đang chạy (bước hiệu lực hôm nay) và mọi Ad-hoc / Personal chưa xong, chưa hủy
  function tree() {
    var today = D.today(), daily = [], adhoc = [], personal = [];
    S().routines.filter(function (r) { return LP.logic.routines.isLive(r, today); })
      .sort(function (a, b) { return num(a.sort_order) - num(b.sort_order); }).forEach(function (r) {
        daily.push({ type: 'routine', id: r.id, title: r.name, steps: LP.logic.routines.itemsOf(r, today).map(function (it) { return { type: 'routine_item', id: it.id, title: it.title }; }) });
      });
    S().tasks.filter(function (t) { return t.status !== 'done' && t.status !== 'cancelled'; })
      .sort(function (a, b) { return String(a.due_date || '9') < String(b.due_date || '9') ? -1 : 1; }).forEach(function (t) {
        var p = { type: 'task', id: t.id, title: t.title, steps: LP.logic.tasks.stepsOf(t.id).map(function (s) { return { type: 'task_step', id: s.id, title: s.title }; }) };
        (t.kind === 'canhan' ? personal : adhoc).push(p);
      });
    return [{ key: 'daily', title: 'DAILY', parents: daily }, { key: 'adhoc', title: 'AD-HOC', parents: adhoc }, { key: 'personal', title: 'PERSONAL', parents: personal }];
  }

  /* ---------- Hộp chọn ----------
     opts: { title, groups (từ tree() hoặc tự dựng), isOn(type, id) -> bool, multi, onPick(type, id, wasOn) } */
  function openPicker(opts) {
    var groups = opts.groups;
    function rowsHtml() {
      var h = '';
      groups.forEach(function (g) {
        if (!g.parents.length) return;
        h += '<section class="lk-group" data-group="' + esc(g.key) + '"><h3 class="lk-gh">' + esc(g.title) + '</h3>';
        g.parents.forEach(function (p) {
          h += '<div class="lk-set" data-q="' + esc(fold(p.title + ' ' + p.steps.map(function (s) { return s.title; }).join(' '))) + '" data-pq="' + esc(fold(p.title)) + '">' + opt(p, 'lk-parent');
          p.steps.forEach(function (s) { h += opt(s, 'lk-step', fold(s.title)); });
          h += '</div>';
        });
        h += '</section>';
      });
      return h || '<p class="muted">Chưa có việc nào để chọn.</p>';
    }
    function opt(x, cls, q) {
      var on = opts.isOn(x.type, x.id);
      return '<button type="button" class="lk-opt ' + cls + (on ? ' is-on' : '') + '" data-t="' + esc(x.type) + '" data-id="' + esc(x.id) + '"' + (q != null ? ' data-sq="' + esc(q) + '"' : '') + ' aria-pressed="' + on + '">' +
        '<span class="lk-t">' + esc(x.title) + '</span><span class="lk-ck" aria-hidden="true">' + (on ? LP.ui.icon('check', 'ic18') : '') + '</span></button>';
    }
    var s = LP.ui.sheet(opts.title || 'Gắn vào việc',
      '<label class="lk-find">' + LP.ui.icon('search', 'ic18') + '<input type="search" class="input" placeholder="Tìm việc hoặc bước…" autocomplete="off" aria-label="Tìm việc hoặc bước"></label>' +
      '<div class="lk-list">' + rowsHtml() + '</div><p class="lk-none muted" hidden>Không thấy việc nào khớp.</p>' +
      (opts.multi ? '<div class="modal-foot"><span class="spacer"></span><button type="button" class="btn btn-primary" data-close>Xong</button></div>' : ''));
    var el = s.el, list = el.querySelector('.lk-list'), none = el.querySelector('.lk-none');
    el.classList.add('lk-modal');
    el.querySelector('.lk-find input').addEventListener('input', function (e) {
      var q = fold(e.target.value).trim(), any = false;
      Array.prototype.forEach.call(list.querySelectorAll('.lk-set'), function (set) {
        var hitParent = !q || set.getAttribute('data-pq').indexOf(q) >= 0, shown = hitParent || set.getAttribute('data-q').indexOf(q) >= 0;
        set.hidden = !shown; if (shown) any = true;
        Array.prototype.forEach.call(set.querySelectorAll('.lk-step'), function (b) { b.hidden = !hitParent && b.getAttribute('data-sq').indexOf(q) < 0; });
      });
      Array.prototype.forEach.call(list.querySelectorAll('.lk-group'), function (g) { g.hidden = !g.querySelector('.lk-set:not([hidden])'); });
      none.hidden = any;
    });
    list.addEventListener('click', function (e) {
      var b = e.target.closest('.lk-opt'); if (!b) return;
      var type = b.getAttribute('data-t'), id = b.getAttribute('data-id'), was = b.classList.contains('is-on');
      if (opts.multi) {
        opts.onPick(type, id, was);
        var on = !was; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on);
        b.querySelector('.lk-ck').innerHTML = on ? LP.ui.icon('check', 'ic18') : '';
      } else { s.close(); opts.onPick(type, id, was); }
    });
    return s;
  }

  return { resolve: resolve, forDoc: forDoc, docsFor: docsFor, has: has, attach: attach, detach: detach, countFor: countFor, tree: tree, openPicker: openPicker, docById: docById };
})();
