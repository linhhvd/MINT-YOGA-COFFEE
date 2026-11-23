/** Cấu hình admin gallery (Client ID công khai). Secret chỉ trên Worker. */
window.MINT_ADMIN_CONFIG = {
  clientId: "Ov23liaxvKQHCWoQvVSe",
  owner: "linhhvd",
  repo: "MINT-YOGA-COFFEE",
  /** Phải khớp Authorization callback URL trên OAuth App. */
  redirectUri: "https://linhhvd.github.io/MINT-YOGA-COFFEE/admin-oauth.html",
  /** Cloudflare Worker đổi code → token. */
  exchangeUrl: "https://mint-oauth-exchange.linh-hvd.workers.dev/exchange",
  /** Base Pages (poll ảnh sau commit). */
  pagesBase: "https://linhhvd.github.io/MINT-YOGA-COFFEE",
  /** Scope ghi file public repo. */
  scope: "public_repo",
  storageKey: "mint.admin.github",
};
