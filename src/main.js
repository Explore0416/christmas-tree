// 主程序：渲染、画质模式、交互
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

import { buildEnvironment, glowSprite } from "./scene/env.js";
import { createTree, makeMiniTree } from "./scene/tree.js";
import { CardSystem } from "./scene/cards.js";
import { initUI, toast, openDetail } from "./ui.js";
import { api } from "./api.js";
import { DEFAULT_NAME } from "./data.js";

const $ = (s) => document.querySelector(s);

/* ---------- 画质配置 ---------- */
const QUALITY = {
  balanced: {
    antialias: true, pixelRatio: Math.min(window.devicePixelRatio || 1, 1.5), shadows: false, bloom: true, bloomStrength: 0.25, bloomThreshold: 0.85, msaa: 4, toneMapping: "aces", envInt: 0.5,
    needlesPerBranch: 220, snowCaps: false, snowCount: 480, snowSize: 11, fillPuffs: 70,
    sparkle: false, baubles: 14, lights: 120, innerLights: 3, aniso: 4,
    miniTrees: true, miniNeedles: 48,
  },
  refined: {
    antialias: true, pixelRatio: Math.min(window.devicePixelRatio || 1, 1.75), shadows: true, bloom: true, bloomStrength: 0.28, bloomThreshold: 0.87, msaa: 4, toneMapping: "agx", envInt: 0.55,
    needlesPerBranch: 460, snowCaps: true, snowCount: 520, snowSize: 11, fillPuffs: 105,
    sparkle: true, baubles: 22, lights: 200, innerLights: 5, aniso: 8,
    miniTrees: true, miniNeedles: 70,
  },
};

/* 确定性随机（保证每次加载树形一致、美观） */
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let app = null;

/* ---------- 启动 ---------- */
const params = new URLSearchParams(location.search);
const urlMode = params.get("quality") || params.get("mode");
let mode = urlMode || localStorage.getItem("ct_mode");
const pathTree = location.pathname.match(/^\/t\/([a-z0-9-]+)\/?$/);
const treeSlug = pathTree ? pathTree[1] : null;
const apiBase = treeSlug ? `/api/t/${treeSlug}` : "/api";

/* 挂祝福失败时给用户看得懂的原因，别一律说"网络不行" */
const BLESS_ERRORS = {
  activity_disabled: "活动暂时没有开启哦 🌙",
  duplicate: "这句话刚刚已经挂上去啦，换个说法再挂一次吧 ✍️",
  bad_request: "还差一点内容，检查一下再提交吧 ✍️",
  too_large: "头像太大啦，换一张小一点的 🙈",
};

const ui = initUI({
  onMode(m) {
    localStorage.setItem("ct_mode", m);
    location.reload();
  },
  uploadAvatar: (dataUrl) => api.uploadAvatar(dataUrl),
  onSubmit: async (payload) => {
    const r = await api.post(apiBase + "/blessings", payload);
    // 服务端说已经挂过了：其实祝福就在树上，直接收工，别让人反复重试
    if (r && r.error === "duplicate") {
      toast("这句话已经在树上啦，去树边找找吧 🎄", 3200);
      return true;
    }
    // 只要服务端存下了就算成功；3D 场景没就绪时刷新一下也能看到
    if (r && r.item) {
      if (app) {
        try {
          app.cards.addBlessing(r.item);
          app.items.push(r.item);
          focusCardByItem(r.item);
        } catch (e) {
          console.warn("3D 挂卡异常（祝福已保存，刷新后可见）:", e);
        }
        toast(onlyHangUrl ? "挂好啦！记得前往查看页面看看它 📎" : "挂好啦！你的祝福已经在树上了 🎄");
      } else {
        toast("挂好啦！刷新一下就能在树上看到 🎄", 3200);
      }
      return true;
    }
    toast(BLESS_ERRORS[r && r.error] || "网络不太顺畅，再试一次吧 ☁️");
    return false;
  },
});

