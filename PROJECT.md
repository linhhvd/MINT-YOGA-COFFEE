# Mint Yoga & Coffee

Trang giới thiệu phòng tập yoga tại Tân Phú, TP.HCM. Thay site Google Sites tại mintyogacoffee.com bằng trang tĩnh, rồi xuất bản qua GitHub Pages và trỏ tên miền sẵn có.

## Stack

- HTML, CSS, JavaScript thuần. Không framework, không bước build.
- Một trang `index.html`, các mục menu cũ là các section.
- **Backend mỏng:** Worker — OAuth + bot + `/api/*` **đọc/ghi** KV/R2. Không còn thư mục `data/` trên git; client/bot **chỉ CF**. Token GitHub chỉ chứng minh `ADMIN_GITHUB_LOGIN`. Migrate (từ bản local): `scripts/migrate-data-to-cf.mjs`. Kế hoạch: `docs/cf-data-plan.md`.
- **Admin:** GitHub OAuth + Worker. Login luôn `prompt=select_account` (sau Logout hiện lại chọn tài khoản). Login → viền đỏ 2px. Quản lý ảnh / thông báo / lịch / giới thiệu / bài viết / **ảnh nền** / **bot** (popup) — Lưu → API CF. Username được phép: `linhhvd`, `lsthuytien`. **Quản lý bot chỉ `linhhvd`** (`ADMIN_BOT_LOGIN`). Cấu hình: `js/admin-config.js`.

## Chạy / xem

```powershell
python -m http.server 5500
```

Mở http://127.0.0.1:5500/

## Git — nhánh làm việc (chốt)

Nhánh `unpublished-version` đã đổi tên thành `preview` ngày 15/12/2026 (Sếp Linh đồng ý). Nhánh `preview` là nhánh làm việc, đẩy lên đó thì trang preview GitHub Pages tự dựng lại. Đổi tên nhánh không liên quan tới Xuất bản (đưa nháp lên trang Khách). _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 10:36, GMT+7)_

| Nhánh | Vai trò |
|-------|---------|
| **`main`** | Bản đã publish / deploy (Cloudflare `main`). |
| **`preview`** | **Một nhánh duy nhất** cho mọi sửa đang chờ — agent + local commit/push ở đây. |
| `cursor/*` (cũ) | Nhánh Cloud Agent từng task — **không dùng nữa**; dọn bằng script bên dưới. |

### Quy tắc cứng (Cloud Agent / Cursor)

1. **Luôn** làm trên **`preview`** — **cấm** tạo nhánh khác (`cursor/…`, feature branch, v.v.).
2. Xong việc có nghĩa → **được phép tự commit + push** `origin preview` (preview GitHub tự chạy sau push).
3. **Không tạo PR** khi đang sửa hoặc vừa push. **Chỉ** khi user bảo merge / xuất bản: tạo **đúng 1 PR** `preview` → `main` rồi merge ngay. Không mở PR trước để chờ.

**Quy trình**

1. Checkout: `git checkout preview && git pull origin preview` (lần đầu: `git fetch origin && git checkout -b preview origin/preview` hoặc tạo từ `main` rồi push `-u`).
2. Sửa → commit → `git push origin preview`. Không tạo PR.
3. Khi user bảo merge: tạo 1 PR **`preview` → `main`**, merge, rồi tiếp tục làm trên `preview`.
4. **Preview UI (GitHub only):** nhánh `preview` → Pages / workflow — URL https://linhhvd.github.io/MINT-YOGA-COFFEE/ . **Production (CF only):** `main`. Worker `mint-yoga-coffee` (trang + bot + `/api`) Builds khi push `main`. Worker `mint-oauth-exchange` đã xóa cùng Builds (8/12/2026). KV `mint-yoga-data` và R2 `mint-yoga-media` giữ. Secret trên `mint-yoga-coffee`: `GEMINI_API_KEY_MINTYOGACOFFEE`, `GEMINI_API_KEY_LSTHUYTIEN` (xoay), `GITHUB_CLIENT_SECRET`.

**Dọn nhánh remote thừa** (giữ `main` + `preview`):

```bash
bash scripts/cleanup-remote-branches.sh --dry-run   # xem trước
bash scripts/cleanup-remote-branches.sh --execute  # xóa trên origin
```

Tùy chọn giữ thêm: `KEEP_BRANCHES=ten-nhanh bash scripts/cleanup-remote-branches.sh --dry-run`

**Local:** sau khi dọn remote: `git fetch origin --prune`; xóa nhánh local cũ: `git branch | grep -E '^  cursor/' | xargs -r git branch -D` (Linux).

## Cloudflare MCP (agent ↔ tài khoản)

- **Repo:** `.cursor/mcp.json` — MCP `cloudflare` → `https://mcp.cloudflare.com/mcp` (OAuth trên Cursor lần đầu dùng tool).
- **Quy ước:** code vẫn trên Git (`preview`); **chỉ** gọi MCP/API Cloudflare khi user yêu cầu rõ (xem build, KV, tạo tài nguyên…). Rule: `.cursor/rules/cloudflare-agent.mdc`.
- **Ví dụ hữu ích:** đối chiếu **KV production** với API live (vd. `site/appearance.json` vs `GET …/api/site/appearance`) và **thời điểm deploy** Worker — không cần `wrangler login` trên máy agent.
- **Skills (local, không commit):** `npx -y skills add cloudflare/skills --skill '*' --yes` → `.agents/` (gitignore).

## Module map

- `docs/site-template.md` — **template duy nhất**: **Quy tắc 0–3**; Phần 0 kiến trúc GH/CF; A–G; **Quy tắc 1. Overlay-scrim-lock**; **Phần D1.1** list↔form sửa admin. Helper `js/pointer-activate.js`, `js/page-scroll-lock.js`, `js/d0-cluster.js`, `js/window-stack.js`, `js/admin-edit-in-overlay.js`. Layout 3 case Mint: `.cursor/rules/responsive.mdc`.
- `index.html` — toàn bộ nội dung
- `css/styles.css` — giao diện
- `js/site-appearance.js` — KV giao diện hero/header (`MintSiteAppearance`)
- `js/hero-image.js` — hero theo hướng: ngang `hero-landscape`, dọc/vuông `hero-portrait`, cạnh dài ≤2048. Thiếu file hướng đó thì `img/hero.jpg`. Không đọc `site/hero.webp`. Nút Ảnh ngang chỉ nhận rộng > cao; Ảnh dọc chỉ rộng ≤ cao. GIF động giữ nếu còn trong trần.
- `js/image-encode.js` — ảnh tĩnh → WebP (Safari: JPEG, đuôi `.jpg`). GIF động (ảnh hoạt động ≤1024, bài viết ≤900) giữ `.gif`; vượt trần báo «Ảnh .gif vượt {cạnh dài} px». Hero và nền thư giữ GIF động. Portrait thư vẫn một khung. Upload: `putMediaBytes` (nhị phân, thử lại 3 lần khi rớt mạng/5xx; Worker cũ trả 400 thì gửi lại JSON base64). Hero, giới thiệu, bài viết: nén 1 ảnh lúc chọn, lớp phủ busy chỉ dòng «Đang xử lý ảnh…». Ảnh hoạt động nén trong bước Chuẩn bị. Ảnh cũ trên CF không nén lại.
- `js/admin-pure.js` — hàm thuần dùng chung admin (UMD: `window.MintAdminPure` + `module.exports` cho test Node): `stripOneTrailingNewline`, `isJpegBytes` (nhận JPEG theo byte đầu FF D8 FF, không theo đuôi), `exifDateFromJpeg` (kiểm biên từng lần đọc, EXIF hỏng → `null`, không ném lỗi), `photoYearFor`, `vietnamYearOf`, `formatVnDate` (ISO → DD/MM/YYYY giờ VN), `maintenanceSummaryLines` (tóm tắt kết quả bảo trì tiếng Việt). Nạp trước `js/admin.js`. _(Chỉnh bởi Grok Bot (Coder) — 14/12/2026 15:39, GMT+7)_
- `js/main.js` — menu, lịch/tin/bài/ảnh/thư qua `MintDataApi` (KV/R2)
- **Bảo trì (chạy tay):** không còn tự chạy sau login. Admin chọn menu **Bảo trì** (ngay sau Xuất bản). Chỉ bảo trì **bản Khách**, và chỉ khi không còn khoá `draft/` nào; còn nháp thì hỏi «Bỏ bản nháp và tiến hành bảo trì» (xác nhận lần 2) hoặc «Hủy, không bảo trì». Client: `js/maintenance-ui.js`. Worker: `workers/site/maintenance.mjs` (status / bỏ nháp / chạy), quy tắc thuần ở `workers/site/maintenance-plan.mjs`. Chi tiết: mục «Bảo trì chạy tay» bên dưới. _(Chỉnh bởi Grok Bot (Coder) — 14/12/2026 15:39, GMT+7)_
- `js/bot.js` — Mint bot UI. Lời chào code đúng 1 lần («Em là bot của Mint») lúc tải trang. Khách → `POST /api/chat/message` (lưu phiên + `session_id` sessionStorage). **Đã login admin** (`linhhvd`, `lsthuytien`): ô band chat **khóa**; không gửi từ band (tránh `admin_test`). Lịch client chỉ khi AI lỗi.
- `js/chat-admin-ui.js` — Admin OAuth: menu **Lịch sử chat** (sau Bảo trì); nhãn band **Xem lịch sử chat của Mint bot** mở cùng overlay read-only. Deep link: `#contact?chat_session=<id>`. Khác **Quản lý bot** (chỉ `adminBotLogin`).
- `workers/site/` — Worker: trang + `/exchange` + `/bot` + `/api/*`. Mô hình KV `bot/model` (mặc định `gemini-3.1-flash-lite`) và `bot/model2` (chưa lưu = `gemini-3.5-flash-lite`; để trống = không model 2). TPM/RPM xoay key; model rớt thì sang model 2. Cả hai đều lỗi thì câu sập nguồn. Chữ model trả về thì giữ nguyên. Đầu vào tối đa 100.000 token. Hướng dẫn, lịch, full thông báo, tiêu đề bài, và nội dung bài đang đọc luôn giữ. Chạm trần thì bỏ khoảng nửa chat cũ. Không trần đầu ra. Knowledge: KV `bot/prompt` + `schedule/csv` + `news/json` + tiêu đề bài hiện (không ẩn); nội dung một bài khi model trả `READ_ESSAY:<id>` hoặc câu hỏi khớp tiêu đề. Chỉ bản Khách, không nháp. Không sửa KV `bot/prompt`. `/bot` giới hạn khoảng 18 lượt/phút/IP. `dbg=1` không trả note. README deploy + `wrangler secret`.
- `img/logo-white.png` — logo trắng trên header khi đầu trang. `img/logo-teal.png` — logo `#0D9488` khi header cuộn/thu gọn và ở footer. `img/logo-mint.png` giữ trong repo.
- **Icon Mint bot (liên lạc + chat):** `img/mint_namaste_transparent.webp` / `.gif` (namaste / chào, động) và `img/mint_typing_transparent.webp` / `.gif` (gõ bàn phím, động), 480×480 nền trong suốt. `img/mint_bow_transparent.*` giữ repo, không dùng UI. `js/bot.js`: GIF namaste ngay; probe **`ImageDecoder`** trên WebP namaste (`tracks.ready`, `frameCount` / `animated`, decode khung ≥2) → `.webp` hoặc `.gif`. `prefers-reduced-motion` → poster khung đầu. Pose đổi `src` ngay. Rảnh / mở chat / sau trả lời: namaste; chờ `/bot`: gõ phím. Cỡ `--bot-size` / `--icon`. `img/mint-bot.png` (+ blink/leaf) giữ repo, không dùng UI.
- `img/favicon.png` — icon tab

## Quyết định

