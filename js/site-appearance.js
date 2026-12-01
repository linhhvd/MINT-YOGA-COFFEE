/**
 * Giao diện hero + header: logo / menu / slogan (KV `site/appearance.json`).
 */
(function () {
  const DEFAULTS = { logo: "white", nav: "white", slogan: "white" };

  function normalize(raw) {
    const o = raw && typeof raw === "object" ? raw : {};
    const logo = ["white", "mint", "black"].includes(o.logo) ? o.logo : DEFAULTS.logo;
    const nav = ["white", "black", "mint"].includes(o.nav) ? o.nav : DEFAULTS.nav;
    const slogan = ["mint", "black", "white"].includes(o.slogan) ? o.slogan : DEFAULTS.slogan;
    return { logo, nav, slogan };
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