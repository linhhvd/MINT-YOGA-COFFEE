const toggle = document.querySelector(".nav-toggle");
const nav = document.querySelector("#site-nav");

/** Quy tắc 3: hẹp ≤499 · TB 500–900 · rộng ≥901. */
const BP_NARROW_MAX_PX = 499;
const BP_TB_MIN_PX = 500;
const BP_TB_MAX_PX = 900;
const BP_WIDE_MIN_PX = 901;
const mqMaxWidth = (px) => window.matchMedia(`(max-width: ${px}px)`);
const mqMinWidth = (px) => window.matchMedia(`(min-width: ${px}px)`);
/** Hẹp + TB: nút menu, slogan dock. Rộng: menu hàng chữ. */
const phoneHeader = mqMaxWidth(BP_TB_MAX_PX);

/** Mở URL trong cùng stack cử chỉ người dùng (iOS tel:). */
function activateHref(href) {
  if (!href) return;
  const a = document.createElement("a");
  a.href = href;
  a.setAttribute("rel", "noopener");
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/**
 * Tel: synthetic <a>.click().
 * Zalo: để https://zalo.me/… native (scheme+fallback gây Open 2 lần).
 * Messenger iOS: m.me hay mở Safari — dùng fb-messenger://, không fallback https.
 */
document.querySelectorAll('[data-contact="tel"]').forEach((el) => {
  bindActivate(el, () => {
    activateHref(el.getAttribute("href"));
  });
});

document.querySelectorAll('[data-contact="messenger"]').forEach((el) => {
  bindActivate(
    el,
    (event) => {
      if (!/iPhone|iPad|iPod/i.test(navigator.userAgent || "")) return;
      event.preventDefault();
      const page = el.getAttribute("data-page") || "108281021105168";
      activateHref(`fb-messenger://user-thread/${page}`);
    },
    {
      shouldHandle: () => /iPhone|iPad|iPod/i.test(navigator.userAgent || ""),
      preventDefault: true,
    }
  );
});

/** Đóng menu hẹp/TB — gọi khi mở bất kỳ popup/overlay. */
function closeSiteNav() {
  if (!toggle || !nav) return;
  const scrim = document.querySelector("[data-nav-scrim]");
  const wasOpen = nav.classList.contains("is-open");
  nav.classList.remove("is-open");
  document.documentElement.classList.remove("is-nav-open");
  if (scrim) scrim.hidden = true;
  toggle.setAttribute("aria-expanded", "false");
  toggle.setAttribute("aria-label", "Mở menu");
  if (nav && mqMaxWidth(BP_TB_MAX_PX).matches && !nav.classList.contains("is-open")) {
    nav.setAttribute("aria-hidden", "true");
  }
}

window.closeSiteNav = closeSiteNav;

if (toggle && nav) {
  const scrim = document.querySelector("[data-nav-scrim]");

  const setMenu = (open) => {
    /* Quy tắc 1 — scrim trong suốt; không khóa scroll (chặn tap; desktop giữ scrollbar). */
    placeSiteNavSafe();
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Đóng menu" : "Mở menu");
    if (phoneHeader.matches) {
      nav.setAttribute("aria-hidden", open ? "false" : "true");
    }
    if (open) {
      syncNavPanelTop();
      syncMenuOrigin();
      if (scrim) scrim.hidden = false;
      syncViewportLayers();
      nav.classList.remove("is-open");
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          nav.classList.add("is-open");
          document.documentElement.classList.add("is-nav-open");
          syncMenuScrimTop();
        });
      });
    } else {
      nav.classList.remove("is-open");
      document.documentElement.classList.remove("is-nav-open");
      if (scrim) scrim.hidden = true;
      syncMenuScrimTop();
    }
  };

  nav.addEventListener("transitionend", (event) => {
    if (event.target !== nav) return;
    if (event.propertyName !== "transform" && event.propertyName !== "opacity") return;
    syncMenuScrimTop();
  });

  bindActivate(toggle, () => {
    setMenu(!nav.classList.contains("is-open"));
  });

  if (scrim) {
    let scrimPointer = null;
    scrim.addEventListener("pointerdown", (event) => {
      scrimPointer = { x: event.clientX, y: event.clientY, id: event.pointerId };
    });
    scrim.addEventListener("pointercancel", () => {
      scrimPointer = null;
    });
    bindActivate(scrim, () => setMenu(false), {
      preventDefault: true,
      suppressClickThrough: true,
      shouldHandle: (event) => {
        const start = scrimPointer;
        scrimPointer = null;
        if (!start || start.id !== event.pointerId) return true;
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        return Math.hypot(dx, dy) < 12;
      },
    });
  }

  nav.querySelectorAll("a").forEach((link) => {
    bindActivate(
      link,
      (event) => {
        if (link.hasAttribute("data-admin-auth")) return;
        const href = link.getAttribute("href");
        if (!href || href.charAt(0) !== "#") return;
        let id = href.slice(1);
        try {
          id = decodeURIComponent(id);
        } catch (error) {
          /* giữ raw */
        }
        if (id !== "contact" && !document.getElementById(id)) return;
        event.preventDefault();
        event.stopPropagation();
        /* Chặn handler document (cùng pointerup) cuộn lần 2 / hash khác. */
        event.mintNavHandled = true;
        setMenu(false);
        if (history.pushState) history.pushState(null, "", href);
        else window.location.hash = href;
        scrollPageToSection(id);
      },
      {
        preventDefault: true,
        suppressClickThrough: true,
        shouldHandle: (event) => {
          if (link.hasAttribute("data-admin-auth")) return false;
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
          const href = link.getAttribute("href");
          if (!href || href.charAt(0) !== "#" || href.length < 2) return false;
          let id = href.slice(1);
          try {
            id = decodeURIComponent(id);
          } catch (error) {
            /* giữ raw */
          }
          return id === "contact" || Boolean(document.getElementById(id));
        },
      }
    );
  });

  const syncMobileNavAria = () => {
    if (!phoneHeader.matches) {
      nav.removeAttribute("aria-hidden");
      return;
    }
    if (!nav.classList.contains("is-open")) {
      nav.setAttribute("aria-hidden", "true");
    }
  };
  syncMobileNavAria();
  phoneHeader.addEventListener("change", syncMobileNavAria);
}

const header = document.querySelector(".site-header");
const heroSlogan = document.querySelector(".hero__slogan");
const headerSlogan = document.querySelector(".brand__slogan");
const narrowLayout = window.matchMedia("(max-width: 499.98px)");
let noticesNarrowLayoutBound = false;
const wideLayout = mqMinWidth(BP_WIDE_MIN_PX);

const NOTICES_SECTION = {
  /** JSON `{ nextId, items }` hoặc mảng cũ. Mỗi tin: id, title, date, expires, body; color? (G|P|O = sự kiện; không = kem). */
  file: "data/thông báo/thông báo.json",
  rootSelector: "#notices-root",
  statusId: "notices-status",
  emptyText: "Chưa có thông báo.",
  failText: "Chưa tải được thông báo.",
  moreText: "Xem thông báo cũ hơn...",
  lessText: "Ẩn bớt thông báo...",
  restClass: "notices__rest",
  moreCardClass: "notices__card--more",
  moreBtnClass: "notices__more",
  idPrefix: "tb",
};

const ARTICLES_SECTION = {
  dir: "data/bài viết",
  listFile: "_list.csv",
  rootSelector: "#articles-root",
  statusId: "articles-status",
  emptyText: "Chưa có bài viết.",
  failText: "Chưa tải được bài viết.",
  idPrefix: "bv",
  withImages: true,
  layout: "articles-grid",
};

function measureSloganLines(el, fontSizePx) {
  const cs = getComputedStyle(el);
  const parts = el.innerHTML.split(/<br\s*\/?>/i);
  let max = 0;
  for (const part of parts) {
    const span = document.createElement("span");
    span.style.cssText = [
      "position:absolute",
      "visibility:hidden",
      "white-space:nowrap",
      `font-family:${cs.fontFamily}`,
      `font-weight:${cs.fontWeight}`,
      `font-style:${cs.fontStyle}`,
      `letter-spacing:${cs.letterSpacing}`,
      `font-size:${fontSizePx}px`,
    ].join(";");
    span.innerHTML = part;
    document.body.appendChild(span);
    max = Math.max(max, span.getBoundingClientRect().width);
    span.remove();
  }
  return max || 1;
}

function headerSloganShouldShow() {
  if (!header) return false;
  if (phoneHeader.matches) return header.classList.contains("is-slogan-docked");
  if (wideLayout.matches) {
    return header.classList.contains("is-scrolled") || header.classList.contains("is-slogan-docked");
  }
  return false;
}

function fitHeaderSlogan() {
  if (!header || !headerSlogan) return;
  if (!headerSloganShouldShow()) {
    headerSlogan.style.fontSize = "";
    return;
  }
  const logo = header.querySelector(".brand__logo--teal") || header.querySelector(".brand__logo");
  const menu = header.querySelector(".nav-toggle");
  const nav = header.querySelector(".site-nav");
  const lockup = header.querySelector(".brand-lockup");
  if (!logo || !lockup) return;

  const rightEdge = phoneHeader.matches
    ? menu && menu.getBoundingClientRect().left
    : nav && nav.getBoundingClientRect().left;
  if (rightEdge == null) return;

  // Khoảng trống giữa mép phải logo và mép trái menu / nav (slogan canh giữa).
  const avail = rightEdge - logo.getBoundingClientRect().right - 12;
  if (avail < 48) return;

  const logoH = logo.getBoundingClientRect().height || 32;
  // Cỡ chữ ~42% chiều cao logo; tối đa ~0.72rem khi logo 2rem.
  const maxPx = Math.min(logoH * 0.42, 14);
  const minPx = Math.max(9, logoH * 0.28);
  const ref = 12;
  const lineW = measureSloganLines(headerSlogan, ref);
  // Vừa khoảng logo–menu; vẫn đúng 2 dòng, không tràn.
  const fitted = Math.min(Math.max((avail / lineW) * ref * 0.82, minPx), maxPx);
  headerSlogan.style.fontSize = `${fitted.toFixed(2)}px`;
}

const footerAddress = document.querySelector(".footer-address");
const footerNote = document.querySelector(".footer-note");

function measurePlainTextWidth(text, fontSizePx, el) {
  const cs = getComputedStyle(el);
  const span = document.createElement("span");
  span.style.cssText = [
    "position:absolute",
    "visibility:hidden",
    "white-space:nowrap",
    `font-family:${cs.fontFamily}`,
    `font-weight:${cs.fontWeight}`,
    `font-style:${cs.fontStyle}`,
    `letter-spacing:${cs.letterSpacing}`,
    `font-size:${fontSizePx}px`,
  ].join(";");
  span.textContent = text;
  document.body.appendChild(span);
  const width = span.getBoundingClientRect().width;
  span.remove();
  return width || 1;
}

/** Co font địa chỉ footer theo bề rộng thực tế — luôn 1 dòng, không xuống hàng. */
function fitFooterAddress() {
  if (!footerAddress || !footerNote) return;
  footerAddress.style.fontSize = "";
  const avail = Math.floor(footerNote.getBoundingClientRect().width);
  if (avail < 40) return;
  const text = (footerAddress.textContent || "").trim();
  if (!text) return;
  const maxPx = parseFloat(getComputedStyle(footerAddress).fontSize) || 17;
  const minPx = 9;
  const need = measurePlainTextWidth(text, maxPx, footerAddress);
  const fitted = Math.min(Math.max((avail / need) * maxPx * 0.98, minPx), maxPx);
  footerAddress.style.fontSize = `${fitted.toFixed(2)}px`;
}

/** Mục trang (menu) — thứ tự từ trên xuống. */
const PAGE_SECTION_IDS = [
  "home",
  "intro",
  "schedule",
  "notices",
  "articles",
  "contact",
];

/** Section đang neo dưới header (menu / spy) — giữ khi resize đổi layout. */
let lastActivePageSectionId = "home";

function isPageScrollLocked() {
  if (document.documentElement.classList.contains("is-page-scroll-locked")) return true;
  const lock = window.MintPageScrollLock;
  return Boolean(lock && typeof lock.depth === "function" && lock.depth() > 0);
}

/** Section đang xem: đỉnh đã qua mép dưới header (hoặc hash hợp lệ). */
function getActivePageSectionId() {
  if (isPageScrollLocked()) return lastActivePageSectionId;
  if (header) {
    const mark = header.getBoundingClientRect().bottom + 2;
    let current = "home";
    for (const id of PAGE_SECTION_IDS) {
      const el = document.getElementById(id);
      if (!el) continue;
      if (el.getBoundingClientRect().top <= mark) current = id;
    }
    return current;
  }
  const raw = (location.hash || "").replace(/^#/, "");
  let id = raw;
  try {
    id = decodeURIComponent(raw);
  } catch (error) {
    /* giữ raw */
  }
  if (id === "main-content") return "home";
  if (PAGE_SECTION_IDS.includes(id)) return id;
  return lastActivePageSectionId || "home";
}

function rememberActivePageSection(id) {
  if (!id) return;
  if (id === "main-content") id = "home";
  if (!PAGE_SECTION_IDS.includes(id)) return;
  lastActivePageSectionId = id;
}

/**
 * Cao header trắng. Header trong suốt đầu trang cao hơn;
 * scroll-padding phải theo header trắng, nếu không menu từ hero dừng sớm và lộ band trước.
 */
function whiteHeaderHeightPx() {
  if (!header) return 0;
  const white =
    header.classList.contains("is-scrolled") ||
    header.classList.contains("is-compact") ||
    header.classList.contains("is-slogan-docked");
  if (white) {
    const h = Math.ceil(header.getBoundingClientRect().height);
    if (h > 0) return h;
  }
  const rootPx = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const rem = parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue("--header-compact")
  );
  if (Number.isFinite(rootPx) && rootPx > 0 && Number.isFinite(rem) && rem > 0) {
    return Math.ceil(rem * rootPx);
  }
  return 0;
}

/** Cuộn trang tới section: đỉnh band sát header trắng (trừ liên lạc → cuối trang). */
function syncScrollPaddingToHeader() {
  const h = whiteHeaderHeightPx();
  if (h > 0) document.documentElement.style.scrollPaddingTop = `${h}px`;
}

/** Tránh neo resize đè lên cuộn smooth từ menu/hash. */
let suppressViewportSectionRestoreUntil = 0;

function scrollPageToSection(id, behavior = "smooth") {
  if (!id) return;
  rememberActivePageSection(id);
  if (behavior === "smooth") {
    suppressViewportSectionRestoreUntil = Date.now() + 900;
  }
  if (id === "home" || id === "main-content") {
    window.scrollTo({ top: 0, behavior });
    return;
  }
  if (id === "contact") {
    const top = Math.max(
      document.documentElement.scrollHeight,
      document.body.scrollHeight
    );
    window.scrollTo({ top, behavior });
    return;
  }
  const el = document.getElementById(id);
  if (!el) return;
  syncScrollPaddingToHeader();
  el.scrollIntoView({ behavior, block: "start" });
}

/** Admin / overlay khác gọi sau khi đóng → cuộn đúng section. */
window.scrollPageToSection = scrollPageToSection;

/**
 * Đỉnh band sát header trắng. Liên lạc cũng lấy đỉnh `#contact` (không phải cuối trang).
 * `once`: một lần, ngay (sau khi section vừa tải lại). Không `once`: giữ đến khi cao trang ổn.
 */
let bandTopPin = 0;

function scrollToBandTop(id, opts) {
  const once = Boolean(opts && opts.once);
  if (!id) return;
  /* Ảnh hoạt động: hẹp+TB đầu rail; rộng đỉnh band giới thiệu. */
  if (id === "photo-rail" && !mqMaxWidth(BP_TB_MAX_PX).matches) id = "intro";
  if (id === "main-content") id = "home";
  const el = document.getElementById(id);
  if (!el) return;
  rememberActivePageSection(id === "photo-rail" ? "intro" : id);
  const pin = ++bandTopPin;
  let stopped = false;
  let ro = null;

  const apply = () => {
    if (stopped || pin !== bandTopPin) return;
    const root = document.documentElement;
    const prev = root.style.scrollBehavior;
    root.style.scrollBehavior = "auto";
    try {
      if (id === "home") {
        window.scrollTo(0, 0);
        return;
      }
      syncScrollPaddingToHeader();
      const headerH = whiteHeaderHeightPx();
      const top = el.getBoundingClientRect().top + window.scrollY - headerH;
      window.scrollTo(0, Math.max(0, Math.round(top)));
    } finally {
      root.style.scrollBehavior = prev;
    }
  };

  if (once) {
    apply();
    return;
  }

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (ro) ro.disconnect();
  };

  if (typeof ResizeObserver === "function") {
    ro = new ResizeObserver(() => apply());
    ro.observe(document.documentElement);
  }
  apply();
  requestAnimationFrame(apply);
  window.addEventListener("load", apply, { once: true });
  window.setTimeout(stop, 2500);
}

window.scrollToBandTop = scrollToBandTop;

bindActivate(
  document,
  (event) => {
    if (event.mintNavHandled) return;
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.defaultPrevented) return;
    /* Menu hẹp/TB xử lý riêng — tránh cuộn đúp. */
    if (link.closest("#site-nav") && phoneHeader.matches) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const href = link.getAttribute("href");
    if (!href || href === "#" || href.length < 2) return;
    let id = href.slice(1);
    try {
      id = decodeURIComponent(id);
    } catch (error) {
      /* giữ raw */
    }
    if (id === "contact" || document.getElementById(id)) {
      event.preventDefault();
      if (history.pushState) history.pushState(null, "", href);
      else window.location.hash = href;
      scrollPageToSection(id);
    }
  },
  {
    shouldHandle: (event) => {
      if (event.mintNavHandled) return false;
      const link = event.target.closest('a[href^="#"]');
      if (!link || event.defaultPrevented) return false;
      if (link.closest("#site-nav") && phoneHeader.matches) return false;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
      const href = link.getAttribute("href");
      if (!href || href === "#" || href.length < 2) return false;
      let id = href.slice(1);
      try {
        id = decodeURIComponent(id);
      } catch (error) {
        /* giữ raw */
      }
      return id === "contact" || Boolean(document.getElementById(id));
    },
  }
);

function isHeaderWhite() {
  if (!header) return false;
  return (
    header.classList.contains("is-scrolled") ||
    header.classList.contains("is-compact") ||
    header.classList.contains("is-slogan-docked")
  );
}

/** Tap header khi menu mở: logo/slogan hoặc nền header trắng → đóng + home; còn lại chỉ đóng. */
function headerTapWhileNavOpen(event) {
  if (event.target.closest(".nav-toggle, .site-nav, [data-nav-scrim]")) return;
  const goHome =
    Boolean(event.target.closest(".brand, .brand__slogan")) ||
  (isHeaderWhite() && event.target.closest(".site-header"));
  if (nav?.classList.contains("is-open")) closeSiteNav();
  if (!goHome) return;
  event.preventDefault();
  if (history.pushState) history.pushState(null, "", "#home");
  else window.location.hash = "#home";
  scrollPageToSection("home");
}

/** Logo / vùng header (trừ menu) → luôn về đầu trang. */
if (header) {
  bindActivate(
    header,
    (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (event.target.closest(".site-nav a, .nav-toggle, [data-nav-scrim]")) return;
      if (nav?.classList.contains("is-open") && phoneHeader.matches) {
        headerTapWhileNavOpen(event);
        return;
      }
      event.preventDefault();
      if (history.pushState) history.pushState(null, "", "#home");
      else window.location.hash = "#home";
      scrollPageToSection("home");
    },
    {
      shouldHandle: (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
        if (event.target.closest(".site-nav a, .nav-toggle, [data-nav-scrim]")) return false;
        if (event.target.closest(".photo-card, .photo-rail, .photo-overlay, .mint-d0-scrim")) {
          return false;
        }
        return true;
      },
    }
  );
}

const onScroll = () => {
  if (!isPageScrollLocked()) {
    rememberActivePageSection(getActivePageSectionId());
  }
  if (!header) return;
  const phone = phoneHeader.matches;
  const wide = wideLayout.matches;
  header.classList.toggle("is-scrolled", window.scrollY > 80);
  header.classList.toggle("is-compact", phone && window.scrollY > 24);

  let docked = false;
  if ((phone || wide) && heroSlogan) {
    const headerBottom = header.getBoundingClientRect().bottom;
    docked = heroSlogan.getBoundingClientRect().top <= headerBottom + 2;
  }
  header.classList.toggle("is-slogan-docked", docked);
  if (heroSlogan) {
    const hideHeroSlogan = phone ? docked : wide && (docked || window.scrollY > 80);
    heroSlogan.classList.toggle("is-docked", !!hideHeroSlogan);
  }
  // Bản trong header chỉ là bản nhìn; h1 thật nằm ở hero.
  if (headerSlogan) headerSlogan.setAttribute("aria-hidden", "true");
  fitHeaderSlogan();
  syncScrollPaddingToHeader();
  syncNavPanelTop();
};
onScroll();
window.addEventListener("scroll", onScroll, { passive: true });
phoneHeader.addEventListener("change", onScroll);
wideLayout.addEventListener("change", onScroll);