- **Đồng bộ toàn trang:** UI/hành vi tương tự → dùng cùng quy luật (pad, overlay, nút, band, scroll…). Agent **hỏi user trước** khi làm nếu phát hiện pattern đã có / có thể reuse (xem `.cursor/rules/consistency.mdc`).
- **Đóng popup:** không khóa cuộn, không nuốt quẹt/lăn. Cha nhớ `scrollTop` lúc mở; đóng thì phục hồi `scrollTop` rồi gỡ overlay và scrim. Con không nhớ. X: không tải lại. Lưu/Xóa thành công: tải lại section dưới busy, phục hồi `scrollTop`, đóng overlay cha, tắt busy. Thất bại: chỉ tắt busy. Không F5. Giao diện hero (không ảnh) vẫn đếm 3s, rồi đóng cha, rồi tắt busy.
- **Zoom overlay ảnh:** ảnh, GIF động và video (không ô năm / file thiếu). Pinch, nút +/−, Ctrl+lăn chuột. Lăn trần không zoom. Sàn = fit (contain), trần = 300% file (fit đã > 300% thì không phóng thêm). Số % là pixel file hoặc pixel video (fit ≠ 100%), dạng `1 / 10 (59%)`, luôn hiện kể cả khi fit. Double click / double tap về fit. Không fit thì kéo trong ô; đang fit thì vuốt đổi ảnh. Video mở là phát tắt tiếng, lặp; chạm một lần dừng/phát, chạm đúp chỉ về fit. Đổi ảnh, đóng, xoay cửa sổ → về fit. Overlay bài viết không zoom. Rail và card GIF hiện khung đầu.
- **Nút Hủy admin:** overlay quản lý không có Hủy (đóng bằng X). Foot form sửa thông báo và sửa bài viết giữ Hủy.
- **Resize / xoay:** nhớ section đang xem (spy dưới header); sau khi đổi **bề ngang** hoặc orientation → `scrollPageToSection(..., "auto")` lại (đỉnh sát header). Đổi cao alone (thanh URL / bàn phím) không neo lại. Popup đang mở (scroll lock) → bỏ qua.
- **Admin = guest (parity):** UI/action giống nhau trừ danh sách “admin có thêm”. Hiện: (1) viền trang đỏ 2px; (2) **Quản lý ảnh** (thêm nhiều ảnh một lần, cạnh dài ≤1024; GIF động giữ `.gif`, MP4 và MOV ≤10MB (MOV giữ nguyên)); (3) **Quản lý thông báo**; (4) **Quản lý lịch học**; (5) **Quản lý giới thiệu** (radio Về chúng tôi/Thông điệp; checkbox Ảnh nền + Portrait; Chọn ảnh dọc, nền ≤1024 (GIF động giữ), portrait ≤521 một khung; **Màu chữ** Đen/Trắng/Xanh như slogan hero, lưu `ink` trong `intro/media.json`; **Viền ảnh portrait** Viền / Không viền / Mờ, lưu `edge`; chữ radio Viền và Đen/Trắng/Xanh cùng kiểu Về chúng tôi; Viền lấy đúng màu chữ (trắng kem / đen / xanh); tick bật mà không có file thì bỏ tick; chưa tick và chưa có file thì nhấn tick mở chọn ảnh, chọn xong mới tick; bỏ tick khi đã có file thì ẩn, tick lại dùng file cũ; đổi ảnh bằng Chọn ảnh. Trang chỉ hiện `letter-bg.webp` và `portrait.webp`. Thiếu file hoặc lỗi tải = như không tick; nền xanh ở CSS); (6) **Quản lý bài viết** (thêm / sửa / xóa; **Thêm ảnh** = 1 ảnh / lần / khối, cạnh dài ≤**900px**, ảnh tĩnh **WebP** q 0.82 (Safari `.jpg`); GIF động ≤900 giữ `.gif`); (7) **Ảnh nền** — nút **Ảnh ngang** / **Ảnh dọc** cùng cỡ (ngang chỉ nhận rộng > cao, dọc chỉ nhận rộng ≤ cao; `PUT /api/media/hero/landscape|portrait`; thiếu thì GET `/api/media/hero`); (8) **Quản lý bot** (ô Mô hình 1 `GET/PUT /api/bot/model` → KV `bot/model`; ô Mô hình 2 `GET/PUT /api/bot/model2` → KV `bot/model2`; nội dung hướng dẫn `GET/PUT /api/bot/prompt` → KV `bot/prompt`). User chỉnh **không** nói “chỉ admin” → áp dụng chung. Viền đỏ **không** đè overlay/nút chung (z dưới `--overlay-shell-z`). Rule: `.cursor/rules/admin-guest-parity.mdc`.
- **Màu CSS:** biến trong `:root` — `--rose` (đỏ đậm: viền admin, nút nguy hiểm/Quản lý ảnh), `--rose-muted` (đỏ mờ: Login/Logout, chữ lỗi), `--rose-soft` (nền đỏ nhạt nếu cần). Teal/clay/ink giữ `--teal` / `--clay` / `--ink`. Thanh cuộn mọi ô = `scrollbar-width: thin`. Trang (`html`) = `--scrollbar-page` mint. Ô con: `--scrollbar-on-light` xám trên nền sáng, `--scrollbar-on-dark` trắng kem trên nền tối; không đổi overflow. Login → `Login`; đã login → `Logout` (không kèm tên admin).
- Không bịa bài viết. Chỉ đưa chữ đã đọc được trên site cũ. Ba bài dạng ảnh (Drishti, lời tri ân, liên kết cơ thể) chưa đưa lên trang.
- **Markdown (view):** `appendMarkdownBody` — **GFM** (marked) + `breaks` + DOMPurify; màu `{xanh}`…`{mo}`. **Tiêu đề** tin/bài = ô riêng; trong **nội dung**, `#` / `##` / `###`… render heading GFM như thường. Admin: text thuần; tiêu đề tin/bài + ô lịch = một dòng.
- **Tiêu đề tin / bài:** quy tắc chung Phần G (`docs/site-template.md`) — mốc **90**; không `maxlength`; «Dư N» = lố (ẩn N=0; đỏ N>0); Lưu lố → chặn. Card view: title ≤ 2 dòng + `…`. Bản cũ: admin tự rút ngắn rồi Lưu lại.
- **Ngày edit (d/m/y):** mọi ô ngày (tin: đăng + hết hạn; bài: đăng) — sai format → `alert("Ngày không hợp lệ.")`; hết hạn ≤ đăng → `alert("Ngày hết hạn phải sau ngày đăng")`.
- **Thông báo:** `data/thông báo/thông báo.json` = `{ nextId, items }` (mảng **mới→cũ**, không sort lại; id số tăng mãi qua `nextId`, xóa khỏi JSON không tái dùng). Mỗi tin bắt buộc `{ id, title, date, expires, body }` + `color?` (`G`|`P`|`O` = sự kiện; không = kem/thường). `expires > date` (d/m/y). Card + popup theo màu tin; còn hạn giữ màu bình thường (kể cả tin cũ hơn); hết hạn = nền màu gốc mờ + chữ xám (vẫn trong list). Lead = mới nhất + đúng màu. Hiện 3 tin mới nhất; tin cũ chưa vào cửa sổ cho đến khi nhấn. Chữ “Xem thông báo cũ hơn…” / “Ẩn bớt thông báo…” **ngoài** band. Hẹp: 1 cột, tối đa 1 card mở; load 3 card; xem cũ / thu gọn như trước. TB+rộng: lead trái luôn mở (min ≈ 4.5 card đóng) + cửa sổ phải bám lead; tối đa 1 card phải mở. Lead **không** viền mint.
- Bài viết: UI xếp **mới→cũ theo ngày đăng** (`meta.date` / cột ngày CSV; cùng ngày → id lớn trước). CF `essays/_index.json` + meta; fallback `_list.csv` `title;ngày;file;file;…`. Card: tiêu đề tối đa **2 dòng** rồi `…`; ảnh đầu (webp/jpg…) + text đầu (cắt); chỉ mp4 → thumb logo xám; **card vuông** (cao = rộng cột); có media thì ngang ảnh/text **75/25** (trên/dưới), đứng **50/50** (trái/phải), ảnh `cover` (crop một chiều); nền cùng band (`--bg-deep`), chỉ viền trên, **góc vuông** (card + thumb trong card); TB+rộng cột không ngăn (chỉ khoảng thở). Overlay hẹp: file theo thứ tự CSV; TB+rộng: trái txt, phải ảnh/video, khe giữa hai cột `var(--window-pad)` (`1ch`); khoảng hở đứng giữa các phần trong mỗi cột đều nhau (`gap`). Thiếu file: `<not found>` / `<img not found>` / `<mp4 not found>`. Lưới **w 18→25rem** (viewport 390→1920); **card vuông**; gap ngang 1→2ch, dọc 2ch; cột n|n+1 (n≤2: >80% w); thumb ảnh w 8→14rem, gap 1px, ngưỡng 50%: band **20+⅓ hàng** + cuộn; gap dọc 2ch; lazy thumb **±1 hàng**; không “Xem thêm”.
- Lịch học lấy từ `data/lịch học/lịch học.csv`. Chỉ Ms. Thủy Tiên. Không ghi Yoga 1 hay Yoga 2. Mint bot chỉ dùng `data/prompt min bot.txt` và CSV lịch, không đọc Google Sheet. Hẹp + trung bình: xếp từng ngày. Rộng: bảng tuần như hiện tại. Hàng cuối không có viền dưới (mọi cỡ). Ô ca hiện «Nghỉ» (`td.off` + `span.off__label`): chữ mờ, nền xám nhạt `#e4e2dc` chỉ quanh chữ, mọi cỡ, guest và admin cùng lịch.
- **Lịch học — format cố định** (branch `coder/schedule-popup-simplify`): CSV giữ 6 cột ngày (Thứ hai … Thứ sáu, **Thứ bảy & CN gộp 1 cột** — user chốt giữ gộp), 2 ca **Sáng** / **Chiều**, 2 dòng giờ **Lớp sáng** / **Lớp chiều**. Popup admin (`js/admin.js` `renderScheduleEditor`) **chỉ** sửa: (a) ô từng ngày theo ca = ô CSV hàng ca × cột ngày (`data-schedule-cell-row` / `data-schedule-cell-col`; trống → `off`; admin tự gõ, không datalist); (b) giờ = cột 2 của dòng `Lớp sáng` / `Lớp chiều` (`data-schedule-time="morning|evening"`, `SCHEDULE_TIME_NOTES`; data thiếu dòng → tự thêm). Tên cột, tên ca, ghi chú khác **không** sửa được, giữ nguyên khi lưu. Không còn thêm/xóa ca, ghi chú, sửa cột, nút Tải lại. **Lưu** tắt mặc định, chỉ bật khi dirty (so snapshot `scheduleBaseline`; sửa về như cũ → tắt lại; lưu xong → tắt). **X** / Escape khi dirty → `confirm` native (không nút Hủy trên overlay quản lý) (chuẩn Phần D / `MintWindowStack`). Lưu dùng `persistScheduleData` cũ (commit CSV + poll Pages); khi lưu, 2 dòng giờ ghi thành 2 dòng CSV riêng (`Lớp sáng,…,,,,,` / `Lớp chiều,…,,,,,`) — trang hiển thị y như cũ. _(Chỉnh bởi Grok Bot (Coder) — 25/11/2026 11:06, GMT+7; code commit `00b4afc` 10:57)_
- **Lịch CSV nhận diện hàng ca:** theo **nhãn** cố định Sáng/Chiều/Tối (giờ = Lớp sáng/chiều); **giá trị ô tự do** — không đoán theo nội dung ô.
- **Admin thông báo form:** Tiêu đề → Ngày đăng → Ngày hết hạn → Loại 2 cột (trái **Thường** + ô kem; phải **Sự kiện** + ô G/P/O; ô nằm dưới nhãn; tick đen) → Nội dung. Thêm mới: ngày đăng = hôm nay (VN), hết hạn = hôm nay + 30, nội dung sẵn «Nội dung thông báo.». Bài mới: ngày đăng = hôm nay. Lưu thiếu tiêu đề → «Thiếu tiêu đề»; nhiều lỗi gộp một lần. List 3 dòng: tiêu đề; ngày đăng–hết hạn; «Thông báo thường» hoặc «Sự kiện» + ô màu. Thêm = Sửa.
- **Popup tin khi mở trang:** 1 lần / session; tin còn hạn; tối đa **3** mới nhất.
- **Busy progress:** Lưu/Xóa title «Cập nhật trang nháp». Bước chờ tên «Chờ cập nhật». «Hoàn thành» đếm thuận `(1s)` `(2s)` `(3s)`… trong lúc tải lại section (không F5); hết việc thì đóng. Không có việc (bot, hoặc chỉ màu nền): đếm tới `(3s)` rồi đóng. Rồi phục hồi `scrollTop`, đóng overlay cha, tắt busy.
- **Busy:** lớp phủ kín, nền scrim 50%, không nhớ `scrollTop`. X đóng popup, không tải, không đụng `scrollTop` ngoài phục hồi của cha.
- **Menu Home:** mục đầu là **Home** (`#home`, cuộn đầu trang) trên hàng chữ và menu 2 cột. Không còn Về chúng tôi/Thông điệp trên menu. Title `h2` đầu band giới thiệu vẫn theo `_active` (**Về chúng tôi** hoặc **Thông điệp**). Không đọc được active → mặc định Về chúng tôi. Thiếu file txt theo active → `<nội dung not found>`. Form sửa bài: nút **+ Text**, **+ Ảnh**.
- **Quy tắc 0. my-safe:** viewport = viewport gốc trình duyệt; visual = visual viewport trình duyệt. my-safe chỉ suy từ viewport. **Đứng:** my-safe trùng viewport. **Ngang và có tai thỏ:** thụt hai bên theo `env(safe-area-inset-*)`. Trang vẽ trong my-safe; ngoài = `html` **#000**. Header khi neo: ngay dưới cạnh trên visual. Chat là overlay. **Viền admin đỏ 2px** = ranh giới my-safe. `viewport--*` = layout 3 case.
- **Quy tắc 2. Band / pad trang:** header · footer · menu popup · band shell — **pad ngang 0**; **các band sát nhau** (margin 0); **nội dung cách mép trên/dưới band** `2ch` hẹp, `3ch` TB, `4ch` rộng (`--band-pad-y`); **không** pad safe lồng. Band mặc định **trong suốt**. **Nền page:** kem `#f3efe6` (`--bg`). **Ngoại lệ band:** `#home` / `section--hero` (ảnh); `#schedule` và `#articles` kem đậm `--bg-deep` (`#e7e1d4`); `#contact` / `section--contact` (`#143833`). Menu có **Home** về `#home`.
- **Quy tắc 4. Pad `.wrap`:** (`.section > .wrap`, …) — **`padding: 0 1ch`**; trên/dưới **0**.
- **Quy tắc 5. Con `.wrap`:** pad mép wrap mặc định **0**; layout full ngang, dọc khít trừ margin/pad từng con; `#…-admin` mount kể cả rỗng. **Cháu** `.admin-bar`: guest `display:none`; login → viền đỏ `2px`, pad `0`, một nút đỏ phải `Admin-<login>`. Header/footer `.wrap` không thuộc band — lề `rem` như site.
- **Quy tắc 6. Cửa sổ mẫu:** overlay guest bài/ảnh + admin + chat + `.mint-d0-scrim` **phủ full my-safe** (`inset:0`; `notch-lr-safe` → `safe-left`/`safe-right`, không `--window-inset`). Pad trong `--window-pad` / `admin-overlay__*`. **Ngoại lệ:** menu, popup thông báo, busy admin. Chat thêm: header dính cạnh trên my-safe; ô nhập dính đáy visual; history kẹp giữa header và ô nhập. Không dải đệm. 
- **Đặt tên DOM (English):** band `id` `#intro`, `#schedule`, `#notices`, `#articles`, `#contact`, `#main-content`; block BEM theo `id`; admin shell `admin-overlay`. Chi tiết → `docs/site-template.md` (Quy tắc 4–6).
- **Quy tắc 3. Ba case màn:** bề ngang my-safe — **hẹp ≤499px**, **TB 500–900px**, **rộng ≥901px**. Header/footer **cùng cỡ** mọi case; menu hẹp+TB = nút, rộng = hàng chữ. Layout từng section: `responsive.mdc`. CSS/JS: `BP_NARROW_MAX_PX` 499, `BP_TB_MAX_PX` 900, `BP_WIDE_MIN_PX` 901. Chỉnh UI không nói case → hỏi user.
- **Cửa sổ (popup):** **Quy tắc 1** (scrim, nhớ `scrollTop` ở cha) + **Quy tắc 6** (cỡ inset + chrome trong). Chi tiết Phần D + ngoại lệ: `docs/site-template.md`.
- **Busy progress admin:** không còn «Kiểm tra». Quy tắc chờ: ghi R2 xong thì tải lại, không chờ. Ghi KV thì «Chờ cập nhật» tới khi GET nháp khớp đúng nội dung vừa lưu (không chỉ HTTP 200). Ảnh hoạt động: Chuẩn bị → Chuyển → Hoàn thành. Tin, lịch, bot: Chuẩn bị → Chuyển → Chờ → Hoàn thành. Giới thiệu và màu hero: Chuyển → Chờ → Hoàn thành. Bài viết và ảnh hero đã nén: Chuyển → Hoàn thành. Hero chưa nén thì thêm Chuẩn bị; vừa ảnh vừa màu thì thêm Chờ. Hoàn thành đếm thuận tới khi tải section xong; bot và chỉ màu nền tới `(3s)` rồi đóng. Không F5. Dots trên bước đang chạy, trừ Hoàn thành.
- **Popup Quản lý lịch — lưới ngày:** min bề rộng thẻ ngày ≈ hẹp − 5ch (`calc(499px - 7ch - 0.15rem)`); số cột = bao nhiêu min vừa, **tối đa 3** (không 4/5/6); phần thừa chia đều (`1fr`) để fit đủ ngang popup; đổi rộng popup → tính lại. Form không trần `max-width`.
- **Ca «Tối» → «Chiều»** (đồng bộ với Lớp chiều): đã đổi trong `data/lịch học/lịch học.csv` (giữ CRLF) và bảng lịch trong `data/prompt min bot.txt`. Tương thích data cũ: hàng ca tên `Tối` tự hiển thị `Chiều` — `normalizeScheduleClassLabel` (`js/admin.js`, lần Lưu sau ghi `Chiều`) và `scheduleClassLabel` (`js/main.js`, trang public). Mặc định `emptyScheduleData` cũng dùng `Chiều`. _(Chỉnh bởi Grok Bot (Coder) — 25/11/2026 11:06, GMT+7; code commit `f1d2d2d` 11:03)_
- Giao diện **ba** case (Quy tắc 3): hẹp ≤499px, TB 500–900px, rộng ≥901px. **Lớp chứa band** (Quy tắc 4): `.wrap` **1ch** trái/phải; con wrap (Quy tắc 5). **Header/footer `.wrap`:** logo–slogan–kích thước giống nhau. **Menu** = Phần E + Quy tắc 2: hẹp+TB nút + panel dưới header (shell pad ngang 0) + scrim chặn tap + 2 cột + nowrap/`…`; rộng hàng chữ; menu ≠ cửa sổ D (không gồm hero). **Lớp phủ cửa sổ** (`--overlay-shell-z`) che cả nút Menu. Khi chỉnh UI chưa nói rõ 3 case → hỏi lại. Cuộn tới section (mọi màn): đỉnh band sát header trắng, không lộ phần trước; `#contact` cuộn cuối trang. Root `html` font-size 115% — chữ toàn trang ≈ +15% so với mặc định trình duyệt.
- Popup từ `_list.csv` khi còn `;ngày hết hạn` và còn hạn (sau 5s, tối đa 3 mới nhất): không `;màu` → kicker “Thông báo”, nền kem như card tin; có `;G|P|O` → kicker “Sự kiện”, xanh mint (gradient mint đậm) / tím / cam (gradient về đen) + chiếu sáng. Scrim chuẩn `var(--window-scrim)` 0.5. Chỉ đóng bằng nút X. Title và body popup/cố định rem (title `1.4rem`, body `1rem`), không nhảy theo viewport. Ngày đăng tin/bài card và overlay: `0.7rem`. Cascade: đáy ngang, card trên thấp hơn (bước 0.5rem). Kicker “Thông báo/Sự kiện” luôn góc trên trái; chỉ title/date/body căn giữa dọc khi không tràn. Card tin + popup hiện “Ngày đăng d/m/y” (nghiêng, nhỏ, canh phải); không hiện ngày hết hạn. Card tin mới nhất hiện “Mới nhất” canh phải. Card bài và overlay bài: ngày đăng canh phải. Overlay bài: header lưới 2 cột; trái title luôn cao 2 dòng, cùng họ chữ và cỡ với title popup thông báo; phải hàng nút A tròn (cùng đường kính X) và X, dưới là ngày đăng canh phải. File thiếu: `<not found>` / `<img not found>` (nghiêng, nhỏ, mờ).
- Về chúng tôi: thư cô Thủy Tiên, video, rồi card ảnh hoạt động. Hẹp+TB một cột; rộng hai cột (trái thư; phải video + card ảnh). Video/ảnh cao cố định rem (+¼). Hẹp: thư 30rem, cuộn trong panel; cột thư/video/rail không trần cao (không thanh cuộn cả cột). TB: thư và cột cao đủ nội dung. Rộng: thư cao đủ nội dung + **min-height** = video + gap + 1 card (≈38.5rem; cột media = thư → rail ≥ 1 card; video 17.5rem, ảnh 20rem). Chân dung `intro/portrait.webp`; panel thư theo `_active.txt` → `về chúng tôi.txt` hoặc `thông điệp.txt`. Chân dung góc phải trên thư, chữ wrap trái/dưới (mọi màn). Chữ cách viền trái/phải và mép trái chân dung: **1ch** hẹp, **2ch** TB+rộng. Cách mép dưới chân dung: **1ch** hẹp, **1.5ch** TB+rộng. Cách viền trên/dưới ô thư: **3ch** mọi màn. Portrait bật: không nét viền, mép mờ bằng mask CSS (gradient 20px), góc vuông; chữ không đè dải mờ. Ô thư (kèm ảnh nền giới thiệu) và video góc vuông. Ảnh/video theo năm trong `data/ảnh hoạt động/{năm}/` (jpg/png/gif/webp/mp4/mov; admin upload `0001.webp`…; không để trong `img/`). Root years + media trong năm: **UI sort mới→cũ** (năm số lớn trước; id file lớn trước) — R2/list lệch thứ tự vẫn chuẩn. Overlay: mới hơn ← / cũ hơn →. Mỗi năm một card (phẳng: nền trong suốt, chỉ viền trên, không bo góc). Overlay ảnh: `fixed; inset:0` + pad `env(safe)` **chỉ cạnh ngắn** (CSS class đứng/ngang) — không JS px size (tránh lệch hit Chrome≠Edge). Nền `--paper`; backdrop `--bg-deep`. Chi tiết: `docs/site-template.md`. tên năm góc trái trên (như badge card). Hẹp+TB: rail cao theo số năm, trần 3 card; cuộn khi > 3 năm. **Rộng:** cột media cao = ô thư (đáy ngang nhau); rail max = phần còn lại dưới video (không trần 3 card), thừa cuộn. Lưới thumb **w 8→14rem** (viewport), vuông, ảnh **cover** fill ô; cột **n|n+1** (50%×w); gap **1px**; lazy hẹp **±3 hàng**, TB+rộng **±1 hàng** (rail). Hở đứng giữa card = 0; hết mép trình duyệt tự nối trang (không JS scroll-chain). Thumb random đổi 15s chỉ card đang trong viewport, URL không cache-bust (video trên card = logo xám mờ nhỏ + nút play, không frame video); bấm card mở overlay năm đó (ảnh/mp4/webp; đứng/ngang theo cao/rộng cửa sổ; popup không logo — CSS slide như trước khi thử logo popup). Overlay: timeline đủ, DOM lazy đang xem ±3; một ảnh giữa ô (không lộ ảnh lân cận); cũ hơn ngang=phải / đứng=dưới; contain fit cạnh lớn, pad mỏng; mũi tên mới hơn mint đậm, cũ hơn xám mờ (ẩn khi hết đầu/cuối hướng); đứng vuốt dọc / ngang vuốt ngang, kéo theo tay; hết năm ô chữ năm, vuốt thêm sang năm (list mới→cũ; bỏ qua năm không mở). Lỗi list (đồng bộ `<>` như tin/bài): không list năm → không card, rail cao 0; năm không folder → card `<folder not found>` không mở; list file rỗng → `<empty>` không mở; có tên file → thumb/popup file OK hoặc `<tên.ext not found>`. Bấm ô thumb missing, lỗi load hoặc not found không mở overlay.
- **Title «Hoạt động» cho rail ảnh** (branch unpublished-version): thêm div.photo-rail-head > h2#photo-rail-title «Hoạt động» trong .intro__media-col, giữa .intro__video và mount #photo-admin → thứ tự video → title → band admin ảnh → rail, giống title → admin band → nội dung của các band khác. h2 dùng chung kiểu .section h2 (Fraunces, weight 560, màu, letter-spacing, line-height 1); chỉ nhỏ hơn: font-size clamp(1.6rem, 2.9vw, 2.45rem) ≈ 72–73% title band (clamp(2.2rem, 4vw, 3.4rem)): 29.44px so với 40.48px ở 390/820, 41.76px so với 57.6px ở 1440. Khoảng cách dưới title = 2rem như .__head các band (.photo-rail-head margin-bottom calc(2rem - var(--intro-media-gap)), cột media có gap 1rem). #photo-admin rỗng hoặc bar guest → display:none để không nhân đôi gap; khi band admin hiện, #photo-admin margin-bottom calc(-1 * var(--intro-media-gap)) để dưới band tới rail chỉ còn 0.65rem như các band khác. js/admin.js không đổi (vẫn chèn .admin-bar.photo-admin vào #photo-admin). Rail ẩn (không có năm ảnh) → khách không thấy title (:has(#photo-rail[hidden])), admin vẫn thấy title + band. Không thêm mục menu. css/styles.css?v= → rail-title-20261213-1935. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 19:45, GMT+7)_
- Mục liên lạc: 6 nút tròn, bot giữa, chữ “Chat với Mint bot” dưới bot, hở chân icon 6px. Band xanh giữ cao thu, không `fixed`. Bấm bot mở chat (scrim 50% qua D0, không khóa cuộn; ba lớp fixed — header / history / ô nhập, không lớp cha nền). ~~Nền tạm: header cam `#f0a04b`, history tím `#c4a0e8`, ô nhập vàng `#f2d15b`.~~ Nền chat nay là kem đậm `--bg-deep` (xem mục «Chat — bản hoàn chỉnh» bên dưới). _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 17:39, GMT+7)_ Ba phần fixed: header bot + nút đóng, cạnh trên dính cạnh trên my-safe; ô nhập cạnh dưới dính đáy visual, cao theo nội dung, tối thiểu một dòng; history kẹp giữa cạnh dưới header và cạnh trên ô nhập. Chỉ lắng nghe visual, không ngưỡng px, không dải đệm. Ô nhập về một dòng khi trống; nút gửi xanh, phải, giữa dọc; lịch sử cuộn trong, không nối cuộn; bubble rộng 95%, không giới hạn dòng (bot trái, khách phải), 6 nút ẩn. Thu: phục hồi `scrollTop`, đóng overlay và ô nhập, bot bay về một nhịp. Dải Safari trên bàn phím được chấp nhận. Bubble chờ sau 1s.
- **Chat — thứ tự lớp (z theo D0):** lớp nền mờ D0 (`.mint-d0-scrim[data-d0-scrim="mint-chat"]`, 50%) là lớp **dưới cùng** của chat, chặn click/tap xuyên xuống trang. Bên trên là `#chat-d0-anchor` (panel D0 trong suốt, `pointer-events: none`, z = scrim + 1), rồi history `#mint-bot-log`, header `.chat-head`, ô nhập `#mint-bot-form`, trên cùng là mặt bot dock `.contact__mid.is-docked`. Lỗi cũ: z của ba lớp chat cố định trong CSS (history 90001, header 90002, ô nhập 90003) trong khi scrim D0 lần mở đầu là 90002 (và tăng mỗi lần mở vì `layer` trong `js/d0-cluster.js` không giảm), nên scrim đè lên history/header; chạm history trúng scrim → chat đóng. Sửa: `openChat` (`js/bot.js`) gọi `liftChatAboveScrim()` sau khi mở D0 — đọc z thật của scrim chat rồi đặt inline z: history = scrim + 2, header = scrim + 3, ô nhập = scrim + 4, mặt bot dock = scrim + 5. `hideOverlay` gọi `resetChatLayerZ()` để xoá z inline khi đóng. Mặc định CSS nâng lên: history `--overlay-shell-z` + 4, header + 5, ô nhập + 6 (đủ trên scrim + anchor ở lần mở đầu). Màu tạm cam/tím/vàng giữ nguyên. Kiểm tra headless Chrome (puppeteer-core) 390 / 820 / 1440 px: `elementFromPoint` trên history/header/ô nhập trả về đúng lớp chat, chạm history không đóng chat, nút đóng vẫn đóng, sự kiện pointerup trên scrim vẫn đóng; đúng cả ở lần mở thứ 3 và khi mở chồng lên một cửa sổ D0 khác. Chưa thử trên máy thật / iPhone. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 12:24, GMT+7)_
- **Chat — ô nhập trên iPhone khi mở lại bàn phím:** triệu chứng (iPhone Safari, preview Pages, commit `6166ade`): mở chat đúng; tắt bàn phím đúng; chạm ô nhập lần nữa → bàn phím hiện nhưng không thấy ô vàng (header cam trên cùng, history tím tới ~56% màn, dải màu nền trang, rồi bàn phím). Có từ trước `6166ade` (commit đó chỉ đổi z-index; logic đặt vị trí giữ nguyên từ `cb42185`). **Nguyên nhân khả dĩ nhất (chưa tái hiện được trên máy thật):** header và history neo bằng `top`, còn ô nhập là lớp duy nhất neo bằng `bottom` (`pinFixedBottom`) — tức phụ thuộc cạnh dưới của layout viewport, mà iOS đổi (kéo / co theo bàn phím) lệch nhịp với `visualViewport`. Số đo đúng ở một nhịp, cạnh dưới đổi sau đó và không có sự kiện nào bắn lại → history vẫn kết thúc đúng chỗ (tính từ top) còn ô vàng bị đẩy xuống dưới bàn phím. Thêm: không ai nghe `scroll` của cửa sổ, và dãy nudge dừng ở 900ms. **Sửa (`js/bot.js`):** (1) ô nhập neo bằng `top` = đáy visual − cao ô (`pinFixedTop`), cả ba lớp cùng neo top; (2) ~~header theo cạnh trên visual (`visualViewport.offsetTop`)~~ — **đã bỏ**, xem mục «Chat — quy tắc vị trí ba lớp» bên dưới; (3) `settleChat()` quét mỗi khung hình sau focus/blur/resize/scroll (tối thiểu 1,4–2s, kéo dài thêm 400ms mỗi lần số đo đổi hoặc đáy ô nhập lệch đáy visual); (4) lắng nghe thêm `scroll` + `resize` của window; (5) `watchChat()` soát mỗi 300ms khi chat mở (lưới an toàn khi iOS không bắn sự kiện), tắt khi đóng; (6) `?chatdebug=1` bật bảng số đo nhỏ giữa màn hình (visualViewport top/height/scale, innerHeight, scrollY, rect header/history/ô nhập) để chụp màn hình khi còn lỗi. Kiểm tra headless Chrome 390×844 với `visualViewport` giả (resize / pan / đổi cao không sự kiện / sự kiện trễ / textarea 3 dòng): đáy ô nhập = đáy visual, history lấp giữa (lúc đó header được kiểm theo đỉnh visual — tiêu chí này sai so với quy tắc của user, đã kiểm lại theo my-safe); bản cũ trượt ở các ca pan và không sự kiện. Chưa kiểm tra được trên iPhone thật — cần chạy lại đúng kịch bản (xem TODO). _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 12:48, GMT+7)_
- **Chat — quy tắc vị trí ba lớp (user chốt):** header cam **dính cạnh trên my-safe** như trước, **không** theo `visualViewport.offsetTop`. Ô nhập vàng: **cạnh dưới luôn bằng cạnh dưới visual viewport**, nên bàn phím ẩn/hiện làm cạnh dưới visual nhảy lên/xuống thì kéo vàng lên/xuống theo. History tím **kẹp giữa** đáy header cam và đỉnh ô nhập vàng; chiều cao tím thay đổi theo. Code (`js/bot.js` `placeChat`): header `pinFixedTop(head, safeTop)` (my-safe, như `cb42185` / `6166ade`); ô nhập neo bằng `top` = đáy visual − cao ô (cạnh dưới ô = đáy visual); tím: top = đáy header, cao = đỉnh ô nhập − đáy header. Giữ từ `7dddd7f`: `settleChat()` quét mỗi khung hình sau focus/blur/resize/scroll, nghe `scroll` + `resize` của window, `watchChat()` soát 300ms khi chat mở, `?chatdebug=1`. Kiểm tra headless 390×844 với `visualViewport` giả: khi `offsetTop` = 120 / 200 / 60, header vẫn ở đỉnh my-safe (top 0), đáy ô vàng = đáy visual, tím kẹp giữa; các ca còn lại đạt; kiểm tra lớp z ở 390/820/1440 vẫn đạt. Chưa kiểm tra trên iPhone thật. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 12:59, GMT+7)_
- **Chat — ô vàng: cạnh dưới = `visualViewport.height` (bỏ `offsetTop`) (user chốt 13/12 15:07, mọi hệ điều hành):** `visualBottomPx()` (`js/bot.js`) trả `vv.height` (không có vv thì `innerHeight`); ô nhập neo `top` = đáy đó − cao ô, nên cạnh dưới ô vàng = `vv.height`. Header cam vẫn dính cạnh trên my-safe; tím kẹp giữa. **Lý do / bằng chứng iPhone:** focus lần hai, Safari báo `vv.offsetTop` 294 (ổn định, cả khi đọc live) nhưng vẽ phần tử fixed như offset 0; công thức cũ `offsetTop + height` đặt ô vàng ở 668, thấp hơn đáy visual thật 294px nên bị bàn phím che; `height` 374 là đúng. Vẫn chỉ đặt lại theo sự kiện (vv resize/scroll, window resize/scroll, focus/blur, `fitBotInput`), gộp theo một khung hình. Bỏ hẳn Plan A (cuộn giả lập 1px) và Plan B (`?chatlock=1`). Bảng `?chatdebug=1` giữ nguyên, `vBottom` theo công thức mới, vẫn hiện `vv top` để tham khảo. **Rủi ro còn mở:** Android Chrome có thể thực sự kéo phần tử fixed theo visual (offsetTop thật); khi đó cạnh dưới ô vàng = `height` sẽ nằm cao hơn đáy visual. Cần test trên máy Android thật. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 15:09, GMT+7)_ — **đã xác nhận đạt trên iOS** (user, 13/12 17:06: focus lần hai ô vàng sát trên bàn phím). _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 17:11, GMT+7)_
- **Chat — ô vàng cao thêm khi quẹt thanh tự điền (ô nhập trống):** bằng chứng iPhone: `@place vv top 372.0 h 401.0 form 312-401`, ô vàng cao ≈ 89px, ô nhập một dòng ≈ 50px trống, bên dưới ô nhập là một dải vàng thừa; đáy vẫn đúng ở 401. **Nguyên nhân:** `#mint-bot-form` có `padding-bottom: max(0.45rem, var(--safe-bottom))` với `--safe-bottom: env(safe-area-inset-bottom)`. Khi bàn phím mở mà iOS vẫn báo safe-area đáy ≈ 34px (dành cho dải home indicator, lúc này nằm dưới bàn phím), ô vàng cao thêm ≈ 26px: 55.8 + 34 ≈ 89.8px, khớp ảnh. Không liên quan `sizeBotInput`, `scrollHeight` hay `offsetTop`. **Sửa (`js/bot.js` `fitChatFormPad`, gọi trong `placeChat`):** bàn phím mở (layout height − `vv.height` > 100px) → `padding-bottom` inline 0.45rem; bàn phím đóng → bỏ inline, về CSS (giữ safe-area cho home indicator). Vẫn cạnh dưới = `vv.height`, chỉ theo sự kiện, giữ màu tạm. Headless 390×844 với `--safe-bottom` giả 34px: trước sửa ô vàng 89.8px khi bàn phím mở; sau sửa 64px (bằng lúc trống, đệm 8.28px) qua 60 sự kiện vv scroll/resize; gõ 3 dòng vẫn cao lên, xoá thì về 64px; bàn phím đóng lại về 89.8px với đệm 34px. Chưa kiểm tra trên iPhone thật. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 17:11, GMT+7)_ — **đã xác nhận đạt trên iPhone** (user: «ổn luôn»). _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 17:21, GMT+7)_
- **Chat — đệm trên/dưới ô nhập trong ô vàng bằng nhau:** trước đây ô vàng có `padding: 0 2.5% max(0.45rem, safe-area đáy)`, nên ô nhập sát cạnh trên. Nay dùng một biến chung `--chat-form-gap: 0.45rem`: CSS trên = gap, dưới = gap + `env(safe-area-inset-bottom)`. Khi bàn phím mở, `fitChatFormPad` đặt dưới = `var(--chat-form-gap)` (bằng trên); bàn phím đóng thì về CSS. Không có margin trên textarea, `.mint-bot__compose` hay nút gửi gây lệch. Headless 390×844: safe 34px — bàn phím đóng: trên 8.27 / dưới 42.27 (= 8.27 + 34), ô vàng cao 106.3; bàn phím mở: trên 8.27 / dưới 8.27, cao 72.3. Safe 0: mọi trạng thái trên 8.27 / dưới 8.27, cao 72.3. Đáy ô vàng vẫn = `vv.height`. Giữ cạnh dưới = `vv.height`, chỉ theo sự kiện, màu tạm. Chưa kiểm tra trên iPhone thật. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 17:21, GMT+7)_
- **Chat — bản hoàn chỉnh (user chốt 13/12 17:37):** bố cục chat đã chốt: header dính cạnh trên my-safe, cạnh dưới ô nhập = `visualViewport.height` (bỏ `offsetTop`), đệm trên/dưới ô nhập bằng nhau, bàn phím mở không cộng safe-area đáy, ba lớp nằm trên scrim D0 (z theo D0), chỉ đặt lại theo sự kiện. **Màu:** bỏ màu tạm cam `#f0a04b` (header), tím `#c4a0e8` (history), vàng `#f2d15b` (ô nhập). Header `.chat-head`, history `#mint-bot-log` và ô nhập `#mint-bot-form` nay cùng nền `--chat-bg: var(--bg-deep)`, với `--bg-deep: #e7e1d4` — kem đậm của band bài viết. Nguồn: `git show da072da:css/styles.css` (`--chat-bg: var(--bg-deep)`, trước các màu tạm hồng `fdb8e16` và cam/tím/vàng `2d67d9c`); trước `2d67d9c` ô nhập cũng dùng `var(--bg-deep)`. Các biến `--chat-head`, `--chat-history`, `--chat-input` đã xoá. **Debug:** đã gỡ toàn bộ bảng `?chatdebug=1` (kể cả bộ đếm làm mới 200ms), bộ đếm / sự kiện cuối, và mọi dấu vết `?chatlock` / Plan A. `?chatdebug=1` và `?chatlock=1` không còn tác dụng. Các hướng dẫn dùng bảng debug trong các mục trên đã lỗi thời. **`?v=`:** đổi thành `chat-final-20261213-1740` cho `css/styles.css` và `js/bot.js`; quy tắc đổi `?v=` mỗi lần sửa CSS/JS vẫn giữ. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 17:39, GMT+7)_
- ~~**Chat — tần suất đặt lại (user chốt 13/12 13:19: «500ms là đủ»):** bỏ vòng quét mỗi khung hình `settleChat()` (và cơ chế kéo dài thêm 400ms mỗi lần số đo đổi) của `7dddd7f`, bỏ dãy hẹn giờ của `nudgeKeyboard` (0…900ms). Mỗi sự kiện — `visualViewport` resize/scroll, window resize/scroll, focus/blur ô nhập, gõ chữ (đổi cỡ ô) — gọi `placeChat` một lần, gộp theo một khung hình (`followVisual`). Khi chat mở, `watchChat()` soát mỗi **500ms** (trước 300ms): số đo đổi hoặc đáy ô nhập lệch đáy visual thì đặt lại; đóng chat thì dừng. **Đánh đổi:** khi iOS đổi visual viewport mà không bắn sự kiện (hoặc sự kiện đến muộn), giao diện có thể lệch tối đa ~0,5s trước khi được đặt lại; đổi lại ít việc chạy nền hơn, không đọc mỗi khung hình. Giữ quy tắc vị trí (cam dính cạnh trên my-safe, cạnh dưới vàng = cạnh dưới visual, tím kẹp giữa), logic z-index và `?chatdebug=1`. Kiểm tra headless 390×844 với `visualViewport` giả: sự kiện đến thì đặt lại trong ~30ms; đổi không sự kiện thì đặt lại sau 70–410ms (6 lần thử), luôn ≤ 500ms; focus/blur đặt lại trong ~11ms.~~ — **đã thay bằng quyết định 14:15 bên dưới.** _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 13:22, GMT+7)_ _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 14:17, GMT+7)_
- **Chat — chỉ đặt lại theo sự kiện (user chốt 13/12 14:15):** bỏ hẳn soát định kỳ `watchChat()` 500ms. Vị trí chat chỉ dựa vào sự kiện: `visualViewport` resize/scroll, window resize/scroll, focus/blur ô nhập, và đổi cỡ ô nhập qua `fitBotInput` (sự kiện `input`). Mỗi sự kiện gọi `placeChat` một lần, gộp theo một khung hình (`followVisual`); khi mở chat vẫn đặt một lần như trước. **Lý do:** theo tài liệu, bàn phím iOS luôn làm visual viewport đổi cỡ và bắn `visualViewport` resize (có khi muộn — lỗi WebKit 265578); soát định kỳ không nhanh hơn được độ muộn đó vì giá trị của visual viewport cũng không được cập nhật sớm hơn. Bảng `?chatdebug=1` thêm dòng `last <sự kiện> HH:MM:SS.mmm` (sự kiện cuối đã kích hoạt đặt lại: `open`, `vv-resize`, `vv-scroll`, `win-resize`, `win-scroll`, `focus`, `blur`, `input`) và dòng `count` đếm số lần từng loại, để test iPhone chứng minh sự kiện có tới hay không. Giữ quy tắc vị trí (cam dính cạnh trên my-safe, cạnh dưới vàng = cạnh dưới visual, tím kẹp giữa), màu tạm và logic z-index. Kiểm tra headless 390×844 với `visualViewport` giả: từng sự kiện đặt lại đúng và hiện đúng tên + giờ + số đếm; đổi không kèm sự kiện thì không đặt lại (đúng thiết kế), sự kiện muộn tới thì đặt lại; không còn `setInterval` trong `js/bot.js`. Chưa kiểm tra trên iPhone thật. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 14:17, GMT+7)_ — hướng dẫn bảng `?chatdebug=1` trong mục này đã lỗi thời (debug đã gỡ). _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 17:39, GMT+7)_
- **Chat — chẩn đoán iPhone, chỉ debug (không đổi vị trí):** bằng chứng iPhone (bản `694fad0`, chạm ô nhập lần hai, bàn phím lên): bảng debug ghi `last vv-scroll 14:28:51.690`, `count open 1 focus 2 vv-resize 7 vv-scroll 17 win-scroll 19`, `vv top 294.0 h 374.0 sc 1.00`, `inner 374 scrollY 2740`, `head 0-81 log 81-604`, `form 604-668 vBottom 668`. Trên màn hình header cam nằm sát đỉnh vùng nhìn thấy (offset thật ≈ 0, không phải 294), ô vàng bị bàn phím che khoảng 294px. Vuốt xuống ở vùng trên bàn phím (trang cuộn) thì hết lỗi; vuốt lên thì không. Kết luận tạm: sau sự kiện cuối, iOS đưa visual viewport về mà không bắn sự kiện nào. Chưa biết lúc đó JS đọc `visualViewport` ra giá trị mới đúng (≈ 0) hay giá trị cũ 294. Để phân biệt: chỉ khi có `?chatdebug=1` và chat đang mở, bảng được làm mới mỗi 200ms bằng số đo LIVE, tách khỏi số đo lúc `placeChat` cuối. Các dòng: `last …` + `count …` (như cũ); `@place vv top X h Y  form A-B`; `live vv top X h Y sc S  inner I scrollY Z  t HH:MM:SS.mmm`; `live form A-B head C-D  vBottom V`, thêm cờ `DRIFT` khi |live (offsetTop + height) − đáy ô nhập lúc place| > 2px. Đọc trên iPhone: nếu `live vv top` về ≈ 0 mà có `DRIFT` thì JS đọc đúng giá trị mới, chỉ thiếu sự kiện; nếu `live vv top` vẫn 294 thì Safari trả giá trị cũ. Bộ đếm 200ms chỉ tồn tại khi bật cờ và chat mở; người dùng thường không có timer. Vị trí đặt chat không đổi. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 14:32, GMT+7)_ — hướng dẫn bảng `?chatdebug=1` trong mục này đã lỗi thời (debug đã gỡ). _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 17:39, GMT+7)_
- ~~**Chat — iPhone focus lần hai, Plan A + Plan B thử nghiệm:**~~ **(đã bỏ: Plan A và Plan B bị gỡ, thay bằng «ô vàng: cạnh dưới = visualViewport.height»)** bằng chứng iPhone trên `a2ee154` (focus lần hai, ô vàng bị che): `@place vv top 294.0 h 374.0 form 604-668` và `live vv top 294.0 h 374.0 sc 1.00 inner 374 scrollY 2740`, **không** `DRIFT`, `live form 604-668 head 0-81 vBottom 668`. Nhưng trên màn hình header cam (fixed top 0) nằm sát đỉnh vùng nhìn thấy: Safari vẽ fixed như offset 0 nhưng vẫn báo `offsetTop` 294, đọc lại bao nhiêu lần cũng vậy, nên soát định kỳ không giúp. Người dùng vuốt xuống (trang cuộn) thì Safari đồng bộ lại, báo `vv top 0.3` và bố cục đúng. Số đếm trước đó trong phiên: focus 2, vv-resize 3, blur 1, win-scroll 1, vv-scroll vài lần. **Plan A (bật mặc định):** sau khi ô nhập focus, và sau mỗi `vv-resize` / `vv-scroll` khi ô nhập đang focus và chat mở, nếu `vv.offsetTop > 1` thì hẹn (150ms sau sự kiện vv cuối) một cú cuộn giả lập người dùng: `scrollTo(scrollX, scrollY + 1)` rồi khung hình sau trả về `scrollY` cũ (tắt `scroll-behavior` smooth trong lúc đó); sau đó `placeChat`. Thêm một lần thử lại ở 400ms sau focus. Chống lặp: cờ `nudgeGuard` để sự kiện cuộn do chính cú đẩy gây ra không hẹn cú mới; tối đa 2 cú mỗi lần focus (focus lại thì đặt lại bộ đếm); blur / đóng chat thì huỷ hẹn giờ. Bảng `?chatdebug=1` thêm dòng `nudge N [trước→sau]`. **Plan B (chỉ khi `?chatlock=1`, mặc định tắt):** khi chat mở, khoá cuộn nền (`html`/`body` overflow hidden, `body` position fixed, top = −scrollY, width 100%); đóng thì trả lại style cũ và đúng scrollY. Để so sánh không cần deploy khác. Lưu ý: khi khoá, `scrollTo` không cuộn được nên Plan A có thể không tác dụng cùng lúc. Giữ quy tắc vị trí (cam dính cạnh trên my-safe, cạnh dưới vàng = cạnh dưới visual, tím kẹp giữa), màu tạm, đặt lại chỉ theo sự kiện. Headless (visualViewport giả, mô hình: cuộn lập trình khi đang lệch thì đồng bộ offset về 0.3): focus lần hai với offset 294 → 1 cú đẩy, offset về 0.3, ô vàng 310-374; offset 0 thì không đẩy; đẩy không tự lặp, bị chặn ở 2 lần mỗi focus; `chatlock=1` khoá đúng và trả scrollY 1200 → 1200 sau khi đóng; không có cờ thì không đổi style body. Chưa kiểm tra trên iPhone thật — cú cuộn giả lập có làm Safari đồng bộ như vuốt tay hay không thì chỉ iPhone trả lời được. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 14:37, GMT+7)_ _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 15:09, GMT+7)_

