# Host Cloudflare (Workers static)

URL thật: **https://mint-yoga-coffee.linh-hvd.workers.dev**

CF UI mới tạo app từ Git → subdomain `*.workers.dev` (không phải `*.pages.dev`).

## OAuth App (bắt buộc)

- **Homepage URL:** `https://mint-yoga-coffee.linh-hvd.workers.dev`
- **Authorization callback URL:** `https://mint-yoga-coffee.linh-hvd.workers.dev/admin-oauth.html` (một URL cho cả trang CF và GitHub Pages). Login từ `linhhvd.github.io` gửi state `ghp.`; Worker đổi code rồi chuyển về `https://linhhvd.github.io/MINT-YOGA-COFFEE/admin-oauth.html`. `run_worker_first` gồm `/admin-oauth.html`.

## Config host tĩnh

Root `wrangler.toml`: `workers/site` phục vụ trang và xử lý `/bot`, `/api`, `/exchange` tại chỗ (KV `MINT_DATA`, R2 `MINT_MEDIA`). Assets từ `scripts/prepare-cf-assets.sh`. Secret `GEMINI_API_KEY_MINTYOGACOFFEE`, `GEMINI_API_KEY_LSTHUYTIEN`, `GITHUB_CLIENT_SECRET` đặt trên Worker `mint-yoga-coffee`. Hai key Gemini xoay khi bot trả lời. Worker `mint-oauth-exchange` đã xóa cùng Builds (8/12/2026). KV `mint-yoga-data` và R2 `mint-yoga-media` giữ.

Deploy tay (nếu Builds đỏ, hoặc sau khi đổi `main` / proxy trong `wrangler.toml` — **Workers Builds có thể chỉ cập nhật assets, chưa kèm Worker script**):
```powershell
git pull origin main
npx.cmd wrangler deploy
```
(từ **root repo**, đã `wrangler login`)

Kiểm tra proxy bot: `curl -s "https://mint-yoga-coffee.linh-hvd.workers.dev/bot?q=chao"` → JSON `answer`, không phải trang HTML 404.

## API trên Worker trang

Push `main` thì Builds của `mint-yoga-coffee` deploy cả trang và `/bot`, `/api`, `/exchange`. Code nằm ở `workers/site/`.

Kiểm tra sau deploy:

```bash
curl -s https://mint-yoga-coffee.linh-hvd.workers.dev/api/site/appearance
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