if (window.MintSiteAppearance && typeof window.MintSiteAppearance.loadFromCf === "function") {
  window.MintSiteAppearance.loadFromCf();
}
if (window.MintHeroImage && typeof window.MintHeroImage.loadFromCf === "function") {
  window.MintHeroImage.loadFromCf();
}
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    fitHeaderSlogan();
    fitFooterAddress();
  });
}
fitFooterAddress();

let essayOverlayState = null;
let eventOverlayState = null;
let photoState = null;
let photoRailViewportBound = false;

/** Chiều cao vùng nhìn thấy (lấy min để không tràn dưới khi thanh URL/Edge). */
function viewportHeight() {
  const vv = window.visualViewport;
  const values = [
    vv && vv.height,
    window.innerHeight,
    document.documentElement.clientHeight,
  ].filter((n) => Number.isFinite(n) && n > 0);
  return values.length ? Math.min(...values) : 0;
}

/** Đo env(safe-area-inset-*) → px (để tính my-safe-viewport). */
function measureSafeInsets() {
  const probe = document.createElement("div");
  probe.setAttribute("data-safe-probe", "1");
  probe.style.cssText =
    "all:unset;position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;" +
    "padding-top:env(safe-area-inset-top,0px);" +
    "padding-right:env(safe-area-inset-right,0px);" +
    "padding-bottom:env(safe-area-inset-bottom,0px);" +
    "padding-left:env(safe-area-inset-left,0px);";
  document.documentElement.append(probe);
  const style = window.getComputedStyle(probe);
  const insets = {
    top: parseFloat(style.paddingTop) || 0,
    right: parseFloat(style.paddingRight) || 0,
    bottom: parseFloat(style.paddingBottom) || 0,
    left: parseFloat(style.paddingLeft) || 0,
  };
  probe.remove();
  return insets;
}

/** Viewport hợp layout∪visual (admin fullbleed / đo bao ngoài). */
function rawViewportBox() {
  const layoutW = Math.max(
    window.innerWidth || 0,
    document.documentElement.clientWidth || 0
  );
  const layoutH = Math.max(
    window.innerHeight || 0,
    document.documentElement.clientHeight || 0
  );
  const vv = window.visualViewport;
  let left = 0;
  let top = 0;
  let right = layoutW;
  let bottom = layoutH;
  if (vv && Number.isFinite(vv.width) && vv.width > 0 && Number.isFinite(vv.height) && vv.height > 0) {
    const vLeft = vv.offsetLeft || 0;
    const vTop = vv.offsetTop || 0;
    left = Math.min(left, vLeft);
    top = Math.min(top, vTop);
    right = Math.max(right, vLeft + vv.width);
    bottom = Math.max(bottom, vTop + vv.height);
  }
  return { left, top, right, bottom };
}

/**
 * Gốc client của position:fixed;left:0;top:0.
 * Safari: fixed bám visual → thường (0,0).
 * Edge/Chrome iOS: fixed bám layout → có thể lệch visual → lệch vùng vẽ vs chạm.
 */
function fixedLayoutOriginInClientSpace() {
  const probe = document.createElement("div");
  probe.setAttribute("data-fixed-origin-probe", "1");
  probe.style.cssText =
    "position:fixed;left:0;top:0;width:1px;height:1px;margin:0;padding:0;border:0;" +
    "visibility:hidden;pointer-events:none;transform:none;";
  document.documentElement.append(probe);
  const rect = probe.getBoundingClientRect();
  probe.remove();
  return { left: rect.left, top: rect.top };
}

/** Hộp nhìn thấy/chạm trong tọa độ client (góc visual ≈ 0,0). */
function visualClientBox() {
  const vv = window.visualViewport;
  if (vv && Number.isFinite(vv.width) && vv.width > 0 && Number.isFinite(vv.height) && vv.height > 0) {
    return { left: 0, top: 0, right: vv.width, bottom: vv.height };
  }
  const layoutW = Math.max(
    window.innerWidth || 0,
    document.documentElement.clientWidth || 0
  );
  const layoutH = Math.max(
    window.innerHeight || 0,
    document.documentElement.clientHeight || 0
  );
  return { left: 0, top: 0, right: layoutW, bottom: layoutH };
}

/**
 * my-safe = viewport trình duyệt.
 * Ngang và có tai thỏ: thụt trái/phải theo env(safe). Đứng: không trừ safe.
 * Không lấy từ visual. Đổi sang tọa độ style của position:fixed.
 */
function mySafeViewportBox() {
  const safe = measureSafeInsets();
  const origin = fixedLayoutOriginInClientSpace();
  const layoutW = Math.max(
    window.innerWidth || 0,
    document.documentElement.clientWidth || 0
  );
  const layoutH = Math.max(
    window.innerHeight || 0,
    document.documentElement.clientHeight || 0
  );
  const portrait = layoutH > layoutW;
  const notch = safe.left > 0 || safe.right > 0;
  const insetLeft = !portrait && notch ? safe.left : 0;
  const insetRight = !portrait && notch ? safe.right : 0;
  const clientLeft = insetLeft;
  const clientTop = 0;
  const clientRight = layoutW - insetRight;
  const clientBottom = layoutH;
  const left = clientLeft - origin.left;
  const top = clientTop - origin.top;
  const width = Math.max(1, clientRight - clientLeft);
  const height = Math.max(1, clientBottom - clientTop);
  return {
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    safe,
    origin,
    shortEdge: { top: 0, right: insetRight, bottom: 0, left: insetLeft },
  };
}

function applyMySafeViewport(el) {
  if (!el) return null;
  const box = mySafeViewportBox();
  el.style.position = "fixed";
  el.style.inset = "auto";
  el.style.margin = "0";
  el.style.padding = "0";
  el.style.transform = "none";
  el.style.top = `${box.top}px`;
  el.style.left = `${box.left}px`;
  el.style.right = "auto";
  el.style.bottom = "auto";
  el.style.width = `${box.width}px`;
  el.style.height = `${box.height}px`;
  el.style.maxWidth = "none";
  el.style.maxHeight = "none";
  el.style.minWidth = "0";
  el.style.minHeight = "0";
  try {
    document.documentElement.scrollLeft = 0;
    document.body.scrollLeft = 0;
  } catch (error) {
    /* ignore */
  }
  return box;
}

window.applyMySafeViewport = applyMySafeViewport;
window.mySafeViewportBox = mySafeViewportBox;

function placeEssayOverlay() {
  const state = essayOverlayState;
  if (!state || !state.overlay || state.overlay.hidden) return;
  const el = state.overlay;
  /* Phần D: khung CSS (my-safe / 90%) — không gán top/height px. */
  el.style.top = "";
  el.style.bottom = "";
  el.style.height = "";
  el.style.maxHeight = "";
  el.style.removeProperty("--article-overlay-top");
  el.style.removeProperty("--article-overlay-height");
  el.style.removeProperty("--article-overlay-bottom");
  el.classList.toggle("article-overlay--portrait", isPortraitWindow());
  el.classList.toggle("article-overlay--landscape", !isPortraitWindow());
}

/** Menu hẹp/TB: class portrait/landscape (legacy hook; shell pad theo Quy tắc 2). */
function placeSiteNavSafe() {
  if (!nav) return;
  const portrait = typeof isPortraitWindow === "function" ? isPortraitWindow() : true;
  nav.classList.toggle("site-nav--portrait", portrait);
  nav.classList.toggle("site-nav--landscape", !portrait);
}

/** Gốc scale panel = góc dưới phải nút Menu → xổ xuống góc dưới phải viewport. */
function syncMenuOrigin() {
  if (!toggle || !nav || !phoneHeader.matches) return;
  const r = toggle.getBoundingClientRect();
  nav.style.setProperty("--menu-origin-x", `${r.right}px`);
  nav.style.setProperty("--menu-origin-y", `${r.bottom}px`);
}

/** Panel menu: sát đáy header đang hiện (cao lớn đầu trang / thu gọn khi cuộn). */
function syncNavPanelTop() {
  const root = document.documentElement;
  if (!header || !phoneHeader.matches) {
    root.style.removeProperty("--nav-panel-top");
    return;
  }
  const bottom = Math.ceil(header.getBoundingClientRect().bottom);
  root.style.setProperty("--nav-panel-top", `${bottom}px`);
}
window.syncNavPanelTop = syncNavPanelTop;

/** Scrim trong suốt: từ đáy panel xuống — chặn tap, không che panel/toggle. */
function syncMenuScrimTop() {
  const scrim = document.querySelector("[data-nav-scrim]");
  if (!scrim || !nav || !phoneHeader.matches) {
    if (scrim) scrim.style.removeProperty("--nav-scrim-top");
    return;
  }
  if (!nav.classList.contains("is-open")) {
    scrim.style.removeProperty("--nav-scrim-top");
    return;
  }
  const bottom = Math.ceil(nav.getBoundingClientRect().bottom);
  scrim.style.setProperty("--nav-scrim-top", `${bottom}px`);
}
window.syncMenuScrimTop = syncMenuScrimTop;

/** Quy tắc 0: class đứng/ngang cho layout 3 case (khác pad my-safe). */
function syncPageViewportOrientation() {
  const portrait = typeof isPortraitWindow === "function" ? isPortraitWindow() : true;
  const root = document.documentElement;
  root.classList.toggle("viewport--portrait", portrait);
  root.classList.toggle("viewport--landscape", !portrait);
}

/**
 * Quy tắc 0 — my-safe: chỉ pad trái/phải khi env báo notch (một trong hai cạnh ngang > 0).
 */
function syncNotchLrSafe() {
  const root = document.documentElement;
  const cs = getComputedStyle(root);
  const left = parseFloat(cs.getPropertyValue("--safe-left")) || 0;
  const right = parseFloat(cs.getPropertyValue("--safe-right")) || 0;
  root.classList.toggle("notch-lr-safe", left > 0 || right > 0);
}
window.syncNotchLrSafe = syncNotchLrSafe;

/** Quy tắc 0/1: scrim (.mint-d0-scrim, .site-nav-scrim) khớp my-safe (CSS .notch-lr-safe). */
function syncViewportLayers() {
  syncPageViewportOrientation();
  syncNotchLrSafe();
}
window.syncViewportLayers = syncViewportLayers;

/**
 * Tính lại header, slogan, overlay… sau resize/xoay.
 * @param {{ relayout?: boolean }} opts — relayout=false: chỉ cao viewport / header (không đổi lưới bài+ảnh).
 */
function refreshViewportUi(opts = {}) {
  const relayout = opts.relayout !== false;
  document.documentElement.style.setProperty("--app-height", `${Math.round(viewportHeight())}px`);
  syncScrollPaddingToHeader();
  onScroll();
  fitFooterAddress();
  placeSiteNavSafe();
  syncViewportLayers();
  syncNavPanelTop();
  if (nav && nav.classList.contains("is-open")) syncMenuOrigin();
  syncMenuScrimTop();
  placeEssayOverlay();
  if (
    essayOverlayState &&
    !essayOverlayState.overlay.hidden &&
    essayOverlayState.currentItem &&
    typeof fillEssayOverlayContent === "function"
  ) {
    fillEssayOverlayContent(essayOverlayState.currentItem);
  }
  if (typeof placeEventOverlay === "function") placeEventOverlay();
  if (typeof placePhotoOverlay === "function") placePhotoOverlay();
  if (relayout) {
    if (typeof fitAllEssayExcerpts === "function") {
      window.requestAnimationFrame(fitAllEssayExcerpts);
    }
    if (typeof syncNoticesNarrowLayout === "function") syncNoticesNarrowLayout();
    const articlesRoot = document.getElementById("articles-root");
    if (articlesRoot?.querySelector(":scope > .articles__band")) {
      syncEssayBandLayout(articlesRoot);
    }
    window.dispatchEvent(new Event("viewport-refresh"));
  }
}

/**
 * Resize/xoay đổi layout → cuộn lại section đang xem (đỉnh sát header).
 * Chỉ khi đổi bề ngang / orientation — không neo lại khi bàn phím / thanh URL đổi cao.
 */
let viewportRefreshTimer = 0;
let viewportRestoreTimer = 0;
/** @type {{ sectionId: string|null, width: number, restore: boolean }|null} */
let viewportResizeAnchor = null;

function restorePinnedPageSection(sectionId) {
  if (!sectionId || isPageScrollLocked()) return;
  if (Date.now() < suppressViewportSectionRestoreUntil) return;
  scrollPageToSection(sectionId, "auto");
}

function scheduleViewportRefresh(source) {
  const w = window.innerWidth;
  /** Đổi bề ngang / xoay → neo lại section; chỉ đổi cao (URL bar, bàn phím) thì thôi. */
  const shouldRestore =
    source === "orientation" || source === "window" || source === "vv-width";
  const relayout = shouldRestore;
  if (!viewportResizeAnchor) {
    // Ưu tiên spy đã nhớ trước khi layout đổi (getActive lúc resize có thể lệch).
    viewportResizeAnchor = {
      sectionId: lastActivePageSectionId || getActivePageSectionId(),
      width: w,
      restore: shouldRestore,
    };
  } else if (shouldRestore) {
    viewportResizeAnchor.restore = true;
    if (!viewportResizeAnchor.sectionId) {
      viewportResizeAnchor.sectionId = lastActivePageSectionId || "home";
    }
  }
  viewportResizeAnchor.width = w;

  window.clearTimeout(viewportRefreshTimer);
  window.clearTimeout(viewportRestoreTimer);
  viewportRefreshTimer = window.setTimeout(() => {
    const anchor = viewportResizeAnchor;
    refreshViewportUi({ relayout });
    if (anchor && anchor.restore) restorePinnedPageSection(anchor.sectionId);
    // Lần 2 sau khi trình duyệt ổn định orientation / thanh URL.
    viewportRestoreTimer = window.setTimeout(() => {
      refreshViewportUi({ relayout: true });
      if (anchor && anchor.restore) restorePinnedPageSection(anchor.sectionId);
      viewportResizeAnchor = null;
    }, 280);
  }, 40);
}

let lastInnerWidth = window.innerWidth;
window.addEventListener("resize", () => {
  const w = window.innerWidth;
  const widthChanged = Math.abs(w - lastInnerWidth) >= 8;
  lastInnerWidth = w;
  scheduleViewportRefresh(widthChanged ? "window" : "window-height");
});
window.addEventListener("orientationchange", () => scheduleViewportRefresh("orientation"));
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", () => {
    const w = window.innerWidth;
    const widthChanged = Math.abs(w - lastInnerWidth) >= 8;
    lastInnerWidth = w;
    scheduleViewportRefresh(widthChanged ? "vv-width" : "vv");
  });
}
refreshViewportUi();
rememberActivePageSection(getActivePageSectionId());

function bindAccordion(root, restSelector) {
  if (!root) return;
  // Hẹp: cả cột 1 card mở. TB+rộng: lead luôn mở; cột phải chỉ 1 card mở.
  const narrow = narrowLayout;

  function setCard(card, open) {
    card.classList.toggle("is-open", open);
    const button = card.querySelector(".card__arrow");
    const body = card.querySelector(".card__body");
    if (button) {
      button.setAttribute("aria-expanded", String(open));
      button.setAttribute("aria-label", open ? "Thu gọn" : "Mở");
    }
    if (body) body.hidden = !open;
  }

  function layout() {
    const lead = root.querySelector(".card--lead");
    const rest = [...root.querySelectorAll(restSelector)];
    const leadButton = lead && lead.querySelector(".card__arrow");
    if (!lead || !leadButton) return;
    if (narrow.matches) {
      leadButton.tabIndex = 0;
      const open = [...root.querySelectorAll(".card")].filter((card) => card.classList.contains("is-open"));
      if (open.length > 1) {
        const keep = open.find((card) => !card.classList.contains("card--lead")) || open[0];
        root.querySelectorAll(".card").forEach((card) => setCard(card, card === keep));
      }
      return;
    }
    leadButton.tabIndex = -1;
    setCard(lead, true);
    const openRest = rest.filter((card) => card.classList.contains("is-open"));
    rest.forEach((card) => setCard(card, openRest.length > 0 && card === openRest[0]));
  }

  bindActivate(
    root,
    (event) => {
      const card = event.target.closest(".card");
      if (!card || !event.target.closest(".card__arrow")) return;
      if (!narrow.matches && card.classList.contains("card--lead")) return;
      const willOpen = !card.classList.contains("is-open");
      const group = narrow.matches
        ? [...root.querySelectorAll(".card")]
        : [...root.querySelectorAll(restSelector)];
      group.forEach((other) => {
        if (other !== card) setCard(other, false);
      });
      setCard(card, willOpen);
    },
    {
      shouldHandle: (event) => {
        const card = event.target.closest(".card");
        if (!card || !event.target.closest(".card__arrow")) return false;
        if (!narrow.matches && card.classList.contains("card--lead")) return false;
        return true;
      },
    }
  );
  layout();
  narrow.addEventListener("change", layout);
}

const TXT_REPO = "linhhvd/MINT-YOGA-COFFEE";
const TXT_VISIBLE = 3;
/** Hẹp: chưa xem cũ = lead + tối đa 3 card cũ; xem cũ = lead + tối đa 9 card cũ. */
const TXT_NARROW_MORE = 9;
/** Lưới bài: w 18→25rem, gap 1→2ch; cột n|n+1; card vuông. */
const ARTICLE_VIEW_W_MIN_PX = 390;
const ARTICLE_VIEW_W_MAX_PX = 1920;
const ARTICLE_CARD_REM_MIN = 18;
const ARTICLE_CARD_REM_MAX = 25;
const ARTICLE_GAP_CH_MIN = 1;
const ARTICLE_GAP_CH_MAX = 2;
const ARTICLE_COLS_MIN = 1;
const ARTICLE_COLS_MAX = 12;
/** n≤2: cần dư >80% một ô w mới thêm cột; n≥3: >50%. */
const ARTICLE_COL_FRAC_STEP_LOW_N = 0.8;
const ARTICLE_COL_FRAC_STEP_HIGH_N = 0.5;

let articleChPxCache = 0;

function measureArticleChPx() {
  if (articleChPxCache > 0) return articleChPxCache;
  const probe = document.createElement("span");
  probe.setAttribute("aria-hidden", "true");
  probe.textContent = "0";
  probe.style.cssText = "position:absolute;visibility:hidden;pointer-events:none";
  document.body.appendChild(probe);
  const chPx = probe.getBoundingClientRect().width;
  probe.remove();
  const fs = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  articleChPxCache = chPx > 0 ? chPx : fs * 0.5;
  return articleChPxCache;
}

function articleLayoutT() {
  const vw = window.innerWidth;
  const span = ARTICLE_VIEW_W_MAX_PX - ARTICLE_VIEW_W_MIN_PX;
  if (span <= 0) return 0;
  return Math.min(1, Math.max(0, (vw - ARTICLE_VIEW_W_MIN_PX) / span));
}

function articleLayoutFromT(t) {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const targetRem =
    ARTICLE_CARD_REM_MIN + t * (ARTICLE_CARD_REM_MAX - ARTICLE_CARD_REM_MIN);
  const gapCh = ARTICLE_GAP_CH_MIN + t * (ARTICLE_GAP_CH_MAX - ARTICLE_GAP_CH_MIN);
  const gapPx = gapCh * measureArticleChPx();
  const targetPx = targetRem * rem;
  return { t, targetRem, targetPx, gapCh, gapPx };
}

function measureArticlesBandWidth() {
  const root = document.getElementById("articles-root");
  const band = root?.querySelector(":scope > .articles__band");
  return band && band.clientWidth > 0 ? band.clientWidth : 0;
}

function articleColsFallback() {
  if (wideLayout.matches) return 3;
  if (mqMinWidth(BP_TB_MIN_PX).matches) return 2;
  return 1;
}

/** Cột lưới bài: q=(band+gap)/(w+gap), n=floor(q); n≤2 → n+1 khi phần lẻ >0.8, else >0.5. */
function articleCols() {
  const w = measureArticlesBandWidth();
  const { targetPx, gapPx } = articleLayoutFromT(articleLayoutT());
  if (w <= 0 || targetPx <= 0) return articleColsFallback();
  const q = (w + gapPx) / (targetPx + gapPx);
  const n = Math.floor(q);
  if (n < 1) return 1;
  const frac = q - n;
  const step = n <= 2 ? ARTICLE_COL_FRAC_STEP_LOW_N : ARTICLE_COL_FRAC_STEP_HIGH_N;
  const cols = frac > step ? n + 1 : n;
  return Math.max(ARTICLE_COLS_MIN, Math.min(ARTICLE_COLS_MAX, cols));
}

