// 圣诞树本体 v2：层叠树枝、侧枝分叉、锥度枝干、实例化松针
import * as THREE from "three";
import { barkTexture, glowSprite } from "./env.js";

/* 树形参数 */
export const TREE = {
  yBase: 0.5,       // 树冠起始高度
  height: 3.6,      // 树冠高度
  radiusMax: 1.55,  // 底部半径
  trunkTop: 4.0,
};
export const TIERS = 14;

export function tierT(i) { return i / (TIERS - 1); }
export function tierY(i) { return TREE.yBase + tierT(i) * TREE.height; }
export function yAt(t) { return TREE.yBase + t * TREE.height; }
export function radiusAt(t) { return TREE.radiusMax * Math.pow(1 - t, 0.92) + 0.14; }
export function radiusAtY(y) {
  const t = THREE.MathUtils.clamp((y - TREE.yBase) / TREE.height, 0, 1);
  return radiusAt(t);
}

const UP = new THREE.Vector3(0, 1, 0);

/* ---------- 锥度变半径管（枝干真实感核心） ---------- */
function taperedTube(curve, tubularSegments, radialSegments, radiusFn, uv) {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions = [], normals = [], indices = [], uvs = [];
  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const p = curve.getPointAt(Math.min(t, 1));
    const N = frames.normals[i], B = frames.binormals[i];
    const r = radiusFn(t);
    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v), cos = -Math.cos(v);
      const nx = cos * N.x + sin * B.x, ny = cos * N.y + sin * B.y, nz = cos * N.z + sin * B.z;
      const nl = Math.hypot(nx, ny, nz) || 1;
      positions.push(p.x + r * nx / nl, p.y + r * ny / nl, p.z + r * nz / nl);
      normals.push(nx / nl, ny / nl, nz / nl);
      if (uv) uvs.push(t * 4, j / radialSegments);
    }
  }
  for (let i = 1; i <= tubularSegments; i++) {
    for (let j = 1; j <= radialSegments; j++) {
      const a = (radialSegments + 1) * (i - 1) + (j - 1);
      const b = (radialSegments + 1) * i + (j - 1);
      const c = (radialSegments + 1) * i + j;
      const d = (radialSegments + 1) * (i - 1) + j;
      indices.push(a, b, d, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  if (uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  return g;
}

/* ---------- 枝条曲线：先微翘后下垂 ---------- */
function branchCurve(t, rng, lenScale = 1) {
  const r0 = radiusAt(t) * 0.16;
  const y = yAt(t);
  const len = radiusAt(t) * (0.95 + rng() * 0.22) * lenScale;
  const droop = len * (0.24 + rng() * 0.14);
  const a = rng() * Math.PI * 2;
  const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
  const p0 = dir.clone().multiplyScalar(r0).setY(y);
  const p1 = dir.clone().multiplyScalar(r0 + len * 0.38).setY(y + len * 0.07);
  const p2 = dir.clone().multiplyScalar(r0 + len * 0.78).setY(y + len * 0.04 - droop * 0.55);
  const p3 = dir.clone().multiplyScalar(r0 + len).setY(y - droop);
  return { curve: new THREE.CatmullRomCurve3([p0, p1, p2, p3]), len, dir, y };
}

/* 侧枝：从主枝曲线某点向斜下分叉 */
function sideCurve(main, u, rng, len) {
  const p = main.getPointAt(u);
  const tan = main.getTangentAt(u);
  const side = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
  if (rng() < 0.5) side.negate();
  const dir = side.multiplyScalar(0.85).addScaledVector(tan, 0.5).addScaledVector(UP, -0.35).normalize();
  const p1 = p.clone().addScaledVector(dir, len * 0.5).addScaledVector(UP, -len * 0.1);
  const p2 = p.clone().addScaledVector(dir, len).addScaledVector(UP, -len * 0.3);
  return { curve: new THREE.CatmullRomCurve3([p.clone(), p1, p2]), len };
}

/* ---------- 针叶瓶刷撒布 ---------- */
function sprinkle(needleMats, curve, count, rng, opts = {}) {
  const { sizeMin = 0.6, sizeVar = 0.45, lightBase = 0.12, lightTip = 0.18 } = opts;
  const tips = [];
  for (let k = 0; k < count; k++) {
    const u = Math.min(1, 0.05 + 0.95 * ((k + rng() * 0.9) / count));
    const p = curve.getPointAt(u);
    const tan = curve.getTangentAt(u);
    const radP = new THREE.Vector3(p.x, 0, p.z);
    if (radP.lengthSq() < 1e-6) radP.set(1, 0, 0);
    radP.normalize();
    const perp = new THREE.Vector3().crossVectors(tan, radP).normalize();
    const phi = rng() * Math.PI * 2;
    const off = radP.clone().multiplyScalar(Math.cos(phi)).addScaledVector(perp, Math.sin(phi));
    const dirN = off.clone().multiplyScalar(1.0)
      .addScaledVector(tan, 0.3)
      .addScaledVector(UP, (rng() - 0.4) * 0.6)
      .normalize();
    const pos = p.clone()
      .addScaledVector(off, 0.015 + rng() * 0.075)
      .addScaledVector(tan, (rng() - 0.5) * 0.05);
    const quat = new THREE.Quaternion().setFromUnitVectors(UP, dirN);
    const s = sizeMin + rng() * sizeVar;
    const light = lightBase + u * lightTip + rng() * 0.06;
    needleMats.push({
      pos, quat,
      scale: new THREE.Vector3(s, s * (0.85 + rng() * 0.55), s),
      color: new THREE.Color().setHSL(0.325 + rng() * 0.035, 0.48, light),
    });
    tips.push({ u, p, dirN, quat });
  }
  return tips;
}

/* ---------- 主干 ---------- */
function buildTrunk(scene, Q) {
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const y = (i / 8) * TREE.trunkTop;
    pts.push(new THREE.Vector3(Math.sin(y * 0.9) * 0.05, y, Math.cos(y * 0.7) * 0.045));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = taperedTube(curve, 16, 12, (t) => 0.26 - t * 0.19, true);
  const bark = barkTexture();
  bark.repeat.set(4, 10);
  const mat = new THREE.MeshStandardMaterial({ map: bark, roughness: 0.95, color: 0xa8805e });
  const trunk = new THREE.Mesh(geo, mat);
  trunk.castShadow = Q.shadows;
  scene.add(trunk);
  // 根部雪堆
  const skirt = new THREE.Mesh(
    new THREE.SphereGeometry(0.44, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xeef4ff, roughness: 0.9 })
  );
  skirt.position.y = 0.02;
  skirt.scale.y = 0.55;
  scene.add(skirt);
}

/* ---------- 合并几何 ---------- */
function mergeGeos(geos, mat) {
  let vTotal = 0, iTotal = 0, hasUV = true;
  geos.forEach((g) => {
    vTotal += g.attributes.position.count;
    iTotal += g.index.count;
    if (!g.attributes.uv) hasUV = false;
  });
  const pos = new Float32Array(vTotal * 3);
  const nor = new Float32Array(vTotal * 3);
  const uvs = hasUV ? new Float32Array(vTotal * 2) : null;
  const idx = new Uint32Array(iTotal);
  let vOff = 0, iOff = 0;
  geos.forEach((g) => {
    pos.set(g.attributes.position.array, vOff * 3);
    nor.set(g.attributes.normal.array, vOff * 3);
    if (hasUV && g.attributes.uv) uvs.set(g.attributes.uv.array, vOff * 2);
    const gi = g.index.array;
    for (let i = 0; i < gi.length; i++) idx[iOff + i] = gi[i] + vOff;
    vOff += g.attributes.position.count;
    iOff += gi.length;
    g.dispose();
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  if (hasUV) out.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return new THREE.Mesh(out, mat);
}

/* ---------- 主树 ---------- */
function buildTree(scene, Q, rng) {
  const group = new THREE.Group();
  scene.add(group);
  buildTrunk(scene, Q);

  const needleMats = [];
  const snowTipMats = [];
  const branchGeos = [];
  const tierData = [];

  for (let i = 0; i < TIERS; i++) {
    const t = tierT(i);
    const count = Math.round(8 + radiusAt(t) * 5.2);
    const tierBr0 = 0.022 * (0.62 + 0.38 * (1 - t));
    const anchors = [];

    for (let b = 0; b < count; b++) {
      const { curve: bc, len } = branchCurve(t, rng);
      const thicken = 1 - t * 0.35;
      branchGeos.push(taperedTube(bc, 10, 6, (u) => tierBr0 * thicken * (1 - u * 0.7), false));

      // 主枝针叶
      const nMain = Math.floor(Q.needlesPerBranch * (0.72 + 0.28 * (1 - t)));
      const tips = sprinkle(needleMats, bc, nMain, rng, { lightBase: 0.11, lightTip: 0.17 });
      // 精致模式：枝梢积雪
      if (Q.snowCaps) {
        tips.forEach(({ u, p, dirN, quat }) => {
          if (u > 0.3 && rng() < 0.09) {
            const sPos = p.clone().addScaledVector(dirN, 0.03);
            sPos.y += 0.03;
            snowTipMats.push({
              pos: sPos, quat: quat.clone(),
              scale: new THREE.Vector3(0.55 + rng() * 0.3, 0.4 + rng() * 0.3, 0.55 + rng() * 0.3),
            });
          }
        });
      }

      // 侧枝（填满层间空隙的关键）
      [0.38, 0.6, 0.8].forEach((u0) => {
        if (rng() < 0.85) {
          const sc = sideCurve(bc, u0 + rng() * 0.08, rng, len * (0.3 + rng() * 0.14));
          branchGeos.push(taperedTube(sc.curve, 6, 5, (u) => tierBr0 * thicken * 0.72 * (1 - u * 0.7), false));
          sprinkle(needleMats, sc.curve, Math.floor(nMain * 0.3), rng, { lightBase: 0.13, lightTip: 0.15 });
        }
      });

      if (b % 2 === 0) {
        const ap = bc.getPointAt(0.6);
        anchors.push({ p: ap, r: Math.hypot(ap.x, ap.z) });
      }
    }

    tierData.push({ t, y: yAt(t), maxR: radiusAt(t) * 1.04, anchors, angleOfs: rng() * Math.PI * 2 });
  }

  // 顶部树冠（向上收拢的嫩枝）
  const yTop = yAt(1);
  for (let b = 0; b < 10; b++) {
    const a = (b / 10) * Math.PI * 2 + rng() * 0.6;
    const len = 0.2 + rng() * 0.14;
    const dir = new THREE.Vector3(Math.cos(a) * 0.62, 1.0, Math.sin(a) * 0.62).normalize();
    const p0 = new THREE.Vector3(0.02, yTop - 0.16, 0);
    const p1 = p0.clone().addScaledVector(dir, len * 0.55);
    const p2 = p0.clone().addScaledVector(dir, len);
    const curve = new THREE.CatmullRomCurve3([p0, p1, p2]);
    branchGeos.push(taperedTube(curve, 6, 5, (u) => 0.012 * (1 - u * 0.6), false));
    sprinkle(needleMats, curve, Math.floor(Q.needlesPerBranch * 0.5), rng, { lightBase: 0.15, lightTip: 0.12 });
  }

  // 层间填絮簇：随机微型针叶簇填补枝间空洞（写实体积感）
  const fillPuffs = Math.round((Q.fillPuffs || 0) * 1.3);
  for (let p = 0; p < fillPuffs; p++) {
    const tt = 0.12 + rng() * 0.82;
    const y0 = yAt(tt) - rng() * (TREE.height / TIERS) * 1.15;
    const rr = radiusAt(tt) * (0.42 + rng() * 0.6);
    const aa = rng() * Math.PI * 2;
    const dir = new THREE.Vector3(Math.cos(aa), -(0.3 + rng() * 0.35), Math.sin(aa)).normalize();
    const start = new THREE.Vector3(Math.cos(aa) * rr * 0.8, y0, Math.sin(aa) * rr * 0.8);
    const curve = new THREE.CatmullRomCurve3([
      start,
      start.clone().addScaledVector(dir, 0.14),
      start.clone().addScaledVector(dir, 0.28),
    ]);
    sprinkle(needleMats, curve, 24, rng, { lightBase: 0.09, lightTip: 0.08, sizeMin: 0.55, sizeVar: 0.35 });
  }

  // 合并枝干
  const branchMat = new THREE.MeshStandardMaterial({ color: 0x3d2814, roughness: 0.95 });
  group.add(mergeGeos(branchGeos, branchMat));

  // 内衬（暗色兜底，防缝隙穿帮）
  const innerMat = new THREE.MeshStandardMaterial({ color: 0x0b2415, roughness: 1 });
  for (let i = 0; i < TIERS; i++) {
    const { t, y } = tierData[i];
    const gap = TREE.height / (TIERS - 1);
    const geo = new THREE.ConeGeometry(radiusAt(t) * 0.78, gap * 2.9, 10, 2);
    const posA = geo.attributes.position;
    for (let v = 0; v < posA.count; v++) {
      const vx = posA.getX(v), vy = posA.getY(v), vz = posA.getZ(v);
      const n = Math.sin(vx * 19.7 + vz * 15.1) * Math.cos(vy * 13.3);
      posA.setX(v, vx * (1 + n * 0.06));
      posA.setZ(v, vz * (1 + n * 0.06));
    }
    geo.computeVertexNormals();
    const cone = new THREE.Mesh(geo, innerMat);
    cone.position.y = y - gap * 0.8;
    group.add(cone);
  }

  // 实例化松针
  const needleGeo = new THREE.ConeGeometry(0.0065, 0.13, 5);
  needleGeo.translate(0, 0.05, 0);
  const needleMat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.05 });
  const needles = new THREE.InstancedMesh(needleGeo, needleMat, needleMats.length);
  const dummy = new THREE.Object3D();
  needleMats.forEach((nm, idx) => {
    dummy.position.copy(nm.pos);
    dummy.quaternion.copy(nm.quat);
    dummy.scale.copy(nm.scale);
    dummy.updateMatrix();
    needles.setMatrixAt(idx, dummy.matrix);
    needles.setColorAt(idx, nm.color);
  });
  needles.instanceMatrix.needsUpdate = true;
  if (needles.instanceColor) needles.instanceColor.needsUpdate = true;
  group.add(needles);

  // 积雪针尖
  if (snowTipMats.length) {
    const snowGeo = new THREE.ConeGeometry(0.005, 0.06, 4);
    snowGeo.translate(0, 0.022, 0);
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf2f7ff, roughness: 0.7 });
    const snows = new THREE.InstancedMesh(snowGeo, snowMat, snowTipMats.length);
    snowTipMats.forEach((nm, idx) => {
      dummy.position.copy(nm.pos);
      dummy.quaternion.copy(nm.quat);
      dummy.scale.copy(nm.scale);
      dummy.updateMatrix();
      snows.setMatrixAt(idx, dummy.matrix);
    });
    snows.instanceMatrix.needsUpdate = true;
    group.add(snows);
  }

  return { group, tierData, needleMat };
}

