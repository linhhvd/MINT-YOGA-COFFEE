# Git preview · CF production (chốt)

| Vai trò | Nhánh | Host | URL |
|--------|--------|------|-----|
| **Production** | `main` | **Cloudflare** Workers Builds | https://mint-yoga-coffee.linh-hvd.workers.dev |
| **Preview UI** | `preview` | **GitHub Pages** | https://linhhvd.github.io/MINT-YOGA-COFFEE/ |

- **Không** deploy `main` lên GitHub Pages (tránh hai bản “chính thức”).
- Login admin trên preview dùng cùng tài khoản với CF (`linhhvd` đủ quyền, `lsthuytien` không quản lý bot). Lưu từ preview ghi vào kho production.
- **Không** dùng CF Preview Builds cho UI hàng ngày (chậm); CF chỉ khi cần kiểm tra Worker/proxy.

## Một lần: GitHub Pages = preview only

Hiện tại repo có thể đang **Deploy from branch `main`** → `github.io` vẫn theo `main`. Đổi như sau (**chọn một**):

### Cách A (khuyên dùng — đã có workflow)

1. **Settings → Pages → Build and deployment → Source:** **GitHub Actions**
2. Chạy deploy preview:
   - **Actions** → sidebar **GitHub Pages preview**
   - Nút xanh **Run workflow** (góc phải trên)
   - **Branch:** chọn **`preview`** (không chọn `main`)
   - **Run workflow** → đợi job xanh (~30s–2 phút)
   - Hoặc: `git push origin preview`

Run xanh trên nhánh **`main`** = đã publish nhầm bản `main` lên `github.io` — chạy lại với **`preview`**.

Workflow: `.github/workflows/github-pages-preview.yml` — chỉ trigger nhánh `preview`.

### Cách B (legacy, không Actions)

1. **Settings → Pages → Source:** Deploy from branch
2. Branch: **`preview`** · folder **`/`**
3. **Không** chọn `main`

(Cách B không chạy `stage-github-pages-preview.sh` — publish cả cây nhánh, nặng hơn một chút.)

## Quy trình hằng ngày

```bash
git checkout preview
# sửa → commit → push
# xem: https://linhhvd.github.io/MINT-YOGA-COFFEE/

# chốt production:
# PR hoặc merge preview → main  → CF tự deploy
```

Chi tiết CF: `docs/cf-pages-host.md`. Chi tiết stage UI: `docs/github-pages-preview.md`.

> Nhánh `unpublished-version` đã đổi tên thành `preview` ngày 15/12/2026. _(Chỉnh bởi Grok Bot (Coder) — 15/12/2026 10:36, GMT+7)_