## Xuất bản

- **Production:** Cloudflare — https://mint-yoga-coffee.linh-hvd.workers.dev — chỉ **`main`** (`docs/cf-pages-host.md`).
- **Preview UI:** GitHub Pages — https://linhhvd.github.io/MINT-YOGA-COFFEE/ — chỉ **`preview`**. Nội dung có bản nháp `draft/` trên cùng KV/R2. Admin đã login thấy và Lưu/Xóa trên nháp. Mở lại form cũng đọc nháp (lựa chọn giới thiệu, ảnh nền, chữ và ảnh bài). Trang bài, ảnh hero, nền thư và overlay ảnh hoạt động sau Lưu đọc file nháp. Poll sau Lưu gửi token nên thấy nháp. Mọi chờ cập nhật 5 giây một lần, trần 180s. Chạm trần nháp: alert «Timeout 180s. Trang nháp chưa thấy cập nhật. Refresh và kiểm tra lại nội dung.» Xuất bản chạm trần ghi «Timeout 180s. Trang xuất bản chưa thấy cập nhật. Logout và kiểm tra lại nội dung.» Overlay timeout ẩn Hủy và Đồng ý, chỉ còn X. Khách thấy bản đã xuất bản. Menu **Xuất bản** bật khi nháp khác bản khách. Busy xuất bản: từng mục «Chép …», rồi «Chờ cập nhật» đến khi bản khách khớp. Không tải lại nháp. Overlay đóng, kể cả timeout, thì menu Xuất bản tắt đến lần Lưu sau. Không dùng bước Lưu. Ngang: Logout rồi Xuất bản. Dọc: Logout trên, Xuất bản dưới. Chữ «có thay đổi» màu đỏ. Title xuất bản «Cập nhật trang xuất bản». Bước chờ nháp và xuất bản: «Chờ cập nhật». `lsthuytien` không xuất bản Mint bot. _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 10:36, GMT+7)_
- Xuất bản ảnh: list năm khách là nguồn. Năm đã gỡ thì xoá luôn list/meta KV, không để lần đọc sau chép KV ngược R2. Quản lý ảnh chỉ hiện năm có trong list năm; không tự thêm năm hiện tại khi list rỗng. Thêm ảnh vẫn ghi năm của file vào list.
- CF **Workers Builds** đỏ trên PR ≠ nhánh `main`: có thể bỏ qua hoặc tắt Preview Builds (CF Settings → Builds).
- `mintyogacoffee.com` vẫn Google Sites. DNS GoDaddy giữ đến khi gắn domain lên CF.


