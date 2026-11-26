# Mint Worker (Cloudflare) — OAuth + Bot + Data API

Một Worker:

| Route | Việc |
| --- | --- |
| `POST /exchange` | Đổi GitHub OAuth `code` → `access_token` (admin) |
| `GET /bot?q=&h=&now=` | Mint Bot → Gemini; trả `{ answer }` (prompt/lịch ưu tiên KV `bot/prompt` + `schedule/csv`) |
| `GET /api/health` | Phase 1: kiểm tra binding **KV** + **R2** |

**Secret chỉ đặt bằng wrangler** — không commit, không đưa vào Pages.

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

```bash
cd workers/github-oauth-exchange
npx wrangler login
npx wrangler deploy
```

### Kiểm tra

```bash
curl -s https://mint-oauth-exchange.linh-hvd.workers.dev/api/health
```

Kỳ vọng `"ok": true` và `bindings.MINT_DATA` / `MINT_MEDIA` = `"ok"`.  
Nếu `"missing"` → chưa gắn binding hoặc chưa deploy lại.

## Secrets (đã có thì bỏ qua)

```bash
npx wrangler secret put GITHUB_CLIENT_SECRET
npx wrangler secret put GEMINI_API_KEY_1
npx wrangler secret put GEMINI_API_KEY_2
```

## GitHub OAuth App

- **Callback URL:** `https://mint-yoga-coffee.linh-hvd.workers.dev/admin-oauth.html` (xem `docs/cf-pages-host.md`)
- Client ID trong `[vars]` / `admin-config.js`

## Phase 4 — admin ghi KV/R2

Sau pull: deploy lại Worker (có `auth.js` + PUT/DELETE).

Admin Lưu dùng `Authorization: Bearer <GitHub token>` — chỉ user `ADMIN_GITHUB_LOGIN` (`linhhvd`).

`useGithubData: true` trong `admin-config.js` để rollback commit git.

## Phase 2 — đọc API + migrate

Sau khi pull `main` (có `src/api.js` routes mới):

```bash
cd workers/github-oauth-exchange
npx.cmd wrangler deploy
```

Đẩy data từ repo lên KV/R2 (root repo):

```bash
node scripts/migrate-data-to-cf.mjs
```

Trang public: thử API trước, **404 → fallback file trên Pages** (git vẫn giữ `data/`).

## Kế hoạch đầy đủ

`docs/cf-data-plan.md`
