/** Cấu hình admin gallery (Client ID công khai). Secret chỉ trên Worker. */
const MINT_SITE = "https://mint-yoga-coffee.linh-hvd.workers.dev";
const mintApiOrigin =
  typeof location !== "undefined" && location.origin === MINT_SITE ? location.origin : MINT_SITE;

window.MINT_ADMIN_CONFIG = {
  clientId: "Ov23liaxvKQHCWoQvVSe",
  owner: "linhhvd",
  /** Khớp Worker ADMIN_GITHUB_LOGIN — danh sách username, cách nhau bởi dấu phẩy. */
  adminGithubLogin: "linhhvd,lsthuytien",
  /** Chỉ những username này thấy nút Quản lý bot. */
  adminBotLogin: "linhhvd",
  repo: "MINT-YOGA-COFFEE",
  /** Phải khớp Authorization callback URL trên OAuth App. Cả trang CF và GitHub Pages dùng URL này. */
  redirectUri: "https://mint-yoga-coffee.linh-hvd.workers.dev/admin-oauth.html",
  /** Cloudflare Worker đổi code → token. Cùng host trang. */
  exchangeUrl: `${mintApiOrigin}/exchange`,
  /** Worker trang (OAuth + bot + /api). */
  workerBase: mintApiOrigin,
  /** Data API (KV/R2) trên Worker trang. */
  dataApiBase: `${mintApiOrigin}/api`,
  /** Host public (Cloudflare Pages). */
  pagesBase: "https://mint-yoga-coffee.linh-hvd.workers.dev",
  /** Scope OAuth — chứng minh admin (Worker kiểm tra login). */
  scope: "public_repo",
  storageKey: "mint.admin.github",
};

/** GitHub Pages gửi state `ghp.` + nonce. Trang CF gửi nonce trần. */
window.mintOauthStateFor = function mintOauthStateFor(origin, nonce) {
  return origin === "https://linhhvd.github.io" ? `ghp.${nonce}` : nonce;
};
