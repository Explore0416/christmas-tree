// 圣诞树 API v2 —— Cloudflare Pages Functions + D1
// D1 binding: DB（blessings / settings / avatars / visits）

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const COOKIE_NAME = "ct_admin";
const SESSION_DAYS = 7;
const DEFAULT_NAME = "小星的圣诞树";

const enc = new TextEncoder();

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...extraHeaders } });
}
function err(msg, status = 400) { return json({ error: msg }, status); }

async function sha256Hex(str) {
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(str));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function hmacHex(secret, msg) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function randHex(n) {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function cnToday() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

/* ---------- 设置（D1 持久化，首次自动初始化） ---------- */
async function getSettings(env) {
  const db = env.DB;
  const rows = await db.prepare("SELECT key, value FROM settings").all();
  const map = {};
  (rows.results || []).forEach((r) => { map[r.key] = r.value; });
  if (!map.secret) {
    const secret = randHex(24);
    await db.prepare(
      "INSERT INTO settings (key, value) VALUES ('secret', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(secret).run();
    map.secret = secret;
  }
  return {
    name: map.name || DEFAULT_NAME,
    enabled: map.enabled !== "false",
    secret: map.secret,
  };
}

async function saveSetting(env, key, value) {
  await env.DB.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).bind(key, value).run();
}

/* ---------- 管理员会话 ---------- */
function parseCookies(request) {
  const header = request.headers.get("Cookie") || "";
  const out = {};
  header.split(";").forEach((p) => {
    const i = p.indexOf("=");
    if (i > -1) out[p.slice(0, i).trim()] = p.slice(i + 1).trim();
  });
  return out;
}

async function isAdmin(request, settings) {
  const token = parseCookies(request)[COOKIE_NAME];
  if (!token) return false;
  const dot = token.indexOf(".");
  if (dot < 0) return false;
  const exp = parseInt(token.slice(0, dot), 10);
  const sig = token.slice(dot + 1);
  if (!exp || exp < Date.now()) return false;
  const expect = await hmacHex(settings.secret, "admin:" + exp);
  return sig === expect;
}

async function sessionCookie(settings) {
  const exp = Date.now() + SESSION_DAYS * 86400 * 1000;
  const sig = await hmacHex(settings.secret, "admin:" + exp);
  return `${COOKIE_NAME}=${exp}.${sig}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${SESSION_DAYS * 86400}`;
}

/* ---------- 校验 ---------- */
function cleanText(v, max) {
  if (typeof v !== "string") return null;
  const t = v.trim();
  if (!t || t.length > max) return null;
  return t;
}

/* ---------- 主路由 ---------- */
export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  if (!env.DB) return err("D1 not bound", 500);

  try {
    /* ===== 公开接口 ===== */

    if (method === "GET" && path === "/api/config") {
      const s = await getSettings(env);
      return json({ name: s.name, enabled: s.enabled });
    }

    if (method === "POST" && path === "/api/visit") {
      const today = cnToday();
      const stmt = env.DB.prepare(
        "INSERT INTO visits (day, count) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET count = count + 1"
      );
      await env.DB.batch([
        stmt.bind(today),
        stmt.bind("total"),
      ]);
      return json({ ok: true });
    }

    if (method === "GET" && path === "/api/blessings") {
      const settings = await getSettings(env);
      const admin = await isAdmin(request, settings);
      let rows;
      if (admin) {
        rows = await env.DB.prepare("SELECT * FROM blessings ORDER BY ts DESC LIMIT 300").all();
      } else {
        rows = await env.DB.prepare("SELECT * FROM blessings WHERE hidden = 0 ORDER BY ts DESC LIMIT 300").all();
      }
      const items = (rows.results || []).map((r) => ({ ...r, hidden: !!r.hidden }));
      const stat = await env.DB.prepare(
        "SELECT COUNT(*) AS total, COALESCE(SUM(hidden), 0) AS hidden FROM blessings"
      ).first();
      return json({
        items,
        counts: { total: stat.total || 0, hidden: stat.hidden || 0 },
      });
    }

    if (method === "POST" && path === "/api/blessings") {
      const s = await getSettings(env);
      if (!s.enabled) return err("activity_disabled", 403);

      const body = await request.json().catch(() => null);
      if (!body) return err("bad_request");

      const type = ["santa", "bell", "card"].includes(body.type) ? body.type : null;
      const text = cleanText(body.text, 120);
      const nickname = cleanText(body.nickname, 16);
      let avatar = typeof body.avatar === "string" && body.avatar.length <= 24 ? body.avatar : "⛄";
      if (!avatar) avatar = "⛄";
      const question = body.question ? cleanText(body.question, 60) : null;
      const hidden = body.hidden ? 1 : 0;
      if (!type || !text || !nickname) return err("bad_request");

      // 简单防刷：近 3 条完全相同内容
      const recent = await env.DB.prepare(
        "SELECT text, nickname FROM blessings ORDER BY ts DESC LIMIT 3"
      ).all();
      if ((recent.results || []).some((r) => r.text === text && r.nickname === nickname)) {
        return err("duplicate", 429);
      }

      const item = {
        id: "b_" + randHex(8),
        type, text, nickname, avatar, question, hidden,
        ts: Date.now(),
      };
      await env.DB.prepare(
        "INSERT INTO blessings (id, type, text, question, nickname, avatar, hidden, ts) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(item.id, item.type, item.text, item.question, item.nickname, item.avatar, item.hidden, item.ts).run();
      return json({ item: { ...item, hidden: !!item.hidden } });
    }

    /* ===== 头像（D1 去重存储） ===== */

    if (method === "GET" && path === "/api/avatar") {
      const id = url.searchParams.get("id") || "";
      if (!id.startsWith("u_")) return err("bad_request");
      const row = await env.DB.prepare("SELECT mime, data FROM avatars WHERE id = ?").bind(id).first();
      if (!row) return err("not_found", 404);
      const bytes = typeof row.data === "string" ? Uint8Array.from(atob(row.data), (c) => c.charCodeAt(0)) : new Uint8Array(row.data);
      return new Response(bytes, {
        headers: {
          "content-type": row.mime,
          "cache-control": "public, max-age=31536000, immutable",
        },
      });
    }

    if (method === "POST" && path === "/api/avatar") {
      const body = await request.json().catch(() => null);
      const dataUrl = body && typeof body.dataUrl === "string" ? body.dataUrl : "";
      const m = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (!m) return err("bad_request");
      const mime = m[1];
      const bin = atob(m[2]);
      if (bin.length > 40960) return err("too_large", 413);
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      const id = "u_" + [...new Uint8Array(digest)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
      // 内容寻址：相同图片只存一份
      await env.DB.prepare(
        "INSERT INTO avatars (id, mime, data, created) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO NOTHING"
      ).bind(id, mime, bytes, Date.now()).run();
      return json({ id });
    }

    /* ===== 管理接口 ===== */

    if (path.startsWith("/api/admin/")) {
      const settings = await getSettings(env);

      if (method === "POST" && path === "/api/admin/login") {
        const envPwd = env.ADMIN_PASSWORD;
        if (!envPwd) return err("admin_password_not_set", 500);
        const body = await request.json().catch(() => null);
        const hash = body && body.password ? await sha256Hex(body.password) : "";
        const expect = await sha256Hex(envPwd);
        if (hash !== expect) return err("wrong_password", 401);
        return json({ ok: true }, 200, { "Set-Cookie": await sessionCookie(settings) });
      }

      if (method === "POST" && path === "/api/admin/logout") {
        return json({ ok: true }, 200, { "Set-Cookie": `${COOKIE_NAME}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0` });
      }

      if (method === "GET" && path === "/api/admin/me") {
        return json({ admin: await isAdmin(request, settings) });
      }

      const authed = await isAdmin(request, settings);
      if (!authed) return err("unauthorized", 401);

      if (method === "GET" && path === "/api/admin/overview") {
        const items = await env.DB.prepare("SELECT * FROM blessings ORDER BY ts DESC LIMIT 500").all();
        const list = (items.results || []).map((r) => ({ ...r, hidden: !!r.hidden }));
        const today = cnToday();
        const todayRow = await env.DB.prepare("SELECT count FROM visits WHERE day = ?").bind(today).first();
        const totalRow = await env.DB.prepare("SELECT count FROM visits WHERE day = 'total'").first();
        const todayTs0 = Date.parse(today + "T00:00:00+08:00");
        return json({
          settings: { name: settings.name, enabled: settings.enabled },
          stats: {
            visitsTotal: totalRow ? totalRow.count : 0,
            visitsToday: todayRow ? todayRow.count : 0,
            blessTotal: list.length,
            blessToday: list.filter((i) => i.ts >= todayTs0).length,
            hidden: list.filter((i) => i.hidden).length,
          },
          items: list,
        });
      }

      if (method === "PUT" && path === "/api/admin/settings") {
        const body = await request.json().catch(() => null);
        if (!body) return err("bad_request");

        if (body.name !== undefined) {
          const name = cleanText(body.name, 24);
          if (!name) return err("bad_name");
          await saveSetting(env, "name", name);
        }
        if (body.enabled !== undefined) {
          await saveSetting(env, "enabled", body.enabled ? "true" : "false");
        }

        const s2 = await getSettings(env);
        return json({ ok: true, settings: { name: s2.name, enabled: s2.enabled } });
      }

      if (method === "DELETE" && path === "/api/admin/blessing") {
        const id = url.searchParams.get("id");
        if (!id) return err("bad_request");
        await env.DB.prepare("DELETE FROM blessings WHERE id = ?").bind(id).run();
        return json({ ok: true });
      }

      return err("not_found", 404);
    }

    return err("not_found", 404);
  } catch (e) {
    return json({ error: "server_error", detail: String(e && e.message || e) }, 500);
  }
}