function articleCardCellWidthPx(band) {
  const w = band && band.clientWidth;
  if (!w || w <= 0) return 0;
  const cols = articleCols();
  const { gapCh } = articleLayoutFromT(articleLayoutT());
  const colGap = gapCh * measureArticleChPx();
  return (w - (cols - 1) * colGap) / cols;
}

function syncEssayGridCols(root) {
  const band =
    (root && root.querySelector(":scope > .articles__band")) ||
    (root?.classList?.contains("articles__band") ? root : null);
  if (!band) return;
  const { gapCh } = articleLayoutFromT(articleLayoutT());
  band.style.setProperty("--essay-col-gap", `${gapCh}ch`);
  band.style.setProperty("--essay-cols", String(articleCols()));
  const cellW = articleCardCellWidthPx(band);
  const grid = band.parentElement;
  if (cellW > 0 && grid) {
    grid.style.setProperty("--article-card-h", `${cellW}px`);
  }
}

function syncEssayBandLayout(root) {
  if (root) syncEssayGridCols(root);
  const band =
    (root && root.querySelector(":scope > .articles__band")) ||
    document.querySelector(".articles__band");
  if (band) articleObserveLazyThumbs(band);
}

/** Lazy thumb bài viết: ±1 hàng mọi màn; đã load thì giữ src (không gỡ khi ra vùng). */
const ARTICLE_LAZY_PREFETCH_ROWS = 1;
let articleLazyObserver = null;

function articleBandRowStridePx(band) {
  const card = band && band.querySelector(".article-card");
  if (!card || card.offsetHeight <= 0) {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    return 22 * rem;
  }
  const rowGap = parseFloat(getComputedStyle(band).rowGap) || 0;
  return card.offsetHeight + rowGap;
}

function articleBandLazyRootMargin(band) {
  const pad = Math.ceil(articleBandRowStridePx(band) * ARTICLE_LAZY_PREFETCH_ROWS);
  return `${pad}px 0px ${pad}px 0px`;
}

function articleLazySetThumb(img, load) {
  const url = img.dataset.articleThumbSrc;
  if (!url || !load) return;
  if (img.dataset.thumbLocked === "1") return;
  if (isGifMediaUrl(url)) {
    img.dataset.thumbLocked = "1";
    stillFrameUrl(url)
      .then((still) => {
        if (img.isConnected) img.src = still;
      })
      .catch(() => {});
    return;
  }
  if (img.getAttribute("src") !== url) img.src = url;
}

function articleDisconnectLazyObserver() {
  if (articleLazyObserver) {
    articleLazyObserver.disconnect();
    articleLazyObserver = null;
  }
}

function articleObserveLazyThumbs(band) {
  if (!band) return;
  articleDisconnectLazyObserver();
  const thumbs = band.querySelectorAll("img[data-article-thumb-src]");
  if (!thumbs.length) return;
  if (!("IntersectionObserver" in window)) {
    thumbs.forEach((img) => articleLazySetThumb(img, true));
    return;
  }
  const margin = articleBandLazyRootMargin(band);
  articleLazyObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((en) => articleLazySetThumb(en.target, en.isIntersecting));
    },
    { root: band, rootMargin: margin, threshold: 0 }
  );
  thumbs.forEach((img) => articleLazyObserver.observe(img));
}

/** Ảnh bài viết / tin (legacy folder): jpg/png/gif/webp. */
const TXT_IMAGE_EXT = /\.(jpe?g|png|gif|webp)$/i;
const ESSAY_VIDEO_EXT = /\.mp4$/i;
/** Ảnh hoạt động: jpg/png/gif/webp/mp4/mov. */
const PHOTO_MEDIA_EXT = /\.(jpe?g|png|gif|webp|mp4|mov)$/i;
const TXT_IMAGE_MAX = 5;
/** Overlay hoạt động: DOM chỉ giữ đang xem ± N. */
const PHOTO_PREFETCH = 3;

function isPhotoVideo(name) {
  return /\.(mp4|mov)$/i.test(name || "");
}

function isEssayImage(name) {
  return TXT_IMAGE_EXT.test(name || "");
}

function isEssayVideo(name) {
  return ESSAY_VIDEO_EXT.test(name || "");
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (char !== "\r") {
      cell += char;
    }
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((line) => line.some((value) => value.trim()));
}

function showCell(value) {
  const text = value.trim();
  if (!text || /^off$/i.test(text)) return "Nghỉ";
  return text;
}

function daysForHeader(header) {
  const name = header.toLowerCase();
  const days = [];
  if (name.includes("bảy") || name.includes("bay")) days.push(6);
  if (name.includes("chủ") || name.includes("nhật") || /\bcn\b/.test(name)) days.push(0);
  if (days.length) return days;
  if (name.includes("hai")) return [1];
  if (name.includes("ba")) return [2];
  if (name.includes("tư") || name.includes("tu")) return [3];
  if (name.includes("năm") || name.includes("nam")) return [4];
  if (name.includes("sáu") || name.includes("sau")) return [5];
  return [];
}

function applyToday(cell, days) {
  if (!days.includes(new Date().getDay())) return;
  cell.classList.add("is-today");
  const badge = cell.querySelector(".today-badge");
  if (badge) badge.hidden = false;
}

/**
 * Format lịch cố định: hàng ca = nhãn Sáng/Chiều/Tối; ghi chú giờ = Lớp sáng/chiều.
 * Giá trị ô tự do — không đoán theo nội dung ô (off/Ms./Nghỉ/…).
 */
function isScheduleClassRow(label) {
  const name = String(label || "").trim();
  if (/^lớp\s*(sáng|chiều|tối)$/i.test(name)) return false;
  return /^(sáng|chiều|tối)$/i.test(name);
}

/** Ca cũ «Tối» → «Chiều» (đồng bộ với Lớp chiều). Chỉnh bởi Grok Bot (Coder) — 25/11/2026 11:03, GMT+7. */
function scheduleClassLabel(label) {
  return /^tối$/i.test(String(label || "").trim()) ? "Chiều" : label;
}

function scheduleNoteLines(label, cells) {
  const parts = [label, ...cells].filter(Boolean);
  const lines = [];
  for (let i = 0; i < parts.length; i += 2) {
    if (parts[i + 1]) lines.push(`${parts[i]}: ${parts[i + 1]}`);
    else lines.push(parts[i]);
  }
  return lines;
}

function renderSchedule(rows) {
  const table = document.querySelector("#schedule-table");
  const status = document.querySelector("#schedule-status");
  const notes = document.querySelector("#schedule-notes");
  if (!table || !rows.length) return;

  const headers = rows[0].slice(1).map((cell) => cell.trim());
  const bodyRows = [];
  const noteLines = [];

  rows.slice(1).forEach((line) => {
    const label = (line[0] || "").trim();
    const cells = headers.map((_, index) => (line[index + 1] || "").trim());
    if (!label) return;
    if (!isScheduleClassRow(label)) {
      noteLines.push(...scheduleNoteLines(label, cells));
      return;
    }
    bodyRows.push({ label: scheduleClassLabel(label), cells });
  });

  const head = document.createElement("thead");
  const headRow = document.createElement("tr");
  headRow.append(document.createElement("th"));
  headers.forEach((header) => {
    if (!header) return;
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = header;
    const badge = document.createElement("span");
    badge.className = "today-badge";
    badge.hidden = true;
    badge.textContent = "Hôm nay";
    th.append(document.createTextNode(" "), badge);
    applyToday(th, daysForHeader(header));
    headRow.append(th);
  });
  head.append(headRow);

  const body = document.createElement("tbody");
  bodyRows.forEach((item) => {
    const tr = document.createElement("tr");
    const th = document.createElement("th");
    th.scope = "row";
    th.textContent = item.label;
    tr.append(th);
    item.cells.forEach((value, index) => {
      if (!headers[index]) return;
      const td = document.createElement("td");
      td.dataset.day = headers[index];
      const shown = showCell(value);
      if (shown === "Nghỉ") {
        td.className = "off";
        const label = document.createElement("span");
        label.className = "off__label";
        label.textContent = shown;
        td.append(label);
      } else {
        td.textContent = shown;
      }
      applyToday(td, daysForHeader(headers[index]));
      tr.append(td);
    });
    body.append(tr);
  });

  table.replaceChildren(head, body);
  table.hidden = false;
  if (status) status.hidden = true;
  if (notes) {
    notes.replaceChildren();
    noteLines.forEach((line) => {
      const p = document.createElement("p");
      line.split(/(\d+g\d+)/).forEach((part) => {
        if (!part) return;
        if (/^\d+g\d+$/.test(part)) {
          const time = document.createElement("span");
          time.className = "time";
          time.textContent = part;
          p.append(time);
        } else {
          p.append(document.createTextNode(part));
        }
      });
      notes.append(p);
    });
  }
}

async function loadSchedule() {
  const status = document.querySelector("#schedule-status");
  try {
    if (!window.MintDataApi) throw new Error("no_api");
    const csv = await window.MintDataApi.schedule();
    if (csv == null || !String(csv).trim()) throw new Error("empty");
    renderSchedule(parseCsv(csv));
  } catch (error) {
    if (status) {
      status.textContent = "Chưa tải được lịch học.";
    }
  }
}

loadSchedule();
loadNoticesFromList(NOTICES_SECTION);
loadArticlesFromList(ARTICLES_SECTION);

function normalizeIntroKind(raw) {
  /* Chỉ dòng đầu — dòng `# stamp` sau đó chỉ để buộc Pages đổi. */
  const t = String(raw || "")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)[0]
    .trim()
    .toLowerCase();
  if (t === "about" || t === "về chúng tôi" || t === "ve chung toi") return "about";
  return "message";
}

/** Title band giới thiệu. Menu là Home, không đổi theo _active. */
function setIntroNavLabel(kind) {
  const label = kind === "about" ? "Về chúng tôi" : "Thông điệp";
  const title = document.querySelector("[data-intro-title]");
  if (title) title.textContent = label;
}

function paintIntroMissing(root) {
  if (!root) return;
  const portrait = root.querySelector(".intro__portrait");
  root.replaceChildren();
  if (portrait) root.append(portrait);
  const p = document.createElement("p");
  p.className = "missing-file";
  p.textContent = "<nội dung not found>";
  root.append(p);
}

/** Section giới thiệu: KV `_active` chọn nội dung + nhãn menu. */
async function loadIntroSection() {
  const root = document.querySelector("[data-letter-root]");
  /* Không đọc được active → mặc định Về chúng tôi. */
  let kind = "about";
  try {
    const activeText = window.MintDataApi ? await window.MintDataApi.introActive() : null;
    if (activeText != null) kind = normalizeIntroKind(activeText);
  } catch (error) {
    /* mặc định about */
  }
  setIntroNavLabel(kind);
  if (!root) return;
  try {
    if (!window.MintDataApi) {
      paintIntroMissing(root);
      return;
    }
    const bodyText =
      kind === "about"
        ? await window.MintDataApi.introAbout()
        : await window.MintDataApi.introMessage();
    const raw = plainMultilineText(bodyText);
    if (!raw.trim()) {
      paintIntroMissing(root);
      return;
    }
    const portrait = root.querySelector(".intro__portrait");
    root.classList.remove("notices__md");
    root.replaceChildren();
    root.classList.add("notices__md");
    if (portrait) root.append(portrait);
    /* Markdown vào node tạm rồi chuyển node con — giữ float portrait bọc chữ. */
    const mdHost = document.createElement("div");
    appendMarkdownBody(mdHost, raw);
    while (mdHost.firstChild) root.append(mdHost.firstChild);
    const hasBody = [...root.children].some((el) => !el.classList.contains("intro__portrait"));
    if (!hasBody) {
      paintIntroMissing(root);
      return;
    }
  } catch (error) {
    paintIntroMissing(root);
  } finally {
    if (window.MintIntroMedia && typeof window.MintIntroMedia.applySaved === "function") {
      try {
        await window.MintIntroMedia.applySaved();
      } catch (error) {
        /* nền xanh + không khung nếu ảnh lỗi */
      }
    }
  }
}

loadIntroSection();

function parseTxtCard(text) {
  const normalized = plainMultilineText(text);
  const lines = normalized.split("\n");
  const title = (lines[0] || "").trim();
  const body = lines.slice(1).join("\n");
  return { title, body };
}

/** Class màu nội bộ — map từ quy ước ngắn {xanh}…{/xanh}. */
const MD_COLOR_CLASSES = new Set(["md-xanh", "md-do", "md-cam", "md-tim", "md-mo"]);

/** Plain text đa dòng: giữ newline (không trim đầu/cuối). */
function plainMultilineText(value) {
  return String(value || "")
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");
}
window.MintPlainMultiline = plainMultilineText;

/** {xanh|do|cam|tim|mo}…{/…} → span class md-*. */
function expandMdColorShortcuts(text) {
  return String(text || "").replace(
    /\{(xanh|do|cam|tim|mo)\}([\s\S]*?)\{\/\1\}/gi,
    (_, name, inner) => `<span class="md-${String(name).toLowerCase()}">${inner}</span>`
  );
}

/** GFM (GitHub Flavored Markdown) + breaks: Enter một lần = xuống dòng khi xem. */
function initMintMarkdownRenderer() {
  const markedLib = window.marked;
  if (!markedLib || typeof markedLib.use !== "function") return;
  markedLib.use({
    gfm: true,
    breaks: true,
  });
}
initMintMarkdownRenderer();

function appendMarkdownBody(container, body) {
  const raw = plainMultilineText(body);
  if (raw === "") return;
  container.classList.add("notices__md");

  const markedLib = window.marked;
  const purify = window.DOMPurify;
  if (markedLib && typeof markedLib.parse === "function" && purify && typeof purify.sanitize === "function") {
    const withColor = expandMdColorShortcuts(raw);
    container.innerHTML = purify.sanitize(markedLib.parse(withColor), {
      USE_PROFILES: { html: true },
      ADD_ATTR: ["class"],
    });
    // Chỉ giữ class màu đã quy ước; bỏ class lạ.
    container.querySelectorAll("[class]").forEach((el) => {
      const keep = [...el.classList].filter((name) => MD_COLOR_CLASSES.has(name));
      if (keep.length) el.className = keep.join(" ");
      else el.removeAttribute("class");
    });
    container.querySelectorAll("a[href]").forEach((link) => {
      link.setAttribute("target", "_blank");
      link.setAttribute("rel", "noopener noreferrer");
    });
    return;
  }

  raw.split("\n").forEach((line) => {
    const p = document.createElement("p");
    p.textContent = line.trimEnd();
    if (!p.textContent) p.innerHTML = "&nbsp;";
    container.append(p);
  });
}
window.appendMarkdownBody = appendMarkdownBody;

function txtCardSlug(prefix, name, index) {
  const base = String(name || "")
    .replace(/\.txt$/i, "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${prefix}-${base || index}`;
}

async function listDirFileNames(section) {
  try {
    const response = await fetch(section.apiUrl, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (response.ok) {
      const data = await response.json();
      if (Array.isArray(data)) {
        return data
          .filter((item) => item && item.type === "file" && typeof item.name === "string")
          .map((item) => item.name)
          .filter((name) => name !== "_list.txt");
      }
    }
  } catch (error) {
    /* fallback */
  }

  const response = await fetch(`${encodeURI(`${section.dir}/_list.txt`)}?t=${Date.now()}`);
  if (!response.ok) throw new Error(String(response.status));
  const texts = (await response.text())
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((name) => name && /\.txt$/i.test(name) && name !== "_list.txt");

  if (!section.withImages) return texts;

  // Fallback: dò ảnh trùng tên với từng file txt (tối đa 5/bài).
  const found = [...texts];
  const exts = ["jpg", "jpeg", "png", "gif", "webp", "mp4"];
  await Promise.all(
    texts.map(async (txtName) => {
      const base = txtName.replace(/\.txt$/i, "");
      const candidates = [];
      exts.forEach((ext) => candidates.push(`${base}.${ext}`));
      for (let i = 1; i <= TXT_IMAGE_MAX; i += 1) {
        exts.forEach((ext) => candidates.push(`${base}_${i}.${ext}`));
      }
      await Promise.all(
        candidates.map(async (name) => {
          try {
            const res = await fetch(`${encodeURI(`${section.dir}/${name}`)}?t=${Date.now()}`, {
              method: "HEAD",
            });
            if (res.ok) found.push(name);
          } catch (error) {
            /* bỏ qua */
          }
        })
      );
    })
  );
  return [...new Set(found)];
}

function listTxtNamesFromDir(fileNames) {
  return fileNames.filter((name) => /\.txt$/i.test(name));
}

function imagesForTxtBase(base, imageFiles) {
  const lowerMap = new Map(imageFiles.map((name) => [name.toLowerCase(), name]));
  const matched = [];
  const pushIf = (candidate) => {
    if (matched.length >= TXT_IMAGE_MAX) return;
    const real = lowerMap.get(candidate.toLowerCase());
    if (real && !matched.includes(real)) matched.push(real);
  };

  ["jpg", "jpeg", "png", "gif", "webp", "mp4"].forEach((ext) => pushIf(`${base}.${ext}`));
  for (let i = 1; i <= TXT_IMAGE_MAX; i += 1) {
    ["jpg", "jpeg", "png", "gif", "webp", "mp4"].forEach((ext) => pushIf(`${base}_${i}.${ext}`));
  }
  return matched.slice(0, TXT_IMAGE_MAX);
}

function assetUrl(dir, name) {
  return `${dir.split("/").map(encodeURIComponent).join("/")}/${encodeURIComponent(name)}`;
}

/** Essay media: Worker R2. */
function essayPublicAssetUrl(section, essayId, name) {
  if (essayId && window.MintDataApi && typeof window.MintDataApi.mediaEssayUrl === "function") {
    return window.MintDataApi.mediaEssayUrl(essayId, name);
  }
  return "";
}

function appendCardImages(container, dir, imageNames) {
  if (!imageNames || !imageNames.length) return;
  const wrap = document.createElement("div");
  wrap.className = "essay__photos";
  imageNames.forEach((name) => {
    const figure = document.createElement("figure");
    figure.className = "essay__photo";
    const img = document.createElement("img");
    img.src = `${assetUrl(dir, name)}?t=${Date.now()}`;
    img.alt = "";
    img.loading = "lazy";
    figure.append(img);
    wrap.append(figure);
  });
  container.append(wrap);
}

function sortTxtNames(names) {
  return [...names].sort((a, b) => b.localeCompare(a, "vi", { numeric: true, sensitivity: "base" }));
}

function formatTxtDate(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return "";
  return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
}

/** Nhãn ngày đăng cho card tin / popup thông báo·sự kiện (không kèm hết hạn). */
function formatPostedLabel(date) {
  const text = formatTxtDate(date);
  return text ? `Ngày đăng ${text}` : "";
}

/** Parse ngày đăng d/m/y từ _list.csv. */
function parseListDate(raw) {
  const m = String(raw || "")
    .trim()
    .match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return date;
}

/** Màu sự kiện trong CSV: G / P / O (green, purple, orange). */
function parseEventColor(raw) {
  const c = String(raw || "").trim().toUpperCase();
  return c === "G" || c === "P" || c === "O" ? c : null;
}

/**
 * Bài viết `_list.csv` (và legacy):
 * - Thường: `title;ngày;file…`
 * - Popup (nếu còn dùng CSV): `title;ngày;file;hết hạn` / `…;hết hạn;G|P|O`
 * Title có thể chứa `;`.
 */
function parseListCsv(text) {
  return String(text || "")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split(";");
      if (parts.length < 3) return null;
      const last = parts[parts.length - 1].trim();
      const secondLast = parts[parts.length - 2].trim();
      const thirdLast = parts.length >= 3 ? parts[parts.length - 3].trim() : "";
      let name;
      let dateRaw;
      let title;
      let expiresAt = null;
      let eventColor = null;
      const color = parseEventColor(last);
      if (
        parts.length >= 5 &&
        color &&
        parseListDate(secondLast) &&
        /\.txt$/i.test(thirdLast)
      ) {
        // title;ngày;file.txt;hết hạn;G|P|O
        name = thirdLast;
        dateRaw = parts[parts.length - 4].trim();
        title = parts.slice(0, -4).join(";").trim();
        expiresAt = parseListDate(secondLast);
        eventColor = color;
      } else if (parts.length >= 4 && /\.txt$/i.test(secondLast) && parseListDate(last)) {
        // title;ngày;file.txt;hết hạn → popup Thông báo (kem)
        name = secondLast;
        dateRaw = parts[parts.length - 3].trim();
        title = parts.slice(0, -3).join(";").trim();
        expiresAt = parseListDate(last);
      } else if (/\.txt$/i.test(last)) {
        name = last;
        dateRaw = secondLast;
        title = parts.slice(0, -2).join(";").trim();
      } else {
        return null;
      }
      if (!name) return null;
      return {
        name,
        title,
        createdAt: parseListDate(dateRaw),
        expiresAt,
        eventColor,
      };
    })
    .filter(Boolean);
}

