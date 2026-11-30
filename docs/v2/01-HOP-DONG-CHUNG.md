# V2 · Hợp đồng chung (mọi phiên đều đọc)

> Đây là nguồn chuẩn về cấu trúc, dữ liệu và ranh giới giữa các phần. Phần nào cần đổi file này thì **không tự sửa**: ghi vào `docs/v2/YEU-CAU-CHUNG.md` để phiên điều phối quyết định.
>
> Yêu cầu chi tiết của từng phần nằm ở `docs/v2/phan-N-*.md`. Bản đầy đủ `SPEC-V2-DAY-DU.md` chỉ để tra cứu khi thật cần.

## 1. Mục tiêu V2 (tóm tắt 5 dòng)
Web cá nhân giúp **không quên việc**:
- Danh sách cố định theo giờ, có hạng mục ngày lệch +1.
- Việc ad-hoc và việc cá nhân, có hạn chót và ngày làm.
- Soát cuối ngày, việc tồn mang sang hôm sau.
- Ghi chú dạng tài liệu dài, gắn vào công việc.
- Thói quen, mục tiêu, tổng kết có biểu đồ.

5 tab: **Agenda · Lịch · Ghi chú · Mục tiêu · Tổng kết**, cùng bánh răng Cài đặt.

## 2. Công nghệ (giữ như web cũ)
- JavaScript thuần, script thường (không ES module, không framework, không bước build). Mở `src/v2/index.html` bằng bấm đúp vẫn chạy bản mock.
- Dữ liệu trong Google Sheet **mới** ("Life Planner V2 - dữ liệu"), qua Apps Script Web App có mã bí mật, giống cách làm của web cũ.
- Biểu đồ tự vẽ SVG hoặc dùng div. Không thêm thư viện.
- Giữ cách service worker đã sửa ở GĐ8: network-first cho HTML, có thanh "Có bản mới, Tải lại".

## 3. Cấu trúc thư mục và ai sở hữu file nào

```
src/v2/
  index.html                      [Chung]
  sw.js, manifest.json            [Chung]
  css/tokens.css                  [Chung] chép nguyên :root từ src/css/style.css
  css/base.css                    [Chung] nút, thẻ, pill, form, tab, toast, hoa rơi
  css/agenda.css                  [Phần 1]
  css/lich.css                    [Phần 2]
  css/ghi-chu.css                 [Phần 3]
  css/muc-tieu.css                [Phần 4]
  css/cai-dat.css                 [Phần 5]
  js/core/config.js, api.js, api-sheet.js, api-mock.js, mock-data.js   [Chung]
  js/core/store.js, router.js, date.js, ui.js (icon + thành phần), flowers.js, search.js, notify.js   [Chung]
  js/core/logic-routines.js       [Chung] tạo lượt, ngày lệch +1, khoảng ngày tháng, ngày nghỉ, bỏ sót, việc tồn
  js/core/logic-tasks.js          [Chung] độ khẩn từ hạn chót, quỹ giờ, gợi ý ngày làm
  js/core/stats.js                [Chung] số liệu cho biểu đồ (Agenda và Tổng kết dùng chung)
  js/views/agenda.js, soat.js     [Phần 1]
  js/views/lich-tuan.js, lich-thang.js   [Phần 2]
  js/views/ghi-chu.js, editor.js  [Phần 3]
  js/views/muc-tieu.js, thoi-quen.js, tong-ket.js   [Phần 4]
  js/views/mau-cong-viec.js, cai-dat.js, them-nhanh.js   [Phần 5] (nút "+" và form thêm)
apps-script-v2/Code.gs            [Chung]
apps-script-v2/Docs.gs            [Phần 3] action cho tài liệu
tests-qa/v2/helpers.js            [Chung]
tests-qa/v2/phan-N.js             [Phần N]
docs/v2/TIEN-DO-V2.md             [Điều phối] mỗi phần chỉ thêm đúng 1 mục của mình
```