/* ---------- 群岛数据（地图与 3D 小树共用） ---------- */
const islands = [];        // 所有公开的子树（别人的圣诞树）
let currentTitle = null;   // 当前这棵树的名字：地图里标"你在这里"
let mainTreeName = null;   // 主圣诞树的名字：子树页面上可以回主树
let syncScene = null;      // boot 里注册：岛数据变化时同步 3D 小树

function loadIslands() {
  return api.islands()
    .then((r) => {
      if (!r || !Array.isArray(r.islands)) return islands;
      islands.length = 0;
      islands.push(...r.islands.filter((it) => it.slug !== treeSlug));
      const badge = $("#btnMap");
      badge.dataset.n = String(islands.length);
      badge.title = islands.length ? `群岛地图 · ${islands.length} 棵别人的圣诞树` : "群岛地图";
      if (syncScene) syncScene();
      return islands;
    })
    .catch(() => islands);
}

function mapPayload() {
  return {
    islands: treeSlug
      ? [{ slug: "", href: "/", title: mainTreeName || "主圣诞树", meta: "点这里回主树", owner: "", blessings: 0, needPassword: false }, ...islands]
      : islands,
    current: { slug: treeSlug, title: currentTitle },
    canApply: !treeSlug,
  };
}

const islandsReady = loadIslands();
if (treeSlug) {
  api.get("/api/config").then((c) => { if (c && c.name) mainTreeName = c.name; });
}

$("#btnMap").addEventListener("click", async () => {
  ui.showIslandTip(null);
  if (treeSlug && !currentTitle) {
    // 3D 场景没跑起来时（如 WebGL 不可用）也要能在地图里看到这棵树的名字
    const c = await api.get(apiBase + "/config");
    if (c && (c.title || c.name)) currentTitle = c.title || c.name;
  }
  ui.openMap(mapPayload());
  loadIslands().then(() => ui.openMap(mapPayload())); // 后台刷新一次，刚批准的树也能出现
});

if (!mode) {
  ui.showMode();
} else {
  boot(mode === "refined" ? "refined" : "balanced").catch((e) => {
    console.error("启动失败:", e);
    bootFail("小树没点亮成功，点一下刷新试试 🔄");
  });
  // 兜底：任何环节卡住都不要无限转圈
  setTimeout(() => {
    if (["done", "failed", "no-webgl", "pwd-gate"].includes(window.__bootStage)) return;
    bootFail("加载有点慢，点一下刷新试试 🔄");
  }, 9000);
}

/** 加载失败时的兜底提示：把加载遮罩变成可点击重试，而不是一直转圈 */
function bootFail(msg, stage = "failed") {
  window.__bootStage = stage;
  const el = document.getElementById("bootLoader");
  if (!el) { toast(msg, 6000); return; }
  el.classList.remove("hide");
  const p = el.querySelector("p");
  if (p) p.textContent = msg;
  el.style.cursor = "pointer";
  el.addEventListener("click", () => location.reload(), { once: true });
}