### Cache-busting `?v=` cho CSS/JS _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 17:26, GMT+7)_

`index.html` nạp `css/styles.css` và `js/bot.js` kèm `?v=…`. Các commit 359bd8f, 3d04054 và 4550eee không đổi chuỗi này (vẫn `chat-three-layers-20251213`), nên Safari trên iPhone có thể vẫn dùng bản cũ trong cache. Trường hợp cụ thể: đệm trên ô nhập (4550eee) đã có trên Pages nhưng máy anh chưa thấy. Đã đổi thành `chat-pad-20261213-1726`. **Từ nay, mỗi lần sửa CSS/JS đều phải đổi `?v=`.**

- **Chat — header gọn khi history thấp (13/12 17:55):** mỗi lần `placeChat` (chỉ theo sự kiện) tính chiều cao history **nếu dùng header thường** = đỉnh ô nhập − đỉnh my-safe − cao header thường (đo và lưu khi header đang thường). Nếu < 150px: thêm class `.chat-head--compact` vào `.chat-head` — header thành dải mỏng 47.8px (padding 0.2rem trên/dưới + nút đóng 40.5px), ẩn `.mint-bot__mark` và mặt bot docked (`.contact__mid.chat-bot-compact`), hiện chữ «Mint bot» (`.chat-head__title`, màu `--ink`, đậm) bên trái; history nhận phần cao dư (~33px). Khi đang gọn, trở về header thường chỉ khi giá trị này ≥ 158px (trễ 8px) để không lật qua lật lại; quyết định luôn dựa trên header thường, không dựa trên header hiện tại. Đóng chat thì bỏ class. Giữ nguyên: header dính cạnh trên my-safe, cạnh dưới ô nhập = `visualViewport.height` (không dùng `offsetTop`), đệm ô nhập bằng nhau, chỉ đặt lại theo sự kiện. Headless 390×844: bàn phím đóng header thường 80.9px, history 691px; `vv h` 401 → history 248px (với header thường) nên **vẫn header thường**; `vv h` 290 → gọn, header 47.8px, history 170px (nếu giữ header thường chỉ còn ~137px); 20 sự kiện lặp không đổi trạng thái; thu nhỏ chuyển gọn ở `vv h` 302, mở rộng trở về thường ở 312; nút đóng khi gọn đóng chat; chạm history không đóng; không lỗi JS. 820 và 1440 cho kết quả giống. `?v=` → `chat-compact-20261213-1755`. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 17:55, GMT+7)_

- **Chat — đổi màu bubble / nút gửi / chữ «Mint bot» (user chốt 13/12 18:0x):** **Bubble bot** (`.mint-bot__msg--bot`): nền xanh chủ đề `var(--teal)` `#115e59` (màu bubble khách trước đây), chữ `#f7fffd`, link `#fff` gạch chân; nền `code`/`pre` đổi sang trắng mờ. Chấm «đang gõ» (`.mint-bot__pending span`) đổi sang `#f7fffd` để thấy trên nền xanh. **Bubble khách** (`.mint-bot__msg--user`): nền như nút đóng, chữ `var(--ink)` `#1c2c29`, link `var(--teal)`; `code`/`pre` nền đen mờ. Nút đóng trước đây hard-code `#ffffff` / `#1e293b`; nay đưa vào hai biến mới `--chat-close-bg: #ffffff` và `--chat-close-ink: #1e293b`, dùng chung cho nút đóng, bubble khách và nút gửi. Lưu ý: nền nút đóng thực tế là trắng `#ffffff`, sáng hơn kem `--bg` `#f3efe6`; bubble khách nổi trên history `#e7e1d4` (tương phản nền 1.3:1). **Nút gửi** (`.mint-bot__send`): nền `var(--chat-close-bg)`, icon `var(--chat-close-ink)`, thêm bóng như nút đóng; hover (thiết bị có hover) nền `var(--bg)`; `:disabled` mờ 0.5 (JS hiện không disable nút). **Chữ «Mint bot»** ở header gọn: `var(--teal)`. Thanh cuộn trong `pre`/`table` của bubble đổi theo nền mới. `?v=` → `chat-colors-20261213-1801`. Headless 390×844 (header thường và gọn), 820, 1440: màu tính toán đúng; tương phản chữ bot 7.47:1, link bot 7.58:1, chữ khách 14.57:1, link khách 7.58:1, «Mint bot» trên nền header 5.82:1, icon gửi 14.63:1; chạm history không đóng, nút đóng đóng chat; không lỗi JS. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 18:01, GMT+7)_

- **Chat — icon bot bay lên khi mở bị giật (user báo iPhone 13/12 18:15):** **Nguyên nhân:** (1) `openChat` gọi `placeChat(true)` ngay sau `jumpBotIn()`; lúc đó `dockTimer` = 0 nên `placeChat` gọi `dockBot()`, vốn tắt transition và đặt bot thẳng vào header. Vì vậy bot nhảy từ band (top ~556, cỡ 156) lên header (13, 13, cỡ 61.6) ngay khung hình đầu, rồi chỉ trôi 13px. (2) Khung hình sau, `jumpBotIn` bật lại transition rồi gọi `pinFixedTop`, hàm này đặt `top: 0` và đọc rect; vì transition đang bật nên đọc ra vị trí đang chuyển động, tính sai đích thành `top: 0`. (3) Sau 480ms `dockBot` đặt lại `top: 13` không transition, nên bot nhảy thêm 13px ở cuối. Khi đóng, `releaseBot` đo đích trước, dùng transition rõ ràng cho top/left/width/height và co mặt bot cùng lúc, nên mượt. **Sửa:** viết lại `jumpBotIn` đối xứng với `releaseBot`: đo vị trí đích trong header (kể cả cỡ nhỏ) khi chưa có transition; đặt bot ở đúng ô band, cỡ lớn; khung hình sau bật transition `top/left/width/height 0.45s ease` (cả mặt bot `.contact__bot`) và đặt đích đã đo; sau 500ms thêm `is-small`, bỏ cỡ inline của mặt bot, `dockBot()`. Cờ `botFlyingIn` chặn `dockBot` (và do đó `placeChat`) trong lúc bay. Đóng chat thì huỷ khung hình bay lên còn chờ. Thêm trong `releaseBot`: bỏ cỡ inline của mặt bot trước khi đo ô band, để nếu đóng giữa lúc đang bay lên thì đường về vẫn đúng cỡ (đường đóng bình thường không đổi). Bỏ `stickBotSoon` không còn dùng. Giữ nguyên các quy tắc bố cục chat. `?v=` → `chat-flyin-20261213-1820`. Headless 390×844 và 1440×900: trước sửa, mở thì bot nhảy thẳng lên header rồi trôi 13→0 và nhảy về 13; sau sửa, mở đi từ 556.4 (390) / 586 (1440) xuống 13 liên tục, không bước lùi, cỡ 156.4→61.6, mặt bot cùng cỡ với khung; đóng giống hệt trước; đóng giữa lúc bay lên thì quay về band mượt. Bố cục, header gọn, lớp và click vẫn đạt; không lỗi JS. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 18:21, GMT+7)_

- **Chat — header gọn: icon bot bay và chuyển mờ dần (user duyệt 13/12, pt54u):** Trước đây mở ở header gọn thì `placeChat(true)` gắn `.chat-bot-compact` (`visibility: hidden`) ngay, nên icon biến mất ở band không bay, «Mint bot» hiện luôn. **Mở ở header gọn:** `openChat` đặt `botFlyingIn = true` trước `placeChat(true)` để chưa ẩn icon; `jumpBotIn` đo đích sau khi header đã có class gọn: icon thu về chiều cao header trừ 0.2rem mỗi phía (40px với dải 47.8px) và căn giữa dọc (top 4), vì cỡ thường 61.6px cao hơn dải. Bay 0.45s như mở thường. Tới nơi (500ms): thêm `.chat-bot-compact` (opacity 0, `pointer-events: none`, transition opacity 0.25s) và `.chat-title-shown` trên header («Mint bot» opacity 0 → 1, 0.25s). **Đóng ở header gọn:** nếu icon đang ẩn, giữ header, bỏ hai class đó để «Mint bot» mờ dần và icon hiện dần tại chỗ dock (0.25s), sau 270ms mới `hideOverlay()` + `releaseBot()` bay về band như thường. Đóng giữa lúc đang bay lên thì như cũ (icon đang hiện). **Đổi gọn ↔ thường khi đang mở:** `syncChatHeadCompact` chỉ đổi class header; `updateCompactVisuals()` chuyển mờ dần icon ↔ «Mint bot». Sang gọn: icon mờ dần ở cỡ thường, sau 280ms (đã ẩn hẳn) mới thu về cỡ gọn. Về thường: icon đang ẩn nên đổi về cỡ thường ngay rồi hiện dần. **CSS:** `.chat-head__title` luôn `display: block`, opacity 0, chỉ hiện khi `.chat-head.chat-title-shown`; `.contact__mid.is-docked` thêm transition opacity 0.25s; bỏ `visibility: hidden`. Mở/đóng thường không đổi. `?v=` → `chat-compactfly-20261213-1850`. Lưu ý: 844×390 ngang không gọn (history 237px); dùng 844×300. _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 18:42, GMT+7)_


### Chat — Enter gửi cũng ẩn bàn phím _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 19:12, GMT+7)_

Trong handler `submit` của `#mint-bot-form` (`js/bot.js`), sau khi kiểm tra câu hỏi không rỗng: nếu máy cảm ứng (`matchMedia("(pointer: coarse)")`) thì gọi `botInput.blur()` để bàn phím ảo tự ẩn. Áp dụng cho cả nút gửi và Enter (Enter gọi `requestSubmit()`). Máy tính dùng chuột vẫn giữ focus để gõ tiếp. Web không có lệnh đóng bàn phím trực tiếp; `blur()` là cách chuẩn. `?v=` → `chat-enterblur-20261213-1912`.


### Rail ảnh — title «Hoạt động» luôn hiện _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 19:52, GMT+7)_

Theo Sếp Linh: title luôn hiện, kể cả khi rail chưa có thumb nào (rail `hidden`). Đã bỏ rule CSS `.intro__media-col:has(> #photo-rail[hidden])… > .photo-rail-head { display: none; }` (từ 48f0a9f). `?v=` styles → `rail-title-always-20261213-1952`.


### Rail ảnh — sửa mất viền dưới band admin khi rail rỗng _(Chỉnh bởi Grok Bot (Coder) — 13/12/2026 20:15, GMT+7)_

Khi `#photo-rail` bị `hidden`, `#photo-admin` là phần tử cuối của `.intro__media-col` (overflow hidden); `margin-bottom` âm làm cột cắt viền dưới `.admin-bar`. Thêm rule `.intro__media-col:has(> #photo-rail[hidden]) > #photo-admin { margin-bottom: 0; }`. `?v=` styles → `rail-admin-edge-20261213-2015`.

### Sửa 6 lỗi loại 1 — quản lý / xuất bản / bảo trì _(Chỉnh bởi Grok Bot (Coder) — 14/12/2026 08:26, GMT+7)_

Thứ tự sửa: 2 → 1 → 3 → 4 → 5 → 6 (lưu trữ Worker trước, rồi dấu vân tay xuất bản, cuối cùng phần client). Mỗi lỗi một commit, có test tái hiện trước khi sửa.

- **Lỗi 2 — gỡ hết ảnh một năm ở nháp thì ảnh sống lại** (`workers/site/api.js`): `DELETE /api/photo/years/:y/list` trên nháp nay **ghi list rỗng `""`** (tombstone) thay vì xoá key; xoá key nháp làm `createDraftEnv` đọc rơi về list bản khách. Bản khách vẫn xoá thật. ~~Meta năm (`nextId`) giữ nguyên nên số thứ tự không dùng lại.~~ Từ 14/12/2026 tên ảnh mới lấy từ bộ đếm chung `counters/photo.json` (xem «Bộ đếm chung») _(Chỉnh bởi Grok Bot (Coder) — 14/12/2026 21:40, GMT+7)_ Xuất bản dọn năm đó ở R2 + KV.
- **Lỗi 1 — bài đã xoá + xuất bản sống lại khi login** (`workers/site/publish.mjs`, `workers/site/maintenance-plan.mjs`): xuất bản Bài viết nay dọn cả key KV `essays/*` bản khách không còn trong index (trước chỉ dọn R2). Bảo trì không còn khôi phục bài từ dòng KV; chỉ khôi phục id ngoài index khi R2 còn file nội dung khác `_meta.json`. ~~Bài nháp mà ghi index lỗi vẫn được cứu~~ — không còn đúng từ thiết kế bảo trì mới: bảo trì không chạy khi còn nháp (xem «Bảo trì chạy tay»). _(Chỉnh bởi Grok Bot (Coder) — 14/12/2026 15:39, GMT+7)_
- **Lỗi 3 — `bot/model2` để trống không xuất bản được** (`workers/site/publish.mjs`): dấu vân tay dùng sentinel `MISSING` để phân biệt «không có key» với «chuỗi rỗng». Hệ quả có chủ ý: nháp `""` so với bản khách thiếu key giờ là «có thay đổi» (vd xoá trống prompt bot). Năm ảnh đã gỡ (tombstone lỗi 2) không bị báo thay đổi giả vì vòng lặp năm đi theo danh sách năm.
- **Lỗi 4 — khối chữ bài viết thêm `\n` mỗi lần Lưu** (`js/admin-essays.js`): khi mở sửa, bỏ đúng một dòng xuống cuối (`MintAdminPure.stripOneTrailingNewline`) vì lúc lưu luôn thêm một.
- **Lỗi 5 — năm ảnh hoạt động** (`js/admin.js`, `js/admin-pure.js`): đọc 256KB đầu file, nhận JPEG theo byte (kể cả đuôi lạ/không đuôi). Quy tắc năm: (1) năm EXIF JPEG (0x9003 → 0x9004 → 0x0132) nếu trong 1990..năm nay; (2) không thì năm `lastModified` theo giờ VN (UTC+7) nếu trong 2000..năm nay; (3) không thì năm nay. EXIF hỏng không còn ném `RangeError` làm hỏng cả lượt up.
- **Lỗi 6 — mở «Quản lý bài viết» làm tải lại mọi band** (`js/admin-essays.js`): `openOverlay` không phát `mint-admin-change` nữa (sự kiện này xoá trạng thái giữ menu Xuất bản và reload tất cả band). `setEssayManageOpen` đã gọi `updateChrome`. Sự kiện vẫn phát ở logout và cuối `initBar`.
- **Test mới:** `workers/site/type1-fixes.test.mjs` (lỗi 1, 2, 3 qua `handleApiRequest` + publish + maintenance với KV/R2 giả), `workers/site/admin-pure.test.mjs` (lỗi 4, 5: EXIF hai thứ tự byte, cắt cụt mọi độ dài, PNG, biên múi giờ VN, năm ngoài khoảng). Chạy: `node --test workers/site/*.test.mjs` → 36/36 đạt (lúc đó; nay 59/59 sau thiết kế bảo trì mới, test bảo trì cũ đã viết lại). _(Chỉnh bởi Grok Bot (Coder) — 14/12/2026 15:39, GMT+7)_ Ngoài repo còn chạy thử trình duyệt headless (Chrome + Worker chạy local với KV/R2 giả): bản cũ tái hiện lỗi 4, 5, 6; bản mới hết.
- **Deploy:** Worker (lỗi 1, 2, 3) chỉ có hiệu lực khi merge vào `main` và Cloudflare Workers Builds deploy. Bản xem trước GitHub Pages (`unpublished-version`) nhận ngay phần client (lỗi 4, 5, 6), vẫn chạy với Worker production cũ và tương thích. `?v=` → `fix-type1-20261214-…` cho `js/admin.js`, `js/admin-pure.js`, `js/admin-essays.js`.

### Bộ đếm chung (bản 15/12/2026, bắt đầu từ dữ liệu trống) + Lưu chỉ ghi phần đổi + «có nháp = có thay đổi» _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 09:24, GMT+7)_

Theo yêu cầu Sếp Linh (15/12/2026): Sếp tự xoá sạch ảnh hoạt động + bài viết trên Cloudflare (R2 + KV), code đặt tên mới theo bộ đếm chung, **bảo trì mới kiểm tra lại**. Bản này **thay** mô tả cũ (tên `anh-00042`/`van-ban-00017`/`00125`, quét file khi cấp số, tên cũ, lùi về cách đặt tên cũ, meta `nextId` từng năm — tất cả đã bỏ).

- **3 bộ đếm, 7 chữ số, không bao giờ cấp lại** (R2 `counters/<loại>.json` = `{ next, updatedAt }`, nằm **ngoài** `draft/` và ngoài mọi mục xuất bản → Bỏ nháp không lùi số; module `workers/site/counters.mjs`):
  - `photo`: ảnh hoạt động mọi năm → `activity/{năm}/photo_0000001.<đuôi>`
  - `essay-image`: ảnh **và video** của mọi bài → `essays/{id}/pic_0000001.<đuôi>` (.webp/.jpg/.png/.gif/.mp4/.mov)
  - `essay-text`: khối chữ của mọi bài → `essays/{id}/text_0000001.txt`. Sửa nội dung **giữ tên file**; chỉ khối mới lấy số mới (lúc bấm Lưu).
  - Số đã cấp không dùng lại, bất kể đuôi/bài/năm; xoá file hay Bỏ nháp không trả số.
