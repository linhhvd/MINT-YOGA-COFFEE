# Git preview · CF production (chốt)

| Vai trò | Nhánh | Host | URL |
|--------|--------|------|-----|
| **Production** | `main` | **Cloudflare** Workers Builds | https://mint-yoga-coffee.linh-hvd.workers.dev |
| **Preview UI** | `unpublished-version` | **GitHub Pages** | https://linhhvd.github.io/MINT-YOGA-COFFEE/ |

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
   - **Branch:** chọn **`unpublished-version`** (không chọn `main`)
   - **Run workflow** → đợi job xanh (~30s–2 phút)
   - Hoặc: `git push origin unpublished-version`

Run xanh trên nhánh **`main`** = đã publish nhầm bản `main` lên `github.io` — chạy lại với **`unpublished-version`**.

Workflow: `.github/workflows/github-pages-preview.yml` — chỉ trigger nhánh `unpublished-version`.

### Cách B (legacy, không Actions)

1. **Settings → Pages → Source:** Deploy from branch
2. Branch: **`unpublished-version`** · folder **`/`**
3. **Không** chọn `main`

(Cách B không chạy `stage-github-pages-preview.sh` — publish cả cây nhánh, nặng hơn một chút.)

## Quy trình hằng ngày

```bash
git checkout unpublished-version
# sửa → commit → push
# xem: https://linhhvd.github.io/MINT-YOGA-COFFEE/

# chốt production:
# PR hoặc merge unpublished-version → main  → CF tự deploy
```

Chi tiết CF: `docs/cf-pages-host.md`. Chi tiết stage UI: `docs/github-pages-preview.md`.