/**
 * Admin overlay: list ↔ form sửa trong cùng một cửa sổ (Quy tắc 1 + Phần D).
 * Dirty → confirm; OK thoát form → về list (`onClose` trả `false`, giữ MintWindowStack).
 */
(function (global) {
  /* 15/12/2026: câu hỏi chung cho thông báo và bài viết. (Chỉnh bởi Grok Bot (Coder)) */
  const DEFAULT_DISCARD_MSG = "Có thay đổi chưa lưu. Đóng và bỏ thay đổi?";

  /**
   * @param {{
   *   isEditing: () => boolean,
   *   isDirty?: () => boolean,
   *   onBackToList: () => void,
   *   skipConfirm?: boolean,
   *   confirmMessage?: string
   * }} opts
   * @returns {"not-editing"|"stay"|"left-edit"}
   */
  function leaveAdminSubform(opts) {
    const o = opts || {};
    if (typeof o.isEditing !== "function" || !o.isEditing()) return "not-editing";
    const skipConfirm = Boolean(o.skipConfirm);
    const msg = o.confirmMessage || DEFAULT_DISCARD_MSG;
    const dirty = typeof o.isDirty === "function" && o.isDirty();
    if (!skipConfirm && dirty && !window.confirm(msg)) return "stay";
    if (typeof o.onBackToList === "function") o.onBackToList();
    return "left-edit";
  }

  /**
   * Handler `onClose` cho `MintWindowStack` / `pushAdminWindow`.
   * @returns {false|void} `false` = giữ overlay (về list sau khi bỏ sửa).
   */
  function onAdminManageOverlayClose(opts) {
    const o = opts || {};
    if (typeof o.isBusy === "function" && o.isBusy()) return false;
    const left = leaveAdminSubform({
      isEditing: o.isEditing,
      isDirty: o.isDirty,
      onBackToList: o.onBackToList,
      skipConfirm: true,
      confirmMessage: o.confirmMessage,
    });
    if (left === "left-edit" || left === "stay") return false;
    if (typeof o.closeManage === "function") o.closeManage();
  }

  /** Nút Hủy trên foot form sửa. */
  function requestCancelAdminSubform(opts) {
    const o = opts || {};
    if (typeof o.isBusy === "function" && o.isBusy()) return;
    leaveAdminSubform({
      isEditing: o.isEditing,
      isDirty: o.isDirty,
      onBackToList: o.onBackToList,
      skipConfirm: false,
      confirmMessage: o.confirmMessage,
    });
  }

  global.MintAdminEditInOverlay = {
    DEFAULT_DISCARD_MSG,
    leaveAdminSubform,
    onAdminManageOverlayClose,
    requestCancelAdminSubform,
  };
})(typeof window !== "undefined" ? window : globalThis);