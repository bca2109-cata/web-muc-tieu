/* V2 · logic việc (ad-hoc và cá nhân): độ khẩn, quỹ giờ, gợi ý ngày làm, việc tồn, bước con.
   Khẩn cấp do web tự tính từ hạn chót, không chọn tay:
   - 'rat-khan': hạn chót là hôm nay hoặc đã quá hạn · 'khan': hạn trong 2 ngày tới · '': không khẩn hoặc đã xong. */
var LP = window.LP || (window.LP = {});

LP.logic = LP.logic || {};
LP.logic.tasks = (function () {
  var D = LP.date, num = LP.util.num;

  function S() { return LP.store.get(); }
  function stepsOf(taskId) {
    return S().taskSteps.filter(function (s) { return s.task_id === taskId; })
      .sort(function (a, b) { return num(a.sort_order) - num(b.sort_order); });
  }

  function urgency(task, today) {
    if (!task || task.status === 'done' || task.status === 'cancelled' || !task.due_date) return '';
    var left = D.diff(task.due_date, today || D.today());
    if (left <= 0) return 'rat-khan';
    if (left <= 2) return 'khan';
    return '';
  }

  // Ngày làm sớm nhất còn lại của việc: bước chưa xong có ngày làm, hoặc ngày làm của việc
  function nextDo(task) {
    var steps = stepsOf(task.id);
    if (steps.length) {
      var open = steps.filter(function (s) { return s.status !== 'done' && s.do_date; }).map(function (s) { return s.do_date; }).sort();
      if (open.length) return open[0];
      if (steps.some(function (s) { return s.status !== 'done'; })) return task.do_date || '';
    }
    return task.do_date || '';
  }

  // Gợi ý ngày làm = ngày làm việc trước hạn chót 1 ngày. Không gợi ý về quá khứ: nhỏ nhất là hôm nay (hoặc ngày làm việc kế tiếp)
  function suggestDoDate(due) {
    if (!due) return '';
    var d = D.addWorkdays(due, -1), t = D.today();
    if (d < t) d = D.isWorkday(t) ? t : D.nextWorkday(t);
    return d;
  }

  /* ---------- Việc nhiều ngày ----------
     Việc Ad-hoc / Personal chưa hủy có do_date và due_date, due_date > do_date. Khoảng = do_date → due_date.
     Ad-hoc chỉ tính ngày làm việc (bỏ Chủ nhật, ngày nghỉ); Personal tính mọi ngày. Dưới 2 ngày hợp lệ thì coi như việc thường. */
  function span(t) {
    if (!t || t.status === 'cancelled' || !t.do_date || !t.due_date || t.due_date <= t.do_date) return null;
    var all = t.kind === 'canhan', days = D.range(t.do_date, t.due_date).filter(function (d) { return all || D.isWorkday(d); });
    if (days.length < 2) return null;
    return { start: t.do_date, end: t.due_date, days: days, total: days.length, personal: all,
      index: function (d) { return days.indexOf(d) + 1; } };
  }
  function isMulti(t) { return !!span(t); }
  function doneDay(row) { return row && row.status === 'done' ? String(row.done_at || '').slice(0, 10) : ''; }
  // Các phần của việc nhiều ngày đi theo khoảng: cả việc (khi chưa chia bước ngày riêng và không có bước ngày) hoặc từng bước không có ngày riêng.
  // Mỗi phần: { step, row, done, countDay }. countDay = ngày tính vào tỷ lệ hoàn thành: ngày xong nếu đã xong, ngày hạn nếu chưa.
  function spanParts(t, sp) {
    var steps = stepsOf(t.id), dated = steps.some(function (x) { return x.do_date; });
    var rows = dated ? steps.filter(function (x) { return !x.do_date; }).map(function (x) { return { step: x, row: x }; }) : [{ step: null, row: t }];
    return rows.map(function (p) {
      var done = p.row.status === 'done', dd = doneDay(p.row);
      p.done = done;
      p.doneDay = done ? (dd && dd >= sp.start ? dd : sp.start) : '';
      p.countDay = done ? p.doneDay : sp.end;
      return p;
    });
  }
  // Thời lượng của phần ở ngày thứ k trong n ngày: chia đều, làm tròn phút, phần dư dồn vào ngày cuối
  function shareOf(total, k, n) {
    var m = Math.round(num(total)), base = Math.floor(m / n);
    return k === n ? m - base * (n - 1) : base;
  }
  // Việc nhiều ngày giao với [from, to]: [{ task, span, done, doneDay }] (kể cả đã xong, để Lịch vẽ mờ). Không gồm việc đã hủy.
  function spans(from, to) {
    var out = [];
    S().tasks.forEach(function (t) {
      var sp = span(t); if (!sp || sp.end < from || sp.start > to) return;
      out.push({ task: t, span: sp, done: t.status === 'done', doneDay: t.status === 'done' ? (doneDay(t) || sp.start) : '' });
    });
    return out;
  }

  // Việc ở ngày d: việc có ngày làm = d (không có bước), cộng các bước có ngày làm = d. Gồm cả đã xong.
  // Việc nhiều ngày chưa xong hiện ở mọi ngày hợp lệ trong khoảng; đã xong thì hiện từ ngày đầu tới ngày xong.
  // Mục nhiều ngày có thêm: multi { k, n, start, end }, counted (true ở đúng ngày được tính vào tỷ lệ hoàn thành).
  function tasksFor(d) {
    var out = [];
    S().tasks.forEach(function (t) {
      if (t.status === 'cancelled') return;
      var steps = stepsOf(t.id), sp = span(t);
      var dated = steps.filter(function (s) { return s.do_date; });
      function entry(step, extra) {
        var r = step || t;
        return Object.assign({ task: t, step: step, title: r.title, duration: num(r.duration_min), time: r.do_time || '', done: r.status === 'done' }, extra || {});
      }
      function spanEntries() {
        var k = sp.index(d); if (!k) return;
        spanParts(t, sp).forEach(function (p) {
          if (p.done && d > p.doneDay) return;
          out.push(entry(p.step, { duration: shareOf(p.row.duration_min, k, sp.total), time: p.step ? p.step.do_time || '' : '', multi: { k: k, n: sp.total, start: sp.start, end: sp.end }, counted: d === p.countDay }));
        });
      }
      if (dated.length) {
        dated.forEach(function (s) { if (s.do_date === d) out.push(entry(s)); });
        // Bước không có ngày riêng đi theo ngày làm của việc, hoặc theo khoảng nếu là việc nhiều ngày
        if (sp) spanEntries();
        else if (t.do_date === d) steps.filter(function (s) { return !s.do_date; }).forEach(function (s) { out.push(entry(s)); });
      } else if (sp) spanEntries();
      else if (t.do_date === d) out.push(entry(null));
    });
    return out;
  }

  // Quỹ giờ của ngày d (phút). Chỉ tính Việc, không tính công việc cố định.
  // Quỹ việc ad-hoc: cài đặt quota_work (mặc định 180, 3h). Quỹ việc cá nhân: quota_evening (mặc định 90, 1h30).
  // Ngày không làm việc (Chủ nhật, ngày nghỉ): quỹ ad-hoc = 0, quỹ cá nhân = quota_off (mặc định 240).
  // Đột xuất của ngày trừ vào quỹ ad-hoc.
  function capacity(d) {
    var workday = D.isWorkday(d);
    var qWork = workday ? num(LP.store.setting('quota_work', 180)) : 0;
    var qEve = workday ? num(LP.store.setting('quota_evening', 90)) : num(LP.store.setting('quota_off', 240));
    var adhoc = 0, canhan = 0, interrupt = 0;
    tasksFor(d).forEach(function (x) { if (x.task.kind === 'canhan') canhan += x.duration; else adhoc += x.duration; });
    S().interruptions.forEach(function (i) { if (i.date === d) interrupt += num(i.duration_min); });
    var work = { quota: qWork, used: adhoc + interrupt, adhoc: adhoc, interrupt: interrupt };
    var eve = { quota: qEve, used: canhan };
    [work, eve].forEach(function (p) { p.left = p.quota - p.used; p.over = p.used > p.quota; });
    return { date: d, work: work, evening: eve, interruptionMin: interrupt, usedTotal: work.used + eve.used };
  }

  // Việc tồn: việc chưa xong mà ngày làm (còn lại sớm nhất) đã qua trước ngày d.
  // Việc nhiều ngày chưa tới hạn thì không tồn: phần đi theo khoảng chỉ tồn khi ngày d đã qua ngày hạn (tồn từ ngày hạn).
  function leftoverTasks(d) {
    var out = [];
    S().tasks.forEach(function (t) {
      if (t.status === 'done' || t.status === 'cancelled') return;
      var sp = span(t), f;
      if (sp) {
        var steps = stepsOf(t.id), cands = [];
        steps.forEach(function (s) { if (s.status !== 'done' && s.do_date) cands.push(s.do_date); });
        if (spanParts(t, sp).some(function (p) { return !p.done; })) cands.push(sp.end);
        f = cands.sort()[0];
      } else f = nextDo(t);
      if (!f || f >= d) return;
      out.push({
        kind: 'task', source: 'task', taskId: t.id, title: t.title, fromDate: f,
        label: 'chưa xong từ ' + D.fmt(f), urgency: urgency(t, d), ref: t
      });
    });
    return out.sort(function (a, b) { return a.fromDate < b.fromDate ? -1 : 1; });
  }

  // Các mục tính vào tỷ lệ hoàn thành của ngày d: mục thường theo ngày làm; việc nhiều ngày chỉ một lần, vào ngày xong hoặc ngày hạn
  function countUnits(d) {
    var out = [];
    tasksFor(d).forEach(function (x) { if (!x.multi) out.push({ task: x.task, step: x.step, done: x.done }); });
    S().tasks.forEach(function (t) {
      var sp = span(t); if (!sp) return;
      spanParts(t, sp).forEach(function (p) { if (p.countDay === d) out.push({ task: t, step: p.step, done: p.done }); });
    });
    return out;
  }

  // Hủy việc: việc không còn cần làm (khác "xong"). status 'cancelled'. Bỏ hủy thì về 'todo'.
  function setCancelled(task, on) {
    return LP.store.upsert('Tasks', Object.assign({}, task, { status: on ? 'cancelled' : 'todo', done_at: '' }));
  }

  function progress(task) {
    var st = stepsOf(task.id);
    if (!st.length) return { done: task.status === 'done' ? 1 : 0, total: 1, hasSteps: false };
    return { done: st.filter(function (s) { return s.status === 'done'; }).length, total: st.length, hasSteps: true };
  }

  function setDone(task, done) {
    return LP.store.upsert('Tasks', Object.assign({}, task, { status: done ? 'done' : 'todo', done_at: done ? D.stamp() : '' }));
  }
  // Tick một bước. Tick hết bước thì việc tự xong. Bỏ tick một bước thì việc quay lại chưa xong.
  function toggleStep(step) {
    var done = step.status !== 'done';
    LP.store.upsert('TaskSteps', Object.assign({}, step, { status: done ? 'done' : 'todo', done_at: done ? D.stamp() : '' }));
    var task = LP.store.find('Tasks', step.task_id);
    if (task) {
      var all = stepsOf(task.id).every(function (s) { return s.status === 'done'; });
      if (all && task.status !== 'done') setDone(task, true);
      else if (!all && task.status === 'done') setDone(task, false);
    }
    return done;
  }

  // Đổi ngày/giờ làm của việc hoặc bước. time: undefined = giữ giờ, '' = bỏ giờ, 'HH:MM' = đặt giờ.
  // Trả { ok, reason ('past'|'same'), late (số ngày trễ hạn, 0 nếu không), apply() -> dòng cũ để hoàn tác }.
  // apply() chỉ ghi khi gọi, để giao diện còn hỏi xác nhận khi trễ hạn.
  function moveDoDate(task, step, date, time) {
    var D = LP.date;
    if (!date) return { ok: false, reason: 'same' };
    if (date < D.today()) return { ok: false, reason: 'past' };
    var row = step || task, curDate = (step && step.do_date) || task.do_date, curTime = row.do_time || '';
    if (curDate === date && (time === undefined || time === curTime)) return { ok: false, reason: 'same' };
    var late = task.due_date && date !== curDate ? Math.max(0, D.diff(date, task.due_date)) : 0;
    return { ok: true, late: late, apply: function () {
      var before = Object.assign({}, row), patch = { do_date: date };
      if (time !== undefined) patch.do_time = time;
      LP.store.upsert(step ? 'TaskSteps' : 'Tasks', Object.assign({}, before, patch));
      return before;
    } };
  }

  return {
    span: span, isMulti: isMulti, spans: spans, countUnits: countUnits, moveDoDate: moveDoDate, urgency: urgency, capacity: capacity, suggestDoDate: suggestDoDate, tasksFor: tasksFor, stepsOf: stepsOf,
    nextDo: nextDo, leftoverTasks: leftoverTasks, progress: progress, setDone: setDone, setCancelled: setCancelled, toggleStep: toggleStep
  };
})();
