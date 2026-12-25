# TODO

## Đang làm

- [x] Avatar bot rảnh: đổi từ `mint_bow_transparent` → `mint_namaste_transparent` (upload `6550db5`), typing giữ nguyên, `?v=` → `bot-namaste-20261223`. _(23/12/2026)_
- [x] Icon Mint bot (bàn + laptop): typing + probe **`ImageDecoder`**, pose `src` ngay. _(23/12/2026)_
- [ ] Sếp Linh kiểm preview: band chắp tay động; gửi câu → gõ phím; trả lời xong chắp tay; header gọn ẩn icon; đóng chat bay về; hẹp/TB/rộng không lệch layout.

- [x] Bot đọc thông báo (full + còn/hết hạn) và bài viết (tiêu đề trước; `READ_ESSAY:<id>` mới đọc một bài). Chỉ Worker, bản Khách, không sửa `bot/prompt`, không UI. Test `bot-knowledge.test.mjs`. Chi tiết PROJECT.md mục «Bot đọc thông báo và bài viết». _(22/12/2026)_
- [x] Bot 23/12: siết READ_ESSAY + fallback khớp tiêu đề; trả lời tên bài + ngày, không hiện id; lịch đối chiếu tin còn hạn; đóng `dbg=1`; rate limit `/bot` ~18/phút/IP. Chi tiết PROJECT.md mục «Bot: READ_ESSAY chắc hơn, lịch đối chiếu tin, rate limit». _(23/12/2026)_
- [x] Bot: trả lời thông báo bằng lời thường; không in nhãn CÒN HẠN / HẾT HẠN hay trường thô id / expires / color. Ngữ cảnh vẫn full. Không lọc câu trả lời. _(23/12/2026)_
- [x] Chat backend: lưu phiên R2, webhook 1 lần/phiên khách, API admin list/messages + polling `after`. _(25/12/2026)_
- [x] Session UI: `js/bot.js` POST `/api/chat/message` + `session_id` sessionStorage; Bearer khi admin login; `js/chat-admin-ui.js` menu Theo dõi chat + deep link `#contact?chat_session=`. _(25/12/2026)_
- [ ] Sếp Linh: sau merge `main` + deploy Worker — cấu hình secret `MINT_ADMIN_WEBHOOK_URL` (+ tuỳ chọn `MINT_ADMIN_WEBHOOK_SECRET`); thử khách (logout/incognito) gửi câu → webhook; admin mở Theo dõi chat / link webhook.
- [ ] Worker production chỉ có knowledge mới sau khi Sếp Linh bảo merge `preview` → `main`. Preview Pages không deploy Worker.

- [x] Tin + bài: overlay title 1.4rem; card bài nội dung 1rem; ngày đăng 0.7rem mọi card/overlay. _(19/12/2026)_
- [x] Tin + bài: title/nội dung card và overlay cố định rem; chỉ overlay bài zoom bằng nút A. _(19/12/2026)_
- [x] Overlay bài: title cùng họ chữ + cỡ popup thông báo; nút A tròn cùng đường kính X. _(19/12/2026)_
- [x] Overlay bài: header 2 cột — title trái cao 2 dòng; phải nút A/X rồi ngày đăng. _(19/12/2026)_
- [x] Ngày đăng / Mới nhất canh phải: card tin, card bài, overlay tin, overlay bài. _(19/12/2026)_
- [x] Overlay bài TB+rộng: khe `1ch` giữa cột chữ và cột ảnh. _(19/12/2026)_
- [x] Lịch: chữ «Nghỉ» nền xám nhạt `#e4e2dc`, mọi cỡ, guest và admin. _(19/12/2026)_
- [x] Tóm tắt Bảo trì: «Có file bài viết bị mất», «Có ảnh hoạt động bị mất». _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 14:43, GMT+7)_

- [x] Tóm tắt Bảo trì: «Phát hiện file lạ trong essays/…/: tên file» thay «File bài viết sai tên», mỗi thư mục một dòng rose. Chỉ client. Chi tiết PROJECT.md mục «Tóm tắt Bảo trì: file lạ trong thư mục bài». _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 14:40, GMT+7)_

- [x] Bảo trì còn nháp: một câu hỏi «Bảo trì trang web», Tiếp tục xanh, Hủy đỏ; «Danh sách bài viết hỏng, chưa phục hồi». Chỉ client. Chi tiết PROJECT.md mục «Bảo trì: một câu hỏi bỏ nháp, «Danh sách bài viết hỏng, chưa phục hồi»». _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 14:28, GMT+7)_
- [ ] Sếp Linh quyết: có cho Bảo trì tự sửa tham chiếu mất file, hoặc dựng lại danh sách bài viết hỏng hay không. Chưa làm. _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 14:28, GMT+7)_

- [x] Bảo trì chỉ dùng một khung busy cho mọi bước, câu hỏi bỏ nháp, xác nhận và kết quả; bước và kết quả gạch đầu dòng; bỏ maint-overlay. Chỉ client. Chi tiết PROJECT.md mục «Bảo trì chỉ dùng một khung busy». _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 14:04, GMT+7)_
- [ ] Sếp Linh kiểm trên bản xem trước: Bảo trì khi còn nháp và khi không còn nháp, Hủy, kết quả. _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 14:04, GMT+7)_

- [x] Tóm tắt Bảo trì rút gọn («Đã xóa…», «Đã phục hồi…», «File bài viết bị mất»…); bỏ chữ trong ngoặc ở tóm tắt và các hộp thoại Bảo trì. Chỉ client. Chi tiết PROJECT.md mục «Tóm tắt Bảo trì rút gọn, không chữ trong ngoặc». _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 12:32, GMT+7)_

- [x] Tóm tắt Bảo trì chỉ theo loại, mỗi loại một dòng ngắn đánh số; «Không có lỗi»; bỏ dòng nhắc Xuất bản. Chỉ client. Chi tiết PROJECT.md mục «Tóm tắt Bảo trì theo loại». _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 12:26, GMT+7)_
- [ ] Sếp Linh kiểm trên bản xem trước: Bảo trì xong chỉ hiện các dòng tóm tắt theo loại. _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 12:26, GMT+7)_

- [x] Tóm tắt Xuất bản và Bảo trì: chữ thường màu mực, không đậm (cảnh báo giữ màu rose); Bảo trì đánh số từng dòng như Xuất bản. Chỉ client. Chi tiết PROJECT.md mục «Tóm tắt Xuất bản / Bảo trì: chữ thường, đánh số». _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 11:48, GMT+7)_
- [ ] Sếp Linh kiểm trên bản xem trước: tóm tắt sau Xuất bản và sau Bảo trì chữ thường, đánh số. _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 11:48, GMT+7)_

- [x] Tóm tắt sau Xuất bản: danh sách đánh số «1. Thay đổi ở <tên mục> đã được xuất bản»; bỏ câu gợi ý Bảo trì và «Lần bảo trì gần nhất»; lỗi giữa chừng ghi rõ mục lỗi. Chỉ client. Chi tiết PROJECT.md mục «Tóm tắt sau Xuất bản». _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 11:33, GMT+7)_
- [ ] Sếp Linh kiểm trên bản xem trước: Xuất bản vài mục → thấy tóm tắt đánh số đúng các mục đó, không còn hai câu cũ, nút Đóng hoạt động. _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 11:33, GMT+7)_

- [x] Đổi tên nhánh `unpublished-version` → `preview` (15/12/2026, Sếp Linh đồng ý): workflow GitHub Pages preview, script dọn nhánh, docs, rules, PROJECT.md; thêm `preview` vào deployment branch policy của environment `github-pages`. _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 10:36, GMT+7)_

