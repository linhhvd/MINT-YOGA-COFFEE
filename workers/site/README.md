# Mint Worker — OAuth + Bot + Data API

Một Worker `mint-yoga-coffee`. Deploy: push `main` → Workers Builds. Chi tiết host: `docs/cf-pages-host.md`.

| Route | Việc |
| --- | --- |
| `POST /exchange` | Đổi GitHub OAuth `code` → `access_token` |
| `GET /bot?q=&h=&now=` | Mint Bot → Gemini. Không `session_id` → `{ answer }`, không lưu. Có `session_id` → lưu phiên R2, trả `{ answer, session_id }` |
| `POST /api/chat/message` | JSON `{ q, session_id?, now?, h? }` → `{ answer, session_id }`. Thiếu `session_id` thì tạo mới |
| `GET /api/chat/sessions` | Admin Bearer. List phiên khách (`source=guest`) |
| `GET /api/chat/sessions/:id/messages?after=` | Admin Bearer. Polling tin mới |
| `GET/PUT /api/bot/prompt` | KV `bot/prompt`; PUT chỉ admin bot (`linhhvd`) |
| `GET/PUT /api/bot/model` | KV `bot/model`; thiếu = `gemini-3.1-flash-lite` |
| `GET/PUT /api/bot/model2` | KV `bot/model2`; chưa lưu = `gemini-3.5-flash-lite`; PUT rỗng = không dùng |
| `GET /api/health` | Binding KV + R2 |
| `GET/PUT /api/site/appearance` | KV `site/appearance.json` |
| `GET/HEAD/PUT /api/media/hero` | R2 `site/hero.webp`. Trang không đọc file này |
| `GET/HEAD/PUT /api/media/hero/landscape` | R2 `site/hero-landscape.webp` |
| `GET/HEAD/PUT /api/media/hero/portrait` | R2 `site/hero-portrait.webp` |
| `GET/PUT /api/intro/media` | KV `intro/media.json` `{ background, portrait, ink, edge }` |
| `GET/HEAD/PUT /api/media/intro/letter-bg.webp` | R2 `intro/letter-bg.webp` |
| `GET/HEAD/PUT /api/media/intro/portrait.webp` | R2 `intro/portrait.webp` |

Hero thiếu ảnh đúng hướng: trang dùng `img/hero.jpg`.

Bot: mô hình 1 / 2 như bảng trên. TPM/RPM xoay key; model rớt thì sang model 2. Hết model và key thì câu sập nguồn. Đầu vào tối đa 100.000 token. Knowledge bản Khách: `bot/prompt` + `schedule/csv` + `news/json` + tiêu đề bài hiện. Rate limit khoảng 18 lượt/phút/IP. `dbg=1` không trả note.

PUT ảnh nhận body nhị phân (`Content-Type: image/*`). JSON `{ contentBase64, contentType }` cũ vẫn nhận.

Admin Lưu: `Authorization: Bearer <GitHub token>`. Username trong `ADMIN_GITHUB_LOGIN` (`linhhvd`, `lsthuytien`). `PUT /api/bot/prompt` và Danger zone chỉ `ADMIN_BOT_LOGIN` (`linhhvd`).

Data chỉ KV/R2. Không còn `data/` trên git.

## Chat khách — phiên, webhook, API admin

R2 `chat/index.json` và `chat/sessions/{session_id}.json`. Không dùng KV cho phiên.

Request có Bearer admin hợp lệ → `source: admin_test`, không webhook, không hiện trong list khách. Token sai hoặc không gửi → khách.

UI khách (`js/bot.js`) gửi `POST /api/chat/message` **không** Bearer. Admin đã login bị khóa ô chat band; xem lịch sử qua API admin có Bearer.

Webhook chỉ phiên khách, tin user đầu tiên: `ctx.waitUntil`, timeout 4s. Thiếu `MINT_ADMIN_WEBHOOK_URL` thì bỏ qua. Payload:

```json
{
  "event": "chat.session_started",
  "session_id": "…",
  "started_at": "ISO UTC",
  "first_message_preview": "…",
  "admin_url": "https://…/#contact?chat_session=…"
}
```

Nếu có `MINT_ADMIN_WEBHOOK_SECRET`: header `X-Mint-Signature: t=<unix>,v1=<hex HMAC-SHA256 của "t.rawBody">`.

Realtime: polling `GET /api/chat/sessions/:id/messages?after=`. Không WebSocket. Không API admin gửi tin vào phiên khách.

Env / secret:

- `MINT_ADMIN_WEBHOOK_URL` — thiếu thì skip webhook
- `MINT_ADMIN_WEBHOOK_SECRET` — optional, HMAC
- `PAGES_BASE` — gốc `admin_url` (hiện là URL Worker)

## Bindings

- KV `mint-yoga-data` → `MINT_DATA` (id trong `wrangler.toml`)
- R2 `mint-yoga-media` → `MINT_MEDIA`

```bash
curl -s https://mint-yoga-coffee.linh-hvd.workers.dev/api/health
```

Kỳ vọng `"ok": true` và bindings `"ok"`.

## Secrets

```bash
npx wrangler secret put GITHUB_CLIENT_SECRET
npx wrangler secret put GEMINI_API_KEY_MINTYOGACOFFEE
npx wrangler secret put GEMINI_API_KEY_LSTHUYTIEN
```

Đã có trên Worker thì bỏ qua. Deploy sau không xóa secret đã có.

## GitHub OAuth App

Callback: `https://mint-yoga-coffee.linh-hvd.workers.dev/admin-oauth.html` (`docs/cf-pages-host.md`). Client ID trong `wrangler.toml` / `js/admin-config.js`.
