/**
 * Quy tắc 1. Overlay và scrim
 * (tên cũ: D0). Chi tiết: PROJECT.md, .cursor/rules/responsive.mdc.
 *
 * Mở cha: scrim 50% + panel (chặn click/tap) + nhớ scrollTop. Không khóa cuộn.
 * Mở con: cùng scrim và panel, không nhớ scrollTop.
 * Đóng cụm cuối: phục hồi scrollTop trước, rồi gỡ panel và scrim.
 * Không nuốt quẹt / lăn. Không đụng kích thước panel.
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
   * Cùng `id` đã mở → chỉ đảm bảo hiện panel, không nhớ scrollTop thêm.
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

    if (global.MintPageScrollLock) global.MintPageScrollLock.lock();

    panel.hidden = false;
    active.set(id, { scrim, panel, externalScrim: Boolean(external) });
  }

  /**
   * @param {{ id: string, hidePanel?: boolean }} opts
   * `hidePanel` mặc định true.
   * Cụm cuối: phục hồi scrollTop khi panel còn hiện, rồi gỡ panel và scrim.
   * Cụm con: không đụng scrollTop.
   */
  function close(opts) {
    const id = opts && opts.id;
    if (!id || !active.has(id)) return;
    const entry = active.get(id);
    active.delete(id);

    if (global.MintPageScrollLock) global.MintPageScrollLock.unlock();

    const hidePanel = !opts || opts.hidePanel !== false;
    if (hidePanel) entry.panel.hidden = true;
    entry.panel.style.zIndex = "";

    if (entry.externalScrim && entry.scrim) {
      entry.scrim.hidden = true;
      entry.scrim.style.zIndex = "";
    }
  }

  global.MintD0Cluster = {
    open,
    close,
    isOpen: (id) => active.has(id),
    size: () => active.size,
  };
})(typeof window !== "undefined" ? window : globalThis);
