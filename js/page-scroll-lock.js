/**
 * Khóa scroll trang khi popup/overlay/scrim mở — Phần D, không ngoại lệ.
 * iOS: body fixed + top âm; touchmove trên shell (passive:false) chặn xuyên.
 */
(function (global) {
  let depth = 0;
  let savedY = 0;

  const SCROLL_ALLOW =
    ".admin-overlay__body, .article-overlay__layout, .article-overlay__text, " +
    ".article-overlay__photos, .event-overlay__panel, " +
    ".event-overlay__main, .articles-admin-parts, .schedule-admin-form, .notices-admin-form, " +
    ".intro-admin-form, .photo-overlay__stage, .mint-bot__log";

  function lock() {
    if (depth === 0) {
      savedY = window.scrollY || 0;
      document.documentElement.classList.add("is-page-scroll-locked");
      document.body.classList.add("is-page-scroll-locked");
    }
    depth += 1;
    return savedY;
  }

  function unlock() {
    if (depth <= 0) return;
    depth -= 1;
    if (depth === 0) {
      document.documentElement.classList.remove("is-page-scroll-locked");
      document.body.classList.remove("is-page-scroll-locked");
      document.body.style.top = "";
      /* Không scrollTo: trang không đổi vị trí khi lock (chỉ overflow hidden). */
    }
  }

  function onTouchShield(event) {
    if (depth <= 0) return;
    if (event.target.closest("video") && event.target.controls) return;
    if (event.target.closest("input, textarea, select, option, [contenteditable='true']")) {
      return;
    }
    if (
      event.target.closest(
        "button, a, [data-photo-close], .photo-overlay__nav, " +
          "[data-event-dismiss], [data-essay-close]"
      )
    ) {
      return;
    }
    if (event.target.closest(SCROLL_ALLOW)) return;
    event.preventDefault();
  }

  const boundRoots = new WeakSet();

  function bindTouchShield(root) {
    if (!root || boundRoots.has(root)) return;
    root.addEventListener("touchmove", onTouchShield, { passive: false });
    boundRoots.add(root);
  }

  global.MintPageScrollLock = {
    lock,
    unlock,
    bindTouchShield,
    depth: () => depth,
    savedY: () => savedY,
  };
})(typeof window !== "undefined" ? window : globalThis);