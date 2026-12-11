// 轻量 API 客户端：所有请求失败时优雅降级 + 超时保护

async function req(url, opts = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  try {
    const r = await fetch(url, {
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      signal: ctrl.signal,
      ...opts,
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || r.status);
    return data;
  } catch (e) {
    return { ok: false, error: e.name === "AbortError" ? "timeout" : (e.message || "network") };
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  get: (url) => req(url),
  post: (url, body) => req(url, { method: "POST", body: JSON.stringify(body) }),
  config: () => req("/api/config"),
  visit: () => req("/api/visit", { method: "POST" }),
  islands: () => req("/api/islands"),
  blessings: () => req("/api/blessings"),
  createBlessing: (body) => req("/api/blessings", { method: "POST", body: JSON.stringify(body) }),
  uploadAvatar: (dataUrl) => req("/api/avatar", { method: "POST", body: JSON.stringify({ dataUrl }) }),
  apply: (body) => req("/api/apply", { method: "POST", body: JSON.stringify(body) }),
  // admin
  login: (password) => req("/api/admin/login", { method: "POST", body: JSON.stringify({ password }) }),
  logout: () => req("/api/admin/logout", { method: "POST" }),
  me: () => req("/api/admin/me"),
  overview: () => req("/api/admin/overview"),
  saveSettings: (body) => req("/api/admin/settings", { method: "PUT", body: JSON.stringify(body) }),
  deleteBlessing: (id) => req("/api/admin/blessing?id=" + encodeURIComponent(id), { method: "DELETE" }),
  approve: (appId) => req("/api/admin/approve", { method: "POST", body: JSON.stringify({ appId }) }),
  reject: (appId) => req("/api/admin/reject", { method: "POST", body: JSON.stringify({ appId }) }),
  deleteTree: (slug) => req("/api/admin/tree?slug=" + encodeURIComponent(slug), { method: "DELETE" }),
  // tree-scoped
  treeConfig: (slug) => req(`/api/t/${slug}/config`),
  treeVerify: (slug, password) => req(`/api/t/${slug}/verify`, { method: "POST", body: JSON.stringify({ password }) }),
  treeLogin: (slug, password) => req(`/api/t/${slug}/admin/login`, { method: "POST", body: JSON.stringify({ password }) }),
  treeOverview: (slug) => req(`/api/t/${slug}/admin/overview`),
  treeSaveSettings: (slug, body) => req(`/api/t/${slug}/admin/settings`, { method: "PUT", body: JSON.stringify(body) }),
  treeDeleteBlessing: (slug, id) => req(`/api/t/${slug}/admin/blessing?id=` + encodeURIComponent(id), { method: "DELETE" }),
};
