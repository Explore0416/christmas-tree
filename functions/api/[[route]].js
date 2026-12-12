// 圣诞树 API v3 —— Cloudflare Pages Functions + D1 + CF Secrets
// Secrets: ADMIN_PASSWORD（主管理员）、RESEND_API_KEY（申请通知邮件）
// D1: blessings / settings / avatars / visits / applications / trees

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const COOKIE_NAME = "ct_admin";
const TREE_COOKIE = "ct_tree";
const SESSION_DAYS = 7;
const DEFAULT_NAME = "小星的圣诞树";
const NOTIFY_TO = "helper@lightning-team.top";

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
function randPassword(n = 8) {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return [...a].map((b) => chars[b % chars.length]).join("");
}
function cnToday() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

/* ---------- 设置 ---------- */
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

/* ---------- 会话 ---------- */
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

/* 子树管理员会话：cookie = exp.hmac(secret, "tree:"+slug+":"+exp) */
async function isTreeAdmin(request, slug, settings) {
  const token = parseCookies(request)[`${TREE_COOKIE}_${slug}`];
  if (!token) return false;
  const dot = token.indexOf(".");
  if (dot < 0) return false;
  const exp = parseInt(token.slice(0, dot), 10);
  const sig = token.slice(dot + 1);
  if (!exp || exp < Date.now()) return false;
  const expect = await hmacHex(settings.secret, "tree:" + slug + ":" + exp);
  return sig === expect;
}

async function treeSessionCookie(slug, settings) {
  const exp = Date.now() + SESSION_DAYS * 86400 * 1000;
  const sig = await hmacHex(settings.secret, "tree:" + slug + ":" + exp);
  return `${TREE_COOKIE}_${slug}=${exp}.${sig}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${SESSION_DAYS * 86400}`;
}

/* ---------- 校验 ---------- */
function cleanText(v, max) {
  if (typeof v !== "string") return null;
  const t = v.trim();
  if (!t || t.length > max) return null;
  return t;
}

/* ---------- Resend 邮件 ---------- */
async function sendApplyNotify(env, app, origin) {
  const key = env.RESEND_API_KEY;
  if (!key) return { skipped: true };
  const link = `${origin}/admin?approve=${app.token}`;
  const html = `
  <div style="font-family:'PingFang SC','Microsoft YaHei',sans-serif;max-width:560px;margin:0 auto;background:#12162e;color:#fdf3dd;border-radius:16px;padding:28px;">
    <h2 style="color:#f0c36c;margin:0 0 16px;">🎄 收到一份圣诞树申请</h2>
    <p><b>申请人：</b>${app.name}</p>
    <p><b>联系方式：</b>${app.contact}</p>
    <p><b>理由：</b></p>
    <p style="background:rgba(255,255,255,0.08);padding:12px 14px;border-radius:10px;line-height:1.7;">${app.reason}</p>
    <p style="margin-top:22px;">
      <a href="${link}" style="display:inline-block;background:linear-gradient(160deg,#ef6a55,#d8453f);color:#fff8ec;padding:12px 26px;border-radius:999px;text-decoration:none;font-weight:bold;">打开管理后台审核（需登录）</a>
    </p>
    <p style="color:#c9bfae;font-size:12px;margin-top:20px;">也可以直接访问：${link}</p>
  </div>`;
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "Christmas Tree <christmas-tree@lightning-team.top>",
        to: [NOTIFY_TO],
        subject: "🎄 新的圣诞树申请：" + app.name,
        html,
      }),
    });
    return { ok: r.ok, status: r.status };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

