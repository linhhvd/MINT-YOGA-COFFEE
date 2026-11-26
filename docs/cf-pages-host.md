# Host Cloudflare Pages

URL dự kiến: **https://mint-yoga-coffee.pages.dev**  
(Nếu CF đặt tên khác → báo lại để sửa `admin-config` + Worker.)

## Bạn làm trên Cloudflare (1 lần)

1. Dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**
2. Chọn repo `linhhvd/MINT-YOGA-COFFEE`
3. Cấu hình:
   - **Project name:** `mint-yoga-coffee`
   - **Production branch:** `main`
   - **Framework preset:** None
   - **Build command:** *(để trống)*
   - **Build output directory:** `/` (hoặc `.`)
4. **Save and Deploy** — chờ xong, mở `https://mint-yoga-coffee.pages.dev`

## GitHub OAuth App (bắt buộc đổi)

Settings → Developer settings → OAuth Apps → app Mint:

- **Homepage URL:** `https://mint-yoga-coffee.pages.dev`
- **Authorization callback URL:** `https://mint-yoga-coffee.pages.dev/admin-oauth.html`

(Chỉ một callback — sau khi đổi, Login trên github.io sẽ hết dùng được.)

## Redeploy Worker (sau khi merge code URL mới)

```powershell
cd workers\github-oauth-exchange
npx.cmd wrangler deploy
```

`ALLOWED_ORIGINS` / `PAGES_BASE` đã trỏ Pages CF trong `wrangler.toml`.

## Sau này

Mỗi `git push` lên `main` → CF Pages tự deploy (không cần push tay lần 2).  
`mintyogacoffee.com` vẫn Google Sites đến khi đổi DNS GoDaddy.