/* ---------- 彩球挂饰 ---------- */
function baubleTexture(kind, base) {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 256;
  const ctx = c.getContext("2d");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  if (kind === 1) {
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    for (let i = 0; i < 26; i++) {
      ctx.beginPath();
      ctx.arc(Math.random() * 256, Math.random() * 256, 6 + Math.random() * 9, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 2) {
    ctx.strokeStyle = "rgba(246,222,150,0.95)";
    ctx.lineWidth = 16;
    for (let x = -256; x < 512; x += 74) {
      ctx.beginPath(); ctx.moveTo(x, 300); ctx.lineTo(x + 300, -30); ctx.stroke();
    }
  } else {
    ctx.strokeStyle = "rgba(255,255,255,0.92)";
    ctx.lineWidth = 5;
    for (let i = 0; i < 3; i++) {
      const cx = 60 + Math.random() * 140, cy = 60 + Math.random() * 140, r = 22 + Math.random() * 22;
      for (let a = 0; a < 6; a++) {
        const ang = (Math.PI / 3) * a;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
        ctx.stroke();
      }
    }
  }
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "rgba(255,255,255,0.35)");
  g.addColorStop(0.4, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildBaubles(scene, Q, rng, tierData) {
  const colors = ["#d8453f", "#e6b84c", "#f2f2f0", "#5b8ad6", "#e88aab", "#c9b6f0"];
  const metals = ["#e6b84c", "#dfe3ea"];
  const group = new THREE.Group();
  for (let i = 0; i < Q.baubles; i++) {
    const tier = tierData[1 + Math.floor(rng() * (tierData.length - 1))];
    const ang = tier.angleOfs + rng() * Math.PI * 2;
    const r = tier.maxR * (1.2 + rng() * 0.1);
    const y = tier.y - 0.05 - rng() * 0.16;
    const rad = 0.11 + rng() * 0.06;

    const metallic = rng() < 0.3;
    const color = metallic ? metals[Math.floor(rng() * metals.length)] : colors[Math.floor(rng() * colors.length)];
    const tex = metallic ? null : baubleTexture(Math.floor(rng() * 3), color);

    const mat = new THREE.MeshPhysicalMaterial({
      map: tex || null,
      color: tex ? 0xffffff : color,
      metalness: metallic ? 0.9 : 0.08,
      roughness: metallic ? 0.18 : 0.16,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
    });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(rad, 22, 18), mat);
    ball.position.set(Math.cos(ang) * r, y - rad, Math.sin(ang) * r);
    ball.castShadow = Q.shadows;

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(rad * 0.32, rad * 0.36, rad * 0.35, 10),
      new THREE.MeshStandardMaterial({ color: 0xd9a94e, metalness: 0.85, roughness: 0.3 })
    );
    cap.position.copy(ball.position).y += rad + rad * 0.12;
    const strLen = rad * 0.9;
    const str = new THREE.Mesh(
      new THREE.CylinderGeometry(0.006, 0.006, strLen, 5),
      new THREE.MeshStandardMaterial({ color: 0xb0452f, roughness: 0.9 })
    );
    str.position.copy(cap.position).y += strLen / 2;
    group.add(ball, cap, str);
  }
  scene.add(group);
}

/* ---------- 灯串 ---------- */
function buildLights(scene, Q, tierData) {
  const N = Q.lights;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const phase = new Float32Array(N);
  const palette = [
    [1.0, 0.72, 0.35], [1.0, 0.4, 0.34], [1.0, 0.86, 0.5],
    [0.5, 0.9, 0.62], [0.55, 0.72, 1.0],
  ];
  for (let i = 0; i < N; i++) {
    const tier = tierData[Math.floor((i / N) * tierData.length)];
    const ang = tier.angleOfs + (i * 2.399) % (Math.PI * 2);
    const r = radiusAt(tier.t) * 1.15 + 0.26 + Math.random() * 0.06;
    const y = tier.y + 0.03 + Math.random() * 0.13;
    pos[i * 3] = Math.cos(ang) * r;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = Math.sin(ang) * r;
    const c = palette[Math.floor(Math.random() * palette.length)];
    col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
    phase[i] = Math.random() * Math.PI * 2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
  g.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPix: { value: 1 } },
    vertexShader: `
      attribute vec3 aColor; attribute float aPhase;
      uniform float uTime; uniform float uPix;
      varying vec3 vColor; varying float vTw;
      void main(){
        vColor = aColor;
        vTw = 0.72 + 0.28 * sin(uTime * 2.1 + aPhase);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = min(uPix * 170.0 * vTw / -mv.z, 26.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vColor; varying float vTw;
      void main(){
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        float halo = smoothstep(0.5, 0.12, d);
        float core = smoothstep(0.18, 0.0, d);
        vec3 col = vColor * (0.8 + 0.2 * vTw) + vec3(1.0, 0.95, 0.85) * core * 0.7;
        gl_FragColor = vec4(col * (0.8 + 0.2 * vTw), halo * 0.75);
      }`,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  scene.add(pts);

  const warmLights = [];
  if (Q.innerLights > 0) {
    for (let i = 0; i < Q.innerLights; i++) {
      const l = new THREE.PointLight(0xffc37a, 1.6, 3.4, 2);
      const a = (i / Q.innerLights) * Math.PI * 2;
      const r = 0.5 + (i % 2) * 0.55;
      const y = 0.9 + (i / Q.innerLights) * 2.6;
      l.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      scene.add(l);
      warmLights.push(l);
    }
  }
  return { mat: m, warmLights };
}

/* ---------- 树顶星星 ---------- */
function buildStar(scene, Q) {
  const shape = new THREE.Shape();
  const spikes = 5, R1 = 0.34, R2 = 0.14;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? R1 : R2;
    const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 3 });
  geo.center();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffd98a, metalness: 0.7, roughness: 0.22,
    emissive: 0xffb840, emissiveIntensity: 1.1,
  });
  const star = new THREE.Mesh(geo, mat);
  const yTop = TREE.yBase + TREE.height + 0.52;
  star.position.y = yTop;
  star.castShadow = Q.shadows;
  scene.add(star);

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowSprite("255,214,140", 256), transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  halo.scale.setScalar(1.8);
  halo.position.y = yTop;
  scene.add(halo);

  const l = new THREE.PointLight(0xffd080, 4.0, 6, 2);
  l.position.y = yTop;
  scene.add(l);

  return { star, halo, yTop };
}