/** Còn hạn nếu hôm nay ≤ hết ngày hết hạn. */
function isEventActive(expiresAt) {
  if (!(expiresAt instanceof Date) || Number.isNaN(expiresAt.getTime())) return false;
  const end = new Date(
    expiresAt.getFullYear(),
    expiresAt.getMonth(),
    expiresAt.getDate(),
    23,
    59,
    59,
    999
  );
  return Date.now() <= end.getTime();
}

function placeEventOverlay() {
  const state = eventOverlayState;
  if (!state || !state.overlay || state.overlay.hidden) return;
  const el = state.overlay;
  el.style.top = "";
  el.style.bottom = "";
  el.style.height = "";
  el.style.maxHeight = "";
  el.style.removeProperty("--article-overlay-top");
  el.style.removeProperty("--article-overlay-height");
  el.style.removeProperty("--article-overlay-bottom");
  el.style.removeProperty("--event-overlay-top");
  el.style.removeProperty("--event-overlay-height");
  el.classList.toggle("event-overlay--portrait", isPortraitWindow());
  el.classList.toggle("event-overlay--landscape", !isPortraitWindow());
  reindexEventCascade();
}

const EVENT_WINDOW_ID = "event-popups";

function eventTopPanel() {
  const state = eventOverlayState;
  if (!state || !state.stack) return null;
  const panels = state.stack.querySelectorAll(".event-overlay__panel");
  return panels.length ? panels[panels.length - 1] : null;
}

function ensureEventOverlay() {
  if (eventOverlayState) return eventOverlayState;
  const overlay = document.createElement("div");
  overlay.className = "event-overlay";
  overlay.hidden = true;
  overlay.innerHTML = `
    <div class="event-overlay__scrim"></div>
    <div class="event-overlay__stack" data-count="0"></div>
  `;
  document.body.append(overlay);
  if (window.MintPageScrollLock) window.MintPageScrollLock.bindTouchShield(overlay);
  bindActivate(
    overlay,
    () => {
      if (window.MintWindowStack) window.MintWindowStack.requestClose(EVENT_WINDOW_ID);
      else {
        const top = eventTopPanel();
        if (top) dismissEventPanel(top);
      }
    },
    {
      /* Chỉ X lớp đỉnh — cascade Phần D. */
      shouldHandle: (event) => {
        const dismiss = event.target.closest("[data-event-dismiss]");
        if (!dismiss) return false;
        const panel = dismiss.closest(".event-overlay__panel");
        return Boolean(panel && panel === eventTopPanel());
      },
      suppressClickThrough: true,
    }
  );
  eventOverlayState = {
    overlay,
    stack: overlay.querySelector(".event-overlay__stack"),
    returnScroll: 0,
  };
  return eventOverlayState;
}

function registerEventWindowStack() {
  if (!window.MintWindowStack) return;
  window.MintWindowStack.push({
    id: EVENT_WINDOW_ID,
    getElement: () => eventTopPanel(),
    getCloseButton: () => {
      const top = eventTopPanel();
      return top ? top.querySelector("[data-event-dismiss]") : null;
    },
    onClose: () => {
      const top = eventTopPanel();
      if (!top) {
        closeEventOverlay();
        return;
      }
      dismissEventPanel(top);
      if (eventTopPanel()) return false;
    },
  });
}

function reindexEventCascade() {
  const state = eventOverlayState;
  if (!state || !state.stack) return;
  const panels = [...state.stack.querySelectorAll(".event-overlay__panel")];
  state.stack.dataset.count = String(panels.length);
  if (!panels.length) {
    state.stack.style.height = "";
    state.stack.style.minHeight = "";
    state.stack.style.maxHeight = "";
    return;
  }

  const stepToken = getComputedStyle(state.stack).getPropertyValue("--event-cascade-step").trim();
  const remMatch = stepToken.match(/^([\d.]+)rem$/i);
  const pxMatch = stepToken.match(/^([\d.]+)px$/i);
  let step = 8;
  if (remMatch) {
    const rootPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    step = parseFloat(remMatch[1]) * rootPx;
  } else if (pxMatch) {
    step = parseFloat(pxMatch[1]);
  }
  if (!Number.isFinite(step) || step <= 0) step = 8;

  // Stack fill bằng flex/CSS trong khung overlay (trừ padding), giống panel bài viết.
  state.stack.style.height = "";
  state.stack.style.minHeight = "";
  state.stack.style.maxHeight = "";
  void state.stack.offsetHeight;
  const maxStack = Math.max(
    0,
    Math.floor(state.stack.getBoundingClientRect().height || state.stack.clientHeight || 0)
  );

  const cascadeExtra = (panels.length - 1) * step;
  // Card trên (mới) thấp hơn; đáy ngang nhau; cao nhất = full vùng stack/viewport.
  const baseH = Math.max(0, maxStack - cascadeExtra);

  // Đo nội dung tự nhiên để biết có cần căn giữa (is-fit) không.
  // data-kind / data-color giữ theo CSV (không đổi theo index).
  panels.forEach((panel, index) => {
    panel.style.setProperty("--cascade-i", String(index));
    panel.style.setProperty("--event-peek", "0px");
    panel.classList.remove("is-fit");
    panel.style.height = "auto";
    panel.style.maxHeight = "none";
    panel.style.bottom = "0";
    panel.style.top = "auto";
  });
  const naturals = panels.map((p) => p.scrollHeight);

  panels.forEach((panel, index) => {
    const peek = (panels.length - 1 - index) * step;
    const h = Math.ceil(baseH + peek);
    panel.style.setProperty("--event-peek", `${peek}px`);
    panel.style.height = `${h}px`;
    panel.style.maxHeight = `${h}px`;
    // Không tràn trong chiều cao panel → căn giữa dọc.
    panel.classList.toggle("is-fit", naturals[index] <= h + 1);
    /* Lớp trên cùng (index cuối, z cao) nhận aria-modal. */
    const top = index === panels.length - 1;
    panel.setAttribute("role", top ? "dialog" : "document");
    panel.setAttribute("aria-modal", top ? "true" : "false");
  });
}

function buildEventPanel(item, index) {
  const panel = document.createElement("article");
  const color = parseEventColor(item.eventColor);
  const isEvent = Boolean(color);
  panel.className = "event-overlay__panel";
  panel.dataset.kind = isEvent ? "event" : "notice";
  if (color) panel.dataset.color = color;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "false");
  const titleId = `event-overlay-title-${index}`;
  const kicker = isEvent ? "Sự kiện" : "Thông báo";
  panel.innerHTML = `
    <button class="event-overlay__close" type="button" aria-label="Đóng ${kicker.toLowerCase()}" data-event-dismiss="1"></button>
    <div class="event-overlay__main">
      <p class="event-overlay__kicker">${kicker}</p>
      <div class="event-overlay__content">
        <h2 class="event-overlay__title" id="${titleId}"></h2>
        <p class="event-overlay__date"></p>
        <div class="event-overlay__body notices__md"></div>
      </div>
    </div>
  `;
  panel.querySelector(".event-overlay__title").textContent = item.title || item.name;
  const dateEl = panel.querySelector(".event-overlay__date");
  const posted = formatPostedLabel(item.createdAt);
  dateEl.textContent = posted;
  dateEl.hidden = !posted;
  const bodyEl = panel.querySelector(".event-overlay__body");
  fillNewsCardBody(bodyEl, item);
  return panel;
}

function dismissEventPanel(panel) {
  const state = eventOverlayState;
  if (!state || !panel) return;
  panel.remove();
  reindexEventCascade();
  if (!state.stack.querySelector(".event-overlay__panel")) {
    closeEventOverlay();
    return;
  }
  if (window.MintWindowStack) window.MintWindowStack.focusTop();
}

function closeEventOverlay() {
  const state = eventOverlayState;
  if (!state) return;
  window.clearTimeout(eventOverlayDelayTimer);
  eventOverlayDelayTimer = 0;
  if (window.MintWindowStack) window.MintWindowStack.remove(EVENT_WINDOW_ID);
  state.overlay.style.height = "";
  state.overlay.style.maxHeight = "";
  state.overlay.style.top = "";
  if (window.MintD0Cluster) window.MintD0Cluster.close({ id: EVENT_WINDOW_ID });
  else {
    if (window.MintPageScrollLock) window.MintPageScrollLock.unlock();
    state.overlay.hidden = true;
  }
  if (state.stack) {
    state.stack.replaceChildren();
    state.stack.dataset.count = "0";
    state.stack.style.height = "";
    state.stack.style.minHeight = "";
    state.stack.style.maxHeight = "";
  }
}

const EVENT_OVERLAY_MAX = 3;
const EVENT_OVERLAY_DELAY_MS = 5000;
/** Hiện popup 1 lần mỗi lần nhập địa chỉ (mỗi tab/session). */
const NEWS_POPUP_SEEN_KEY = "mint.news.popups.seen";
let eventOverlayDelayTimer = 0;

/** Tin còn hạn (có expires và chưa hết) → popup khi nạp lần đầu. */
function isNewsPopupEligible(item) {
  if (!item || !item.expiresAt) return false;
  return isEventActive(item.expiresAt);
}

function isNewsExpired(item) {
  if (!item || !item.expiresAt) return true;
  return !isEventActive(item.expiresAt);
}

/** Gắn data-kind / data-color / is-expired lên card thông báo (JSON). */
function applyNewsCardTone(card, item) {
  if (!card || !item || !("expiresAt" in item)) return;
  const color = parseEventColor(item.eventColor);
  card.dataset.kind = color ? "event" : "notice";
  if (color) card.dataset.color = color;
  else delete card.dataset.color;
  card.classList.toggle("is-expired", isNewsExpired(item));
}

/**
 * Popup còn hạn → cascade (tối đa 3 mới nhất).
 * Đáy thẳng hàng; cũ hở trên sát header; mới hơn z cao hơn.
 */
function openEventOverlays(items) {
  // items đã newest-first từ loadNoticesFromList.
  const newestFirst = (items || []).filter(isNewsPopupEligible);
  const limited = newestFirst.slice(0, EVENT_OVERLAY_MAX);
  // Đảo: cũ nhất trong nhóm → đầu cascade (hở sát header).
  const active = limited.slice().reverse();
  if (!active.length) return;
  closeSiteNav();
  const state = ensureEventOverlay();
  state.returnScroll = window.scrollY || 0;
  state.stack.replaceChildren();
  active.forEach((item, index) => {
    state.stack.append(buildEventPanel(item, index));
  });
  reindexEventCascade();
  if (window.MintD0Cluster) {
    window.MintD0Cluster.open({
      id: EVENT_WINDOW_ID,
      panel: state.overlay,
      scrim: state.overlay.querySelector(".event-overlay__scrim"),
    });
  } else {
    state.overlay.hidden = false;
    if (window.MintPageScrollLock) window.MintPageScrollLock.lock();
  }
  refreshViewportUi();
  window.requestAnimationFrame(() => {
    reindexEventCascade();
    registerEventWindowStack();
  });
}

function scheduleEventOverlays(items) {
  window.clearTimeout(eventOverlayDelayTimer);
  try {
    if (sessionStorage.getItem(NEWS_POPUP_SEEN_KEY)) return;
  } catch (error) {
    /* private mode — vẫn hiện */
  }
  const newestFirst = (items || []).filter(isNewsPopupEligible);
  if (!newestFirst.length) return;
  eventOverlayDelayTimer = window.setTimeout(() => {
    try {
      sessionStorage.setItem(NEWS_POPUP_SEEN_KEY, "1");
    } catch (error) {
      /* ignore */
    }
    openEventOverlays(items);
  }, EVENT_OVERLAY_DELAY_MS);
}

function isEssayAssetName(name) {
  return /\.(txt|jpe?g|png|gif|webp|mp4)$/i.test(String(name || "").trim());
}

/**
 * Bài viết `_list.csv`:
 * `title;ngày;file;file;…` — .txt / .jpg|.jpeg|.png|.gif|.webp|.mp4, không giới hạn số.
 */
function parseEssayListCsv(text) {
  return String(text || "")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split(";").map((p) => p.trim());
      if (parts.length < 3) return null;
      const files = [];
      while (parts.length && isEssayAssetName(parts[parts.length - 1])) {
        files.unshift(parts.pop());
      }
      if (!files.length || parts.length < 2) return null;
      const dateRaw = parts.pop();
      const title = parts.join(";").trim();
      const createdAt = parseListDate(dateRaw);
      if (!title || !createdAt) return null;
      return { title, createdAt, files };
    })
    .filter(Boolean);
}

async function fetchEssayAsset(dir, name, essayId = null) {
  let kind = "txt";
  if (isEssayImage(name)) kind = "img";
  else if (isEssayVideo(name)) kind = "video";
  if (!essayId || !window.MintDataApi) return { name, kind, missing: true };
  const url = window.MintDataApi.cacheBust(window.MintDataApi.mediaEssayUrl(essayId, name));
  try {
    const response = await fetch(url, {
      cache: "no-store",
      headers: window.MintDataApi.authHeaders(),
    });
    if (!response.ok) return { name, kind, missing: true };
    if (kind === "img" || kind === "video") {
      return { name, kind, missing: false, url };
    }
    const body = String(await response.text()).replace(/^\uFEFF/, "").trim();
    return { name, kind, missing: false, body };
  } catch (error) {
    return { name, kind, missing: true };
  }
}

function essayItemFromRow(row, assets, essayId = null) {
  const txtParts = assets.filter((a) => a.kind === "txt");
  const mediaParts = assets.filter((a) => a.kind === "img" || a.kind === "video");
  const firstTxt = txtParts.find((a) => !a.missing);
  const firstImg = assets.find((a) => a.kind === "img" && !a.missing);
  const firstVideo = assets.find((a) => a.kind === "video" && !a.missing);
  const hasOkImg = Boolean(firstImg);
  const hasOkVideo = Boolean(firstVideo);
  return {
    essayId,
    name: row.files[0] || row.title,
    title: row.title,
    createdAt: row.createdAt,
    assets,
    body: firstTxt ? firstTxt.body : "",
    /* not found chỉ khi meta còn khối txt mà không tải được — không khi đã xóa hết txt */
    bodyMissing: txtParts.length > 0 && !firstTxt,
    images: hasOkImg ? [firstImg.name] : [],
    videoThumb: !hasOkImg && hasOkVideo,
    firstImgMissing: mediaParts.length > 0 && !hasOkImg && !hasOkVideo,
  };
}

/** YYYYMMDD từ Date; 0 nếu không hợp lệ. */
function essayPostedSortValue(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return 0;
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}

/** Bài viết trên trang: mới→cũ theo ngày đăng; cùng ngày → id lớn trước. */
function sortEssaysByPostedNewestFirst(items) {
  return [...(items || [])].sort((a, b) => {
    const diff = essayPostedSortValue(b && b.createdAt) - essayPostedSortValue(a && a.createdAt);
    if (diff) return diff;
    const ida = String((a && (a.id || a.name)) || "");
    const idb = String((b && (b.id || b.name)) || "");
    return idb.localeCompare(ida, "en", { numeric: true });
  });
}

/** CF essays: index `{ nextId, ids }` + meta/parts; UI xếp theo ngày đăng. */
async function loadEssaysFromCf(section) {
  if (!window.MintDataApi) return null;
  const raw = await window.MintDataApi.essaysIndex();
  if (raw == null) return null; /* lỗi mạng / máy chủ → «Chưa tải được bài viết.» */
  if (!String(raw).trim()) return []; /* chưa có index (kho trống) = chưa có bài → «Chưa có bài viết.» */
  let data;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    return null;
  }
  const ids = Array.isArray(data.ids) ? data.ids.map((id) => String(id).padStart(3, "0")) : [];
  if (!ids.length) return [];
  const items = [];
  for (const essayId of ids) {
    const metaRaw = await window.MintDataApi.essayMeta(essayId);
    if (metaRaw == null) continue;
    let meta;
    try {
      meta = JSON.parse(metaRaw);
    } catch (error) {
      continue;
    }
    const title = String(meta.title || "").trim();
    const createdAt = parseListDate(String(meta.date || ""));
    const files = Array.isArray(meta.parts) ? meta.parts.filter(Boolean) : [];
    if (!title || !createdAt) continue;
    const assets = files.length
      ? await Promise.all(files.map((name) => fetchEssayAsset(section.dir, name, essayId)))
      : [];
    items.push(essayItemFromRow({ title, createdAt, files }, assets, essayId));
  }
  return sortEssaysByPostedNewestFirst(items);
}

/** Bài viết: chỉ CF (KV/R2); xếp theo ngày đăng. */
async function loadArticlesFromList(section) {
  const status = document.querySelector(`#${section.statusId}`);
  try {
    const items = await loadEssaysFromCf(section);
    if (items == null) throw new Error("no_cf");
    /* Admin đăng nhập: lấy danh sách bài ẩn để làm mờ thẻ và gắn nút mắt. Khách: Worker đã bỏ bài ẩn. */
    const admin = window.MintAdmin;
    const session = admin && admin.getSession ? admin.getSession() : null;
    const hiddenInfo = session && admin.essayHiddenInfo ? await admin.essayHiddenInfo() : null;
    renderEssaySection(section, items, { hiddenInfo, canWrite: Boolean(session && session.canWrite) });
  } catch (error) {
    if (status) status.textContent = section.failText;
  }
}

/**
 * Thông báo: JSON `{ nextId, items }` hoặc mảng cũ (mới→cũ).
 * { id, title, date, expires, body, color?: "G"|"P"|"O" } — không color = kem.
 */
async function loadNoticesFromList(section) {
  const status = document.querySelector(`#${section.statusId}`);
  try {
    if (!window.MintDataApi) throw new Error("no_api");
    const apiText = await window.MintDataApi.news();
    if (apiText == null || apiText === "") throw new Error("empty");
    let raw;
    try {
      raw = JSON.parse(apiText);
    } catch (error) {
      throw new Error("bad_json");
    }
    const rows = Array.isArray(raw) ? raw : Array.isArray(raw && raw.items) ? raw.items : [];
    const items = rows
      .map((row, index) => {
        if (!row || typeof row !== "object") return null;
        const title = String(row.title || "").trim();
        const body = String(row.body || "")
          .replace(/^\uFEFF/, "")
          .trim();
        const id = String(row.id || title || `tb-${index + 1}`)
          .trim()
          .replace(/\s+/g, "-");
        if (!title && !body) return null;
        const eventColor = parseEventColor(row.color || "") || null;
        const expiresAt = row.expires ? parseListDate(row.expires) : null;
        return {
          name: id,
          title: title || id,
          createdAt: parseListDate(row.date || row.posted || ""),
          expiresAt,
          eventColor,
          body,
          bodyMissing: !body,
          images: [],
        };
      })
      .filter(Boolean);
    renderTxtSection(section, items);
    scheduleEventOverlays(items);
  } catch (error) {
    if (status) status.textContent = section.failText;
  }
}

/** Placeholder thiếu file: `<not found>` / `<img not found>` — nghiêng, nhỏ, mờ. */
function appendMissingPlaceholder(el, kind = "text") {
  if (!el) return;
  const p = document.createElement("p");
  if (kind === "img" || kind === "video") {
    p.className = "missing-file missing-file--img";
    p.textContent = kind === "video" ? "<mp4 not found>" : "<img not found>";
  } else {
    p.className = "missing-file";
    p.textContent = "<not found>";
  }
  el.append(p);
}

function fillNewsCardBody(el, item) {
  if (!el) return;
  el.replaceChildren();
  if (item.bodyMissing) {
    appendMissingPlaceholder(el, "text");
    return;
  }
  appendMarkdownBody(el, item.body);
}

async function fetchTxtFileCreatedAt(dir, name) {
  const path = `${dir}/${name}`;
  const url =
    `https://api.github.com/repos/${TXT_REPO}/commits?path=${encodeURIComponent(path)}&per_page=100`;
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!response.ok) return null;
    const commits = await response.json();
    if (!Array.isArray(commits) || !commits.length) return null;
    const oldest = commits[commits.length - 1];
    const commit = oldest && oldest.commit;
    const iso =
      commit &&
      ((commit.author && commit.author.date) || (commit.committer && commit.committer.date));
    return iso ? new Date(iso) : null;
  } catch (error) {
    return null;
  }
}

function addTxtPostedLine(toggle, { newest, createdAt }) {
  if (!toggle) return;
  // Card tin mới nhất (không phải popup): luôn "Mới nhất", đỏ mờ.
  if (newest) {
    const line = document.createElement("span");
    line.className = "card__posted card__posted--new";
    line.textContent = "Mới nhất";
    const nameEl = toggle.querySelector(".card__name");
    if (nameEl) nameEl.after(line);
    else toggle.append(line);
    return;
  }
  const posted = formatPostedLabel(createdAt);
  if (!posted) return;
  const line = document.createElement("span");
  line.className = "card__posted";
  line.textContent = posted;
  const nameEl = toggle.querySelector(".card__name");
  if (nameEl) nameEl.after(line);
  else toggle.append(line);
}

