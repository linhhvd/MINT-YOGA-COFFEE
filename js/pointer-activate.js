/**
 * Kích hoạt UI bằng pointerup (touch-safe).
 * click chỉ chạy khi không vừa xử lý pointer (bàn phím Enter/Space / .click()).
 * Quy ước chạm: PROJECT.md, .cursor/rules/responsive.mdc.
 */
(function (global) {
  /** Sau pointerup đóng overlay: click synth không rơi xuống nút dưới (vd. Menu). */
  function suppressSyntheticClickThrough() {
    const block = (event) => {
      event.preventDefault();
      event.stopPropagation();
    };
    const cleanup = () => {
      document.removeEventListener("click", block, true);
      document.removeEventListener("pointerup", block, true);
    };
    document.addEventListener("click", block, true);
    document.addEventListener("pointerup", block, true);
    window.setTimeout(cleanup, 500);
  }

  global.suppressSyntheticClickThrough = suppressSyntheticClickThrough;

  function bindActivate(el, handler, options) {
    if (!el || typeof handler !== "function") return;
    const opts = options || {};
    let fromPointer = false;
    let clearTimer = 0;

    const arm = () => {
      fromPointer = true;
      window.clearTimeout(clearTimer);
      clearTimer = window.setTimeout(() => {
        fromPointer = false;
      }, 400);
    };

    el.addEventListener("pointerup", (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      if (opts.shouldHandle && !opts.shouldHandle(event)) return;
      arm();
      if (opts.preventDefault) event.preventDefault();
      handler(event);
      if (opts.suppressClickThrough) suppressSyntheticClickThrough();
    });

    el.addEventListener("click", (event) => {
      if (fromPointer) {
        fromPointer = false;
        window.clearTimeout(clearTimer);
        event.preventDefault();
        return;
      }
      if (opts.shouldHandle && !opts.shouldHandle(event)) return;
      if (opts.preventDefault) event.preventDefault();
      handler(event);
      if (opts.suppressClickThrough) suppressSyntheticClickThrough();
    });
  }

  global.bindActivate = bindActivate;
})(typeof window !== "undefined" ? window : globalThis);
