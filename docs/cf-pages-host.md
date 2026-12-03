# Host Cloudflare (Workers static)

URL thật: **https://mint-yoga-coffee.linh-hvd.workers.dev**

CF UI mới tạo app từ Git → subdomain `*.workers.dev` (không phải `*.pages.dev`).

## OAuth App (bắt buộc)

- **Homepage URL:** `https://mint-yoga-coffee.linh-hvd.workers.dev`
- **Authorization callback URL:** `https://mint-yoga-coffee.linh-hvd.workers.dev/admin-oauth.html`

## Config host tĩnh

Root `wrangler.toml`: `workers/host-proxy` (proxy `/bot`, `/api` → `mint-oauth-exchange`) + assets `.cf-dist` từ `scripts/prepare-cf-assets.sh`.

Deploy tay (nếu Builds đỏ, hoặc sau khi đổi `main` / proxy trong `wrangler.toml` — **Workers Builds có thể chỉ cập nhật assets, chưa kèm Worker script**):
```powershell
git pull origin main
npx.cmd wrangler deploy
```
(từ **root repo**, đã `wrangler login`)

Kiểm tra proxy bot: `curl -s "https://mint-yoga-coffee.linh-hvd.workers.dev/bot?q=chao"` → JSON `answer`, không phải trang HTML 404.

## Redeploy Worker API (OAuth + bot + data)

Cần mỗi khi `main` thêm/sửa route trong `workers/github-oauth-exchange/` (vd. `GET/PUT /api/media/hero`, `GET/PUT /api/site/appearance` cho màu logo/menu/slogan). Site tự deploy khi push `main`; **Worker API không** — phải deploy tay (hoặc nối Git Worker riêng).

```powershell
cd workers\github-oauth-exchange
npx.cmd wrangler deploy
```

Kiểm tra nhanh sau deploy:

```bash
curl -s https://mint-oauth-exchange.linh-hvd.workers.dev/api/site/appearance
```

Kỳ vọng JSON `{"logo":"white","nav":"white","slogan":"white"}` — không phải `{"error":"not_found",...}`.

## Workers Builds trên PR (check đỏ)

Check **Workers Builds: mint-yoga-coffee** trên nhánh ≠ `main` thường **fail ngay (0s, không Preview URL)** — **không** phải lỗi code PR. Preview Builds chưa cấu hình (hoặc Worker Previews chưa switch); production trên `main` vẫn xanh sau merge.

**Cách tắt check đỏ trên PR** (Dashboard, một lần):

1. Workers & Pages → `mint-yoga-coffee` → **Settings** → **Builds**
2. Tab **Previews** / Branch control → tắt **Builds for Preview branches** / **Enable Preview Builds**
3. Giữ production branch = `main` (không tắt builds production)

Sau đó push nhánh PR mới sẽ **không** còn check CF preview. Muốn giữ preview: bật Worker Previews + Preview command `npx wrangler preview`; root `wrangler.toml` phải có block `[previews]` (có thể rỗng) — xem [Wrangler previews](https://developers.cloudflare.com/workers/previews/configuration/#wrangler-configuration-file).

## Sau này

Push `main` → CF tự deploy site.  
`mintyogacoffee.com` vẫn Google Sites đến khi đổi DNS.
