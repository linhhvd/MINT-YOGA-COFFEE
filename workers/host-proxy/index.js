/**
 * Trang tĩnh + bot / API trên cùng Worker mint-yoga-coffee.
 * /bot, /api, /exchange chạy tại chỗ. Ảnh HTML còn lại lấy từ assets.
 */
import { handleMintRequest } from "../github-oauth-exchange/src/index.js";

function isMintApi(path) {
  return (
    path === "/bot" ||
    path === "/exchange" ||
    path === "/api" ||
    path.startsWith("/api/")
  );
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/$/, "") || "/";
    if (isMintApi(path)) return handleMintRequest(request, env);
    return env.ASSETS.fetch(request);
  },
};