/** Plain text bài viết cho excerpt card — clamp theo ô. */
function essayPlainText(body) {
  return String(body || "")
    .replace(/^>\s?/gm, "")
    .replace(/!\[[^\]]*]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)]\([^)]*\)/g, "$1")
    .replace(/[`*_#>[\]()]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Cắt excerpt theo chiều cao ô text (fill hết phần text; dư mới …). Không đụng phần ảnh. */
function fitEssayExcerptClamp(excerptEl) {
  if (!excerptEl || excerptEl.classList.contains("missing-file")) return;
  const full =
    excerptEl.dataset.fullText != null
      ? excerptEl.dataset.fullText
      : String(excerptEl.textContent || "");
  excerptEl.dataset.fullText = full;

  excerptEl.style.removeProperty("-webkit-line-clamp");
  excerptEl.style.removeProperty("line-clamp");
  excerptEl.style.removeProperty("max-height");
  excerptEl.style.removeProperty("-webkit-box-orient");
  excerptEl.style.display = "block";
  excerptEl.style.overflow = "hidden";
  excerptEl.style.height = "100%";
  excerptEl.textContent = full;

  const style = getComputedStyle(excerptEl);
  let lineHeight = parseFloat(style.lineHeight);
  if (!Number.isFinite(lineHeight) || lineHeight <= 0) {
    lineHeight = (parseFloat(style.fontSize) || 16) * 1.45;
  }
  const avail = excerptEl.clientHeight;
  if (avail <= 0) return;

  const lines = Math.max(1, Math.floor((avail - 0.5) / lineHeight));
  const fullLinesH = lines * lineHeight;
  const leftover = Math.max(0, avail - fullLinesH);
  // Khoảng trống dưới chữ ≈ ½ phần lẻ dòng (phần còn lại overflow:hidden).
  // -1px tránh anti-alias / subpixel lộ mép dòng dưới.
  const clipH = Math.max(1, Math.floor(fullLinesH + leftover / 2) - 1);
  excerptEl.style.height = `${clipH}px`;
  excerptEl.style.maxHeight = `${clipH}px`;

  if (excerptEl.scrollHeight <= clipH) return;

  // Cắt chuỗi + “…” trong đúng clipH — tránh rác mép dòng của -webkit-line-clamp.
  let lo = 0;
  let hi = full.length;
  let best = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    excerptEl.textContent = `${full.slice(0, mid).trimEnd()}…`;
    if (excerptEl.scrollHeight <= clipH) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  const cut = full.slice(0, best).trimEnd();
  excerptEl.textContent = best < full.length ? `${cut}…` : cut;
}

function fitAllEssayExcerpts() {
  document.querySelectorAll(".article-card__excerpt").forEach((el) => fitEssayExcerptClamp(el));
}

function applyEssayThumbOrient(card, img) {
  const setOrient = () => {
    const w = img.naturalWidth || 0;
    const h = img.naturalHeight || 0;
    card.classList.remove("article-card--landscape", "article-card--portrait");
    if (h > w) card.classList.add("article-card--portrait");
    else card.classList.add("article-card--landscape");
    const excerpt = card.querySelector(".article-card__excerpt");
    if (excerpt) window.requestAnimationFrame(() => fitEssayExcerptClamp(excerpt));
  };
  if (img.complete && img.naturalWidth) setOrient();
  else img.addEventListener("load", setOrient, { once: true });
}

/** Cỡ chữ thân bài: 5 bước, bước 1 nhỏ nhất và mặc định, bấm tới bước 5 rồi về 1. (Chỉnh bởi Grok Bot (Coder) — 15/12/2026) */
const ESSAY_FONT_SCALES = [1, 1.1, 1.25, 1.4, 1.6];
const ESSAY_FONT_DEFAULT_INDEX = 0;
const ESSAY_FONT_LABELS = ESSAY_FONT_SCALES.map((_, i) => "Cỡ chữ " + (i + 1) + "/" + ESSAY_FONT_SCALES.length);

function syncEssayFontControls() {
  const state = essayOverlayState;
  if (!state || !state.overlay) return;
  const idx = Number.isFinite(state.fontScaleIndex)
    ? state.fontScaleIndex
    : ESSAY_FONT_DEFAULT_INDEX;
  const scale = ESSAY_FONT_SCALES[idx] ?? 1;
  state.overlay.style.setProperty("--essay-font-scale", String(scale));
  const btn = state.overlay.querySelector("[data-essay-font-cycle]");
  if (btn) {
    btn.setAttribute("aria-label", ESSAY_FONT_LABELS[idx] || "Đổi cỡ chữ");
    btn.dataset.essayFontScale = String(scale);
  }
}

function cycleEssayFont() {
  const state = essayOverlayState;
  if (!state) return;
  const cur = Number.isFinite(state.fontScaleIndex)
    ? state.fontScaleIndex
    : ESSAY_FONT_DEFAULT_INDEX;
  state.fontScaleIndex = (cur + 1) % ESSAY_FONT_SCALES.length;
  syncEssayFontControls();
}

function ensureEssayOverlay() {
  if (essayOverlayState) return essayOverlayState;

  const overlay = document.createElement("div");
  overlay.className = "article-overlay";
  overlay.hidden = true;
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-labelledby", "article-overlay-title");
  overlay.innerHTML = `
    <div class="article-overlay__panel">
      <header class="article-overlay__chrome">
        <h2 class="article-overlay__title" id="article-overlay-title"></h2>
        <div class="article-overlay__side">
          <div class="article-overlay__actions">
            <button type="button" class="article-overlay__font-btn" data-essay-font-cycle aria-label="Cỡ chữ 1/5">
              <span class="article-overlay__font-btn-mark" aria-hidden="true"><span class="article-overlay__font-btn-a">A</span><span class="article-overlay__font-btn-pm"><span>+</span><span>−</span></span></span>
            </button>
            <button class="photo-overlay__close" type="button" aria-label="Đóng bài viết" data-essay-close="1"></button>
          </div>
          <p class="article-overlay__date"></p>
        </div>
      </header>
      <div class="article-overlay__layout">
        <div class="article-overlay__text">
          <div class="article-overlay__body notices__md"></div>
        </div>
        <div class="article-overlay__photos" hidden></div>
      </div>
    </div>
  `;
  /* Quy tắc 1 + A7: cùng documentElement như ảnh guest / admin — scrim D0 không che panel khi body lock. */
  document.documentElement.append(overlay);
  if (window.MintPageScrollLock) window.MintPageScrollLock.bindTouchShield(overlay);

  bindActivate(
    overlay,
    () => {
      if (window.MintWindowStack) window.MintWindowStack.requestClose("guest-essay");
      else closeEssayOverlay();
    },
    {
      shouldHandle: (event) => Boolean(event.target.closest("[data-essay-close]")),
      suppressClickThrough: true,
    }
  );
  bindActivate(overlay.querySelector("[data-essay-font-cycle]"), () => cycleEssayFont());

  essayOverlayState = {
    overlay,
    title: overlay.querySelector(".article-overlay__title"),
    date: overlay.querySelector(".article-overlay__date"),
    body: overlay.querySelector(".article-overlay__body"),
    photos: overlay.querySelector(".article-overlay__photos"),
    returnScroll: 0,
    currentItem: null,
    fontScaleIndex: ESSAY_FONT_DEFAULT_INDEX,
  };
  syncEssayFontControls();
  return essayOverlayState;
}

function appendEssayAssetBlock(container, asset) {
  if (!container || !asset) return;
  const slot = document.createElement("div");
  slot.className = "article-overlay__asset";
  if (asset.kind === "txt") {
    if (asset.missing) appendMissingPlaceholder(slot, "text");
    else {
      slot.classList.add("article-overlay__block");
      appendMarkdownBody(slot, asset.body || "");
    }
    container.append(slot);
    return;
  }
  if (asset.missing) {
    appendMissingPlaceholder(slot, asset.kind === "video" ? "video" : "img");
    container.append(slot);
    return;
  }
  const wrap = document.createElement("div");
  wrap.className = "essay__photos";
  const figure = document.createElement("figure");
  figure.className = "essay__photo";
  if (asset.kind === "video") {
    const video = document.createElement("video");
    video.className = "essay__video";
    video.src = asset.url || "";
    video.controls = true;
    video.playsInline = true;
    video.setAttribute("playsinline", "");
    video.preload = "metadata";
    figure.append(video);
  } else {
    const img = document.createElement("img");
    img.src = asset.url || "";
    img.alt = "";
    img.loading = "lazy";
    figure.append(img);
  }
  wrap.append(figure);
  slot.append(wrap);
  container.append(slot);
}

/** Hẹp (1 cột): file theo thứ tự CSV. TB+rộng (2 cột): trái txt, phải ảnh. */
function fillEssayOverlayContent(item) {
  const state = essayOverlayState;
  if (!state) return;
  const assets = Array.isArray(item.assets) ? item.assets : [];
  const texts = assets.filter((a) => a.kind === "txt");
  const images = assets.filter((a) => a.kind === "img" || a.kind === "video");
  const oneColumn = narrowLayout.matches;
  const hasImages = images.length > 0;

  state.body.replaceChildren();
  state.photos.replaceChildren();
  state.overlay.classList.remove(
    "article-overlay--has-images",
    "article-overlay--text-only",
    "article-overlay--sequential"
  );

  if (oneColumn || !hasImages) {
    state.photos.hidden = true;
    state.overlay.classList.add(hasImages ? "article-overlay--sequential" : "article-overlay--text-only");
    const stream = oneColumn && hasImages ? assets : texts.length ? texts : assets;
    stream.forEach((asset) => appendEssayAssetBlock(state.body, asset));
    if (!stream.length) state.overlay.classList.add("article-overlay--text-only");
    return;
  }

  state.photos.hidden = false;
  state.overlay.classList.add("article-overlay--has-images");
  texts.forEach((asset) => appendEssayAssetBlock(state.body, asset));
  images.forEach((asset) => appendEssayAssetBlock(state.photos, asset));
}

function openEssayOverlay(item, section) {
  closeSiteNav();
  const state = ensureEssayOverlay();
  state.returnScroll = window.scrollY || 0;
  state.currentItem = item;
  state.section = section;
  state.title.textContent = item.title || item.name;
  const posted = formatPostedLabel(item.createdAt);
  state.date.textContent = posted;
  state.date.hidden = !posted;
  fillEssayOverlayContent(item);
  if (!Number.isFinite(state.fontScaleIndex)) {
    state.fontScaleIndex = ESSAY_FONT_DEFAULT_INDEX;
  }
  syncEssayFontControls();
  if (window.MintD0Cluster) {
    window.MintD0Cluster.open({ id: "guest-essay", panel: state.overlay });
  } else {
    state.overlay.hidden = false;
    if (window.MintPageScrollLock) window.MintPageScrollLock.lock();
  }
  refreshViewportUi();
  if (window.MintWindowStack) {
    window.MintWindowStack.push({
      id: "guest-essay",
      getElement: () => state.overlay,
      getCloseButton: () => state.overlay.querySelector("[data-essay-close]"),
      onClose: () => closeEssayOverlay(),
    });
  } else {
    const closeBtn = state.overlay.querySelector("[data-essay-close]");
    if (closeBtn) closeBtn.focus();
  }
}

function closeEssayOverlay() {
  const state = essayOverlayState;
  if (!state || state.overlay.hidden) return;
  if (window.MintWindowStack) window.MintWindowStack.remove("guest-essay");
  state.overlay.classList.remove(
    "article-overlay--has-images",
    "article-overlay--text-only",
    "article-overlay--sequential"
  );
  state.overlay.style.height = "";
  state.body.replaceChildren();
  state.photos.replaceChildren();
  state.photos.hidden = true;
  state.currentItem = null;
  if (window.MintD0Cluster) window.MintD0Cluster.close({ id: "guest-essay" });
  else {
    if (window.MintPageScrollLock) window.MintPageScrollLock.unlock();
    state.overlay.hidden = true;
  }
}

// Tap header (logo, slogan, menu, nav) cũng đóng overlay.
if (header) {
  bindActivate(
    header,
    () => {
      if (!essayOverlayState || essayOverlayState.overlay.hidden) return;
      if (window.MintWindowStack) window.MintWindowStack.requestClose("guest-essay");
      else closeEssayOverlay();
    },
    {
      suppressClickThrough: true,
      shouldHandle: () => Boolean(essayOverlayState && !essayOverlayState.overlay.hidden),
    }
  );
}

function renderEssaySection(section, items, adminView) {
  const root = document.querySelector(section.rootSelector);
  if (!root) return;

  if (!items.length) {
    root.replaceChildren();
    const status = document.createElement("p");
    status.className = "articles__status";
    status.id = section.statusId;
    status.textContent = section.emptyText;
    root.append(status);
    return;
  }

  const band = document.createElement("div");
  band.className = "articles__band";

  items.forEach((item) => {
    const card = document.createElement("article");
    card.className = "article-card";

    const thumbName = item.images && item.images[0];
    const showThumb = Boolean(thumbName) || item.videoThumb || item.firstImgMissing;
    if (thumbName || item.videoThumb) card.classList.add("article-card--landscape");
    else if (item.firstImgMissing) card.classList.add("article-card--landscape");
    else card.classList.add("article-card--text");
    if (item.videoThumb) card.classList.add("article-card--video-thumb");

    card.innerHTML = `
      <div class="article-card__hit">
        <span class="article-card__head">
          <span class="article-card__title"></span>
          <span class="article-card__date"></span>
        </span>
        <span class="article-card__body">
          ${
            showThumb
              ? `<span class="article-card__thumb">${
                  item.firstImgMissing
                    ? `<span class="missing-file missing-file--img">&lt;img not found&gt;</span>`
                    : `<img alt="" decoding="async">`
                }</span>`
              : ""
          }
          <span class="article-card__copy">
            <span class="article-card__excerpt"></span>
          </span>
        </span>
      </div>
      <button type="button" class="article-card__open" aria-label="Mở bài viết">
        <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
          <path d="M2 14 L14 2 M8 2 H14 V8 M8 14 H2 V8" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"></path>
        </svg>
      </button>
    `;
    card.querySelector(".article-card__title").textContent = item.title || item.name;
    const dateEl = card.querySelector(".article-card__date");
    const posted = formatPostedLabel(item.createdAt);
    if (posted) dateEl.textContent = posted;
    else dateEl.hidden = true;
    const excerptEl = card.querySelector(".article-card__excerpt");
    if (item.bodyMissing) {
      excerptEl.classList.add("missing-file");
      excerptEl.textContent = "<not found>";
      delete excerptEl.dataset.fullText;
    } else {
      const plain = essayPlainText(item.body) || "…";
      excerptEl.dataset.fullText = plain;
      excerptEl.textContent = plain;
    }
    if (thumbName || item.videoThumb) {
      const img = card.querySelector(".article-card__thumb img");
      if (item.videoThumb) {
        img.src = PHOTO_VIDEO_THUMB;
        img.classList.add("article-card__video-thumb");
        window.requestAnimationFrame(() => fitEssayExcerptClamp(excerptEl));
      } else {
        img.dataset.articleThumbSrc = window.MintDataApi.cacheBust(
          essayPublicAssetUrl(section, item.essayId, thumbName)
        );
        applyEssayThumbOrient(card, img);
      }
    }
    bindActivate(card.querySelector(".article-card__open"), () => {
      openEssayOverlay(item, section);
    });
    /* Ẩn / hiện bài viết, chỉ khi đăng nhập admin: mắt mở = khách thấy, mắt gạch = đang ẩn (thẻ mờ),
       bài chỉ có ở Nháp = mắt khoá, luôn hiện. (Chỉnh bởi Grok Bot (Coder) — 15/12/2026) */
    const pure = window.MintAdminPure;
    if (adminView && adminView.hiddenInfo && pure && pure.essayEyeState) {
      const eye = pure.essayEyeState(item.essayId, adminView.hiddenInfo);
      card.classList.toggle("article-card--hidden", eye.hidden);
      if (adminView.canWrite) {
        const eyeBtn = document.createElement("button");
        eyeBtn.type = "button";
        eyeBtn.className = "article-card__eye is-" + eye.state;
        eyeBtn.setAttribute("aria-label", eye.label);
        eyeBtn.title = eye.label;
        eyeBtn.innerHTML = pure.essayEyeSvg(eye.hidden);
        if (eye.state === "locked") {
          eyeBtn.disabled = true;
        } else {
          bindActivate(eyeBtn, () => {
            if (window.MintAdmin && window.MintAdmin.toggleEssayHidden) {
              window.MintAdmin.toggleEssayHidden(item.essayId, !eye.hidden);
            }
          });
        }
        card.append(eyeBtn);
        card.classList.add("article-card--has-eye");
      }
    }
    band.append(card);
  });

  root.className = "articles__grid";
  root.replaceChildren(band);
  window.requestAnimationFrame(() => {
    fitAllEssayExcerpts();
    syncEssayBandLayout(root);
    window.requestAnimationFrame(() => {
      fitAllEssayExcerpts();
      syncEssayBandLayout(root);
    });
  });
}

window.addEventListener("viewport-refresh", () => {
  articleChPxCache = 0;
  const articlesRoot = document.getElementById("articles-root");
  if (articlesRoot?.querySelector(":scope > .articles__band")) {
    syncEssayBandLayout(articlesRoot);
  }
  syncNoticesNarrowLayout();
});

function collapseTxtCard(card) {
  card.classList.remove("is-open");
  const button = card.querySelector(".card__arrow");
  const body = card.querySelector(".card__body");
  if (button) {
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-label", "Mở");
  }
  if (body) body.hidden = true;
}

function openTxtCard(card) {
  if (!card) return;
  card.classList.add("is-open");
  const button = card.querySelector(".card__arrow");
  const body = card.querySelector(".card__body");
  if (button) {
    button.setAttribute("aria-expanded", "true");
    button.setAttribute("aria-label", "Thu gọn");
  }
  if (body) body.hidden = false;
}

/** TB+rộng: trước xem cũ / thu gọn, đóng card cột phải (lead luôn mở). Hẹp không đụng card. */
function collapseOpenNewsBeforeMore(root, section) {
  if (!root || narrowLayout.matches) return;
  root.querySelectorAll(`.${section.restClass} .card.is-open`).forEach(collapseTxtCard);
}

function getNewsCardClosedPx(root) {
  const raw = getComputedStyle(root).getPropertyValue("--news-card-closed").trim();
  const rem = raw.match(/^([\d.]+)rem$/i);
  if (rem) {
    const rootPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    return parseFloat(rem[1]) * rootPx;
  }
  const px = raw.match(/^([\d.]+)px$/i);
  if (px) return parseFloat(px[1]);
  return 5.75 * 16;
}

function clearNewsNarrowBandLock(root) {
  const band = root && root.querySelector(":scope > .notices__band");
  if (!band) return;
  band.style.height = "";
  band.style.maxHeight = "";
  band.style.minHeight = "";
}

/** Hẹp ≤499: class gỡ layout 2 cột TB (lead trái / rest absolute phải). */
function syncNoticesNarrowLayout(root) {
  const el = root || document.querySelector(NOTICES_SECTION.rootSelector);
  if (!el) return;
  el.classList.toggle("notices--narrow", narrowLayout.matches);
  if (!narrowLayout.matches) clearNewsNarrowBandLock(el);
}

/** Hẹp: gỡ khóa cao band nếu lần trước còn inline (layout cũ). */
function restoreNewsNarrowLoadState(root) {
  if (!root) return;
  clearNewsNarrowBandLock(root);
}

/** Vùng cuộn khi nhét tin cũ: hẹp = band; TB+rộng = cột phải. */
function newsScrollPane(root) {
  if (!root) return null;
  if (mqMinWidth(BP_TB_MIN_PX).matches) {
    return root.querySelector(
      `:scope > .notices__band > .notices__rail > .${NOTICES_SECTION.restClass}`
    );
  }
  return root.querySelector(":scope > .notices__band > .notices__rail");
}

function bindNewsMoreButton(root, section, more) {
  bindActivate(
    more,
    () => {
    const narrow = narrowLayout.matches;
    const band = root.querySelector(":scope > .notices__band");
    const rail = band && band.querySelector(":scope > .notices__rail");
    const expanding = !root.classList.contains("is-expanded");

    if (narrow) {
      root.classList.toggle("is-expanded", expanding);
      more.textContent = expanding ? section.lessText : section.moreText;
      more.setAttribute("aria-expanded", String(expanding));
      clearNewsNarrowBandLock(root);
      if (!expanding) {
        /* Thu gọn: mở lead, đóng card khác, rail về trần lead+3, cuộn về band. */
        root.querySelectorAll(".card").forEach((card) => {
          if (card.classList.contains("card--lead")) openTxtCard(card);
          else collapseTxtCard(card);
        });
        if (rail) rail.scrollTop = 0;
        window.requestAnimationFrame(() => scrollPageToSection("notices"));
      }
      return;
    }

    collapseOpenNewsBeforeMore(root, section);
    const pane = newsScrollPane(root);
    const keepScroll = expanding && pane ? pane.scrollTop : 0;
    root.classList.toggle("is-expanded", expanding);
    more.textContent = expanding ? section.lessText : section.moreText;
    more.setAttribute("aria-expanded", String(expanding));
    if (!expanding) {
      root.querySelectorAll(`.${section.moreCardClass}`).forEach(collapseTxtCard);
    }
    const after = () => {
      if (!pane) return;
      pane.scrollTop = expanding ? keepScroll : 0;
    };
    window.requestAnimationFrame(() => window.requestAnimationFrame(after));
    },
    { suppressClickThrough: true }
  );
}

function renderTxtSection(section, items) {
  const root = document.querySelector(section.rootSelector);
  if (!root) return;

  if (!items.length) {
    root.replaceChildren();
    const status = document.createElement("p");
    status.className = "notices__status";
    status.id = section.statusId;
    status.textContent = section.emptyText;
    root.append(status);
    return;
  }

  const lead = items[0];
  const rest = items.slice(1);
  const hasMore = items.length > TXT_VISIBLE;

  const band = document.createElement("div");
  band.className = "notices__band";

  const leadCard = document.createElement("article");
  leadCard.className = "card card--lead is-open";
  applyNewsCardTone(leadCard, lead);
  const leadId = txtCardSlug(section.idPrefix, lead.name, 0);
  leadCard.innerHTML = `
    <h3>
      <div class="card__toggle">
        <span class="card__name"></span>
        <button class="card__arrow" type="button" aria-expanded="true" aria-controls="${leadId}" aria-label="Thu gọn">
          <span class="card__mark" aria-hidden="true"></span>
        </button>
      </div>
    </h3>
    <div class="card__body" id="${leadId}"></div>
  `;
  const leadToggle = leadCard.querySelector(".card__toggle");
  leadCard.querySelector(".card__name").textContent = lead.title || lead.name;
  addTxtPostedLine(leadToggle, { newest: true, createdAt: lead.createdAt });
  const leadBody = leadCard.querySelector(".card__body");
  fillNewsCardBody(leadBody, lead);
  if (section.withImages) appendCardImages(leadBody, section.dir, lead.images || []);
  const restWrap = document.createElement("div");
  restWrap.className = section.restClass;
  rest.forEach((item, index) => {
    const cardIndex = index + 1;
    const card = document.createElement("article");
    card.className = "card";
    applyNewsCardTone(card, item);
    if (cardIndex > TXT_VISIBLE) card.classList.add(section.moreCardClass);
    if (cardIndex > TXT_NARROW_MORE) card.classList.add("notices__card--beyond");
    const id = txtCardSlug(section.idPrefix, item.name, cardIndex);
    card.innerHTML = `
      <h3>
        <div class="card__toggle">
          <span class="card__name"></span>
          <button class="card__arrow" type="button" aria-expanded="false" aria-controls="${id}" aria-label="Mở">
            <span class="card__mark" aria-hidden="true"></span>
          </button>
        </div>
      </h3>
      <div class="card__body" id="${id}" hidden></div>
    `;
    const toggle = card.querySelector(".card__toggle");
    card.querySelector(".card__name").textContent = item.title || item.name;
    addTxtPostedLine(toggle, { newest: false, createdAt: item.createdAt });
    const bodyEl = card.querySelector(".card__body");
    fillNewsCardBody(bodyEl, item);
    if (section.withImages) appendCardImages(bodyEl, section.dir, item.images || []);
    restWrap.append(card);
  });

  const rail = document.createElement("div");
  rail.className = "notices__rail";
  rail.append(leadCard);
  if (rest.length) rail.append(restWrap);
  band.append(rail);

  if (hasMore) {
    const more = document.createElement("button");
    more.type = "button";
    more.className = section.moreBtnClass;
    more.textContent = section.moreText;
    more.setAttribute("aria-expanded", "false");
    bindNewsMoreButton(root, section, more);
    band.append(more);
  }

  root.classList.remove("is-expanded");
  root.className = narrowLayout.matches ? "notices notices--narrow" : "notices";
  root.replaceChildren(band);

  bindAccordion(root, `.${section.restClass} .card`);
  syncNoticesNarrowLayout(root);
  if (!noticesNarrowLayoutBound) {
    noticesNarrowLayoutBound = true;
    narrowLayout.addEventListener("change", () => syncNoticesNarrowLayout());
  }
}

async function loadTxtSection(section) {
  const status = document.querySelector(`#${section.statusId}`);
  try {
    const fileNames = await listDirFileNames(section);
    const names = sortTxtNames(listTxtNamesFromDir(fileNames));
    const imageFiles = section.withImages
      ? fileNames.filter((name) => TXT_IMAGE_EXT.test(name) || ESSAY_VIDEO_EXT.test(name))
      : [];
    const items = [];
    for (const name of names) {
      const response = await fetch(`${encodeURI(`${section.dir}/${name}`)}?t=${Date.now()}`);
      if (!response.ok) continue;
      const parsed = parseTxtCard(await response.text());
      if (!parsed.title && !parsed.body) continue;
      const base = name.replace(/\.txt$/i, "");
      const matched = section.withImages ? imagesForTxtBase(base, imageFiles) : [];
      const firstMedia = matched[0];
      const videoFirst = Boolean(firstMedia && isEssayVideo(firstMedia));
      items.push({
        name,
        title: parsed.title,
        body: parsed.body,
        createdAt: null,
        images: firstMedia && !videoFirst ? [firstMedia] : [],
        videoThumb: videoFirst,
      });
    }
    await Promise.all(
      items.map(async (item) => {
        item.createdAt = await fetchTxtFileCreatedAt(section.dir, item.name);
      })
    );
    if (section.layout === "articles-grid") renderEssaySection(section, items);
    else renderTxtSection(section, items);
  } catch (error) {
    if (status) status.textContent = section.failText;
  }
}

/* ——— Ảnh hoạt động (trong Về chúng tôi): mỗi năm một card ——— */

const PHOTO_DIR = "data/ảnh hoạt động";
/** Thumb video trên card: logo xám mờ (CSS), không frame video. Popup không dùng logo. */
const PHOTO_VIDEO_THUMB = "img/logo-teal.png";
/** true khi list năm lấy từ CF API → media cũng qua /api/media/… */
let photoMediaFromCf = false;

function photoAssetUrl(year, name) {
  if (window.MintDataApi && typeof window.MintDataApi.mediaPhotoUrl === "function") {
    return window.MintDataApi.mediaPhotoUrl(year, name);
  }
  return "";
}
function layoutTier() {
  if (narrowLayout.matches) return "narrow";
  if (wideLayout.matches) return "wide";
  return "medium";
}

/** Thumb: w 8→14rem theo viewport; n|n+1 50%; gap 1px; vuông; ảnh cover fill ô. */
const PHOTO_THUMB_GAP_PX = 1;
const PHOTO_THUMB_REM_MIN = 8;
const PHOTO_THUMB_REM_MAX = 14;
const PHOTO_THUMB_COL_FRAC_STEP = 0.5;
const PHOTO_THUMB_COLS_MIN = 1;

function photoThumbTargetPx() {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const t = articleLayoutT();
  const targetRem = PHOTO_THUMB_REM_MIN + t * (PHOTO_THUMB_REM_MAX - PHOTO_THUMB_REM_MIN);
  return targetRem * rem;
}

function photoThumbColsForWidth(w) {
  const gap = PHOTO_THUMB_GAP_PX;
  const targetPx = photoThumbTargetPx();
  if (w <= 0 || targetPx <= 0) return PHOTO_THUMB_COLS_MIN;
  const q = (w + gap) / (targetPx + gap);
  const n = Math.floor(q);
  if (n < 1) return 1;
  const frac = q - n;
  const cols = frac > PHOTO_THUMB_COL_FRAC_STEP ? n + 1 : n;
  return Math.max(PHOTO_THUMB_COLS_MIN, cols);
}

/** Hẹp+TB: trần rail (và band hẹp) = 5 hàng + ⅓ hàng thumb (peek). */
function photoThumbGridPeekMaxPx(thumbPx) {
  const gap = PHOTO_THUMB_GAP_PX;
  return 5 * thumbPx + 4 * gap + thumbPx / 3;
}

/** Rộng: cuộn trong #photo-rail (flex dưới video); không cap từng lưới năm. */
function photoThumbGridMaxHeightPx() {
  return null;
}

/** Hẹp+TB: rail max = 5+⅓ hàng (không trần 3 card năm); rộng: bỏ cap rail. */
function syncPhotoRailPeekHeight(thumbPx) {
  const rail = document.querySelector("#photo-rail");
  const intro = document.querySelector(".intro");
  if (!rail) return;
  const tier = layoutTier();
  if (tier === "wide") {
    rail.style.removeProperty("max-height");
    if (intro) {
      intro.style.removeProperty("--photo-rail-peek-h");
      intro.style.removeProperty("--intro-photo-h");
    }
    return;
  }
  const peek = photoThumbGridPeekMaxPx(thumbPx);
  const peekCss = `${peek}px`;
  rail.style.maxHeight = peekCss;
  if (intro) {
    intro.style.setProperty("--photo-rail-peek-h", peekCss);
    if (tier === "narrow") {
      intro.style.setProperty("--intro-photo-h", peekCss);
    }
  }
}

function photoThumbGridForCard(cardEl, itemCount) {
  const gap = PHOTO_THUMB_GAP_PX;
  const n = Math.max(0, Number(itemCount) || 0);
  const w = cardEl && cardEl.clientWidth;
  let cols = PHOTO_THUMB_COLS_MIN;
  let thumbPx = 100;

  if (w > 0) {
    cols = photoThumbColsForWidth(w);
    thumbPx = (w - (cols - 1) * gap) / cols;
  }

  const rows = n ? Math.max(1, Math.ceil(n / cols)) : 1;
  const gridMaxHeightPx = photoThumbGridMaxHeightPx();
  return {
    cols,
    rows,
    count: n,
    thumbPx,
    gridMaxHeightPx,
  };
}

let photoLazyObservers = null;

function photoDisconnectLazyObserver() {
  if (photoLazyObservers) {
    photoLazyObservers.forEach((obs) => obs.disconnect());
    photoLazyObservers = null;
  }
}

/** Lazy rail: preload hẹp ±3 / TB+rộng ±1 hàng; đã load thì giữ src. */
function photoRailLazyPrefetchRows() {
  return layoutTier() === "narrow" ? 3 : 1;
}

function photoRailLazyRootMargin() {
  const rail = photoState && photoState.rail;
  const cell = rail && rail.querySelector(".photo-card__cell");
  const h = cell && cell.offsetHeight > 0 ? cell.offsetHeight : 120;
  const rows = photoRailLazyPrefetchRows();
  const rowStride = h + PHOTO_THUMB_GAP_PX;
  const pad = Math.ceil(rowStride * rows);
  return `${pad}px 0px ${pad}px 0px`;
}

function isGifMediaUrl(url) {
  return /\.gif(\?|#|$)/i.test(String(url || ""));
}

/** Khung đầu của GIF, để rail và card đứng yên. Overlay vẫn dùng file gốc. */
function stillFrameUrl(url) {
  return new Promise((resolve, reject) => {
    const probe = new Image();
    probe.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = probe.naturalWidth || 1;
        canvas.height = probe.naturalHeight || 1;
        canvas.getContext("2d").drawImage(probe, 0, 0);
        resolve(canvas.toDataURL("image/webp", 0.8));
      } catch (error) {
        resolve(url);
      }
    };
    probe.onerror = () => reject(new Error("thumb"));
    probe.src = url;
  });
}

