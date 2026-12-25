# Mint Yoga & Coffee

Trang giới thiệu phòng tập yoga tại Tân Phú, TP.HCM (11 Lê Sao, Phú Thạnh). Một trang: giới thiệu, lịch, thông báo, bài viết, ảnh hoạt động, liên lạc, Mint bot.

`mintyogacoffee.com` / `www` còn Google Sites cho đến khi đổi DNS. Canonical trong `index.html` trỏ `https://www.mintyogacoffee.com/`.

## Stack

- HTML, CSS, JavaScript thuần. Không framework, không bước build UI.
- Code trên GitHub. Host production + data trên Cloudflare Worker `mint-yoga-coffee`: trang tĩnh + `/exchange` + `/bot` + `/api/*`.
- KV `mint-yoga-data` (`MINT_DATA`), R2 `mint-yoga-media` (`MINT_MEDIA`). Không còn thư mục `data/` trên git.
- Admin: GitHub OAuth. Username: `linhhvd`, `lsthuytien`. Quản lý bot / Danger zone chỉ `linhhvd` (`ADMIN_BOT_LOGIN`). Cấu hình: `js/admin-config.js`, `wrangler.toml`.

## Chạy / xem

```bash
python -m http.server 5500
```

Mở http://127.0.0.1:5500/ — local đọc API Worker production.

Test Worker: `node --test workers/site/*.test.mjs`

## Git và host

Rule: `.cursor/rules/git-agent.mdc`, `.cursor/rules/cloudflare-agent.mdc`.

| Nhánh | Host | URL |
|-------|------|-----|
| `preview` | GitHub Pages | https://linhhvd.github.io/MINT-YOGA-COFFEE/ |
| `main` | Cloudflare Workers Builds | https://mint-yoga-coffee.linh-hvd.workers.dev |

- Chỉ làm trên `preview`. Không tạo nhánh `cursor/*`. Xong việc: commit + `git push origin preview`.
- PR / merge `preview` → `main` chỉ khi user yêu cầu. Worker production chỉ đổi khi `main` được deploy.
- Preview Pages chỉ phục vụ UI; nội dung đọc/ghi cùng kho CF với production. Admin login trên preview ghi nháp `draft/` trên kho đó.
- Chi tiết host: `docs/hosting-split.md`, `docs/github-pages-preview.md`, `docs/cf-pages-host.md`, `workers/site/README.md`.
- Dọn nhánh remote thừa (giữ `main` + `preview`): `bash scripts/cleanup-remote-branches.sh --dry-run` rồi `--execute`.

Secrets Worker (dashboard, không commit): `GITHUB_CLIENT_SECRET`, `GEMINI_API_KEY_MINTYOGACOFFEE`, `GEMINI_API_KEY_LSTHUYTIEN`. Webhook chat (optional): `MINT_ADMIN_WEBHOOK_URL`, `MINT_ADMIN_WEBHOOK_SECRET`.

## Module map

- `index.html` — một trang; band `#home`, `#intro`, `#schedule`, `#notices`, `#articles`, `#contact`
- `css/styles.css` — giao diện; `?v=` đổi mỗi lần sửa CSS/JS
- `js/main.js` — menu, 3 case màn, lịch / tin / bài / ảnh / thư qua `js/data-api.js`
- `js/hero-image.js` — hero ngang `site/hero-landscape.webp`, dọc/vuông `site/hero-portrait.webp`; thiếu file hướng đó → `img/hero.jpg`. Không đọc `site/hero.webp`
- `js/intro-media.js` — ô thư chỉ `intro/letter-bg.webp` và `intro/portrait.webp`
- `js/image-encode.js` — ảnh tĩnh → WebP (Safari: JPEG). GIF động giữ trong trần cạnh dài
- `js/admin.js`, `js/admin-essays.js`, `js/admin-pure.js`, `js/admin-edit-in-overlay.js` — quản lý
- `js/publish-ui.js`, `js/maintenance-ui.js`, `js/reset-ui.js` — Xuất bản, Bảo trì, Danger zone
- `js/bot.js`, `js/chat-admin-ui.js` — chat khách + lịch sử chat admin
- `js/pointer-activate.js`, `js/d0-cluster.js`, `js/window-stack.js`, `js/page-scroll-lock.js` — chạm, overlay, stack cửa sổ, nhớ `scrollTop`
- `workers/site/` — Worker + test. Route và binding: `workers/site/README.md`
- Layout 3 case: `.cursor/rules/responsive.mdc`. Admin/guest: `.cursor/rules/admin-guest-parity.mdc`. Đồng bộ UI: `.cursor/rules/consistency.mdc`

## Dữ liệu Cloudflare

Khách đọc bản đã xuất bản. Admin đã login đọc/ghi nháp `draft/` (Bearer GitHub). Menu **Xuất bản** chép nháp đè bản khách.