- **Cấp số — chỉ đọc bộ đếm, không quét file:** `POST /api/counters/reserve` `{ kind, count }` (admin, 1..200 số/lần) → `{ kind, numbers, stems }`. Đọc `counters/<loại>.json`, ghi `next + count` (R2 `onlyIf.etagMatches`, lệch thì đọc lại tối đa 8 lần rồi `409 counter_busy`). **Khoá chưa có = bộ dữ liệu trống → bắt đầu từ 1.** Khoá có nhưng hỏng → `409 counter_corrupt` (không đoán số; chạy Bảo trì). **Giới hạn:** lần tạo khoá đầu tiên ghi không điều kiện — hai lần cấp *đầu tiên* cùng lúc có thể trùng (thực tế chỉ 1 admin). Cấp số không tạo nháp nên không bật Xuất bản.
- **Bảo trì là nơi kiểm tra bộ đếm:** quét R2 `essays/`, `activity/` + `draft/essays/`, `draft/activity/`, lấy số lớn nhất đã dùng theo từng loại (chỉ tên đúng mẫu mới: `photo_N`, `pic_N`, `text_N`). Bộ đếm **thiếu / hỏng / ≤ số lớn nhất** → ghi lại thẳng Khách = lớn nhất + 1 (`report.counters`, hiện trong tóm tắt «Bộ đếm …: đang X → sửa thành Y (trên bản Khách, không cần Xuất bản)»); không bật Xuất bản. Chưa có file đánh số nào → không làm gì. Bỏ `_meta.json`/`nextId` từng năm của ảnh hoạt động: bảo trì, xuất bản, client và route `/api/photo/{năm}/meta` đều không còn dùng (khoá cũ còn sót sẽ bị xuất bản dọn).
- **Không còn tương thích tên cũ:** không nhận `0001.webp`, `003-anh.webp`, `anh-00042`, `van-ban-00017` làm số bộ đếm; bỏ `legacyPartName`/`uniquePartName`; sắp ảnh mới→cũ theo số trong `photo_N` (`js/main.js` `photoMediaId`, `js/admin.js` `photoNumber`). Bài viết/ảnh cũ **phải được xoá sạch trước** (Sếp làm tay) — file tên cũ còn sót vẫn hiển thị theo list/meta nhưng không được tính vào bộ đếm.
- **Client:** khối mới trong form bài mang tên tạm `__moi-<n>.<đuôi>`; bấm Lưu mới xin số rồi đổi tên (`assignRealPartNames` trong `js/admin-essays.js`, hàm thuần trong `js/admin-pure.js`). Ảnh hoạt động: mã hoá xong mới xin đủ N số một lần (`MintAdmin.reserveCounter` trong `js/admin.js`). **Endpoint bộ đếm không dùng được (404/405/mạng/409) → chặn Lưu, không ghi file nào**, báo «Chưa xin được số thứ tự file từ máy chủ (Worker chưa cập nhật hoặc lỗi mạng). Chưa lưu gì — thử lại sau.» (409 hỏng/bận: «…chạy Bảo trì rồi thử lại.»). Hệ quả: **phải merge Worker lên `main` trước khi lưu bài/ảnh mới trên bản xem trước.**
- **Lưu chỉ ghi phần đổi (giữ nguyên):** bài: chỉ khối chữ khác nội dung lúc nạp (`loadedTexts`) + khối mới + ảnh mới chèn; meta luôn ghi, index khi bài mới. Khối bỏ đi xoá **sau** khi meta lưu xong. Khối không đổi không có bản nháp → meta trỏ về file Khách; xuất bản (`deleteEssayOrphans`) chỉ xoá file Khách **không còn trong meta**. Ảnh hoạt động: list năm + ảnh mới; xuất bản (`deletePhotoOrphans`) dọn ảnh Khách không còn trong list.
- **«Có nháp = có thay đổi» (một nguồn, giữ nguyên):** `publishStatus` đếm khoá `draft/` theo mục; nút Xuất bản, nhãn mục và câu hỏi «Bỏ bản nháp…» của Bảo trì dùng chung. Sửa rồi trả lại như cũ vẫn sáng (chấp nhận).
- **Test:** `workers/site/counters.test.mjs` (bộ đếm 7 chữ số, không quét, thiếu/hỏng, không dùng lại, etag race, bảo trì sửa thẳng Khách, Lưu chỉ phần đổi → xuất bản → bảo trì sạch, quy tắc B, bắt đầu từ dữ liệu trống) + `maintenance-plan.test.mjs`, `maintenance.test.mjs`, `admin-pure.test.mjs`. Trình duyệt (Worker giả cục bộ): endpoint 404 → hộp thoại chặn, không file nào được ghi; endpoint ổn → `text_0000001.txt`, `pic_0000001.webp`.
- **Deploy:** cần merge `main` (Worker: `/api/counters/reserve`, `publishStatus`, bảo trì). `?v=counters-…` cho `js/admin.js`, `js/admin-pure.js`, `js/admin-essays.js`, `js/main.js`, `js/data-api.js`.

#### Danh sách xoá sạch ảnh hoạt động + bài viết (suy ra từ code) _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 09:24, GMT+7)_

**R2 `MINT_MEDIA` — XOÁ (toàn bộ object có tiền tố):**
- `activity/` (`_years.txt`, `{năm}/_list.txt`, `{năm}/_meta.json` cũ, mọi ảnh/video `{năm}/*`)
- `essays/` (`_index.json`, `{id}/_meta.json`, mọi `{id}/*`)
- `draft/activity/`, `draft/essays/` (bản nháp của hai mục)
- `counters/` (`photo.json`, `essay-image.json`, `essay-text.json`; thiếu = bắt đầu từ 1; **phải xoá** nếu muốn quay về số 1)

**R2 — KHÔNG xoá:** `site/` (hero, logo…), `intro/`, `draft/site/`, `draft/intro/`, và mọi tiền tố khác.

**KV `MINT_DATA` — XOÁ:**
- Tiền tố `activity/`: `activity/years`, `activity/{năm}/list`, `activity/{năm}/meta` (cũ)
- Tiền tố `essays/`: `essays/index`, `essays/{id}/meta`
- Tiền tố `draft/activity/` và `draft/essays/`
- Khoá `publish/progress/photos` và `publish/progress/essays` (tiến độ xuất bản dở, nếu còn)

**KV — KHÔNG xoá:** `news/json`, `schedule/csv`, `intro/*`, `site/appearance.json`, `bot/*`, mọi `draft/…` của mục khác (`draft/news/`, `draft/schedule/`, `draft/intro/`, `draft/site/`, `draft/bot/`), `publish/progress/` của mục khác, `maintenance/last` (chỉ là ngày bảo trì gần nhất; xoá cũng không hại — không phải dữ liệu ảnh/bài).

Sau khi xoá: Xuất bản không sáng (không có khoá nháp), Bảo trì báo «Không phát hiện lỗi», lần lưu đầu cấp `photo_0000001` / `pic_0000001` / `text_0000001`. Lưu ý: Worker production phải là bản có `/api/counters/reserve` (merge `main`) trước khi lưu.

### Kho trống sau khi xoá sạch — không báo «chạy migrate» _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 10:01, GMT+7)_

- **Lỗi:** sau khi Sếp Linh xoá sạch ảnh hoạt động + bài viết, mở Quản lý bài viết thấy «Chưa có essays trên CF — chạy migrate.» và không thêm được bài. Nguyên nhân: `loadCatalog()` trong `js/admin-essays.js` coi index bài viết không có (Worker trả 404) là lỗi. Đây là câu cũ sót từ thời migrate dữ liệu lên Cloudflare.
- **Sửa (chỉ client, không đổi Worker):**
  - `js/data-api.js`: thêm `getTextOrEmpty` — 404 (chưa có dữ liệu) → `""`, lỗi mạng / lỗi máy chủ khác → `null`. `essaysIndex()` dùng hàm này, nên phân biệt được «kho trống» với «không tải được».
  - `js/admin-essays.js` `loadCatalog()`: index thiếu (`""`) hoặc rỗng → danh sách rỗng `{ nextId: 1, ids: [] }`, hiện «Chưa có bài viết.» và nút Thêm bài dùng được. `raw == null` → «Không tải được danh sách bài viết.». `ids` luôn là mảng; `nextId` = max(nextId đã lưu, id lớn nhất trong ids + 1, 1) → bài đầu tiên là `001`, không trùng.
  - `js/main.js` `loadEssaysFromCf()`: index thiếu → `[]` → band bài viết hiện «Chưa có bài viết.» (trước là «Chưa tải được bài viết.»). Lỗi mạng vẫn hiện «Chưa tải được bài viết.».
  - Bỏ câu «chạy migrate» khỏi client (test kiểm tra không còn trong các file js admin/main).
- **Đã soát, không cần sửa:** Quản lý ảnh hoạt động không có `_years.txt` → gallery trống, không lỗi; up ảnh đầu tạo `_years.txt` + list năm. Rail ảnh khách không có năm → ẩn, không chữ. Worker: đọc index/list thiếu → 404 (đúng); `publishStatus`/bảo trì trên kho trống → không nháp, «Không phát hiện lỗi», không tạo bộ đếm; lưu bài đầu ghi `draft/essays/_index.json` `{"nextId":2,"ids":["001"]}`; xuất bản khi Khách chưa có index chép đủ và không xoá nhầm.
- **Kiểm:** `node --test workers/site/*.test.mjs` 78/78 (thêm `workers/site/empty-state.test.mjs`, 6 test). Trình duyệt với Worker giả cục bộ, kho trống: khách thấy «Chưa có bài viết.», rail ẩn; Bảo trì «Không phát hiện lỗi»; up ảnh đầu → `photo_0000001.webp`; Quản lý bài viết «Chưa có bài viết.» → Thêm bài → Lưu → `essays/001/text_0000001.txt` + `pic_0000001.webp`, index nháp có `001`; Xuất bản → khách thấy bài + năm 2026; Bảo trì lại «Không phát hiện lỗi», Xuất bản tắt.
- **Deploy:** chỉ client → bản xem trước (GitHub Pages từ `unpublished-version`) có hiệu lực khi build xong, không cần merge `main`. `?v=empty-state-20261215-1001` cho `js/data-api.js`, `js/main.js`, `js/admin-essays.js`.

### Bảo trì chạy tay — thiết kế mới _(Chỉnh bởi Grok Bot (Coder) — 14/12/2026 15:39, GMT+7)_

Chốt với Sếp Linh 14/12/2026. Thay hẳn bảo trì tự chạy sau login (bỏ cờ `needsMaintenance` ở `admin-oauth.html` và `js/admin.js`; phiên cũ còn cờ thì tự xoá).

- **Menu:** mục **Bảo trì** ngay sau **Xuất bản** (`[data-maint-item]`), hiện khi admin có quyền ghi. Menu rộng: cuối hàng. Menu hẹp/TB 2 cột: cột phải, hàng 5, dưới Xuất bản.
- **Xem:** khách luôn thấy bản Khách; admin thấy Khách + phần đổi (Nháp overlay) — không đổi.
- **Nhãn chưa xuất bản:** mục nào khác bản Khách (cùng dữ liệu bật nút Xuất bản: `GET /api/publish` → `sections[].changed`) thì admin bar mục đó có chữ đỏ trước nút Admin: «có thay đổi chưa xuất bản» (rộng/TB), «có thay đổi» (hẹp ≤499px). Vẽ trong `syncSectionAdminBar` (`js/admin.js`) từ `MintPublish.changedSections()`; `publish-ui.js` gọi `MintAdmin.refreshChrome()` mỗi lần cập nhật trạng thái. Sau xuất bản (menu tạm tắt) nhãn cũng tắt.
- **Bắt đầu:** `GET /api/maintenance` → `{ drafts, sections, last }`. Còn khoá `draft/` (R2 hoặc KV, kể cả nháp đã sửa về như cũ) thì hộp thoại đúng 2 nút. «Bỏ bản nháp…» hỏi lại lần 2 (không lấy lại được, kể cả ảnh/bài mới up), rồi gọi `POST /api/maintenance/discard-drafts` theo lô 400 khoá tới khi `done` (xoá cả `publish/progress/*`). Admin không phải linhhvd cũng bỏ được nháp Mint bot (nháp nào cũng bỏ).
- **Chạy:** `POST /api/maintenance/run` (409 `draft_exists` nếu còn nháp). Đọc bản Khách trực tiếp (env gốc, không bọc nháp). Busy «Đang bảo trì» khoá sửa và Xuất bản; xong thì **tóm tắt thay vòng chờ ngay trong khung busy**, nút Đóng (`MintAdmin.showBusySummary`). Đóng: có bỏ nháp hoặc có phục hồi thì tải lại trang, không thì chỉ làm mới trạng thái Xuất bản.
- **Quy tắc (đối chiếu index Khách: `essays/_index.json`; ảnh: `_list.txt` từng năm + `_years.txt`):**
  - *Meta sót:* id không có trong index, không còn file nội dung → xoá meta **trên Khách** (R2 `essays/{id}/_meta.json` + KV `essays/{id}/meta`). Không tạo nháp, không đổi dấu vân tay.
  - *Thiếu file:* trong index, có meta, thiếu một phần hoặc toàn bộ file → chỉ báo not found, không sửa. Bài rỗng hợp lệ (meta `parts: []`, không file) giữ nguyên, không báo.
  - *Lạc mẹ:* có file nội dung mà id không có trong index → **phục hồi vào Nháp**: thêm id vào index nháp, meta nháp dùng title/date/thứ tự parts thật nếu meta còn, không thì «Chưa có tiêu đề», ngày hôm nay (giờ VN), khối theo tên file. File trong bài có trong index mà không có trong `parts` → thêm vào parts ở Nháp.
  - *Thiếu meta:* trong index, có file, meta thiếu hoặc hỏng → tạo lại meta ở Nháp (dùng meta KV nếu R2 hỏng mà KV còn tốt).
  - *Ảnh:* file trong `activity/{năm}/` không có trong list → thêm vào list Nháp; năm chưa có trong `_years.txt` → thêm năm ở Nháp. `_meta.json` (`nextId`) **không bao giờ xoá**; thiếu/hỏng/≤ số ảnh lớn nhất → ~~ghi lại ở Nháp~~ ~~**ghi thẳng bản Khách** (R2 + KV, `findings.metaFixed`) với `nextId` > mọi số ảnh~~ — **đã bỏ 15/12/2026** (không còn `_meta.json`/`nextId` từng năm; bộ đếm chung thay thế). Index bài cũng vậy: `nextId` > mọi id, sửa thẳng Khách (`indexFixed`); riêng khi đang phục hồi bài lạc thì index (kèm nextId) vào Nháp. _(Chỉnh bởi Grok Bot (Coder) — 14/12/2026 21:40, GMT+7)_
  - *Bộ đếm chung:* `counters/{essay-image,essay-text,photo}.json` thiếu / hỏng / `next` ≤ số lớn nhất đã dùng (quét Khách + nháp) → ghi lại thẳng Khách = lớn nhất + 1 (`report.counters`), không bật Xuất bản. Chưa có file đánh số nào thì không báo. Xem «Bộ đếm chung». _(Chỉnh bởi Grok Bot (Coder) — 14/12/2026 21:40, GMT+7)_
  - *Phục hồi đủ và hợp lệ:* list/meta ghi ở Nháp chỉ trỏ tới file có thật (tên thiếu file bị bỏ, báo kèm), meta đủ `title`, `date`, `parts`, ghi cả R2 lẫn KV nháp. Xuất bản xong chạy lại bảo trì → 0 lỗi, 0 thay đổi (có test).
  - *Bản sao R2/KV lệch:* R2 tốt mà KV khác → ghi KV = R2 trên Khách; R2 thiếu mà KV tốt → chép KV sang R2 trên Khách (giống đường đọc `photoTextGet`). Khách không thấy khác, dấu vân tay không đổi.
  - Index bài hỏng (không đọc được JSON) → bỏ qua bài viết, báo lỗi. Thông báo, lịch, giới thiệu, giao diện, bot không có meta → không bảo trì (như trước).
- **Xuất bản sau bảo trì:** chỉ sáng khi có mục **phục hồi vào Nháp**. Không lỗi, hoặc chỉ xoá meta sót / not found / đồng bộ bản sao → không có khoá `draft/` → Xuất bản không sáng (có test, kể cả sentinel thiếu ≠ rỗng của lỗi 3).
- **Sau xuất bản:** không tự bảo trì. ~~Khung busy hiện «Xuất bản xong» + «Lần bảo trì gần nhất: DD/MM/YYYY.» (nếu có) + gợi ý chạy Bảo trì.~~ Từ 15/12/2026 khung busy hiện tóm tắt đánh số các mục đã xuất bản (xem mục «Tóm tắt sau Xuất bản»); bỏ câu gợi ý Bảo trì và «Lần bảo trì gần nhất». _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 11:33, GMT+7)_. Lần bảo trì gần nhất vẫn lưu ở KV `maintenance/last` (ISO, ngoài `draft/` và ngoài mọi mục xuất bản), trả kèm `GET /api/publish` (`lastMaintenance`), chỉ là không còn hiện sau Xuất bản. Lần gần nhất lưu ở KV `maintenance/last` (ISO, ngoài `draft/` và ngoài mọi mục xuất bản), trả kèm `GET /api/publish` (`lastMaintenance`).
- **Test:** `workers/site/maintenance-plan.test.mjs` (23, quy tắc thuần), `workers/site/maintenance.test.mjs` (8, API + xuất bản với KV/R2 giả: còn nháp → 409 → bỏ nháp → bảo trì; Xuất bản chỉ sáng khi phục hồi; xuất bản rồi bảo trì lại = 0), thêm 3 test tóm tắt trong `admin-pure.test.mjs`; 4 test cũ trong `type1-fixes.test.mjs` viết lại theo endpoint mới. `node --test workers/site/*.test.mjs` → 59/59. Ngoài repo chạy thử trình duyệt headless (1280, 700, 390 px): vị trí menu, hộp thoại 2 nút, nhãn dài/ngắn, tóm tắt, gợi ý sau xuất bản.
- **Deploy:** phần Worker (`/api/maintenance*`, `lastMaintenance`) chỉ có hiệu lực sau khi merge `main`. Trước đó bản xem trước dùng Worker production cũ: menu Bảo trì báo «Worker chưa có chức năng Bảo trì mới…», nhãn chưa xuất bản và gợi ý sau xuất bản vẫn chạy (không có ngày bảo trì). `?v=` → `maint-manual-20261214-…` cho `css/styles.css`, `js/admin.js`, `js/admin-pure.js`, `js/publish-ui.js`, `js/maintenance-ui.js`.

## Tóm tắt sau Xuất bản (15/12/2026)

_(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 11:33, GMT+7)_

- Sếp Linh yêu cầu: Xuất bản xong hiện tóm tắt các phần đã xuất bản dạng danh sách đánh số; bỏ câu «Anh có thể chạy Bảo trì (menu Bảo trì) nếu cần.» và dòng «Lần bảo trì gần nhất: …».
- **Chỗ hiện:** vẫn trong khung busy kết quả Xuất bản (`showBusySummary` trong `js/admin.js`), tiêu đề «Xuất bản xong», có nút **Đóng**. Danh sách là `<ol>` đánh số (`opts.ordered`), CSS `.admin-busy__summary-list--ordered`. Tóm tắt Bảo trì vẫn là `<ul>` như cũ.
- **Nội dung:** mỗi mục có nháp và đã xuất bản một dòng, theo thứ tự xuất bản (thứ tự các mục trong hộp xác nhận Xuất bản):
  1. Thay đổi ở Ảnh hoạt động đã được xuất bản
  2. Thay đổi ở Thông báo đã được xuất bản
  3. Thay đổi ở Bài viết đã được xuất bản
- **Tên mục:** lấy `label` Worker trả trong `GET /api/publish`: Home, Lời giới thiệu, Ảnh hoạt động, Thông báo, Lịch học, Bài viết, Mint bot.
- **Lỗi giữa chừng:** khung busy hiện tiêu đề «Xuất bản chưa xong» với cùng danh sách: mục đã xong «… đã được xuất bản», mục lỗi «Thay đổi ở <tên mục> chưa xuất bản được (lỗi).» (màu cảnh báo), mục chưa tới lượt «Thay đổi ở <tên mục> chưa được xuất bản.». Hộp xác nhận vẫn giữ câu «Xuất bản chưa xong. Bấm Đồng ý để chép tiếp.» để thử lại. Hết giờ chờ 180s vẫn như cũ (câu timeout trong hộp xác nhận).
- **Code:** `js/publish-ui.js` ghi kết quả từng mục; câu chữ nằm trong `publishSummaryLines` (`js/admin-pure.js`). Menu Bảo trì và chức năng Bảo trì không đổi. Chỉ client, không đổi Worker; KV `maintenance/last` giữ nguyên.
- **Test:** `workers/site/admin-pure.test.mjs` thêm 3 test (danh sách đã xuất bản, mục lỗi / chưa tới lượt, không còn hai câu cũ). Kiểm tra trình duyệt headless với Worker giả: `/workspace/publish-summary.png` (thành công), `/workspace/publish-summary-fail.png` (lỗi ở Thông báo).
- `?v=publish-summary-20261215-1131` cho `css/styles.css`, `js/admin-pure.js`, `js/admin.js`, `js/publish-ui.js`.
- **Deploy:** chỉ client → bản xem trước (GitHub Pages từ `preview`) có hiệu lực khi build xong, không cần merge `main`.

## Tóm tắt Xuất bản / Bảo trì: chữ thường, đánh số (15/12/2026)

_(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 11:48, GMT+7)_

- Sếp Linh góp ý: chữ tóm tắt sau Xuất bản phải là chữ đen thường như phần còn lại của khung, không màu teal, không đậm. Tóm tắt kết quả Bảo trì cũng chữ thường, mỗi mục một dòng, đánh số 1, 2, 3 giống tóm tắt Xuất bản.
- `css/styles.css`: mọi dòng trong `.admin-busy__summary-list` dùng `color: var(--ink)` (màu chữ thường của khung busy) và `font-weight: 400`. Bỏ teal + đậm của `li.is-ok` và bỏ đậm của `li.is-next`. Chỉ dòng cảnh báo `li.is-warn` (mục xuất bản lỗi, «not found — không sửa», lỗi Bảo trì) giữ màu rose, không đậm.
- `js/maintenance-ui.js`: tóm tắt Bảo trì gọi `showBusySummary(..., { ordered: true })` → `<ol>` đánh số như tóm tắt Xuất bản. «Không phát hiện lỗi.» và «Có mục đã phục hồi vào Nháp: anh xem lại rồi bấm Xuất bản.» cũng là mục đánh số cùng kiểu. Hai tóm tắt dùng chung một kiểu danh sách.
- Chỉ client. `?v=summary-style-20261215-1147` cho `css/styles.css` và `js/maintenance-ui.js`.
- Kiểm tra headless với Worker giả: `/workspace/publish-summary2.png`, `/workspace/maint-summary2.png` (Bảo trì có nhiều phát hiện, có một dòng not found), `/workspace/publish-summary2-fail.png` (xuất bản lỗi một mục).

