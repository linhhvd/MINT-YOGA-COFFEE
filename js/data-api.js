/**
 * Đọc data từ Worker KV/R2; lỗi / 404 → null (caller báo lỗi — không fallback git/`data/`).
 */
(function () {
  const cfg = () => window.MINT_ADMIN_CONFIG || window.MINT_DATA_CONFIG || {};

  const TICKET_KEY = "mint.admin.draftTicket";
  const TICKET_EXP = "mint.admin.draftTicketExp";

  function apiBase() {
    const raw = String(
      cfg().dataApiBase || "https://mint-yoga-coffee.linh-hvd.workers.dev/api"
    ).replace(/\/$/, "");
    return raw || "";
  }

  function sessionToken() {
    try {
      const key = (cfg().storageKey || "mint.admin.github");
      const raw = sessionStorage.getItem(key);
      if (!raw) return "";
      const data = JSON.parse(raw);
      return data && data.accessToken ? String(data.accessToken) : "";
    } catch (error) {
      return "";
    }
  }

  function draftTicket() {
    try {
      const ticket = sessionStorage.getItem(TICKET_KEY) || "";
      const exp = Number(sessionStorage.getItem(TICKET_EXP) || 0);
      if (!ticket || !exp || exp < Date.now()) return "";
      return ticket;
    } catch (error) {
      return "";
    }
  }

  function withTicket(url) {
    const ticket = draftTicket();
    if (!ticket || !url) return url;
    const join = url.includes("?") ? "&" : "?";
    return `${url}${join}ticket=${encodeURIComponent(ticket)}`;
  }

  function authHeaders() {
    const token = sessionToken();
    if (!token) return {};
    return { Authorization: `Bearer ${token}` };
  }

  /** `?t=` khi URL chưa có query. Đã có `?ticket=` thì `&t=` — không được thêm `?` thứ hai. */
  function cacheBust(url) {
    if (!url) return "";
    const join = String(url).includes("?") ? "&" : "?";
    return `${url}${join}t=${Date.now()}`;
  }

  async function getText(path) {
    const base = apiBase();
    if (!base) return null;
    try {
      const headers = {};
      const token = sessionToken();
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`${base}${path.startsWith("/") ? path : `/${path}`}?t=${Date.now()}`, {
        method: "GET",
        cache: "no-store",
        headers,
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

  /**
   * Như getText, nhưng 404 (chưa có dữ liệu) → "" ; lỗi mạng / lỗi máy chủ khác → null.
   * Nhờ vậy caller phân biệt "kho trống" (bình thường sau khi xoá sạch) với "không tải được".
   */
  async function getTextOrEmpty(path) {
    const base = apiBase();
    if (!base) return null;
    try {
      const headers = {};
      const token = sessionToken();
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`${base}${path.startsWith("/") ? path : `/${path}`}?t=${Date.now()}`, {
        method: "GET",
        cache: "no-store",
        headers,
      });
      if (res.status === 404) return "";
      if (!res.ok) return null;
      return await res.text();
    } catch (error) {
      return null;
    }
  }

  function mediaPhotoUrl(year, name) {
    const base = apiBase();
    if (!base) return "";
    return withTicket(`${base}/media/photo/${encodeURIComponent(year)}/${encodeURIComponent(name)}`);
  }

  function mediaIntroUrl(name) {
    const base = apiBase();
    if (!base) return "";
    return withTicket(`${base}/media/intro/${encodeURIComponent(name)}`);
  }

  function mediaHeroUrl(slot) {
    const base = apiBase();
    if (!base) return "";
    if (slot === "landscape" || slot === "portrait") return withTicket(`${base}/media/hero/${slot}`);
    return withTicket(`${base}/media/hero`);
  }

  function mediaEssayUrl(essayId, name) {
    const base = apiBase();
    if (!base) return "";
    return withTicket(`${base}/media/essay/${encodeURIComponent(essayId)}/${encodeURIComponent(name)}`);
  }

  function clearDraftAccess() {
    try {
      sessionStorage.removeItem(TICKET_KEY);
      sessionStorage.removeItem(TICKET_EXP);
    } catch (error) {
      /* ignore */
    }
  }

  async function ensureDraftTicket() {
    const token = sessionToken();
    if (!token) {
      clearDraftAccess();
      return "";
    }
    if (draftTicket()) return draftTicket();
    const base = apiBase();
    if (!base) return "";
    const res = await fetch(`${base}/draft-ticket`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!res.ok) return "";
    const data = await res.json().catch(() => ({}));
    if (!data.ticket) return "";
    const ttlMs = Math.max(60, Number(data.ttl) || 7200) * 1000;
    sessionStorage.setItem(TICKET_KEY, data.ticket);
    sessionStorage.setItem(TICKET_EXP, String(Date.now() + ttlMs - 60000));
    window.dispatchEvent(new CustomEvent("mint-draft-ready"));
    return data.ticket;
  }

  function siteAppearanceUrl() {
    const base = apiBase();
    if (!base) return "";
    return `${base}/site/appearance`;
  }

  window.MintDataApi = {
    apiBase,
    getText,
    getTextOrEmpty,
    getJson,
    mediaPhotoUrl,
    mediaIntroUrl,
    mediaHeroUrl,
    mediaEssayUrl,
    siteAppearance: () => getJson("/site/appearance"),
    siteAppearanceUrl,
    essaysIndex: () => getTextOrEmpty("/essays/index"),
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
    ensureDraftTicket,
    clearDraftAccess,
    draftTicket,
    authHeaders,
    cacheBust,
  };

  ensureDraftTicket().catch(() => {});
})();
