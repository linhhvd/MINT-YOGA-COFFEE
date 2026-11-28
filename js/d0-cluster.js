/**
 * Quy tắc 1. Overlay-scrim-lock
 * (docs/site-template.md — tên cũ docs: D0).
 *
 * Mở = luôn: (1) scrim trong viewport (Quy tắc 0) → (2) lock → (3) panel.
 * Đóng = ngược. Chồng lớp: mỗi `id` một cụm (scrim riêng + depth+1); đóng trên → còn dưới.
 * Chỉ scrim+khóa — không đụng kích thước panel.
 */
(function (global) {
  const BASE_Z = 90000;
  /** @type {Map<string, { scrim: Element|null, panel: Element, externalScrim: boolean }>} */
  const active = new Map();
  let layer = 0;

  function ensureExternalScrim(id) {
    let el = document.querySelector(`[data-d0-scrim="${id}"]`);
    if (!el) {
      el = document.createElement("div");
      el.className = "mint-d0-scrim";
      el.setAttribute("data-d0-scrim", id);
      el.setAttribute("aria-hidden", "true");
      el.hidden = true;
      document.documentElement.append(el);
    }
    return el;
  }

  /**
   * @param {{
   *   id: string,
   *   panel: Element,
   *   scrim?: Element|null,
   *   externalScrim?: boolean
   * }} opts
   * `scrim` nằm trong `panel` → không tạo scrim ngoài (vd. event-overlay).
   * Cùng `id` đã mở → chỉ đảm bảo hiện panel, không lock thêm.
   */
  function open(opts) {
    const id = opts && opts.id;
    const panel = opts && opts.panel;
    if (!id || !panel) return;

    if (active.has(id)) {
      panel.hidden = false;
      return;
    }

    layer += 1;
    const z = BASE_Z + layer * 2;

    let scrim = opts.scrim || null;
    let external = opts.externalScrim;
    if (external == null) {
      external = !(scrim && panel.contains(scrim));
    }
    if (external) {
      scrim = ensureExternalScrim(id);
      scrim.style.zIndex = String(z);
      scrim.hidden = false;
      if (typeof global.syncViewportLayers === "function") global.syncViewportLayers();
      panel.style.zIndex = String(z + 1);
    } else {
      panel.style.zIndex = String(z);
    }

    if (global.MintPageScrollLock) {
      global.MintPageScrollLock.lock();
      global.MintPageScrollLock.bindTouchShield(panel);
    }

    panel.hidden = false;
    active.set(id, { scrim, panel, externalScrim: Boolean(external) });
  }

  /**
   * @param {{ id: string, hidePanel?: boolean }} opts
   * `hidePanel` mặc định true. Đóng cụm đỉnh/đúng id: panel → scrim → unlock.
   */
  function close(opts) {
    const id = opts && opts.id;
    if (!id || !active.has(id)) return;
    const entry = active.get(id);
    active.delete(id);

    const hidePanel = !opts || opts.hidePanel !== false;
    if (hidePanel) entry.panel.hidden = true;
    entry.panel.style.zIndex = "";

    if (entry.externalScrim && entry.scrim) {
      entry.scrim.hidden = true;
      entry.scrim.style.zIndex = "";
    }

    if (global.MintPageScrollLock) global.MintPageScrollLock.unlock();
  }

  global.MintD0Cluster = {
    open,
    close,
    isOpen: (id) => active.has(id),
    size: () => active.size,
  };
})(typeof window !== "undefined" ? window : globalThis);