## Tóm tắt Bảo trì theo loại (15/12/2026)

_(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 12:26, GMT+7)_

- Sếp Linh yêu cầu: Bảo trì xong chỉ hiện tóm tắt ngắn theo loại, không chi tiết từng mục (không mã/tên bài, tên file, năm, số lượng). Vẫn đánh số, chữ đen thường như trước.
- `maintenanceSummaryLines` (`js/admin-pure.js`) đổi sang mỗi loại một dòng, mỗi loại chỉ hiện một lần. Các dòng có thể hiện, theo thứ tự:
  1. «Đã bỏ toàn bộ bản nháp trước khi bảo trì» — chỉ khi đã chọn bỏ nháp trước khi bảo trì (giữ lại, đứng đầu).
  2. «Có file bài viết thừa đã bị xóa» — meta/file bài sót bị xoá thẳng trên bản Khách.
  3. «Có ảnh hoạt động được phục hồi vào bản Nháp»
  4. «Có bài viết được phục hồi vào bản Nháp»
  5. «Có số bài kế tiếp trong danh sách bài viết đã được sửa» — sửa `nextId` thẳng trên bản Khách.
  6. «Có bộ đếm tên file đã được sửa»
  7. «Có dữ liệu R2/KV đã được đồng bộ lại»
  8. «Có file bài viết bị mất, không sửa được» (rose)
  9. «Có ảnh hoạt động bị mất, không sửa được» (rose)
  10. «Có file bài viết tên không hợp lệ, đã bỏ qua» (rose)
  11. «Danh sách bài viết bị hỏng, chưa bảo trì bài viết» (rose)
  - Không có phát hiện nào: «Không có lỗi» (thay «Không phát hiện lỗi.»).
- Thứ tự: đã xoá → phục hồi → sửa/đồng bộ → cảnh báo. Bỏ dòng cuối «Có mục đã phục hồi vào Nháp: anh xem lại rồi bấm Xuất bản.»
- «Có ảnh hoạt động thừa đã bị xóa»: code không có trường hợp xoá dữ liệu ảnh hoạt động thừa (ảnh lạc được phục hồi vào Nháp), nên dòng này không bao giờ hiện.
- Logic bật Xuất bản sau bảo trì không đổi. Chỉ client. `?v=maint-brief-20261215-1225` cho `js/admin-pure.js`.
- Test: `workers/site/admin-pure.test.mjs` cập nhật 3 test cũ và thêm 1 test (thứ tự, mỗi loại một lần, không còn chi tiết/nhắc Xuất bản, cảnh báo rose). Ảnh kiểm tra headless: `/workspace/maint-summary3.png`.

## Tóm tắt Bảo trì rút gọn, không chữ trong ngoặc (15/12/2026)

_(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 12:32, GMT+7)_

- Sếp Linh yêu cầu: khi hiện thì không có chữ trong ngoặc, và rút gọn câu ngắn hơn nữa. Giữ nguyên thứ tự, loại, màu và logic.
- Các dòng tóm tắt Bảo trì (`maintenanceSummaryLines`, `js/admin-pure.js`), theo thứ tự:
  1. «Đã bỏ bản nháp» — chỉ khi đã chọn bỏ nháp trước khi bảo trì.
  2. «Đã xóa file bài viết thừa»
  3. «Đã phục hồi ảnh hoạt động vào Nháp»
  4. «Đã phục hồi bài viết vào Nháp»
  5. «Đã sửa số bài kế tiếp»
  6. «Đã sửa bộ đếm tên file»
  7. «Đã đồng bộ R2/KV»
  8. «File bài viết bị mất» (rose)
  9. «Ảnh hoạt động bị mất» (rose)
  10. «File bài viết sai tên» (rose)
  11. «Danh sách bài viết hỏng» (rose)
  - Không có phát hiện: «Không có lỗi».
- Các hộp thoại Bảo trì khác (`js/maintenance-ui.js`) bỏ chữ trong ngoặc:
  - «Cần cập nhật Worker, merge vào main, rồi thử lại.»
  - «Không kiểm tra được bản nháp, lỗi <mã>. Thử lại sau.»
  - «Đang có thay đổi chưa xuất bản: <tên mục>. Bảo trì chỉ chạy trên bản Khách, nên phải bỏ hết bản nháp trước.»
  - «Worker chưa có chức năng Bảo trì mới, cần merge vào main.»
  - «Bảo trì lỗi: <mã>. Thử lại sau.»
  - «Bản nháp đã bị bỏ, một phần hoặc toàn bộ.»
- Chỉ client. `?v=maint-short-20261215-1232` cho `js/admin-pure.js` và `js/maintenance-ui.js`.
- Test: `workers/site/admin-pure.test.mjs` cập nhật câu chữ, thêm 2 test kiểm tra không có dấu ngoặc trong tóm tắt và trong các hộp thoại Bảo trì. Ảnh: `/workspace/maint-summary4.png`.

## Bảo trì chỉ dùng một khung busy (15/12/2026)

_(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 14:04, GMT+7)_

- Sếp Linh yêu cầu: chỉ cần 1 overlay busy xử lý hết các bước; các bước chỉ cần gạch đầu dòng, không đánh số; kết quả cũng trong busy, cũng gạch đầu dòng.
- Bỏ hộp thoại riêng `maint-overlay` trong `js/maintenance-ui.js`. Cả luồng Bảo trì nằm trong khung busy của admin:
  1. Bấm Bảo trì → mở khung busy, tiêu đề «Đang bảo trì», bước đầu «Kiểm tra bản nháp».
  2. Còn bản nháp → câu hỏi hiện ngay trong khung busy, tiêu đề «Đang có bản nháp», giữ nguyên câu chữ cũ không ngoặc: «Đang có thay đổi chưa xuất bản: <tên mục>. Bảo trì chỉ chạy trên bản Khách, nên phải bỏ hết bản nháp trước.» + ghi chú «Muốn giữ thay đổi thì chọn Hủy, Xuất bản trước rồi chạy Bảo trì sau.» Hai nút «Hủy, không bảo trì» và «Bỏ bản nháp và tiến hành bảo trì» màu đỏ.
  3. Xác nhận lần 2 cũng trong khung busy: «Xác nhận bỏ bản nháp», «Mọi thay đổi chưa xuất bản, kể cả ảnh và bài mới up, sẽ bị xoá và không lấy lại được.», «Chắc chắn bỏ bản nháp và tiến hành bảo trì?», cùng hai nút. Hủy đóng khung busy.
  4. Các bước gạch đầu dòng: «Kiểm tra bản nháp» ✓, «Bỏ bản nháp» nếu đã chọn, «Bảo trì ảnh hoạt động và bài viết».
  5. Kết quả trong cùng khung: «Bảo trì xong» / «Bảo trì chưa xong», danh sách tóm tắt gạch đầu dòng, nút Đóng. Đóng vẫn tải lại trang nếu đã bỏ nháp hoặc có phục hồi, không thì làm mới trạng thái Xuất bản như trước.
- Lỗi cũng trong khung busy, không ngoặc: Worker chưa có chức năng mới, không kiểm tra được bản nháp, còn bản nháp 409, lỗi chạy; mỗi lỗi có nút Đóng.
- `js/admin.js`: thêm `showBusyPrompt` hiện thông báo + nút trong khung busy, `closeBusy`; `beginBusySteps(steps, title, opts)` nhận `opts.bullets` để đổi danh sách bước sang `<ul>` gạch đầu dòng, chỉ Bảo trì dùng; khi đóng busy trả lại `<ol>`. Xuất bản giữ nguyên luồng và tóm tắt đánh số.
- CSS: `.admin-busy__prompt-*`, nút đỏ `.admin-busy__danger`. Chỉ client.
- `?v=maint-busy-20261215-1402` cho `css/styles.css`, `js/admin.js`, `js/maintenance-ui.js`.
- Test: `workers/site/admin-pure.test.mjs` thêm 2 test. Kiểm tra headless với Worker giả: `/workspace/maint-busy-q.png` câu hỏi bỏ nháp, `/workspace/maint-busy-confirm.png` xác nhận lần 2, `/workspace/maint-busy-steps.png` các bước gạch đầu dòng, `/workspace/maint-busy-result.png` kết quả; Xuất bản vẫn đánh số.

## Bảo trì: một câu hỏi bỏ nháp, «Danh sách bài viết hỏng, chưa phục hồi» (15/12/2026)

_(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 14:28, GMT+7)_

- **Câu hỏi khi còn nháp:** bỏ hai bước hỏi + xác nhận lần 2, chỉ còn một câu hỏi trong khung busy. Tiêu đề «Bảo trì trang web». Ba dòng: «Trang có nội dung nháp chưa xuất bản.» / «Bảo trì sẽ hủy bỏ các nội dung này.» / «Bạn có muốn tiếp tục bảo trì?». Nút «Tiếp tục» xanh, bỏ nháp rồi bảo trì; nút «Hủy» đỏ, đóng khung busy. Không liệt kê tên mục. `showBusyPrompt` nhận `lines` để mỗi câu một dòng.
- **«Danh sách bài viết hỏng, chưa phục hồi»:** thay «Danh sách bài viết hỏng». Worker coi danh sách hỏng khi file danh sách bài viết `essays/_index.json` trên R2, hoặc `essays/index` trên KV nếu R2 không có, đọc được nhưng không phải JSON có mảng `ids`. Khi đó Worker bỏ qua toàn bộ bảo trì bài viết, không sửa, không dựng lại, không ghi Nháp; ảnh hoạt động và bộ đếm vẫn bảo trì. Nên câu ghi «chưa phục hồi» là đúng.
- **«File bài viết bị mất»:** bài có trong danh sách bài viết, và: meta của bài liệt kê một khối chữ hoặc ảnh mà file không còn trên R2; hoặc bài không có meta đọc được và cũng không còn file nội dung nào. Bảo trì chỉ báo, không sửa.
- **«Ảnh hoạt động bị mất»:** list ảnh của một năm ghi tên ảnh mà file không còn trên R2; hoặc một năm có trong danh sách năm nhưng không có list ảnh và không có ảnh nào. Bảo trì chỉ báo, trừ khi năm đó cũng có ảnh lạc: khi đó list phục hồi vào Nháp bỏ luôn tên thiếu file, và không báo dòng này.
- Chỉ client. `?v=maint-prompt-20261215-1428` cho `js/admin-pure.js`, `js/admin.js`, `js/maintenance-ui.js`.
- Test: `workers/site/admin-pure.test.mjs` cập nhật câu chữ, thêm 2 test. Ảnh: `/workspace/maint-prompt2.png`, `/workspace/maint-result2.png`.

## Tóm tắt Bảo trì: file lạ trong thư mục bài (15/12/2026)

_(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 14:40, GMT+7)_

- Thay dòng «File bài viết sai tên» bằng mỗi thư mục bài một dòng rose: «Phát hiện file lạ trong essays/001/: abc.jpg, xyz.txt». Lấy từ `essays.invalidFiles` của Worker, dạng `{id, names}`. Các thư mục xếp theo số bài.
- Tối đa 10 tên; nhiều hơn thì ghi 10 tên đầu, rồi «, … tổng N file». Không dùng ngoặc.
- Dòng này nằm trong nhóm cảnh báo, sau «Ảnh hoạt động bị mất» và trước «Danh sách bài viết hỏng, chưa phục hồi». Đây là ngoại lệ duy nhất của quy tắc mỗi loại một dòng.
- Ảnh hoạt động: Worker bỏ qua file không phải ảnh/video trong `activity/{năm}/`, không báo lại, nên chưa có dòng «Phát hiện file lạ trong activity/…». Không đổi Worker.
- Chỉ client. `?v=odd-files-20261215-1439` cho `js/admin-pure.js`. Ảnh: `/workspace/maint-result3.png`.

## Tóm tắt Bảo trì: thêm chữ «Có» (15/12/2026)

_(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 14:43, GMT+7)_

- Hai dòng cảnh báo đổi thành «Có file bài viết bị mất» và «Có ảnh hoạt động bị mất», vẫn màu rose. Chỉ client.


## Bảo trì: báo file lạ trong ảnh hoạt động
_(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 14:48, GMT+7)_

- Worker workers/site/maintenance-plan.mjs: trong activity/{năm}/ chỉ file đúng mẫu photo_NNNNNNN.<webp|jpg|jpeg|png|gif|mp4|mov> mới được coi là ảnh; _list.txt và _meta.json bỏ qua.
- Mọi file khác, kể cả ảnh thật tên lạ như IMG_1234.jpg, được báo trong findings.photos.invalidFiles dạng {year, names}; không phục hồi vào Nháp, không xoá, không đổi tên. Năm chỉ có file lạ không được thêm vào danh sách năm.
- Trước đây: ảnh thật tên lạ bị phục hồi vào list Nháp; file không phải ảnh bị bỏ qua im lặng.
- Client js/admin-pure.js maintenanceSummaryLines: mỗi năm một dòng màu hồng "Phát hiện file lạ trong activity/2026/: a.jpg, b.txt", cắt ở 10 tên, nằm sau các dòng file lạ của bài viết.
- Cần merge vào main thì Worker trên Cloudflare mới có hiệu lực.

## Band admin: nhãn nháp và nút Admin
_(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 15:18, GMT+7)_

- Nhãn nháp trên cả 7 band admin đổi thành "Có thay đổi chưa xuất bản", viết hoa chữ C, canh trái, luôn một dòng; thiếu chỗ thì hiện "…".
- Bỏ bản rút gọn "có thay đổi" trên màn hẹp dưới 500px.
- Nút trên band luôn hiện "Admin", không còn tên đăng nhập. aria-label vẫn ghi tên mục, ví dụ "Admin — ảnh hoạt động".
- Đã kiểm tra bằng trình duyệt headless ở 1280px và 360px: cả 7 band đều đúng, chữ nằm một dòng.

## Overlay thông báo, bài viết, nút A cỡ chữ, Xuất bản trong khung busy
_(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 16:05, GMT+7)_

- Thêm và Sửa thông báo, Thêm và Sửa bài viết: bỏ nút Hủy. Foot thông báo chỉ còn Lưu; foot bài viết còn + Text, + Ảnh, Lưu. Thoát form bằng nút x hoặc Escape. Không có backdrop đóng trong các overlay này.
- Dirty: so sánh với bản chụp lúc mở form, form đóng sau khi Lưu xong. Thông báo tính tiêu đề, ngày đăng, hết hạn, loại, nội dung. Bài viết tính tiêu đề, ngày, chữ từng khối, thêm, xóa, đổi thứ tự khối và ảnh mới thêm.
- Có thay đổi thì x và Escape hỏi bằng window.confirm: "Có thay đổi chưa lưu. Đóng và bỏ thay đổi?". OK thoát form về danh sách và bỏ thay đổi, Cancel ở lại. Không thay đổi thì thoát ngay. Câu hỏi nằm ở DEFAULT_DISCARD_MSG trong js/admin-edit-in-overlay.js. Đang ở danh sách thì x đóng cả overlay như cũ.
- Nút A trong bài viết cho khách, js/main.js: ESSAY_FONT_SCALES = [1, 1.1, 1.25, 1.4, 1.6], bước 1 nhỏ nhất và mặc định, bấm 1 tới 5 rồi về 1. aria-label là "Cỡ chữ 1/5" tới "Cỡ chữ 5/5". Nút hiện chữ A, bên phải là + xếp trên −. Nút rộng và cao ít nhất 40px, biến --essay-header-a trong css/styles.css. Đã xem 160 phần trăm ở 360px: chữ xuống dòng, không tràn ngang.
- Xuất bản, js/publish-ui.js: không còn overlay riêng. Bấm Xuất bản mở khung busy: bước "Kiểm tra thay đổi", rồi câu hỏi tiêu đề "Xuất bản" có danh sách gạch đầu dòng chỉ các mục có thay đổi, nút xanh Tiếp tục và đỏ Hủy. Không có mục nào chép được thì chỉ có nút Đóng. Mint bot đổi mà tài khoản không phải linhhvd thì có ghi chú, và mục đó không nằm trong danh sách.
- Tiếp tục: các bước chạy dạng gạch đầu dòng, rồi kết quả cũng gạch đầu dòng, không đánh số. Lỗi hoặc hết giờ chờ cũng hiện trong khung này. Câu lỗi bỏ dấu ngoặc: "Thay đổi ở X chưa xuất bản được, có lỗi.".
- showBusyPrompt trong js/admin.js nhận thêm tùy chọn bullets. Chữ trong câu hỏi dùng font sans như phần kết quả.
- Test mới: workers/site/ui-overlays.test.mjs. Cần merge vào main thì mới lên trang thật; bản preview đã có.

## Dòng đỏ kích thước my-safe dưới logo khi đăng nhập
_(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 16:45, GMT+7)_

- Định nghĩa chế độ, Quy tắc 3: chỉ theo bề ngang my-safe. Hẹp ≤499px, TB 500–900px, Rộng ≥901px. Không phụ thuộc chiều cao, hướng màn hay loại con trỏ.
- JS: hằng số BP_NARROW_MAX_PX 499, BP_TB_MIN_PX 500, BP_TB_MAX_PX 900, BP_WIDE_MIN_PX 901 trong js/main.js, dùng qua matchMedia. narrowLayout dùng max-width 499.98px.
- CSS: min-width 500px, max-width 499px, max-width 499.98px, max-width 900px, min-width 901px, min-width 500px and max-width 900px. Khớp JS.
- Lưu ý: CSS và matchMedia đo bề ngang viewport. my-safe chỉ nhỏ hơn viewport khi ngang và có tai thỏ, lúc đó hai số có thể lệch nhau ở sát ngưỡng.
- Khi đã đăng nhập, có một dòng đỏ nhỏ ngay dưới logo header, dạng "1280 × 800 (Rộng)". Số đo là my-safe lấy từ window.mySafeViewportBox trong js/main.js: viewport trình duyệt, khi ngang và có tai thỏ thì trừ safe-area trái và phải. Chiều cao không trừ safe trên dưới. Làm tròn số nguyên.
- Cập nhật khi resize, đổi hướng màn hình và visualViewport resize. Ẩn khi đăng xuất. Đặt tuyệt đối nên không đẩy nội dung header.
- Code: js/admin.js syncViewportBadge, js/admin-pure.js viewportBadgeText, css/styles.css .viewport-badge. Test trong workers/site/admin-pure.test.mjs.

## Chat: header gọn theo chiều cao my-safe dưới 400px
_(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 17:42, GMT+7)_

- Quy tắc mới thay cho ngưỡng cũ: chiều cao my-safe dưới 400px thì header chat gọn, icon thu về còn chữ «Mint bot». Từ 400px trở lên thì header thường có icon.
- Đo bằng window.mySafeViewportBox().height trong js/main.js, làm tròn như dòng đỏ admin, nên số trên dòng đỏ dưới 400 nghĩa là gọn.
- Bỏ ngưỡng cũ 150px theo chiều cao history và bỏ 8px trễ. Đã xoá CHAT_COMPACT_MIN_LOG, CHAT_COMPACT_HYST và fullHeadH.
- Vẫn tính lại mỗi lần placeChat: mở chat, resize, visualViewport resize, bàn phím. Giữ nguyên các hiệu ứng bay, mờ dần và dock.
- Lưu ý iOS: my-safe lấy innerHeight/clientHeight, không lấy visualViewport. Khi bàn phím iOS mở, layout viewport thường không co, nên chiều cao my-safe thường không đổi và bàn phím không làm header chuyển sang gọn.
- Kiểm tra headless: 390×399 gọn, header 47.8px; 390×400 và 1280×800 header thường 80.9px; đổi cỡ qua lại 399/400 đổi đúng trạng thái.
- Lịch sử: ngưỡng cũ 150px ghi ở mục 13/12 17:55 bên trên, nay đã thay.

## Nút A cỡ chữ bài viết bằng đường kính nút X
_(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 17:56, GMT+7)_

