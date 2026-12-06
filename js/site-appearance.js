/**
 * Giao diện hero + header: logo / menu / slogan (KV `site/appearance.json`).
 */
(function () {
  const DEFAULTS = { logo: "white", nav: "white", slogan: "white" };

  const TEXT_COLORS = ["white", "black", "mint"];

  function colorOf(value, fallback) {
    return TEXT_COLORS.includes(value) ? value : fallback;
  }

  function normalize(raw) {
    const o = raw && typeof raw === "object" ? raw : {};
    return {
      logo: colorOf(o.logo, DEFAULTS.logo),
      nav: colorOf(o.nav, DEFAULTS.nav),
      slogan: colorOf(o.slogan, DEFAULTS.slogan),
    };
  }

  function apply(appearance) {
    const a = normalize(appearance);
    const root = document.documentElement;
    root.dataset.siteLogo = a.logo;
    root.dataset.siteNav = a.nav;
    root.dataset.siteSlogan = a.slogan;
    return a;
  }

  async function loadFromCf() {
    const api = window.MintDataApi;
    if (!api || typeof api.siteAppearance !== "function") {
      return apply(DEFAULTS);
    }
    const data = await api.siteAppearance();
    if (!data) return apply(DEFAULTS);
    return apply(data);
  }

  window.MintSiteAppearance = {
    DEFAULTS,
    normalize,
    apply,
    loadFromCf,
  };
})();