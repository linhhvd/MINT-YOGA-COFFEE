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

| Nhánh | Vai trò |
|-------|---------|
| **`main`** | Bản đã publish / deploy (Cloudflare `main`). |
| **`unpublished-version`** | **Một nhánh duy nhất** cho mọi sửa đang chờ — agent + local commit/push ở đây. |
| `cursor/*` (cũ) | Nhánh Cloud Agent từng task — **không dùng nữa**; dọn bằng script bên dưới. |

### Quy tắc cứng (Cloud Agent / Cursor)

1. **Luôn** làm trên **`unpublished-version`** — **cấm** tạo nhánh khác (`cursor/…`, feature branch, v.v.).
2. Xong việc có nghĩa → **được phép tự commit + push** `origin unpublished-version` (preview GitHub tự chạy sau push).
3. **Không tạo PR** khi đang sửa hoặc vừa push. **Chỉ** khi user bảo merge / xuất bản: tạo **đúng 1 PR** `unpublished-version` → `main` rồi merge ngay. Không mở PR trước để chờ.

**Quy trình**

1. Checkout: `git checkout unpublished-version && git pull origin unpublished-version` (lần đầu: `git fetch origin && git checkout -b unpublished-version origin/unpublished-version` hoặc tạo từ `main` rồi push `-u`).
2. Sửa → commit → `git push origin unpublished-version`. Không tạo PR.
3. Khi user bảo merge: tạo 1 PR **`unpublished-version` → `main`**, merge, rồi tiếp tục làm trên `unpublished-version`.
4. **Preview UI (GitHub only):** nhánh `unpublished-version` → Pages / workflow — URL https://linhhvd.github.io/MINT-YOGA-COFFEE/ . **Production (CF only):** `main` — `docs/hosting-split.md`, `docs/github-pages-preview.md`.

**Dọn nhánh remote thừa** (giữ `main` + `unpublished-version`):

```bash
bash scripts/cleanup-remote-branches.sh --dry-run   # xem trước
bash scripts/cleanup-remote-branches.sh --execute  # xóa trên origin
```

Tùy chọn giữ thêm: `KEEP_BRANCHES=ten-nhanh bash scripts/cleanup-remote-branches.sh --dry-run`

**Local:** sau khi dọn remote: `git fetch origin --prune`; xóa nhánh local cũ: `git branch | grep -E '^  cursor/' | xargs -r git branch -D` (Linux).

## Cloudflare MCP (agent ↔ tài khoản)

- **Repo:** `.cursor/mcp.json` — MCP `cloudflare` → `https://mcp.cloudflare.com/mcp` (OAuth trên Cursor lần đầu dùng tool).
- **Quy ước:** code vẫn trên Git (`unpublished-version`); **chỉ** gọi MCP/API Cloudflare khi user yêu cầu rõ (xem build, KV, tạo tài nguyên…). Rule: `.cursor/rules/cloudflare-agent.mdc`.
- **Ví dụ hữu ích:** đối chiếu **KV production** với API live (vd. `site/appearance.json` vs `GET …/api/site/appearance`) và **thời điểm deploy** Worker — không cần `wrangler login` trên máy agent.
- **Skills (local, không commit):** `npx -y skills add cloudflare/skills --skill '*' --yes` → `.agents/` (gitignore).

## Module map