function photoLazySetThumb(img, load) {
  const url = img.dataset.photoSrc;
  if (!url || !load) return;
  if (img.dataset.thumbLocked === "1") return;
  if (isGifMediaUrl(url)) {
    img.dataset.thumbLocked = "1";
    stillFrameUrl(url)
      .then((still) => {
        if (img.isConnected) img.src = still;
      })
      .catch(() => {
        if (img.isConnected) img.dispatchEvent(new Event("error"));
      });
    return;
  }
  if (img.getAttribute("src") !== url) img.src = url;
}

function photoObserveLazyImages() {
  const rail = photoState && photoState.rail;
  if (!rail) return;
  photoDisconnectLazyObserver();
  const thumbs = rail.querySelectorAll("img[data-photo-src]");
  if (!thumbs.length) return;
  if (!("IntersectionObserver" in window)) {
    thumbs.forEach((img) => photoLazySetThumb(img, true));
    return;
  }
  const margin = photoRailLazyRootMargin();
  const scrollRoot = rail;
  const byGrid = new Map();
  thumbs.forEach((img) => {
    const grid = img.closest(".photo-card__grid");
    if (!grid) return;
    if (!byGrid.has(grid)) byGrid.set(grid, []);
    byGrid.get(grid).push(img);
  });
  photoLazyObservers = [];
  byGrid.forEach((imgs, grid) => {
    const root = scrollRoot || grid;
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => photoLazySetThumb(en.target, en.isIntersecting));
      },
      { root, rootMargin: margin, threshold: 0 }
    );
    imgs.forEach((img) => obs.observe(img));
    photoLazyObservers.push(obs);
  });
}

function isPortraitWindow() {
  const vv = window.visualViewport;
  const w = vv && Number.isFinite(vv.width) ? vv.width : window.innerWidth;
  const h = vv && Number.isFinite(vv.height) ? vv.height : window.innerHeight;
  return h > w;
}

function parsePhotoListText(text) {
  return text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((name) => name && name !== "_list.txt");
}

/** Năm mới → cũ (số lớn trước). R2/list lệch thứ tự vẫn chuẩn hoá. */
function sortPhotoYearsNewestFirst(years) {
  return [...years]
    .filter((name) => /^\d{4}$/.test(name))
    .sort((a, b) => Number(b) - Number(a));
}

/** Số trong tên `photo_0000001.webp` — lớn = mới hơn (bộ đếm chung tăng dần). */
function photoMediaId(name) {
  const m = String(name || "").match(/^photo_(\d+)\./);
  return m ? parseInt(m[1], 10) : 0;
}

function sortPhotoMediaNewestFirst(names) {
  return [...names].sort((a, b) => photoMediaId(b) - photoMediaId(a));
}

/** CF list năm (mới → cũ). */
async function listPhotoYears() {
  photoMediaFromCf = true;
  if (!window.MintDataApi) throw new Error("no_api");
  const apiText = await window.MintDataApi.photoYears();
  if (apiText == null || !String(apiText).trim()) throw new Error("empty");
  return sortPhotoYearsNewestFirst(parsePhotoListText(apiText));
}

/**
 * CF list file năm. throw nếu không đọc được.
 * File có thể lệch thứ tự; UI sort id lớn → nhỏ (mới trên / cũ dưới).
 */
async function listPhotoYearMedia(year) {
  if (!window.MintDataApi) throw new Error("no_api");
  const apiText = await window.MintDataApi.photoYearList(year);
  if (apiText == null) throw new Error("404");
  const names = parsePhotoListText(apiText).filter((name) => PHOTO_MEDIA_EXT.test(name));
  return sortPhotoMediaNewestFirst(names);
}

function isPhotoOpenable(entry) {
  return Boolean(entry && entry.status === "media" && entry.media && entry.media.length);
}

function photoFileMissingLabel(name) {
  return `<${name} not found>`;
}

function paintPhotoStatusCard(cardEl, label) {
  const grid = cardEl.querySelector(".photo-card__grid");
  if (!grid) return;
  cardEl.dataset.tier = layoutTier();
  grid.className = "photo-card__grid photo-card__grid--status";
  grid.replaceChildren();
  const p = document.createElement("p");
  p.className = "missing-file photo-card__status";
  p.textContent = label;
  grid.append(p);
}

function paintPhotoMissingCell(name) {
  const cell = document.createElement("span");
  cell.className = "photo-card__cell photo-card__cell--missing";
  const p = document.createElement("p");
  p.className = "missing-file missing-file--img";
  p.textContent = photoFileMissingLabel(name);
  cell.append(p);
  return cell;
}

function paintYearCardThumbs(cardEl, entry, items) {
  const grid = cardEl.querySelector(".photo-card__grid");
  if (!grid || !entry) return;
  const list = items || [];
  const { cols, rows, count, thumbPx, gridMaxHeightPx } = photoThumbGridForCard(
    cardEl,
    list.length
  );
  const picks = list.slice(0, Math.min(count, list.length));
  cardEl.dataset.tier = layoutTier();
  cardEl.dataset.photoCols = String(cols);
  grid.className = "photo-card__grid";
  grid.style.setProperty("--photo-cols", String(cols));
  grid.style.setProperty("--photo-rows", String(rows));
  grid.style.setProperty("--photo-thumb-px", `${thumbPx}px`);
  if (gridMaxHeightPx != null && gridMaxHeightPx > 0) {
    grid.style.setProperty("--photo-grid-max-h", `${gridMaxHeightPx}px`);
  } else {
    grid.style.removeProperty("--photo-grid-max-h");
  }
  grid.replaceChildren();
  picks.forEach((item) => {
    const name = typeof item === "string" ? item : item.name;
    const missing = typeof item === "string" ? false : Boolean(item.missing);
    if (missing) {
      grid.append(paintPhotoMissingCell(name));
      return;
    }
    const cell = document.createElement("span");
    cell.className = "photo-card__cell";
    cell.dataset.photoName = name;
    const src = photoAssetUrl(entry.year, name);
    const markThumbReady = (img) => {
      if (img.naturalWidth > 0) cell.classList.add("photo-card__cell--ready");
    };
    const markThumbMissing = () => {
      if (cell.isConnected) cell.replaceWith(paintPhotoMissingCell(name));
    };
    if (isPhotoVideo(name)) {
      cell.classList.add("photo-card__cell--video");
      const thumb = document.createElement("img");
      thumb.className = "photo-card__video-thumb";
      thumb.src = PHOTO_VIDEO_THUMB;
      thumb.alt = "";
      thumb.draggable = false;
      thumb.addEventListener("load", () => markThumbReady(thumb));
      thumb.addEventListener("error", markThumbMissing);
      if (thumb.complete) {
        if (thumb.naturalWidth > 0) markThumbReady(thumb);
        else markThumbMissing();
      }
      cell.append(thumb);
    } else {
      const img = document.createElement("img");
      img.dataset.photoSrc = src;
      img.alt = "";
      img.decoding = "async";
      img.addEventListener("load", () => markThumbReady(img));
      img.addEventListener("error", markThumbMissing);
      cell.append(img);
    }
    bindActivate(
      cell,
      (event) => {
        event.preventDefault();
        event.stopPropagation();
        /* Ô chưa có ảnh hoặc lỗi: không mở overlay (kể cả ảnh đầu card). */
        if (!cell.isConnected || !cell.classList.contains("photo-card__cell--ready")) return;
        openPhotoOverlay(entry.year, "media", name);
      },
      { preventDefault: true }
    );
    grid.append(cell);
  });
}

function paintPhotoCard(entry) {
  const card = entry.card;
  if (!card) return;
  if (entry.status === "folder-missing") {
    paintPhotoStatusCard(card, "<folder not found>");
    return;
  }
  if (entry.status === "empty") {
    paintPhotoStatusCard(card, "<empty>");
    return;
  }
  paintYearCardThumbs(card, entry, entry.media);
}

/** Đổi rộng card / viewport → đếm lại cột; lazy từng thumb trong rail. */
function refreshPhotoCards() {
  const state = photoState;
  if (!state || !state.years || !state.years.length) return;
  state.years.forEach((entry) => paintPhotoCard(entry));
  const probe = state.years.find((e) => e.card && isPhotoOpenable(e));
  const probeN =
    probe && probe.media && probe.media.length ? probe.media.length : 1;
  const thumbPx = probe
    ? photoThumbGridForCard(probe.card, probeN).thumbPx
    : 100;
  syncPhotoRailPeekHeight(thumbPx);
  photoObserveLazyImages();
}

/**
 * Một ảnh giữa ô (không lộ ảnh lân cận). Bước = full khung.
 * Cũ hơn: ngang=phải, đứng=dưới. Ảnh contain (fit cạnh lớn).
 */
const PHOTO_SLIDE_STEP = 1;

/** Gỡ inline size/position — để CSS inset:0 + pad safe giữ hit/vẽ cùng hệ. */
function clearPhotoOverlayInlineBox(el) {
  if (!el) return;
  [
    "top",
    "left",
    "right",
    "bottom",
    "inset",
    "width",
    "height",
    "max-width",
    "max-height",
    "min-width",
    "min-height",
    "transform",
  ].forEach((prop) => el.style.removeProperty(prop));
}

