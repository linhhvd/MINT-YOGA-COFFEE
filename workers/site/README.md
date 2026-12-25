# Mint Worker (Cloudflare) — OAuth + Bot + Data API

Một Worker:

| Route | Việc |
| --- | --- |
| `POST /exchange` | Đổi GitHub OAuth `code` → `access_token` (admin) |
| `GET /bot?q=&h=&now=` | Mint Bot → Gemini. Mô hình 1 KV `bot/model` (mặc định `gemini-3.1-flash-lite`). Mô hình 2 KV `bot/model2` (chưa lưu = `gemini-3.5-flash-lite`; để trống = không dùng). TPM/RPM xoay key; model rớt thì sang model 2. Hết model và key thì câu sập nguồn. Chữ model trả về giữ nguyên. Đầu vào tối đa 100.000 token. Hướng dẫn, lịch, full thông báo, tiêu đề bài luôn giữ; chạm trần thì bỏ khoảng nửa chat cũ. Không trần đầu ra. Knowledge bản Khách: `bot/prompt` + lịch + thông báo + bài hiện. Rate limit khoảng 18 lượt/phút/IP. `dbg=1` không trả note. Thêm `session_id` thì lưu phiên R2 và trả `{ answer, session_id }`. Không có `session_id` giữ `{ answer }` như cũ. |
| `POST /api/chat/message` | Lượt chat mới: JSON `{ q, session_id?, now?, h? }` → `{ answer, session_id }`. Thiếu `session_id` thì tạo mới. |
| `GET /api/chat/sessions` | Admin Bearer. List phiên khách (`source=guest`). |
| `GET /api/chat/sessions/:id/messages?after=` | Admin Bearer. Polling tin mới: `after` = `message_id` hoặc ISO. |
| `GET/PUT /api/bot/prompt` | Nội dung hướng dẫn bot (KV `bot/prompt`; PUT cần Bearer admin bot) |
| `GET/PUT /api/bot/model` | Mô hình 1 (KV `bot/model`; thiếu = `gemini-3.1-flash-lite`) |
| `GET/PUT /api/bot/model2` | Mô hình 2 (KV `bot/model2`; chưa lưu = `gemini-3.5-flash-lite`; PUT rỗng = không dùng) |
| `GET /api/health` | Phase 1: kiểm tra binding **KV** + **R2** |
| `GET/PUT /api/site/appearance` | Màu logo / menu / slogan (KV `site/appearance.json`) |
| `GET/HEAD/PUT /api/media/hero` | Ảnh hero cũ (R2 `site/hero.webp`). Trang không đọc file này; thiếu ảnh đúng hướng thì dùng `img/hero.jpg`. |
| `GET/HEAD/PUT /api/media/hero/landscape` | Ảnh hero màn ngang (R2 `site/hero-landscape.webp`) |
| `GET/HEAD/PUT /api/media/hero/portrait` | Ảnh hero màn dọc hoặc vuông (R2 `site/hero-portrait.webp`) |
| `GET/PUT /api/intro/media` | Cờ ảnh ô thư `{ background, portrait, ink, edge }` (KV `intro/media.json`). `edge`: `border` / `none` / `blur` |
| `GET/HEAD/PUT /api/media/intro/letter-bg.webp` | Ảnh nền ô thư (R2 `intro/letter-bg.webp`) |
| `GET/HEAD/PUT /api/media/intro/portrait.webp` | Portrait ô thư (R2 `intro/portrait.webp`). Trang không đọc `intro/portrait.jpg`. |

PUT ảnh (`/api/media/...`) nhận body nhị phân (`Content-Type: image/*`). JSON `{ contentBase64, contentType }` cũ vẫn nhận.

**Secret chỉ đặt bằng wrangler** — không commit, không đưa vào Pages.

## Chat khách — lưu phiên, webhook, API admin

Lưu trên R2 `chat/index.json` và `chat/sessions/{session_id}.json`. Không dùng KV: KV eventual, hai request song song dễ gửi webhook hai lần. R2 `put` + `onlyIf.etagMatches` (giống `essays/_hidden.json`) đủ atomic. Không thêm Durable Object.

**Phân biệt admin / khách:** request có Bearer admin hợp lệ → `source: admin_test`, không webhook, không hiện trong list khách. Token sai hoặc không gửi → khách. UI sau này gửi Bearer khi đang login; Sếp test bot bằng logout / ẩn danh.

