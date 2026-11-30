/* V2 · test Việc nhiều ngày và Lịch dạng timeline. Chạy: npm run test:v2 -- phan-10
   Mock: t-md-baocao (Ad-hoc 26/11 → 01/12, 240 phút), t-md-dean (Ad-hoc 27/11 → 04/12, qua 2 tuần), t-md-donnha (Personal 29 → 30/11), t-md-xong (xong sớm 28/11). */
module.exports = async function (h) {
  const A = h.assert;
  const WEEK = '#/lich?view=tuan&date=2026-11-25';
  const MONTH = '#/lich?view=thang&date=2026-11-25';
  const ev = async (fn, arg, q) => { const page = await h.open({ hash: '#/agenda', query: q }); return page.evaluate(fn, arg); };
  const setTask = (page, id, patch) => page.evaluate(([i, p]) => { const t = LP.store.find('Tasks', i); LP.store.upsert('Tasks', Object.assign({}, t, p)); }, [id, patch]);

  await h.test('Định nghĩa: Ad-hoc chỉ đếm ngày làm việc, Personal đếm mọi ngày, việc 1 ngày không phải nhiều ngày', async () => {
    const r = await ev(() => {
      const T = LP.logic.tasks, t = id => LP.store.find('Tasks', id), sp = id => T.span(t(id));
      return { bc: sp('t-md-baocao').total, dean: sp('t-md-dean').total, dn: sp('t-md-donnha').total, kham: T.isMulti(t('t-kham')),
        idx: [sp('t-md-baocao').index('2026-11-26'), sp('t-md-baocao').index('2026-12-01')], nghi: sp('t-md-baocao').days.indexOf('2026-11-30') };
    });
    // Báo cáo 26/11 → 01/12: 26, 27, 28 (T7 là ngày làm việc), 30/11 nghỉ phép, 01/12 → 4 ngày
    A.deepStrictEqual(r, { bc: 4, dean: 6, dn: 2, kham: false, idx: [1, 4], nghi: -1 });
  });

  await h.test('Agenda: việc nhiều ngày hiện ở mọi ngày trong khoảng (cả ngày tương lai), không hiện trước ngày bắt đầu', async () => {
    const before = await (await h.open({ hash: '#/agenda?date=2026-11-25' })).locator('.ag-item', { hasText: 'Báo cáo quý 4 tổng hợp' }).count();
    A.strictEqual(before, 0, 'chưa tới ngày bắt đầu không được hiện');
    for (const [d, chip] of [['2026-11-26', 'Ngày 1/4'], ['2026-11-27', 'Ngày 2/4'], ['2026-11-28', 'Ngày 3/4'], ['2026-12-01', 'Ngày hạn']]) {
      const page = await h.open({ hash: '#/agenda?date=' + d });
      const row = page.locator('.ag-item', { hasText: 'Báo cáo quý 4 tổng hợp' });
      A.strictEqual(await row.count(), 1, d + ' phải có việc nhiều ngày');
      const tx = (await row.textContent()).replace(/\s+/g, ' ');
      A.ok(tx.includes(chip), d + ' thiếu ' + chip + ': ' + tx);
      A.ok(await row.locator('.ag-md-due').count() === 1, d + ' thiếu chip hạn');
    }
    const due = await h.open({ hash: '#/agenda?date=2026-12-01', query: 'mock=1&today=2026-12-01&now=11:05' });
    A.ok((await due.locator('.ag-item', { hasText: 'Báo cáo quý 4 tổng hợp' }).locator('.ag-md-chip').textContent()).includes('Hôm nay là hạn'), 'đúng ngày hạn thì chip đỏ "Hôm nay là hạn"');
    const page = await h.open({ hash: '#/agenda?date=2026-11-27' });
    A.strictEqual(await page.locator('.ag-md-dots i').first().evaluate(e => e.className).then(c => /is-/.test(c)), true, 'thiếu hàng chấm tiến độ');
    A.ok((await page.locator('.ag-item', { hasText: 'Đề án chuyển đổi số' }).locator('.ag-md-due').innerText()).includes('hạn 04/12'));
    A.strictEqual(await page.locator('.ag-item', { hasText: 'Đề án chuyển đổi số' }).locator('.ag-md-dots i').count(), 6, '6 ngày = 6 chấm');
  });

  await h.test('Tick xong ở một ngày là xong cả việc: ngày sau không hiện nữa, bỏ tick thì hiện lại, hoàn trả quỹ giờ', async () => {
    const page = await h.open({ hash: '#/agenda?date=2026-11-26', query: 'mock=1&today=2026-11-26&now=11:05' });
    const q = d => page.evaluate(x => LP.logic.tasks.capacity(x).work.used, d);
    const before28 = await q('2026-11-28');
    await page.evaluate(() => { const t = LP.store.find('Tasks', 't-md-baocao'); LP.store.upsert('Tasks', Object.assign({}, t, { status: 'done', done_at: '2026-11-26 10:00' })); });
    const on = d => page.evaluate(x => LP.logic.tasks.tasksFor(x).some(e => e.task.id === 't-md-baocao'), d);
    A.ok(await on('2026-11-26'), 'ngày xong vẫn hiện (đã xong)');
    A.ok(!(await on('2026-11-27')) && !(await on('2026-11-28')), 'sau ngày xong không còn hiện');
    A.strictEqual(await q('2026-11-28'), before28 - 60, 'quỹ giờ ngày sau phải được trả lại');
    await page.evaluate(() => { const t = LP.store.find('Tasks', 't-md-baocao'); LP.store.upsert('Tasks', Object.assign({}, t, { status: 'todo', done_at: '' })); });
    A.ok(await on('2026-11-28') && await q('2026-11-28') === before28, 'bỏ tick thì việc và quỹ giờ trở lại');
    // Việc xong sớm (t-md-xong, xong 28/11): hiện từ 27 tới 28, không hiện 29, 01/12
    const seen = await page.evaluate(() => ['2026-11-26', '2026-11-27', '2026-11-28', '2026-12-01'].map(x => LP.logic.tasks.tasksFor(x).some(e => e.task.id === 't-md-xong')));
    A.deepStrictEqual(seen, [false, true, true, false]);
  });

  await h.test('Quỹ giờ: thời lượng chia đều theo ngày (làm tròn phút, phần dư dồn vào ngày cuối)', async () => {
    const r = await ev(() => {
      const T = LP.logic.tasks, days = ['2026-11-26', '2026-11-27', '2026-11-28', '2026-12-01'];
      const of = () => days.map(d => (T.tasksFor(d).find(e => e.task.id === 't-md-baocao') || {}).duration);
      const a = of(); const t = LP.store.find('Tasks', 't-md-baocao');
      LP.store.upsert('Tasks', Object.assign({}, t, { duration_min: 250 }));
      return { a: a, b: of(), used: T.capacity('2026-11-27').work.used - 0 };
    });
    A.deepStrictEqual(r.a, [60, 60, 60, 60]);
    A.deepStrictEqual(r.b, [62, 62, 62, 64]);
    A.ok(r.b.reduce((x, y) => x + y, 0) === 250);
  });

  await h.test('Tồn: đang trong khoảng thì không tồn; quá hạn mà chưa xong thì tồn "chưa xong từ <hạn>", rất khẩn', async () => {
    const r = await ev(() => {
      const T = LP.logic.tasks, lf = d => T.leftoverTasks(d).filter(x => x.taskId === 't-md-baocao');
      return { mid: lf('2026-11-29').length, dueDay: lf('2026-12-01').length, after: lf('2026-12-02')[0] || null };
    });
    A.strictEqual(r.mid, 0, 'trong khoảng không tồn');
    A.strictEqual(r.dueDay, 0, 'ngày hạn chưa tồn');
    A.ok(r.after && r.after.fromDate === '2026-12-01' && r.after.label === 'chưa xong từ 01/12' && r.after.urgency === 'rat-khan', JSON.stringify(r.after));
    // Cũng có trong danh sách tồn dùng cho Soát, Tồn tổng và dòng "N mục tồn chưa xử lý"
    const inList = await ev(() => LP.logic.routines.leftovers('2026-12-02', { all: true, pending: true }).some(x => x.taskId === 't-md-baocao'));
    A.ok(inList, 'tồn tổng phải có việc nhiều ngày quá hạn');
    const notYet = await ev(() => LP.logic.routines.leftovers('2026-11-29', { all: true, pending: true }).some(x => x.taskId === 't-md-baocao'));
    A.ok(!notYet, 'đang trong khoảng thì không tồn');
  });

  await h.test('Tỷ lệ hoàn thành: việc nhiều ngày chỉ tính một lần (ngày xong nếu đã xong, ngày hạn nếu chưa)', async () => {
    const r = await ev(() => {
      const T = LP.logic.tasks, days = LP.date.range('2026-11-24', '2026-12-04');
      const cnt = id => days.reduce((n, d) => n + T.countUnits(d).filter(u => u.task.id === id).length, 0);
      const where = id => days.filter(d => T.countUnits(d).some(u => u.task.id === id));
      return { bc: cnt('t-md-baocao'), bcDay: where('t-md-baocao'), xong: cnt('t-md-xong'), xongDay: where('t-md-xong'), dean: cnt('t-md-dean') };
    });
    A.deepStrictEqual(r, { bc: 1, bcDay: ['2026-12-01'], xong: 1, xongDay: ['2026-11-28'], dean: 1 });
  });

  await h.test('Lịch tháng: mỗi tuần là một hàng lưới; dải liền mạch, nối sang tuần sau có mũi tên và đầu đứt nét, chấm đỏ ở ô hạn', async () => {
    const page = await h.open({ hash: MONTH });
    A.strictEqual(await page.locator('.mweek').count(), 6);
    const w1 = page.locator('.mweek[data-wk="2026-11-23"] .mband[data-task="t-md-dean"]'), w2 = page.locator('.mweek[data-wk="2026-11-30"] .mband[data-task="t-md-dean"]');
    A.strictEqual(await w1.count(), 1, 'đúng một dải trong tuần 1');
    A.strictEqual(await w2.count(), 1, 'đúng một dải trong tuần 2');
    A.ok(await w1.evaluate(e => e.classList.contains('cont-next')) && await w1.locator('.mband-arrow').count() === 1, 'đuôi phẳng và mũi tên →');
    A.ok(await w1.locator('.mband-due').count() === 0, 'chưa tới hạn thì chưa có chấm');
    A.ok(await w2.evaluate(e => e.classList.contains('cont-prev')), 'đầu phẳng');
    A.ok((await w2.innerText()).includes('hạn 04/12'), 'đầu dải tuần sau ghi hạn');
    A.ok(await w2.locator('.mband-due').count() === 1, 'chấm đỏ ở ô hạn');
    A.strictEqual(await w2.locator('.mband-due').evaluate(e => getComputedStyle(e).backgroundColor), 'rgb(226, 75, 74)');
    // Dải liền: phủ từ ô 27/11 (cột 5) tới hết CN; một khối duy nhất
    const sp = await w1.evaluate(e => [e.style.gridColumnStart || e.style.gridColumn, e.getBoundingClientRect().width]);
    A.ok(String(sp[0]).startsWith('5'), 'bắt đầu ở cột T6: ' + sp[0]);
    const cell = await page.locator('.mcell[data-cell="2026-11-27"]').boundingBox();
    A.ok(sp[1] > cell.width * 2.5, 'dải phải kéo liền qua nhiều ô: ' + sp[1]);
    // Màu theo loại, Personal khác Ad-hoc
    const cs = async sel => page.locator(sel).first().evaluate(e => { const c = getComputedStyle(e); return [c.backgroundColor, c.borderTopColor, c.color]; });
    A.deepStrictEqual(await cs('.mband[data-task="t-md-baocao"]'), ['rgb(255, 213, 226)', 'rgb(242, 167, 194)', 'rgb(122, 28, 67)']);
    A.deepStrictEqual(await cs('.mband[data-task="t-md-donnha"]'), ['rgb(231, 225, 251)', 'rgb(200, 189, 241)', 'rgb(74, 60, 138)']);
    // Việc xong: mờ 55% và gạch ngang; không còn dòng "Hạn" riêng cho việc nhiều ngày
    const dn = page.locator('.mband[data-task="t-md-xong"]').first();
    A.strictEqual(await dn.evaluate(e => getComputedStyle(e).opacity), '0.55');
    A.ok((await dn.locator('.mband-t').evaluate(e => getComputedStyle(e).textDecorationLine)).includes('line-through'));
    A.strictEqual(await page.locator('.mcell[data-cell="2026-12-01"] .mline.due', { hasText: 'Báo cáo quý 4' }).count(), 0, 'không lặp dòng Hạn');
    A.ok((await page.locator('.mcell[data-cell="2026-11-25"] .mline', { hasText: 'Đặt lịch khám' }).count()) >= 1, 'việc 1 ngày vẫn là dòng nhỏ dưới dải');
    h.noErrors(page);
  });

  await h.test('Lịch tháng: dải dài và bắt đầu sớm nằm làn trên; tối đa 4 làn, thừa hiện "+N việc" và bấm mở Lịch tuần', async () => {
    const page = await h.open({ hash: MONTH });
    const lane = id => page.locator('.mweek[data-wk="2026-11-23"] .mband[data-task="' + id + '"]').evaluate(e => +e.style.gridRow);
    A.ok(await lane('t-md-dean') < await lane('t-md-baocao'), 'dài hơn lên trên');
    await page.evaluate(() => {
      for (let i = 1; i <= 3; i++) LP.store.upsert('Tasks', { id: 'x-md' + i, title: 'Việc thêm ' + i, kind: 'adhoc', status: 'todo', do_date: '2026-11-26', due_date: '2026-11-27', importance: 1, duration_min: 30 });
    });
    await page.waitForTimeout(100);
    const wk = '.mweek[data-wk="2026-11-23"] ';
    A.ok(await page.locator(wk + '.mband').count() <= 4 * 7, 'giới hạn làn');
    const lanes = await page.locator(wk + '.mband').evaluateAll(l => Math.max(...l.map(e => +e.style.gridRow)) - 1);
    A.ok(lanes <= 4, 'tối đa 4 làn, có ' + lanes);
    const more = page.locator(wk + '.mband-more').first();
    A.ok(/^\+\d+ việc$/.test((await more.innerText()).trim()), 'thiếu "+N việc"');
    await more.click();
    await page.waitForSelector('.lgrid');
    A.ok((await page.locator('.lich-title').innerText()).includes('23/11'), 'mở Lịch tuần chứa ngày đó');
  });

  await h.test('Dải Daily ở Lịch tháng: 3 trạng thái (quá khứ đủ/sót, hôm nay, tương lai) và ô nổi xem từng mục', async () => {
    const page = await h.open({ hash: MONTH });
    const t = d => page.locator('.mcell[data-cell="' + d + '"]').locator('xpath=..').locator('.mdaily[data-daily="' + d + '"]');
    A.ok(await t('2026-11-24').evaluate(e => e.classList.contains('is-miss')) && /^Daily ! \d+\/\d+$/.test((await t('2026-11-24').innerText()).trim()), 'sót');
    A.ok(await t('2026-11-18').evaluate(e => e.classList.contains('is-ok')) && /^Daily ✓ (\d+)\/\1$/.test((await t('2026-11-18').innerText()).trim()), 'đủ');
    A.ok(await t('2026-11-25').evaluate(e => e.classList.contains('is-now')) && /^Daily \d+\/\d+ ▾$/.test((await t('2026-11-25').innerText()).trim()), 'hôm nay');
    A.ok(await t('2026-11-27').evaluate(e => e.classList.contains('is-soon')) && /^Daily · \d+ mục$/.test((await t('2026-11-27').innerText()).trim()), 'tương lai');
    A.strictEqual(await page.locator('.mdaily[data-daily="2026-11-29"]').count(), 0, 'Chủ nhật không có Daily thì không có dải');
    // Ô nổi
    const url = page.url();
    await t('2026-11-25').click();
    const pop = page.locator('.dpop');
    await pop.waitFor();
    A.ok(/Daily · Thứ .* 25\/11 · \d+\/\d+/.test(await pop.locator('.dpop-h').innerText()), await pop.locator('.dpop-h').innerText());
    A.ok(await pop.locator('.dpop-list li').count() <= 6 && await pop.locator('.dpop-list li').count() >= 1);
    A.ok(/\+\d+ mục nữa/.test(await pop.innerText()), 'quá 6 mục thì ghi "+N mục nữa"');
    A.strictEqual(await pop.locator('input,.tick').count(), 0, 'chỉ xem, không tick');
    const bb = await t('2026-11-25').boundingBox(), pb = await pop.boundingBox();
    A.ok(Math.abs(pb.y - (bb.y + bb.height + 4)) < 3 || Math.abs((pb.y + pb.height) - (bb.y - 4)) < 3, 'ô nổi nằm sát dải (dưới, hoặc trên khi hết chỗ)');
    A.strictEqual(page.url(), url, 'không đổi màn');
    await page.mouse.click(5, 5);
    A.strictEqual(await page.locator('.dpop').count(), 0, 'bấm ra ngoài thì đóng');
    await t('2026-11-25').click(); await page.waitForSelector('.dpop');
    await t('2026-11-25').click();
    A.strictEqual(await page.locator('.dpop').count(), 0, 'bấm lại dải thì đóng');
    await t('2026-11-25').click(); await page.waitForSelector('.dpop');
    await page.locator('.dpop-go').click();
    await page.waitForTimeout(100);
    A.ok(page.url().includes('#/agenda?date=2026-11-25'), page.url());
    h.noErrors(page);
  });

  await h.test('Bấm dải việc mở việc như bấm việc thường', async () => {
    const page = await h.open({ hash: MONTH });
    await page.locator('.mband[data-task="t-md-baocao"]').first().click();
    await page.waitForSelector('#qa-form');
    A.strictEqual(await page.locator('#qa-title').inputValue(), 'Báo cáo quý 4 tổng hợp');
  });

  await h.test('Lịch tuần: hàng "Nhiều ngày" và hàng "Daily" trên lưới giờ, việc nhiều ngày không vẽ lặp trong lưới giờ', async () => {
    const page = await h.open({ w: 1280, h: 900, hash: WEEK });
    A.strictEqual((await page.locator('.lg-md-label').innerText()).trim(), 'Nhiều ngày');
    A.strictEqual((await page.locator('.lg-dl-label').innerText()).trim(), 'Daily');
    A.ok(await page.locator('.lg-md[data-md] .mband').count() >= 4, 'các dải nhiều ngày trong tuần');
    A.strictEqual(await page.locator('.lg-md[data-md] .mband[data-task="t-md-dean"] .mband-arrow').count(), 1, 'dải nối sang tuần sau có mũi tên');
    A.strictEqual(await page.locator('.lg-dl .mdaily').count(), 6, 'mỗi ngày có Daily một dải (CN không có)');
    A.strictEqual(await page.locator('.lcol .lblk[data-task="t-md-baocao"], .lallday .lblk[data-task="t-md-baocao"]').count(), 0, 'không lặp ở lưới giờ');
    // Dải Nhiều ngày và Daily nằm trên lưới giờ
    A.ok(await page.evaluate(() => !!(document.querySelector('.lg-md[data-md]').compareDocumentPosition(document.querySelector('.lg-body')) & Node.DOCUMENT_POSITION_FOLLOWING)), 'hàng Nhiều ngày phải ở trên lưới giờ');
    // Daily hôm nay: bấm mở ô nổi
    await page.locator('.lg-dl .mdaily.is-now').click();
    A.strictEqual(await page.locator('.dpop').count(), 1);
    await page.keyboard.press('Escape');
    A.strictEqual(await page.locator('.dpop').count(), 0);
    // Bấm dải mở việc
    await page.locator('.lg-md .mband[data-task="t-md-dean"]').click();
    await page.waitForSelector('#qa-form');
    h.noErrors(page);
  });

  await h.test('Giữ nguyên bộ lọc "Chỉ việc ♥♥ trở lên" cho dải; không lỗi JS, không cuộn ngang ở 390 và 1280', async () => {
    const page = await h.open({ hash: MONTH });
    const before = await page.locator('.mband[data-task="t-md-donnha"]').count();
    A.ok(before >= 1);
    await page.locator('[data-imp]').click();
    A.strictEqual(await page.locator('.mband[data-task="t-md-donnha"]').count(), 0, 'Personal ♥ bị lọc khỏi dải');
    A.ok(await page.locator('.mband[data-task="t-md-dean"]').count() >= 1, 'việc ♥♥♥ vẫn còn');
    await h.checkScreen('lich', 'view=thang&date=2026-11-25');
    await h.checkScreen('lich', 'view=tuan&date=2026-11-25');
  });
};