window.clearOverlayInlineBox = clearPhotoOverlayInlineBox;
window.isPortraitWindow = isPortraitWindow;

/** TEMP DEBUG hit X — tắt sau khi chốt (screenshot đã có: insideHit YES nhưng click bị nuốt). */
const PHOTO_CLOSE_HIT_DEBUG = false;

function ensurePhotoCloseHitDebug(overlay) {
  if (!PHOTO_CLOSE_HIT_DEBUG || !overlay) return null;
  let layer = overlay.querySelector("[data-close-hit-debug]");
  if (layer) return layer;
  layer = document.createElement("div");
  layer.className = "photo-close-hit-debug";
  layer.setAttribute("data-close-hit-debug", "1");
  layer.setAttribute("aria-hidden", "true");
  layer.innerHTML = `
    <div class="photo-close-hit-debug__rect" data-close-hit-rect></div>
    <div class="photo-close-hit-debug__dot" data-close-hit-dot hidden></div>
    <pre class="photo-close-hit-debug__hud" data-close-hit-hud></pre>
  `;
  overlay.append(layer);
  return layer;
}

function syncPhotoCloseHitRect() {
  if (!PHOTO_CLOSE_HIT_DEBUG) return;
  const state = photoState;
  if (!state || !state.overlay || state.overlay.hidden) return;
  const closeBtn = state.overlay.querySelector("[data-photo-close]");
  const rectEl = state.overlay.querySelector("[data-close-hit-rect]");
  if (!closeBtn || !rectEl) return;
  const r = closeBtn.getBoundingClientRect();
  const host = state.overlay.getBoundingClientRect();
  rectEl.style.left = `${r.left - host.left}px`;
  rectEl.style.top = `${r.top - host.top}px`;
  rectEl.style.width = `${r.width}px`;
  rectEl.style.height = `${r.height}px`;
}

function reportPhotoCloseHitDebug(event) {
  if (!PHOTO_CLOSE_HIT_DEBUG) return;
  const state = photoState;
  if (!state || !state.overlay || state.overlay.hidden) return;
  ensurePhotoCloseHitDebug(state.overlay);
  syncPhotoCloseHitRect();
  const closeBtn = state.overlay.querySelector("[data-photo-close]");
  const dot = state.overlay.querySelector("[data-close-hit-dot]");
  const hud = state.overlay.querySelector("[data-close-hit-hud]");
  if (!closeBtn || !dot || !hud) return;

  const x = event.clientX;
  const y = event.clientY;
  const host = state.overlay.getBoundingClientRect();
  dot.hidden = false;
  dot.style.left = `${x - host.left}px`;
  dot.style.top = `${y - host.top}px`;

  const r = closeBtn.getBoundingClientRect();
  const inside =
    x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  const under = document.elementFromPoint(x, y);
  const underLabel = under
    ? `${under.tagName.toLowerCase()}${under.className ? "." + String(under.className).trim().split(/\s+/).slice(0, 3).join(".") : ""}`
    : "(null)";
  const safe = measureSafeInsets();
  const vv = window.visualViewport;
  const lines = [
    `tap ${x.toFixed(1)},${y.toFixed(1)}`,
    `hitRect ${r.left.toFixed(1)},${r.top.toFixed(1)} ${r.width.toFixed(1)}×${r.height.toFixed(1)}`,
    `insideHit ${inside ? "YES" : "NO"}`,
    `elementFromPoint ${underLabel}`,
    `isClose ${Boolean(under && under.closest && under.closest("[data-photo-close]"))}`,
    `safe L${safe.left.toFixed(1)} R${safe.right.toFixed(1)} T${safe.top.toFixed(1)} B${safe.bottom.toFixed(1)}`,
    `vv ${vv ? `${vv.width.toFixed(1)}×${vv.height.toFixed(1)} @${(vv.offsetLeft || 0).toFixed(1)},${(vv.offsetTop || 0).toFixed(1)}` : "n/a"}`,
    `orient ${isPortraitWindow() ? "portrait" : "landscape"}`,
    `type ${event.pointerType || event.type}`,
  ];
  hud.textContent = lines.join("\n");
  try {
    console.info("[close-hit-debug]", lines.join(" | "));
  } catch (error) {
    /* ignore */
  }
}

function onPhotoCloseHitDebugPointer(event) {
  if (!PHOTO_CLOSE_HIT_DEBUG) return;
  if (event.isPrimary === false) return;
  reportPhotoCloseHitDebug(event);
}

function placePhotoOverlay() {
  const state = photoState;
  if (!state || !state.overlay || state.overlay.hidden) return;
  const el = state.overlay;
  el.style.removeProperty("--article-overlay-top");
  el.style.removeProperty("--article-overlay-height");
  el.style.removeProperty("--article-overlay-bottom");
  // Không applyMySafeViewport bằng px — Chrome/Edge lệch hit khác nhau.
  clearPhotoOverlayInlineBox(el);
  /* Scrim = MintD0Cluster (.mint-d0-scrim); backdrop legacy không dùng. */
  const portrait = isPortraitWindow();
  const turned = state.overlay.classList.contains("photo-overlay--portrait") !== portrait;
  state.overlay.classList.toggle("photo-overlay--portrait", portrait);
  state.overlay.classList.toggle("photo-overlay--landscape", !portrait);
  layoutPhotoTrack(false);
  if (turned) adoptActivePhotoZoom();
  else refitPhotoZoom();
  if (PHOTO_CLOSE_HIT_DEBUG) {
    ensurePhotoCloseHitDebug(state.overlay);
    syncPhotoCloseHitRect();
  }
}

function pausePhotoOverlayVideos() {
  const state = photoState;
  if (!state || !state.track) return;
  state.track.querySelectorAll("video").forEach((video) => {
    try {
      video.pause();
    } catch (error) {
      /* ignore */
    }
  });
}

/** Năm mở được gần nhất theo hướng (bỏ folder-missing / empty). */
function findOpenablePhotoYear(fromIndex, dir) {
  const years = (photoState && photoState.years) || [];
  for (let i = fromIndex + dir; i >= 0 && i < years.length; i += dir) {
    if (isPhotoOpenable(years[i])) return years[i];
  }
  return null;
}

/** List: gate năm mở được trước/sau + media năm này (kể cả file missing). */
function buildPhotoSlides(year) {
  const years = (photoState && photoState.years) || [];
  const yi = years.findIndex((entry) => entry.year === year);
  const entry = yi >= 0 ? years[yi] : null;
  const media = entry && entry.media ? entry.media : [];
  const slides = [];
  const prev = findOpenablePhotoYear(yi, -1);
  if (prev) slides.push({ type: "year-gate", year: prev.year, side: "prev" });
  media.forEach((item, mediaIndex) => {
    slides.push({
      type: "media",
      year,
      name: item.name,
      missing: Boolean(item.missing),
      mediaIndex,
      mediaTotal: media.length,
    });
  });
  const next = findOpenablePhotoYear(yi, 1);
  if (next) slides.push({ type: "year-gate", year: next.year, side: "next" });
  return slides;
}

function photoMediaSrc(year, name) {
  const url = photoAssetUrl(year, name);
  return window.MintDataApi && window.MintDataApi.cacheBust
    ? window.MintDataApi.cacheBust(url)
    : url;
}

function fillPhotoMissingSlide(el, name) {
  el.classList.add("photo-overlay__slide--missing");
  el.replaceChildren();
  const p = document.createElement("p");
  p.className = "missing-file";
  p.textContent = photoFileMissingLabel(name);
  el.append(p);
}

function createPhotoSlideEl(slide) {
  const el = document.createElement("div");
  el.className = "photo-overlay__slide";
  el.dataset.type = slide.type;
  if (slide.type === "year-gate") {
    el.classList.add("photo-overlay__slide--year");
    el.dataset.year = slide.year;
    el.dataset.side = slide.side;
    const label = document.createElement("span");
    label.className = "photo-overlay__year-gate";
    label.textContent = slide.year;
    el.append(label);
    return el;
  }
  el.dataset.year = slide.year;
  if (slide.missing) {
    fillPhotoMissingSlide(el, slide.name);
    return el;
  }
  const src = photoMediaSrc(slide.year, slide.name);
  const label = `${slide.year} · ${slide.mediaIndex + 1} / ${slide.mediaTotal}`;
  if (isPhotoVideo(slide.name)) {
    el.classList.add("photo-overlay__slide--video");
    const frame = document.createElement("div");
    frame.className = "photo-overlay__zoom";
    const video = document.createElement("video");
    video.className = "photo-overlay__video";
    video.src = src;
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.setAttribute("playsinline", "");
    video.preload = "metadata";
    video.setAttribute("aria-label", label);
    video.addEventListener("loadedmetadata", () => {
      const measureIfActive = () => {
        if (!photoState || Number(el.dataset.slideIndex) !== photoState.index) return;
        measurePhotoZoom(video);
      };
      if (Number.isFinite(Number(el.dataset.slideIndex))) measureIfActive();
      else window.requestAnimationFrame(measureIfActive);
    });
    video.addEventListener("error", () => fillPhotoMissingSlide(el, slide.name));
    frame.append(video);
    el.append(frame);
  } else {
    const frame = document.createElement("div");
    frame.className = "photo-overlay__zoom";
    const img = document.createElement("img");
    img.className = "photo-overlay__img";
    img.src = src;
    img.alt = label;
    img.draggable = false;
    img.addEventListener("load", () => {
      if (!photoState || Number(el.dataset.slideIndex) !== photoState.index) return;
      measurePhotoZoom(img);
    });
    img.addEventListener("error", () => {
      fillPhotoMissingSlide(el, slide.name);
      if (photoState && Number(el.dataset.slideIndex) === photoState.index) resetPhotoZoom();
    });
    frame.append(img);
    el.append(frame);
  }
  return el;
}

function pausePhotoSlideEl(el) {
  if (!el) return;
  el.querySelectorAll("video").forEach((video) => {
    try {
      video.pause();
    } catch (error) {
      /* ignore */
    }
  });
}

/** Chỉ giữ DOM đang xem ± PHOTO_PREFETCH; timeline state.slides vẫn đủ. */
function syncPhotoTrackWindow() {
  const state = photoState;
  if (!state || !state.track || !state.slides || !state.slides.length) return;
  const total = state.slides.length;
  const index = Math.max(0, Math.min(state.index || 0, total - 1));
  const lo = Math.max(0, index - PHOTO_PREFETCH);
  const hi = Math.min(total - 1, index + PHOTO_PREFETCH);
  const kept = new Map();
  (state.slideEls || []).forEach((el) => {
    const i = Number(el.dataset.slideIndex);
    if (Number.isFinite(i) && i >= lo && i <= hi) kept.set(i, el);
    else pausePhotoSlideEl(el);
  });
  const nextEls = [];
  for (let i = lo; i <= hi; i += 1) {
    let el = kept.get(i);
    if (!el) {
      el = createPhotoSlideEl(state.slides[i]);
      el.dataset.slideIndex = String(i);
    }
    nextEls.push(el);
  }
  state.track.replaceChildren(...nextEls);
  state.slideEls = nextEls;
  state.windowLo = lo;
  state.windowHi = hi;
}

function renderPhotoTrack(slides) {
  const state = photoState;
  if (!state || !state.track) return;
  pausePhotoOverlayVideos();
  state.slides = slides;
  state.slideEls = [];
  state.track.replaceChildren();
  syncPhotoTrackWindow();
}

function photoStepPx(state) {
  const stage = state.stage;
  if (!stage) return 0;
  const portrait = isPortraitWindow();
  const size = portrait ? stage.clientHeight : stage.clientWidth;
  return size * PHOTO_SLIDE_STEP;
}

function layoutPhotoTrack(animate) {
  const state = photoState;
  if (!state || !state.track || !state.slideEls || !state.slideEls.length) return;
  const portrait = isPortraitWindow();
  const step = photoStepPx(state);
  const drag = state.dragOffset || 0;
  state.track.classList.toggle("is-animating", Boolean(animate));
  state.slideEls.forEach((el) => {
    const i = Number(el.dataset.slideIndex);
    if (!Number.isFinite(i)) return;
    const delta = (i - state.index) * step + drag;
    const axis = portrait ? `translate3d(0, ${delta}px, 0)` : `translate3d(${delta}px, 0, 0)`;
    el.style.transform = axis;
    el.classList.toggle("is-active", i === state.index);
  });
}

/** Ẩn nút khi hết hướng: đầu → ẩn mới hơn; cuối → ẩn cũ hơn (ô năm vẫn cho bấm vào năm). */
function syncPhotoNavButtons() {
  const state = photoState;
  if (!state || !state.slides || !state.slides.length) return;
  const total = state.slides.length;
  const slide = state.slides[state.index];
  const canPrev =
    state.index > 0 || (slide && slide.type === "year-gate" && slide.side === "prev");
  const canNext =
    state.index < total - 1 || (slide && slide.type === "year-gate" && slide.side === "next");
  // visibility — không dùng hidden/display:none (tránh grid portrait đẩy nút vào giữa).
  if (state.navPrev) {
    state.navPrev.disabled = !canPrev;
    state.navPrev.classList.toggle("is-unavailable", !canPrev);
    state.navPrev.setAttribute("aria-hidden", canPrev ? "false" : "true");
  }
  if (state.navNext) {
    state.navNext.disabled = !canNext;
    state.navNext.classList.toggle("is-unavailable", !canNext);
    state.navNext.setAttribute("aria-hidden", canNext ? "false" : "true");
  }
}

function syncPhotoActiveMedia() {
  const state = photoState;
  if (!state || !state.slides || !state.slideEls) return;
  const slide = state.slides[state.index];
  pausePhotoOverlayVideos();
  let activeVideo = null;
  state.slideEls.forEach((el) => {
    const video = el.querySelector("video");
    if (!video) return;
    const i = Number(el.dataset.slideIndex);
    const active = i === state.index;
    video.controls = false;
    video.muted = true;
    video.loop = true;
    if (active) activeVideo = video;
  });
  if (activeVideo) {
    const play = activeVideo.play();
    if (play && typeof play.catch === "function") play.catch(() => {});
  }
  syncPhotoNavButtons();
  if (!slide) return;
  if (state.yearLabel) state.yearLabel.textContent = slide.year;
  paintPhotoCounter();
}

function enterPhotoYearFromGate(slide) {
  if (!slide || slide.type !== "year-gate") return;
  const atEnd = slide.side === "next";
  openPhotoOverlay(slide.year, atEnd ? "start" : "end");
}

function showPhotoSlide(index, options = {}) {
  const state = photoState;
  if (!state || !state.slides || !state.slides.length) return;
  const animate = options.animate !== false;
  const total = state.slides.length;
  const current = state.slides[state.index];
  // Đang đứng trên ô năm + vuốt tiếp cùng hướng → vào năm đó
  // (kể cả khi index vượt biên list hiện tại).
  if (current && current.type === "year-gate") {
    if (index > state.index && current.side === "next") {
      enterPhotoYearFromGate(current);
      return;
    }
    if (index < state.index && current.side === "prev") {
      enterPhotoYearFromGate(current);
      return;
    }
  }
  if (index < 0 || index >= total) return;

  resetPhotoZoom();
  state.index = index;
  state.dragOffset = 0;
  syncPhotoTrackWindow();
  layoutPhotoTrack(animate);
  syncPhotoActiveMedia();
  measureActivePhotoZoom();
}

function stepPhotoSlide(dir) {
  const state = photoState;
  if (!state) return;
  showPhotoSlide(state.index + dir);
}

/** 300% kích thước file. Fit là sàn — không thu nhỏ hơn vừa ô. */
const PHOTO_ZOOM_MAX = 3;
const PHOTO_ZOOM_STEP = 1.25;

function photoZoomSlide() {
  const state = photoState;
  if (!state || !state.slides) return null;
  return state.slides[state.index] || null;
}

/** Ảnh tĩnh, GIF động và video đều zoom được. Ô năm và file thiếu thì không. */
function photoZoomIsImage() {
  const slide = photoZoomSlide();
  return Boolean(slide && slide.type === "media" && !slide.missing);
}

function photoZoomIsVideo() {
  const slide = photoZoomSlide();
  return Boolean(slide && photoZoomIsImage() && isPhotoVideo(slide.name));
}

function activePhotoZoomFrame() {
  const state = photoState;
  if (!state || !state.slideEls) return null;
  const el = state.slideEls.find((node) => Number(node.dataset.slideIndex) === state.index);
  return el ? el.querySelector(".photo-overlay__zoom") : null;
}

function resetPhotoZoom() {
  const state = photoState;
  if (!state) return;
  state.zoomReady = false;
  state.zoomScale = 1;
  state.zoomFit = 1;
  state.zoomPanX = 0;
  state.zoomPanY = 0;
  state.zoomNatW = 0;
  state.zoomNatH = 0;
  if (state.track) {
    state.track.querySelectorAll(".photo-overlay__zoom").forEach((frame) => {
      frame.style.removeProperty("--photo-zoom");
      frame.style.removeProperty("--pan-x");
      frame.style.removeProperty("--pan-y");
      frame.style.removeProperty("--fit-w");
      frame.style.removeProperty("--fit-h");
      frame.classList.remove("is-measured");
    });
  }
  paintPhotoCounter();
  syncPhotoZoomTools();
}

function photoZoomAtFit() {
  const state = photoState;
  if (!state || !state.zoomReady) return true;
  return state.zoomScale <= state.zoomFit + 0.0008;
}

function clampPhotoPan() {
  const state = photoState;
  const stage = state && state.stage;
  if (!state || !stage || !state.zoomReady) return;
  const dw = state.zoomNatW * state.zoomScale;
  const dh = state.zoomNatH * state.zoomScale;
  const maxX = Math.max(0, (dw - stage.clientWidth) / 2);
  const maxY = Math.max(0, (dh - stage.clientHeight) / 2);
  state.zoomPanX = Math.max(-maxX, Math.min(maxX, state.zoomPanX));
  state.zoomPanY = Math.max(-maxY, Math.min(maxY, state.zoomPanY));
}

function paintPhotoZoom() {
  const state = photoState;
  const frame = activePhotoZoomFrame();
  if (!state || !frame || !state.zoomReady || !state.zoomFit) return;
  frame.style.setProperty("--fit-w", `${state.zoomNatW * state.zoomFit}px`);
  frame.style.setProperty("--fit-h", `${state.zoomNatH * state.zoomFit}px`);
  frame.style.setProperty("--photo-zoom", String(state.zoomScale / state.zoomFit));
  frame.style.setProperty("--pan-x", `${state.zoomPanX}px`);
  frame.style.setProperty("--pan-y", `${state.zoomPanY}px`);
  frame.classList.add("is-measured");
}

function syncPhotoZoomTools() {
  const state = photoState;
  if (!state || !state.zoomTools) return;
  const image = photoZoomIsImage();
  state.zoomTools.hidden = !image;
  const zoomIn = state.zoomTools.querySelector("[data-photo-zoom='in']");
  const zoomOut = state.zoomTools.querySelector("[data-photo-zoom='out']");
  const max = state.zoomReady ? Math.max(state.zoomFit, PHOTO_ZOOM_MAX) : PHOTO_ZOOM_MAX;
  if (zoomIn) zoomIn.classList.toggle("is-limit", !state.zoomReady || state.zoomScale >= max - 0.0008);
  if (zoomOut) zoomOut.classList.toggle("is-limit", !state.zoomReady || photoZoomAtFit());
}

/** `1 / 10 (59%)` — % luôn hiện với ảnh, GIF và video, kể cả đang fit. */
function paintPhotoCounter() {
  const state = photoState;
  if (!state || !state.counter || !state.slides) return;
  const slide = state.slides[state.index];
  if (!slide) return;
  if (slide.type === "year-gate") {
    state.counter.textContent = slide.year;
    return;
  }
  let text = `${slide.mediaIndex + 1} / ${slide.mediaTotal}`;
  if (state.zoomReady && photoZoomIsImage()) {
    text += ` (${Math.round(state.zoomScale * 100)}%)`;
  }
  state.counter.textContent = text;
}

function showPhotoZoomLabel() {
  paintPhotoCounter();
}

function setPhotoZoom(next, origin) {
  const state = photoState;
  if (!state || !state.zoomReady || !state.zoomFit) return;
  const min = state.zoomFit;
  const max = Math.max(min, PHOTO_ZOOM_MAX);
  const prev = state.zoomScale;
  let scale = Math.min(max, Math.max(min, next));
  if (Math.abs(scale - min) < 0.0008) scale = min;
  const stage = state.stage.getBoundingClientRect();
  const sw = stage.width;
  const sh = stage.height;
  if (origin && prev > 0) {
    const mx = origin.x - stage.left;
    const my = origin.y - stage.top;
    const dw = state.zoomNatW * prev;
    const dh = state.zoomNatH * prev;
    const left = sw / 2 - dw / 2 + state.zoomPanX;
    const top = sh / 2 - dh / 2 + state.zoomPanY;
    const fx = dw ? (mx - left) / dw : 0.5;
    const fy = dh ? (my - top) / dh : 0.5;
    const ndw = state.zoomNatW * scale;
    const ndh = state.zoomNatH * scale;
    state.zoomPanX = mx - fx * ndw - (sw / 2 - ndw / 2);
    state.zoomPanY = my - fy * ndh - (sh / 2 - ndh / 2);
  } else if (prev > 0) {
    state.zoomPanX *= scale / prev;
    state.zoomPanY *= scale / prev;
  }
  state.zoomScale = scale;
  if (scale === min) {
    state.zoomPanX = 0;
    state.zoomPanY = 0;
  }
  clampPhotoPan();
  paintPhotoZoom();
  showPhotoZoomLabel();
  syncPhotoZoomTools();
}

