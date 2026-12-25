# Preview UI trên GitHub Pages

Chính sách host: `docs/hosting-split.md`. Preview = nhánh `preview`. Production = Cloudflare từ `main`.

Preview UI: `preview` → workflow `github-pages-preview.yml` (HTML/CSS/JS/img). Không chạy `prepare-cf-assets`.

## Bật một lần nếu workflow báo lỗi

Nếu Pages còn legacy + branch `main`, `github.io` vẫn là bản `main` và Actions fail.

1. **Settings → Pages**
2. **Source → GitHub Actions**
3. Chạy lại workflow **GitHub Pages preview** với branch `preview`

## URL

https://linhhvd.github.io/MINT-YOGA-COFFEE/

Mỗi `git push origin preview` → workflow chạy.

## Dữ liệu / admin

- Trang đọc tin/lịch/bài/ảnh qua Worker API (`js/data-api.js`), cùng kho production.
- OAuth callback vẫn là host Cloudflare (`js/admin-config.js`). Preview GitHub chủ yếu để xem UI; Lưu admin ghi nháp trên kho CF.

## Stage tay (local)

```bash
bash scripts/stage-github-pages-preview.sh
# thư mục .pages-dist — không commit
```
