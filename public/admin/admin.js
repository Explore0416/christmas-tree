// 圣诞树管理后台 v3：主管理员（全局）+ 树管理员（单树）
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

const qs = new URLSearchParams(location.search);
const treeSlug = qs.get("t");
const approveToken = qs.get("approve");
const MODE = treeSlug ? "tree" : "main";

async function req(url, opts = {}) {
  const r = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    ...opts,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || r.status);
  return data;
}

let toastTimer;
function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

let allItems = [];
let apps = [];
let trees = [];
let filter = "all";
let curTree = null;

/* ---------- 登录 ---------- */
const LOGIN_URL = MODE === "tree" ? `/api/t/${treeSlug}/admin/login` : "/api/admin/login";

async function tryEnter() {
  try {
    if (MODE === "tree") {
      const r = await req(`/api/t/${treeSlug}/admin/overview`);
      showDash(r);
    } else {
      const r = await req("/api/admin/me");
      if (r.admin) showDash();
      else showLogin();
    }
  } catch (e) { showLogin(); }
}

function showLogin() {
  $("#loginView").style.display = "flex";
  $("#dashView").style.display = "none";
}

function showDash(data) {
  $("#loginView").style.display = "none";
  $("#dashView").style.display = "block";
  loadOverview();
}

$("#loginBtn").addEventListener("click", async () => {
  const pwd = $("#pwd").value;
  if (!pwd) return;
  $("#loginBtn").disabled = true; $("#loginBtn").textContent = "开门中…";
  try {
    await req(LOGIN_URL, { method: "POST", body: JSON.stringify({ password: pwd }) });
    showDash();
  } catch (e) {
    $("#loginErr").textContent = e.message === "wrong_password" ? "密码不对哦 🙈" : "网络出了点小问题";
  }
  $("#loginBtn").disabled = false; $("#loginBtn").textContent = "开门 🔑";
});
$("#pwd").addEventListener("keydown", (e) => { if (e.key === "Enter") $("#loginBtn").click(); });

$("#logoutBtn").addEventListener("click", async () => {
  try { await req(MODE === "tree" ? `/api/t/${treeSlug}/admin/login` : "/api/admin/logout", { method: "POST" }); } catch (e) {}
  location.reload();
});

/* ---------- 数据加载 ---------- */
async function loadOverview() {
  try {
    const r = MODE === "tree" ? await req(`/api/t/${treeSlug}/admin/overview`) : await req("/api/admin/overview");
    renderStats(r);
    if (MODE === "tree") {
      curTree = r.tree;
      renderTreeSettings(r.tree);
      $("#dashTitle").textContent = "🎄 " + (r.tree.title || "我的圣诞树");
    } else {
      if (document.activeElement !== $("#setName")) $("#setName").value = r.settings.name;
      $("#setEnabled").checked = r.settings.enabled;
      apps = r.applications || [];
      trees = r.trees || [];
      renderApps();
      renderTrees();
    }
    allItems = r.items;
    renderList();
  } catch (e) {
    if (e.message === "unauthorized") showLogin();
    else toast("加载失败了，刷新试试 🥲");
  }
}

function renderStats(r) {
  $("#stVisitsToday").textContent = r.stats.visitsToday;
  $("#stVisitsTotal").textContent = r.stats.visitsTotal;
  $("#stBlessToday").textContent = r.stats.blessToday;
  $("#stBlessTotal").textContent = r.stats.blessTotal;
  $("#stHidden").textContent = r.stats.hidden;
}

