/**
 * Nhớ scrollTop của overlay cha. Không khóa cuộn trang.
 * Không nuốt touchmove / wheel — quẹt và lăn để mặc định.
 * Overlay con chỉ tăng depth: không nhớ, không phục hồi.
 */
(function (global) {
  let depth = 0;
  let savedY = 0;
  let hasSaved = false;

  function lock() {
    if (depth === 0) {
      savedY = window.scrollY || 0;
      hasSaved = true;
    }
    depth += 1;
    return savedY;
  }

  function unlock() {
    if (depth <= 0) return;
    depth -= 1;
    if (depth > 0 || !hasSaved) return;
    const y = savedY;
    hasSaved = false;
    const root = document.documentElement;
    const prev = root.style.scrollBehavior;
    root.style.scrollBehavior = "auto";
    window.scrollTo(0, y);
    root.style.scrollBehavior = prev;
  }

  /** Giữ tên cũ. Không gắn listener nuốt quẹt. */
  function bindTouchShield() {}

  global.MintPageScrollLock = {
    lock,
    unlock,
    bindTouchShield,
    depth: () => depth,
    savedY: () => savedY,
  };
})(typeof window !== "undefined" ? window : globalThis);