**Quy tắc ranh giới:**
- Mỗi phần **chỉ sửa file có nhãn của mình**.
- File [Chung] chỉ phiên điều phối sửa. Cần thêm hàm chung thì ghi yêu cầu vào `YEU-CAU-CHUNG.md`, rồi tạm viết trong file của phần mình với tiền tố `tam_`. Phiên ghép sẽ chuyển hàm đó vào core.
- Gắn view vào router: `LP.router.register('agenda', { title, mount(el, params), unmount() })`. Tên route: `agenda`, `lich`, `ghi-chu`, `muc-tieu`, `tong-ket`, `cai-dat`, `mau`.

## 4. Đối tượng toàn cục
Mọi thứ nằm dưới `window.LP`:
- `LP.api`: `load(range)`, `save(sheet, row)`, `remove(sheet, id)` (xóa mềm), `docsIndex()`, `docGet(id)`, `docSave(doc)`. Bản mock và bản Sheet dùng cùng chữ ký.
- `LP.store`: dữ liệu đã tải. `get()`, `upsert(sheet, row)`, `on(event, fn)`. Sự kiện `change:<sheet>`.
- `LP.date`: `today()`, `now()` (bản mock nhận `?today=yyyy-mm-dd&now=hh:mm`), `addWorkdays(d, n)` (bỏ Chủ nhật và ngày nghỉ), `fmt(d)` → dd/mm.
- `LP.logic.routines`: `runsFor(date)`, `itemsFor(date)` (gồm hạng mục +1 của lượt hôm trước), `leftovers(date)`, `check(routineId, itemId, runDate, status, extra)`.
- `LP.logic.tasks`: `urgency(task, today)` → `'rat-khan' | 'khan' | ''`, `capacity(date)`, `suggestDoDate(due)`.
- `LP.stats`: `completion(from, to, unit)`, `missedTop(from, to, n)`, `adhocStatus(from, to)`, `byLevel(from, to)`, `interruptions(from, to, unit)`, `habits(from, to)`.
- `LP.ui`: `icon(name)`, `importance(n)` (trái tim 1–3), `urgency(level)` (đồng hồ báo thức), `pill(text, kind)`, `toast(text)`, `sheet(title, body)` (tấm trượt), `confirm(...)`.

## 5. Dữ liệu (Google Sheet V2)
Dòng 1 là header. Ngày dạng `yyyy-mm-dd`, giờ dạng `HH:MM`. Mỗi dòng có `id` (UUID ngắn), `created_at`, `updated_at`.

| Sheet | Cột (ngoài id, created_at, updated_at) |
|---|---|
| `Routines` (mẫu) | name, group (`cong_viec`/`ca_nhan`), repeat (`weekday`/`month_range`), weekdays (`1,2,3,4,5,6`; 1 = T2), month_from, month_to, done_before, importance (1–3), doc_id, heading_id, active, sort_order |
| `RoutineItems` | routine_id, sort_order, title, time, day_offset (0/1), est_min, note, link, valid_from, valid_to |
| `RoutineChecks` | routine_id, item_id, run_date, status (`done`/`skipped`/`carried`), done_at, set_time (giờ đặt khi xếp việc tồn), note |
| `Tasks` | title, kind (`adhoc`/`canhan`), requester, due_date, due_time, do_date, do_time, duration_min, importance, goal_id, doc_id, heading_id, status (`todo`/`done`), done_at, carried_from, deleted |
| `TaskSteps` | task_id, sort_order, title, do_date, do_time, duration_min, status, done_at |
| `Habits`, `HabitLogs` | name, time, weekdays, active · habit_id, date, done |
| `Goals`, `Reviews` | title, group, period_type, period_value, start_date, end_date, progress_mode (`task`/`number`), target, actual, unit, importance, status · period_type, period_value, good, bad, next |
| `Interruptions` | date, title, duration_min |
| `DaysOff` | date, note |
| `Settings` | key, value |
| `Docs`, `DocChunks` | space, title, sort_order, headings (JSON), deleted · doc_id, part, content |
| `Stickies` (giấy nhớ) | text, kind (`dungquen`/`nhacnho`/`ytuong`/`canhoi`/`canhan`), level (0 thường, 1 quan trọng, 2 rất nghiêm trọng), ref_type (`''`/`routine_item`/`task_step`/`routine`/`task`), ref_id, removed_at, date (ngày tờ thuộc về, `YYYY-MM-DD`; tờ cũ chưa có thì lấy ngày tạo), pinned (`TRUE` = ghim, luôn nằm đầu bảng đến khi tự gỡ, hiện ở mọi ngày từ `date` trở đi; tờ không ghim chỉ hiện đúng ngày của nó, quá ngày chưa gỡ thì dồn về hôm nay). Gỡ giấy nhớ = ghi `removed_at`, không xóa dòng. Tối đa 2 tờ `level = 2` |
| `DocLinks` (ghi chú gắn vào bước) | doc_id, ref_type (`routine_item`/`task_step`/`routine`/`task`), ref_id, heading_id (tùy chọn: mục trong ghi chú trỏ tới bước). Một ghi chú gắn nhiều bước, một bước có nhiều ghi chú. Daily gắn vào `RoutineItems` (mẫu) nên ngày nào cũng hiện; Ad-hoc/Personal gắn vào `TaskSteps`; việc không có bước thì gắn vào chính `Routines`/`Tasks`. Gỡ liên kết = xóa mềm (`deleted`) |

