# Git preview · CF production

| Vai trò | Nhánh | Host | URL |
|--------|--------|------|-----|
| **Production** | `main` | Cloudflare Workers Builds | https://mint-yoga-coffee.linh-hvd.workers.dev |
| **Preview UI** | `preview` | GitHub Pages | https://linhhvd.github.io/MINT-YOGA-COFFEE/ |

- Không deploy `main` lên GitHub Pages.
- Login admin trên preview dùng cùng tài khoản với production (`linhhvd` đủ quyền; `lsthuytien` không quản lý bot / Danger zone). Lưu từ preview ghi nháp trên kho production.
- Preview UI hàng ngày = GitHub Pages. Cloudflare chỉ production từ `main` (Workers Builds). Không dùng CF Preview Builds cho UI hàng ngày.

## Một lần: GitHub Pages = preview only

Nếu Pages còn **Deploy from branch `main`**, `github.io` vẫn theo `main`. Đổi:

1. **Settings → Pages → Build and deployment → Source:** **GitHub Actions**
2. **Actions → GitHub Pages preview → Run workflow**, branch **`preview`**
3. Hoặc `git push origin preview`

Workflow: `.github/workflows/github-pages-preview.yml` — chỉ nhánh `preview`.

Cách B (không Actions): **Deploy from branch** `preview`, folder `/`. Không chọn `main`. Cách B không chạy `stage-github-pages-preview.sh`.

## Hằng ngày

```bash
git checkout preview
# sửa → commit → git push origin preview
# xem: https://linhhvd.github.io/MINT-YOGA-COFFEE/

# production: merge preview → main → Workers Builds deploy
```

Chi tiết Worker: `docs/cf-pages-host.md`. Stage UI: `docs/github-pages-preview.md`.
