(() => {
  const cfg = () => window.MINT_ADMIN_CONFIG || {};

  function storageKey() {
    return cfg().storageKey || "mint.admin.github";
  }

  function readSession() {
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

  function writeSession(data) {
    sessionStorage.setItem(storageKey(), JSON.stringify(data));
  }

  function clearSession() {
    sessionStorage.removeItem(storageKey());
    sessionStorage.removeItem(`${storageKey()}.oauth_state`);
  }

  function setStatus(text, isError) {
    const el = document.querySelector("[data-admin-status]");
    if (!el) return;
    el.textContent = text || "";
    el.hidden = !text;
    el.classList.toggle("is-error", Boolean(isError));
  }

  function updateChrome(session) {
    const root = document.querySelector("[data-admin-bar]");
    if (!root) return;
    const loggedIn = Boolean(session && session.accessToken);
    const canWrite = Boolean(session && session.canWrite);
    root.dataset.state = loggedIn ? (canWrite ? "admin" : "readonly") : "guest";
    const loginBtn = root.querySelector("[data-admin-login]");
    const logoutBtn = root.querySelector("[data-admin-logout]");
    const manageBtn = root.querySelector("[data-admin-manage]");
    const who = root.querySelector("[data-admin-who]");
    if (loginBtn) loginBtn.hidden = loggedIn;
    if (logoutBtn) logoutBtn.hidden = !loggedIn;
    if (manageBtn) {
      manageBtn.hidden = !canWrite;
      manageBtn.disabled = !canWrite;
    }
    if (who) {
      if (loggedIn) {
        who.hidden = false;
        who.textContent = canWrite
          ? `Admin · ${session.login || "GitHub"}`
          : `Đã vào · ${session.login || "GitHub"} (không có quyền ghi)`;
      } else {
        who.hidden = true;
        who.textContent = "";
      }
    }
  }

  async function githubJson(path, token) {
    const res = await fetch(`https://api.github.com${path}`, {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
      },
    });
    if (!res.ok) {
      const err = new Error(`github_${res.status}`);
      err.status = res.status;
      throw err;
    }
    return res.json();
  }

  async function refreshPermissions(session) {
    if (!session || !session.accessToken) return null;
    const { owner, repo } = cfg();
    const user = await githubJson("/user", session.accessToken);
    let canWrite = false;
    try {
      const perm = await githubJson(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/collaborators/${encodeURIComponent(
          user.login
        )}/permission`,
        session.accessToken
      );
      const level = String(perm.permission || "").toLowerCase();
      canWrite = level === "admin" || level === "write" || level === "maintain";
    } catch (error) {
      // Public repo: owner thường OK; fallback kiểm tra login === owner
      canWrite = String(user.login || "").toLowerCase() === String(owner || "").toLowerCase();
    }
    const next = {
      accessToken: session.accessToken,
      login: user.login,
      avatar: user.avatar_url || "",
      canWrite,
      checkedAt: Date.now(),
    };
    writeSession(next);
    return next;
  }

  function beginLogin() {
    const { clientId, redirectUri, scope, exchangeUrl } = cfg();
    if (!clientId || !redirectUri) {
      setStatus("Thiếu cấu hình OAuth (clientId / redirectUri).", true);
      return;
    }
    if (!exchangeUrl) {
      setStatus(
        "Chưa có exchangeUrl — deploy Worker rồi điền URL /exchange vào js/admin-config.js.",
        true
      );
      return;
    }
    const state =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `s${Date.now()}${Math.random().toString(16).slice(2)}`;
    sessionStorage.setItem(`${storageKey()}.oauth_state`, state);
    const url = new URL("https://github.com/login/oauth/authorize");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("scope", scope || "public_repo");
    url.searchParams.set("state", state);
    window.location.assign(url.toString());
  }

  function logout() {
    clearSession();
    updateChrome(null);
    setStatus("Đã đăng xuất.");
    window.dispatchEvent(new CustomEvent("mint-admin-change", { detail: null }));
  }

  function onManage() {
    const session = readSession();
    if (!session || !session.canWrite) return;
    setStatus("Chế độ quản lý ảnh — bước drop/xóa sẽ làm tiếp.");
    window.dispatchEvent(new CustomEvent("mint-admin-manage", { detail: session }));
  }

  async function initBar() {
    const mount = document.querySelector("#activity-admin");
    if (!mount) return;

    mount.innerHTML = `
      <div class="activity-admin" data-admin-bar data-state="guest">
        <p class="activity-admin__who" data-admin-who hidden></p>
        <div class="activity-admin__actions">
          <button type="button" class="activity-admin__btn" data-admin-login>Đăng nhập GitHub</button>
          <button type="button" class="activity-admin__btn activity-admin__btn--primary" data-admin-manage hidden>Quản lý ảnh</button>
          <button type="button" class="activity-admin__btn activity-admin__btn--ghost" data-admin-logout hidden>Đăng xuất</button>
        </div>
        <p class="activity-admin__status" data-admin-status hidden></p>
      </div>
    `;

    mount.querySelector("[data-admin-login]").addEventListener("click", beginLogin);
    mount.querySelector("[data-admin-logout]").addEventListener("click", logout);
    mount.querySelector("[data-admin-manage]").addEventListener("click", onManage);

    let session = readSession();
    if (session) {
      try {
        session = await refreshPermissions(session);
        setStatus("");
      } catch (error) {
        clearSession();
        session = null;
        setStatus("Phiên hết hạn — đăng nhập lại.", true);
      }
    }
    updateChrome(session);
    window.dispatchEvent(new CustomEvent("mint-admin-change", { detail: session }));
  }

  window.MintAdmin = {
    getSession: readSession,
    clearSession,
    refreshPermissions,
    beginLogin,
    logout,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initBar);
  } else {
    initBar();
  }
})();
