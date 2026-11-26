# Kế hoạch data Cloudflare (code GH · host CF · data CF)

Chốt với chủ site (2026-11-26). Template: `docs/site-template.md` Phần 0.

## Quyết định

| Mục | Chốt |
|-----|------|
| Code | GitHub (Cursor như hiện tại) |
| Host | Cloudflare Pages (sau khi API ổn) |
| Data text/list | **Workers KV** (`mint-yoga-data`) |
| Media | **R2** (`mint-yoga-media`) |
| Bot / OAuth | Giữ Worker `mint-oauth-exchange`, mở rộng `/api/*` |
| Media trong git `data/` | **Giữ** sau migrate (rollback) |
| Thêm bài viết | **Sau** (đợt này: nền CF + chuyển quản lý cũ + edit/xóa bài) |
| Busy Save | Chuẩn bị → API ghi → xác nhận đọc lại → Hoàn thành (không poll Pages cho data) |

## Bài viết (khi làm)

- Folder id `001`… + `nextId` không tái dùng  
- Meta án **C**: `_meta.json` / KV value có `parts: ["0002.txt","0001.webp"]`  
- Edit: 1 lưới ô text/media; drag; chèn/xóa + `confirm` native  
- Card admin: sửa trái / xóa phải  
- View public giữ rule hẹp/TB/rộng hiện tại  

## Phase

1. **Nền** — binding KV/R2, `GET /api/health`, config client, docs lệnh wrangler *(đợt này)*  
2. **Đọc** — API public cho tin/lịch/intro/ảnh/list; `main.js` đọc API (flag)  
3. **Migrate** — script đẩy `data/` → KV/R2  
4. **Ghi admin** — thay `commitFiles` bằng API (từng mục)  
5. **Bài viết** — schema + edit/xóa (Thêm sau)  
6. **Bot** — prompt/lịch từ KV  
7. **Pages host** + OAuth callback + DNS  
8. Dọn docs / parity list  

## Binding Worker

- KV binding name: `MINT_DATA` → namespace `mint-yoga-data`  
- R2 binding name: `MINT_MEDIA` → bucket `mint-yoga-media`  

Chi tiết lệnh: `workers/github-oauth-exchange/README.md`.
