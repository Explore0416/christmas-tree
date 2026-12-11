// 圣诞树管理后台
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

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
  toastTimer = setTimeout(() => el.classList.remove("show"), 2400);
}

let allItems = [];
let filter = "all";

/* ---------- 登录 ---------- */
async function tryEnter() {
  try {
    const r = await req("/api/admin/me");
    if (r.admin) showDash();
    else showLogin();
  } catch (e) { showLogin(); }
}

function showLogin() {
  $("#loginView").style.display = "flex";
  $("#dashView").style.display = "none";
}

function showDash() {
  $("#loginView").style.display = "none";
  $("#dashView").style.display = "block";
  loadOverview();
}

$("#loginBtn").addEventListener("click", async () => {
  const pwd = $("#pwd").value;
  if (!pwd) return;
  $("#loginBtn").disabled = true; $("#loginBtn").textContent = "开门中…";
  try {
    await req("/api/admin/login", { method: "POST", body: JSON.stringify({ password: pwd }) });
    showDash();
  } catch (e) {
    $("#loginErr").textContent = e.message === "wrong_password" ? "密码不对哦 🙈" : "网络出了点小问题";
  }
  $("#loginBtn").disabled = false; $("#loginBtn").textContent = "开门 🔑";
});
$("#pwd").addEventListener("keydown", (e) => { if (e.key === "Enter") $("#loginBtn").click(); });

$("#logoutBtn").addEventListener("click", async () => {
  await req("/api/admin/logout", { method: "POST" });
  showLogin();
});

/* ---------- 数据加载 ---------- */
async function loadOverview() {
  try {
    const r = await req("/api/admin/overview");
    $("#stVisitsToday").textContent = r.stats.visitsToday;
    $("#stVisitsTotal").textContent = r.stats.visitsTotal;
    $("#stBlessToday").textContent = r.stats.blessToday;
    $("#stBlessTotal").textContent = r.stats.blessTotal;
    $("#stHidden").textContent = r.stats.hidden;
    if (document.activeElement !== $("#setName")) $("#setName").value = r.settings.name;
    $("#setEnabled").checked = r.settings.enabled;
    allItems = r.items;
    renderList();
  } catch (e) {
    if (e.message === "unauthorized") showLogin();
    else toast("加载失败了，刷新试试 🥲");
  }
}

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
    <div class="bless-item" data-id="${i.id}">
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
  const item = del.closest(".bless-item");
  const id = item.dataset.id;
  if (!confirm("真的要删掉这条祝福吗？")) return;
  try {
    await req("/api/admin/blessing?id=" + encodeURIComponent(id), { method: "DELETE" });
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

/* ---------- 设置保存 ---------- */
$("#saveSettings").addEventListener("click", async () => {
  const name = $("#setName").value.trim();
  if (!name) { toast("名字不能为空哦"); return; }
  try {
    await req("/api/admin/settings", {
      method: "PUT",
      body: JSON.stringify({ name, enabled: $("#setEnabled").checked }),
    });
    toast("保存好啦 ✅");
  } catch (e) { toast(e.message === "bad_name" ? "名字太长啦" : "没保存上，再试试"); }
});

tryEnter();
