/**
 * Đọc data từ Worker KV/R2; lỗi / 404 → null (caller báo lỗi — không fallback git/`data/`).
 */
(function () {
  const cfg = () => window.MINT_ADMIN_CONFIG || window.MINT_DATA_CONFIG || {};

  function apiBase() {
    const raw = String(
      cfg().dataApiBase || "https://mint-yoga-coffee.linh-hvd.workers.dev/api"
    ).replace(/\/$/, "");
    return raw || "";
  }

  async function getText(path) {
    const base = apiBase();
    if (!base) return null;
    try {
      const res = await fetch(`${base}${path.startsWith("/") ? path : `/${path}`}?t=${Date.now()}`, {
        method: "GET",
        cache: "no-store",
      });
      if (!res.ok) return null;
      return await res.text();
    } catch (error) {
      return null;
    }
  }

  async function getJson(path) {
    const text = await getText(path);
    if (text == null || text === "") return null;
    try {
      return JSON.parse(text);
    } catch (error) {
      return null;
    }
  }

  function mediaPhotoUrl(year, name) {
    const base = apiBase();
    if (!base) return "";
    return `${base}/media/photo/${encodeURIComponent(year)}/${encodeURIComponent(name)}`;
  }

  function mediaIntroUrl(name) {
    const base = apiBase();
    if (!base) return "";
    return `${base}/media/intro/${encodeURIComponent(name)}`;
  }

  function mediaHeroUrl(slot) {
    const base = apiBase();
    if (!base) return "";
    if (slot === "landscape" || slot === "portrait") return `${base}/media/hero/${slot}`;
    return `${base}/media/hero`;
  }

  function mediaEssayUrl(essayId, name) {
    const base = apiBase();
    if (!base) return "";
    return `${base}/media/essay/${encodeURIComponent(essayId)}/${encodeURIComponent(name)}`;
  }

  function siteAppearanceUrl() {
    const base = apiBase();
    if (!base) return "";
    return `${base}/site/appearance`;
  }

  window.MintDataApi = {
    apiBase,
    getText,
    getJson,
    mediaPhotoUrl,
    mediaIntroUrl,
    mediaHeroUrl,
    mediaEssayUrl,
    siteAppearance: () => getJson("/site/appearance"),
    siteAppearanceUrl,
    essaysIndex: () => getText("/essays/index"),
    essayMeta: (id) => getText(`/essays/${encodeURIComponent(id)}/meta`),
    news: () => getText("/news"),
    schedule: () => getText("/schedule"),
    botPrompt: () => getText("/bot/prompt"),
    botModel: () => getText("/bot/model"),
    botModel2: () => getText("/bot/model2"),
    introActive: () => getText("/intro/active"),
    introAbout: () => getText("/intro/about"),
    introMessage: () => getText("/intro/message"),
    introMedia: () => getJson("/intro/media"),
    photoYears: () => getText("/photo/years"),
    photoYearList: (year) => getText(`/photo/${year}/list`),
    photoYearMeta: (year) => getJson(`/photo/${year}/meta`),
  };
})();
