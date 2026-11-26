/**
 * Kích hoạt UI bằng pointerup (touch-safe).
 * click chỉ chạy khi không vừa xử lý pointer (bàn phím Enter/Space / .click()).
 * Xem docs/site-template.md (Phần B).
 */
(function (global) {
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
    });
  }

  global.bindActivate = bindActivate;
})(typeof window !== "undefined" ? window : globalThis);