**Quy tắc dữ liệu:**
- Sửa mẫu "từ nay về sau" thì đóng `valid_to` của hạng mục cũ và tạo hạng mục mới. Không sửa đè, để giữ lịch sử.
- Sang ngày mới, hạng mục chưa tick không tự ghi gì. "Bỏ sót" được **tính ra** từ việc không có dòng `RoutineChecks`. Chỉ ghi khi tôi chọn ở màn Soát.
- Tài liệu dài hơn 45.000 ký tự thì chia nhiều dòng `DocChunks`.

## 5b. Quy tắc tính số liệu (27/11, người dùng đã duyệt)
Mọi màn (Agenda, Lịch, Tổng kết, Mục tiêu) phải ra **cùng một con số** cho cùng một thứ. Bộ test `tests-qa/v2/doi-chieu.js` canh việc này; sửa logic đếm thì chạy lại `npm run test:v2 -- doi-chieu`.
1. **Mẫu số vòng Hoàn thành:** hạng mục Daily "Bỏ qua" (`skipped`) **không tính** vào mẫu số. Công thức: done / (tổng − bỏ qua). Áp dụng cho vòng ở Agenda, biểu đồ 6 ngày, Tổng kết.
2. **Một nguồn Daily cho một ngày:** Tổng kết lấy cùng nguồn với Agenda, tức hạng mục của lượt ngày đó (ngày lệch 0) **cộng** mục đã quyết làm ngày đó (+1 của lượt trước, mục mang sang), qua `LP.logic.routines.summary(d)` và `decidedUnits(d)`. Mục +1 chưa xong ở ngày tới hạn tính là **bị sót**; mục mang sang chưa xong tính là `carried`.
3. **"Daily bị sót" không đếm mục mang sang:** `LP.stats.missedTop` chỉ đếm hạng mục chưa có dòng tick nào (và +1 chưa xong ở ngày tới hạn). Mục đã `done`, `skipped` hoặc `carried` thì không phải bị sót. Tổng các lần trong "Daily hay bị sót" phải bằng ô "Daily bị sót".
4. **Mẫu chưa tồn tại thì không sinh lượt:** `scheduled(routine, d)` trả false khi ngày d trước ngày tạo mẫu (`created_at`). Nhờ đó không có "bỏ sót" cho những ngày trước khi mẫu được tạo.

Ngoài ra: Tổng kết chỉ tính các ngày **đã qua** (hôm nay không tính); việc `cancelled` không được đếm ở bất kỳ đâu.