/* ---------- 汇总（主树） ---------- */
export function createTree(scene, Q, rng) {
  // 初始树身干净（无预置挂饰），每条祝福挂一个用户所选载体
  const { group, tierData, needleMat } = buildTree(scene, Q, rng);
  const lights = buildLights(scene, Q, tierData);
  const star = buildStar(scene, Q);
  return { group, tierData, lights, star, needleMat };
}

/* ---------- 远景精致小树（同工艺简化版） ---------- */
export function makeMiniTree(matNeedle, matBranch, rng, needlesPerBranch = 46) {
  const g = new THREE.Group();
  const branchGeos = [];
  const needleMats = [];
  const H = 2.2, R = 0.85;
  // 小树干
  const trunk = new THREE.Mesh(
    taperedTube(new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.02, 0.4, 0),
    ]), 4, 6, (t) => 0.09 - t * 0.05, false),
    matBranch
  );
  g.add(trunk);
  const tiers = 7;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const y = 0.3 + t * H;
    const count = Math.round(5 + R * Math.pow(1 - t, 0.92) * 4);
    for (let b = 0; b < count; b++) {
      const a = rng() * Math.PI * 2;
      const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const len = (R * Math.pow(1 - t, 0.92) + 0.12) * (0.9 + rng() * 0.25);
      const droop = len * (0.24 + rng() * 0.12);
      const p0 = dir.clone().multiplyScalar(0.03).setY(y);
      const p1 = dir.clone().multiplyScalar(0.03 + len * 0.38).setY(y + len * 0.06);
      const p2 = dir.clone().multiplyScalar(0.03 + len * 0.78).setY(y + len * 0.03 - droop * 0.55);
      const p3 = dir.clone().multiplyScalar(0.03 + len).setY(y - droop);
      const curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
      branchGeos.push(taperedTube(curve, 6, 5, (u) => 0.016 * (1 - u * 0.7), false));
      sprinkle(needleMats, curve, Math.floor(needlesPerBranch * (0.72 + 0.28 * (1 - t))), rng, {});
      if (rng() < 0.7) {
        const sc = sideCurve(curve, 0.5 + rng() * 0.2, rng, len * 0.32);
        branchGeos.push(taperedTube(sc.curve, 4, 4, (u) => 0.012 * (1 - u * 0.7), false));
        sprinkle(needleMats, sc.curve, Math.floor(needlesPerBranch * 0.3), rng, {});
      }
    }
  }
  g.add(mergeGeos(branchGeos, matBranch));
  const needleGeo = new THREE.ConeGeometry(0.0065, 0.13, 5);
  needleGeo.translate(0, 0.05, 0);
  const needles = new THREE.InstancedMesh(needleGeo, matNeedle, needleMats.length);
  const dummy = new THREE.Object3D();
  needleMats.forEach((nm, idx) => {
    dummy.position.copy(nm.pos);
    dummy.quaternion.copy(nm.quat);
    dummy.scale.copy(nm.scale);
    dummy.updateMatrix();
    needles.setMatrixAt(idx, dummy.matrix);
    needles.setColorAt(idx, nm.color);
  });
  needles.instanceMatrix.needsUpdate = true;
  if (needles.instanceColor) needles.instanceColor.needsUpdate = true;
  g.add(needles);
  return g;
}
