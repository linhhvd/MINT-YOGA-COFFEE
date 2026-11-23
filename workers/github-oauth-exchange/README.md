# GitHub OAuth exchange (Cloudflare Worker)

Đổi `code` → `access_token`. **Client secret chỉ đặt bằng wrangler secret.**

## Deploy (máy bạn)

```bash
cd workers/github-oauth-exchange
npx wrangler login
npx wrangler secret put GITHUB_CLIENT_SECRET
# dán Client secret từ GitHub OAuth App (không commit, không chat)
npx wrangler deploy
```

Copy URL Worker (vd. `https://mint-github-oauth-exchange.<subdomain>.workers.dev`) vào `js/admin-config.js` → `exchangeUrl` (thêm `/exchange`).

## GitHub OAuth App

- **Callback URL:** `https://linhhvd.github.io/MINT-YOGA-COFFEE/admin-oauth.html`
- Client ID đã có trong `[vars]` / `admin-config.js`