- `docs/site-template.md` — **template duy nhất**: **Quy tắc 0–3**; Phần 0 kiến trúc GH/CF; A–G; **Quy tắc 1. Overlay-scrim-lock**; **Phần D1.1** list↔form sửa admin. Helper `js/pointer-activate.js`, `js/page-scroll-lock.js`, `js/d0-cluster.js`, `js/window-stack.js`, `js/admin-edit-in-overlay.js`. Layout 3 case Mint: `.cursor/rules/responsive.mdc`.
- `index.html` — toàn bộ nội dung
- `css/styles.css` — giao diện
- `js/site-appearance.js` — KV giao diện hero/header (`MintSiteAppearance`)
- `js/hero-image.js` — hero theo hướng cửa sổ: ngang `hero-landscape` cạnh dài ≤2560, dọc/vuông `hero-portrait` ≤2800; thiếu thì `site/hero.webp`. Nút Ảnh ngang chỉ nhận rộng > cao; Ảnh dọc chỉ nhận rộng ≤ cao
- `js/image-encode.js` — nén ảnh admin dùng chung: WebP; Safari (không encode WebP, `toBlob` ra PNG nặng) thì JPEG. Tên file vẫn `.webp`, `Content-Type` theo định dạng thật. Upload: `putMediaBytes` (nhị phân, thử lại 3 lần khi rớt mạng/5xx; Worker cũ trả 400 thì gửi lại JSON base64). Hero, giới thiệu, bài viết: nén 1 ảnh lúc chọn, lớp phủ busy chỉ dòng «Đang xử lý ảnh…» (khóa như busy 5 bước, không vào 5 bước, không đụng khóa cuộn). Ảnh hoạt động vẫn nén trong bước Chuẩn bị
- `js/main.js` — menu, lịch/tin/bài/ảnh/thư qua `MintDataApi` (KV/R2)
- `js/bot.js` — Mint bot UI. Lời chào code đúng 1 lần («Em là bot của Mint») lúc tải trang. Mọi câu khách → Worker `GET /bot`. Lịch client chỉ khi AI lỗi
- `workers/github-oauth-exchange/` — Worker: `/exchange` + `/bot` + `/api/*`. Mô hình KV `bot/model` (mặc định `gemini-3.1-flash-lite`). Đầu vào tối đa 100.000 token. Hướng dẫn và lịch luôn giữ. Chạm trần thì bỏ khoảng nửa chat cũ. Không trần đầu ra. 429/TPM/RPM xoay hai key. Knowledge: KV `bot/prompt` + `schedule/csv`. README deploy + `wrangler secret`.
- `bot/Code.gs` — DEPRECATED (tham chiếu); không deploy Apps Script.
- `img/logo-white.png` — logo trắng trên header khi đầu trang. `img/logo-teal.png` — logo `#0D9488` khi header cuộn/thu gọn và ở footer. `img/logo-mint.png` giữ trong repo.
- `img/mint-bot.png` — robot xanh lá mint, lá có cuống ở trên đầu, lắc sau mỗi lần chớp mắt, nền trong suốt, nút giữa mục liên lạc
- `img/favicon.png` — icon tab

## Quyết định

