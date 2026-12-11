import assert from "node:assert/strict";
import test from "node:test";
import {
  oauthStateFor,
  previewDoneUrl,
  previewNonceFromState,
  PROD_OAUTH_REDIRECT,
} from "./preview-oauth.mjs";

test("trang CF giữ nguyên state", () => {
  assert.equal(oauthStateFor("https://mint-yoga-coffee.linh-hvd.workers.dev", "abc-12345"), "abc-12345");
});

test("trang GitHub Pages gắn tiền tố ghp", () => {
  assert.equal(oauthStateFor("https://linhhvd.github.io", "abc-12345"), "ghp.abc-12345");
});

test("đọc nonce preview và bỏ state lệch", () => {
  assert.equal(previewNonceFromState("ghp.abc-12345"), "abc-12345");
  assert.equal(previewNonceFromState("abc-12345"), "");
  assert.equal(previewNonceFromState("ghp.bad nonce"), "");
});

test("xong thì về đúng trang preview, callback CF không đổi", () => {
  const url = new URL(previewDoneUrl("gho_token", "abc-12345"));
  assert.equal(url.origin + url.pathname, "https://linhhvd.github.io/MINT-YOGA-COFFEE/admin-oauth.html");
  assert.equal(url.search, "");
  const hash = new URLSearchParams(url.hash.slice(1));
  assert.equal(hash.get("token"), "gho_token");
  assert.equal(hash.get("state"), "abc-12345");
  assert.equal(PROD_OAUTH_REDIRECT, "https://mint-yoga-coffee.linh-hvd.workers.dev/admin-oauth.html");
});
