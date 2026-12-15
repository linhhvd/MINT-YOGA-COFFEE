# Preview UI trên GitHub Pages (nhanh)

**Chính sách host:** xem `docs/hosting-split.md` — **Git chỉ preview**, **CF chỉ production**.

Preview UI: **`preview`** → workflow `github-pages-preview.yml` (HTML/CSS/JS/img, **không** `prepare-cf-assets`).

## Bật một lần (bắt buộc nếu workflow báo lỗi)

Repo đang **legacy + branch `main`** thì `github.io` vẫn là bản cũ từ `main` và Actions **fail**.

1. **Settings → Pages**
2. **Source → GitHub Actions** (tắt deploy từ `main`)
3. Chạy lại workflow **GitHub Pages preview**

## URL

https://linhhvd.github.io/MINT-YOGA-COFFEE/

Mỗi `git push origin preview` → workflow chạy → vài chục giây–~2 phút.

## Dữ liệu / admin

- Trang đọc tin/lịch/bài/ảnh qua Worker API (`js/data-api.js`) như trên CF.
- **Login admin / OAuth** vẫn cấu hình cho host CF (`js/admin-config.js`) — preview GitHub chủ yếu để **test UI**.

## Stage tay (local)

```bash
bash scripts/stage-github-pages-preview.sh
# thư mục .pages-dist — không commit (gitignore)
```

> Nhánh `unpublished-version` đã đổi tên thành `preview` ngày 15/12/2026. _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 10:36, GMT+7)_
