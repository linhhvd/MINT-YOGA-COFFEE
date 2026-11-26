/** Cấu hình admin gallery (Client ID công khai). Secret chỉ trên Worker. */
window.MINT_ADMIN_CONFIG = {
  clientId: "Ov23liaxvKQHCWoQvVSe",
  owner: "linhhvd",
  repo: "MINT-YOGA-COFFEE",
  /** Phải khớp Authorization callback URL trên OAuth App. */
  redirectUri: "https://linhhvd.github.io/MINT-YOGA-COFFEE/admin-oauth.html",
  /** Cloudflare Worker đổi code → token. */
  exchangeUrl: "https://mint-oauth-exchange.linh-hvd.workers.dev/exchange",
  /** Worker gốc (OAuth + bot + /api). */
  workerBase: "https://mint-oauth-exchange.linh-hvd.workers.dev",
  /** Data API (KV/R2) — phase 1: chỉ /api/health; sau dùng khi đọc/ghi CF. */
  dataApiBase: "https://mint-oauth-exchange.linh-hvd.workers.dev/api",
  /** Base Pages (poll ảnh sau commit — tới khi admin ghi CF). */
  pagesBase: "https://linhhvd.github.io/MINT-YOGA-COFFEE",
  /** Scope ghi file public repo (tới khi bỏ commitFiles). */
  scope: "public_repo",
  storageKey: "mint.admin.github",
};
