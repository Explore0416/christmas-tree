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
  config: () => req("/api/config"),
  visit: () => req("/api/visit", { method: "POST" }),
  blessings: () => req("/api/blessings"),
  createBlessing: (body) => req("/api/blessings", { method: "POST", body: JSON.stringify(body) }),
  uploadAvatar: (dataUrl) => req("/api/avatar", { method: "POST", body: JSON.stringify({ dataUrl }) }),
  // admin
  login: (password) => req("/api/admin/login", { method: "POST", body: JSON.stringify({ password }) }),
  logout: () => req("/api/admin/logout", { method: "POST" }),
  me: () => req("/api/admin/me"),
  overview: () => req("/api/admin/overview"),
  saveSettings: (body) => req("/api/admin/settings", { method: "PUT", body: JSON.stringify(body) }),
  deleteBlessing: (id) => req("/api/admin/blessing?id=" + encodeURIComponent(id), { method: "DELETE" }),
};
