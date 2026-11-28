/* V2 · logic công việc cố định (mẫu -> lượt -> hạng mục).
   Khái niệm:
   - Lượt (run): một mẫu chạy vào một ngày. Có `runDate`. Ngày nghỉ và Chủ nhật không tạo lượt.
   - Hạng mục ngày lệch +1 của lượt ngày X nằm ở ngày làm việc kế tiếp sau X (bỏ Chủ nhật, ngày nghỉ).
     Dòng RoutineChecks của nó vẫn khóa theo run_date = X.
   - "Bỏ sót" được TÍNH RA: hạng mục tới hạn mà không có dòng RoutineChecks nào. Chỉ ghi khi người dùng chọn ở màn Soát.
   - Mẫu theo khoảng ngày trong tháng: lượt hiện mỗi ngày làm việc trong khoảng cho tới khi mọi hạng mục đã tick
     (tính cộng dồn trong khoảng). Có `remainDays` = số ngày làm việc còn lại trong khoảng, tính cả hôm nay. */
var LP = window.LP || (window.LP = {});

LP.logic = LP.logic || {};
LP.logic.routines = (function () {
  var D = LP.date, truthy = LP.util.truthy;

  function S() { return LP.store.get(); }
  function byId(list, id) { return list.filter(function (r) { return r.id === id; })[0] || null; }

  // Index dòng check theo khóa routine|item|run_date, dựng lại khi dữ liệu đổi
  var idx = null;
  LP.store.on('change', function () { idx = null; });
  function checkIndex() {
    if (idx) return idx;
    idx = {};
    S().routineChecks.forEach(function (c) { idx[c.routine_id + '|' + c.item_id + '|' + c.run_date] = c; });
    return idx;
  }
  function checkOf(rid, iid, runDate) { return checkIndex()[rid + '|' + iid + '|' + runDate] || null; }

  function itemsOf(routine, runDate) {
    return S().routineItems.filter(function (it) {
      return it.routine_id === routine.id && (!it.valid_from || it.valid_from <= runDate) && (!it.valid_to || it.valid_to >= runDate);
    }).sort(function (a, b) { return LP.util.num(a.sort_order) - LP.util.num(b.sort_order); });
  }

  // Khoảng ngày của mẫu theo tháng chứa ngày d. Trả null nếu d ngoài khoảng. Hỗ trợ khoảng vắt tháng (ví dụ 28 đến 3).
  function monthWindow(routine, d) {
    var from = parseInt(routine.month_from, 10), to = parseInt(routine.month_to, 10);
    if (!from || !to) return null;
    var dom = parseInt(d.slice(8), 10), pad = function (n) { return (n < 10 ? '0' : '') + n; };
    var ms = D.monthStart(d), start, end;
    if (from <= to) {
      if (dom < from || dom > to) return null;
      start = ms.slice(0, 8) + pad(from);
      end = ms.slice(0, 8) + pad(Math.min(to, D.daysInMonth(d)));
    } else if (dom >= from) {
      start = ms.slice(0, 8) + pad(from);
      var nm = D.addMonths(d, 1); end = nm.slice(0, 8) + pad(Math.min(to, D.daysInMonth(nm)));
    } else if (dom <= to) {
      var pm = D.addMonths(d, -1); start = pm.slice(0, 8) + pad(Math.min(from, D.daysInMonth(pm)));
      end = ms.slice(0, 8) + pad(to);
    } else return null;
    return { start: start, end: end };
  }

  function workdaysBetween(a, b) { return D.range(a, b).filter(D.isWorkday); }

  // Daily còn chạy tại ngày d (mặc định hôm nay): chưa tạm dừng và chưa qua ngày kết thúc
  function isLive(r, d) { d = d || D.today(); return truthy(r.active) && !(r.end_date && r.end_date < d); }
  // Lịch lặp có khớp ngày d không (chưa xét đã tick hết với mẫu theo khoảng)
  function scheduled(routine, d) {
    if (!truthy(routine.active) || !D.isWorkday(d)) return false;
    if (routine.end_date && d > routine.end_date) return false;   // đã kết thúc: các ngày trước ngày kết thúc giữ nguyên lịch sử
    if ((routine.created_at || '').slice(0, 10) > d) return false;   // mẫu chưa tồn tại thì không sinh lượt (không tính bỏ sót ngày trước khi tạo)
    if (routine.repeat === 'month_range') return !!monthWindow(routine, d);
    return String(routine.weekdays || '').split(',').map(function (x) { return x.trim(); }).indexOf(String(D.dow(d))) >= 0;
  }

  function mkItem(routine, it, runDate) {
    var c = checkOf(routine.id, it.id, runDate);
    var offset = parseInt(it.day_offset, 10) || 0;
    return {
      routine: routine, item: it, runDate: runDate, check: c,
      status: c ? c.status : '',                     // 'done' | 'skipped' | 'carried' | ''
      done: !!c && c.status === 'done',
      time: (c && c.set_time) || it.time || '',
      date: offset ? D.addWorkdays(runDate, offset) : runDate,
      offset: offset
    };
  }

  // Các lượt của ngày d (chỉ hạng mục ngày lệch 0). Mỗi lượt: { routine, runDate, items, done, total, remainDays }
  function runsFor(d) {
    var out = [];
    S().routines.slice().sort(function (a, b) { return LP.util.num(a.sort_order) - LP.util.num(b.sort_order); }).forEach(function (r) {
      if (!scheduled(r, d)) return;
      var items = itemsOf(r, d).filter(function (it) { return !(parseInt(it.day_offset, 10) > 0); });
      if (!items.length) return;
      var run = { routine: r, runDate: d, remainDays: null, items: [] };
      if (r.repeat === 'month_range') {
        var w = monthWindow(r, d), days = workdaysBetween(w.start, w.end);
        // Hạng mục đã tick ở một ngày khác trong khoảng
        var doneElsewhere = {}, doneToday = {};
        items.forEach(function (it) {
          days.forEach(function (x) {
            var c = checkOf(r.id, it.id, x);
            if (c && c.status === 'done') { if (x === d) doneToday[it.id] = c; else if (x < d) doneElsewhere[it.id] = c; }
          });
        });
        var open = items.filter(function (it) { return !doneElsewhere[it.id]; });
        if (!open.length) return; // tick hết ở ngày trước thì ngày này không hiện
        run.items = open.map(function (it) { return mkItem(r, it, d); });
        run.remainDays = days.filter(function (x) { return x >= d; }).length;
        run.window = w;
      } else {
        run.items = items.map(function (it) { return mkItem(r, it, d); });
      }
      run.total = run.items.length;
      run.done = run.items.filter(function (x) { return x.done; }).length;
      out.push(run);
    });
    return out;
  }

  // Hạng mục ngày lệch +1 của lượt trước, rơi vào ngày d
  function plusOneFor(d) {
    var prev = D.prevWorkday(d), out = [];
    if (D.addWorkdays(prev, 1) !== d) return out;
    S().routines.forEach(function (r) {
      if (!scheduled(r, prev) || (r.created_at || '').slice(0, 10) > prev) return;
      itemsOf(r, prev).forEach(function (it) {
        if ((parseInt(it.day_offset, 10) || 0) > 0) {
          // Mẫu khoảng ngày: đã tick ở bất kỳ ngày nào của khoảng thì không sinh mục +1 nữa
          if (r.repeat === 'month_range' && doneInWindow(r, it.id, prev)) return;
          var m = mkItem(r, it, prev); m.date = d; m.plus1 = true; out.push(m);
        }
      });
    });
    return out;
  }

  function sortByTime(a, b) {
    var ta = D.timeToMin(a.time), tb = D.timeToMin(b.time);
    if (ta == null && tb == null) return 0;
    if (ta == null) return 1;
    if (tb == null) return -1;
    return ta - tb;
  }

  // Mọi hạng mục của ngày d, xếp theo giờ: hạng mục của các lượt hôm nay + hạng mục +1 của lượt hôm trước
  function itemsFor(d) {
    var out = [];
    runsFor(d).forEach(function (run) { run.items.forEach(function (m) { out.push(m); }); });
    plusOneFor(d).forEach(function (m) { out.push(m); });
    return out.sort(sortByTime);
  }

  // Hạng mục tới hạn ở ngày làm việc d nhưng chưa xong, chưa ghi nhận gì: "bỏ sót" tính ra
  function missedOn(d) {
    var out = [];
    runsFor(d).forEach(function (run) {
      run.items.forEach(function (m) { if (!m.status) out.push(m); });
    });
    return out;
  }

  /* "Từ hôm qua" / "Việc tồn" của ngày d. Mỗi phần tử:
     { kind:'item', source:'plus1'|'missed'|'carried', routineId, itemId, runDate, title, time, setTime, label, ref }
     { kind:'task', source:'task', taskId, title, fromDate, ref }
     - plus1: hạng mục +1 của lượt hôm trước, hôm nay mới tới hạn (cũng có trong itemsFor(d), màn Agenda tự gộp)
     - missed: hạng mục của lượt ngày trước chưa tick và không có dòng ghi nhận
     - carried: hạng mục đã chọn "Mang sang mai" ở màn Soát
     - task: việc quá ngày làm mà chưa xong (xem logic-tasks)
     Khối "Từ hôm qua" chỉ lấy mục tồn trong `leftover_days` ngày lịch gần nhất (Settings, mặc định 7).
     leftovers(d, { all: true }) lấy TẤT CẢ mục chưa xử lý từ trước tới nay (tra ngược không giới hạn, chỉ chặn bởi ngày tạo mẫu;
     LP.store tải toàn bộ lịch sử để việc này đúng). Mục tồn giữ cho tới khi tick (done) hoặc bỏ qua (skipped).
     Tùy chọn { pending: true } = mục sót chưa quyết (dòng "N mục tồn chưa xử lý", màn Tồn tổng); { decided: true } = mục đã quyết làm hôm nay
     (hiện ngay trong luồng hôm nay, nhãn "Tồn từ dd/mm"). Tùy chọn { unplaced: true }: bỏ hạng mục đã xếp giờ vào hôm nay. Mục có `since` = ngày gốc để hiển thị (mẫu khoảng ngày: ngày đầu khoảng).
     Mục carried (đã mang sang / đưa vào hôm nay) là "đã quyết" tới hết ngày làm việc kế tiếp sau ngày quyết (note 'dua:yyyy-mm-dd');
     quá hạn mà chưa tick/bỏ qua thì tính lại là SÓT (missed). { withDone: true } giữ cả mục đã quyết vừa tick hôm nay.
     Việc (task) tồn giữ tới khi xong hoặc hủy (status 'cancelled'). Mẫu theo khoảng ngày: mỗi hạng mục chỉ hiện một lần.
     "Đặt giờ" (set_time) chỉ có hiệu lực trong đúng ngày đặt: ghi chú 'xep-gio:yyyy-mm-dd'. Sang ngày khác mục lại là
     tồn chưa xếp giờ (setTime rỗng). Ghi chú 'xep-gio' không có ngày (bản cũ) coi như còn hiệu lực. */
  var ALL_DAYS = 36500;   // không giới hạn: chặn dưới là ngày tạo mẫu sớm nhất
  function leftoverDays() { var n = parseInt(LP.store.setting('leftover_days', 7), 10); return n > 0 ? n : 7; }

  // Mẫu khoảng ngày: hạng mục đã tick/bỏ qua ở bất kỳ ngày nào của khoảng chứa p thì không còn tồn (tính cộng dồn)
  function doneInWindow(r, itemId, p) {
    var w = monthWindow(r, p); if (!w) return false;
    return workdaysBetween(w.start, w.end).some(function (x) { var c = checkOf(r.id, itemId, x); return c && (c.status === 'done' || c.status === 'skipped'); });
  }
  // Hạng mục ngày lệch +1 của các lượt ngày p (không kiểm tra ngày rơi)
  function plusItemsOn(p) {
    var out = [];
    S().routines.forEach(function (r) {
      if (!scheduled(r, p) || (r.created_at || '').slice(0, 10) > p) return;
      itemsOf(r, p).forEach(function (it) {
        if ((parseInt(it.day_offset, 10) || 0) > 0) {
          if (r.repeat === 'month_range' && doneInWindow(r, it.id, p)) return;
          var m = mkItem(r, it, p); m.date = D.addWorkdays(p, 1); m.plus1 = true; out.push(m);
        }
      });
    });
    return out;
  }
  function open(m) { return !m.done && m.status !== 'skipped'; }

  // Ngày người dùng QUYẾT làm một mục carried: ngày ghi trong note ('dua:yyyy-mm-dd' hoặc 'xep-gio:yyyy-mm-dd'), không có thì ngày của lượt.
  function decidedOn(c, runDate) {
    var m = c && /^(?:dua|xep-gio):(\d{4}-\d{2}-\d{2})/.exec(c.note || '');
    return m ? m[1] : runDate;
  }
  // "Đã quyết" chỉ có hiệu lực tới hết ngày làm việc kế tiếp sau ngày quyết. Quá hạn mà chưa tick/bỏ qua thì tính lại là SÓT (missed).
  function carriedValid(m, d) { return D.nextWorkday(decidedOn(m.check, m.runDate)) >= d; }
  // Mục đã tick HÔM NAY mà vốn là mục đã quyết (opts.withDone): vẫn giữ để vòng hoàn thành và thẻ "xong lúc" không đổi khi tải lại trang
  function doneToday(m, d, plus1) {
    var c = m.check;
    return !!c && c.status === 'done' && (c.done_at || '').slice(0, 10) === d && (plus1 || /^(?:dua|xep-gio):/.test(c.note || ''));
  }

  function leftovers(d, opts) {
    opts = opts || {};
    var days = opts.all ? ALL_DAYS : (opts.days || leftoverDays());
    var prev = D.prevWorkday(d), out = [], seen = {}, lo = D.add(d, -days), p = prev, guard = 0;
    if (opts.all) { var mc = ''; S().routines.forEach(function (r) { var c0 = (r.created_at || '').slice(0, 10); if (c0 && (!mc || c0 < mc)) mc = c0; }); if (mc && mc > lo) lo = mc; }   // không tra ngược trước ngày tạo mẫu sớm nhất
    plusOneFor(d).forEach(function (m) {
      if (open(m) || (opts.withDone && doneToday(m, d, true))) out.push(entry(m, 'plus1', d));
    });
    while (p >= lo && guard++ < 4000) {
      runsFor(p).forEach(function (run) {
        if ((run.routine.created_at || '').slice(0, 10) > p) return; // không tạo tồn cho ngày trước khi mẫu tồn tại
        var mr = run.routine.repeat === 'month_range';
        if (mr) { var cw = monthWindow(run.routine, d); if (cw && cw.start === run.window.start) return; } // cùng khoảng với hôm nay: đã là hạng mục của lượt hôm nay
        run.items.forEach(function (m) {
          var keepDone = opts.withDone && !mr && doneToday(m, d, false);
          if (!open(m) && !keepDone) return;
          if (mr) {
            // Tính cộng dồn trong khoảng: mỗi hạng mục một lần, đã tick/bỏ qua ở bất kỳ ngày nào của khoảng thì không tồn
            var k = run.routine.id + '|' + m.item.id + '|' + run.window.start;
            if (seen[k]) return; seen[k] = 1;
            if (doneInWindow(run.routine, m.item.id, p)) return;
          }
          var decided = !mr && m.status === 'carried' && carriedValid(m, d);
          var en = entry(m, decided || keepDone ? 'carried' : 'missed', d);
          // Mẫu khoảng ngày: ngày gốc là ngày đầu khoảng (mục tồn từ lúc khoảng bắt đầu), runDate vẫn là khóa của dòng ghi nhận
          if (run.window) { en.since = run.window.start; en.label = run.routine.name + ' ' + D.fmt(en.since); }
          out.push(en);
        });
      });
      // Hạng mục +1 của lượt p đã tới hạn từ trước hôm nay (hôm nay tới hạn thì đã xử lý ở plusOneFor)
      plusItemsOn(p).forEach(function (m) {
        if (m.date >= d) return;
        var keepDone = opts.withDone && doneToday(m, d, false);
        if (!open(m) && !keepDone) return;
        if (m.routine.repeat === 'month_range') { var k2 = m.routine.id + '|' + m.item.id + '|+1|' + (monthWindow(m.routine, p) || {}).start; if (seen[k2]) return; seen[k2] = 1; }
        var en2 = entry(m, (m.status === 'carried' && carriedValid(m, d)) || keepDone ? 'carried' : 'missed', d);
        var w2 = m.routine.repeat === 'month_range' ? monthWindow(m.routine, p) : null;
        if (w2) { en2.since = w2.start; en2.label = m.routine.name + ' ' + D.fmt(en2.since); }
        out.push(en2);
      });
      p = D.prevWorkday(p);
    }
    out.sort(function (a, b) { return (a.source === 'plus1' ? 0 : 1) - (b.source === 'plus1' ? 0 : 1) || (a.since < b.since ? -1 : a.since > b.since ? 1 : 0); });
    if (LP.logic.tasks) LP.logic.tasks.leftoverTasks(d).forEach(function (t) { if (opts.all || t.fromDate >= lo) out.push(t); });
    // unplaced: bỏ hạng mục đã được xếp giờ vào hôm nay (dùng chung cho mọi chỗ đếm "mục tồn")
    if (opts.unplaced) out = out.filter(function (e) { return !(e.kind === 'item' && e.setTime); });
    // pending: mục SÓT CHƯA QUYẾT (hạng mục bỏ sót, và việc quá ngày làm chưa xong/chưa hủy)
    if (opts.pending) out = out.filter(function (e) { return e.kind === 'task' || (e.source === 'missed' && !e.setTime); });
    // decided: mục ĐÃ QUYẾT làm hôm nay (+1 của lượt trước, đã "Mang sang mai", hoặc đã xếp giờ hôm nay). Chỉ hạng mục cố định
    if (opts.decided) out = out.filter(function (e) { return e.kind === 'item' && (e.source === 'plus1' || e.source === 'carried' || e.setTime); });
    return out;
  }
  function entry(m, source, d) {
    var c = m.check, st = (c && c.set_time) || '';
    if (st && c.note && /^xep-gio:/.test(c.note) && c.note.slice(8) !== d) st = '';
    return {
      kind: 'item', source: source, routineId: m.routine.id, itemId: m.item.id, runDate: m.runDate,
      title: m.item.title, time: st || m.item.time || '', setTime: st, since: m.runDate,
      label: m.routine.name + ' ' + D.fmt(m.runDate), ref: m
    };
  }

  // Ghi hoặc bỏ tick. status: 'done' | 'skipped' | 'carried' | '' (rỗng = bỏ tick, xóa dòng)
  function check(routineId, itemId, runDate, status, extra) {
    var cur = checkOf(routineId, itemId, runDate);
    if (!status) { if (cur) LP.store.remove('RoutineChecks', cur.id); return null; }
    var row = Object.assign({
      id: cur ? cur.id : '', routine_id: routineId, item_id: itemId, run_date: runDate,
      status: status, done_at: status === 'done' ? D.stamp() : '', set_time: cur ? cur.set_time : '', note: cur ? cur.note : ''
    }, extra || {});
    if (cur) row.created_at = cur.created_at;
    return LP.store.upsert('RoutineChecks', row);
  }

  // Mục ĐÃ QUYẾT làm ở ngày d (+1 của lượt trước, đã mang sang, đã xếp giờ): cùng nguồn với vòng "Hoàn thành" ở Agenda,
  // để Agenda, Tổng kết và biểu đồ 6 ngày đếm giống nhau. Ngày nghỉ / Chủ nhật không có.
  function decidedUnits(d) {
    if (!D.isWorkday(d)) return [];
    return leftovers(d, { days: 14, decided: true, withDone: true }).filter(function (e) { return e.kind === 'item'; });
  }

  // Tổng kết một ngày đã qua: { total, done, skipped, carried, missed }. Gồm hạng mục của lượt ngày d (ngày lệch 0)
  // và mục đã quyết làm ngày d (+1, mang sang). +1 chưa xong tính là bỏ sót, mục mang sang chưa xong tính là carried.
  function summary(d) {
    var s = { total: 0, done: 0, skipped: 0, carried: 0, missed: 0 };
    runsFor(d).forEach(function (run) {
      run.items.forEach(function (m) {
        s.total++;
        if (m.status === 'done') s.done++; else if (m.status === 'skipped') s.skipped++;
        else if (m.status === 'carried') s.carried++; else s.missed++;
      });
    });
    decidedUnits(d).forEach(function (e) {
      s.total++;
      if (e.ref.done) s.done++; else if (e.source === 'plus1') s.missed++; else s.carried++;
    });
    return s;
  }

  return {
    runsFor: runsFor, decidedUnits: decidedUnits, itemsFor: itemsFor, plusOneFor: plusOneFor, leftovers: leftovers, missedOn: missedOn,
    check: check, checkOf: checkOf, summary: summary, scheduled: scheduled, isLive: isLive, monthWindow: monthWindow, itemsOf: itemsOf,
    byId: function (id) { return byId(S().routines, id); }
  };
})();