| Mục | Kho |
|-----|-----|
| Thông báo | KV `news/json` |
| Lịch | KV `schedule/csv` |
| Giới thiệu | KV `intro/about`, `intro/message`, `intro/active`, `intro/media.json`; R2 `intro/` |
| Ảnh nền / header | R2 `site/hero-landscape.webp`, `site/hero-portrait.webp`; KV `site/appearance.json` |
| Ảnh hoạt động | R2 `activity/_years.txt`, `activity/{năm}/_list.txt`, `activity/{năm}/photo_NNNNNNN.*` |
| Bài viết | R2 `essays/_index.json`, `essays/{id}/_meta.json`, parts `text_NNNNNNN.txt` / `pic_NNNNNNN.*`; KV `essays/index`; R2 `essays/_hidden.json` (chỉ Khách) |
| Bot | KV `bot/prompt`, `bot/model`, `bot/model2` |
| Chat | R2 `chat/index.json`, `chat/sessions/{id}.json` |
| Bộ đếm | R2 `counters/{photo,essay,essay-image,essay-text}.json` — số không tái dùng |
| Backup | R2 `backup/{mục}/` |

`js/admin.js` vẫn dùng tên logic kiểu `data/thông báo/…` rồi map sang API. Kho thật là KV/R2.

## Admin

Login luôn `prompt=select_account`. Viền đỏ 2px = mép my-safe. Nút band **Admin**. Chi tiết mục quản lý: `.cursor/rules/admin-guest-parity.mdc`.

- Lưu/Xóa ghi nháp. Poll chờ 5s, trần 180s. Không F5.
- Menu **Admin**: Xuất bản, Bảo trì, Lịch sử chat; Danger zone chỉ `linhhvd`.
- Bảo trì chỉ bản Khách, chỉ khi không còn khóa `draft/`. Còn nháp thì hỏi bỏ nháp.
- Danger zone: Backup / Restore / Reset từng mục. Backup và Restore chặn khi còn nháp. Reset xóa cả nháp lẫn Khách của mục chọn.
- `lsthuytien` không xuất bản / quản lý Mint bot, không vào Danger zone.
- Ẩn/hiện bài: nút mắt trên card khi login; `GET/POST /api/essays/hidden` có hiệu lực ngay trên Khách.

## Bot và chat

- Knowledge bản Khách: KV `bot/prompt` + `schedule/csv` + `news/json` + tiêu đề bài hiện. Nội dung một bài khi model trả `READ_ESSAY:<id>` hoặc câu hỏi khớp tiêu đề. Không đọc nháp. Không sửa `bot/prompt` từ knowledge.
- Mô hình 1 KV `bot/model` (mặc định `gemini-3.1-flash-lite`). Mô hình 2 KV `bot/model2` (chưa lưu = `gemini-3.5-flash-lite`; để trống = không dùng). TPM/RPM xoay hai key Gemini.
- Đầu vào tối đa 100.000 token. `/bot` khoảng 18 lượt/phút/IP.
- Khách: `POST /api/chat/message`, `session_id` trong `sessionStorage`. Webhook 1 lần/phiên khách nếu có URL.
- Admin đã login: ô chat band khóa. Xem phiên khách: menu **Lịch sử chat** hoặc nhãn band. Overlay chỉ đọc. API: `workers/site/README.md`.

## Quy ước UI

- Ba case theo bề ngang my-safe: hẹp ≤499, TB 500–900, rộng ≥901. Chỉnh UI không nói case → hỏi lại. Layout từng section: `.cursor/rules/responsive.mdc`.
- my-safe chỉ suy từ viewport. Đứng: trùng viewport. Ngang có tai thỏ: thụt hai bên `env(safe-area-inset-*)`. Ngoài my-safe: đen `#000`. Header neo: ngay dưới cạnh trên visual.
- Overlay/scrim `fixed` trong my-safe; admin/guest/chat hiện `inset: 0`. Cha: scrim 50% + nhớ `scrollTop`. Không khóa cuộn, không chặn quẹt/lăn. `viewport-fit=cover`. Không gán size overlay bằng JS px.
- Band sát nhau. Nội dung cách mép trên/dưới band 2ch hẹp, 3ch TB, 4ch rộng. `.wrap` trong band: pad ngang `1ch`.
- Menu hẹp+TB: nút Menu, panel 2 cột. Rộng: hàng chữ. Mục 1 dòng, dài thì `…`.
- Cuộn section: đỉnh sát header; liên lạc = cuối trang. Đổi bề ngang / xoay → neo lại section đang xem.
- Nút UI: `bindActivate` (`pointerup`; `click` chỉ bàn phím).
- Tiêu đề tin/bài: mốc 90 ký tự; ô không `maxlength`; «Dư N» = lố (ẩn N=0; đỏ N>0); Lưu lố → chặn. Card bài: title ≤ 2 dòng + `…`.
- Không bịa lịch, số điện thoại, hay nội dung bài viết.
- User chỉnh không nói «chỉ admin» → áp dụng chung guest + admin.
