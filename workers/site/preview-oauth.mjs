/** Đăng nhập admin từ GitHub Pages. Callback OAuth vẫn là trang CF. */

export const PREVIEW_ORIGIN = "https://linhhvd.github.io";
export const PREVIEW_OAUTH_PAGE = "https://linhhvd.github.io/MINT-YOGA-COFFEE/admin-oauth.html";
export const PROD_OAUTH_REDIRECT = "https://mint-yoga-coffee.linh-hvd.workers.dev/admin-oauth.html";

export function oauthStateFor(origin, nonce) {
  return origin === PREVIEW_ORIGIN ? `ghp.${nonce}` : nonce;
}

/** Nonce nếu state là đăng nhập preview. Rỗng nếu không phải hoặc nonce lệch. */
export function previewNonceFromState(state) {
  const raw = String(state || "");
  if (!raw.startsWith("ghp.")) return "";
  const nonce = raw.slice(4);
  if (!/^[A-Za-z0-9._-]{8,80}$/.test(nonce)) return "";
  return nonce;
}

export function previewDoneUrl(token, nonce) {
  const hash = new URLSearchParams({ token, state: nonce });
  return `${PREVIEW_OAUTH_PAGE}#${hash.toString()}`;
}

export function previewErrorUrl(nonce, error) {
  const hash = new URLSearchParams({ error: String(error || "token"), state: nonce });
  return `${PREVIEW_OAUTH_PAGE}#${hash.toString()}`;
}
