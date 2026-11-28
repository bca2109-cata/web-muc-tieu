/* V2 · test Giấy nhớ ở Agenda và Ghi chú gắn vào việc con. Chạy: npm run test:v2 -- phan-9 */
module.exports = async function (h) {
  const A = h.assert;
  const OPEN = { hash: '#/agenda' };
  const toast = page => page.evaluate(() => (document.querySelector('.toast .msg') || {}).textContent || '');
  const count = page => page.evaluate(() => document.querySelectorAll('.ag-sk-note').length);
  const title = page => page.textContent('.ag-sk-h');
  async function add(page, text, level, kind) {
    if (level != null) await page.selectOption('.ag-sk-level', String(level));
    if (kind) await page.click('.ag-sk-kb[data-kind="' + kind + '"]');
    await page.fill('.ag-sk-input', text);
    await page.press('.ag-sk-input', 'Enter');
    await page.waitForTimeout(80);
  }

  await h.test('Giấy nhớ: dữ liệu mẫu 5 tờ, rất nghiêm trọng trước rồi quan trọng rồi thường', async () => {
    const page = await h.open(OPEN);
    A.ok(/Giấy nhớ · 5 tờ/.test(await title(page)), await title(page));
    const lv = await page.$$eval('.ag-sk-note', n => n.map(x => +x.dataset.level));
    A.deepStrictEqual(lv, [2, 1, 0, 0, 0]);
    // 2 cột cho tờ rất nghiêm trọng, có dấu đóng
    A.ok(await page.isVisible('.ag-sk-note.is-l2 .ag-sk-stamp'));
    A.strictEqual((await page.textContent('.ag-sk-stamp')).trim(), 'RẤT NGHIÊM TRỌNG');
    A.ok(/Quan trọng/.test(await page.textContent('.ag-sk-note.is-l1 .ag-sk-lv')));
    const span = await page.$eval('.ag-sk-note.is-l2', n => getComputedStyle(n).gridColumnStart);
    A.strictEqual(span, 'span 2');
    h.noErrors(page);
  });

  await h.test('Giấy nhớ theo ngày: ngày qua chỉ xem, ngày sau dán riêng được, tờ ghim đi theo các ngày sau đến khi gỡ', async () => {
    const past = await h.open({ query: 'mock=1&today=2026-11-25&now=21:31', hash: '#/agenda?date=2026-11-24' });
    await past.waitForSelector('.ag-sk');
    A.strictEqual(await past.locator('.ag-sk-add').count(), 0);
    A.strictEqual(await past.locator('.ag-sk-x, .ag-sk-pinb').count(), 0);
    const page = await h.open(OPEN);
    A.strictEqual(await page.locator('.ag-sk').count(), 1);
    // dán cho ngày mai từ hôm nay
    await page.fill('.ag-sk-date', '2026-11-26');
    await page.fill('[data-sk-input]', 'Việc riêng của ngày mai');
    await page.press('[data-sk-input]', 'Enter');
    await page.waitForTimeout(100);
    A.ok(/26\/11/.test(await toast(page)));
    A.strictEqual(await page.locator('.ag-sk-note:has-text("Việc riêng của ngày mai")').count(), 0);
    // ghim một tờ hôm nay
    await page.locator('.ag-sk-note[data-level="0"]').first().locator('.ag-sk-pinb').click();
    await page.waitForTimeout(80);
    const pinned = await page.locator('.ag-sk-note.is-pinned').count();
    A.strictEqual(pinned, 1);
    // sang ngày mai: tờ ghim còn, tờ thường của hôm nay không, tờ dán riêng cho ngày mai hiện
    await page.evaluate(() => { location.hash = '#/agenda?date=2026-11-26'; });
    await page.waitForTimeout(300);
    A.strictEqual(await page.locator('.ag-sk-note.is-pinned').count(), 1);
    A.strictEqual(await page.locator('.ag-sk-note:has-text("Việc riêng của ngày mai")').count(), 1);
    A.strictEqual(await page.locator('.ag-sk-note').count(), 2);
  });

  await h.test('Dán giấy: gõ chữ rồi Enter thì thêm một tờ, ô nhập trống lại', async () => {
    const page = await h.open(OPEN);
    await add(page, 'Gọi lại cho khách VIP', 0, 'canhoi');
    A.strictEqual(await count(page), 6);
    A.ok(/Giấy nhớ · 6 tờ/.test(await title(page)));
    A.ok((await page.textContent('.ag-sk-grid')).includes('Gọi lại cho khách VIP'));
    A.strictEqual(await page.inputValue('.ag-sk-input'), '');
    const row = await page.evaluate(() => LP.store.get().stickies.filter(s => s.text === 'Gọi lại cho khách VIP')[0]);
    A.strictEqual(row.kind, 'canhoi'); A.strictEqual(+row.level, 0); A.strictEqual(row.removed_at, '');
    // tờ mới đứng đầu nhóm thường
    const first0 = await page.$$eval('.ag-sk-note[data-level="0"] .ag-sk-text', n => n[0].textContent);
    A.strictEqual(first0, 'Gọi lại cho khách VIP');
    // 5 ô loại, không mở form
    A.strictEqual(await page.locator('.ag-sk-kb').count(), 5);
    A.strictEqual(await page.locator('.modal').count(), 0);
  });

  await h.test('Dán giấy rỗng thì báo "Viết nội dung giấy nhớ trước đã"', async () => {
    const page = await h.open(OPEN);
    await page.press('.ag-sk-input', 'Enter');
    A.strictEqual(await toast(page), 'Viết nội dung giấy nhớ trước đã');
    await page.fill('.ag-sk-input', '   ');
    await page.press('.ag-sk-input', 'Enter');
    A.strictEqual(await count(page), 5);
  });

  await h.test('Giới hạn 2 tờ rất nghiêm trọng: dán và đổi mức tờ thứ 3 đều bị chặn', async () => {
    const MSG = 'Đã có 2 tờ rất nghiêm trọng. Hạ bớt một tờ trước nhé.';
    const page = await h.open(OPEN);
    await add(page, 'Tờ nghiêm trọng thứ hai', 2);
    A.strictEqual(await count(page), 6);
    await add(page, 'Tờ thứ ba', 2);
    A.strictEqual(await toast(page), MSG);
    A.strictEqual(await count(page), 6);
    // đổi mức một tờ thường lên rất nghiêm trọng cũng bị chặn
    await page.click('.ag-sk-note[data-level="0"] .ag-sk-more');
    await page.click('input[name="sk-lv"][value="2"] + .imp-opt');
    await page.waitForTimeout(80);
    A.strictEqual(await toast(page), MSG);
    A.strictEqual(await page.locator('.ag-sk-note.is-l2').count(), 2);
    // hạ một tờ xuống thì dán lại được
    await page.click('.ag-sk-note.is-l2 .ag-sk-more');
    await page.click('input[name="sk-lv"][value="1"] + .imp-opt');
    await page.waitForTimeout(80);
    A.strictEqual(await page.locator('.ag-sk-note.is-l2').count(), 1);
    await add(page, 'Tờ nghiêm trọng mới', 2);
    A.strictEqual(await page.locator('.ag-sk-note.is-l2').count(), 2);
  });

  await h.test('Sửa giấy nhớ: bấm chữ để đổi nội dung và loại; để trống thì báo lỗi', async () => {
    const page = await h.open(OPEN);
    const note = page.locator('.ag-sk-note[data-level="0"]').first();
    await note.locator('.ag-sk-text').click();
    await page.fill('.ag-sk-edit', '');
    await page.click('[data-m="save"]');
    A.strictEqual(await toast(page), 'Viết nội dung giấy nhớ trước đã');
    await page.fill('.ag-sk-edit', 'Nội dung đã sửa xong');
    await page.click('input[name="sk-kd"][value="ytuong"] + .imp-opt');
    await page.click('[data-m="save"]');
    await page.waitForTimeout(80);
    const sel = '.ag-sk-note.ag-sk-k-ytuong:has-text("Nội dung đã sửa xong")';
    A.strictEqual(await page.locator(sel).count(), 1);
  });

  await h.test('Mức độ tăng dần: mỗi tờ có nhãn mức; ghim đưa tờ lên đầu, luôn hiện, gỡ tờ ghim phải xác nhận', async () => {
    const page = await h.open(OPEN);
    A.ok(/Thường/.test(await page.textContent('.ag-sk-note[data-level="0"] .ag-sk-lv.lv0')));
    A.ok(/Quan trọng/.test(await page.textContent('.ag-sk-note.is-l1 .ag-sk-lv.lv1')));
    A.ok(/RẤT NGHIÊM TRỌNG/.test(await page.textContent('.ag-sk-note.is-l2 .ag-sk-stamp')));
    // ghim một tờ thường: lên đầu bảng
    const last = page.locator('.ag-sk-note').last();
    const id = await last.getAttribute('data-sk');
    await last.locator('.ag-sk-pinb').click();
    await page.waitForTimeout(80);
    A.strictEqual(await page.locator('.ag-sk-note').first().getAttribute('data-sk'), id);
    A.strictEqual(await page.locator('.ag-sk-note.is-pinned').count(), 1);
    // tải lại vẫn còn ghim
    await page.reload(); await page.waitForSelector('.ag-sk-note');
    A.strictEqual(await page.locator('.ag-sk-note.is-pinned').count(), 1);
    // gỡ tờ ghim phải xác nhận
    await page.locator('.ag-sk-note.is-pinned .ag-sk-x').click();
    await page.waitForTimeout(80);
    A.ok(await page.locator('.modal').count() > 0);
    await page.click('.modal .btn-danger');
    await page.waitForTimeout(100);
    A.strictEqual(await page.locator('.ag-sk-note.is-pinned').count(), 0);
  });

  await h.test('Gỡ giấy: tờ thường gỡ ngay (ghi removed_at), tờ rất nghiêm trọng phải xác nhận', async () => {
    const page = await h.open(OPEN);
    await page.click('.ag-sk-note[data-level="0"] .ag-sk-x');
    await page.waitForTimeout(80);
    A.strictEqual(await count(page), 4);
    const kept = await page.evaluate(() => LP.store.get().stickies.filter(s => s.removed_at).length);
    A.strictEqual(kept, 1);   // dòng còn trong sheet, chỉ có removed_at
    // tờ rất nghiêm trọng: hộp xác nhận
    await page.click('.ag-sk-note.is-l2 .ag-sk-x');
    await page.waitForSelector('.modal [data-ans]');
    A.strictEqual(await count(page), 4);
    await page.click('.modal [data-ans="0"]');
    await page.waitForTimeout(80);
    A.strictEqual(await count(page), 4);
    await page.click('.ag-sk-note.is-l2 .ag-sk-x');
    await page.click('.modal [data-ans="1"]');
    await page.waitForTimeout(100);
    A.strictEqual(await count(page), 3);
    A.strictEqual(await page.locator('.ag-sk-note.is-l2').count(), 0);
  });

  await h.test('Bảng trống: một dòng mảnh, không nút thừa', async () => {
    const page = await h.open(OPEN);
    await page.evaluate(() => LP.store.get().stickies.slice().forEach(s => LP.store.upsert('Stickies', Object.assign({}, s, { removed_at: '2026-11-25 11:05' }))));
    await page.waitForSelector('.ag-sk-empty');
    A.strictEqual((await page.textContent('.ag-sk-empty')).trim(), 'Chưa có giấy nhớ nào. Nghĩ ra gì thì ghi vào ô bên phải.');
    A.strictEqual(await page.locator('.ag-sk-grid,.ag-sk-rest').count(), 0);
    A.ok(/Giấy nhớ · 0 tờ/.test(await title(page)));
  });

  await h.test('Hơn 8 tờ chỉ hiện 8, có nút "+N tờ nữa" để mở hết (tờ rất nghiêm trọng luôn hiện)', async () => {
    const page = await h.open(OPEN);
    for (let i = 1; i <= 5; i++) await add(page, 'Tờ thêm ' + i, 0);
    A.strictEqual(await count(page), 8);
    A.ok(/Giấy nhớ · 10 tờ/.test(await title(page)));
    A.strictEqual((await page.textContent('.ag-sk-rest .chip')).trim(), '+2 tờ nữa');
    A.strictEqual(await page.locator('.ag-sk-note.is-l2').count(), 1);
    await page.click('.ag-sk-rest .chip');
    A.strictEqual(await count(page), 10);
    A.strictEqual((await page.textContent('.ag-sk-rest .chip')).trim(), 'Thu gọn');
    await page.click('.ag-sk-rest .chip');
    A.strictEqual(await count(page), 8);
  });

  await h.test('Dán vào bước: nhãn hiện sau tên bước, dòng "Dán vào" dưới tờ, bỏ dán thì mất', async () => {
    const page = await h.open(OPEN);
    // tờ mẫu đã dán vào "Cop lại lần cuối"
    const seeded = page.locator('.ag-item', { hasText: 'Cop lại lần cuối' }).locator('.ag-sk-badge');
    A.strictEqual(await seeded.count(), 1);
    A.ok(/^Cop đúng bản số liệu/.test((await seeded.textContent()).trim()));
    A.ok((await seeded.textContent()).trim().length <= 24);
    A.ok(/Dán vào: Chia số AI Class › Cop lại lần cuối/.test(await page.textContent('.ag-sk-note.is-l2 .ag-sk-pasted')));
    // dán một tờ thường vào bước của Ad-hoc, chọn qua hộp có nhóm theo việc lớn
    await page.click('.ag-sk-note[data-level="0"] .ag-sk-more');
    await page.click('[data-m="paste"]');
    await page.waitForSelector('.lk-list');
    const groups = await page.$$eval('.lk-gh', n => n.map(x => x.textContent));
    A.deepStrictEqual(groups, ['DAILY', 'AD-HOC', 'PERSONAL']);
    await page.click('.lk-step:has-text("Lấy dữ liệu nguồn")');
    await page.waitForTimeout(100);
    const note = page.locator('.ag-sk-note[data-level="0"]').first();
    A.ok(/Dán vào: BC phân tích nguồn T11 › Lấy dữ liệu nguồn/.test(await note.locator('.ag-sk-pasted').textContent()));
    const badge = page.locator('.ag-item', { hasText: 'Lấy dữ liệu nguồn' }).locator('.ag-sk-badge');
    A.strictEqual(await badge.count(), 1);
    // bấm chữ "Dán vào" thì cuộn tới đúng bước (bước được tô sáng)
    await note.locator('.ag-sk-goto').click();
    await page.waitForFunction(() => document.querySelector('.ag-item.is-found'));
    A.ok(/Lấy dữ liệu nguồn/.test(await page.textContent('.ag-item.is-found')));
    // bỏ dán
    await note.locator('.ag-sk-unpaste').click();
    await page.waitForTimeout(80);
    A.strictEqual(await page.locator('.ag-item', { hasText: 'Lấy dữ liệu nguồn' }).locator('.ag-sk-badge').count(), 0);
    h.noErrors(page);
  });

  await h.test('Ghi chú ở Agenda: bấm TÊN bước mở/đóng khung, bấm ô vuông chỉ tích', async () => {
    const page = await h.open(OPEN);
    const row = page.locator('.ag-run .ag-item', { hasText: 'Chia số cho các tổ' });
    A.strictEqual(await page.locator('.ag-notes').count(), 0);
    await row.locator('.ag-note-toggle').click();
    await page.waitForSelector('.ag-notes .ag-note-h');
    A.strictEqual((await page.textContent('.ag-notes .ag-note-h')).trim(), 'Hướng dẫn chia số AI Class');
    A.ok(await page.locator('.ag-notes .ag-note-l').count() <= 6);
    A.ok(await page.isVisible('.ag-note-more'));
    A.ok(/ghi-chu\?doc=d-chiaso/.test(await page.getAttribute('.ag-note-more', 'href')));
    A.strictEqual(await row.locator('.ag-note-toggle').getAttribute('aria-expanded'), 'true');
    await row.locator('.ag-note-toggle').click();
    A.strictEqual(await page.locator('.ag-notes').count(), 0);
    // ô vuông chỉ để tích, không mở ghi chú
    await row.locator('.tick').click();
    await page.waitForTimeout(100);
    A.strictEqual(await page.locator('.ag-notes').count(), 0);
    A.strictEqual(await page.locator('.ag-run .ag-item', { hasText: 'Chia số cho các tổ' }).locator('.tick').getAttribute('aria-pressed'), 'true');
    // bước không có ghi chú: tên không bấm được
    A.strictEqual(await page.locator('.ag-run .ag-item', { hasText: 'Gửi file cho TBP' }).locator('.ag-note-toggle').count(), 0);
    // mở lại, bấm "Mở đầy đủ" thì sang Ghi chú đúng tài liệu
    await page.locator('.ag-run .ag-item', { hasText: 'Chia số cho các tổ' }).locator('.ag-note-toggle').click();
    await page.click('.ag-note-more');
    await page.waitForSelector('.gc-edit');
    A.strictEqual(await page.inputValue('.gc-title'), 'Hướng dẫn chia số AI Class');
    h.noErrors(page);
  });

  await h.test('Ghi chú ở Agenda: nhiều ghi chú xếp chồng; ghi chú gắn vào việc lớn hiện ở đầu khối', async () => {
    const page = await h.open(OPEN);
    await page.evaluate(() => { LP.links.attach('d-y-tuong', 'routine_item', 'ri-r-chiaso-1'); LP.links.attach('d-chiaso', 'routine', 'r-baocao'); });
    await page.locator('.ag-run .ag-item', { hasText: 'Lấy số liệu từ LMS' }).locator('.ag-note-toggle').click();
    await page.waitForSelector('.ag-note');
    A.strictEqual(await page.locator('.ag-run .ag-note').count(), 2);
    const head = page.locator('.ag-run[aria-label="Báo cáo cuối ngày"] .ag-sec-head .ag-note-toggle');
    A.strictEqual(await head.count(), 1);
    await head.click();
    A.strictEqual(await page.locator('.ag-run[aria-label="Báo cáo cuối ngày"] .ag-note').count(), 1);
    // Ad-hoc: bước có ghi chú gắn qua DocLinks (mẫu: Lấy dữ liệu nguồn)
    A.strictEqual(await page.locator('.ag-tasks .ag-note-toggle').count(), 1);
  });

  await h.test('Chế độ Toàn cảnh cũng có nhãn giấy nhớ và khung ghi chú', async () => {
    const page = await h.open(OPEN);
    await page.click('[data-act="mode"][data-mode="overview"]');
    await page.waitForSelector('.ag-tl-row');
    A.ok(await page.locator('.ag-tl-row .ag-sk-badge').count() >= 1);
    await page.locator('.ag-tl-row', { hasText: 'Lấy số liệu từ LMS' }).locator('.ag-note-toggle').click();
    A.strictEqual(await page.locator('.ag-tl-row .ag-notes').count(), 1);
    await h.noOverflow(page);
  });

  await h.test('Ghi chú: gắn và gỡ liên kết trong màn Ghi chú, danh sách ghi "gắn N bước" / "chưa gắn"', async () => {
    const page = await h.open({ hash: '#/ghi-chu?doc=d-y-tuong' });
    await page.waitForSelector('.gc-edit');
    A.strictEqual((await page.textContent('.gc-links-l')).trim(), 'Gắn vào việc');
    A.strictEqual(await page.locator('.gc-lk-chip').count(), 1);
    A.ok(/Ad-hoc · BC phân tích nguồn T11 › Lấy dữ liệu nguồn/.test(await page.textContent('.gc-lk-chip')));
    A.ok(/gắn 1 bước/.test(await page.textContent('.gc-docrow[data-doc="d-y-tuong"]')));
    // một tài liệu chưa gắn
    await page.click('.gc-docrow[data-doc="d-chiaso"]'); await page.waitForSelector('.gc-edit');
    A.ok(/gắn 2 bước/.test(await page.textContent('.gc-docrow[data-doc="d-chiaso"]')));
    await page.click('.gc-docrow[data-doc="d-y-tuong"]'); await page.waitForSelector('.gc-edit');
    // gỡ
    await page.click('.gc-lk-x');
    await page.waitForTimeout(80);
    A.strictEqual(await page.locator('.gc-lk-chip').count(), 0);
    A.ok(/chưa gắn/.test(await page.textContent('.gc-docrow[data-doc="d-y-tuong"]')));
    // gắn lại qua hộp chọn: có ô tìm, nhóm, dấu ✓
    await page.click('[data-link-add]');
    await page.waitForSelector('.lk-list');
    A.strictEqual((await page.getAttribute('.lk-find input', 'placeholder')), 'Tìm việc hoặc bước…');
    A.deepStrictEqual(await page.$$eval('.lk-gh', n => n.map(x => x.textContent)), ['DAILY', 'AD-HOC', 'PERSONAL']);
    await page.fill('.lk-find input', 'du lieu nguon');   // tìm không dấu
    A.strictEqual(await page.locator('.lk-step:visible').count(), 1);
    await page.click('.lk-step:visible');
    A.ok(await page.locator('.lk-step.is-on .lk-ck .icon').count() === 1);
    await page.fill('.lk-find input', 'BC phân tích');   // gắn thêm vào việc lớn
    await page.click('.lk-parent:visible');
    await page.click('.modal [data-close].btn');
    await page.waitForTimeout(100);
    A.strictEqual(await page.locator('.gc-lk-chip').count(), 2);
    A.ok(/gắn 2 bước/.test(await page.textContent('.gc-docrow[data-doc="d-y-tuong"]')));
    // bấm mục đã gắn một lần nữa thì gỡ
    await page.click('[data-link-add]');
    await page.waitForSelector('.lk-list');
    await page.click('.lk-opt.is-on >> nth=0');
    await page.click('.modal [data-close].btn');
    A.strictEqual(await page.locator('.gc-lk-chip').count(), 1);
    h.noErrors(page);
  });

  await h.test('Gắn mục của ghi chú vào bước (việc con): liên kết lưu kèm mục, cột heading_id có trong Code.gs', async () => {
    const fs = require('fs');
    A.ok(fs.readFileSync('apps-script-v2/Code.gs', 'utf8').includes("DocLinks: ['doc_id', 'ref_type', 'ref_id', 'heading_id']"));
    const page = await h.open(OPEN);
    const r = await page.evaluate(() => {
      const l = LP.links.attach('d-chiaso', 'task_step', 'st-t-bcnguon-1', 'h-chia');
      const row = LP.links.has('d-chiaso', 'task_step', 'st-t-bcnguon-1');
      return { heading: row && row.heading_id, info: !!LP.links.resolve('task_step', 'st-t-bcnguon-1') };
    });
    A.strictEqual(r.heading, 'h-chia');
    A.ok(r.info);
  });

  await h.test('Gắn mục ghi chú: hộp "Ad-hoc / Personal" và "Daily" hiện cả bước con, chọn bước thì lưu DocLinks kèm mục', async () => {
    const page = await h.open({ query: 'mock=1&today=2026-11-25&now=21:31', hash: '#/ghi-chu?doc=d-chiaso' });
    await page.waitForSelector('.gc-edit h1, .gc-edit h2, .gc-edit h3');
    await page.locator('.gc-edit h1, .gc-edit h2, .gc-edit h3').first().click();
    await page.waitForTimeout(300);
    await page.locator('.gc-hbtn').click({ force: true });
    await page.click('[data-pick="task"]');
    await page.waitForSelector('.lk-modal .lk-step');
    A.ok(await page.locator('.lk-modal .lk-parent').count() > 0);
    A.ok(await page.locator('.lk-modal .lk-step').count() > 0);
    A.strictEqual(await page.locator('.lk-modal [data-group="daily"]').count(), 0);
    const step = page.locator('.lk-modal .lk-step[data-t="task_step"]').first();
    const sid = await step.getAttribute('data-id');
    await step.click();
    await page.waitForTimeout(800);
    const row = await page.evaluate(id => { const l = LP.links.has(LP.store.get().docs.filter(d => d.id === 'd-chiaso')[0].id, 'task_step', id); return l && l.heading_id; }, sid);
    A.ok(row, 'chưa lưu liên kết bước kèm mục');
  });

  await h.test('Gắn từng mục ghi chú vào từng bước: mỗi bước chỉ hiện đúng mục của nó', async () => {
    const page = await h.open(OPEN);
    await page.evaluate(() => {
      const st = LP.store.get();
      st.docLinks.filter(l => l.doc_id === 'd-chiaso').forEach(l => LP.links.detach(l));
      LP.links.attach('d-chiaso', 'routine_item', 'ri-r-chiaso-1', 'h-chuanbi');
      LP.links.attach('d-chiaso', 'routine_item', 'ri-r-chiaso-2', 'h-chia');
    });
    await page.waitForTimeout(150);
    const text = async name => {
      const row = page.locator('.ag-run .ag-item', { hasText: name });
      await row.locator('.ag-note-toggle').click();
      await page.waitForSelector('.ag-notes .ag-note-l, .ag-notes .ag-note-h');
      await page.waitForTimeout(250);
      const t = await row.locator('.ag-notes').textContent();
      await row.locator('.ag-note-toggle').click();
      return t;
    };
    const rows = await page.evaluate(() => ['ri-r-chiaso-1', 'ri-r-chiaso-2'].map(id => LP.store.find('RoutineItems', id).title));
    const t1 = await text(rows[0]), t2 = await text(rows[1]);
    A.ok(/Chuẩn bị/.test(t1) && !/Cách chia số/.test(t1), 'bước 1 phải chỉ có mục Chuẩn bị: ' + t1);
    A.ok(/Cách chia số/.test(t2) && !/Chuẩn bị/.test(t2), 'bước 2 phải chỉ có mục Cách chia số: ' + t2);
  });

  await h.test('Xóa Daily từ ngày 30/11: 24-29/11 giữ nguyên lượt, lần tick và thống kê; từ 30/11 không còn', async () => {
    const page = await h.open({ query: 'mock=1&today=2026-11-25&now=21:31', hash: '#/mau?id=r-baocao' });
    await page.waitForSelector('#mc-del');
    const before = await page.evaluate(() => ['2026-11-24', '2026-11-27', '2026-11-30'].map(d => LP.logic.routines.runsFor(d).filter(r => r.routine.id === 'r-baocao').length));
    await page.click('#mc-del');
    await page.click('[name="end-from"][value="date"] + .imp-opt');
    await page.fill('#end-date', '2026-11-30');
    await page.click('#end-ok');
    await page.waitForTimeout(150);
    const after = await page.evaluate(() => ['2026-11-24', '2026-11-27', '2026-11-30', '2026-12-01'].map(d => LP.logic.routines.runsFor(d).filter(r => r.routine.id === 'r-baocao').length));
    A.ok(before[0] > 0 && before[1] > 0, 'ví dụ phải có lượt trước khi xóa');
    A.strictEqual(after[0], before[0]);
    A.strictEqual(after[1], before[1]);
    A.strictEqual(after[2], 0);
    A.strictEqual(after[3], 0);
    A.strictEqual(await page.evaluate(() => LP.store.find('Routines', 'r-baocao').end_date), '2026-11-29');
  });

  await h.test('Ghi chú: hộp chọn ẩn Ad-hoc/Personal đã xong hoặc hủy', async () => {
    const page = await h.open({ hash: '#/ghi-chu?doc=d-y-tuong' });
    await page.waitForSelector('.gc-edit');
    await page.evaluate(() => { const t = LP.store.get().tasks.filter(x => x.id === 't-email')[0]; LP.store.upsert('Tasks', Object.assign({}, t, { status: 'done' })); });
    await page.click('[data-link-add]');
    await page.waitForSelector('.lk-list');
    const txt = await page.textContent('.lk-list');
    A.ok(!txt.includes('Trả lời email đối tác'), 'việc đã xong vẫn hiện');
    A.ok(txt.includes('BC phân tích nguồn T11') && txt.includes('Gia hạn bảo hiểm xe'));
  });

  await h.test('Giấy nhớ: không cuộn ngang, không lỗi JS ở 390 và 1280, sáng và tối', async () => {
    await h.checkScreen('agenda');
    await h.checkScreen('ghi-chu', 'doc=d-chiaso');
  });
};
