# Mint Worker (Cloudflare) — OAuth + Bot + Data API

Một Worker:

| Route | Việc |
| --- | --- |
| `POST /exchange` | Đổi GitHub OAuth `code` → `access_token` (admin) |
| `GET /bot?q=&h=&now=` | Mint Bot → Gemini; trả `{ answer }` |
| `GET /api/health` | Phase 1: kiểm tra binding **KV** + **R2** |

**Secret chỉ đặt bằng wrangler** — không commit, không đưa vào Pages.

## Bindings (phase 1)

Dashboard đã tạo:

- KV namespace tên **`mint-yoga-data`** → binding Worker **`MINT_DATA`**
- R2 bucket tên **`mint-yoga-media`** → binding Worker **`MINT_MEDIA`**

### Điền Namespace ID vào `wrangler.toml`

1. Cloudflare → **Workers KV** → click **`mint-yoga-data`**
2. Copy **Namespace ID**
3. Mở `wrangler.toml`, thay:

```toml
id = "REPLACE_WITH_MINT_DATA_NAMESPACE_ID"
```

bằng id vừa copy.

(Hoặc gắn binding trên Dashboard: Worker `mint-oauth-exchange` → **Settings** → **Bindings** → Add → KV `MINT_DATA` / R2 `MINT_MEDIA` — rồi vẫn nên đồng bộ `wrangler.toml` để deploy sau không mất.)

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

- **Callback URL:** `https://linhhvd.github.io/MINT-YOGA-COFFEE/admin-oauth.html` (đổi khi sang CF Pages)
- Client ID trong `[vars]` / `admin-config.js`

## Kế hoạch đầy đủ

`docs/cf-data-plan.md`
