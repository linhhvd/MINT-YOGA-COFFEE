# Host Cloudflare (Workers static)

URL thật: **https://mint-yoga-coffee.linh-hvd.workers.dev**

CF UI mới tạo app từ Git → subdomain `*.workers.dev` (không phải `*.pages.dev`).

## OAuth App (bắt buộc)

- **Homepage URL:** `https://mint-yoga-coffee.linh-hvd.workers.dev`
- **Authorization callback URL:** `https://mint-yoga-coffee.linh-hvd.workers.dev/admin-oauth.html`

## Config host tĩnh

Root `wrangler.toml` chạy `scripts/prepare-cf-assets.sh` → `.cf-dist` rồi deploy `mint-yoga-coffee`.

Deploy tay (nếu Builds đỏ):
```powershell
git pull origin main
npx.cmd wrangler deploy
```
(từ **root repo**, đã `wrangler login`)

## Redeploy Worker API (OAuth + bot + data)

```powershell
cd workers\github-oauth-exchange
npx.cmd wrangler deploy
```

## Sau này

Push `main` → CF tự deploy site.  
`mintyogacoffee.com` vẫn Google Sites đến khi đổi DNS.