- **Đồng bộ toàn trang:** UI/hành vi tương tự → dùng cùng quy luật (pad, overlay, nút, band, scroll…). Agent **hỏi user trước** khi làm nếu phát hiện pattern đã có / có thể reuse (xem `.cursor/rules/consistency.mdc`).
- **Đóng popup → đúng chỗ:** mở popup/overlay của phần nào thì thoát vẫn ở chỗ đó (guest: lock chỉ `overflow`, đóng không `scrollTo`). Admin F5: nhớ `scrollY` lúc mở overlay (`mint.admin.scrollY`), sau load trả về đúng pixel đó — không kéo lên đỉnh section.
- **Resize / xoay:** nhớ section đang xem (spy dưới header); sau khi đổi **bề ngang** hoặc orientation → `scrollPageToSection(..., "auto")` lại (đỉnh sát header). Đổi cao alone (thanh URL / bàn phím) không neo lại. Popup đang mở (scroll lock) → bỏ qua.
- **Admin = guest (parity):** UI/action giống nhau trừ danh sách “admin có thêm”. Hiện: (1) viền trang đỏ 2px; (2) **Quản lý ảnh** (thêm nhiều ảnh một lần); (3) **Quản lý thông báo**; (4) **Quản lý lịch học**; (5) **Quản lý giới thiệu** (radio Về chúng tôi/Thông điệp; checkbox Ảnh nền + Portrait; Chọn ảnh dọc, WebP cạnh dài ≤1024; **Màu chữ** Đen/Trắng/Xanh như slogan hero, lưu `ink` trong `intro/media.json`; **Viền ảnh portrait** Viền / Không viền / Mờ, lưu `edge`; chữ radio Viền và Đen/Trắng/Xanh cùng kiểu Về chúng tôi; Viền lấy đúng màu chữ (trắng kem / đen / xanh); thiếu file hoặc lỗi tải = như không tick; nền xanh ở CSS); (6) **Quản lý bài viết** (thêm / sửa / xóa; **Thêm ảnh** = 1 ảnh / lần / khối, cạnh dài ≤**1024px**, lưu **WebP** q 0.82 (ảnh nhỏ hơn giữ số px)); (7) **Ảnh nền** — nút **Ảnh ngang** / **Ảnh dọc** cùng cỡ (ngang chỉ nhận rộng > cao, dọc chỉ nhận rộng ≤ cao; `PUT /api/media/hero/landscape|portrait`; thiếu thì GET `/api/media/hero`); (8) **Quản lý bot** (ô mô hình Gemini `GET/PUT /api/bot/model` → KV `bot/model`, mặc định `gemini-3.1-flash-lite`; nội dung hướng dẫn `GET/PUT /api/bot/prompt` → KV `bot/prompt`). User chỉnh **không** nói “chỉ admin” → áp dụng chung. Viền đỏ **không** đè overlay/nút chung (z dưới `--overlay-shell-z`). Rule: `.cursor/rules/admin-guest-parity.mdc`.
- **Màu CSS:** biến trong `:root` — `--rose` (đỏ đậm: viền admin, nút nguy hiểm/Quản lý ảnh), `--rose-muted` (đỏ mờ: Login/Logout, chữ lỗi), `--rose-soft` (nền đỏ nhạt nếu cần). Teal/clay/ink giữ `--teal` / `--clay` / `--ink`. Thanh cuộn mọi ô = `scrollbar-width: thin`. Trang (`html`) = `--scrollbar-page` mint. Ô con: `--scrollbar-on-light` xám trên nền sáng, `--scrollbar-on-dark` trắng kem trên nền tối; không đổi overflow. Login → `Login`; đã login → `Logout` (không kèm tên admin).
- Không bịa bài viết. Chỉ đưa chữ đã đọc được trên site cũ. Ba bài dạng ảnh (Drishti, lời tri ân, liên kết cơ thể) chưa đưa lên trang.
- **Markdown (view):** `appendMarkdownBody` — **GFM** (marked) + `breaks` + DOMPurify; màu `{xanh}`…`{mo}`. **Tiêu đề** tin/bài = ô riêng; trong **nội dung**, `#` / `##` / `###`… render heading GFM như thường. Admin: text thuần; tiêu đề tin/bài + ô lịch = một dòng.
- **Tiêu đề tin / bài:** quy tắc chung Phần G (`docs/site-template.md`) — mốc **90**; không `maxlength`; «Dư N» = lố (ẩn N=0; đỏ N>0); Lưu lố → chặn. Card view: title ≤ 2 dòng + `…`. Bản cũ: admin tự rút ngắn rồi Lưu lại.
- **Ngày edit (d/m/y):** mọi ô ngày (tin: đăng + hết hạn; bài: đăng) — sai format → `alert("Sai định dạng ngày.")`; hết hạn ≤ đăng → `alert("Ngày hết hạn phải sau ngày đăng")`.
- **Thông báo:** `data/thông báo/thông báo.json` = `{ nextId, items }` (mảng **mới→cũ**, không sort lại; id số tăng mãi qua `nextId`, xóa khỏi JSON không tái dùng). Mỗi tin bắt buộc `{ id, title, date, expires, body }` + `color?` (`G`|`P`|`O` = sự kiện; không = kem/thường). `expires > date` (d/m/y). Card + popup theo màu tin; còn hạn giữ màu bình thường (kể cả tin cũ hơn); hết hạn = nền màu gốc mờ + chữ xám (vẫn trong list). Lead = mới nhất + đúng màu. Hiện 3 tin mới nhất; tin cũ chưa vào cửa sổ cho đến khi nhấn. Chữ “Xem thông báo cũ hơn…” / “Ẩn bớt thông báo…” **ngoài** band. Hẹp: 1 cột, tối đa 1 card mở; load 3 card; xem cũ / thu gọn như trước. TB+rộng: lead trái luôn mở (min ≈ 4.5 card đóng) + cửa sổ phải bám lead; tối đa 1 card phải mở. Lead **không** viền mint.
- Bài viết: UI xếp **mới→cũ theo ngày đăng** (`meta.date` / cột ngày CSV; cùng ngày → id lớn trước). CF `essays/_index.json` + meta; fallback `_list.csv` `title;ngày;file;file;…`. Card: tiêu đề tối đa **2 dòng** rồi `…`; ảnh đầu (webp/jpg…) + text đầu (cắt); chỉ mp4 → thumb logo xám; **card vuông** (cao = rộng cột); có media thì ngang ảnh/text **75/25** (trên/dưới), đứng **50/50** (trái/phải), ảnh `cover` (crop một chiều); nền paper, viền trên, **bo góc 0.7rem**; TB+rộng cột không ngăn (chỉ khoảng thở). Overlay hẹp: file theo thứ tự CSV; TB+rộng: trái txt, phải ảnh/video; khoảng hở đứng giữa các phần trong mỗi cột đều nhau (`gap`). Thiếu file: `<not found>` / `<img not found>` / `<mp4 not found>`. Lưới **w 18→25rem** (viewport 390→1920); **card vuông**; gap ngang 1→2ch, dọc 2ch; cột n|n+1 (n≤2: >80% w); thumb ảnh w 8→14rem, gap 1px, ngưỡng 50%: band **5+⅓ hàng** + cuộn; gap dọc 2ch; lazy thumb **±1 hàng**; không “Xem thêm”.
- Lịch học lấy từ `data/lịch học/lịch học.csv`. Chỉ Ms. Thủy Tiên. Không ghi Yoga 1 hay Yoga 2. Mint bot chỉ dùng `data/prompt min bot.txt` và CSV lịch, không đọc Google Sheet. Hẹp + trung bình: xếp từng ngày. Rộng: bảng tuần như hiện tại. Hàng cuối không có viền dưới (mọi cỡ).
- **Lịch học — format cố định** (branch `coder/schedule-popup-simplify`): CSV giữ 6 cột ngày (Thứ hai … Thứ sáu, **Thứ bảy & CN gộp 1 cột** — user chốt giữ gộp), 2 ca **Sáng** / **Chiều**, 2 dòng giờ **Lớp sáng** / **Lớp chiều**. Popup admin (`js/admin.js` `renderScheduleEditor`) **chỉ** sửa: (a) ô từng ngày theo ca = ô CSV hàng ca × cột ngày (`data-schedule-cell-row` / `data-schedule-cell-col`; trống → `off`; admin tự gõ, không datalist); (b) giờ = cột 2 của dòng `Lớp sáng` / `Lớp chiều` (`data-schedule-time="morning|evening"`, `SCHEDULE_TIME_NOTES`; data thiếu dòng → tự thêm). Tên cột, tên ca, ghi chú khác **không** sửa được, giữ nguyên khi lưu. Không còn thêm/xóa ca, ghi chú, sửa cột, nút Tải lại. **Lưu** tắt mặc định, chỉ bật khi dirty (so snapshot `scheduleBaseline`; sửa về như cũ → tắt lại; lưu xong → tắt). **Hủy** / **X** / Escape khi dirty → `confirm` native (chuẩn Phần D / `MintWindowStack`). Lưu dùng `persistScheduleData` cũ (commit CSV + poll Pages); khi lưu, 2 dòng giờ ghi thành 2 dòng CSV riêng (`Lớp sáng,…,,,,,` / `Lớp chiều,…,,,,,`) — trang hiển thị y như cũ. _(Chỉnh bởi Grok Bot (Coder) — 25/11/2026 11:06, GMT+7; code commit `00b4afc` 10:57)_
- **Lịch CSV nhận diện hàng ca:** theo **nhãn** cố định Sáng/Chiều/Tối (giờ = Lớp sáng/chiều); **giá trị ô tự do** — không đoán theo nội dung ô.
- **Admin thông báo form:** Tiêu đề → Ngày đăng → Ngày hết hạn → Loại 2 cột (trái **Thường** + ô kem; phải **Sự kiện** + ô G/P/O; ô nằm dưới nhãn; tick đen) → Nội dung. Thêm mới: ngày đăng = hôm nay (VN), hết hạn = hôm nay + 30, nội dung sẵn «Nội dung thông báo.». Bài mới: ngày đăng = hôm nay. Lưu thiếu tiêu đề → «Thiếu tiêu đề»; nhiều lỗi gộp một lần. List 3 dòng: tiêu đề; ngày đăng–hết hạn; «Thông báo thường» hoặc «Sự kiện» + ô màu. Thêm = Sửa.
- **Popup tin khi mở trang:** 1 lần / session; tin còn hạn; tối đa **3** mới nhất.
- **Busy progress:** bước 1–3 xong → tick xanh `✓` (hết `...`); «Hoàn thành» đếm `(3s)`. F5: nhớ section trong sessionStorage, **gỡ hash** trước reload (tránh native-scroll `#photo-rail`); sau load JS cuộn đúng đích + ResizeObserver khi rail nở.
- **Busy xong → tự đóng:** mọi popup admin sau bước «Hoàn thành» giữ 3s rồi F5 đầy đủ (không soft/nửa refresh) và trả về đúng `scrollY` lúc mở overlay.
- **Menu mục giới thiệu:** theo `_active.txt` — nhãn **Về chúng tôi** hoặc **Thông điệp**; **mọi case 1 dòng** (`white-space: nowrap`). Không đọc được `_active` → mặc định Về chúng tôi. Thiếu file txt theo active → `<nội dung not found>`.
- **Quy tắc 0. Viewport:** UI/scrim trong my-safe; ngoài = `html` **#000**. Notch **trái/phải** → pad cả hai cạnh ngang (`notch-lr-safe` / `syncNotchLrSafe`); còn lại không pad safe. **Viền admin đỏ 2px** = ranh giới my-safe (`is-admin-session::before`). `viewport--*` = layout 3 case. `.mint-safe-edge` khi `notch-lr-safe`.
- **Quy tắc 2. Band / pad trang:** header · footer · menu popup · band shell — **pad ngang 0**; **các band sát nhau** (margin 0); **nội dung cách mép trên/dưới band** `2ch` hẹp, `3ch` TB, `4ch` rộng (`--band-pad-y`); **không** pad safe lồng. Band mặc định **trong suốt**. **Nền page:** kem `#f3efe6` (`--bg`). **Ngoại lệ band:** `#home` / `section--hero` (ảnh); `#schedule` và `#articles` kem đậm `--bg-deep` (`#e7e1d4`); `#contact` / `section--contact` (`#143833`). Hero **không** trong menu.
- **Quy tắc 4. Pad `.wrap`:** (`.section > .wrap`, …) — **`padding: 0 1ch`**; trên/dưới **0**.
- **Quy tắc 5. Con `.wrap`:** pad mép wrap mặc định **0**; layout full ngang, dọc khít trừ margin/pad từng con; `#…-admin` mount kể cả rỗng. **Cháu** `.admin-bar`: guest `display:none`; login → viền đỏ `2px`, pad `0`, một nút đỏ phải `Admin-<login>`. Header/footer `.wrap` không thuộc band — lề `rem` như site.
- **Quy tắc 6. Cửa sổ mẫu:** overlay guest bài/ảnh + admin + `.mint-d0-scrim` **phủ full my-safe** (`inset:0`; `notch-lr-safe` → `safe-left`/`safe-right`, không `--window-inset`). Pad trong `--window-pad` / `admin-overlay__*`. **Ngoại lệ:** menu, popup thông báo, busy admin, mint bot chat. 
- **Đặt tên DOM (English):** band `id` `#intro`, `#schedule`, `#notices`, `#articles`, `#contact`, `#main-content`; block BEM theo `id`; admin shell `admin-overlay`. Chi tiết → `docs/site-template.md` (Quy tắc 4–6).
- **Quy tắc 3. Ba case màn:** bề ngang viewport — **hẹp ≤499px**, **TB 500–900px**, **rộng ≥901px**. Header/footer **cùng cỡ** mọi case; menu hẹp+TB = nút, rộng = hàng chữ. Layout từng section: `responsive.mdc`. CSS/JS: `BP_NARROW_MAX_PX` 499, `BP_TB_MAX_PX` 900, `BP_WIDE_MIN_PX` 901. Chỉnh UI không nói case → hỏi user.
- **Cửa sổ (popup):** **Quy tắc 1** (scrim/lock) + **Quy tắc 6** (cỡ inset + chrome trong). Chi tiết Phần D + ngoại lệ: `docs/site-template.md`.
- **Busy progress admin:** cùng 4 bước mọi mục (ảnh upload/gỡ, thông báo, lịch, giới thiệu) — (0) Chuẩn bị → (1) Chuyển yêu cầu lên host (commit) → (2) Chờ cập nhật trang (poll Pages) → (3) Hoàn thành đếm `(3s)` rồi F5, trả về scroll lúc mở overlay. Dots `.`→`..`→`...` trên bước đang chạy (trừ Hoàn thành). Poll: ảnh = file media xuất hiện/biến mất; tin = `thông báo.json` đổi; lịch = CSV đổi; giới thiệu = chỉ `_active.txt` khớp stamp (không poll 2 txt — tránh F5 sớm khi chỉ đổi tick).
- **Popup Quản lý lịch — lưới ngày:** min bề rộng thẻ ngày ≈ hẹp − 5ch (`calc(499px - 7ch - 0.15rem)`); số cột = bao nhiêu min vừa, **tối đa 3** (không 4/5/6); phần thừa chia đều (`1fr`) để fit đủ ngang popup; đổi rộng popup → tính lại. Form không trần `max-width`.
- **Ca «Tối» → «Chiều»** (đồng bộ với Lớp chiều): đã đổi trong `data/lịch học/lịch học.csv` (giữ CRLF) và bảng lịch trong `data/prompt min bot.txt`. Tương thích data cũ: hàng ca tên `Tối` tự hiển thị `Chiều` — `normalizeScheduleClassLabel` (`js/admin.js`, lần Lưu sau ghi `Chiều`) và `scheduleClassLabel` (`js/main.js`, trang public). Mặc định `emptyScheduleData` cũng dùng `Chiều`. _(Chỉnh bởi Grok Bot (Coder) — 25/11/2026 11:06, GMT+7; code commit `f1d2d2d` 11:03)_
- Giao diện **ba** case (Quy tắc 3): hẹp ≤499px, TB 500–900px, rộng ≥901px. **Lớp chứa band** (Quy tắc 4): `.wrap` **1ch** trái/phải; con wrap (Quy tắc 5). **Header/footer `.wrap`:** logo–slogan–kích thước giống nhau. **Menu** = Phần E + Quy tắc 2: hẹp+TB nút + panel dưới header (shell pad ngang 0) + scrim + lock + 2 cột + nowrap/`…`; rộng hàng chữ; menu ≠ cửa sổ D (không gồm hero). **Lớp phủ cửa sổ** (`--overlay-shell-z`) che cả nút Menu. Khi chỉnh UI chưa nói rõ 3 case → hỏi lại. Cuộn tới section (mọi màn): đỉnh band sát header trắng, không lộ phần trước; `#contact` cuộn cuối trang. Root `html` font-size 115% — chữ toàn trang ≈ +15% so với mặc định trình duyệt.
- Popup từ `_list.csv` khi còn `;ngày hết hạn` và còn hạn (sau 5s, tối đa 3 mới nhất): không `;màu` → kicker “Thông báo”, nền kem như card tin; có `;G|P|O` → kicker “Sự kiện”, xanh mint (gradient mint đậm) / tím / cam (gradient về đen) + chiếu sáng. Scrim chuẩn `var(--window-scrim)` 0.5. Chỉ đóng bằng nút X. Hẹp giữ cỡ chữ; TB+rộng ≈ 1.4×. Cascade: đáy ngang, card trên thấp hơn (bước 0.5rem). Kicker “Thông báo/Sự kiện” luôn góc trên trái; chỉ title/date/body căn giữa dọc khi không tràn. Card tin + popup hiện “Ngày đăng d/m/y” (nghiêng, nhỏ); không hiện ngày hết hạn. File thiếu: `<not found>` / `<img not found>` (nghiêng, nhỏ, mờ).
- Về chúng tôi: thư cô Thủy Tiên, video, rồi card ảnh hoạt động. Hẹp+TB một cột; rộng hai cột (trái thư; phải video + card ảnh). Video/ảnh cao cố định rem (+¼). Hẹp: thư 30rem, cuộn trong panel; cột thư/video/rail không trần cao (không thanh cuộn cả cột). TB: thư và cột cao đủ nội dung. Rộng: thư cao đủ nội dung + **min-height** = video + gap + 1 card (≈38.5rem; cột media = thư → rail ≥ 1 card; video 17.5rem, ảnh 20rem). Chân dung `data/giới thiệu/Cô Thủy Tiên.jpg`; panel thư theo `_active.txt` → `về chúng tôi.txt` hoặc `thông điệp.txt`. Chân dung góc phải trên thư, chữ wrap trái/dưới (mọi màn). Chữ cách viền trái/phải và mép trái chân dung: **1ch** hẹp, **2ch** TB+rộng. Cách mép dưới chân dung: **1ch** hẹp, **1.5ch** TB+rộng. Cách viền trên/dưới ô thư: **3ch** mọi màn. Portrait bật: không nét viền, mép mờ bằng mask CSS (gradient 20px), góc vuông; chữ không đè dải mờ. Ô thư (kèm ảnh nền giới thiệu) và video góc vuông. Ảnh/video theo năm trong `data/ảnh hoạt động/{năm}/` (jpg/png/gif/webp/mp4; admin upload `0001.webp`…; không để trong `img/`). Root years + media trong năm: **UI sort mới→cũ** (năm số lớn trước; id file lớn trước) — R2/list lệch thứ tự vẫn chuẩn. Overlay: mới hơn ← / cũ hơn →. Mỗi năm một card (phẳng: nền trong suốt, chỉ viền trên, không bo góc). Overlay ảnh: `fixed; inset:0` + pad `env(safe)` **chỉ cạnh ngắn** (CSS class đứng/ngang) — không JS px size (tránh lệch hit Chrome≠Edge). Nền `--paper`; backdrop `--bg-deep`. Chi tiết: `docs/site-template.md`. tên năm góc trái trên (như badge card). Hẹp+TB: rail cao theo số năm, trần 3 card; cuộn khi > 3 năm. **Rộng:** cột media cao = ô thư (đáy ngang nhau); rail max = phần còn lại dưới video (không trần 3 card), thừa cuộn. Lưới thumb **w 8→14rem** (viewport), vuông, ảnh **cover** fill ô; cột **n|n+1** (50%×w); gap **1px**; lazy hẹp **±3 hàng**, TB+rộng **±1 hàng** (rail). Hở đứng giữa card = 0; hết mép trình duyệt tự nối trang (không JS scroll-chain). Thumb random đổi 15s chỉ card đang trong viewport, URL không cache-bust (video trên card = logo xám mờ nhỏ + nút play, không frame video); bấm card mở overlay năm đó (ảnh/mp4/webp; đứng/ngang theo cao/rộng cửa sổ; popup không logo — CSS slide như trước khi thử logo popup). Overlay: timeline đủ, DOM lazy đang xem ±3; một ảnh giữa ô (không lộ ảnh lân cận); cũ hơn ngang=phải / đứng=dưới; contain fit cạnh lớn, pad mỏng; mũi tên mới hơn mint đậm, cũ hơn xám mờ (ẩn khi hết đầu/cuối hướng); đứng vuốt dọc / ngang vuốt ngang, kéo theo tay; hết năm ô chữ năm, vuốt thêm sang năm (list mới→cũ; bỏ qua năm không mở). Lỗi list (đồng bộ `<>` như tin/bài): không list năm → không card, rail cao 0; năm không folder → card `<folder not found>` không mở; list file rỗng → `<empty>` không mở; có tên file → thumb/popup file OK hoặc `<tên.ext not found>`. Bấm ô thumb missing, lỗi load hoặc not found không mở overlay.
- Mục liên lạc: nút tròn hai bên (3 trái + 3 phải, mọi màn, `--icon` 3.35rem; nút tròn khác chung `--btn-round` 2.2rem), Mint bot ở giữa, không vòng tròn, chớp mắt định kỳ. Icon nút = CSS `background-image` (không `<img>`). Tel: native + synthetic `<a>.click()`. Zalo: `https://zalo.me/…` native. Messenger iOS: `fb-messenger://user-thread/{pageId}` (không fallback `m.me` — tránh kẹt Safari); desktop giữ `m.me`. Footer có link số. Test trên https://linhhvd.github.io/MINT-YOGA-COFFEE/ (`mintyogacoffee.com` vẫn Google Sites). Đỉnh robot ngang đỉnh nút điện thoại. Ô “Chat với Mint Bot” nằm ngay dưới, hở thêm vài pixel, bề ngang vừa chữ, bấm được như robot. Band thu: cao = cụm 6 nút + `--band-pad-y` trên và dưới (2ch hẹp, 3ch TB, 4ch rộng); nút/bot/khoảng cách cùng cỡ mọi màn (không thu hẹp); cụm bot + chữ Chat căn giữa dọc ô xanh. Band nở: từ dưới lên, cao = full my-safe viewport, nằm trong trang; scroll để đáy band sát mép dưới viewport; thu về cao cũ và về chỗ cuộn trước khi mở. Chat thuộc band, không overlay, không khóa trang/scroll/menu. Header trong lúc chat mở bỏ fixed để đi cùng trang. Bàn phím ảo: không đổi cao band; đẩy trang lên (đáy band sát mép trên phím); phím đóng thì scroll đáy band về mép viewport. Nút tròn ẩn; ô chat cao bằng cả ô xanh, bề ngang giữ; nút thu hoặc chạm ngoài ô chat thì thu band, header fixed lại, về chỗ cuộn cũ. Bubble chờ (ba chấm) hiện sau 1s nếu AI chưa trả lời. Lề trái/phải = ½ lề trên/dưới. Robot thu nhỏ vào góc chat. Góc trên phải ô chat có nút tròn dấu trừ. Bấm ra ngoài thì thu. Khi nở trang cuộn để đáy band sát đáy viewport; đóng thì chat thu trước, band thấp dần, cuộn về chỗ cũ. Địa chỉ và Chị Thủy Tiên ở footer.

## Xuất bản

- **Production:** Cloudflare — https://mint-yoga-coffee.linh-hvd.workers.dev — chỉ **`main`** (`docs/cf-pages-host.md`).
- **Preview UI:** GitHub Pages — https://linhhvd.github.io/MINT-YOGA-COFFEE/ — chỉ **`unpublished-version`** (`docs/hosting-split.md`). Admin/OAuth vẫn trên host CF.
- CF **Workers Builds** đỏ trên PR ≠ nhánh `main`: có thể bỏ qua hoặc tắt Preview Builds (CF Settings → Builds).
- `mintyogacoffee.com` vẫn Google Sites. DNS GoDaddy giữ đến khi gắn domain lên CF.
