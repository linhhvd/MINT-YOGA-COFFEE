/** Cấu hình admin gallery (Client ID công khai). Secret chỉ trên Worker. */
window.MINT_ADMIN_CONFIG = {
  clientId: "Ov23liaxvKQHCWoQvVSe",
  owner: "linhhvd",
  /** Khớp Worker ADMIN_GITHUB_LOGIN — danh sách username, cách nhau bởi dấu phẩy. */
  adminGithubLogin: "linhhvd,lsthuytien",
  /** Chỉ những username này thấy nút Quản lý prompt bot. */
  adminBotLogin: "linhhvd",
  repo: "MINT-YOGA-COFFEE",
  /** Phải khớp Authorization callback URL trên OAuth App. */
  redirectUri: "https://mint-yoga-coffee.linh-hvd.workers.dev/admin-oauth.html",
  /** Cloudflare Worker đổi code → token. */
  exchangeUrl: "https://mint-oauth-exchange.linh-hvd.workers.dev/exchange",
  /** Worker gốc (OAuth + bot + /api). */
  workerBase: "https://mint-oauth-exchange.linh-hvd.workers.dev",
  /** Data API (KV/R2). Dùng Worker API trực tiếp — proxy host `/api` chỉ khi đã bật (tránh 404 làm trắng trang). */
  dataApiBase: "https://mint-oauth-exchange.linh-hvd.workers.dev/api",
  /** Host public (Cloudflare Pages). */
  pagesBase: "https://mint-yoga-coffee.linh-hvd.workers.dev",
  /** Scope OAuth — chứng minh admin (Worker kiểm tra login). */
  scope: "public_repo",
  storageKey: "mint.admin.github",
};