- Nút A vuông trong khung xem bài viết, trước đây 46px, nay có cạnh bằng đường kính nút X.
- Nút X dùng --btn-round = 2.2rem, đo thực tế 40.47px ở cả Hẹp, TB và Rộng. --essay-header-a nay bằng --essay-header-btn, tức --btn-round, nên hai nút luôn bằng nhau.
- Chữ thu nhỏ theo tỉ lệ 2.2/2.5: chữ A từ 1.35rem xuống 1.19rem, dấu + và − từ 1rem xuống 0.88rem, khoảng cách từ 0.12rem xuống 0.1rem. Chữ vẫn nằm giữa nút.
- Hai nút cùng mép trên 0.65rem, cùng tâm dọc, cách nhau 9.2px như cũ.
- Kiểm tra headless 1280×800, 700×900, 390×844, 360×740: nút A 40.47×40.47, nút X 40.47×40.47.
- Test: workers/site/essay-font-btn.test.mjs; sửa kiểm tra cũ trong ui-overlays.test.mjs.
- Nút A nay tròn (`border-radius: 999px`), cùng đường kính và viền với nút X. Title overlay bài dùng `var(--serif)` và cùng `font-size: 1.4rem` với `.event-overlay__title` (cố định rem). Weight 560 vì Fraunces chỉ nạp mức đó. _(19/12/2026)_
- **Tin + bài (card và overlay):** title và nội dung dùng cỡ `rem` cố định, không `clamp`/`vw` theo màn. Card tin title `1.2rem` sans; card bài title `1.2rem`, excerpt `1rem`; body tin `1rem`. Popup/overlay title Fraunces `1.4rem`, body `1rem`. Ngày đăng `0.7rem` (card tin `.card__posted`, card bài, overlay tin, overlay bài). Overlay bài nội dung `calc(1rem × --essay-font-scale)` (nút A, 5 bước). _(19/12/2026)_

## Ẩn/hiện bài viết, bộ đếm số bài, thiếu bộ đếm, Bảo trì bộ đếm theo danh sách
_(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 21:33, GMT+7)_

**Ẩn/hiện bài viết**
- Danh sách bài ẩn: R2 `essays/_hidden.json` = `{ ids: ["002"], updatedAt }`, chỉ ở bản Khách. Không có bản nháp, không nằm trong meta hay index. Xuất bản không bao giờ chép hay ghi đè file này, kể cả khi lỡ có `draft/essays/_hidden.json`.
- Endpoint admin, env gốc không bọc nháp: `GET /api/essays/hidden` → `{ ids, published, corrupt }`; `POST /api/essays/hidden` `{ id, hidden: true|false }`. Đọc mới, ghi có điều kiện etag, thử lại 8 lần. Bài chỉ có ở Nháp → 409 `not_published`. Code: workers/site/essay-hidden.mjs.
- Khách: `GET /api/essays/index` bỏ id ẩn; `GET /api/essays/{id}/meta` của bài ẩn → 404. Admin đọc bằng phiên thấy đủ. Đọc thẳng R2 nên đổi là có hiệu lực ngay, không cần Xuất bản, kể cả khi đang có nháp. File media không chặn, theo ý Sếp Linh.
- Trang chính, khi đăng nhập: thẻ bài có nút mắt bên trái nút mở bài. Mắt mở = khách thấy; mắt gạch = đang ẩn, thẻ mờ có sọc; mắt nét đứt bị khoá = bài chỉ có ở Nháp, luôn hiện, không bấm được. Bấm mắt chạy khung busy bước «Ẩn bài viết» hoặc «Hiện bài viết», rồi kết quả gạch đầu dòng.
- Danh sách Quản lý bài viết: mắt chỉ để xem, bài ẩn mờ đi.
- Xuất bản mục Bài viết: id không còn trong index Khách bị bỏ khỏi danh sách ẩn. Bảo trì cũng dọn như vậy, dòng «Đã dọn danh sách bài ẩn» chỉ khi có dọn.
- Code client: js/main.js renderEssaySection; js/admin.js toggleEssayHidden, essayHiddenInfo, showCounterProblem; js/admin-essays.js renderList, assignRealEssayId; js/admin-pure.js essayEyeState, essayEyeSvg, essayHideResultLines; css/styles.css .article-card__eye, .article-card--hidden, .notices-admin-row__eye.

**Bộ đếm số bài `counters/essay.json`**
- Loại mới "essay" trong workers/site/counters.mjs, số 3 chữ số: 001, 002… Bài mới giữ số lúc Lưu lần đầu vào Nháp, không dùng lại. Lưu lỗi sau khi đã giữ số thì lần Lưu sau dùng lại đúng số đó.
- nextId: client vẫn ghi nextId = lớn nhất của nextId cũ và số bài + 1, nhưng không dùng để cấp số nữa. Giữ vì Bảo trì đọc nextId − 1 làm mốc dự phòng khi tạo lại bộ đếm, và index cũ vẫn hợp lệ.

**Thiếu bộ đếm**
- Cả 4 bộ đếm essay, essay-image, essay-text, photo: thiếu khoá → Worker trả 409 `{ error: "counter_missing" }`, không tự tạo. Hỏng → `counter_corrupt`. Khung busy admin báo «Mất bộ đếm, hãy chạy Bảo trì.», không ghi gì.

**Bảo trì: bộ đếm là bước cuối, theo danh sách, không quét file**
- photo: list ảnh từng năm, R2 và KV. essay-image, essay-text: parts trong meta bài, R2 và KV. essay: ids trong index và nextId − 1 ở R2 và KV, id bài ẩn trước khi dọn, id thư mục có meta.
- Nháp: Bảo trì chỉ chạy khi không còn nháp, nên Nháp là những list, meta, index chính lần đó vừa phục hồi vào Nháp.
- Thiếu → tạo lại = lớn nhất + 1, kho trống thì 1, dòng «Đã tạo lại bộ đếm». Hỏng hoặc thấp → nâng lên, dòng «Đã sửa bộ đếm tên file». Không bao giờ hạ. Đã bỏ counterMaxes, counterScanKeys, counterNumberOf.
- Ngoại lệ đã biết: số đã cấp mà file đã bị bỏ nháp hoặc xoá thì không còn trong danh sách nào; nếu sau đó bộ đếm mất, số đó có thể được cấp lại. Không trùng file đang có, chỉ có thể trùng ảnh cũ còn trong cache tối đa 60 giây. Index bài hỏng → bỏ qua phần bài, không dọn danh sách ẩn; bộ đếm số bài vẫn tính từ meta và bài ẩn. File `_hidden.json` hỏng → khách thấy mọi bài, nút mắt báo lỗi.

**Khởi động sau khi merge**: Sếp Linh chạy Bảo trì một lần. Bảo trì tạo `counters/essay.json` và mọi bộ đếm còn thiếu. Trước đó, Lưu bài mới sẽ báo «Mất bộ đếm, hãy chạy Bảo trì.».
- Test: workers/site/hide-essay.test.mjs; cập nhật counters.test.mjs, empty-state.test.mjs, maintenance.test.mjs, maintenance-plan.test.mjs.

## Reset từng mục + sửa thứ tự xóa
_(Chỉnh bởi Grok Bot (Coder) — 16/12/2026 05:13, GMT+7)_

**Reset** — menu `Reset` sau Bảo trì, chỉ admin full quyền `ADMIN_BOT_LOGIN` = linhhvd thấy; Worker chặn 403 `not_full_admin` với lsthuytien và người khác.
- Khung busy viền đỏ, 7 checkbox Home, Lời giới thiệu, Ảnh hoạt động, Thông báo, Lịch học, Bài viết, Mint bot; mặc định không chọn. Nút «Reset», «Sao lưu rồi Reset», «Hủy». Xác nhận lần 2 «Xóa sạch N mục? Không hoàn tác.» rồi mới chạy. Kết quả mỗi mục một dòng, Đóng thì tải lại trang.
- Endpoint, env gốc không bọc nháp: `GET /api/admin/reset` trạng thái + lần gần nhất; `POST /api/admin/reset` `{ sections, backup, confirm: "RESET" }`; `POST /api/admin/reset/step` làm tiếp. Mỗi lần gọi tối đa khoảng 40 thao tác, client gọi tới khi `done`. Code: workers/site/reset.mjs.
- Tiền tố từng mục, cả Khách lẫn `draft/`: home R2+KV `site/`; intro `intro/`; photos `activity/`; news KV `news/`; schedule KV `schedule/`; essays R2+KV `essays/` gồm cả `_hidden.json`; bot KV `bot/`.
- Thứ tự: sao lưu nếu chọn → xóa `draft/` → xóa Khách → index bài `{nextId:1, ids:[]}` ở R2 và KV, bộ đếm của mục về `{next:1}`, xóa `publish/progress/{mục}` → ghi `reset/last` `{at, login, sections, backup, counts}`.
- Khoá KV `reset/state`: còn khoá thì mọi PUT/POST/DELETE khác của /api trả 409 `reset_running`, trừ `/api/draft-ticket`; đọc vẫn được. Dừng giữa chừng thì mở lại Reset, khung hỏi «Chạy tiếp».
- Sao lưu rồi Reset: trước khi xóa, chép mọi object R2 và giá trị KV của mục chọn, Khách + Nháp, vào R2 `backup/YYYYMMDD-HHMMSS/r2/{khoá}` và `backup/…/kv/{khoá}`, giờ GMT+7, cuối cùng `manifest.json` có sections, số file, giá trị bộ đếm. Lỗi bất kỳ bước sao lưu → bỏ khoá, trả `backup_failed`, không xóa gì. Chưa có nút khôi phục.
- `backup/` không nằm trong tiền tố nào nên Reset, Bỏ bản nháp, Bảo trì, Xuất bản không đụng tới.
- Preview gọi Worker production nên Reset chỉ chạy được sau khi merge.

**Sửa thứ tự xóa**
- Xóa bài: `POST /api/essays/delete` `{ ids }` trên Nháp, ghi index không còn các id TRƯỚC rồi mới xóa thư mục bài; js/admin-essays.js dùng một lệnh này thay cho DELETE từng bài.
- Xóa ảnh: js/admin.js cfWriteKind cho file xóa chạy cuối, sau list năm và `_years.txt`; xóa list cả năm xếp cùng hạng list.
- Xuất bản: publish.mjs compareCopyKeys chép media trước, `_list.txt`/`_meta.json` sau, `_years.txt`/`_index.json` cuối. Tiến độ hỏng thì làm lại từ đầu.
- Bảo trì: ảnh `photo_NNNNNNN` trên Khách mà list năm không có thì XÓA, không đưa lại vào Nháp; dòng kết quả «Đã xóa N ảnh hoạt động không có trong danh sách năm …». An toàn: Bảo trì chỉ chạy khi không còn Nháp, và tên nào list Nháp còn nhắc thì giữ. Năm có ảnh mà mất hẳn list thì giữ file, chỉ cảnh báo. Năm có list nhắc ảnh nhưng thiếu trong `_years.txt` vẫn thêm năm vào Nháp như cũ.
- Test: workers/site/reset.test.mjs; cập nhật maintenance-plan.test.mjs, maintenance.test.mjs, hide-essay.test.mjs.

## Menu Admin + Danger zone: Backup riêng, Reset riêng
_(Chỉnh bởi Grok Bot (Coder) — 16/12/2026 07:42, GMT+7)_

- Menu: sau khi đăng nhập, mục `Admin` nằm ngay sau Logout, hiện với mọi admin canWrite. Bấm mở menu con theo thứ tự Bảo trì, Xuất bản, Danger zone. Desktop: dropdown dưới chữ Admin; menu điện thoại ≤900px: bung ngay trong menu, thụt vào. Bấm ra ngoài, Esc hoặc chọn một mục thì đóng menu con. Bỏ mục Reset cấp trên cùng.
- Bảo trì và Xuất bản giữ nguyên điều kiện hiện và cách chạy. Danger zone chỉ hiện với linhhvd; Worker vẫn chặn 403 `not_full_admin`.
- Các nút Admin của từng mục trang, thanh admin và nút Admin của bot dùng thuộc tính riêng `data-*-admin-manage`, không trùng với `data-admin-menu-toggle`.
- Danger zone: khung busy 3 nút Backup xanh, Restore cam mờ và khoá vì chưa làm, Reset đỏ, thêm Đóng.
- Backup hoặc Reset: hỏi «Bạn có muốn tiếp tục không?» Yes / No. No đóng khung. Yes mở chọn mục: 7 checkbox theo thứ tự trang Home, Lời giới thiệu, Ảnh hoạt động, Lịch học, Thông báo, Bài viết, Mint bot, điền theo cột, cột trái từ trên xuống rồi cột phải; điện thoại hẹp ≤420px một cột. Nút hành động chạy ngay, không hỏi lại. Hủy đóng về trang. Không chọn mục nào thì báo «Chọn ít nhất một mục.».
- Backup: `POST /api/admin/backup` `{ sections, confirm: "BACKUP" }`. Mỗi mục giữ tối đa một bản ở `backup/{mục}/`: `r2/{khoá}`, `kv/{khoá}` gồm cả `draft/`, và `manifest.json` có giờ, số lượng, giá trị bộ đếm. Bản mới ghi đủ vào `backup/_tmp/{mục}/` rồi mới thay: chép bản cũ sang `backup/_old/{mục}/`, xóa bản cũ, chép bản tạm sang `backup/{mục}/`, dọn tạm và bản giữ. Lỗi trước khi thay: xóa bản tạm, bản cũ còn nguyên. Lỗi khi thay: trả bản cũ về. Kết quả mỗi mục kèm giờ sao lưu; màn chọn Backup hiện giờ sao lưu gần nhất cạnh mỗi mục.
- Reset: `POST /api/admin/reset` chỉ reset, không còn tùy chọn sao lưu; bỏ nút «Sao lưu rồi Reset». Giữ khoá `reset/state`, «Chạy tiếp», thứ tự Nháp → Khách → hoàn tất, bộ đếm `{next:1}`, index bài trống, bỏ danh sách ẩn. Reset không chạm `backup/`.
- Backup và Reset không bao giờ gọi nhau. Hai việc dùng chung khoá `reset/state` nên không chạy chồng; `POST /api/admin/reset/step` chạy tiếp việc đang dở, trạng thái có `mode`.
- Lưu ý: bản sao lưu kiểu cũ theo giờ `backup/YYYYMMDD-HHMMSS/` nếu có vẫn nằm trong R2, không bị đụng tới.
- Test: workers/site/reset.test.mjs cập nhật cho Backup riêng, thay bản duy nhất, lỗi giữ bản cũ.

## Menu Admin và menu con: chữ đỏ
_(Chỉnh bởi Grok Bot (Coder) — 16/12/2026 09:05, GMT+7)_

- Mục Admin và menu con Bảo trì, Xuất bản, Danger zone dùng chữ đỏ trên desktop và điện thoại. Trên header trắng: Admin đỏ #e11d48. Trên header trong suốt với menu chữ trắng: Admin đỏ sáng #ff6b81 có bóng tối nhẹ. Menu con trên nền xanh đậm: đỏ sáng #ff7a8f. Hover/focus: đỏ đậm hơn hoặc sáng hơn, có viền focus đỏ. Xuất bản khi tắt vẫn mờ 45% như cũ.
- Chỉ đổi css/styles.css; ?v=admin-red-20261216-0900.

## Một màu đỏ menu admin, busy thống nhất, Danger zone nút đóng trung tính
_(Chỉnh bởi Grok Bot (Coder) — 16/12/2026 13:02, GMT+7)_

- Màu: Login, Logout, Admin và menu con Xuất bản, Bảo trì, Danger zone dùng cùng một mã đỏ #e11d48, màu đỏ của Admin khi bật, trên mọi nền: header trắng khi cuộn, header trong suốt trên ảnh nền với menu trắng, đen hoặc mint, menu con nền xanh đậm, menu điện thoại. Bỏ các sắc đỏ riêng từng mục và từng nền: đỏ mờ của Login/Logout, #ff6b81, #ff7a8f và các màu hover. Thêm bóng chữ trắng nhẹ để đọc được trên ảnh nền, mã màu không đổi. Hover/focus: vẫn #e11d48 và gạch chân. Xuất bản khi tắt vẫn mờ 45%. Quy tắc mới lặp `:root` để thắng các quy tắc màu menu theo nền.
- Thứ tự menu con: Xuất bản, Bảo trì, Danger zone.
- Busy thống nhất: khung busy của admin `[data-admin-busy]` trong js/admin.js là một kiểu duy nhất cho cả trang. Mọi bước hiện cùng lúc từ đầu: ○ chưa tới, … đang chạy, ✓ xong. Bước lỗi hiện ✕ đỏ kèm chữ «lỗi», và khi có kết quả lỗi thì danh sách bước vẫn hiện để thấy bước nào lỗi. Áp dụng cho lỗi Bảo trì, lỗi và hết giờ Xuất bản, lỗi Backup/Reset, lỗi ẩn/hiện bài viết, mất bộ đếm khi lưu. Lỗi Lưu/Xóa trong các cửa sổ quản lý vẫn báo bằng hộp thoại như cũ và đóng busy.
- Kết quả: nhiều dòng thì gạch đầu dòng; đúng một dòng thì chữ thường, không bullet. Nút Đóng của kết quả chuyển sang kiểu trung tính không màu.
- Mắt ẩn/hiện bài viết: đã hiện khung busy từ trước. Thêm chặn bấm lần hai khi lần trước chưa xong `eyeToggleRunning`. Các nút Lưu, Xóa trong cửa sổ quản lý đã có busy và bị khóa khi busy.
- Danger zone: Yes của Reset đỏ #c0392b, Yes của Backup xanh #2e8b57; «Chạy tiếp» cũng theo màu đó. Các nút đóng Đóng, No, Hủy dùng kiểu trung tính không màu; nút Đóng khi lỗi không còn màu chính.
- Không đổi lời gọi máy chủ. ?v=busy-20261216-1257.
- Test: workers/site/reset.test.mjs thêm test busy thống nhất, sửa kiểm tra thứ tự menu con.

## Busy: ba trạng thái bước với bullet đen, tick xanh, x đỏ
_(Chỉnh bởi Grok Bot (Coder) — 16/12/2026 14:42, GMT+7)_

- Toàn trang dùng một kiểu busy, khung busy của admin. Đầu mỗi bước chỉ có một trong ba dấu: • đen, ✓ xanh, ✕ đỏ. Bỏ dấu ○ chưa tới và dấu … đang chạy.
- Chưa làm: • đen + chữ đen thường. Đang làm: • đen + chữ đen đậm, sau chữ là dấu chấm chạy . .. ... lặp lại. Đã xong: ✓ xanh + chữ cùng màu xanh. Lỗi: ✕ đỏ + chữ cùng màu đỏ.
- Màu: đen #1c2c29, xanh #15803d, đỏ #c62828.
- Bỏ chữ «— lỗi» sau bước lỗi. Chi tiết lỗi vẫn nằm ở phần kết quả bên dưới danh sách bước như cũ.
- Dấu chấm chạy nằm trong ô rộng cố định 1.2em, chấm chưa hiện chỉ bị ẩn nên chữ và khung không xê dịch. Khi máy bật giảm chuyển động, prefers-reduced-motion, bước đang làm hiện «...» đứng yên.
- Bước «Hoàn thành» của Lưu/Xóa vẫn hiện số giây như cũ thay cho dấu chấm chạy.
- Không đổi lời gọi máy chủ. ?v=busy3-20261216-1440.
- Test: thêm 1 test trong workers/site/reset.test.mjs. Tổng 129/129 đạt.

## Busy chỉ có một bước: không bullet, không đậm
_(Chỉnh bởi Grok Bot (Coder) — 16/12/2026 14:54, GMT+7)_

- Khi khung busy chỉ có một bước, ví dụ bước kiểm tra lúc mở Xuất bản, Bảo trì, Danger zone, hoặc ẩn/hiện bài viết, Backup, Reset: bước đó hiện chữ đen thường, không có dấu đầu dòng, không đậm. Đang chạy vẫn có dấu chấm chạy . .. ...
- Nếu sau đó khung chuyển sang danh sách nhiều bước, áp dụng quy tắc ba trạng thái như cũ: ✓ xanh, • đen, ✕ đỏ.
- Nếu vẫn chỉ một bước và lỗi, danh sách bước vẫn hiện khi có kết quả lỗi: chữ đỏ #c62828, không dấu. Nếu thành công, kết quả thay danh sách bước bằng phần kết quả như cũ, nên không có lúc bước đơn hiện màu xanh; quy tắc chữ xanh không dấu vẫn có trong code nếu bước đơn ở trạng thái xong.
- Danh sách nhiều bước giữ nguyên.
- Không đổi lời gọi máy chủ. ?v=busy4-20261216-1452.
- Test: thêm 1 test trong workers/site/reset.test.mjs. Tổng 130/130 đạt.

## Bảo trì theo bước: ảnh hoạt động, bài viết, kiểm tra bộ đếm
_(Chỉnh bởi Grok Bot (Coder) — 16/12/2026 15:10, GMT+7)_

