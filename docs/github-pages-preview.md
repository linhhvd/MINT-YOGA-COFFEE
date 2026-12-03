# Preview UI trên GitHub Pages (nhanh)

Production: **`main`** → Cloudflare Workers Builds (`docs/cf-pages-host.md`).

Preview UI: **`unpublished-version`** → Actions workflow `github-pages-preview.yml` (chỉ HTML/CSS/JS/img, **không** `prepare-cf-assets`).

## Bật một lần (repo Settings)

1. **Settings → Pages**
2. **Build and deployment → Source:** chọn **GitHub Actions** (không dùng “Deploy from branch” song song nếu đã chuyển sang Actions).

## URL

https://linhhvd.github.io/MINT-YOGA-COFFEE/

Mỗi `git push origin unpublished-version` → workflow chạy → vài chục giây–~2 phút.

## Dữ liệu / admin

- Trang đọc tin/lịch/bài/ảnh qua Worker API (`js/data-api.js`) như trên CF.
- **Login admin / OAuth** vẫn cấu hình cho host CF (`js/admin-config.js`) — preview GitHub chủ yếu để **test UI**.

## Stage tay (local)

```bash
bash scripts/stage-github-pages-preview.sh
# thư mục .pages-dist — không commit (gitignore)
```