## 5c. Việc nhiều ngày (cuối tháng 11, người dùng yêu cầu)
Không đổi Sheet, không thêm cột: chỉ dùng `do_date` và `due_date` có sẵn. Mọi màn dùng chung `LP.logic.tasks` (`span`, `isMulti`, `spans`, `tasksFor`, `capacity`, `leftoverTasks`, `countUnits`).
1. **Định nghĩa:** việc Ad-hoc hoặc Personal, chưa hủy, có cả `do_date` và `due_date` với `due_date > do_date` là **việc nhiều ngày**. Khoảng làm việc chạy từ `do_date` tới `due_date`. Ad-hoc chỉ đếm **ngày làm việc** (`LP.date.isWorkday`, bỏ ngày nghỉ); Personal đếm mọi ngày. `span(task)` trả `{ start, end, days, total, index(d) }`; khoảng ít hơn 2 ngày hợp lệ thì không phải việc nhiều ngày.
2. **Hiện ở ngày nào:** chưa xong thì hiện ở **mọi ngày hợp lệ** trong khoảng (kể cả ngày tương lai khi xem trước), không hiện trước `do_date`. Đã xong thì hiện từ ngày đầu tới **ngày xong** (`done_at`), sau đó không hiện nữa. Bước con có `do_date` riêng giữ cách cũ; các bước không có ngày đi theo khoảng.
3. **Quỹ giờ:** `duration_min` chia đều theo ngày hợp lệ, làm tròn phút, phần dư dồn vào ngày cuối. Sau ngày xong không tính nữa, quỹ giờ được trả lại. Bỏ tick thì trở lại như cũ.
4. **Tồn:** trong khoảng làm việc thì **không** phải việc tồn. Quá `due_date` mà chưa xong thì thành tồn với `fromDate = due_date`, nhãn "chưa xong từ <ngày hạn>", độ khẩn `rat-khan`. Soát, Tồn tổng và dòng "N mục tồn chưa xử lý" dùng chung nguồn này.
5. **Tỷ lệ hoàn thành:** việc nhiều ngày chỉ tính **một lần**, vào ngày xong (nếu xong) hoặc ngày hạn (nếu chưa). Các ngày còn lại trong khoảng không vào tử số lẫn mẫu số (`countUnits(d)`).
6. **Giao diện:** Agenda hiện chip "Ngày k/n", hàng chấm tiến độ (chỉ khi tối đa 7 ngày) và chip giấy vàng "hạn dd/mm" (đúng ngày hạn: "Hôm nay là hạn"). Lịch tháng và Lịch tuần vẽ thành **dải** liền từ ô bắt đầu tới ô hạn, tối đa 4 làn mỗi tuần (thừa: "+N việc"), nối sang tuần sau bằng mũi tên "→" và đầu đứt nét. Dải Daily mỗi ngày: quá khứ "Daily ✓ n/n" hoặc "Daily ! x/n", hôm nay "Daily x/n ▾", tương lai "Daily · n mục"; bấm mở ô nổi xem từng mục (chỉ xem). Việc nhiều ngày không vẽ lặp trong lưới giờ.
7. **Lưu ý khi nhập việc:** vì định nghĩa chỉ dựa vào hai ngày, việc đặt ngày làm sớm hơn hạn dù chỉ một ngày cũng thành việc nhiều ngày. Cần ngưỡng tối thiểu (ví dụ từ 3 ngày) thì đổi điều kiện `days.length < 2` trong `span()` (một chỗ duy nhất).

## 6. Quy ước giao diện
Theo `docs/v2/02-THIET-KE.md` (giữ phong cách web cũ). Phải dùng biến trong `tokens.css`, **không viết thẳng mã màu**. Không emoji. Chữ tiếng Việt.

## 6b. Tên gọi trên giao diện (bắt buộc, mọi phần dùng đúng)
Không dùng chữ "Việc" đứng một mình làm tên loại hay tiêu đề khối, vì tối nghĩa. Ba loại thứ cần làm:

| Loại trong dữ liệu | Tên hiện trên giao diện | Nghĩa |
|---|---|---|
| Routines / RoutineItems | **Daily** | Danh sách lặp lại theo lịch (sáng, cuối ngày, tối, chốt số tháng…) |
| Tasks `kind = adhoc` | **Ad-hoc** | Được TP/TBP giao, có người giao và hạn chót |
| Tasks `kind = canhan` | **Personal** | Việc riêng của tôi |
| Interruptions | **Chen ngang** | Thời gian bị kéo đi đột xuất (trước đây gọi "Đột xuất") |

- Tiêu đề khối, nhãn tiến độ, bộ lọc, chú giải Lịch, Tổng kết, menu nút "+": dùng đúng 4 tên trên. Ví dụ Agenda: "Ad-hoc hôm nay", "Personal hôm nay"; nút "+": "Thêm Ad-hoc / Thêm Personal / Ghi chú nhanh / Chen ngang".
- Tên khối Daily cụ thể (ví dụ "Chia số AI Class") giữ nguyên tên người dùng đặt.
- Quỹ giờ: "Quỹ Ad-hoc", "Quỹ Personal".
- Không đổi tên cột hay giá trị trong Sheet; chỉ đổi chữ hiển thị.

## 7. Kiểm thử (rẻ token)
- `npm run test:v2 -- phan-N` chạy `tests-qa/v2/phan-N.js` bằng Playwright trên bản mock (`src/v2/index.html?mock=1&today=2026-11-25&now=11:05`).
- Script chỉ in **JSON tóm tắt**: `{ pass, fail: [{ test, detail }] }`. Không in log dài, không chụp ảnh, trừ khi test giao diện thất bại.
- Mỗi phần viết ít nhất các test trong mục "Tiêu chí hoàn thành" của file phần mình, cộng kiểm 390px và 1280px không cuộn ngang và không lỗi JS.

## 8. Quy tắc làm việc
- Tiếng Việt, ngắn gọn. Tôi không phải lập trình viên.
- **Tôi chỉ quyết định.**
  - Không giao tôi việc kỹ thuật nào. Chỉ hỏi câu có lựa chọn, kèm link xem trước bản mock trên nhánh.
  - Tôi nói "Duyệt" thì tự merge PR.
- Không thêm tính năng ngoài file phần. Có ý tưởng thì ghi "Đề xuất" trong `TIEN-DO-V2.md`.
- Commit nhỏ, message tiếng Việt, tiền tố `V2 phần N:`.
- **Tiết kiệm token:**
  - Chỉ đọc các file được chỉ định.
  - Dùng grep thay vì mở cả file lớn.
  - Không đọc lại file vừa viết.
  - Không chạy agent kiểm thử quá một lần cho mỗi vòng sửa.
- Xong phần: chạy test, gọi `v2-kiem-thu` một lần, sửa lỗi Cao và Trung bình, mở PR, ghi một mục trong `TIEN-DO-V2.md`, rồi **dừng**.

## 9. Giai đoạn 0 (chỉ phiên điều phối)
1. Dựng `src/v2/` với các file [Chung] ở mục 3:
   - `tokens.css`: chép nguyên cả 3 khối `:root` (sáng, tối, theo máy) từ `src/css/style.css`.
   - `flowers.js` và bộ icon trong `ui.js` lấy lại từ web cũ.
2. Router với 5 tab và Cài đặt. Mỗi tab là trang trống "Đang làm" để các phần cắm vào.
3. `api-mock.js` và `mock-data.js`: dữ liệu mẫu đủ cho mọi phần. Gồm:
   - 3 mẫu công việc theo ví dụ trên canvas, có hạng mục +1, và 1 mẫu theo khoảng ngày trong tháng.
   - 2 việc ad-hoc có bước con, 1 ngày nghỉ.
   - Dữ liệu 60 ngày để có số liệu cho Tổng kết.