**Tương thích:** `GET /bot?q=&h=&now=` không `session_id` vẫn `{ answer }`, không lưu. Có `session_id` hoặc `POST /api/chat/message` thì lưu.

**Webhook** (chỉ phiên khách, tin user đầu tiên): `ctx.waitUntil`, timeout 4s. Thiếu `MINT_ADMIN_WEBHOOK_URL` thì bỏ qua, chat vẫn trả lời. Payload:

```json
{
  "event": "chat.session_started",
  "session_id": "…",
  "started_at": "ISO UTC",
  "first_message_preview": "…",
  "admin_url": "https://…/#contact?chat_session=…"
}
```

Nếu có `MINT_ADMIN_WEBHOOK_SECRET`: header `X-Mint-Signature: t=<unix>,v1=<hex HMAC-SHA256 của "t.rawBody">`. Cờ `webhook_sent` / `webhook_claimed_at` trên file phiên.

**Realtime:** polling `GET /api/chat/sessions/:id/messages?after=<message_id|ISO>`. Repo chưa có WebSocket / Durable Object; polling đủ cho màn admin.

**Không** có API admin gửi tin vào phiên khách.

Env / secret (dashboard, không commit):

- `MINT_ADMIN_WEBHOOK_URL` — thiếu thì skip webhook
- `MINT_ADMIN_WEBHOOK_SECRET` — optional, HMAC
- `PAGES_BASE` — gốc `admin_url`

## Bindings (phase 1)

Dashboard đã tạo:

- KV namespace tên **`mint-yoga-data`** → binding Worker **`MINT_DATA`**
- R2 bucket tên **`mint-yoga-media`** → binding Worker **`MINT_MEDIA`**

### Điền Namespace ID vào `wrangler.toml`

1. Cloudflare → **Workers KV** → click **`mint-yoga-data`**
2. Copy **Namespace ID**
3. `wrangler.toml` đã có Namespace ID `mint-yoga-data` = `f30415a090b34bba8c61112e0af6171e`.

(Có thể kiểm tra lại trên Dashboard: Worker → **Settings** → **Bindings** — KV `MINT_DATA` / R2 `MINT_MEDIA`.)

### Deploy

Push `main` thì Builds của Worker `mint-yoga-coffee` (root repo) tự deploy. Không gắn Builds lại cho `mint-oauth-exchange`. Token nằm trên Cloudflare, tên «mint-yoga-coffee build token». Không cần secret GitHub.

Secret trên Worker `mint-yoga-coffee`: `GEMINI_API_KEY_MINTYOGACOFFEE`, `GEMINI_API_KEY_LSTHUYTIEN` (xoay khi bot trả lời), `GITHUB_CLIENT_SECRET`. Deploy sau không xóa secret đã có.

### Kiểm tra

```bash
curl -s https://mint-yoga-coffee.linh-hvd.workers.dev/api/health
```

Kỳ vọng `"ok": true` và `bindings.MINT_DATA` / `MINT_MEDIA` = `"ok"`.  
Nếu `"missing"` → chưa gắn binding hoặc chưa deploy lại.

## Secrets (đã có thì bỏ qua)

```bash
npx wrangler secret put GITHUB_CLIENT_SECRET
npx wrangler secret put GEMINI_API_KEY_MINTYOGACOFFEE
npx wrangler secret put GEMINI_API_KEY_LSTHUYTIEN
```

## GitHub OAuth App

- **Callback URL:** `https://mint-yoga-coffee.linh-hvd.workers.dev/admin-oauth.html` (xem `docs/cf-pages-host.md`)
- Client ID trong `[vars]` / `admin-config.js`

## Phase 4 — admin ghi KV/R2

Sau pull: deploy lại Worker (có `auth.js` + PUT/DELETE).

Admin Lưu dùng `Authorization: Bearer <GitHub token>` — username trong `ADMIN_GITHUB_LOGIN` (`linhhvd`, `lsthuytien`). `PUT /api/bot/prompt` chỉ `ADMIN_BOT_LOGIN` (`linhhvd`).

Data chỉ KV/R2 — không rollback git `data/` (đã gỡ khỏi repo).

## Phase 2 — đọc API + migrate

```bash
npx.cmd wrangler deploy
```

Chạy từ gốc repo (`wrangler.toml` duy nhất).

Đẩy data từ thư mục `data/` **local** (không còn trong git):

```bash
node scripts/migrate-data-to-cf.mjs
```

Trang public / bot: **chỉ CF** (không fallback Pages/`data/`).

## Kế hoạch đầy đủ

`docs/cf-data-plan.md`
