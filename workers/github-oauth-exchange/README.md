# Mint Worker (Cloudflare) — OAuth + Mint Bot

Một Worker:

| Route | Việc |
| --- | --- |
| `POST /exchange` | Đổi GitHub OAuth `code` → `access_token` (admin) |
| `GET /bot?q=&h=&now=` | Mint Bot → Gemini; trả `{ answer }` |

**Secret chỉ đặt bằng wrangler** — không commit, không đưa vào Pages.

## Deploy (máy bạn)

```bash
cd workers/github-oauth-exchange
npx wrangler login
npx wrangler secret put GITHUB_CLIENT_SECRET   # GitHub OAuth App
npx wrangler secret put GEMINI_API_KEY_1      # khóa Gemini free
npx wrangler secret put GEMINI_API_KEY_2      # khóa Gemini free thứ hai (xoay khi RPM)
npx wrangler deploy
```

URL đang dùng: `https://mint-oauth-exchange.linh-hvd.workers.dev`

- Admin: `js/admin-config.js` → `exchangeUrl` = `…/exchange`
- Bot: `js/bot.js` → `BOT_URL` = `…/bot`

## GitHub OAuth App

- **Callback URL:** `https://linhhvd.github.io/MINT-YOGA-COFFEE/admin-oauth.html`
- Client ID trong `[vars]` / `admin-config.js`

## Sau khi bot chạy ổn trên Worker

Có thể tắt / xóa Google Apps Script web app cũ (`bot/Code.gs` chỉ còn để tham chiếu, không deploy nữa).
