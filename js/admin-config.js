/** Cấu hình admin gallery (Client ID công khai). Secret chỉ trên Worker. */
window.MINT_ADMIN_CONFIG = {
  clientId: "Ov23liaxvKQHCWoQvVSe",
  owner: "linhhvd",
  repo: "MINT-YOGA-COFFEE",
  /** Phải khớp Authorization callback URL trên OAuth App. */
  redirectUri: "https://linhhvd.github.io/MINT-YOGA-COFFEE/admin-oauth.html",
  /**
   * Sau khi deploy Worker: URL đầy đủ tới /exchange
   * vd. https://mint-github-oauth-exchange.xxxx.workers.dev/exchange
   */
  exchangeUrl: "",
  /** Scope ghi file public repo. */
  scope: "public_repo",
  storageKey: "mint.admin.github",
};