- [x] Kho trống sau khi xoá sạch: Quản lý bài viết không còn báo «Chưa có essays trên CF — chạy migrate.», coi là chưa có bài; band bài viết khách hiện «Chưa có bài viết.»; thêm test `empty-state.test.mjs`. Chỉ client. Chi tiết PROJECT.md mục «Kho trống sau khi xoá sạch». _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 10:01, GMT+7)_
- [ ] Sếp Linh kiểm trên bản xem trước (sau khi Pages build): Quản lý bài viết → Thêm bài → Lưu; up ảnh hoạt động đầu tiên. _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 10:01, GMT+7)_
- [x] Bảo trì chạy tay (menu Bảo trì sau Xuất bản): không tự chạy sau login; chỉ bảo trì bản Khách; còn nháp thì «Bỏ bản nháp và tiến hành bảo trì» / «Hủy, không bảo trì»; lạc mẹ phục hồi vào Nháp; tóm tắt trong busy; nhãn «có thay đổi chưa xuất bản» / «có thay đổi». Chi tiết PROJECT.md mục «Bảo trì chạy tay». _(Chỉnh bởi Grok Bot (Coder) — 14/12/2026 15:39, GMT+7)_
- [x] ~~Bộ đếm chung 5 chữ số / quét file khi cấp số / tên cũ~~ → làm lại 15/12/2026: tên 7 chữ số `photo_0000001`, `pic_0000001`, `text_0000001`; cấp số chỉ đọc bộ đếm; Bảo trì kiểm tra + sửa bộ đếm thẳng Khách; bỏ tên cũ, bỏ lùi cách đặt tên cũ (endpoint lỗi → chặn Lưu); bỏ `_meta.json`/`nextId` từng năm. Chi tiết + danh sách xoá sạch R2/KV: PROJECT.md mục «Bộ đếm chung». _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 09:24, GMT+7)_
- [ ] Sếp Linh xoá tay R2 + KV theo «Danh sách xoá sạch» (PROJECT.md) **sau khi** Worker mới đã merge `main` + deploy; rồi kiểm: Xuất bản không sáng, Bảo trì «Không phát hiện lỗi», thêm khối chữ/ảnh bài → `text_0000001.txt` / `pic_0000001.webp`, up ảnh hoạt động → `photo_0000001.webp`. _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 09:24, GMT+7)_
- [x] Bộ đếm chung không bao giờ dùng lại (ảnh bài / khối chữ bài / ảnh hoạt động), Lưu chỉ ghi phần đổi, «có nháp = có thay đổi», bảo trì sửa bộ đếm + nextId thẳng Khách. Chi tiết PROJECT.md mục «Bộ đếm chung». _(Chỉnh bởi Grok Bot (Coder) — 14/12/2026 21:40, GMT+7)_
- [ ] Merge `preview` → `main` để Worker có `/api/counters/reserve` (trước đó client tự dùng tên kiểu cũ). _(Chỉnh bởi Grok Bot (Coder) — 14/12/2026 21:40, GMT+7)_
- [ ] Sau deploy Worker, Sếp Linh kiểm tra: thêm khối chữ / ảnh vào bài → tên `van-ban-000NN.txt` / `anh-000NN.*`; up ảnh hoạt động → `000NN.webp`; xoá ảnh rồi up lại không trùng số; sửa 1 khối rồi Xuất bản, các khối khác còn nguyên. _(Chỉnh bởi Grok Bot (Coder) — 14/12/2026 21:40, GMT+7)_
- [ ] Merge `preview` → `main` để Worker có `/api/maintenance*` — trước đó menu Bảo trì trên bản xem trước chỉ báo Worker chưa cập nhật (Sếp Linh quyết). _(Chỉnh bởi Grok Bot (Coder) — 14/12/2026 15:39, GMT+7)_
- [ ] Sau deploy Worker, Sếp Linh kiểm tra: có nháp → chọn Bảo trì thấy 2 lựa chọn; Hủy không mất gì; không nháp → tóm tắt «Không phát hiện lỗi», Xuất bản không sáng; ~~xuất bản xong thấy «Lần bảo trì gần nhất»~~ (từ 15/12/2026 bỏ dòng này, thay bằng tóm tắt các mục đã xuất bản). _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 11:33, GMT+7)_ _(Chỉnh bởi Grok Bot (Coder) — 14/12/2026 15:39, GMT+7)_
- [x] Sửa 6 lỗi loại 1 (quản lý / xuất bản / bảo trì), thứ tự 2 → 1 → 3 → 4 → 5 → 6, mỗi lỗi một commit kèm test; chi tiết ở PROJECT.md mục «Sửa 6 lỗi loại 1». _(Chỉnh bởi Grok Bot (Coder) — 14/12/2026 08:26, GMT+7)_
- [ ] Merge `preview` → `main` để Workers Builds deploy Worker — lỗi 1, 2, 3 chỉ có hiệu lực sau bước này (Sếp Linh quyết). _(Chỉnh bởi Grok Bot (Coder) — 14/12/2026 08:26, GMT+7)_
- [ ] Sếp Linh kiểm tra trên iPhone: up ảnh hoạt động từ Ảnh (HEIC/PNG/ảnh chụp màn hình) xem năm có đúng không — iOS có thể đặt `lastModified` = lúc chọn file, khi đó ảnh không có EXIF sẽ vào năm nay. _(Chỉnh bởi Grok Bot (Coder) — 14/12/2026 08:26, GMT+7)_
- [ ] Sếp Linh kiểm tra: mở «Quản lý bài viết» không làm các band tải lại; menu Xuất bản vẫn giữ trạng thái; sửa bài lưu nhiều lần không dài thêm dòng trống. _(Chỉnh bởi Grok Bot (Coder) — 14/12/2026 08:26, GMT+7)_
- [ ] Sau deploy Worker: xoá một bài rồi xuất bản, chạy Bảo trì xem bài không sống lại (_(Chỉnh bởi Grok Bot (Coder) — 14/12/2026 15:39, GMT+7)_); gỡ hết ảnh một năm rồi up lại xem ảnh cũ không quay lại; để trống model 2 rồi xuất bản được. _(Chỉnh bởi Grok Bot (Coder) — 14/12/2026 08:26, GMT+7)_
- [x] Rail ảnh: thêm title «Hoạt động» phía trên rail, cùng kiểu title band nhưng ~72% cỡ; login thì band admin ảnh nằm ngay dưới title như các band khác; không thêm mục menu. ?v= → rail-title-20261213-1935. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 19:45, GMT+7)_
- [ ] Sếp Linh kiểm tra: title «Hoạt động» trên rail ảnh (cỡ chữ, khoảng cách), khi login band nút admin ảnh nằm ngay dưới title, menu không có mục Hoạt động; chat, overlay d0 và overlay ảnh vẫn chạy. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 19:45, GMT+7)_
- [x] Chat header gọn: mở thì icon bot vẫn bay từ band lên chỗ dock (thu vừa dải header gọn), tới nơi mờ dần trong khi «Mint bot» hiện dần; đóng thì ngược lại rồi bay về band; đổi gọn ↔ thường khi đang mở thì chuyển mờ dần. `?v=` → `chat-compactfly-20261213-1850`. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 18:42, GMT+7)_
- [ ] Chat iPhone: xoay ngang (màn thấp, header gọn) rồi mở chat — icon phải bay từ band lên header rồi mờ dần, «Mint bot» hiện dần; đóng thì «Mint bot» mờ, icon hiện rồi bay về band. Thử bật/tắt bàn phím khi đang mở để xem chuyển gọn ↔ thường. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 18:42, GMT+7)_
- [x] Chat: icon bot bay từ band lên header khi mở bị giật — mở nay bay liền mạch như khi đóng (đo đích trước khi bật transition, chặn dockBot trong lúc bay, co mặt bot cùng lúc). `?v=` → `chat-flyin-20261213-1820`. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 18:21, GMT+7)_
- [ ] Chat iPhone: mở chat xem icon bot bay từ band lên header có liền mạch như khi thu chat không; thử đóng ngay giữa lúc đang bay lên. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 18:21, GMT+7)_
- [x] Chat màu: bubble bot xanh `--teal` `#115e59` chữ sáng `#f7fffd`; bubble khách nền như nút đóng `--chat-close-bg` `#ffffff` chữ `--ink`; nút gửi nền/mực như nút đóng (`--chat-close-bg` / `--chat-close-ink`); chữ «Mint bot» header gọn màu `--teal`. `?v=` → `chat-colors-20261213-1801`. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 18:01, GMT+7)_
- [ ] Chat iPhone: xem màu mới — bubble bot xanh, bubble khách trắng/kem, nút gửi như nút đóng, chữ «Mint bot» (header gọn) màu xanh. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 18:01, GMT+7)_
- [x] Chat: header gọn — khi history (tính với header thường) < 150px thì `.chat-head` thành dải mỏng 47.8px, chữ «Mint bot» thay mặt bot; ≥ 158px thì về header thường 80.9px (class `.chat-head--compact`, trễ 8px). `?v=` → `chat-compact-20261213-1755`. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 17:55, GMT+7)_
- [ ] Chat iPhone: test header gọn — bật bàn phím, nếu history thấp thì header thành dải mỏng «Mint bot», nút đóng vẫn bấm được; tắt bàn phím thì về header thường, không lật qua lật lại. Lưu ý: headless 390×844 với `vv h` 401 cho history 248px nên vẫn header thường; header gọn chỉ bật khi `vv h` ≤ khoảng 302. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 17:55, GMT+7)_
- [x] Chat: bỏ màu tạm cam/tím/vàng, nền header / history / ô nhập về kem đậm `--bg-deep` `#e7e1d4` (qua `--chat-bg: var(--bg-deep)`). _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 17:39, GMT+7)_
- [x] Chat: gỡ debug (`?chatdebug=1`, bộ đếm 200ms, đếm sự kiện) và dấu vết `?chatlock`; `?v=` → `chat-final-20261213-1740`. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 17:39, GMT+7)_
- [x] Chat: đệm trên/dưới ô nhập trong ô vàng bằng nhau (`--chat-form-gap` 0.45rem); bàn phím đóng: dưới = gap + safe-area đáy. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 17:21, GMT+7)_
- [x] Chat iPhone: kiểm tra đệm trên/dưới ô nhập trong ô vàng bằng nhau, cả khi bàn phím mở và đóng. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 17:21, GMT+7)_ — **hoàn hảo trên iPhone** (user). _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 17:39, GMT+7)_
- [x] Chat iPhone: quẹt ở thanh tự điền làm ô vàng cao thêm dù ô nhập trống — khi bàn phím mở, đệm dưới ô vàng cố định 0.45rem (bỏ safe-area đáy); bàn phím đóng vẫn giữ safe-area. Bảng `?chatdebug=1` thêm `form h`, `padB`, `ta h/sh/len`. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 17:11, GMT+7)_
- [x] Chat iPhone: test lại lỗi ô vàng cao thêm khi quẹt thanh tự điền (xem `form h` / `padB` trong `?chatdebug=1`). _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 17:11, GMT+7)_ — **đạt trên iPhone** (user: «ổn luôn»). _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 17:21, GMT+7)_
- [x] Chat: ô vàng cạnh dưới = `visualViewport.height`, bỏ `offsetTop` (mọi hệ điều hành); gỡ Plan A (cuộn giả lập) và Plan B (`?chatlock=1`). _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 15:09, GMT+7)_
- [x] Chat iPhone: test lại tại `?chatdebug=1` — focus lần hai, ô vàng phải hiện sát trên bàn phím; xem `vBottom` = `vv h`. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 15:09, GMT+7)_ — **đạt trên iOS** (user xác nhận `359bd8f`: focus lần hai ô vàng nằm sát trên bàn phím). _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 17:11, GMT+7)_
- [ ] Chat Android (máy thật, Chrome): mở chat, bật bàn phím, xem ô vàng có sát trên bàn phím không (rủi ro: Android kéo fixed theo visual nên `offsetTop` là thật). _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 15:09, GMT+7)_
- [x] Chat iPhone focus lần hai: Plan A — khi ô nhập focus và `vv.offsetTop > 1`, cuộn giả lập +1px rồi về chỗ cũ (150ms sau sự kiện vv, thử lại 400ms, tối đa 2 lần mỗi focus) rồi đặt lại; Plan B thử nghiệm sau `?chatlock=1`. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 14:37, GMT+7)_
- [x] ~~Chat iPhone: test Plan A tại `?chatdebug=1`~~ (Plan A đã bỏ) _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 15:09, GMT+7)_ — nội dung cũ: focus lần hai, xem dòng `nudge N trước→sau` (kỳ vọng `294.0→0.3` hoặc tương tự) và ô vàng có hiện trên bàn phím không. Sau đó so với Plan B tại `?chatdebug=1&chatlock=1`. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 14:37, GMT+7)_
- [x] ~~Chat iPhone: mở `?chatdebug=1`, lặp lại kịch bản chạm ô nhập lần hai (bàn phím lên) tới khi ô vàng bị che; chụp bảng debug. Nếu `live vv top` ≈ 0 + `DRIFT` → JS đọc đúng, thiếu sự kiện; nếu `live vv top` vẫn ≈ 294 → Safari trả giá trị cũ. Ghi lại cả khi vuốt xuống (hết lỗi) để so sánh. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 14:32, GMT+7)_~~ — lỗi thời: lỗi focus lần hai đã sửa (`359bd8f`, đạt trên iOS) và debug đã gỡ. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 17:39, GMT+7)_
- [x] Chat: user chốt 14:15 — bỏ soát định kỳ 500ms, chỉ đặt lại theo sự kiện (vv resize/scroll, window resize/scroll, focus/blur, input); `?chatdebug=1` hiện sự kiện cuối + giờ + số đếm từng loại. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 14:17, GMT+7)_
- [x] ~~Chat: test lại iPhone Safari — mở `?chatdebug=1`, mở chat, ẩn/hiện lại bàn phím vài lần, chụp bảng số đo: xem dòng `last …` và `count …` có `vv-resize` / `vv-scroll` tăng khi bàn phím ẩn/hiện không, và ô vàng có bám đáy visual không. Nếu ô vàng lệch mà số đếm không tăng thì sự kiện không tới. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 14:17, GMT+7)_~~ — lỗi thời: lỗi focus lần hai đã sửa (`359bd8f`, đạt trên iOS) và debug đã gỡ. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 17:39, GMT+7)_
- [x] Chat: user chốt 500ms là đủ — bỏ quét mỗi khung hình `settleChat` và dãy hẹn giờ focus/blur; mỗi sự kiện đặt lại một lần; soát 500ms khi chat mở (đổi thì đặt lại), dừng khi đóng. Đánh đổi: trễ tối đa ~0,5s nếu iOS không bắn sự kiện. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 13:22, GMT+7)_
- [x] ~~Chat: kiểm tra trên iPhone Safari sau khi lên Pages~~ (thay bằng mục test lại có bảng sự kiện ở trên) _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 14:17, GMT+7)_ — nội dung cũ: mở/ẩn/hiện lại bàn phím vài lần; chấp nhận trễ tối đa ~0,5s; nếu còn lệch lâu hơn thì mở `?chatdebug=1` chụp số đo. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 13:22, GMT+7)_
- [x] Chat: bỏ việc header theo đỉnh visual của `7dddd7f`. Header cam dính cạnh trên my-safe; ô vàng cạnh dưới = cạnh dưới visual (lên/xuống theo bàn phím); tím kẹp giữa cam và vàng. Giữ neo top cho ô vàng, settle, nghe scroll/resize, soát 300ms, `?chatdebug=1`. Headless: `offsetTop` đổi thì header vẫn ở my-safe. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 12:59, GMT+7)_
- [x] Chat iPhone: chạm lại ô nhập sau khi tắt bàn phím thì ô vàng mất (bị bàn phím che). Ô nhập neo bằng `top` thay `bottom`; header theo đỉnh visual; quét mỗi khung hình sau focus/blur/scroll/resize + soát 300ms khi chat mở; `?chatdebug=1` hiện số đo. Đã kiểm tra headless với visualViewport giả. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 12:48, GMT+7)_
- [x] ~~**Test iPhone Safari (chưa làm được ở box):** mở chat → bàn phím hiện (ô vàng sát trên bàn phím) → ẩn bàn phím (ô vàng về đáy) → chạm ô nhập lại, lặp 3–4 lần; thử thêm: xoay ngang, gõ 3 dòng, cuộn trang rồi mở chat. Nếu vẫn mất ô vàng: mở `…/?chatdebug=1`, chụp màn hình có bảng số đo (góc trái giữa màn) gửi lại. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 12:48, GMT+7)_~~ — lỗi thời: lỗi focus lần hai đã sửa (`359bd8f`, đạt trên iOS) và debug đã gỡ. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 17:39, GMT+7)_
- [x] Chat: ba lớp header / history / ô nhập + mặt bot dock nằm trên lớp nền mờ D0; z tính theo z thật của scrim D0 lúc mở (`liftChatAboveScrim` trong `js/bot.js`), xoá khi đóng; CSS mặc định history/header/ô nhập = `--overlay-shell-z` + 4/5/6. Sửa lỗi scrim đè history/header làm chạm history là đóng chat. Đã kiểm tra headless 390/820/1440. Commit local trên checkout, **chưa push** (chờ đăng nhập lại GitHub trên box). _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 12:24, GMT+7)_
- [ ] Chat: kiểm tra thứ tự lớp trên máy thật (iPhone Safari, Android, desktop) sau khi push lên `preview` / preview Pages. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 12:24, GMT+7)_
- [x] Chat: bỏ `#chat-overlay` nền tím; ba lớp fixed riêng + anchor D0 trong suốt. `nudgeKeyboard` khi focus ô nhập.
- [x] Chat tạm: header cam, history tím, ô nhập vàng, để nhìn rõ ba phần.
- [x] Chat ba phần: header dính my-safe, ô nhập dính đáy visual, history kẹp giữa. Không dải đệm, không ngưỡng px. Bàn phím iPhone chưa kiểm tra trên máy này.
- [x] my-safe chỉ suy từ viewport trình duyệt. Bỏ định nghĩa viewport = my-safe. visual là visual viewport trình duyệt.
- [x] Chat: lần focus lại, overlay vẫn phủ tới bàn phím; ô nhập đo lại đáy visual viewport; dải đệm lấp phần dưới ô nhập. Bàn phím iPhone lần hai chưa kiểm tra trên máy này.
- [x] Chat tạm: overlay hồng, dải đệm cam, để kiểm tra co dãn trên máy.
- [x] Chat: bỏ ngưỡng 40px. Ô nhập và cao dải đệm theo mọi đổi visual viewport. Bàn phím iPhone chưa kiểm tra trên máy này.
- [x] Chat: ô nhập tách overlay, đáy bám visual viewport; overlay my-safe; dải đệm dưới đáy ô nhập. Bàn phím iPhone chưa kiểm tra trên máy này.
- [x] Chat: overlay neo đáy theo bàn phím, không giật khi cuộn; ô nhập sát đáy, một dòng khi trống.
- [x] Chat: nền overlay cùng màu band kem đậm `--bg-deep` `#e7e1d4`.
- [x] Chat: ô nhập cao theo nội dung, lấn lịch sử; nút gửi xanh phải giữa dọc; bubble 95% không trần dòng; lịch sử cuộn trong, không nối cuộn.
- [x] Overlay timeout xuất bản: ẩn Hủy và Đồng ý, chỉ còn X. Menu Xuất bản vẫn mờ đến lần Lưu sau.
- [x] Xuất bản ảnh xoá list/meta KV của năm đã gỡ. Quản lý không tự hiện năm hiện tại khi list năm rỗng. Không migrate dữ liệu sót.
- [x] Hero thiếu ảnh đúng hướng thì `img/hero.jpg`, không đọc `site/hero.webp`. Ô thư chỉ `letter-bg.webp` và `portrait.webp`. Tick thiếu file thì bỏ tick. Chưa tick chưa file: nhấn tick mở chọn ảnh. Bỏ tick giữ file. Lưu ghi tick và ảnh mới lên nháp.
- [x] Chờ nháp: R2 không chờ. KV chờ tới khi GET nháp khớp nội dung vừa lưu. Ảnh hoạt động và ảnh hero không còn bước chờ. Tin, lịch, bot, giới thiệu, màu hero chờ KV.
- [x] Lưu/Xóa title «Cập nhật trang nháp». Xuất bản title «Cập nhật trang xuất bản». Bước chờ cả hai: «Chờ cập nhật».
- [x] Xuất bản: bước «Chờ cập nhật» chỉ chờ bản khách. Không tải lại nháp. Đóng overlay, kể cả timeout, thì tắt menu Xuất bản đến lần Lưu sau.
- [x] Busy bỏ bước không làm gì: không «Kiểm tra». Bài và giới thiệu chỉ ảnh không «Chuẩn bị»/«Chờ». Hero đã nén và giới thiệu có chữ không «Chuẩn bị».
- [x] «Hoàn thành» đếm thuận 1, 2, 3… tới khi tải section xong thì đóng. Không có việc (bot, chỉ màu nền) thì tới 3 rồi đóng.
- [x] Mọi chờ cập nhật 5 giây một lần, trần 180s. Nháp: alert «Timeout 180s. Trang nháp chưa thấy cập nhật. Refresh và kiểm tra lại nội dung.» Xuất bản: «Timeout 180s. Trang xuất bản chưa thấy cập nhật. Logout và kiểm tra lại nội dung.»
- [x] Ảnh hoạt động nhận MOV, giữ nguyên, trần 10MB. Hero và nền thư giữ GIF động trong trần cạnh dài.
- [x] Overlay quản lý: bỏ dòng status, chỉ `alert`. GIF vượt trần «Ảnh .gif vượt {cạnh dài} px». Video trên 10MB «Video kích thước vượt quá 10MB».
- [x] Sau Lưu, ảnh hero, nền thư, overlay ảnh và thumb quản lý ảnh giữ ticket nháp.
- [x] Sau Lưu bài, trang nháp đọc file nháp (ticket không bị `?t=` cắt).
- [x] Đóng chat: chặn click rơi xuống nút Menu (hẹp + TB), giống overlay khác.
- [x] Chữ liên lạc: «Chat với Mint bot», hở chân icon 6px.
- [x] Sau xuất bản, «Tải lại trang» chờ bản khách đọc lại khớp rồi mới vẽ.
- [x] Mở lại form sau Lưu nháp đọc nháp: giới thiệu, ảnh nền, chữ và ảnh bài.
- [x] ~~File thừa lúc maintenance vào list/index nháp, không xóa bản khách. Nháp đã sửa thì không thêm lại.~~ Thay bằng Bảo trì chạy tay (chỉ khi không còn nháp). _(Chỉnh bởi Grok Bot (Coder) — 14/12/2026 15:39, GMT+7)_
- [x] ~~Nhãn busy login: «Đang bảo trì». Maintenance ghi/xóa trên nháp.~~ Login không còn bảo trì; busy «Đang bảo trì» chỉ khi chọn menu Bảo trì. _(Chỉnh bởi Grok Bot (Coder) — 14/12/2026 15:39, GMT+7)_
- [x] Busy xuất bản theo việc đang làm: chép từng mục đã đổi, rồi tải lại trang. Không dùng 5 bước Lưu.
- [x] Bước chờ đổi tên. «có thay đổi» màu đỏ. Menu ngang Logout rồi Xuất bản; menu dọc Logout trên, Xuất bản dưới.
- [x] Busy kẹt «Chờ cập nhật trang» sau thêm thông báo: poll đọc bản khách. Nay poll gửi token, đọc nháp. Xuất bản hiện busy.
- [x] Nháp / xuất bản: admin thấy nháp, khách thấy bản đã xuất bản. Menu Xuất bản. Lịch học nằm trong danh sách mục.
- [x] Quy tắc 1: không chặn quẹt/lăn; cha nhớ `scrollTop` và phục hồi trước khi đóng; con và busy không nhớ. Lưu/Xóa thành công: tải lại → phục hồi → đóng cha → tắt busy.
- [x] Scrim chat về `var(--window-scrim)` như các overlay khác (bỏ đỏ tạm).
- [x] Ô chat chưa cuộn được: `touch-action: none` + nuốt `touchmove`. `pan-y` lúc trống khiến iOS kéo trang và bỏ qua nuốt.
- [x] Ô nhập chat hạ xuống: đệm dưới ô chat khi nở `1.6rem` → `0.75rem` (mọi case).
- [x] Band xanh nở: cao = cao visual viewport, chiếm trọn vùng đó, đổi theo visual viewport. Cạnh dưới dính cạnh dưới visual viewport. Notch ngang vẫn `env(safe-area-inset-*)`.
- [x] ~~Login admin chạy Maintenance (ảnh, rồi bài) trước khi cho quản lý.~~ Bỏ — bảo trì chạy tay từ menu Bảo trì. Khách không dọn CF. _(Chỉnh bởi Grok Bot (Coder) — 14/12/2026 15:39, GMT+7)_
- [x] Xóa bài gỡ mọi file R2 trong thư mục bài và meta KV. Bài không còn trong index thì dọn file và meta sót (code cũ chỉ xóa `parts` và meta R2).
- [x] CF production đã dọn bài sót sau merge #561 (19:22 giờ VN): R2 còn `essays/_index.json`; KV còn `essays/index` và cờ dọn. Meta 008/037 và ảnh 008 trả 404.
- [x] Xóa hết ảnh một năm thì gỡ card, list và meta năm đó. Năm đang trống không còn file ảnh thì dọn khỏi danh sách năm.
- [x] Ảnh mới: hero 2048, thư 1024 dọc, portrait 521 dọc, hoạt động 1024, bài 900. GIF động giữ ở hoạt động và bài viết. Video overlay zoom, chạm dừng. % hiện cả GIF và video.
- [x] Menu Home (hàng chữ và 2 cột) về đầu trang. Band giới thiệu giữ title. Form bài: + Text, + Ảnh.
- [x] % zoom nằm sau thứ tự ảnh, dạng `(59%)`, luôn hiện kể cả fit.
- [x] Overlay quản lý bỏ nút Hủy (lịch, ảnh nền, bot, giới thiệu, ảnh). Form sửa tin và bài viết giữ Hủy.
- [x] Số % zoom: cỡ ×3, luôn ẩn sau 3s (fit hay không).
- [x] Overlay ảnh: zoom trong ô (pinch, +/−, Ctrl+lăn). % theo file. Fit là sàn, 300% là trần. Double tap về fit. Không fit thì kéo ảnh.
- [x] Lưu/Xóa ảnh thành công: hẹp+TB cuộn đầu `#photo-rail`; rộng vẫn đỉnh band giới thiệu.
- [x] Tắt busy thì `updateChrome`: nút Quản lý hết `disabled` / hết mờ. Hero không còn là nút đỏ duy nhất.
- [x] X đóng overlay quản lý: không cuộn, không nội dung mới. Lưu/Xóa: Hoàn thành `...`, tải lại đúng section dưới busy, cuộn đỉnh band, đóng busy. Không F5.
- [x] Title card thông báo và card bài viết: Be Vietnam Pro, 1.2rem.
- [x] Đầu section giới thiệu có title Về chúng tôi / Thông điệp (cùng nhãn menu). Menu cuộn tới đỉnh section.
- [x] Trần cạnh dài ảnh mới: hero 2048, nền thư 1024 (dọc), portrait 720 (dọc), hoạt động 1280, bài viết 900. Ảnh đã có trên CF không nén lại.
- [x] Đóng 7 overlay quản lý: gỡ cửa sổ. X không cuộn. Lưu/Xóa tải lại đúng section rồi cuộn đỉnh band.
- [x] Ô chat nở cách mép trên và dưới band xanh `0.5rem` (`--chat-band-gap`).
- [x] Code Worker gom `workers/site/`. Đã xóa file không còn gọi: `bot/Code.gs`, `img/still.jpg`, `img/mint-bot.jpg`, `favicon.svg`, `scripts/rename-english-layout.sh`. Giữ `Logo/`. Worker `mint-oauth-exchange` đã xóa (12:39 8/12 giờ VN).
- [x] Chat không nở vì `bot.js` khai báo lại `const MINT_SITE` (trùng `admin-config.js`) nên script không chạy, chữ lệch phải. Đã bỏ tên trùng.
- [x] Bot trên host: Cloudflare Workers Builds đã deploy bản không bật suy nghĩ trước lúc 20:57 7/12 (giờ VN), PR #536. Workflow GitHub Deploy Worker đã xóa — không tham gia deploy.
- [x] Bot: đầu vào tối đa 100.000 token. Hướng dẫn và lịch luôn giữ; chạm trần thì bỏ khoảng nửa chat cũ. Không trần đầu ra. 429/TPM/RPM xoay hai key. Quản lý bot có ô tên mô hình (KV `bot/model`).
- [x] Hẹp: bỏ trần cao cột thư/video/rail (giống TB) — hết thanh cuộn cả cột. Thư 30rem và rail giữ thanh riêng.
- [x] Rail ảnh: lăn chuột cuộn được (lưới năm không còn nuốt wheel).
- [x] Favicon tab: logo trong suốt. Theme sáng = đen, theme tối = trắng. Không ô nền.
- [x] Bubble chờ hiện sau 1s. Chạm ngoài ô chat thì thu band và ô chat, header về fixed.
- [x] (đã thay bằng overlay) Chat từng nằm trong band xanh, band `fixed`. Thu thì cuộn cuối trang.
- [x] Ô xanh khi nở cao bằng full my-safe viewport (phủ header). Thu về thì cao như cũ.
- [x] (đã thay bằng overlay) Chat từng phủ kín band. Menu mở trên band. Thu thì cuộn cuối trang.

