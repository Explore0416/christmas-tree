// 祝福卡片系统 v2：自绘卡通卡面（无 emoji 字体依赖）、球形铃铛、圆形圣诞老人牌、竖版贺卡
import * as THREE from "three";
import { radiusAtY } from "./tree.js";

export const MAX_SLOTS = 42;

/* ---------- 通用画布工具 ---------- */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(ctx, text, maxW, maxChars) {
  const clean = (text || "").trim();
  if (clean.length <= maxChars) return [clean];
  const lines = [];
  let cur = "";
  for (const ch of clean) {
    if (ctx.measureText(cur + ch).width > maxW || cur.length >= maxChars) {
      lines.push(cur); cur = ch;
      if (lines.length >= 2) break;
    } else cur += ch;
  }
  if (lines.length < 2 && cur) lines.push(cur);
  return lines;
}

function drawLockBadge(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "#8a6a3a";
  ctx.strokeStyle = "#8a6a3a";
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, -6, 7, Math.PI, 0); ctx.stroke();
  roundRect(ctx, -10, -6, 20, 16, 4);
  ctx.fill();
  ctx.restore();
}

/* ---------- 卡通圣诞老人头像（纯手绘） ---------- */
export function paintSantaAvatar(ctx, cx, cy, R) {
  ctx.save();
  ctx.translate(cx, cy);
  const u = R / 100;

  ctx.fillStyle = "#fdfaf4";
  for (const [dx, dy, r] of [[-52, 58, 34], [0, 72, 40], [52, 58, 34], [-30, 44, 30], [30, 44, 30]]) {
    ctx.beginPath(); ctx.arc(dx * u, dy * u, r * u, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = "#ffe0c2";
  ctx.beginPath(); ctx.arc(0, 8 * u, 62 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffffff";
  for (const [dx, dy, r] of [[-44, 62, 30], [-14, 74, 34], [16, 74, 34], [44, 62, 30], [-30, 52, 26], [30, 52, 26], [0, 58, 28]]) {
    ctx.beginPath(); ctx.arc(dx * u, dy * u, r * u, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = "rgba(245,150,140,0.55)";
  ctx.beginPath(); ctx.arc(-40 * u, 26 * u, 13 * u, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(40 * u, 26 * u, 13 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#33261c";
  ctx.beginPath(); ctx.arc(-20 * u, -6 * u, 7 * u, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(20 * u, -6 * u, 7 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.arc(-18 * u, -9 * u, 2.4 * u, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(22 * u, -9 * u, 2.4 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f0976c";
  ctx.beginPath(); ctx.arc(0, 16 * u, 12 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  ctx.beginPath(); ctx.arc(-3 * u, 12 * u, 4 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#d8453f";
  ctx.beginPath();
  ctx.moveTo(-66 * u, -34 * u);
  ctx.quadraticCurveTo(-58 * u, -96 * u, 6 * u, -98 * u);
  ctx.quadraticCurveTo(62 * u, -96 * u, 78 * u, -30 * u);
  ctx.quadraticCurveTo(40 * u, -52 * u, -66 * u, -34 * u);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(-70 * u, -30 * u);
  ctx.quadraticCurveTo(0, -54 * u, 82 * u, -26 * u);
  ctx.quadraticCurveTo(60 * u, -14 * u, 0, -20 * u);
  ctx.quadraticCurveTo(-40 * u, -16 * u, -70 * u, -30 * u);
  ctx.fill();
  ctx.beginPath(); ctx.arc(84 * u, -24 * u, 15 * u, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/* ---------- 三种卡面画师（3D 卡片与 UI 预览共用） ---------- */

export function paintSanta(ctx, w, h, item, avatarImg) {
  ctx.clearRect(0, 0, w, h);
  roundRect(ctx, 6, 6, w - 12, h - 12, 44);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#fff8ea"); g.addColorStop(1, "#ffeed6");
  ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 7; ctx.strokeStyle = "#d8453f"; ctx.stroke();

  ctx.save();
  roundRect(ctx, 6, 6, w - 12, 120, 44);
  ctx.clip();
  ctx.fillStyle = "#d8453f";
  ctx.fillRect(6, 6, w - 12, 130);
  ctx.restore();
  ctx.fillStyle = "#d8453f";
  for (let x = 30; x < w - 20; x += 46) {
    ctx.beginPath(); ctx.arc(x, 126, 21, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  for (let x = 30; x < w - 20; x += 46) {
    ctx.beginPath(); ctx.arc(x, 40, 7, 0, Math.PI * 2); ctx.fill();
  }

  const cx = w / 2, cy = h / 2 - 6;
  if (avatarImg) {
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, 132, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(avatarImg, cx - 132, cy - 132, 264, 264);
    ctx.restore();
    ctx.lineWidth = 8; ctx.strokeStyle = "#e2b556";
    ctx.beginPath(); ctx.arc(cx, cy, 132, 0, Math.PI * 2); ctx.stroke();
  } else {
    paintSantaAvatar(ctx, cx, cy, 122);
  }

  ctx.fillStyle = "#7a4a32";
  ctx.textAlign = "center";
  ctx.font = "bold 42px 'ZCOOL KuaiLe','PingFang SC','Microsoft YaHei',sans-serif";
  const lines = wrapText(ctx, item.text, w - 100, 9);
  lines.forEach((ln, i) => ctx.fillText(ln, w / 2, h - 138 + i * 54));

  ctx.fillStyle = "#b0794f";
  ctx.font = "30px 'ZCOOL KuaiLe','PingFang SC',sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(`— ${item.nickname}`, w - 40, h - 36);

  if (item.hidden) drawLockBadge(ctx, w - 46, 52);
}

export function paintGreet(ctx, w, h, item, avatarImg) {
  ctx.clearRect(0, 0, w, h);
  roundRect(ctx, 5, 5, w - 10, h - 10, 40);
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, "#fffdf6"); g.addColorStop(1, "#fff0e2");
  ctx.fillStyle = g; ctx.fill();

  ctx.setLineDash([12, 9]);
  ctx.lineWidth = 5; ctx.strokeStyle = "#d9a86c";
  roundRect(ctx, 20, 20, w - 40, h - 40, 26);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.save();
  ctx.translate(w / 2, 28);
  ctx.rotate(-0.06);
  ctx.fillStyle = "rgba(255,178,200,0.85)";
  ctx.fillRect(-80, -22, 160, 44);
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.fillRect(-80, -8, 160, 6);
  ctx.fillRect(-80, 8, 160, 6);
  ctx.restore();

  // 卡通小圣诞树（自绘）
  const cx = w / 2, cy = h / 2 - 26;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = "#8a5a34";
  ctx.fillRect(-14, 62, 28, 26);
  const greens = ["#2e7d3e", "#37904b", "#41a458"];
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = greens[i];
    const yTop = -70 + i * 34, halfW = 34 + i * 26, yBot = yTop + 52;
    ctx.beginPath();
    ctx.moveTo(0, yTop);
    ctx.lineTo(halfW, yBot);
    for (let x = halfW; x >= -halfW; x -= 18) {
      ctx.quadraticCurveTo(x - 9, yBot + 10, x - 18, yBot);
    }
    ctx.closePath();
    ctx.fill();
  }
  const dots = [["#e85a5a", -26, -18], ["#f2c14e", 24, 4], ["#6aa9e8", -16, 26], ["#e88aab", 30, 40], ["#f2f2f0", -34, 34]];
  dots.forEach(([c, dx, dy]) => {
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.arc(dx, dy, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.beginPath(); ctx.arc(dx - 2.5, dy - 2.5, 3, 0, Math.PI * 2); ctx.fill();
  });
  ctx.fillStyle = "#f2c14e";
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 16 : 7;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r, y = Math.sin(a) * r - 84;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(210,225,255,0.9)";
  for (const [dx, dy, r] of [[-90, -60, 6], [88, -40, 5], [-80, 20, 5], [92, 30, 6], [0, -110, 5]]) {
    ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  if (avatarImg) {
    ctx.save();
    ctx.beginPath(); ctx.arc(w - 92, 108, 46, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(avatarImg, w - 138, 62, 92, 92);
    ctx.restore();
    ctx.lineWidth = 6; ctx.strokeStyle = "#e2b556";
    ctx.beginPath(); ctx.arc(w - 92, 108, 46, 0, Math.PI * 2); ctx.stroke();
  }

  ctx.fillStyle = "#6b4632";
  ctx.textAlign = "center";
  ctx.font = "bold 42px 'ZCOOL KuaiLe','PingFang SC','Microsoft YaHei',sans-serif";
  const lines = wrapText(ctx, item.text, w - 110, 9);
  lines.forEach((ln, i) => ctx.fillText(ln, w / 2, h - 132 + i * 54));

  ctx.fillStyle = "#b0794f";
  ctx.font = "30px 'ZCOOL KuaiLe','PingFang SC',sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(`— ${item.nickname}`, w - 38, h - 34);

  if (item.hidden) drawLockBadge(ctx, w - 44, 54);
}

/* ---------- 挂件版画师：贴树挂饰，头像即挂件（文字在弹窗里看全） ---------- */

/* 圆形圣诞老人头像挂饰：头像铺满圆面，像装饰球一样嵌在枝叶间 */
export function paintSantaBadge(ctx, w, h, item, avatarImg) {
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2 + 6;
  const R = Math.min(w, h) / 2 - 26;

  // 顶部小挂环
  ctx.strokeStyle = "#e2b556"; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.arc(cx, cy - R - 4, 20, 0, Math.PI * 2); ctx.stroke();

  // 头像铺满圆面（用户上传 > 卡通圣诞老人）
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
  if (avatarImg) {
    const s = Math.max((R * 2) / avatarImg.width, (R * 2) / avatarImg.height);
    const dw = avatarImg.width * s, dh = avatarImg.height * s;
    ctx.drawImage(avatarImg, cx - dw / 2, cy - dh / 2, dw, dh);
  } else {
    paintSantaAvatar(ctx, cx, cy - 6, R * 1.04);
  }
  // 底部弧形白胡子雪意
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.beginPath(); ctx.arc(cx, cy + R * 0.62, R * 0.9, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // 描边（红+金双圈）
  ctx.lineWidth = 14; ctx.strokeStyle = "#d8453f";
  ctx.beginPath(); ctx.arc(cx, cy, R + 7, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 5; ctx.strokeStyle = "#e2b556";
  ctx.beginPath(); ctx.arc(cx, cy, R + 18, 0, Math.PI * 2); ctx.stroke();

  // 几颗小雪点
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  for (const [dx, dy, r] of [[-R * 0.8, -R * 0.95, 8], [R * 0.72, -R * 1.05, 6], [R * 0.95, R * 0.55, 6], [-R * 0.98, R * 0.5, 5]]) {
    ctx.beginPath(); ctx.arc(cx + dx, cy + dy, r, 0, Math.PI * 2); ctx.fill();
  }

  if (item && item.hidden) drawLockBadge(ctx, cx + R * 0.72, cy - R * 0.72);
}

/* 竖版贺卡挂件版：小树+头像为主，一行小字，全文进弹窗 */
export function paintGreetBadge(ctx, w, h, item, avatarImg) {
  ctx.clearRect(0, 0, w, h);
  roundRect(ctx, 5, 5, w - 10, h - 10, 40);
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, "#fffdf6"); g.addColorStop(1, "#fff0e2");
  ctx.fillStyle = g; ctx.fill();
  ctx.setLineDash([10, 8]);
  ctx.lineWidth = 5; ctx.strokeStyle = "#d9a86c";
  roundRect(ctx, 18, 18, w - 36, h - 36, 26);
  ctx.stroke();
  ctx.setLineDash([]);

  // 顶部小头像圆框（如有）
  if (avatarImg) {
    ctx.save();
    ctx.beginPath(); ctx.arc(w - 86, 92, 44, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(avatarImg, w - 130, 48, 88, 88);
    ctx.restore();
    ctx.lineWidth = 6; ctx.strokeStyle = "#e2b556";
    ctx.beginPath(); ctx.arc(w - 86, 92, 44, 0, Math.PI * 2); ctx.stroke();
  }

  // 小圣诞树（缩小居中）
  const cx = w / 2, cy = h / 2 - 10;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = "#8a5a34";
  ctx.fillRect(-12, 52, 24, 22);
  const greens = ["#2e7d3e", "#37904b", "#41a458"];
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = greens[i];
    const yTop = -62 + i * 30, halfW = 30 + i * 23, yBot = yTop + 46;
    ctx.beginPath();
    ctx.moveTo(0, yTop);
    ctx.lineTo(halfW, yBot);
    for (let x = halfW; x >= -halfW; x -= 16) {
      ctx.quadraticCurveTo(x - 8, yBot + 9, x - 16, yBot);
    }
    ctx.closePath();
    ctx.fill();
  }
  const dots = [["#e85a5a", -22, -14], ["#f2c14e", 20, 6], ["#6aa9e8", -14, 24], ["#e88aab", 26, 36]];
  dots.forEach(([c, dx, dy]) => {
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.arc(dx, dy, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.beginPath(); ctx.arc(dx - 2, dy - 2, 2.5, 0, Math.PI * 2); ctx.fill();
  });
  ctx.fillStyle = "#f2c14e";
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 14 : 6;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r, y = Math.sin(a) * r - 74;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath(); ctx.fill();
  ctx.restore();

  // 一行小字（祝福前几个字）
  ctx.fillStyle = "#6b4632";
  ctx.textAlign = "center";
  ctx.font = "36px 'ZCOOL KuaiLe','PingFang SC','Microsoft YaHei',sans-serif";
  const brief = (item.text || "").slice(0, 7);
  ctx.fillText(brief + ((item.text || "").length > 7 ? "…" : ""), w / 2, h - 84);
  // 署名
  ctx.fillStyle = "#b0794f";
  ctx.font = "28px 'ZCOOL KuaiLe','PingFang SC',sans-serif";
  ctx.fillText(item.nickname, w / 2, h - 40);

  if (item && item.hidden) drawLockBadge(ctx, w - 44, 52);
}

/* 球形铃铛 UI 预览（画在竖版 tile） */export function paintBellTile(ctx, w, h, item) {
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2 - 2, R = Math.min(w, h) * 0.32;

  ctx.strokeStyle = "#c98a4b"; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(cx, cy - R - 44); ctx.lineTo(cx, cy - R - 12); ctx.stroke();
  ctx.fillStyle = "#e2b556";
  roundRect(ctx, cx - 16, cy - R - 18, 32, 22, 6); ctx.fill();
  ctx.strokeStyle = "#e2b556"; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(cx, cy - R - 26, 11, 0, Math.PI * 2); ctx.stroke();

  const g = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
  g.addColorStop(0, "#f26358");
  g.addColorStop(0.55, "#d0362f");
  g.addColorStop(1, "#a52620");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();

  ctx.strokeStyle = "rgba(120,20,16,0.85)"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.92, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();

  ctx.fillStyle = "#e2b556";
  ctx.beginPath(); ctx.arc(cx, cy + R * 0.9, R * 0.16, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#8a6a2a";
  ctx.beginPath(); ctx.arc(cx, cy + R * 1.08, R * 0.1, 0, Math.PI * 2); ctx.fill();

  ctx.strokeStyle = "rgba(255,255,255,0.95)";
  ctx.lineWidth = 5; ctx.lineCap = "round";
  const sx = cx, sy = cy - R * 0.38, sr = R * 0.32;
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    ctx.beginPath(); ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(a) * sr, sy + Math.sin(a) * sr); ctx.stroke();
    const bx = sx + Math.cos(a) * sr * 0.6, by = sy + Math.sin(a) * sr * 0.6;
    for (const da of [-0.55, 0.55]) {
      ctx.beginPath(); ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(a + da) * sr * 0.26, by + Math.sin(a + da) * sr * 0.26); ctx.stroke();
    }
  }

  if (item && item.hidden) drawLockBadge(ctx, w - 40, 48);
}

/* 球形铃铛 3D 正面雪花贴片 */
export function paintBellDecal(ctx, w, h, item) {
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2 - 10, R = w * 0.30;
  ctx.strokeStyle = "rgba(255,255,255,0.95)";
  ctx.lineWidth = w * 0.035;
  ctx.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    ctx.stroke();
    const bx = cx + Math.cos(a) * R * 0.62, by = cy + Math.sin(a) * R * 0.62;
    for (const da of [-0.5, 0.5]) {
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(a + da) * R * 0.24, by + Math.sin(a + da) * R * 0.24);
      ctx.stroke();
    }
  }
  ctx.beginPath(); ctx.arc(cx, cy, w * 0.05, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.95)"; ctx.fill();
}

/* ---------- 纹理工厂 ---------- */

function makeTex(w, h, painter, item, aniso, avatarImg) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  painter(c.getContext("2d"), w, h, item, avatarImg);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return { tex: t, canvas: c };
}

function plainMat(color) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.05 });
}

/* ---------- 头像异步加载缓存 ---------- */
const avatarCache = new Map();
export function loadAvatarImage(avatarId) {
  if (!avatarId || !avatarId.startsWith("u_")) return Promise.resolve(null);
  if (avatarCache.has(avatarId)) return avatarCache.get(avatarId);
  const p = fetch("/api/avatar?id=" + encodeURIComponent(avatarId))
    .then((r) => { if (!r.ok) throw new Error("avatar load fail"); return r.blob(); })
    .then((b) => new Promise((res, rej) => {
      const url = URL.createObjectURL(b);
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = rej;
      img.src = url;
    }))
    .catch(() => null);
  avatarCache.set(avatarId, p);
  return p;
}

/* ---------- 3D 挂件构建 ---------- */

const CARD_W = 0.3, CARD_H = 0.4, SANTA_R = 0.19, BELL_R = 0.12;

function buildCardMesh(type, item, aniso, avatarImg) {
  const grp = new THREE.Group();
  let hitMesh;
  let repaint = null;

  if (type === "bell") {
    // 球形铃铛（jingle bell）
    const bellGeo = new THREE.SphereGeometry(BELL_R, 26, 20);
    const bellMat = new THREE.MeshPhysicalMaterial({
      color: 0xd0362f, metalness: 0.12, roughness: 0.14,
      clearcoat: 1, clearcoatRoughness: 0.08,
      emissive: 0x4a1210, emissiveIntensity: 0.25,
    });
    const ball = new THREE.Mesh(bellGeo, bellMat);
    const seam = new THREE.Mesh(
      new THREE.TorusGeometry(BELL_R * 0.985, BELL_R * 0.035, 8, 30),
      new THREE.MeshStandardMaterial({ color: 0x8e1d18, roughness: 0.4 })
    );
    seam.rotation.x = Math.PI / 2 - 0.35;
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(BELL_R * 0.34, BELL_R * 0.4, BELL_R * 0.42, 12),
      new THREE.MeshStandardMaterial({ color: 0xe2b556, metalness: 0.9, roughness: 0.25 })
    );
    cap.position.y = BELL_R * 0.96;
    const loop = new THREE.Mesh(
      new THREE.TorusGeometry(BELL_R * 0.16, BELL_R * 0.045, 8, 16),
      new THREE.MeshStandardMaterial({ color: 0xe2b556, metalness: 0.9, roughness: 0.25 })
    );
    loop.position.y = BELL_R * 1.24;
    const hole = new THREE.Mesh(
      new THREE.CylinderGeometry(BELL_R * 0.14, BELL_R * 0.14, BELL_R * 0.12, 10),
      new THREE.MeshStandardMaterial({ color: 0xe2b556, metalness: 0.85, roughness: 0.3 })
    );
    hole.position.y = -BELL_R * 0.94;
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(0.11, 0.11),
      new THREE.MeshBasicMaterial({ map: makeTex(256, 256, paintBellDecal, item, aniso).tex, transparent: true })
    );
    decal.position.set(0, BELL_R * 0.28, BELL_R * 0.94);
    decal.rotation.x = -0.28;
    grp.add(ball, seam, cap, loop, hole, decal);
    hitMesh = ball;
  } else if (type === "santa") {
    // 圆形圣诞老人头像挂饰（贴树）
    const { tex, canvas } = makeTex(512, 512, paintSantaBadge, item, aniso, avatarImg);
    const front = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72, metalness: 0.0 });
    const back = plainMat(0xf7ecd7);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(SANTA_R, 40), front);
    const discBack = new THREE.Mesh(new THREE.CircleGeometry(SANTA_R, 40), back);
    discBack.rotation.y = Math.PI;
    discBack.position.z = -0.011;
    const edge = new THREE.Mesh(
      new THREE.TorusGeometry(SANTA_R, 0.016, 10, 44),
      new THREE.MeshStandardMaterial({ color: 0xd8453f, roughness: 0.4 })
    );
    const knot = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xd8453f, roughness: 0.35 })
    );
    knot.position.y = SANTA_R + 0.028;
    grp.add(disc, discBack, edge, knot);
    hitMesh = disc;
    repaint = () => {
      const ctx = canvas.getContext("2d");
      paintSantaBadge(ctx, 512, 512, item, avatarImg);
      tex.needsUpdate = true;
    };
  } else {
    // 竖版贺卡（挂件版）
    const { tex, canvas } = makeTex(512, 640, paintGreetBadge, item, aniso, avatarImg);
    const front = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75, metalness: 0.0 });
    const edge = plainMat(0xe8d9bd);
    const back = plainMat(0xf7ecd7);
    const geo = new THREE.BoxGeometry(CARD_W, CARD_H, 0.02);
    const mesh = new THREE.Mesh(geo, [edge, edge, edge, edge, front, back]);
    grp.add(mesh);
    hitMesh = mesh;
    repaint = () => {
      const ctx = canvas.getContext("2d");
      paintGreetBadge(ctx, 512, 640, item, avatarImg);
      tex.needsUpdate = true;
    };
  }

  hitMesh.userData.isCard = true;
  return { grp, hitMesh, repaint };
}

/* ---------- 挂点 ---------- */

function makeSlots(rng) {
  const slots = [];
  const GA = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < MAX_SLOTS; i++) {
    const frac = ((i * 0.61803) % 1);
    const y = 1.0 + frac * 2.35;
    const ang = i * GA + (rng() - 0.5) * 0.22;
    // 挂件背面嵌进针叶层，正面朝外露出（贴树装饰）
    const r = radiusAtY(y) * 1.19 + 0.22 + rng() * 0.04;
    slots.push({
      x: Math.cos(ang) * r,
      y,
      z: Math.sin(ang) * r,
      ang,
      phase: rng() * Math.PI * 2,
      speed: 0.9 + rng() * 0.7,
      amp: 0.05 + rng() * 0.04,
    });
  }
  return slots;
}

/* ---------- 卡片系统 ---------- */

export class CardSystem {
  constructor(scene, Q, rng, camera) {
    this.scene = scene;
    this.Q = Q;
    this.rng = rng;
    this.camera = camera || null;
    this.slots = makeSlots(rng);
    this.cards = [];
    this.hovered = null;
  }

  _attach(item, animate) {
    const idx = this.cards.length;
    if (idx >= MAX_SLOTS) return null;
    const slot = this.slots[idx];

    const built = buildCardMesh(item.type, item, this.Q.aniso, null);
    const grp = built.grp;

    const sway = new THREE.Group();
    sway.add(grp);
    const dropH = item.type === "bell" ? BELL_R * 0.9 : (item.type === "santa" ? SANTA_R * 0.75 : CARD_H / 2 - 0.02);
    grp.position.y = -dropH;

    const pivot = new THREE.Group();
    pivot.position.set(slot.x, slot.y, slot.z);
    pivot.rotation.y = slot.ang;
    // 手工挂饰的自然歪斜
    pivot.rotation.x = (this.rng() - 0.5) * 0.14;
    pivot.rotation.z = (this.rng() - 0.5) * 0.1;
    pivot.add(sway);
    this.scene.add(pivot);

    built.hitMesh.userData.item = item;
    const card = { item, pivot, sway, grp, hitMesh: built.hitMesh, slot, spawnT: animate ? 0 : 1, repaint: built.repaint };
    this.cards.push(card);

    // 用户上传头像：异步加载后重绘卡面
    if (item.avatar && item.avatar.startsWith("u_")) {
      loadAvatarImage(item.avatar).then((img) => {
        if (img && card.repaint) {
          // 重绘时把头像传给画师
          const origRepaint = card.repaint;
          card.repaint = null;
          if (item.type === "santa") {
            const cv = card.hitMesh.material.map.image;
            paintSanta(cv.getContext("2d"), 640, 640, item, img);
            card.hitMesh.material.map.needsUpdate = true;
          } else if (item.type === "card") {
            const cv = card.hitMesh.material[4].map.image;
            paintGreet(cv.getContext("2d"), 512, 640, item, img);
            card.hitMesh.material[4].map.needsUpdate = true;
          }
        }
      });
    }
    return card;
  }

  setBlessings(items) {
    this.clear();
    items.slice(0, MAX_SLOTS).forEach((it) => this._attach(it, false));
  }

  addBlessing(item) {
    return this._attach(item, true);
  }

  clear() {
    this.cards.forEach((c) => {
      this.scene.remove(c.pivot);
      c.pivot.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
        }
      });
    });
    this.cards = [];
    this.hovered = null;
  }

  update(t, dt) {
    for (const c of this.cards) {
      const { slot, sway, pivot } = c;
      // 圆形圣诞老人挂饰始终面向相机（仅绕挂点水平转向），避免转到侧面时只看到深色背板
      if (this.camera && c.item.type === "santa") {
        pivot.rotation.y = Math.atan2(
          this.camera.position.x - slot.x,
          this.camera.position.z - slot.z
        );
      }
      sway.rotation.z = Math.sin(t * slot.speed + slot.phase) * slot.amp * 0.55;
      sway.rotation.x = Math.sin(t * slot.speed * 0.7 + slot.phase * 1.4) * slot.amp * 0.25;
      if (c.spawnT < 1) {
        c.spawnT = Math.min(1, c.spawnT + dt * 1.6);
        const k = c.spawnT;
        const ss = k < 0.8 ? 0.2 + 1.15 * k : 1.12 - 0.12 * (k - 0.8) / 0.2;
        pivot.scale.setScalar(Math.max(0.001, ss));
        pivot.position.y = slot.y + (1 - Math.min(1, k * 1.4)) * 0.55;
      } else if (pivot.scale.x !== 1 && this.hovered !== c) {
        pivot.scale.setScalar(1);
        pivot.position.y = slot.y;
      }
    }
  }

  setHover(card) {
    if (this.hovered === card) return;
    if (this.hovered) this.hovered.pivot.scale.setScalar(1);
    this.hovered = card;
    if (card) card.pivot.scale.setScalar(1.12);
  }

  raycast(raycaster) {
    const meshes = this.cards.map((c) => c.hitMesh);
    const hits = raycaster.intersectObjects(meshes, false);
    if (!hits.length) return null;
    return this.cards.find((c) => c.hitMesh === hits[0].object) || null;
  }
}
