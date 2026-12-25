# Host production Cloudflare Workers

URL: **https://mint-yoga-coffee.linh-hvd.workers.dev**

Worker `mint-yoga-coffee` phục vụ trang tĩnh và xử lý `/bot`, `/api`, `/exchange`. Subdomain `*.workers.dev`. Deploy khi push `main` (Workers Builds). Preview UI là GitHub Pages từ `preview` — xem `docs/hosting-split.md`.

## OAuth App

- **Homepage URL:** `https://mint-yoga-coffee.linh-hvd.workers.dev`
- **Authorization callback URL:** `https://mint-yoga-coffee.linh-hvd.workers.dev/admin-oauth.html` (một URL cho trang CF và GitHub Pages). Login từ `linhhvd.github.io` gửi state `ghp.`; Worker đổi code rồi chuyển về `https://linhhvd.github.io/MINT-YOGA-COFFEE/admin-oauth.html`. `run_worker_first` gồm `/admin-oauth.html`.

## Config

Root `wrangler.toml`: code `workers/site/`. Assets từ `scripts/prepare-cf-assets.sh` vào `.cf-dist`. Bindings KV `MINT_DATA`, R2 `MINT_MEDIA`. Secrets trên Worker: `GEMINI_API_KEY_MINTYOGACOFFEE`, `GEMINI_API_KEY_LSTHUYTIEN`, `GITHUB_CLIENT_SECRET`. Hai key Gemini xoay khi bot trả lời.

Deploy tay nếu Builds đỏ, hoặc sau khi đổi `wrangler.toml` (Builds đôi khi chỉ cập nhật assets):

```bash
git pull origin main
npx wrangler deploy
```

Từ root repo, đã `wrangler login`.

Kiểm tra bot: `curl -s "https://mint-yoga-coffee.linh-hvd.workers.dev/bot?q=chao"` → JSON `answer`.

Kiểm tra appearance:

```bash
curl -s https://mint-yoga-coffee.linh-hvd.workers.dev/api/site/appearance
```

Kỳ vọng JSON màu logo/menu/slogan, không phải `{"error":"not_found"}`.

## Workers Builds trên PR

Check **Workers Builds: mint-yoga-coffee** trên nhánh khác `main` thường fail ngay — không phải lỗi code. Production trên `main` vẫn deploy sau merge.

Tắt check đỏ (Dashboard, một lần): Workers & Pages → `mint-yoga-coffee` → **Settings** → **Builds** → tắt Preview Builds. Giữ production branch = `main`.

## Domain

Push `main` → Worker tự deploy. `mintyogacoffee.com` vẫn Google Sites đến khi đổi DNS.
