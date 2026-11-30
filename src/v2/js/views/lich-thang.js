/* V2 · Phần 2: Lịch tháng. Gắn vào màn Lịch (lich-tuan.js) qua LP.lich.setMonth. */
(function () {
  var D = LP.date, UI = LP.ui, esc = LP.ui.esc;

  function earliestCheck() {
    var m = '';
    LP.store.get().routineChecks.forEach(function (c) { if (c.run_date && (!m || c.run_date < m)) m = c.run_date; });
    return m;
  }

  // Thanh mảnh cho mẫu theo khoảng ngày, phủ các ngày trong khoảng
  function rangeBars(d, routines) {
    var out = '';
    routines.forEach(function (r) {
      var w = LP.logic.routines.monthWindow(r, d);
      if (!w) return;
      var first = d === w.start || D.dow(d) === 1, last = d === w.end;
      out += '<i class="mbar' + (d === w.start ? ' s' : '') + (last ? ' e' : '') + '" title="' + esc(r.name) + ' ' + parseInt(w.start.slice(8), 10) + '–' + parseInt(w.end.slice(8), 10) + '">' +
        (first ? '<span>' + esc(r.name) + '</span>' : '') + '</i>';
    });
    return out;
  }

  function cell(d, month, ctx) {
    var today = D.today(), past = d < today, other = d.slice(0, 7) !== month.slice(0, 7);
    var off = D.isDayOff(d), sun = D.dow(d) === 7;
    var mark = '';
    if (off) mark = '<span class="mmark nghi">Nghỉ</span>';
    else if (past && !sun && ctx.first && d >= ctx.first) {
      var s = LP.logic.routines.summary(d);
      if (s.total) mark = s.missed ? '<span class="mmark sot" title="' + s.missed + ' hạng mục sót">!</span>' : '<span class="mmark du" title="Đủ">' + UI.icon('check', 'ic18') + '</span>';
    }
    // Ô ghi tên việc và hạn (tối đa 2 dòng, thừa thì "+N"). Việc đã hủy không có mặt; bộ lọc "Quan trọng trở lên" áp dụng cả ở đây
    var items = LP.lich.dayItems(d), lines = '', n = items.length, dots = '';
    items.slice(0, 2).forEach(function (x) {
      lines += '<span class="mline' + (x.due ? ' due' : '') + (x.done ? ' is-done' : '') + '">' + (x.due ? '<i class="mdot"></i>' : '') + esc(x.title) + '</span>';
    });
    if (n > 2) lines += '<span class="mmore">+' + (n - 2) + '</span>';
    items.filter(function (x) { return x.due; }).slice(0, 3).forEach(function (x) { dots += '<i class="mdot" title="' + esc(x.title) + '"></i>'; });
    return '<button type="button" class="mcell' + (d === today ? ' is-today' : '') + (off || sun ? ' is-off' : '') + (other ? ' is-other' : '') + '" data-cell="' + d + '"' +
      ' aria-label="' + D.weekdayName(d) + ' ' + D.fmt(d) + (n ? ', ' + n + ' mục' : '') + '">' +
      '<span class="mtop"><b class="num">' + parseInt(d.slice(8), 10) + '</b>' + mark + '</span>' +
      '<span class="mlines">' + lines + '</span><span class="mdots">' + dots + '</span><span class="mcount">' + (n ? '<b class="num">' + n + '</b> mục' : '') + '</span>' +
      '<span class="mbars">' + rangeBars(d, ctx.ranges) + '</span></button>';
  }

  // Một tuần = một hàng lưới 7 cột: các ô ngày ở dưới, lớp dải (Daily rồi các làn việc nhiều ngày) phủ lên cùng lưới
  function week(days, ms, ctx) {
    var lay = LP.lich.mdLayout(days);
    var cells = days.map(function (d) { return cell(d, ms, ctx); }).join('');
    var bands = days.map(function (d, i) { return LP.lich.dailyHtml(d, i + 1, 1); }).join('') +
      lay.items.map(function (it) { return LP.lich.bandHtml(it, it.lane + 2); }).join('') +
      lay.hidden.map(function (n, i) {
        return n ? '<button type="button" class="mband-more" data-weekof="' + days[i] + '" style="grid-row:' + (lay.lanes + 2) + ';grid-column:' + (i + 1) + '" title="Xem tuần này">+' + n + ' việc</button>' : '';
      }).join('');
    return '<div class="mweek" data-wk="' + days[0] + '" style="--lanes:' + lay.lanes + ';--more:' + (lay.more ? 1 : 0) + '">' + cells +
      '<div class="mbands">' + bands + '</div></div>';
  }

  function render(el, st) {
    var ms = D.monthStart(st.anchor), start = D.startOfWeek(ms), end = D.add(D.startOfWeek(D.monthEnd(ms)), 6);
    var ctx = {
      first: earliestCheck(),
      ranges: LP.store.get().routines.filter(function (r) { return r.repeat === 'month_range' && LP.util.truthy(r.active); })
    };
    var heads = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(function (x) { return '<div class="mhead">' + x + '</div>'; }).join('');
    var all = D.range(start, end), weeks = '';
    for (var i = 0; i < all.length; i += 7) weeks += week(all.slice(i, i + 7), ms, ctx);
    var lab = 'Tháng ' + parseInt(ms.slice(5, 7), 10) + '/' + ms.slice(0, 4);
    el.innerHTML = '<div class="lich-bar">' + LP.lich.seg('thang') + LP.lich.nav(lab, 'Tháng trước', 'Tháng sau', 'Tháng này') + LP.lich.filterHtml() + '</div>' +
      '<div class="lmonth"><div class="mheads">' + heads + '</div>' + weeks + '</div>' +
      '<p class="muted lmonth-note"><i class="mkey adhoc"></i> Ad-hoc · <i class="mkey canhan"></i> Personal · <i class="mdot"></i> ngày hạn · ' +
      'Daily: <span class="mmark du">' + UI.icon('check', 'ic18') + '</span> làm đủ · <span class="mmark sot">!</span> có sót · bấm để xem từng mục</p>';
  }

  LP.lich.setMonth({ render: render });
})();