- [x] Bot: lời chào code 1 lần «Em là bot của Mint». Câu khách nói (kể cả chào) → AI, không trả lại greeting.
- [x] Giới thiệu: chữ radio Viền / Không viền / Mờ và Đen / Trắng / Xanh cùng kiểu radio Về chúng tôi.

- [x] Đóng overlay quản lý: trả về scrollY lúc mở, không kéo lên đỉnh band.
- [x] Ảnh nền: font nút Ảnh ngang/dọc = footer; hint nhỏ, không đậm; Đen/Trắng/Xanh cùng cỡ «Ảnh nền hero», không đậm.
- [x] Giới thiệu: chữ cạnh radio/checkbox cùng cỡ «Viền ảnh portrait», không đậm. Nút Chọn ảnh font = footer.
- [x] Prompt bot: bỏ chú thích; một thanh cuộn (textarea).

- [x] Portrait Mờ: bỏ mask SVG + JS đo px. Dùng mask CSS gradient, góc vuông.

- [x] Ô thư (ảnh nền giới thiệu), video, ảnh portrait: bỏ bo góc, mọi cỡ màn.

- [x] Band lịch học cùng màu band bài viết (`--bg-deep`).

- [x] Lịch: bỏ đệm 0.85rem; bỏ viền dưới của hàng cuối (mọi cỡ).

