/**
 * Hàm thuần cho admin (không DOM, không mạng) — dùng chung trình duyệt và test Node.
 * Trình duyệt: window.MintAdminPure. Node: require("./js/admin-pure.js").
 * (Chỉnh bởi Grok Bot (Coder) — 14/12/2026, sửa lỗi loại 1)
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module && module.exports) module.exports = api;
  if (root) root.MintAdminPure = api;
})(typeof window !== "undefined" ? window : null, function () {
  /**
   * Khối chữ bài viết: file lưu luôn kết thúc bằng một "\n" (Lưu tự thêm).
   * Lúc nạp vào ô sửa bỏ đúng một "\n" cuối để Lưu lại không dài thêm dòng trống.
   */
  function stripOneTrailingNewline(text) {
    const s = String(text ?? "");
    if (s.endsWith("\r\n")) return s.slice(0, -2);
    if (s.endsWith("\n")) return s.slice(0, -1);
    return s;
  }

  return { stripOneTrailingNewline };
});
