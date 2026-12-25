/**
 * Admin: xem phiên chat khách (read-only), poll API /api/chat/sessions.
 * Deep link webhook: #contact?chat_session=<id>
 */
(function () {
  const CLUSTER_ID = "admin-chat-monitor";
  const POLL_LIST_MS = 5000;
  const POLL_MSG_MS = 3000;

  let overlayEl = null;
  let listEl = null;
  let msgsEl = null;
  let whoEl = null;
  let selectedId = "";
  let lastMessageId = "";
  let listCollapsed = false;
  let layoutEl = null;
  let listTimer = 0;
  let msgTimer = 0;
  let opening = false;

  function cfg() {
    return window.MINT_ADMIN_CONFIG || {};
  }

  function storageKey() {
    return cfg().storageKey || "mint.admin.github";
  }

  function session() {
    try {
      const raw = sessionStorage.getItem(storageKey());
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || !data.accessToken) return null;
      return data;
    } catch (error) {
      return null;
    }
  }

  function apiBase() {
    return String(cfg().dataApiBase || "https://mint-yoga-coffee.linh-hvd.workers.dev/api").replace(/\/$/, "");
  }

  function admin() {
    return window.MintAdmin || null;
  }

  function bindActivate(el, fn, opts) {
    if (!el || typeof window.bindActivate !== "function") return;
    window.bindActivate(el, fn, opts);
  }

  function formatTime(iso) {
    if (!iso) return "";
    const pure = window.MintAdminPure;
    if (pure && typeof pure.formatVnDate === "function") {
      try {
        return pure.formatVnDate(iso);
      } catch (error) {
        /* fall through */
      }
    }
    try {
      return new Intl.DateTimeFormat("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(iso));
    } catch (error) {
      return String(iso);
    }
  }

  function chatSessionFromLocation() {
    const hash = String(location.hash || "");
    if (!hash.startsWith("#contact")) return "";
    const q = hash.indexOf("?");
    if (q < 0) return "";
    try {
      const params = new URLSearchParams(hash.slice(q + 1));
      return String(params.get("chat_session") || "").trim();
    } catch (error) {
      return "";
    }
  }

  function stripChatSessionFromHash() {
    const id = chatSessionFromLocation();
    if (!id) return;
    try {
      history.replaceState(null, "", "#contact");
    } catch (error) {
      location.hash = "contact";
    }
  }

  async function apiGet(path) {
    const s = session();
    if (!s) return { ok: false, status: 401, data: {} };
    const res = await fetch(apiBase() + path + (path.includes("?") ? "&" : "?") + "t=" + Date.now(), {
      method: "GET",
      headers: { Authorization: "Bearer " + s.accessToken },
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }

  function ensureOverlay() {
    if (overlayEl) return overlayEl;
    const overlay = document.createElement("div");
    overlay.className = "admin-overlay chat-monitor-overlay";
    overlay.hidden = true;
    overlay.setAttribute("data-chat-monitor-overlay", "1");
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Lịch sử chat Mint bot");
    overlay.innerHTML = `
      <button type="button" class="photo-overlay__close" aria-label="Đóng lịch sử chat" data-chat-monitor-close></button>
      <div class="admin-overlay__chrome">
        <div class="admin-overlay__titles">
          <h2 class="admin-overlay__title">Lịch sử chat Mint bot</h2>
          <p class="admin-overlay__who" data-chat-monitor-who></p>
        </div>
      </div>
      <div class="admin-overlay__body chat-monitor__body" data-chat-monitor-body>
        <div class="chat-monitor__layout">
          <div class="chat-monitor__sessions" data-chat-monitor-sessions aria-label="Danh sách phiên"></div>
          <div class="chat-monitor__thread" data-chat-monitor-msgs aria-live="polite" aria-label="Tin nhắn"></div>
        </div>
      </div>
    `;
    document.documentElement.append(overlay);
    overlayEl = overlay;
    listEl = overlay.querySelector("[data-chat-monitor-sessions]");
    layoutEl = overlay.querySelector(".chat-monitor__layout");
    msgsEl = overlay.querySelector("[data-chat-monitor-msgs]");
    whoEl = overlay.querySelector("[data-chat-monitor-who]");
    const closeBtn = overlay.querySelector("[data-chat-monitor-close]");
    bindActivate(closeBtn, (event) => {
      event.preventDefault();
      closeOverlay();
    }, { suppressClickThrough: true });
    return overlay;
  }

  function stopPoll() {
    if (listTimer) window.clearInterval(listTimer);
    if (msgTimer) window.clearInterval(msgTimer);
    listTimer = 0;
    msgTimer = 0;
  }

  function closeOverlay() {
    stopPoll();
    if (overlayEl) overlayEl.hidden = true;
    const a = admin();
    if (a && a.closeAdminCluster) a.closeAdminCluster(CLUSTER_ID);
    const api = window.MintWindowStack;
    if (api && typeof api.remove === "function") api.remove(CLUSTER_ID);
    selectedId = "";
    lastMessageId = "";
    listCollapsed = false;
    opening = false;
    applyListCollapsed();
  }

  function applyListCollapsed() {
    if (!layoutEl && overlayEl) layoutEl = overlayEl.querySelector(".chat-monitor__layout");
    if (layoutEl) layoutEl.classList.toggle("is-list-collapsed", listCollapsed);
  }

  function renderSessionList(sessions) {
    if (!listEl) return;
    listEl.textContent = "";
    if (!Array.isArray(sessions) || !sessions.length) {
      const empty = document.createElement("p");
      empty.className = "admin-overlay__muted";
      empty.textContent = "Chưa có phiên khách.";
      listEl.append(empty);
      return;
    }
    const frag = document.createDocumentFragment();
    sessions.forEach((row) => {
      if (!row || !row.session_id) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chat-monitor__session";
      if (row.session_id === selectedId) btn.classList.add("is-active");
      const bars = document.createElement("span");
      bars.className = "chat-monitor__session-bars";
      bars.setAttribute("aria-hidden", "true");
      bars.innerHTML = "<span></span><span></span><span></span>";
      const title = document.createElement("span");
      title.className = "chat-monitor__session-preview";
      const cardPreview =
        row.last_guest_message_preview || row.first_message_preview || row.session_id;
      title.textContent = cardPreview;
      const meta = document.createElement("span");
      meta.className = "chat-monitor__session-meta";
      meta.textContent = `${formatTime(row.last_guest_message_at || row.updated_at || row.started_at)} · ${row.message_count || 0} tin`;
      const preview = cardPreview;
      btn.setAttribute("aria-label", preview);
      btn.append(bars, title, meta);
      bindActivate(btn, () => {
        const id = row.session_id;
        if (listCollapsed) {
          listCollapsed = false;
          selectedId = id;
          lastMessageId = "";
          applyListCollapsed();
          renderSessionList(sessions);
          void refreshMessages(true);
          return;
        }
        if (selectedId === id) {
          listCollapsed = true;
          applyListCollapsed();
          renderSessionList(sessions);
          return;
        }
        selectedId = id;
        lastMessageId = "";
        renderSessionList(sessions);
        void refreshMessages(true);
      });
      frag.append(btn);
    });
    listEl.append(frag);
  }

  function appendMessageNode(msg) {
    if (!msgsEl || !msg) return;
    const row = document.createElement("div");
    const role = msg.role === "user" ? "user" : "assistant";
    row.className = "chat-monitor__msg chat-monitor__msg--" + role;
    row.dataset.messageId = msg.id || "";
    const time = document.createElement("span");
    time.className = "chat-monitor__msg-time";
    time.textContent = formatTime(msg.at);
    const text = document.createElement("p");
    text.className = "chat-monitor__msg-text";
    text.textContent = String(msg.text || "");
    row.append(time, text);
    msgsEl.append(row);
    if (msg.id) lastMessageId = msg.id;
  }

  function renderMessages(messages, replace) {
    if (!msgsEl) return;
    if (!selectedId) {
      msgsEl.textContent = "";
      const hint = document.createElement("p");
      hint.className = "admin-overlay__muted";
      hint.textContent = "Chọn một phiên bên trái.";
      msgsEl.append(hint);
      return;
    }
    if (replace) {
      msgsEl.textContent = "";
      lastMessageId = "";
    }
    if (!Array.isArray(messages) || !messages.length) {
      if (replace) {
        const hint = document.createElement("p");
        hint.className = "admin-overlay__muted";
        hint.textContent = "Chưa có tin trong phiên này.";
        msgsEl.append(hint);
      }
      return;
    }
    messages.forEach((msg) => appendMessageNode(msg));
    msgsEl.scrollTop = msgsEl.scrollHeight;
  }

  async function refreshSessions() {
    const res = await apiGet("/chat/sessions");
    if (!res.ok) {
      if (listEl) {
        listEl.textContent = "";
        const err = document.createElement("p");
        err.className = "admin-overlay__muted is-error";
        err.textContent =
          res.status === 401 ? "Cần đăng nhập admin." : "Không tải được danh sách phiên.";
        listEl.append(err);
      }
      return [];
    }
    const sessions = (res.data && res.data.sessions) || [];
    renderSessionList(sessions);
    if (selectedId && !sessions.some((r) => r && r.session_id === selectedId)) {
      selectedId = "";
      lastMessageId = "";
      renderMessages([], true);
    } else if (!selectedId && sessions.length && opening) {
      selectedId = sessions[0].session_id;
      renderSessionList(sessions);
      await refreshMessages(true);
    }
    return sessions;
  }

  async function refreshMessages(full) {
    if (!selectedId) return;
    const after = full ? "" : lastMessageId;
    const path = `/chat/sessions/${encodeURIComponent(selectedId)}/messages?after=${encodeURIComponent(after)}`;
    const res = await apiGet(path);
    if (!res.ok) {
      if (full && msgsEl) {
        msgsEl.textContent = "";
        const err = document.createElement("p");
        err.className = "admin-overlay__muted is-error";
        err.textContent = res.status === 404 ? "Không tìm thấy phiên." : "Không tải được tin nhắn.";
        msgsEl.append(err);
      }
      return;
    }
    const messages = (res.data && res.data.messages) || [];
    if (full) renderMessages(messages, true);
    else if (messages.length) renderMessages(messages, false);
  }

  function startPoll() {
    stopPoll();
    listTimer = window.setInterval(() => {
      void refreshSessions();
    }, POLL_LIST_MS);
    msgTimer = window.setInterval(() => {
      void refreshMessages(false);
    }, POLL_MSG_MS);
  }

  async function openOverlay(selectSessionId) {
    const s = session();
    if (!s) return;
    if (opening && overlayEl && !overlayEl.hidden) {
      if (selectSessionId) {
        selectedId = selectSessionId;
        lastMessageId = "";
        await refreshSessions();
        await refreshMessages(true);
      }
      return;
    }
    opening = true;
    listCollapsed = false;
    const overlay = ensureOverlay();
    applyListCollapsed();
    if (whoEl) whoEl.textContent = s.login ? "@" + s.login : "";
    const a = admin();
    if (a && a.openAdminCluster) a.openAdminCluster(CLUSTER_ID, "[data-chat-monitor-overlay]");
    overlay.hidden = false;
    if (a && a.placeAdminShell) a.placeAdminShell();
    if (a && a.pushAdminWindow) {
      a.pushAdminWindow(CLUSTER_ID, "[data-chat-monitor-overlay]", "[data-chat-monitor-close]", {
        onClose: () => closeOverlay(),
      });
    }
    if (selectSessionId) selectedId = selectSessionId;
    else lastMessageId = "";
    msgsEl.textContent = "";
    const loading = document.createElement("p");
    loading.className = "admin-overlay__muted";
    loading.textContent = "Đang tải…";
    msgsEl.append(loading);
    await refreshSessions();
    if (selectedId) await refreshMessages(true);
    startPoll();
    stripChatSessionFromHash();
  }

  function applyMenu() {
    const item = document.querySelector("[data-chat-monitor-item]");
    if (!item) return;
    item.hidden = !session();
  }

  function onMenuActivate(event) {
    event.preventDefault();
    void openOverlay("");
  }

  function maybeOpenFromHash() {
    const id = chatSessionFromLocation();
    if (!id || !session()) return;
    void openOverlay(id);
  }

  function init() {
    applyMenu();
    const link = document.querySelector("[data-chat-monitor-open]");
    if (link) bindActivate(link, onMenuActivate, { suppressClickThrough: true });
    window.addEventListener("mint-admin-change", () => {
      applyMenu();
      if (!session() && overlayEl && !overlayEl.hidden) closeOverlay();
    });
    maybeOpenFromHash();
    window.addEventListener("hashchange", maybeOpenFromHash);
  }

  window.MintChatAdmin = {
    open: (id) => openOverlay(id || ""),
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();