- [x] Thêm bài: ngày đăng = hôm nay (VN). Thêm thông báo: hết hạn = hôm nay + 30, nội dung sẵn «Nội dung thông báo.», bỏ ghi chú text thuần. Lưu thiếu tiêu đề → «Thiếu tiêu đề»; nhiều lỗi một lần.

- [x] Band sát nhau (margin 0). Nội dung cách mép trên/dưới: 2ch hẹp, 3ch TB, 4ch rộng. Liên lạc thu cao theo cụm nút + đệm đó.

- [x] Ô thư: pad trên/dưới 3ch mọi màn. Trái/phải và mép trái chân dung 1ch hẹp, 2ch TB+rộng. Mép dưới chân dung 1ch hẹp, 1.5ch TB+rộng.
- [x] Viền chân dung (radio Viền) lấy màu chữ: trắng kem, đen, xanh. Không viền và Mờ không có nét.

- [x] Giới thiệu: radio Viền ảnh portrait — Viền / Không viền / Mờ. Lưu `edge` trong `intro/media.json`. Thiếu cờ = Mờ. Worker cần deploy thì Lưu mới giữ trên host

- [x] Chân dung thư (Portrait bật): bỏ nét viền, mép mờ Gaussian theo bo góc 0.85rem. Chữ vẫn né cả khung (kể cả dải mờ)