/* ---------- 申请与树（主管理员） ---------- */
function renderApps() {
  const el = $("#appsList");
  if (!apps.length) {
    el.innerHTML = '<p class="empty">还没有申请 🌙</p>';
    return;
  }
  const STATUS = { pending: "⏳ 待审核", approved: "✅ 已批准", rejected: "🚫 已拒绝" };
  el.innerHTML = apps.map((a) => `
    <div class="app-item" data-token="${esc(a.token)}">
      <div class="app-head"><b>${esc(a.name)}</b><span class="st">${STATUS[a.status] || a.status}</span></div>
      <div class="app-line">📮 ${esc(a.contact)}</div>
      <div class="app-reason">${esc(a.reason)}</div>
      ${a.status === "approved" && a.slug ? `<div class="app-slug">树链接：${location.origin}/t/${esc(a.slug)} · 管理链接：${location.origin}/admin?t=${esc(a.slug)} <button class="copy-btn" data-slug="${esc(a.slug)}">复制</button></div>` : ""}
      ${a.status === "pending" ? `<div class="app-actions"><button class="primary sm" data-approve="${esc(a.id)}">批准并创建</button><button class="ghost-btn sm" data-reject="${esc(a.id)}">拒绝</button></div>` : ""}
    </div>
  `).join("");
  if (approveToken) {
    const target = el.querySelector(`.app-item[data-token="${approveToken}"]`);
    if (target) {
      target.classList.add("highlight");
      target.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }
}

function renderTrees() {
  const el = $("#treesList");
  if (!trees.length) {
    el.innerHTML = '<p class="empty">还没有子树 🏝️</p>';
    return;
  }
  el.innerHTML = trees.map((t) => `
    <div class="tree-item" data-slug="${esc(t.slug)}">
      <div class="app-head"><b>${esc(t.title)}</b><span class="st">${t.enabled ? "🟢 开放" : "🔒 关闭"}${t.public ? " · 群岛" : " · 仅链接"}${t.need_password ? " · 🔐" : ""}</span></div>
      <div class="app-line">by ${esc(t.owner)} · <a href="/t/${esc(t.slug)}" target="_blank">/t/${esc(t.slug)}</a> · <a href="/admin?t=${esc(t.slug)}" target="_blank">后台</a></div>
      <div class="app-actions"><button class="del" data-deltree="${esc(t.slug)}">删除这棵树</button></div>
    </div>
  `).join("");
}

$("#appsList").addEventListener("click", async (e) => {
  const ap = e.target.closest("[data-approve]");
  const rj = e.target.closest("[data-reject]");
  const cp = e.target.closest(".copy-btn");
  try {
    if (ap) {
      const r = await req("/api/admin/approve", { method: "POST", body: JSON.stringify({ appId: ap.dataset.approve }) });
      showCreds(r);
      loadOverview();
    } else if (rj) {
      if (!confirm("拒绝这份申请？")) return;
      await req("/api/admin/reject", { method: "POST", body: JSON.stringify({ appId: rj.dataset.reject }) });
      loadOverview();
    } else if (cp) {
      navigator.clipboard.writeText(`${location.origin}/t/${cp.dataset.slug} · 后台：${location.origin}/admin?t=${cp.dataset.slug}`);
      toast("链接已复制 📋");
    }
  } catch (err) {
    toast(err.message === "already_approved" ? "这份申请已经批准过啦" : "操作失败，再试试");
  }
});

function showCreds(r) {
  const overlay = document.createElement("div");
  overlay.style.cssText = "position:fixed;inset:0;z-index:99;display:flex;align-items:center;justify-content:center;background:rgba(9,11,26,0.75);font-family:var(--font)";
  overlay.innerHTML = `
    <div style="background:linear-gradient(170deg,rgba(37,43,82,0.97),rgba(24,28,58,0.97));border:1px solid rgba(255,224,168,0.25);border-radius:24px;padding:28px;max-width:440px;width:92%;color:#fdf3dd">
      <h2 style="color:#f0c36c;margin:0 0 14px;font-size:20px;font-weight:normal">🎉 圣诞树已创建</h2>
      <p style="font-size:13px;color:#c9bfae;line-height:1.7;margin-bottom:14px;">请把下面的链接和密码交给申请人（密码只显示这一次）：</p>
      <div style="background:rgba(255,255,255,0.07);border-radius:12px;padding:12px;margin-bottom:10px;word-break:break-all;">
        <div style="color:#f0c36c;font-size:12px;margin-bottom:4px;">树页面</div>
        ${esc(r.treeLink)}
      </div>
      <div style="background:rgba(255,255,255,0.07);border-radius:12px;padding:12px;margin-bottom:10px;word-break:break-all;">
        <div style="color:#f0c36c;font-size:12px;margin-bottom:4px;">管理后台</div>
        ${esc(r.adminLink)}
      </div>
      <div style="background:rgba(255,255,255,0.07);border-radius:12px;padding:12px;margin-bottom:16px;">
        <div style="color:#f0c36c;font-size:12px;margin-bottom:4px;">管理密码</div>
        <b style="font-size:18px;letter-spacing:.1em;">${esc(r.password)}</b>
      </div>
      <button class="primary" style="width:100%" onclick="this.closest('div[style]').remove()">我知道了</button>
    </div>`;
  document.body.appendChild(overlay);
}

$("#treesList").addEventListener("click", async (e) => {
  const del = e.target.closest("[data-deltree]");
  if (!del) return;
  const slug = del.dataset.deltree;
  if (!confirm(`真的要删除 ${slug} 吗？这棵树上的祝福也会一起删除。`)) return;
  try {
    await req("/api/admin/tree?slug=" + encodeURIComponent(slug), { method: "DELETE" });
    loadOverview();
    toast("已删除");
  } catch (err) { toast("没删掉，再试试"); }
});

/* ---------- 祝福列表 ---------- */
function fmtTime(ts) {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getMonth() + 1}月${d.getDate()}日 ${p(d.getHours())}:${p(d.getMinutes())}`;
}
const TYPE_EMOJI = { santa: "🎅", bell: "🔔", card: "💌" };

function renderList() {
  const list = $("#blessList");
  const items = allItems.filter((i) => filter === "all" || (filter === "hidden" ? i.hidden : !i.hidden));
  if (!items.length) {
    list.innerHTML = '<p class="empty">还没有祝福，快去树下挂一个吧 🎄</p>';
    return;
  }
  list.innerHTML = items.map((i) => `
    <div class="bless-item" data-id="${esc(i.id)}">
      ${avHTML(i.avatar)}
      <div class="bd">
        <div class="meta"><b>${esc(i.nickname)}</b> · ${TYPE_EMOJI[i.type] || ""} ${fmtTime(i.ts)}${i.hidden ? '<span class="tag">🔒 小秘密</span>' : ""}</div>
        <div class="txt">${esc(i.text)}</div>
        ${i.question ? `<div class="q">💭 ${esc(i.question)}</div>` : ""}
      </div>
      <button class="del">删掉</button>
    </div>
  `).join("");
}

function avHTML(a) {
  if (a && a.startsWith("u_")) {
    return `<span class="av" style="overflow:hidden"><img src="/api/avatar?id=${encodeURIComponent(a)}" style="width:100%;height:100%;object-fit:cover" alt=""></span>`;
  }
  return `<span class="av" style="background:${avBg(a)}">${a || "⛄"}</span>`;
}

function esc(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function avBg(a) {
  const map = {
    "🐻":"#f6c9a0","🐰":"#fbdde4","🐱":"#f5d9b5","🦊":"#f9c48f","🐼":"#e3e6ea","🐸":"#cdeab8",
    "🐧":"#cfd8e6","⛄":"#dff0fa","🌟":"#ffe9a8","❄️":"#d8ecff","🎀":"#ffd3e2","🍰":"#ffe0d1"
  };
  return map[a] || "#e3e6ea";
}

$("#blessList").addEventListener("click", async (e) => {
  const del = e.target.closest(".del");
  if (!del) return;
  const id = del.closest(".bless-item").dataset.id;
  if (!confirm("真的要删掉这条祝福吗？")) return;
  const url = MODE === "tree" ? `/api/t/${treeSlug}/admin/blessing?id=` + encodeURIComponent(id) : "/api/admin/blessing?id=" + encodeURIComponent(id);
  try {
    await req(url, { method: "DELETE" });
    allItems = allItems.filter((i) => i.id !== id);
    renderList();
    loadOverview();
    toast("删掉啦");
  } catch (err) { toast("没删掉，再试试"); }
});

$$(".f-chip").forEach((b) => b.addEventListener("click", () => {
  filter = b.dataset.f;
  $$(".f-chip").forEach((x) => x.classList.remove("active"));
  b.classList.add("active");
  renderList();
}));

/* ---------- 设置 ---------- */
function renderTreeSettings(tree) {
  $("#setName").value = tree.title;
  $("#setEnabled").checked = tree.enabled;
  const isTree = MODE === "tree";
  ["rowPublic", "rowNeedPwd", "rowOnlyHang"].forEach((id) => { $("#" + id).style.display = isTree ? "" : "none"; });
  if (isTree) {
    $("#setPublic").checked = tree.public;
    $("#setNeedPwd").checked = tree.needPassword;
    $("#setOnlyHang").value = tree.onlyHangUrl || "";
  }
}

$("#saveSettings").addEventListener("click", async () => {
  const name = $("#setName").value.trim();
  if (!name) { toast("名字不能为空哦"); return; }
  try {
    if (MODE === "tree") {
      const body = {
        title: name,
        enabled: $("#setEnabled").checked,
        public: $("#setPublic").checked,
        needPassword: $("#setNeedPwd").checked,
      };
      const vp = $("#setViewPwd").value.trim();
      if ($("#setNeedPwd").checked && vp) body.viewPassword = vp;
      const oh = $("#setOnlyHang").value.trim();
      body.onlyHangUrl = oh || null;
      const r = await req(`/api/t/${treeSlug}/admin/settings`, { method: "PUT", body: JSON.stringify(body) });
      $("#dashTitle").textContent = "🎄 " + (r.tree && r.tree.title ? r.tree.title : name);
    } else {
      await req("/api/admin/settings", {
        method: "PUT",
        body: JSON.stringify({ name, enabled: $("#setEnabled").checked }),
      });
    }
    toast("保存好啦 ✅");
  } catch (e) { toast("没保存上，再试试"); }
});

$("#setNeedPwd").addEventListener("change", (e) => {
  $("#setViewPwd").style.display = e.target.checked ? "" : "none";
});

/* ---------- 模式标记 ---------- */
tryEnter();