async function boot(modeName) {
  window.__bootStage = "start";
  if (!checkWebGL()) {
    window.__bootStage = "no-webgl";
    bootFail("这个浏览器画不出 3D 小树 🌙 换个浏览器或打开硬件加速再试试", "no-webgl");
    return;
  }
  const Q = QUALITY[modeName];

  window.__bootStage = "renderer";
  const canvas = document.getElementById("scene");
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: Q.antialias, alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Q.pixelRatio);
  renderer.setSize(innerWidth, innerHeight);
  // 软件渲染检测（SwiftShader/llvmpipe）：跳过重量级特性，避免 HalfFloat/postfx 假死
  let _glRenderer = "";
  function isSoftwareGL() {
    try {
      const gl = renderer.getContext();
      const dbg = gl.getExtension("WEBGL_debug_renderer_info");
      _glRenderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : "";
      return /swiftshader|llvmpipe|software|basic render/i.test(_glRenderer);
    } catch (e) { return false; }
  }
  const softGL = isSoftwareGL();
  window.__glInfo = { renderer: _glRenderer, softGL };
  if (softGL) {
    renderer.setPixelRatio(1);
    Q.msaa = 0;
    Q.shadows = false;
    Q.bloom = false; // UnrealBloomPass 内部 HalfFloat 目标在软件渲染下会永久假死
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = Q.toneMapping === "agx" ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.72;
  if (Q.shadows) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x1c2140, 11, 40);

  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.05, 160);
  const narrow = innerWidth / innerHeight < 0.75;   // 手机竖屏拉远取全景
  const camHome = narrow ? new THREE.Vector3(6.0, 3.3, 8.2) : new THREE.Vector3(4.6, 2.7, 6.3);
  const targetHome = new THREE.Vector3(0, 1.8, 0);
  camera.position.set(9.5, 5.2, 11.5);
  camera.lookAt(targetHome);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(targetHome);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 1.15;
  controls.maxDistance = 14;
  controls.minPolarAngle = 0.14;
  controls.maxPolarAngle = 1.52;   // 不允许钻到地面以下
  controls.rotateSpeed = 0.85;
  controls.enabled = false;        // 入场动画期间锁定

  // 夜色环境光：程序化夜空 IBL（冷蓝天穹 + 地平线暖光），统一夜景氛围
  const pmrem = new THREE.PMREMGenerator(renderer);
  const nightCanvas = document.createElement("canvas");
  nightCanvas.width = 1024; nightCanvas.height = 512;
  {
    const nc = nightCanvas.getContext("2d");
    const ng = nc.createLinearGradient(0, 0, 0, 512);
    ng.addColorStop(0, "#04060f");
    ng.addColorStop(0.42, "#0e1228");
    ng.addColorStop(0.62, "#1e1c38");
    ng.addColorStop(0.72, "#342c44");
    ng.addColorStop(0.82, "#1a1626");
    ng.addColorStop(1, "#0c0a16");
    nc.fillStyle = ng;
    nc.fillRect(0, 0, 1024, 512);
    // 月亮方向亮斑
    const mg = nc.createRadialGradient(280, 130, 10, 280, 130, 150);
    mg.addColorStop(0, "rgba(255,240,210,0.5)");
    mg.addColorStop(1, "rgba(255,240,210,0)");
    nc.fillStyle = mg;
    nc.fillRect(0, 0, 1024, 512);
    // 地平线暖光斑
    const wg = nc.createRadialGradient(700, 370, 20, 700, 370, 220);
    wg.addColorStop(0, "rgba(255,190,120,0.35)");
    wg.addColorStop(1, "rgba(255,190,120,0)");
    nc.fillStyle = wg;
    nc.fillRect(0, 0, 1024, 512);
  }
  const nightTex = new THREE.CanvasTexture(nightCanvas);
  nightTex.mapping = THREE.EquirectangularReflectionMapping;
  nightTex.colorSpace = THREE.SRGBColorSpace;
  scene.environment = pmrem.fromEquirectangular(nightTex).texture;
  scene.environmentIntensity = Q.envInt;

  // 灯光
  const hemi = new THREE.HemisphereLight(0x8fa3d9, 0x352c26, 0.24);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xd6e0f5, 0.9);
  key.position.set(6, 9, 5);
  if (Q.shadows) {
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -7; key.shadow.camera.right = 7;
    key.shadow.camera.top = 7; key.shadow.camera.bottom = -7;
    key.shadow.camera.far = 25;
    key.shadow.bias = -0.0002;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 4;
  }
  scene.add(key);
  const moonFill = new THREE.DirectionalLight(0x6d82d8, 0.6);
  moonFill.position.set(-8, 11, -6);
  scene.add(moonFill);

  window.__bootStage = "env";
  // 场景内容
  const rng = mulberry32(20261225);
  const env = buildEnvironment(scene, Q, rng);
  window.__bootStage = "tree-build";
  const tree = createTree(scene, Q, rng);
  window.__bootStage = "cards";
  const cards = new CardSystem(scene, Q, rng, camera);
  // 尽早暴露 app：后面场景哪怕出问题，挂祝福也照常可用（祝福以服务端为准）
  app = { cards };
  Object.defineProperty(app, "items", { get: () => items });
  window.__bootStage = "mini-trees";

  // 远景精致小树：前 8 棵作为"群岛"——别人的圣诞树（没人入驻时就是纯雪景）
  const miniGroups = [];
  if (Q.miniTrees) {
    const miniNeedleMat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0.05, color: 0xffffff });
    const miniBranchMat = new THREE.MeshStandardMaterial({ color: 0x4a3120, roughness: 1 });
    const spots = [[-5.5, 0, -7, 1.15], [-8.5, 0, -4, 0.9], [6.5, 0, -8, 1.2], [9, 0, -2.5, 0.85], [-4, 0, -10, 1.05], [4, 0, -11, 1.0], [11, 0, -6, 0.95], [-9, 0, -8.5, 0.8]];
    spots.forEach(([x, y, z, s]) => {
      const t = makeMiniTree(miniNeedleMat, miniBranchMat, rng, Q.miniNeedles);
      t.traverse((o) => { if (o.isMesh || o.isInstancedMesh) o.material.side = THREE.FrontSide; });
      t.scale.setScalar(s);
      t.position.set(x, y, z);
      t.rotation.y = rng() * Math.PI * 2;
      scene.add(t);
      t.traverse((o) => {
        if (o.isInstancedMesh) {
          const c = new THREE.Color(0.45, 0.62, 0.5);
          for (let i = 0; i < o.count; i++) o.setColorAt(i, c);
          o.instanceColor.needsUpdate = true;
        }
      });
      miniGroups.push(t);
    });
  }

  /* ---------- 群岛：别人的圣诞树 ---------- */
  const islandHits = [];     // 3D 场景里可点的小树
  const islandBeacons = [];  // 小树顶上缓缓浮动的光珠

  // 只有真实存在的岛才挂光珠和点击热区，避免"看着能点却点不动"
  function syncIslandScene() {
    islandHits.forEach((h) => { if (h.parent) h.parent.remove(h); });
    islandBeacons.forEach((b) => { if (b.parent) b.parent.remove(b); });
    islandHits.length = 0;
    islandBeacons.length = 0;
    islands.slice(0, miniGroups.length).forEach((island, i) => {
      const host = miniGroups[i];
      const beacon = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowSprite("180,220,255", 128), transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.85,
      }));
      beacon.scale.setScalar(0.5);
      beacon.position.set(0, 2.7, 0);
      beacon.userData.island = island;
      host.add(beacon);
      islandBeacons.push(beacon);

      const hit = new THREE.Mesh(
        new THREE.CylinderGeometry(0.9, 0.9, 3.4, 8),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.set(0, 1.7, 0);
      hit.userData.island = island;
      host.add(hit);
      islandHits.push(hit);
    });
  }

  islandsReady.then(() => { if (miniGroups.length) syncIslandScene(); });
  syncScene = () => { if (miniGroups.length) syncIslandScene(); };

  // 后期
  let composer = null, bloomPass = null;
  if (Q.bloom) {
    try {
      if (Q.msaa && !softGL) {
        const rt = new THREE.WebGLRenderTarget(2, 2, {
          samples: Q.msaa,
          type: THREE.HalfFloatType,
        });
        composer = new EffectComposer(renderer, rt);
      } else {
        composer = new EffectComposer(renderer);
      }
    } catch (e) {
      console.warn("MSAA render target unavailable, fallback:", e);
      composer = new EffectComposer(renderer);
    }
    composer.setPixelRatio(Q.pixelRatio);
    composer.setSize(innerWidth, innerHeight);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), Q.bloomStrength, 0.75, Q.bloomThreshold);
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
  }

  window.__bootStage = "postfx";
  /* ---------- 数据 ---------- */
  let items = [];
  let isAdmin = false;
  let onlyHangUrl = null;

  ui.hideLoader();

  if (treeSlug) {
    $("#btnHome").style.display = "";
    $("#btnHome").addEventListener("click", () => { location.href = "/"; });
  } else {
    ui.initApply(async (payload) => {
      const r = await api.post("/api/apply", payload);
      if (r && r.ok) { toast("申请已提交，等待审核 ✨ 邮件已寄出"); return true; }
      toast(r && r.error === "too_many" ? "申请太频繁啦，明天再试 🌙" : r && r.error === "bad_contact" ? "联系方式格式不太对哦" : "提交失败，再试一次吧 ☁️");
      return false;
    });
  }

  loadConfig();
  loadBlessings();

  async function loadConfig() {
    const cfg = await api.get(apiBase + "/config");
    if (treeSlug && cfg && cfg.needPassword && !sessionStorage.getItem("ct_view_" + treeSlug)) {
      // 密码门：验证通过后刷新进入
      ui.showPwdGate(async (pwd) => {
        const v = await api.post(apiBase + "/verify", { password: pwd });
        if (v && v.ok) {
          sessionStorage.setItem("ct_view_" + treeSlug, "1");
          location.reload();
          return true;
        }
        return false;
      });
      window.__bootStage = "pwd-gate";
      $("#bootLoader").classList.add("hide");
      return; // 验证前不加载场景数据
    }
    const name = (cfg && cfg.title) || (cfg && cfg.name) || DEFAULT_NAME;
    currentTitle = name;
    document.title = name;
    $("#treeTitle").textContent = name;
    if (cfg && cfg.enabled === false) {
      document.body.classList.add("activity-off");
      $("#activityOff").style.display = "";
    }
    if (treeSlug && cfg && cfg.onlyHangUrl) {
      onlyHangUrl = cfg.onlyHangUrl;
      $("#onlyHangLink").href = onlyHangUrl;
      $("#onlyHangBar").style.display = "";
    }
  }

  async function loadBlessings() {
    const r = await api.get(apiBase + "/blessings");
    if (r && r.items) {
      items = r.items;
      isAdmin = items.some((i) => i.hidden);
      cards.setBlessings(items.filter((i) => !i.hidden || isAdmin));
    } else {
      $("#treeSub").textContent = "先转一转这棵树吧 ✨";
    }
    if (items.length === 0) {
      $("#treeSub").textContent = "这棵树还空着，挂上第一份祝福吧 🎁";
    }
  }

  if (!treeSlug) api.visit(); // 主树访问计数

  /* ---------- 交互 ---------- */
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downInfo = null;
  let focusState = null;   // { prevP, prevT, tween }
  let hoverCooldown = 0, mouseMoved = false;

  function castAt(x, y) {
    pointer.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    return cards.raycast(raycaster);
  }

  renderer.domElement.addEventListener("pointerdown", (e) => {
    downInfo = { x: e.clientX, y: e.clientY, t: performance.now() };
  });

  renderer.domElement.addEventListener("pointerup", (e) => {
    if (!downInfo) return;
    const dx = e.clientX - downInfo.x, dy = e.clientY - downInfo.y;
    const dt = performance.now() - downInfo.t;
    downInfo = null;
    if (Math.hypot(dx, dy) > 9 || dt > 700) return;   // 是拖动，不是点击
    // 群岛：点别人的小树直接切过去
    pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const islandHit = raycaster.intersectObjects(islandHits, false)[0];
    if (islandHit && islandHit.object.userData.island) {
      const island = islandHit.object.userData.island;
      ui.showIslandTip(null);
      toast(`正在前往「${island.title}」…`, 1200);
      location.href = "/t/" + island.slug;
      return;
    }
    const hit = castAt(e.clientX, e.clientY);
    if (hit) {
      focusOnCard(hit);
      if (onlyHangUrl) {
        toast("这棵树只接受祝福挂载，完整祝福请前往查看页面 📎");
      } else {
        openDetail(hit.item, { isAdmin });
      }
    } else {
      $("#detailModal").classList.remove("show");
      restoreCamera();
    }
  });

  renderer.domElement.addEventListener("pointermove", (e) => {
    mouseMoved = true;
    lastMouse.x = e.clientX; lastMouse.y = e.clientY;
  });

  renderer.domElement.addEventListener("pointerleave", () => ui.showIslandTip(null));

  $("#detailClose").addEventListener("click", () => restoreCamera());
  $("#detailModal").addEventListener("click", (e) => {
    if (e.target === $("#detailModal")) { $("#detailModal").classList.remove("show"); restoreCamera(); }
  });

  function focusCardByItem(item) {
    const c = cards.cards.find((c) => c.item === item);
    if (c) focusOnCard(c);
  }

  function focusOnCard(card) {
    const wp = new THREE.Vector3();
    card.pivot.getWorldPosition(wp);
    const prevP = camera.position.clone();
    const prevT = controls.target.clone();
    const dir = new THREE.Vector3().subVectors(camera.position, wp).normalize();
    const dist = 1.45;
    const toT = wp.clone();
    const toP = wp.clone().addScaledVector(dir, dist);
    toP.y = Math.max(wp.y + 0.1, Math.min(toP.y, wp.y + 0.9));
    tweenCamera(toP, toT, 0.9);
    focusState = { prevP, prevT };
  }

  function restoreCamera() {
    if (!focusState) return;
    const p = focusState.prevP.clone(), tt = focusState.prevT.clone();
    focusState = null;
    tweenCamera(p, tt, 0.9);
  }

  function tweenCamera(toP, toT, dur) {
    focusState = focusState || {};
    focusState.tween = {
      t: 0, dur,
      fromP: camera.position.clone(), toP: toP.clone(),
      fromT: controls.target.clone(), toT: toT.clone(),
    };
    controls.enabled = false;
  }

  /* ---------- 入场动画 ---------- */
  const shotMode = params.has("shot");
  const intro = { t: 0, dur: shotMode ? 0 : 2.4, fromP: camera.position.clone() };
  if (shotMode) {
    const az = parseFloat(params.get("az") || "35");
    const el = parseFloat(params.get("el") || "16");
    const dist = parseFloat(params.get("dist") || "8.4");
    const phi = THREE.MathUtils.degToRad(90 - el);
    const theta = THREE.MathUtils.degToRad(az);
    camera.position.setFromSphericalCoords(dist, phi, theta).add(targetHome);
    camera.lookAt(targetHome);
    controls.enabled = true;
  }

  /* ---------- 循环 ---------- */
  const clock = new THREE.Clock();
  const tmpP = new THREE.Vector3(), tmpT = new THREE.Vector3();
  const easeInOut = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  const easeOut = (k) => 1 - Math.pow(1 - k, 3);

  let shotFrames = 0;
  function tick() {
    if (shotMode && shotFrames >= 4) return;   // 截图模式只渲染几帧
    requestAnimationFrame(tick);
    const dt = Math.min(clock.getDelta(), 0.1);
    const t = clock.elapsedTime;

    // 时间 uniform
    if (tree.lights.mat) tree.lights.mat.uniforms.uTime.value = t;
    if (env.snow) env.snow.uniforms.uTime.value = t;
    if (env.stars) env.stars.material.uniforms.uTime.value = t;
    if (tree.star) {
      tree.star.star.rotation.y += dt * 0.6;
      tree.star.halo.material.opacity = 0.75 + Math.sin(t * 1.8) * 0.2;
    }

    cards.update(t, dt);

    // 群岛光珠浮动
    for (let i = 0; i < islandBeacons.length; i++) {
      const b = islandBeacons[i];
      if (b && b.material) {
        b.position.y = 2.7 + Math.sin(t * 1.6 + i) * 0.12;
        b.material.opacity = 0.55 + Math.sin(t * 2.1 + i * 1.3) * 0.25;
      }
    }

    // 入场
    if (intro.t < intro.dur) {
      intro.t += dt;
      const k = easeOut(Math.min(1, intro.t / intro.dur));
      tmpP.lerpVectors(intro.fromP, camHome, k);
      camera.position.copy(tmpP);
      camera.lookAt(targetHome);
      if (intro.t >= intro.dur) { controls.enabled = true; controls.target.copy(targetHome); }
    } else if (focusState && focusState.tween) {
      const tw = focusState.tween;
      tw.t += dt;
      const k = easeInOut(Math.min(1, tw.t / tw.dur));
      camera.position.lerpVectors(tw.fromP, tw.toP, k);
      controls.target.lerpVectors(tw.fromT, tw.toT, k);
      if (tw.t >= tw.dur) { focusState.tween = null; controls.enabled = true; }
    } else {
      controls.update();
    }

    // 悬停（节流）
    hoverCooldown -= dt;
    if (controls.enabled && mouseMoved && hoverCooldown <= 0) {
      hoverCooldown = 0.1;
      mouseMoved = false;
      const hit = castAt(lastMouse.x, lastMouse.y);
      cards.setHover(hit);
      let island = null;
      if (!hit) {
        pointer.set((lastMouse.x / innerWidth) * 2 - 1, -(lastMouse.y / innerHeight) * 2 + 1);
        raycaster.setFromCamera(pointer, camera);
        const ih = raycaster.intersectObjects(islandHits, false)[0];
        if (ih) island = ih.object.userData.island || null;
      }
      ui.showIslandTip(island, lastMouse.x, lastMouse.y);
      renderer.domElement.style.cursor = (hit || island) ? "pointer" : "";
    }

    if (composer) composer.render();
    else renderer.render(scene, camera);
    shotFrames++;
    if (shotMode && shotFrames === 4) {
      try {
        const gl = renderer.getContext();
        console.log("[DBG] drawingBuffer:", gl.drawingBufferWidth, "x", gl.drawingBufferHeight);
        const c2 = document.createElement("canvas");
        c2.width = 32; c2.height = 32;
        const cx2 = c2.getContext("2d");
        cx2.drawImage(renderer.domElement, 0, 0, 32, 32);
        const px = [...cx2.getImageData(16, 16, 1, 1).data];
        const px2 = [...cx2.getImageData(8, 24, 1, 1).data];
        console.log("[DBG] centerPixel:", px.join(","), " lowerPixel:", px2.join(","));
      } catch (e) { console.log("[DBG] probe fail:", e.message); }
      const wp = new THREE.Vector3();
      console.log("[DBG] render:", JSON.stringify(renderer.info.render));
      console.log("[DBG] cam:", camera.position.toArray().map((n) => n.toFixed(2)).join(","),
        "target:", controls.target.toArray().map((n) => n.toFixed(2)).join(","));
      console.log("[DBG] sceneChildren:", scene.children.length,
        "cards:", cards.cards.length,
        "treePos:", tree.group.position.toArray().join(","));
      tree.group.traverse((o) => { if (o.isMesh) { o.getWorldPosition(wp); console.log("[DBG] mesh:", o.type, "worldY:", wp.y.toFixed(2), "visible:", o.visible); } });
    }
  }
  tick();

  /* ---------- 鼠标位置 ---------- */
  const lastMouse = { x: -999, y: -999 };

  /* ---------- 自适应 ---------- */
  addEventListener("resize", () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    if (composer) composer.setSize(innerWidth, innerHeight);
    if (bloomPass) bloomPass.setSize(innerWidth, innerHeight);
  });

  window.__bootStage = "app-ready";
  ui.hideLoader();
  if (treeSlug) {
    const hb = document.getElementById("btnHome");
    if (hb) hb.style.display = "";
  }
  window.__bootStage = "done";
}

/* ---------- WebGL 支持 ---------- */
function checkWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch (e) { return false; }
}
