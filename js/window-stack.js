/**
 * Stack cửa sổ (popup) — PROJECT.md, .cursor/rules/responsive.mdc.
 * Escape đóng lớp đỉnh; dirty → confirm native; đóng xong focus X lớp dưới.
 */
(function (global) {
  /** @type {Array<{
   *   id: string,
   *   onClose: () => (boolean|void),
   *   isDirty?: () => boolean,
   *   confirmMessage?: string,
   *   getCloseButton?: () => (Element|null),
   *   getElement?: () => (Element|null),
   *   closeButton?: Element|null,
   *   element?: Element|null
   * }>} */
  const stack = [];

  function findIndex(id) {
    return stack.findIndex((entry) => entry.id === id);
  }

  function resolveEl(entry, kind) {
    if (!entry) return null;
    if (kind === "close") {
      if (typeof entry.getCloseButton === "function") return entry.getCloseButton();
      return entry.closeButton || null;
    }
    if (typeof entry.getElement === "function") return entry.getElement();
    return entry.element || null;
  }

  function focusClose(entry) {
    const btn = resolveEl(entry, "close");
    if (!btn || typeof btn.focus !== "function") return;
    try {
      btn.focus({ preventScroll: true });
    } catch (error) {
      btn.focus();
    }
  }

  function refreshAria() {
    stack.forEach((entry, index) => {
      const el = resolveEl(entry, "element");
      if (!el || !el.setAttribute) return;
      const top = index === stack.length - 1;
      if (el.hasAttribute("aria-modal") || el.getAttribute("role") === "dialog") {
        el.setAttribute("aria-modal", top ? "true" : "false");
      }
    });
  }

  function top() {
    return stack.length ? stack[stack.length - 1] : null;
  }

  function isBusyBlocked() {
    return document.documentElement.classList.contains("is-admin-busy");
  }

  /**
   * Đăng ký / đưa cửa sổ lên đỉnh stack và focus nút X.
   * Cùng `id` đã có → đưa lên đỉnh (không nhân đôi).
   */
  function push(entry) {
    if (!entry || !entry.id || typeof entry.onClose !== "function") return;
    const existing = findIndex(entry.id);
    if (existing >= 0) stack.splice(existing, 1);
    stack.push(entry);
    refreshAria();
    focusClose(entry);
  }

  /** Gỡ khỏi stack (sau khi đã đóng UI). Focus X cửa sổ còn lại trên cùng. */
  function remove(id) {
    const index = findIndex(id);
    if (index < 0) return;
    stack.splice(index, 1);
    refreshAria();
    focusClose(top());
  }

  /**
   * Đóng cửa sổ `id` (mặc định = đỉnh).
   * Dirty → confirm. `onClose` trả `false` = vẫn mở (vd. huỷ edit về list) → giữ stack.
   */
  function requestClose(id) {
    if (isBusyBlocked()) return false;
    const index = id != null ? findIndex(id) : stack.length - 1;
    if (index < 0) return false;
    const entry = stack[index];
    if (typeof entry.isDirty === "function" && entry.isDirty()) {
      const msg =
        entry.confirmMessage ||
        "Có thay đổi chưa lưu. Đóng và bỏ thay đổi?";
      if (!window.confirm(msg)) {
        focusClose(entry);
        return false;
      }
    }
    let keep = false;
    try {
      keep = entry.onClose() === false;
    } catch (error) {
      keep = false;
      throw error;
    }
    if (keep) {
      refreshAria();
      focusClose(entry);
      return false;
    }
    if (findIndex(entry.id) >= 0) remove(entry.id);
    else {
      refreshAria();
      focusClose(top());
    }
    return true;
  }

  function onKeydown(event) {
    if (event.key !== "Escape") return;
    if (isBusyBlocked()) return;
    if (!stack.length) return;
    /* Không cướp Escape khi đang gõ trong IME / combobox native mở — vẫn đóng cửa sổ theo quy tắc. */
    event.preventDefault();
    requestClose();
  }

  document.addEventListener("keydown", onKeydown, true);

  global.MintWindowStack = {
    push,
    remove,
    requestClose,
    top,
    focusTop: () => focusClose(top()),
    size: () => stack.length,
  };
})(typeof window !== "undefined" ? window : globalThis);