/* ---------- 树工具 ---------- */
async function getTree(env, slug) {
  return env.DB.prepare("SELECT * FROM trees WHERE slug = ?").bind(slug).first();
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
      await env.DB.batch([stmt.bind(today), stmt.bind("total")]);
      return json({ ok: true });
    }

    /* 群岛：公开的子树（3D 场景取前 8 棵，地图展示全部） */
    if (method === "GET" && path === "/api/islands") {
      const rows = await env.DB.prepare(
        `SELECT t.slug, t.title, t.owner, t.need_password,
                (SELECT COUNT(*) FROM blessings b WHERE b.tree_slug = t.slug AND b.hidden = 0) AS blessings
           FROM trees t
          WHERE t.public = 1 AND t.enabled = 1
          ORDER BY t.created DESC LIMIT 60`
      ).all();
      const islands = (rows.results || []).map((r) => ({
        slug: r.slug,
        title: r.title,
        owner: r.owner,
        needPassword: !!r.need_password,
        blessings: r.blessings || 0,
      }));
      return json({ islands });
    }

    /* 申请一棵圣诞树 */
    if (method === "POST" && path === "/api/apply") {
      const body = await request.json().catch(() => null);
      const name = cleanText(body && body.name, 20);
      const contact = cleanText(body && body.contact, 60);
      const reason = cleanText(body && body.reason, 300);
      if (!name || !contact || !reason) return err("bad_request");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact) && !/^[0-9+\-\s]{6,20}$/.test(contact)) {
        return err("bad_contact");
      }
      const recent = await env.DB.prepare(
        "SELECT contact FROM applications WHERE created > ? ORDER BY created DESC LIMIT 6"
      ).bind(Date.now() - 3600 * 1000).all();
      if ((recent.results || []).filter((r) => r.contact === contact).length >= 2) {
        return err("too_many", 429);
      }
      const app = {
        id: "ap_" + randHex(8),
        name, contact, reason,
        token: randHex(16),
        created: Date.now(),
      };
      await env.DB.prepare(
        "INSERT INTO applications (id, name, contact, reason, token, status, created) VALUES (?, ?, ?, ?, ?, 'pending', ?)"
      ).bind(app.id, app.name, app.contact, app.reason, app.token, app.created).run();
      const mail = await sendApplyNotify(env, app, url.origin);
      return json({ ok: true, mailed: !!mail.ok });
    }

    if (method === "GET" && path === "/api/blessings") {
      const settings = await getSettings(env);
      const admin = await isAdmin(request, settings);
      let rows;
      if (admin) {
        rows = await env.DB.prepare("SELECT * FROM blessings WHERE tree_slug = '' ORDER BY ts DESC LIMIT 300").all();
      } else {
        rows = await env.DB.prepare("SELECT * FROM blessings WHERE tree_slug = '' AND hidden = 0 ORDER BY ts DESC LIMIT 300").all();
      }
      const items = (rows.results || []).map((r) => ({ ...r, hidden: !!r.hidden }));
      const stat = await env.DB.prepare(
        "SELECT COUNT(*) AS total, COALESCE(SUM(hidden), 0) AS hidden FROM blessings WHERE tree_slug = ''"
      ).first();
      return json({ items, counts: { total: stat.total || 0, hidden: stat.hidden || 0 } });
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
      // 防连点：同一个人 60 秒内重复挂同一句话才拦，过后可以再挂
      const recent = await env.DB.prepare(
        "SELECT text, nickname FROM blessings WHERE tree_slug = '' AND ts > ? ORDER BY ts DESC LIMIT 5"
      ).bind(Date.now() - 60 * 1000).all();
      if ((recent.results || []).some((r) => r.text === text && r.nickname === nickname)) {
        return err("duplicate", 429);
      }
      const item = { id: "b_" + randHex(8), type, text, nickname, avatar, question, hidden, ts: Date.now() };
      await env.DB.prepare(
        "INSERT INTO blessings (id, type, text, question, nickname, avatar, hidden, ts, tree_slug) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '')"
      ).bind(item.id, item.type, item.text, item.question, item.nickname, item.avatar, item.hidden, item.ts).run();
      return json({ item: { ...item, hidden: !!item.hidden } });
    }

    /* ===== 头像（D1 去重存储，全树共享） ===== */
    if (method === "GET" && path === "/api/avatar") {
      const id = url.searchParams.get("id") || "";
      if (!id.startsWith("u_")) return err("bad_request");
      const row = await env.DB.prepare("SELECT mime, data FROM avatars WHERE id = ?").bind(id).first();
      if (!row) return err("not_found", 404);
      const bytes = typeof row.data === "string" ? Uint8Array.from(atob(row.data), (c) => c.charCodeAt(0)) : new Uint8Array(row.data);
      return new Response(bytes, {
        headers: { "content-type": row.mime, "cache-control": "public, max-age=31536000, immutable" },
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
      await env.DB.prepare(
        "INSERT INTO avatars (id, mime, data, created) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO NOTHING"
      ).bind(id, mime, bytes, Date.now()).run();
      return json({ id });
    }

    /* ===== 树级路由 /api/t/{slug}/* ===== */
    const treeMatch = path.match(/^\/api\/t\/([a-z0-9-]+)(\/.*)?$/);
    if (treeMatch) {
      const slug = treeMatch[1];
      const sub = treeMatch[2] || "";
      const tree = await getTree(env, slug);
      if (!tree) return err("tree_not_found", 404);
      const settings = await getSettings(env);

      /* 公开：树配置 */
      if (method === "GET" && sub === "/config") {
        return json({
          slug, title: tree.title, owner: tree.owner,
          enabled: !!tree.enabled,
          public: !!tree.public,
          needPassword: !!tree.need_password,
          onlyHangUrl: tree.only_hang_url || null,
        });
      }

      /* 公开：该树祝福（管理员可见隐藏项） */
      if (method === "GET" && sub === "/blessings") {
        const admin = (await isTreeAdmin(request, slug, settings)) || (await isAdmin(request, settings));
        let rows;
        if (admin) {
          rows = await env.DB.prepare("SELECT * FROM blessings WHERE tree_slug = ? ORDER BY ts DESC LIMIT 300").bind(slug).all();
        } else {
          rows = await env.DB.prepare("SELECT * FROM blessings WHERE tree_slug = ? AND hidden = 0 ORDER BY ts DESC LIMIT 300").bind(slug).all();
        }
        const items = (rows.results || []).map((r) => ({ ...r, hidden: !!r.hidden }));
        const stat = await env.DB.prepare(
          "SELECT COUNT(*) AS total, COALESCE(SUM(hidden), 0) AS hidden FROM blessings WHERE tree_slug = ?"
        ).bind(slug).first();
        return json({ items, counts: { total: stat.total || 0, hidden: stat.hidden || 0 } });
      }

      /* 公开：挂祝福（树级） */
      if (method === "POST" && sub === "/blessings") {
        if (!tree.enabled) return err("activity_disabled", 403);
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
        // 防连点：同一个人 60 秒内重复挂同一句话才拦，过后可以再挂
        const recent = await env.DB.prepare(
          "SELECT text, nickname FROM blessings WHERE tree_slug = ? AND ts > ? ORDER BY ts DESC LIMIT 5"
        ).bind(slug, Date.now() - 60 * 1000).all();
        if ((recent.results || []).some((r) => r.text === text && r.nickname === nickname)) {
          return err("duplicate", 429);
        }
        const item = { id: "b_" + randHex(8), type, text, nickname, avatar, question, hidden, ts: Date.now() };
        await env.DB.prepare(
          "INSERT INTO blessings (id, type, text, question, nickname, avatar, hidden, ts, tree_slug) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
        ).bind(item.id, item.type, item.text, item.question, item.nickname, item.avatar, item.hidden, item.ts, slug).run();
        return json({ item: { ...item, hidden: !!item.hidden } });
      }

      /* 公开：查看密码验证 */
      if (method === "POST" && sub === "/verify") {
        if (!tree.need_password) return json({ ok: true, noNeed: true });
        const body = await request.json().catch(() => null);
        const hash = body && typeof body.password === "string" ? await sha256Hex(body.password) : "";
        if (hash !== tree.view_password) return err("wrong_password", 401);
        return json({ ok: true });
      }

      /* 树管理员登录 */
      if (method === "POST" && sub === "/admin/login") {
        if (!tree.admin_password_hash) return err("tree_not_found", 404);
        const body = await request.json().catch(() => null);
        const hash = body && body.password ? await sha256Hex(body.password) : "";
        if (hash !== tree.admin_password_hash) return err("wrong_password", 401);
        return json({ ok: true, slug }, 200, { "Set-Cookie": await treeSessionCookie(slug, settings) });
      }

      /* 子管理员接口（需树会话） */
      const authed = await isTreeAdmin(request, slug, settings);
      if (!authed) return err("unauthorized", 401);

      if (method === "GET" && sub === "/admin/overview") {
        const items = await env.DB.prepare(
          "SELECT * FROM blessings WHERE tree_slug = ? ORDER BY ts DESC LIMIT 500"
        ).bind(slug).all();
        const list = (items.results || []).map((r) => ({ ...r, hidden: !!r.hidden }));
        const today = cnToday();
        const todayRow = await env.DB.prepare("SELECT count FROM visits WHERE day = ?").bind(today).first();
        const totalRow = await env.DB.prepare("SELECT count FROM visits WHERE day = 'total'").first();
        const todayTs0 = Date.parse(today + "T00:00:00+08:00");
        return json({
          tree: {
            slug, title: tree.title, owner: tree.owner, enabled: !!tree.enabled,
            public: !!tree.public, needPassword: !!tree.need_password,
            hasViewPassword: !!tree.view_password, onlyHangUrl: tree.only_hang_url || null,
          },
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

      if (method === "PUT" && sub === "/admin/settings") {
        const body = await request.json().catch(() => null);
        if (!body) return err("bad_request");
        const up = async (col, val) => env.DB.prepare(`UPDATE trees SET ${col} = ? WHERE slug = ?`).bind(val, slug).run();
        if (body.title !== undefined) {
          const t = cleanText(body.title, 30);
          if (!t) return err("bad_name");
          await up("title", t);
        }
        if (body.enabled !== undefined) await up("enabled", body.enabled ? 1 : 0);
        if (body.public !== undefined) await up("public", body.public ? 1 : 0);
        if (body.needPassword !== undefined) {
          await up("need_password", body.needPassword ? 1 : 0);
          if (body.needPassword && typeof body.viewPassword === "string" && body.viewPassword.length >= 4) {
            await up("view_password", await sha256Hex(body.viewPassword));
          }
          if (!body.needPassword) await up("view_password", "");
        }
        if (body.onlyHangUrl !== undefined) {
          if (body.onlyHangUrl && !/^https?:\/\/.{4,}/.test(body.onlyHangUrl)) return err("bad_url");
          await up("only_hang_url", body.onlyHangUrl || null);
        }
        const t2 = await getTree(env, slug);
        return json({
          ok: true,
          tree: { slug, title: t2.title, enabled: !!t2.enabled, public: !!t2.public, needPassword: !!t2.need_password, onlyHangUrl: t2.only_hang_url || null },
        });
      }

      if (method === "DELETE" && sub === "/admin/blessing") {
        const id = url.searchParams.get("id");
        if (!id) return err("bad_request");
        await env.DB.prepare("DELETE FROM blessings WHERE id = ? AND tree_slug = ?").bind(id, slug).run();
        return json({ ok: true });
      }

      return err("not_found", 404);
    }

    /* ===== 主管理员接口 ===== */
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
        const items = await env.DB.prepare(
          "SELECT * FROM blessings WHERE tree_slug = '' ORDER BY ts DESC LIMIT 500"
        ).all();
        const list = (items.results || []).map((r) => ({ ...r, hidden: !!r.hidden }));
        const today = cnToday();
        const todayRow = await env.DB.prepare("SELECT count FROM visits WHERE day = ?").bind(today).first();
        const totalRow = await env.DB.prepare("SELECT count FROM visits WHERE day = 'total'").first();
        const todayTs0 = Date.parse(today + "T00:00:00+08:00");
        const apps = await env.DB.prepare("SELECT * FROM applications ORDER BY created DESC LIMIT 100").all();
        const trees = await env.DB.prepare("SELECT slug, owner, title, enabled, public, need_password, created FROM trees ORDER BY created DESC LIMIT 100").all();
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
          applications: (apps.results || []).map((a) => ({ ...a })),
          trees: (trees.results || []).map((t) => ({ ...t, enabled: !!t.enabled, public: !!t.public, need_password: !!t.need_password })),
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
        if (body.enabled !== undefined) await saveSetting(env, "enabled", body.enabled ? "true" : "false");
        const s2 = await getSettings(env);
        return json({ ok: true, settings: { name: s2.name, enabled: s2.enabled } });
      }

      if (method === "DELETE" && path === "/api/admin/blessing") {
        const id = url.searchParams.get("id");
        if (!id) return err("bad_request");
        await env.DB.prepare("DELETE FROM blessings WHERE id = ?").bind(id).run();
        return json({ ok: true });
      }

      /* 批准申请：生成子树账号 */
      if (method === "POST" && path === "/api/admin/approve") {
        const body = await request.json().catch(() => null);
        const appId = body && body.appId;
        if (!appId) return err("bad_request");
        const app = await env.DB.prepare("SELECT * FROM applications WHERE id = ?").bind(appId).first();
        if (!app) return err("not_found", 404);
        if (app.status === "approved") return err("already_approved", 409);
        const slug = "tree-" + randHex(4);
        const password = randPassword(8);
        const title = `${app.name} 的圣诞树`;
        await env.DB.prepare(
          "INSERT INTO trees (slug, owner, contact, title, enabled, public, need_password, view_password, only_hang_url, admin_password_hash, created) VALUES (?, ?, ?, ?, 1, 1, 0, '', '', ?, ?)"
        ).bind(slug, app.name, app.contact, title, await sha256Hex(password), Date.now()).run();
        await env.DB.prepare(
          "UPDATE applications SET status = 'approved', slug = ?, decided = ? WHERE id = ?"
        ).bind(slug, Date.now(), appId).run();
        return json({
          ok: true,
          slug,
          password,
          adminLink: `${url.origin}/admin?t=${slug}`,
          treeLink: `${url.origin}/t/${slug}`,
        });
      }

      /* 拒绝申请 */
      if (method === "POST" && path === "/api/admin/reject") {
        const body = await request.json().catch(() => null);
        const appId = body && body.appId;
        if (!appId) return err("bad_request");
        await env.DB.prepare(
          "UPDATE applications SET status = 'rejected', decided = ? WHERE id = ? AND status = 'pending'"
        ).bind(Date.now(), appId).run();
        return json({ ok: true });
      }

      /* 删除子树（连同其祝福） */
      if (method === "DELETE" && path === "/api/admin/tree") {
        const slug = url.searchParams.get("slug");
        if (!slug) return err("bad_request");
        await env.DB.prepare("DELETE FROM trees WHERE slug = ?").bind(slug).run();
        await env.DB.prepare("DELETE FROM blessings WHERE tree_slug = ?").bind(slug).run();
        return json({ ok: true });
      }

      return err("not_found", 404);
    }

    return err("not_found", 404);
  } catch (e) {
    return json({ error: "server_error", detail: String(e && e.message || e) }, 500);
  }
}