- Giao diện Bảo trì sau «Kiểm tra bản nháp» và «Bỏ bản nháp» nếu có, hiện cùng lúc ba bước: «Bảo trì ảnh hoạt động», «Bảo trì bài viết» gồm cả dọn bài ẩn, «Kiểm tra bộ đếm». Mỗi bước một POST /api/maintenance/run với { phase }. Bước lỗi hiện ✕ đỏ, các bước sau vẫn chờ, dừng tại đó.
- Worker: workers/site/maintenance.mjs thêm runMaintenancePhase. Không có phase thì chạy gộp như cũ, kết quả không đổi. Phase lạ trả 400 unknown_phase, không chạy gì. Mỗi bước tự kiểm tra đăng nhập qua api.js và khoá Backup/Reset 409 reset_running như mọi lệnh ghi.
- Bản nháp: bước ảnh từ chối draft_exists như bản gộp; khi bắt đầu thì ghi dấu KV maintenance/phases. Bước bài và bước bộ đếm nếu thấy dấu này thì vẫn chạy dù bước trước vừa phục hồi vào Nháp; không có dấu mà còn nháp thì draft_exists. Bước bộ đếm xong thì xoá dấu và ghi maintenance/last.
- Bước bộ đếm đọc mới lúc gọi: list ảnh, meta bài, index gồm nextId của Khách và của Nháp dưới draft/, danh sách bài ẩn. Không dùng ảnh chụp của bước trước. Bộ đếm chỉ tăng.
- Bước bài không dùng kết quả trong bộ nhớ của bước ảnh; dọn bài ẩn theo index Khách đọc lúc lập kế hoạch, như bản gộp.
- Tương thích Worker cũ: Worker cũ ở main 836cc82 bỏ qua body và chạy gộp, trả kết quả không có phase. Worker mới trả phase đúng tên bước và phases true. Giao diện gửi { phase: "photos" } trước; nếu phản hồi không có phase đúng như đã gửi thì coi là Worker cũ đã chạy gộp đủ: tick cả ba bước, dùng kết quả lần chạy gộp, không gọi thêm.
- ?v=bt5-20261216-1509. Test: workers/site/maintenance.test.mjs thêm 6 test. Tổng 136/136 đạt.

## Kết quả Bảo trì: lỗi, có mục mới trong Nháp, sạch
_(Chỉnh bởi Grok Bot (Coder) — 16/12/2026 15:27, GMT+7)_

- Yêu cầu của Sếp Linh: chạy Bảo trì mà có lỗi hay tạo nháp thì người dùng phải biết để kiểm tra ngay; chỉ khi không lỗi mới không cần làm gì.
- Lỗi, ở bất kỳ bước nào hoặc ở lần chạy gộp của Worker cũ: tiêu đề đỏ "Bảo trì chưa xong"; các dòng: bước lỗi, lỗi bằng lời tiếng Việt, các bước đã xong trước đó, phần trước đã đưa gì vào Nháp nếu có, việc cần làm. Danh sách bước vẫn hiện, bước lỗi có ✕ đỏ. Nếu bước trước đã đưa mục vào Nháp thì có thêm nút Xuất bản cạnh Đóng.
- Xong nhưng có mục mới trong Nháp: tiêu đề màu chú ý #b45309 "Bảo trì xong, có mục mới trong Nháp"; số mục theo mục: số năm ảnh được thêm vào danh sách năm trong Nháp, số bài được phục hồi vào Nháp; dòng nhắc kiểm tra rồi Xuất bản. Nút Xuất bản cạnh nút Đóng trung tính: tải lại trang rồi mở khung Xuất bản sẵn có MintPublish.open.
- Xong sạch: tiêu đề "Bảo trì xong, không cần làm gì thêm", các dòng kết quả như cũ, chỉ có Đóng.
- Worker: mỗi bước và lần chạy gộp trả thêm draftCounts { photos, essays }. photos là số dòng photos.restored, tức số năm được thêm vào _years.txt Nháp; essays là số dòng essays.restored. Trường mới không ảnh hưởng client cũ.
- Worker cũ ở main chưa có draftCounts: giao diện suy số mục từ photos.restored và essays.restored, đúng các dòng "Đã phục hồi … vào Nháp". Nếu phản hồi không có cả hai mảng này mà restored là true, hoặc không có mảng nào, giao diện hiện nhắc trung tính "Hãy kiểm tra mục Nháp để xem Bảo trì có đưa gì vào đó không" và vẫn hiện nút Xuất bản.
- Giữ quy tắc bullet: nhiều dòng thì có bullet, đúng một dòng thì không bullet. Chữ giao diện không có dấu ngoặc.
- js/admin.js: showBusySummary nhận opts.titleTone và opts.buttons; restoreBusyChrome xoá màu tiêu đề cũ.
- ?v=bt6-20261216-1522. Ảnh chụp: /workspace/bt6-error.png, bt6-drafts.png, bt6-clean.png, bt6-drafts-mobile.png. Test: maintenance.test.mjs thêm 2 test. Tổng 138/138 đạt.


## Kết quả Bảo trì ngay trong khung busy
_(Chỉnh bởi Grok Bot (Coder) — 16/12/2026 15:50, GMT+7)_

- Sếp Linh: đã bảo trì xong là xong, không có chuyện chưa xong. Bước nào có lỗi thì màu đỏ và ghi lỗi cùng đã xử lý thế nào, ngắn gọn. Không ghi chú thêm bên dưới, không overlay thêm.
- Kết quả nằm ngay trong khung busy, giữ danh sách bước, không có khung kết quả riêng. Tiêu đề "Bảo trì xong" khi chạy xong. Chỉ có nút Đóng; đã bỏ nút Xuất bản và việc mở Xuất bản sau khi tải lại.
- Bước không có vấn đề: ✓ xanh, chữ xanh. Bước tìm thấy vấn đề dữ liệu: ✕ đỏ, chữ đỏ, ngay dưới bước là dòng ngắn đỏ dạng vấn đề, đã xử lý. Nhiều dòng có bullet, một dòng không bullet.
- Một bước không chạy xong vì lỗi mạng hoặc máy chủ: bước đó đỏ với dòng "Mất mạng, chưa chạy" hoặc "Máy chủ lỗi, chưa chạy", các bước sau vẫn chờ, tiêu đề "Bảo trì dừng".
- Không kiểm tra được bản nháp lúc mở: bước Kiểm tra bản nháp đỏ ngay trong khung busy, tiêu đề "Bảo trì dừng".
- Worker cũ chạy gộp: chia photos, essays, counters của kết quả gộp về ba bước.
- js/admin.js thêm showBusyStepsResult. Server giữ nguyên draftCounts và findings.
- ?v=bt7-20261216-1550. Test 138/138 đạt.


## Màu menu con Admin
_(Chỉnh bởi Grok Bot (Coder) — 16/12/2026 16:19, GMT+7)_

- Sếp Linh: menu phụ Xuất bản màu xanh lá, Bảo trì cam, Danger zone đỏ.
- Xuất bản #15803d, xanh tick bước, đạt 5.02:1 trên nền trắng. Xanh nút Backup #2e8b57 chỉ đạt 4.25:1 nên không dùng.
- Bảo trì #c2410c. Cam nút Restore #e67e22 chỉ đạt 2.85:1 trên nền trắng nên dùng cam đậm hơn cùng tông, đạt 5.18:1.
- Danger zone #e11d48 như cũ, 4.70:1. Login, Logout, Admin vẫn đỏ #e11d48.
- Nền menu con cũ rgba(20, 56, 51, 0.7) làm xanh lá và đỏ khó đọc, khoảng 1:1 đến 3:1 tùy ảnh phía sau. Đổi nền sang trắng #ffffff, viền rgba(28, 44, 41, 0.14), bóng nhẹ, cả máy tính lẫn điện thoại. Trên điện thoại menu con là khối trắng bo góc thụt vào dưới Admin.
- Hover/focus: giữ nguyên màu của mục và gạch chân, bỏ nền sáng khi hover. Viền focus theo màu mục. Xuất bản khi tắt vẫn mờ 45%.
- ?v=sub-20261216-1618.


## Backup chặn khi còn nháp, chỉ lưu bản Khách
_(Chỉnh bởi Grok Bot (Coder) — 16/12/2026 17:25, GMT+7)_

- Sếp Linh, 16/12/2026: Backup bị chặn khi còn bất kỳ bản nháp nào trên trang, ở bất kỳ mục nào, kể cả mục không chọn sao lưu. Cùng quy tắc với Bảo trì.
- Server: startBackup liệt kê mọi khoá draft/ ở R2 MINT_MEDIA và KV MINT_DATA bằng listDrafts của maintenance.mjs. Còn khoá thì trả 409 drafts_exist kèm drafts và draftKeys r2, kv, total; không ghi reset/state, không tạo bản sao lưu. Kiểm tra cả khoá draft/ ngoài các mục xuất bản.
- backupTasks bỏ các bản chép tiền tố draft/. Backup chỉ chép bản Khách. manifest.json vẫn ghi bộ đếm như cũ. essays/_hidden.json vẫn được chép vì nằm dưới essays/.
- Reset không đổi: vẫn chạy khi còn nháp và xóa cả Nháp lẫn Khách.
- Giao diện js/reset-ui.js: sau khi chọn mục và bấm Backup, bước đầu là Kiểm tra bản nháp trong khung busy, một bước nên chữ thường, không dấu đầu dòng, không đậm. Kiểm tra bằng GET /maintenance, cùng nguồn đếm nháp với Bảo trì, Worker production hiện tại đã có. Còn nháp thì hiện Backup chưa chạy với câu Còn bản nháp chưa xuất bản. Hãy Xuất bản trước rồi Backup lại. và nút Đóng, không chạy Backup. Nếu Worker trả 409 drafts_exist thì báo như vậy. Không kiểm tra được thì vẫn gọi Backup để Worker tự quyết.
- Tương thích: trang preview gọi Worker production. Trước khi merge, Worker cũ không tự chặn, nhưng giao diện mới đã kiểm tra qua GET /maintenance nên vẫn chặn được. Worker cũ cũng không trả drafts_exist.
- Dòng thông tin Danger zone (menu): `Backup chỉ lưu các mục được chọn.` · `Restore chỉ phục hồi các mục được chọn.` · `Reset chỉ xóa sạch mục được chọn.` Busy chạy: `Đang backup|restore|reset … các mục được chọn …` (xem `js/reset-ui.js`). _(Chỉnh copy 21/12/2026)_
- Restore chưa làm. Khi làm, Restore phải theo cùng quy tắc: chặn nếu còn bất kỳ bản nháp nào ở bất kỳ đâu; xóa bản Khách của các mục được chọn; ghi đè bằng bản sao lưu; đặt bộ đếm về giá trị đã sao lưu.
- ?v=bk-20261216-1725. Test 141/141 đạt.


## Một lớp kiểm tra nháp, giờ Xuất bản theo mục, Backup giữ giờ Xuất bản, Restore
_(Chỉnh bởi Grok Bot (Coder) — 16/12/2026 17:52, GMT+7)_

- Sếp Linh, 16/12/2026: chỉ một lớp kiểm tra nháp ở Worker. Backup chỉ một bản mỗi mục, bản mới đè hết bản cũ. Xuất bản ghi dấu thời gian; Backup giữ thời gian này chứ không phải giờ sao lưu. Backup và Restore chỉ áp dụng cho mục được chọn. Restore so giờ bản Khách với bản sao lưu; mục chưa có bản sao lưu thì không chọn được. Restore là ghi đè thuần: không tạo hay sinh lại gì mới.
- Bỏ bước Kiểm tra bản nháp qua GET /maintenance ở giao diện Backup. Worker trả 409 drafts_exist thì giao diện hiện Backup chưa chạy hoặc Restore chưa chạy.
- Giờ Xuất bản: publishStep xong một mục thì ghi KV publish/last/{mục} = giờ ISO. Khoá nằm ở bản Khách, không thuộc draft/ và không nằm trong tiền tố dữ liệu của mục nào, nên Bỏ bản nháp, Bảo trì và Xuất bản mục khác không xoá. Reset mục thì xoá khoá của mục đó. Mã mục Xuất bản trùng mã mục Danger zone: home, intro, photos, schedule, news, essays, bot.
- Backup: manifest.json thêm publishedAt là chuỗi nguyên văn của publish/last/{mục}, null nếu chưa có; createdAt vẫn giữ làm thông tin phụ. Backup chép thêm file bộ đếm của mục vào backup/{mục}/r2/counters/… và publish/last/{mục} vào backup/{mục}/kv/publish/last/{mục}. GET /api/admin/reset trả thêm backups.{mục}.publishedAt, complete, live là giờ Xuất bản Khách từng mục, restore true.
- Restore mới: POST /api/admin/restore { sections, confirm: "RESTORE" }, chỉ linhhvd như Backup và Reset, không token 401. Còn khoá draft/ bất kỳ thì 409 drafts_exist. Đang có việc dở thì 409 reset_running. Mục không có manifest complete, hoặc còn backup/_tmp hay backup/_old của mục, thì bị từ chối no_backup; không còn mục nào thì 409 no_backup.
- Restore mỗi mục: xoá các tiền tố Khách R2 và KV của mục; chép backup/{mục}/r2/{tiền tố} về R2 và backup/{mục}/kv/{tiền tố} về KV, nguyên văn; bản Nháp trong bản sao lưu cũ bị bỏ qua, không bao giờ ghi vào draft/. Bộ đếm của mục và publish/last/{mục}: chép nguyên văn file đã lưu; bản sao lưu cũ chưa có file thì dùng nguyên văn chuỗi trong manifest; không có ở cả hai thì xoá khoá Khách cho khớp bản sao lưu. Không dựng lại index, không đặt lại bộ đếm, không ghi giờ hiện tại. Tiến độ và khoá nằm ở reset/state; xong thì ghi restore/last.
- Restore chạy theo lô như Backup và Reset, dùng chung khoá reset/state và /api/admin/reset/step. Lỗi giữa chừng: khoá còn nguyên, mục đang làm có thể đã bị xoá một phần hoặc chép lại một phần, mọi lệnh ghi khác trả 409; mở lại Danger zone để Chạy tiếp, việc dở làm lại từ bước đang làm. backup/ không bị đụng tới.
- Giao diện Restore trong Danger zone: Yes đỏ; danh sách mục một cột, mỗi mục có Khách và Backup là giờ Xuất bản GMT+7, không có giờ thì không rõ, chưa có bản sao lưu thì chưa có và ô chọn tắt. Một bước busy Ghi đè bản Khách bằng bản sao lưu. Worker cũ chưa có restore thì nút Restore tắt và dòng Restore chưa có trên máy chủ.
- ?v=rs-20261216-1752. Test 148/148 đạt.


## Mục Khách đang trống thì không Backup, không Reset
_(Chỉnh bởi Grok Bot (Coder) — 16/12/2026 20:44, GMT+7)_

- Sếp Linh, 16/12/2026: nếu mục mà Khách đang trống thì không reset được, checkbox mục đó khi reset phải disable, chỉ reset mục đang có dữ liệu. Áp dụng cả cho Backup để bản sao lưu trống không đè bản tốt. Restore không đổi.
- Định nghĩa trống, chỉ xét bản Khách, không tính Nháp, bộ đếm, publish/last:
  - Home: không có file nào dưới site/ và site/appearance.json thiếu hoặc chỉ là mặc định logo, nav, slogan trắng.
  - Lời giới thiệu: intro/about, intro/message, intro/active thiếu hoặc trắng, và không có file nào dưới intro/.
  - Ảnh hoạt động: không có năm trong _years.txt hoặc activity/years, không có list năm nào có tên ảnh, không có file ảnh photo_.
  - Lịch học: không có khoá KV schedule/ nào có nội dung, hoặc schedule/csv chỉ có dòng tiêu đề.
  - Thông báo: không có khoá KV news/ nào có nội dung, hoặc news/json không có tin nào.
  - Bài viết: index không có bài, và không có file nội dung hay meta dưới essays/. essays/_hidden.json không tính.
  - Mint bot: bot/prompt thiếu hoặc trắng. Model không tính.
- Worker: GET /api/admin/reset trả thêm liveEmpty theo mục. POST backup và reset bỏ qua mục trống được gửi lên; không còn mục nào thì 409 section_empty, không ghi reset/state.
- Giao diện: ở màn chọn Backup và Reset, mục trống bị tắt ô chọn, kiểu mờ giống Restore; có dòng Mục đang trống thì không chọn được. Worker cũ không có liveEmpty thì ô chọn như trước. Gặp 409 section_empty thì kết quả ghi Backup hoặc Reset không chạy vì mục đã chọn đang trống.
- ?v=es-20261216-2044. Test 151/151 đạt.

## Bot đọc thông báo và bài viết
_(22/12/2026)_

- `GET /bot` vẫn dùng `env` gốc, chỉ bản Khách: KV `news/json` (full id, title, date, expires, body, color nếu có) + tiêu đề bài hiện. Không đọc `draft/`. Không sửa KV `bot/prompt`.
- Còn hạn: hôm nay (Asia/Ho_Chi_Minh) ≤ hết ngày `expires` d/m/y. Thiếu hoặc sai `expires` = hết hạn. Tin hết hạn vẫn gửi bot, kèm nhãn HẾT HẠN.
- Bài ẩn (`essays/_hidden.json` + `readHidden` / `filterIndexText`): không gửi tiêu đề, không đọc meta/nội dung.
- Lượt Gemini 1: prompt + full thông báo + tiêu đề (id + ngày). Khách hỏi nội dung một bài thì model trả `READ_ESSAY:<id>` (không gửi khách). Worker đọc đúng bài hiện, gọi lượt 2 với các part `.txt`. Id lạ / bài ẩn → «không có trên trang», không đọc. Bài không `.txt` hoặc `.txt` trống → «Bài không có nội dung text» (kèm số ảnh/video nếu biết).
- Trần 100.000 token: hướng dẫn + lịch + full thông báo + tiêu đề + nội dung bài đang đọc luôn giữ; vẫn cắt lịch sử chat cũ.
- Test: `workers/site/bot-knowledge.test.mjs`. Worker production chỉ đổi khi merge `main`.

## Bot: READ_ESSAY chắc hơn, lịch đối chiếu tin, rate limit
_(23/12/2026)_

- Thông báo vẫn gửi full + nhãn CÒN HẠN / HẾT HẠN; không lọc tin hết hạn; không rút còn title + body. Không đổi cơ chế `now`. Không sửa KV `bot/prompt`.
- Khi câu hỏi nhắc tên/chủ đề trùng bài hiện: model bắt buộc `READ_ESSAY:<id>`, không trả «không có thông tin» trước khi đọc. Nếu lượt 1 không trả tín hiệu mà câu hỏi khớp tiêu đề bài hiện (chữ thường, bỏ dấu; nhiều khớp thì tiêu đề dài hơn), Worker tự đọc bài đó cho lượt 2. Không đọc bài ẩn.
- Trả lời khách về bài: tên bài + ngày đăng; không hiện mã id nội bộ. Id vẫn nằm trong ngữ cảnh để `READ_ESSAY`.
- Báo lịch: nói lịch cố định đang áp dụng; luôn đối chiếu nội dung tin CÒN HẠN (đúng thời gian ghi trong tin); không gộp ngày nghỉ tuần với kỳ lễ chưa tới; tin hết hạn không đổi lịch đang áp dụng.
- `GET /bot?dbg=1` chỉ `{ answer }`. Rate limit ~18/phút/IP: binding `BOT_RATE_LIMITER` trong `wrangler.toml` (có hiệu lực khi deploy `main`); không có binding thì đếm trong isolate. Vượt hạn: câu lịch sự, không gọi Gemini.
- Trả lời khách về thông báo: lời thường (tiêu đề, nội dung, còn hạn hoặc đã hết hạn). Không in nhãn CÒN HẠN / HẾT HẠN, không đọc trường thô id / expires / color. Ngữ cảnh vẫn gửi full tin + nhãn hạn. Không lọc câu trả lời.

## Chat lưu phiên + webhook admin
_(25/12/2026)_

- R2 `chat/sessions/{id}.json` + index. `POST /api/chat/message` tạo/lưu phiên. `GET /bot` không `session_id` giữ tương thích cũ.
- Webhook 1 lần/phiên khách: `MINT_ADMIN_WEBHOOK_URL` (+ HMAC optional). Bearer admin → `admin_test`, không webhook, không list khách.
- Admin đọc (`requireAdmin`, `linhhvd` + `lsthuytien`): `GET /api/chat/sessions`, `GET /api/chat/sessions/:id/messages?after=`. Polling, không WS. Không API admin gửi tin vào phiên khách.
- UI: `js/chat-admin-ui.js` + khóa band `js/bot.js`. Chi tiết `workers/site/README.md`.