- [x] Menu rộng: Về chúng tôi · Lịch học · Thông báo · Bài viết · Liên lạc · Login. Hẹp+TB 2 cột giữ trái intro/Lịch/Thông báo, phải Bài viết/Liên lạc/Login

- [x] Giới thiệu: radio Về chúng tôi/Thông điệp; checkbox Ảnh nền + Portrait; 2 nút Chọn ảnh. Không file hoặc tải lỗi → như không tick. Ô file theo kiểu khối ảnh bài viết (không `hidden`, gốc overlay — iOS). Lưu: ảnh + tick trước, chữ sau; chỉ đổi ảnh thì không chờ Pages. Chọn ảnh xong tự tick ô tương ứng.
- [x] Giới thiệu: Màu chữ Đen/Trắng/Xanh dưới nút và checkbox, cùng radio ảnh nền. Lưu `ink` trong `intro/media.json`. Worker cần deploy thì Lưu mới giữ màu trên host.
- [x] Giới thiệu: gap 3 cột nút và Đen/Trắng/Xanh nở theo viewport (`clamp(0.85rem, 3.5vw, 2.6rem)`), canh trái, không kéo hai mép khi rộng.
- [x] Upload ảnh (hero, giới thiệu, bài viết, ảnh hoạt động): Safari ra PNG 6–10 MB thay vì WebP → nén JPEG khi không có WebP; gửi nhị phân thay vì base64 JSON; thử lại khi rớt mạng; lỗi hiện trong overlay. Bài viết: xóa khối cũ sau khi lưu xong.
- [ ] Deploy Worker bản nhận ảnh nhị phân (chưa deploy thì client tự gửi JSON cũ — vẫn chạy)
- [x] Giới thiệu Lưu: chụp tick/màu/ảnh trước khi busy tắt ô; lỗi hiện trong overlay; Worker giải mã ảnh bằng vòng lặp (tránh `Uint8Array.from` nuốt CPU rồi busy đóng, kẹt overlay).
- [x] Scrollbar mọi ô: `thin`; ô con xám (nền sáng) / trắng kem (nền tối); thanh trang mint
- [x] Danh sách admin `lsthuytien` và `PUT /api/bot/prompt` chỉ `linhhvd` nằm trên Worker `mint-yoga-coffee`. Worker `mint-oauth-exchange` đã xóa.
- [x] Login sau Logout: `prompt=select_account` — hiện lại chọn tài khoản GitHub
- [x] Thumb ảnh trống hoặc lỗi: bấm không mở overlay (không rơi xuống ảnh đầu card)
- [x] Card thiếu thumb, chưa đầy hàng: bấm chỗ trống không mở ảnh đầu
- [x] Admin Lưu/Xóa: mở busy ngay, bước đầu Kiểm tra; không qua thì đóng busy, ở lại overlay
- [x] Thêm ảnh: chép file trước khi mở busy (input bị xóa làm Kiểm tra tưởng không có ảnh)
- [x] Thêm ảnh: Kiểm tra — alert native nếu có ảnh không phải gif/png/jpg/jpeg/webp; cả lượt sai thì về overlay
- [x] Ảnh hero: 1 file, xử lý WebP ngay khi chọn; sai loại thì alert OK và ở overlay
- [x] Ảnh hero 2 nút: Ảnh ngang (≤2560) và Ảnh dọc (≤2800), cùng cỡ; ghi chú «Cho màn hình ngang/dọc». Worker cần deploy tay thì PUT mới ghi 2 file R2
- [x] Ảnh hero: nút Ảnh ngang chỉ nhận rộng > cao; Ảnh dọc chỉ nhận rộng ≤ cao. Sai thì alert, không nhận file. Giới thiệu / bài viết / ảnh hoạt động không đổi
- [x] Nén 1 ảnh (hero, giới thiệu, bài viết): busy chỉ dòng «Đang xử lý ảnh…», khóa như busy 5 bước. Bỏ dòng status ở giới thiệu. Ảnh hoạt động và Lưu vẫn 5 bước
- [x] Hero Lưu: một lần Chuyển (ngang + dọc + màu), một lần Chờ, Hoàn thành chỉ đếm 3-2-1
- [x] Màu menu hero «Xanh»: Worker bỏ `mint` khi lưu nên mở lại thành trắng. Logo, slogan, màu chữ giới thiệu đã nhận đủ đen/trắng/xanh
- [x] Git: nhánh làm việc duy nhất `unpublished-version` — `PROJECT.md` + `scripts/cleanup-remote-branches.sh`
- [x] Quy tắc 0. Viewport (= my-safe); Quy tắc 1 scrim trong viewport
- [x] Quy tắc 2. Band/pad trang (kem, band trong suốt, hero + liên lạc ngoại lệ)
- [x] Quy tắc 3. Ba case màn (499 / 500–900 / 901+ viewport)
- [x] Quy tắc 4. Pad `.wrap` · Quy tắc 5. Con `.wrap` (tách trong `docs/site-template.md`)
- [x] Quy tắc 1. Overlay-scrim-lock: `MintD0Cluster` + guest/admin (chồng lớp)
- [x] Resize/xoay: giữ section đang xem — re-scroll sau đổi bề ngang (`js/main.js`)
- [x] Escape / dirty confirm / cascade focus — `js/window-stack.js` + wire admin/guest/event
- [x] Popup tin + form Sửa: focus X theo Phần D
- [x] Lock scroll popup/scrim: `page-scroll-lock.js` chung (không ngoại lệ); busy không khóa scroll trang
- [x] **CF data phase 1:** KV/R2 binding + `/api/health` OK
- [x] **CF phase 2:** API đọc + migrate (KV/R2 có data)
- [x] **CF phase 4:** admin Lưu → API
- [x] **CF host:** `mint-yoga-coffee.linh-hvd.workers.dev` + OAuth
- [x] Deploy Worker **appearance** — CF MCP + curl 2026-12-03: `GET/PUT /api/site/appearance` 200; KV `site/appearance.json` = `{"logo":"white","nav":"white","slogan":"white"}`; deploy oauth `03:16` UTC, host `03:15` UTC
- [ ] Fix upload ảnh: list/meta → R2 (tránh KV lệch) — user redeploy Worker
- [x] Ảnh hoạt động: sort năm + id mới→cũ (view + admin; R2 years từng lệch cũ→mới)
- [x] **Quản lý bài viết** — ánc C + API + admin sửa/xóa (Thêm sau; user migrate + deploy Worker)
- [ ] CF tiếp: DNS mintyogacoffee.com
- [x] Bot knowledge: chỉ KV `bot/prompt` + `schedule/csv` (đã bỏ fallback Pages/`data/`)
- [x] Deploy Worker **bot/prompt** — curl 2026-12-03: `GET /api/bot/prompt` 200 (nội dung KV)
- [x] Gỡ `data/` khỏi git; site chỉ CF — cần redeploy Worker (bot) + host static
- [x] Template: Phần 0 quy tắc kiến trúc code GH / host+data CF vs GH all-in (`docs/site-template.md`)
- [x] Admin giới thiệu: `về chúng tôi.txt` + `thông điệp.txt` + `_active.txt`; nút Quản lý giới thiệu; menu nhãn theo active (hẹp 1 dòng / TB 2 dòng / rộng 1 dòng)
- [x] Intro fallback: `_active` lỗi → Về chúng tôi; thiếu txt → `<nội dung not found>`
- [x] Admin giới thiệu checkbox: hẹp 1 cột 2 hàng; TB+rộng 1 hàng 2 cột (fix width 100%)
- [x] Fix loadIntroSection: gọi sau khai báo INTRO_* (tránh TDZ → luôn not found)
- [x] Fix `main.js` TDZ `NOTICES_SECTION`: `refreshViewportUi` gọi `syncNoticesNarrowLayout` trước khai báo → mọi section “Đang tải…”
- [x] Admin giới thiệu Lưu: luôn commit cả 2 txt + active; khôi phục thư cô vào `về chúng tôi.txt`
- [x] Fix Pages poll giới thiệu: chờ bất kỳ trong 3 file đổi (tránh kẹt khi `_active` không đổi)
- [x] Fix poll kẹt lần 2: `_active` luôn stamp thời gian + chờ khớp `next`
- [x] Audit busy 4 bước chung mọi admin; fix F5 sớm giới thiệu (chỉ poll `_active`) — PR mới vì #307 merge nhầm nhánh

- [x] Admin: Quản lý giới thiệu (nút + overlay sửa thư / về chúng tôi)

- [x] Popup tin load trang: tối đa 3 còn hạn mới nhất

- [x] Thông báo: còn hạn giữ màu (kể cả tin cũ); hết hạn = màu gốc mờ + chữ xám; bỏ xám tin 4+

- [x] Thông báo: bắt buộc date+expires; màu kem/G/P/O; popup max 5 còn hạn; card theo màu; hết hạn xám; admin form/list 3 dòng; id tăng không tái dùng

- [x] Admin thông báo: nhãn Popup; bỏ ô Không popup; ẩn hết hạn khi chưa chọn màu

- [x] Popup tin: lần đầu session; form màu+Không thời hạn; tick trong swatch

- [x] Admin thông báo: Sửa cam nhạt; bỏ Sửa card; form màu/ngày hết hạn