4. `logic-routines.js`, `logic-tasks.js`, `stats.js` đầy đủ, có test trong `tests-qa/v2/core.js`.
5. `apps-script-v2/Code.gs`: `setup()` tạo các sheet ở mục 5, các action `load`, `save`, `remove`, cùng mã bí mật.
6. Nút "+" (chỉ khung menu) và ô tìm kiếm chung, nối với `search.js`.
7. `package.json`: thêm script `test:v2`. Tạo `docs/v2/TIEN-DO-V2.md` và `docs/v2/YEU-CAU-CHUNG.md`.
8. Mở PR `v2/khung`. Viết hướng dẫn từng bước để tôi tạo Sheet V2 và triển khai Apps Script, chỉ cần trình duyệt.

## Phụ lục: quyết định ở Giai đoạn 0 (đã làm, các phần cứ theo)
- **File thêm vào [Chung]:** `js/core/shell.js` (đầu trang, tab, nút "+", tìm kiếm, trạng thái lưu, khởi động), `apps-script-v2/Code.gs`. `index.html` đã nạp sẵn mọi css và view của 5 phần: file view/css của phần đang là file trống, phần chỉ việc **ghi đè nội dung file của mình**, không cần sửa `index.html`.
- **Xóa mềm:** mọi sheet có thêm cột `deleted` ở cuối (`TRUE` là đã xóa). `LP.store` tự lọc bỏ dòng đã xóa. Không viết thẳng dòng `deleted` ở nơi khác, gọi `LP.store.remove(sheet, id)`.
- **Ghi dữ liệu:** `LP.store.upsert(sheet, row)` trả về dòng ngay (cập nhật tức thì, lưu nền). Sự kiện: `'change'` luôn chạy trước `'change:<Sheet>'`. `LP.store.flush()` chờ lưu xong. `LP.store.setting(key, mặc định)` đọc cài đặt dạng khóa/giá trị.
- **Nút "+":** Phần 5 định nghĩa `LP.quickAdd = { open(kind) }`, `kind` là `adhoc | canhan | ghichu | dotxuat`. Chưa có thì nút "+" báo "đang làm".
- **Tìm kiếm:** `LP.search.register(tên, fn(q) -> [{ title, sub, icon, route, params }])`. `q` đã bỏ dấu, chữ thường. Đã có sẵn nguồn Việc, Mẫu công việc, Mục tiêu, Thói quen, Ghi chú (theo tên).
- **Màn đăng ký:** `LP.router.register(tên, { title, mount(el, params), unmount() })`. Điều hướng: `LP.router.go('agenda', { date: '2026-11-24' })`.
- **Logic lượt:** `runsFor(d)` trả các lượt có hạng mục ngày lệch 0. `itemsFor(d)` thêm hạng mục +1 của lượt hôm trước (`plus1: true`). `leftovers(d)` là nội dung khối "Từ hôm qua": `source` là `plus1 | missed | carried | task`. Khối này **có cả +1**, nên màn Agenda khi hiện Toàn cảnh tự gộp để không đếm hai lần. Chỉ xét lượt của **ngày làm việc liền trước**.
- **Bỏ tick:** `LP.logic.routines.check(routineId, itemId, runDate, '')` (trạng thái rỗng) xóa dòng ghi nhận. `status` hợp lệ: `done | skipped | carried`. `set_time` đặt qua `extra`: `check(..., 'carried', { set_time: '10:00' })`.
- **Quỹ giờ:** `capacity(d)` trả `{ work, evening }`, mỗi quỹ có `quota, used, left, over`. Ad-hoc dùng quỹ `quota_work` (180p), cá nhân dùng `quota_evening` (90p), đột xuất trừ vào quỹ ad-hoc. Ngày nghỉ và Chủ nhật: quỹ ad-hoc 0, quỹ cá nhân `quota_off` (240p). Khóa trong sheet `Settings`.
- **Dữ liệu mẫu cố định theo 25/11/2026** (Thứ Tư), 30/11 là ngày nghỉ. Test dùng `?mock=1&today=2026-11-25&now=11:05`. Bản mock lưu trong `localStorage` khóa `lpv2_mock_v1`.
- **Test:** `tests-qa/v2/helpers.js` có `h.test`, `h.open`, `h.checkScreen(route)`. Xem `tests-qa/v2/core.js` để lấy mẫu.