function activePhotoZoomMedia() {
  const frame = activePhotoZoomFrame();
  return frame ? frame.querySelector("img, video") : null;
}

function mediaPixelSize(el) {
  if (!el) return null;
  const w = el.tagName === "VIDEO" ? el.videoWidth : el.naturalWidth;
  const h = el.tagName === "VIDEO" ? el.videoHeight : el.naturalHeight;
  if (!w || !h) return null;
  return { w, h };
}

function measurePhotoZoom(img) {
  const state = photoState;
  const stage = state && state.stage;
  const size = mediaPixelSize(img);
  if (!state || !stage || !size) return;
  const fit = Math.min(stage.clientWidth / size.w, stage.clientHeight / size.h);
  if (!fit) return;
  state.zoomNatW = size.w;
  state.zoomNatH = size.h;
  state.zoomFit = fit;
  state.zoomScale = fit;
  state.zoomPanX = 0;
  state.zoomPanY = 0;
  state.zoomReady = true;
  paintPhotoZoom();
  showPhotoZoomLabel();
  syncPhotoZoomTools();
}

function adoptActivePhotoZoom() {
  resetPhotoZoom();
  measureActivePhotoZoom();
}

function measureActivePhotoZoom() {
  if (!photoZoomIsImage()) {
    syncPhotoZoomTools();
    return;
  }
  const media = activePhotoZoomMedia();
  const size = mediaPixelSize(media);
  if (size) measurePhotoZoom(media);
  else syncPhotoZoomTools();
}

/** Cùng hướng cửa sổ: giữ tỉ lệ file, cập nhật sàn fit. Xoay thì về fit. */
function toggleActivePhotoVideo() {
  const media = activePhotoZoomMedia();
  if (!media || media.tagName !== "VIDEO") return;
  if (media.paused) {
    const play = media.play();
    if (play && typeof play.catch === "function") play.catch(() => {});
  } else {
    media.pause();
  }
}

function refitPhotoZoom() {
  const state = photoState;
  const size = mediaPixelSize(activePhotoZoomMedia());
  if (!state || !state.zoomReady || !photoZoomIsImage() || !state.stage || !size) return;
  const fit = Math.min(state.stage.clientWidth / size.w, state.stage.clientHeight / size.h);
  if (!fit) return;
  const atFit = photoZoomAtFit();
  state.zoomNatW = size.w;
  state.zoomNatH = size.h;
  state.zoomFit = fit;
  if (atFit) {
    state.zoomScale = fit;
    state.zoomPanX = 0;
    state.zoomPanY = 0;
  } else {
    state.zoomScale = Math.min(Math.max(fit, PHOTO_ZOOM_MAX), Math.max(fit, state.zoomScale));
    clampPhotoPan();
  }
  paintPhotoZoom();
  syncPhotoZoomTools();
}

function nudgePhotoZoom(dir) {
  const state = photoState;
  if (!state || !state.zoomReady) return;
  const factor = dir > 0 ? PHOTO_ZOOM_STEP : 1 / PHOTO_ZOOM_STEP;
  const stage = state.stage.getBoundingClientRect();
  setPhotoZoom(state.zoomScale * factor, {
    x: stage.left + stage.width / 2,
    y: stage.top + stage.height / 2,
  });
}

/** Khóa scroll trang — legacy fallback nếu chưa có MintD0Cluster. */
function lockPhotoBodyScroll() {
  const state = photoState;
  const lock = window.MintPageScrollLock;
  const y = lock ? lock.lock() : window.scrollY || 0;
  if (state) state.returnScroll = y;
}

function unlockPhotoBodyScroll() {
  if (window.MintPageScrollLock) window.MintPageScrollLock.unlock();
}

/**
 * Quẹt trên cả panel (kể cả nền kem): đứng = dọc; ngang = ngang.
 * Khóa trục theo hướng màn ngay từ pointerdown — tránh đơ / xuyên xuống trang.
 */
function bindPhotoSwipe(panel) {
  if (!panel) return;
  const THRESH = 48;
  let startX = 0;
  let startY = 0;
  let tracking = false;
  let pointerId = null;
  let axis = null;
  const pointers = new Map();
  let pinch = null;
  let panning = false;
  let panPointer = null;
  let panX0 = 0;
  let panY0 = 0;
  let panBaseX = 0;
  let panBaseY = 0;
  let hold = false;
  let lastTapAt = 0;
  let lastTapX = 0;
  let lastTapY = 0;
  let tapTimer = 0;

  const clearTapTimer = () => {
    if (!tapTimer) return;
    window.clearTimeout(tapTimer);
    tapTimer = 0;
  };

  const noteTap = (event, moved) => {
    if (moved > 12) {
      lastTapAt = 0;
      clearTapTimer();
      return;
    }
    const now = Date.now();
    const near =
      now - lastTapAt < 320 &&
      Math.hypot(event.clientX - lastTapX, event.clientY - lastTapY) < 28;
    lastTapAt = now;
    lastTapX = event.clientX;
    lastTapY = event.clientY;
    if (near && photoState && photoState.zoomReady && photoZoomIsImage()) {
      lastTapAt = 0;
      clearTapTimer();
      setPhotoZoom(photoState.zoomFit, null);
      return;
    }
    if (!photoZoomIsVideo()) return;
    clearTapTimer();
    tapTimer = window.setTimeout(() => {
      tapTimer = 0;
      toggleActivePhotoVideo();
    }, 340);
  };

  const onDown = (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (event.target.closest("[data-photo-close], .photo-overlay__nav, [data-photo-zoom]")) return;
    if (event.target.closest("video") && event.target.controls) return;
    const state = photoState;
    if (!state) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size >= 2 && state.zoomReady && photoZoomIsImage()) {
      clearTapTimer();
      const pts = [...pointers.values()];
      pinch = {
        dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1,
        scale: state.zoomScale,
      };
      tracking = false;
      panning = false;
      hold = true;
      state.dragOffset = 0;
      layoutPhotoTrack(false);
      return;
    }
    if (pointers.size >= 2) return;
    if (hold) return;
    if (state.zoomReady && photoZoomIsImage() && !photoZoomAtFit()) {
      panning = true;
      panPointer = event.pointerId;
      panX0 = event.clientX;
      panY0 = event.clientY;
      panBaseX = state.zoomPanX;
      panBaseY = state.zoomPanY;
      try {
        panel.setPointerCapture(event.pointerId);
      } catch (error) {
        /* ignore */
      }
      return;
    }
    tracking = true;
    axis = isPortraitWindow() ? "y" : "x";
    pointerId = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    state.dragOffset = 0;
    if (state.track) state.track.classList.remove("is-animating");
    try {
      panel.setPointerCapture(event.pointerId);
    } catch (error) {
      /* ignore */
    }
  };

  const onMove = (event) => {
    if (pointers.has(event.pointerId)) {
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }
    if (pinch && pointers.size >= 2 && photoState && photoState.zoomReady) {
      const pts = [...pointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      if (event.cancelable) event.preventDefault();
      setPhotoZoom(pinch.scale * (dist / pinch.dist), {
        x: (pts[0].x + pts[1].x) / 2,
        y: (pts[0].y + pts[1].y) / 2,
      });
      return;
    }
    if (panning && event.pointerId === panPointer && photoState) {
      if (event.cancelable) event.preventDefault();
      photoState.zoomPanX = panBaseX + (event.clientX - panX0);
      photoState.zoomPanY = panBaseY + (event.clientY - panY0);
      clampPhotoPan();
      paintPhotoZoom();
      return;
    }
    if (!tracking || (pointerId != null && event.pointerId !== pointerId)) return;
    const state = photoState;
    if (!state || !axis) return;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (event.cancelable) event.preventDefault();
    state.dragOffset = axis === "y" ? dy : dx;
    layoutPhotoTrack(false);
  };

  const onUp = (event) => {
    pointers.delete(event.pointerId);
    if (pinch) {
      if (pointers.size < 2) {
        pinch = null;
        hold = pointers.size > 0;
      }
      if (!pointers.size) hold = false;
      return;
    }
    if (hold) {
      if (!pointers.size) hold = false;
      return;
    }
    if (panning && event.pointerId === panPointer) {
      panning = false;
      panPointer = null;
      noteTap(event, Math.hypot(event.clientX - panX0, event.clientY - panY0));
      return;
    }
    if (!tracking || (pointerId != null && event.pointerId !== pointerId)) return;
    tracking = false;
    const locked = axis;
    pointerId = null;
    axis = null;
    const state = photoState;
    if (!state) return;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    const delta = locked === "y" ? dy : dx;
    state.dragOffset = 0;
    if (Math.abs(delta) < THRESH) {
      layoutPhotoTrack(true);
      noteTap(event, Math.hypot(dx, dy));
      return;
    }
    lastTapAt = 0;
    clearTapTimer();
    stepPhotoSlide(delta < 0 ? 1 : -1);
  };

  const onCancel = (event) => {
    pointers.delete(event.pointerId);
    if (pinch && pointers.size < 2) pinch = null;
    if (!pointers.size) hold = false;
    if (event.pointerId === panPointer) {
      panning = false;
      panPointer = null;
    }
    if (pointerId != null && event.pointerId !== pointerId) return;
    tracking = false;
    pointerId = null;
    axis = null;
    if (photoState) {
      photoState.dragOffset = 0;
      layoutPhotoTrack(true);
    }
  };

  panel.addEventListener("pointerdown", onDown);
  panel.addEventListener("pointermove", onMove, { passive: false });
  panel.addEventListener("pointerup", onUp);
  panel.addEventListener("pointercancel", onCancel);
}

function ensurePhotoOverlay() {
  if (photoState && photoState.overlay) return photoState;

  const backdrop = document.createElement("div");
  backdrop.className = "photo-overlay-backdrop";
  backdrop.hidden = true;
  backdrop.setAttribute("aria-hidden", "true");

  const overlay = document.createElement("div");
  overlay.className = "photo-overlay";
  overlay.hidden = true;
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", "Ảnh hoạt động");
  /* Không panel: stage + nút trực tiếp trên overlay (= my-safe-viewport). */
  overlay.innerHTML = `
    <p class="photo-overlay__year" aria-hidden="true"></p>
    <button class="photo-overlay__close" type="button" aria-label="Đóng ảnh hoạt động" data-photo-close="1"></button>
    <button class="photo-overlay__nav photo-overlay__nav--prev" type="button" aria-label="Ảnh mới hơn"></button>
    <div class="photo-overlay__stage">
      <div class="photo-overlay__track"></div>
    </div>
    <button class="photo-overlay__nav photo-overlay__nav--next" type="button" aria-label="Ảnh cũ hơn"></button>
    <div class="photo-overlay__zoom-tools" hidden>
      <button type="button" data-photo-zoom="out" aria-label="Thu nhỏ">−</button>
      <button type="button" data-photo-zoom="in" aria-label="Phóng to">+</button>
    </div>
    <p class="photo-overlay__counter" aria-live="polite"></p>
  `;
  document.documentElement.append(backdrop, overlay);
  if (window.MintPageScrollLock) window.MintPageScrollLock.bindTouchShield(overlay);

  const onKey = (event) => {
    if (event.key === "Escape") return; /* MintWindowStack */
    if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      event.preventDefault();
      stepPhotoSlide(-1);
    }
    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      event.preventDefault();
      stepPhotoSlide(1);
    }
  };

  const closeBtn = overlay.querySelector(".photo-overlay__close");
  bindActivate(
    closeBtn,
    (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (window.MintWindowStack) window.MintWindowStack.requestClose("guest-photo");
      else closePhotoOverlay();
    },
    { suppressClickThrough: true }
  );
  const navPrev = overlay.querySelector(".photo-overlay__nav--prev");
  const navNext = overlay.querySelector(".photo-overlay__nav--next");
  bindActivate(navPrev, (event) => {
    event.preventDefault();
    stepPhotoSlide(-1);
  });
  bindActivate(navNext, (event) => {
    event.preventDefault();
    stepPhotoSlide(1);
  });
  overlay.querySelectorAll("[data-photo-zoom]").forEach((btn) => {
    bindActivate(btn, (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (btn.classList.contains("is-limit")) return;
      nudgePhotoZoom(btn.getAttribute("data-photo-zoom") === "in" ? 1 : -1);
    });
  });
  overlay.addEventListener(
    "wheel",
    (event) => {
      if (!event.ctrlKey) return;
      if (!photoState || !photoState.zoomReady || !photoZoomIsImage()) return;
      event.preventDefault();
      const factor = Math.exp(-event.deltaY * 0.0016);
      setPhotoZoom(photoState.zoomScale * factor, { x: event.clientX, y: event.clientY });
    },
    { passive: false }
  );
  if (PHOTO_CLOSE_HIT_DEBUG) {
    ensurePhotoCloseHitDebug(overlay);
    overlay.addEventListener("pointerdown", onPhotoCloseHitDebugPointer, true);
    overlay.addEventListener("pointerup", onPhotoCloseHitDebugPointer, true);
  }

  const stage = overlay.querySelector(".photo-overlay__stage");
  const track = overlay.querySelector(".photo-overlay__track");
  bindPhotoSwipe(overlay);

  if (!photoState) photoState = {};
  Object.assign(photoState, {
    overlay,
    backdrop,
    panel: overlay,
    stage,
    track,
    slideEls: [],
    slides: [],
    navPrev: overlay.querySelector(".photo-overlay__nav--prev"),
    navNext: overlay.querySelector(".photo-overlay__nav--next"),
    counter: overlay.querySelector(".photo-overlay__counter"),
    yearLabel: overlay.querySelector(".photo-overlay__year"),
    zoomTools: overlay.querySelector(".photo-overlay__zoom-tools"),
    onKey,
    index: 0,
    dragOffset: 0,
    returnScroll: 0,
  });
  return photoState;
}

/** position: "start" | "end" | "media". mediaName khi position = "media". */
function openPhotoOverlay(year, position = "start", mediaName) {
  const state = ensurePhotoOverlay();
  const entry = (state.years || []).find((item) => item.year === year);
  if (!isPhotoOpenable(entry)) return;
  closeSiteNav();
  const slides = buildPhotoSlides(year);
  if (!slides.length) return;
  resetPhotoZoom();
  const wasOpen = !state.overlay.hidden;
  const mediaIndexes = slides
    .map((slide, i) => (slide.type === "media" ? i : -1))
    .filter((i) => i >= 0);
  let startIndex = mediaIndexes[0];
  if (position === "media" && mediaName) {
    const found = slides.findIndex(
      (slide) => slide.type === "media" && slide.name === mediaName
    );
    if (found >= 0) startIndex = found;
  } else if (position === "end" && mediaIndexes.length) {
    startIndex = mediaIndexes[mediaIndexes.length - 1];
  }
  state.index = Number.isFinite(startIndex) ? startIndex : 0;
  state.dragOffset = 0;
  renderPhotoTrack(slides);
  if (state.yearLabel) state.yearLabel.textContent = year;
  if (!wasOpen) {
    if (window.MintD0Cluster) {
      window.MintD0Cluster.open({ id: "guest-photo", panel: state.overlay });
    } else {
      state.overlay.hidden = false;
      lockPhotoBodyScroll();
    }
    document.addEventListener("keydown", state.onKey);
  } else {
    state.overlay.hidden = false;
  }
  placePhotoOverlay();
  layoutPhotoTrack(false);
  syncPhotoActiveMedia();
  measureActivePhotoZoom();
  if (window.MintWindowStack) {
    window.MintWindowStack.push({
      id: "guest-photo",
      getElement: () => state.overlay,
      getCloseButton: () => state.overlay.querySelector(".photo-overlay__close"),
      onClose: () => closePhotoOverlay(),
    });
  } else {
    const closeBtn = state.overlay.querySelector(".photo-overlay__close");
    if (closeBtn) closeBtn.focus();
  }
}

function closePhotoOverlay() {
  const state = photoState;
  if (!state || !state.overlay || state.overlay.hidden) return;
  if (window.MintWindowStack) window.MintWindowStack.remove("guest-photo");
  resetPhotoZoom();
  pausePhotoOverlayVideos();
  if (state.track) state.track.replaceChildren();
  state.slideEls = [];
  state.slides = [];
  document.removeEventListener("keydown", state.onKey);
  if (window.MintD0Cluster) window.MintD0Cluster.close({ id: "guest-photo" });
  else {
    unlockPhotoBodyScroll();
    state.overlay.hidden = true;
    if (state.backdrop) state.backdrop.hidden = true;
  }
}

async function initPhotoGallery() {
  const rail = document.querySelector("#photo-rail");
  if (!rail) return;

  photoState = {
    rail,
    years: [],
    overlayMedia: [],
  };

  let yearIds = [];
  try {
    yearIds = await listPhotoYears();
  } catch (error) {
    // Không list năm → không card, band cao 0.
    rail.replaceChildren();
    rail.hidden = true;
    return;
  }
  if (!yearIds.length) {
    rail.replaceChildren();
    rail.hidden = true;
    return;
  }

  const loaded = await Promise.all(
    yearIds.map(async (year) => {
      let names;
      try {
        names = await listPhotoYearMedia(year);
      } catch (error) {
        return { year, status: "folder-missing", media: [] };
      }
      if (!names.length) {
        return { year, status: "empty", media: [] };
      }
      const media = names.map((name) => ({ name, missing: false }));
      return { year, status: "media", media };
    })
  );

  photoState.years = loaded;
  rail.hidden = false;
  rail.replaceChildren();
  photoState.years.forEach((entry) => {
    const openable = isPhotoOpenable(entry);
    const card = document.createElement(openable ? "button" : "div");
    if (openable) card.type = "button";
    card.className = openable ? "photo-card" : "photo-card photo-card--inert";
    card.dataset.year = entry.year;
    card.dataset.status = entry.status;
    if (openable) {
      card.setAttribute("aria-label", `Xem ảnh hoạt động ${entry.year}`);
    } else {
      card.setAttribute("role", "group");
      card.setAttribute(
        "aria-label",
        entry.status === "empty" ? `Năm ${entry.year} empty` : `Năm ${entry.year} folder not found`
      );
    }
    const label = document.createElement("span");
    label.className = "photo-card__year";
    label.textContent = entry.year;
    const grid = document.createElement("div");
    grid.className = "photo-card__grid";
    card.append(label, grid);
    rail.append(card);
    entry.card = card;
    paintPhotoCard(entry);
  });
  /* Lần đầu có thể clientWidth=0 — vẽ lại sau layout để số cột đúng bề rộng. */
  window.requestAnimationFrame(() => refreshPhotoCards());

  /* Không đóng overlay ảnh từ header — tap header hay mở nhầm popup / cuộn home. */

  if (!photoRailViewportBound) {
    photoRailViewportBound = true;
    window.addEventListener("viewport-refresh", () => {
      if (!photoState || !photoState.years.length) return;
      refreshPhotoCards();
      placePhotoOverlay();
    });
  }
}

initPhotoGallery();

/** Admin gọi sau Lưu/Xóa: tải lại đúng band, không F5 cả trang. */
window.MintBandReload = {
  schedule() {
    return loadSchedule();
  },
  notices() {
    return loadNoticesFromList(NOTICES_SECTION);
  },
  articles() {
    return loadArticlesFromList(ARTICLES_SECTION);
  },
  intro() {
    return loadIntroSection();
  },
  photos() {
    return initPhotoGallery();
  },
};

function reloadBandsForDraft() {
  const jobs = ["schedule", "notices", "articles", "intro", "photos"].map((name) =>
    window.MintBandReload[name]().catch(() => {})
  );
  if (window.MintHeroImage && window.MintHeroImage.loadFromCf) jobs.push(window.MintHeroImage.loadFromCf());
  if (window.MintSiteAppearance && window.MintSiteAppearance.loadFromCf) {
    jobs.push(window.MintSiteAppearance.loadFromCf());
  }
  if (window.MintIntroMedia && window.MintIntroMedia.applySaved) jobs.push(window.MintIntroMedia.applySaved());
  return Promise.all(jobs);
}

window.addEventListener("mint-admin-change", () => {
  reloadBandsForDraft();
});
window.addEventListener("mint-draft-ready", () => {
  reloadBandsForDraft();
});