- [x] Busy: tick xanh bước xong; F5 bỏ hash tránh nhảy rail ảnh

- [x] Busy Hoàn thành: đếm ngược (3s); F5 cuộn lại section (chống rail nở)

- [x] Busy admin xong: chờ 3s → đóng popup + F5 + cuộn đúng section

- [x] Fix lịch trống sau admin lưu: nhận diện hàng ca khi ô = Nghỉ / cô…
- [x] Lịch: nhận diện hàng ca theo nhãn cố định; ô giá trị tự do

- [x] Busy progress admin: 4 bước + dots; bỏ dòng chú thích

- [x] Doc template gộp: `docs/site-template.md` (viewport + pointer)
- [x] Admin gallery overlay: khớp my-safe + khóa scroll như popup ảnh
- [x] Admin gallery UI: Thêm ảnh; bỏ Chụp; X tròn như overlay ảnh (#252)
- [x] Quy tắc admin=guest parity (+ hạ z viền đỏ dưới overlay)
- [x] Menu hẹp: 2 cột; luôn trên cùng; X + tap ngoài đóng (#256)
- [x] Menu: hẹp+TB mở = 2 cột; rộng = 1 hàng chữ (sửa lại sau #267)
- [x] Nguyên tắc: đóng popup → về đúng section; admin reload dùng scrollPageToSection
- [x] Login/Logout đỏ mờ + Logout (user); biến --rose / --rose-muted (#257)
- [x] Thông báo: một file `data/thông báo/thông báo.json` (giữ UI) (#260)
- [x] Chuyển `thông báo.json` vào thư mục `data/thông báo/`
- [x] Admin: Quản lý thông báo (nút + overlay CRUD JSON) (#261)
- [x] Admin thông báo: nút Sửa (hàng + chân khi chọn 1) + form sửa
- [x] Admin: Quản lý lịch học + chuyển CSV vào `data/lịch học/`
- [x] Admin lịch học: format cố định — chỉ sửa ô từng ngày (Sáng/Chiều) + giờ Lớp sáng/Lớp chiều; Lưu khi dirty; Hủy/X bỏ thay đổi không hỏi (branch `coder/schedule-popup-simplify`, chưa push — box chưa login GitHub; patch `/workspace/cod1-schedule-popup.patch` trên box Grok Bot) _(Chỉnh bởi Grok Bot (Coder) — 25/11/2026 11:06, GMT+7; commit `00b4afc` 10:57)_
- [x] Admin lịch: bỏ datalist/dropdown + dòng ghi chú (admin tự gõ)
- [x] Lịch học: đổi ca «Tối» → «Chiều» (CSV + `prompt min bot.txt`; data cũ «Tối» tự map) _(Chỉnh bởi Grok Bot (Coder) — 25/11/2026 11:06, GMT+7; commit `f1d2d2d` 11:03)_
- [x] Push `coder/schedule-popup-simplify` + mở PR vào `main` (cần `gh auth login` trên box hoặc `git am` patch rồi push) _(Chỉnh bởi Grok Bot (Coder) — 25/11/2026 11:06, GMT+7)_ — đã push + mở PR _(Chỉnh bởi Grok Bot (Coder) — 25/11/2026 11:28, GMT+7)_
- [ ] Test thật trên Pages: popup lịch (hẹp/TB/rộng), Lưu → commit → trang hiện giá trị mới _(Chỉnh bởi Grok Bot (Coder) — 25/11/2026 11:06, GMT+7)_
- [x] Popup Quản lý lịch: ô ngày rộng cố định như hẹp; TB/rộng auto-fill thêm cột (không 1/2/3 cố định)
- [x] Popup lịch: giảm bề rộng ô ngày thêm 5ch (`499px - 7ch - 0.15rem`)
- [x] Popup lịch: cột ngày max 3 + chia phần thừa fit ngang popup
- [ ] Chưa test: trang public đọc CSV cũ còn «Tối» hiện «Chiều» (`scheduleClassLabel` trong `js/main.js` — cùng regex với admin đã test) _(Chỉnh bởi Grok Bot (Coder) — 25/11/2026 11:06, GMT+7)_
- [x] Mint Bot: chuyển Apps Script → Cloudflare Worker `/bot` (cùng Worker OAuth)
- [ ] Máy bạn: `wrangler secret put GEMINI_API_KEY_1/2` + `wrangler deploy` Worker; tắt Apps Script cũ khi bot ổn
- [ ] Admin overlay: pad ngang 1ch (trái/phải)
- [x] Overlay ảnh: my-safe chỉ trừ safe cạnh ngắn — tím đáy ngang hết (#240)
- [x] Overlay ảnh: chẩn đoán tím = trừ safe 4 cạnh (kể cả đáy ngang)
- [x] Gap cam Edge/Chrome ngoài rawViewport: không đo chính xác được → bỏ qua, không vá (overscan rủi ro lệch)
- [x] Overlay ảnh: bỏ DEBUG màu (về --paper / --bg-deep / nút trong suốt)
- [x] Overlay ảnh: bỏ JS px size → CSS inset:0 + pad safe cạnh ngắn (hit/vẽ chung)
- [x] DEBUG hit X: insideHit YES nhưng đóng ngẫu nhiên → click bị touchmove+preventDefault nuốt
- [x] Overlay ảnh: đóng X bằng pointerup (#248)
- [x] Toàn site: `bindActivate` (#249); template gộp `docs/site-template.md`
- [x] Phân tích: Chrome≠Edge lệch khác nhau → không hiệu chỉnh tọa độ từng engine
- [x] Overlay ảnh: CSS inset:0 (#246); Safari OK; Edge/Chrome ngang + notch vẫn lỗi
- [x] Overlay ảnh: sửa vuốt xuyên thấu (panel + khóa body; chưa đụng size ảnh)
- [x] Admin gallery: overlay full-page + chọn xóa nhiều + busy/poll (không F5 giữa chừng)
- [x] Admin: Login/Logout (L hoa) + nút Quản lý ảnh đỏ/trắng (#215)
- [x] Admin: menu login/logout + viền đỏ 2px khi đã login (#212)
- [x] Admin: Chụp ảnh = app Camera mặc định (`input capture`, không getUserMedia)
- [x] Admin: poll Pages trong busy modal; Đóng overlay → #photo-rail + F5
- [x] Ảnh hoạt động: reset trống + đánh số 0001.webp (#202)
- [x] Admin gallery: drop/gỡ ảnh hoạt động (WebP + commit) (#201)
- [x] Admin gallery phase 1: OAuth + Worker + nút Quản lý (#199–#200)
- [x] Kế hoạch admin gallery GitHub (#198)
- [x] Ảnh hoạt động: overlay lazy ±3; webp; bài viết webp+mp4 (#197)
- [x] Ảnh hoạt động: thumb 15s chỉ viewport + bỏ cache-bust (#196)
- [x] Popup TB/sự kiện: cascade bước 0.5rem (#195)
- [x] Popup TB/sự kiện: cascade bước ×1.5 (#194)
- [x] Overlay: phục hồi trượt như trước logo popup (#193)
- [x] Video: thumb logo nhỏ hơn + bỏ logo popup (#192)
- [x] Overlay: sửa nav/slide + logo thumb card ⅔ (#191)
- [x] Video hoạt động: thumb/poster = logo xám + play (#190)
- [x] Overlay: ẩn nút duyệt khi hết đầu/cuối (#189)
- [x] Overlay: bỏ hiện ảnh lân cận (#188)
- [x] Overlay: peek ⅓ cover, mũi tên xám/mint, center to hơn (#187)
- [x] Ảnh hoạt động: lỗi list `<>` (folder/empty/file not found) (#186)
- [x] Overlay ảnh hoạt động: peek ≤⅓ + ô năm chuyển năm (#185)
- [x] Bài viết: peek band ⅓ → ⅕ card (#184)
- [x] Thư cô: chữ = body mọi case (#183)
- [x] Rộng: rail ảnh max = cao thư (đáy ngang nhau) (#182)
- [x] Thông báo TB+rộng: lead dưới min → text canh giữa dọc (#181)
- [x] Thông báo tin 4+: chữ xám mọi màn (đóng/mở)
- [x] Safe-area: Edge ngang né tai thỏ như Safari (viewport-fit=cover)
- [x] Ảnh hoạt động: rail cao theo số năm, trần 3 card
- [x] Ảnh hoạt động: rail tối đa 3 card năm
- [x] Ảnh hoạt động: sửa gap 0→0rem (calc hỏng → mất scroll 2 card)
- [x] Bài viết card: ảnh ngang 65/35 (đứng giữ 50/50)
- [x] Bài viết + ảnh hoạt động: hở đứng giữa card = 0 (ngang giữ)
- [x] Bài viết card: giảm hở đáy còn ½ (pad + phần lẻ dòng)
- [x] Bài viết card: ảnh/text 50/50, ảnh cover crop
- [x] Bài viết card: phẳng, viền trên/dưới, không ngăn cột
- [ ] Bài viết: mẫu ảnh đứng (14) — xóa sau khi check
- [x] Nút YouTube: giữ tỉ lệ logo + hở mép vòng
- [x] Ảnh hoạt động TB: 6 thumb/card như rộng
- [x] Thư cô: chân dung góc phải + wrap chữ (JPG từ HEIC)
- [x] Thông báo lead: bỏ viền mint mọi màn
- [x] Thanh scroll con màu mint; thanh trang giữ mặc định
- [x] Ảnh hoạt động: TB+rộng cuộn dọc như hẹp, bỏ JS scroll-chain
- [x] Lề hai bên lệch/phình ngang (#136 merged)
- [x] Ảnh hoạt động scroll-chain JS (#135) — đã gỡ (rail dọc mọi case)
- [x] Overscroll: ảnh hoạt động nối scroll trang (#134 merged)
- [x] Về chúng tôi: card theo năm (2023–2026), 2 card + scroll (#133 merged)
- [x] Về chúng tôi / ảnh hoạt động: mp4 + chỉ `_list.txt` (#131 merged)
- [x] Mint bot: đưa BÂY GIỜ (VN) vào prompt (#130 merged) — còn dán `bot/Code.gs` mới + Deploy lại web app
- [x] Messenger iOS: m.me mở Safari — #129 merged (fb-messenger://user-thread/…)
- [x] Zalo iOS: Open 2 lần / lần 1 sai contact — #128 merged (chỉ https://zalo.me/…)
- [x] iPhone contact v3 (#127): CSS bg + footer tel — đã OK trên github.io
- [x] iPhone: #126 bỏ JS location.href (merged)
- [x] Markdown: `0 sample.txt` hướng dẫn ở bài viết + thông báo
- [x] Chuyển `sample markdown.txt` từ `data/thông báo/` ra `data/`
- [x] Markdown màu ngắn: {xanh}…{/xanh} (do|cam|tim|mo)
- [x] Liên lạc hẹp: nút/gap/bot cùng cỡ TB+rộng
- [x] Liên lạc: band thu thống nhất mọi màn (cao TB, nút 2 mép, bot giữa dọc)
- [x] Bài viết: thêm 10 bài mẫu layout (04–13) — có thể xóa sau khi check
- [x] Về chúng tôi: thư/video/ảnh cao +¼ mọi case
- [x] Thông báo: đáy section còn ½ như bài viết (viền mint lead đã bỏ)
- [x] Bấm logo / header trắng → cuộn về đầu trang
- [x] Cuộn section: sát header trắng; liên lạc → cuối trang
- [x] Thông báo hẹp thu gọn: cuộn trang tới `#notices`
- [x] Thông báo hẹp xem cũ: cuộn trang + band tới tin thứ 3
- [x] Thông báo hẹp: load 3 card / xem cũ +3.5 / thu gọn về load
- [x] Thông báo hẹp: band theo nội dung, min cửa sổ cũ, max = min+5 card
- [x] Thông báo hẹp: phục hồi cửa sổ cố định (revert #160)
- [x] Thông báo: xem cũ / thu gọn đóng card đang mở trước (3 case)
- [x] Thông báo TB+rộng: lead cao theo nội dung (min 4.5), độc lập số card phải; cửa sổ phải bám lead
- [x] Thông báo TB+rộng: lead cao theo nội dung (min 3.5), độc lập số card phải; cửa sổ phải bám lead (#157)
- [x] Thông báo TB+rộng: cửa sổ phải = đúng cao card trái
- [x] Thông báo: band/xem cũ như bài viết (chữ ngoài, peek ⅓, nhét/lấy)
- [x] Bài viết: khoảng chữ “Xem cũ…” → đáy section còn ½ (2.25rem)
- [x] Bài viết: nhét card giữ scroll — lộ ~⅓ card mới
- [x] Bài viết: band = hàng + ⅓ card (trần 3+⅓); chữ ngoài band; nhấn nhét/lấy card
- [x] Bài viết: bấm xem cũ → cuộn tới card mới hiện
- [x] Bài viết: nút đáy band ngoài vùng cuộn — card cũ không đè chữ
- [x] Bài viết: nới band max 3 hàng + 3 dòng
- [x] Bài viết `_list.csv` + not-found style (PR)
- [x] Dựng source trang tĩnh
- [x] Kiểm tra trên trình duyệt (desktop 1280 và điện thoại)
- [x] Đẩy GitHub và bật GitHub Pages — https://linhhvd.github.io/MINT-YOGA-COFFEE/
- [x] Gỡ custom domain để xem bản GitHub; khách vẫn vào Google Sites
- [ ] Trỏ mintyogacoffee.com khỏi Google Sites — cần sửa DNS trên GoDaddy, rồi mới gắn lại `CNAME`

## Blocker

- DNS tên miền ở GoDaddy (`ns35/ns36.domaincontrol.com`). `www` đang CNAME tới `ghs.googlehosted.com`. Chưa gắn lại custom domain trên Pages.

## Admin gallery (GitHub) — kế hoạch

Hướng đã chốt bàn: **giữ Pages + ảnh trong repo**; admin = **tài khoản GitHub** (đơn giản hơn Google trong case này). Phạm vi phase 1: chỉ **ảnh hoạt động** (photo gallery).

### Quyết định sản phẩm
- Login GitHub OAuth; chỉ user có quyền ghi repo (owner/collaborator) dùng được UI admin.
- Drop/chọn ảnh → client: đọc taken date (EXIF; không có → ngày VN hiện tại) → resize cạnh dài ~1600–2000 → WebP → tên `NNN.webp` **nối tiếp, không tái dùng số đã xóa** → folder năm theo taken date → cập nhật `_list.txt` (+ root `_list.txt` nếu năm mới) → commit qua GitHub Contents API.
- Remove: gỡ khỏi `_list` (+ xóa file trên repo); số slot không dùng lại (theo dõi max id / `_meta` hoặc quét tên đã từng dùng).
- Khách không login: trang như hiện tại (chỉ đọc).

### Giai đoạn
1. **Nền tảng auth** — GitHub OAuth App (callback Pages hoặc `github.io`); lưu token session (memory/`sessionStorage`); nút «Quản lý ảnh» chỉ hiện khi login + có quyền `contents:write`.
2. **Schema list** — chốt quy ước: `_list.txt` chỉ file đang hiện; cấp số = max từng thấy + 1 (file `_next` hoặc quét mọi blob/`removed` log) để không tái dùng slot.
3. **UI admin** — trên rail/overlay hoặc panel riêng: chọn năm / tự theo ngày chụp; drop zone; danh sách ảnh + nút xóa; trạng thái đang commit / lỗi.
4. **Pipeline ảnh** — canvas/WASM encode WebP; giới hạn size; (mp4 phase sau — chưa trong drop ảnh).
5. **Ghi repo** — tạo/sửa file + `_list.txt` (và folder năm mới); message commit rõ; sau commit Pages cập nhật (đợi vài phút hoặc soft-refresh).
6. **Bảo mật / vận hành** — không PAT trong repo; OAuth client cho public Pages (PKCE nếu SPA); allowlist optional theo GitHub username; báo lỗi quota/file lớn.
7. **Phase sau (không làm ngay)** — admin bài viết/tin; xử lý mp4; GitHub Action hậu kỳ nếu cần tối ưu thêm.

### Việc chuẩn bị ngoài code (bạn)
- [x] Tạo GitHub OAuth App (Client ID trong `js/admin-config.js`)
- [x] Admin = owner repo (`linhhvd`)
- [ ] Đặt **Callback URL** OAuth App = `https://mint-yoga-coffee.linh-hvd.workers.dev/admin-oauth.html`
- [x] Deploy Worker Cloudflare `mint-oauth-exchange` + biến/secret
- [x] Điền `exchangeUrl` → `https://mint-oauth-exchange.linh-hvd.workers.dev/exchange`
- [ ] `wrangler secret put GEMINI_API_KEY_1` + `GEMINI_API_KEY_2` rồi `wrangler deploy` (bật `/bot`)
- [ ] Đồng ý giới hạn: chỉ ảnh (webp pipeline), chưa video upload qua admin

## Chưa quyết

- Lịch đọc `data/lịch học/lịch học.csv`. Mint bot (Worker) đọc prompt + CSV từ Pages. mintyogacoffee.com vẫn là Google Sites cho đến khi đổi DNS GoDaddy.
- Admin OAuth: callback exact URL + có cần allowlist username ngoài quyền repo không.

## Không đụng

- Không bịa lịch học, số điện thoại, hay nội dung bài viết.

- [x] Đổi `?v=` của `styles.css` và `bot.js` trong `index.html` thành `chat-pad-20261213-1726` để iPhone không dùng CSS/JS cũ trong cache (sau 4550eee anh vẫn thấy ô nhập dính mép). _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 17:26, GMT+7)_
- [ ] Quy tắc: mỗi lần sửa CSS/JS phải đổi chuỗi `?v=` trong `index.html`. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 17:26, GMT+7)_

- [x] Enter gửi cũng ẩn bàn phím trên máy cảm ứng (blur trong submit). _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 19:12, GMT+7)_
- [ ] Sếp Linh kiểm tra trên iPhone: gõ rồi nhấn Enter/Return, bàn phím phải ẩn. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 19:12, GMT+7)_

- [x] Title «Hoạt động» luôn hiện kể cả khi không có thumb. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 19:52, GMT+7)_

- [x] Sửa mất viền dưới band admin «Hoạt động» khi chưa có thumb. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 20:15, GMT+7)_

## Xong: báo file lạ trong ảnh hoạt động
_(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 14:48, GMT+7)_

- [x] Worker báo invalidFiles cho activity/{năm}/, không tự phục hồi ảnh tên lạ.
- [x] Dòng cảnh báo phía client và test.
- [ ] Chờ Sếp Linh nói merge vào main để có hiệu lực trên Cloudflare.

## Xong: band admin, nhãn nháp và nút Admin
_(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 15:18, GMT+7)_

- [x] "Có thay đổi chưa xuất bản": viết hoa, canh trái, một dòng, thiếu chỗ thì "…".
- [x] Nút band hiện "Admin".
- [ ] Chờ Sếp Linh xem trên preview rồi nói merge.

## Xong: overlay thông báo, bài viết, nút A, Xuất bản trong khung busy
_(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 16:05, GMT+7)_

- [x] Bỏ Hủy, hỏi khi đóng lúc có thay đổi chưa lưu.
- [x] Nút A 5 bước, nút từ 40px.
- [x] Xuất bản dùng khung busy, kết quả gạch đầu dòng.
- [ ] Chờ Sếp Linh xem trên preview rồi nói merge.

## Xong: dòng đỏ kích thước my-safe dưới logo
_(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 16:45, GMT+7)_

- [x] Hiện khi đăng nhập, ẩn khi đăng xuất, cập nhật khi đổi kích thước.
- [x] Dùng my-safe và ngưỡng Quy tắc 3.

## Xong: chat header gọn khi my-safe dưới 400px
_(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 17:42, GMT+7)_

- [x] Dưới 400px gọn, từ 400px header thường, không trễ.
- [x] Cập nhật ghi chú ngưỡng cũ.

## Xong: nút A cỡ chữ bài viết bằng đường kính nút X
_(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 17:56, GMT+7)_

- [x] Cạnh nút A = đường kính nút X, chữ thu nhỏ theo tỉ lệ.
- [ ] Chỉ trên preview; chờ Sếp Linh nói mới PR và merge.

## Xong trên preview: ẩn/hiện bài viết, bộ đếm số bài, Bảo trì bộ đếm theo danh sách
_(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 21:33, GMT+7)_

- [x] `essays/_hidden.json` chỉ ở Khách, endpoint GET/POST `/api/essays/hidden`, khách không thấy bài ẩn.
- [x] Nút mắt trên thẻ bài, mắt chỉ xem trong danh sách, mắt khoá cho bài chưa xuất bản.
- [x] Bộ đếm số bài `counters/essay.json`, thiếu bộ đếm thì từ chối.
- [x] Bảo trì tạo lại hoặc nâng bộ đếm theo danh sách, dọn danh sách bài ẩn.
- [ ] Chờ Sếp Linh nói PR và merge. Sau merge: chạy Bảo trì một lần để tạo `counters/essay.json`.

## Xong trên preview: Reset từng mục, Sao lưu rồi Reset, sửa thứ tự xóa
_(Chỉnh bởi Grok Bot (Coder) — 16/12/2026 05:13, GMT+7)_

- [x] Ẩn/hiện bài viết đã merge ở PR #603.
- [x] Menu Reset chỉ linhhvd, Worker 403 với người khác, khoá `reset/state` chặn ghi 409, chạy tiếp được.
- [x] Sao lưu rồi Reset vào R2 `backup/<giờ>/`, lỗi thì không xóa.
- [x] Xóa bài ghi index trước, xóa ảnh sau list, Xuất bản chép media trước list, Bảo trì xóa ảnh ngoài list.
- [ ] Chờ Sếp Linh nói PR và merge. Preview gọi Worker production nên chỉ thử Reset được sau merge.
- [ ] Chưa có nút khôi phục từ `backup/`.

## Xong trên preview: menu Admin, Danger zone với Backup riêng và Reset riêng
_(Chỉnh bởi Grok Bot (Coder) — 16/12/2026 07:42, GMT+7)_

- [x] Menu Admin sau Logout, menu con Bảo trì, Xuất bản, Danger zone; dropdown desktop, bung trong menu điện thoại.
- [x] Danger zone 3 nút, Yes / No, chọn mục theo cột; Restore mờ, chưa làm.
- [x] Backup mỗi mục một bản, ghi tạm rồi thay, lỗi giữ bản cũ. Reset chỉ reset.
- [ ] Chờ Sếp Linh nói PR và merge. Preview gọi Worker production nên chỉ thử được sau merge.
- [ ] Restore chưa làm.

## Xong trên preview: menu Admin và menu con chữ đỏ
_(Chỉnh bởi Grok Bot (Coder) — 16/12/2026 09:05, GMT+7)_

- [x] Admin, Bảo trì, Xuất bản, Danger zone chữ đỏ, desktop và điện thoại.
- [ ] Chờ Sếp Linh nói PR và merge.
- [ ] Thứ tự bước Bảo trì và bộ đếm: chỉ kiểm tra, chưa đổi.

## Xong trên preview: một màu đỏ menu admin, busy thống nhất, Danger zone
_(Chỉnh bởi Grok Bot (Coder) — 16/12/2026 13:02, GMT+7)_

- [x] Login, Logout, Admin và menu con cùng màu đỏ #e11d48 trên mọi nền.
- [x] Menu con theo thứ tự Xuất bản, Bảo trì, Danger zone.
- [x] Một kiểu busy: mọi bước hiện cùng lúc, ✓ khi xong, ✕ khi lỗi; kết quả một dòng không bullet.
- [x] Mắt ẩn/hiện bài viết có busy và chặn bấm trùng.
- [x] Danger zone: nút đóng trung tính, Yes đỏ cho Reset, xanh cho Backup.
- [ ] Chờ Sếp Linh xem và nói PR và merge.

## Xong trên preview: busy ba trạng thái bước
_(Chỉnh bởi Grok Bot (Coder) — 16/12/2026 14:42, GMT+7)_

- [x] Đầu mỗi bước chỉ • đen, ✓ xanh hoặc ✕ đỏ; bỏ ○ và ….
- [x] Chưa làm chữ đen thường, đang làm chữ đen đậm kèm dấu chấm chạy, xong chữ xanh, lỗi chữ đỏ.
- [x] Dấu chấm chạy không làm xê dịch khung; giảm chuyển động thì «...» đứng yên.
- [ ] Chờ Sếp Linh xem và nói PR và merge.

## Xong trên preview: busy một bước không bullet, không đậm
_(Chỉnh bởi Grok Bot (Coder) — 16/12/2026 14:54, GMT+7)_

- [x] Một bước kiểm tra hoặc một bước bất kỳ: chữ đen thường, không dấu, vẫn có dấu chấm chạy.
- [x] Một bước lỗi: chữ đỏ, không dấu. Nhiều bước giữ nguyên.
- [ ] Chờ Sếp Linh xem và nói PR và merge.

## Xong trên preview: Bảo trì theo bước
_(Chỉnh bởi Grok Bot (Coder) — 16/12/2026 15:10, GMT+7)_

- [x] Ba bước ảnh, bài viết, bộ đếm, mỗi bước một request, hiện cùng lúc và tick từng bước.
- [x] Worker nhận phase; không có phase vẫn chạy gộp như cũ.
- [x] Bước bộ đếm đọc mới; bước sau vẫn chạy khi bước trước phục hồi vào Nháp.
- [x] Tương thích Worker cũ: không có phase trả về thì coi là đã chạy gộp.
- [ ] Đã xong; gộp vào lần PR và merge theo lời Sếp Linh.

## Kết quả Bảo trì
_(Chỉnh bởi Grok Bot (Coder) — 16/12/2026 15:27, GMT+7)_

- [x] Lỗi: tiêu đề đỏ, bước lỗi, bước đã xong, mục đã vào Nháp, việc cần làm.
- [x] Có mục mới trong Nháp: tiêu đề màu chú ý, số mục theo mục, nhắc kiểm tra và Xuất bản, nút Xuất bản.
- [x] Sạch: Bảo trì xong, không cần làm gì thêm.
- [x] draftCounts trên Worker; Worker cũ thì suy từ findings hoặc nhắc kiểm tra Nháp.
- [ ] Sếp Linh đã nói PR và merge: chạy quy trình merge preview vào main.


## Kết quả Bảo trì ngay trong khung busy
_(Chỉnh bởi Grok Bot (Coder) — 16/12/2026 15:50, GMT+7)_

- [x] Một khung busy, kết quả ngay trên danh sách bước, chỉ nút Đóng.
- [x] Bước có vấn đề dữ liệu đỏ, dòng ngắn vấn đề và cách xử lý.
- [x] Bỏ tiêu đề cũ, ghi chú thêm, nút Xuất bản.
- [ ] Chờ Sếp Linh xem trên preview. Không merge khi chưa được bảo.


## Màu menu con Admin
_(Chỉnh bởi Grok Bot (Coder) — 16/12/2026 16:19, GMT+7)_

- [x] Xuất bản xanh lá, Bảo trì cam, Danger zone đỏ.
- [x] Nền menu con trắng để đọc rõ, máy tính và điện thoại.
- [ ] Chờ Sếp Linh xem trên preview. Không merge khi chưa được bảo.


## Backup chặn khi còn nháp
_(Chỉnh bởi Grok Bot (Coder) — 16/12/2026 17:25, GMT+7)_

- [x] Server chặn Backup 409 drafts_exist khi còn khoá draft/ bất kỳ.
- [x] Backup chỉ lưu bản Khách.
- [x] Giao diện kiểm tra nháp trước Backup, báo Xuất bản trước, tương thích Worker cũ.
- [ ] Restore chưa làm: phải chặn nếu còn bất kỳ bản nháp nào ở bất kỳ đâu, xóa bản Khách của mục được chọn, ghi đè bằng bản sao lưu, đặt bộ đếm về giá trị đã sao lưu.
- [ ] Chờ Sếp Linh xem trên preview. Không merge khi chưa được bảo.


## Restore và giờ Xuất bản
_(Chỉnh bởi Grok Bot (Coder) — 16/12/2026 17:52, GMT+7)_

- [x] Bỏ kiểm tra nháp ở giao diện Backup, chỉ Worker kiểm tra.
- [x] Xuất bản ghi publish/last/{mục}; Reset mục thì xoá.
- [x] Backup giữ giờ Xuất bản, bộ đếm và publish/last thành file.
- [x] Restore ghi đè thuần, chặn khi còn nháp, mục chọn mới làm, mục không có bản sao lưu bị từ chối.
- [x] Giao diện Restore so giờ Xuất bản, Worker cũ thì tắt.
- [ ] Bản sao lưu đã có trên production chưa có giờ Xuất bản, hiện không rõ. Sau merge nên Backup lại khi không còn nháp.
- [ ] Chờ Sếp Linh xem trên preview. Không merge khi chưa được bảo.


## Mục trống không Backup, Reset
_(Chỉnh bởi Grok Bot (Coder) — 16/12/2026 20:44, GMT+7)_

- [x] Định nghĩa mục Khách trống theo từng mục.
- [x] Worker báo liveEmpty, bỏ qua mục trống, 409 section_empty khi không còn mục nào.
- [x] Giao diện tắt ô chọn mục trống, tương thích Worker cũ.
- [ ] Chờ Sếp Linh xem trên preview. Không merge khi chưa được bảo.
