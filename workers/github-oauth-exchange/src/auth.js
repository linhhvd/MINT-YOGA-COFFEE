/**
 * Admin = GitHub user khớp ADMIN_GITHUB_LOGIN (Bearer token từ OAuth hiện có).
 */

export async function requireAdmin(request, env) {
  const header = request.headers.get("Authorization") || "";
  const m = header.match(/^Bearer\s+(\S+)/i);
  if (!m) return { ok: false, status: 401, error: "missing_token" };
  const token = m[1];
  const res = await fetch("https://api.github.com/user", {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "User-Agent": "mint-yoga-coffee-worker",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
  if (!res.ok) return { ok: false, status: 401, error: "invalid_token" };
  const user = await res.json().catch(() => ({}));
  const login = String(user.login || "").toLowerCase();
  const allowed = String(env.ADMIN_GITHUB_LOGIN || "linhhvd").toLowerCase();
  if (!login || login !== allowed) {
    return { ok: false, status: 403, error: "not_admin", login };
  }
  return { ok: true, login, token };
}
