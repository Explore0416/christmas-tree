// 环境场景：夜空、星星、月亮、雪地、飘雪、雪人、礼物、远景树
import * as THREE from "three";

/* ---------- 程序化纹理 ---------- */

function canvasTex(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function glowSprite(color = "255,236,170", size = 128) {
  return canvasTex(size, size, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, `rgba(${color},0.85)`);
    g.addColorStop(0.35, `rgba(${color},0.28)`);
    g.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  });
}

function snowflakeSprite() {
  return canvasTex(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
    g.addColorStop(0, "rgba(255,255,255,0.95)");
    g.addColorStop(0.5, "rgba(255,255,255,0.55)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(32, 32, 30, 0, Math.PI * 2); ctx.fill();
  });
}

function barkTexture() {
  const t = canvasTex(256, 512, (ctx, w, h) => {
    ctx.fillStyle = "#6e4a30";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const x = Math.random() * w;
      const ww = 3 + Math.random() * 10;
      const hh = 40 + Math.random() * 200;
      const y = Math.random() * h;
      const shade = 40 + Math.random() * 40;
      ctx.fillStyle = `rgba(${shade + 30},${shade + 8},${shade - 12},${0.25 + Math.random() * 0.3})`;
      ctx.beginPath();
      if (ctx.ellipse) ctx.ellipse(x, y, ww, hh / 2, (Math.random() - 0.5) * 0.2, 0, Math.PI * 2);
      else ctx.arc(x, y, ww, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 26; i++) {
      ctx.strokeStyle = `rgba(52,32,18,${0.35 + Math.random() * 0.3})`;
      ctx.lineWidth = 2 + Math.random() * 3;
      ctx.beginPath();
      let x = Math.random() * w;
      ctx.moveTo(x, 0);
      for (let y = 0; y < h; y += 24) { x += (Math.random() - 0.5) * 10; ctx.lineTo(x, y); }
      ctx.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* ---------- 天空 / 星星 / 月亮 ---------- */

function buildSky(scene) {
  const geo = new THREE.SphereGeometry(70, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {},
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      varying vec3 vP;
      void main(){
        float hgt = normalize(vP).y;
        vec3 top = vec3(0.045, 0.055, 0.16);
        vec3 mid = vec3(0.14, 0.16, 0.34);
        vec3 hor = vec3(0.30, 0.24, 0.38);
        vec3 col = hgt > 0.25 ? mix(mid, top, smoothstep(0.25, 0.9, hgt))
                              : mix(hor, mid, smoothstep(-0.1, 0.25, hgt));
        float warm = smoothstep(0.35, -0.15, hgt);
        col = mix(col, vec3(0.42, 0.26, 0.30), warm * 0.35);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(geo, mat);
  sky.renderOrder = -10;
  scene.add(sky);

  // 星星
  const N = 700;
  const pos = new Float32Array(N * 3), phase = new Float32Array(N), size = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(Math.random() * 0.85 + 0.08);
    const r = 62;
    pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    pos[i * 3 + 1] = r * Math.cos(ph);
    pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    phase[i] = Math.random() * Math.PI * 2;
    size[i] = 0.5 + Math.random() * 1.4;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
  g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      attribute float aPhase; attribute float aSize; uniform float uTime; varying float vA;
      void main(){
        vA = 0.55 + 0.45 * sin(uTime * 1.6 + aPhase);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * 2.6;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying float vA;
      void main(){
        vec2 c = gl_PointCoord - 0.5; float d = length(c);
        float a = smoothstep(0.5, 0.08, d) * vA;
        gl_FragColor = vec4(vec3(0.92, 0.95, 1.0), a);
      }`,
  });
  const stars = new THREE.Points(g, m);
  scene.add(stars);
  return { stars };
}

function buildMoon(scene) {
  const grp = new THREE.Group();
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(2.2, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xfff3d6, fog: false })
  );
  grp.add(moon);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowSprite("255,238,200", 256), transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  halo.scale.setScalar(14);
  grp.add(halo);
  grp.position.set(-24, 20, -34);
  scene.add(grp);
}

/* ---------- 雪地 ---------- */

function buildGround(scene, Q) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x9fb0d0, roughness: 1.0, metalness: 0.0,
  });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(62, 56), mat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = Q.shadows;
  scene.add(ground);

  // 地面细闪（精致模式）
  if (Q.sparkle) {
    const N = 260;
    const pos = new Float32Array(N * 3), phase = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const r = 2 + Math.random() * 14;
      const a = Math.random() * Math.PI * 2;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = 0.02 + Math.random() * 0.03;
      pos[i * 3 + 2] = Math.sin(a) * r;
      phase[i] = Math.random() * Math.PI * 2;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `
        attribute float aPhase; uniform float uTime; varying float vA;
        void main(){
          vA = max(0.0, sin(uTime * 1.3 + aPhase));
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = 3.2;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying float vA;
        void main(){
          vec2 c = gl_PointCoord - 0.5;
          float a = smoothstep(0.5, 0.1, length(c)) * vA * 0.85;
          gl_FragColor = vec4(vec3(1.0), a);
        }`,
    });
    scene.add(new THREE.Points(g, m));
    return { ground, sparkles: m };
  }
  return { ground };
}

/* ---------- 飘雪 ---------- */

function buildSnowfall(scene, Q) {
  const N = Q.snowCount;
  const pos = new Float32Array(N * 3);
  const seed = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 44;
    pos[i * 3 + 1] = Math.random() * 13;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 44;
    seed[i] = Math.random() * 1000;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uMap: { value: snowflakeSprite() },
      uSize: { value: Q.snowSize },
    },
    vertexShader: `
      attribute float aSeed; uniform float uTime; uniform float uSize;
      varying float vA;
      void main(){
        vec3 p = position;
        float fall = mod(p.y - uTime * (0.55 + fract(aSeed * 0.017) * 0.5), 13.0);
        p.y = fall;
        p.x += sin(uTime * 0.7 + aSeed) * 0.55;
        p.z += cos(uTime * 0.5 + aSeed * 1.3) * 0.55;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vA = smoothstep(0.0, 0.6, fall) * (0.75 + 0.25 * sin(aSeed + uTime)) * smoothstep(1.3, 3.6, -mv.z);
        gl_PointSize = min(uSize * (300.0 / -mv.z) * (0.6 + fract(aSeed * 0.031) * 0.7), 20.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform sampler2D uMap; varying float vA;
      void main(){
        vec4 s = texture2D(uMap, gl_PointCoord);
        gl_FragColor = vec4(vec3(0.97), s.a * vA * 0.3);
      }`,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  scene.add(pts);
  return m;
}

/* ---------- 雪人 ---------- */

function buildSnowman(scene, Q) {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f7ff, roughness: 0.75 });
  const black = new THREE.MeshStandardMaterial({ color: 0x2a2a33, roughness: 0.5 });
  const orange = new THREE.MeshStandardMaterial({ color: 0xf09b3f, roughness: 0.6 });
  const red = new THREE.MeshStandardMaterial({ color: 0xd8453f, roughness: 0.55 });

  const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.52, 24, 20), white);
  b1.position.y = 0.5;
  const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 20), white);
  b2.position.y = 1.16;
  const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.25, 24, 20), white);
  b3.position.y = 1.66;
  [b1, b2, b3].forEach((m) => { m.castShadow = Q.shadows; g.add(m); });

  // 眼睛 & 鼻子
  const eyeGeo = new THREE.SphereGeometry(0.032, 10, 10);
  const e1 = new THREE.Mesh(eyeGeo, black); e1.position.set(-0.09, 1.74, 0.215);
  const e2 = new THREE.Mesh(eyeGeo, black); e2.position.set(0.09, 1.74, 0.215);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.19, 12), orange);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.66, 0.33);
  g.add(e1, e2, nose);

  // 围巾
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.055, 10, 22), red);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.46;
  scarf.scale.set(1, 1, 1.15);
  g.add(scarf);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.05), red);
  tail.position.set(0.17, 1.26, 0.16);
  tail.rotation.z = 0.25;
  g.add(tail);

  // 树枝手
  const twig = new THREE.MeshStandardMaterial({ color: 0x6e4a30, roughness: 1 });
  const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.012, 0.62, 6), twig);
  armL.position.set(-0.44, 1.62, 0);
  armL.rotation.z = Math.PI / 2.6;
  const armR = armL.clone();
  armR.position.x = 0.44;
  armR.rotation.z = -Math.PI / 2.6;
  g.add(armL, armR);

  // 红色小帽
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.22, 18), red);
  hat.position.y = 1.93;
  const brim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.035, 8, 20), red);
  brim.rotation.x = Math.PI / 2;
  brim.position.y = 1.84;
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), white);
  pom.position.y = 2.05;
  g.add(hat, brim, pom);

  // 纽扣
  for (let i = 0; i < 2; i++) {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), black);
    btn.position.set(0, 1.28 - i * 0.18, 0.33 - i * 0.03);
    g.add(btn);
  }

  g.position.set(4.4, 0, -3.6);
  g.rotation.y = -0.2;
  scene.add(g);
  return g;
}

/* ---------- 礼物盒 ---------- */

function buildGifts(scene, Q, rng) {
  const palette = ["#d8453f", "#e6b84c", "#4a7bd0", "#7fbf7f", "#e88aab", "#c9b6f0"];
  const group = new THREE.Group();
  const n = 6;
  for (let i = 0; i < n; i++) {
    const w = 0.34 + rng() * 0.3;
    const h = 0.24 + rng() * 0.26;
    const color = palette[Math.floor(rng() * palette.length)];
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, w),
      new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.05 })
    );
    const ribbonC = i % 2 ? "#f6e7b2" : "#ffffff";
    const rib = new THREE.MeshStandardMaterial({ color: ribbonC, roughness: 0.4 });
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(w * 1.04, h * 1.02, w * 0.14), rib);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.14, h * 1.02, w * 1.04), rib);
    const bow = new THREE.Mesh(new THREE.TorusGeometry(w * 0.09, w * 0.028, 8, 14), rib);
    bow.position.y = h / 2 + w * 0.03;
    bow.rotation.x = Math.PI / 2;
    const sub = new THREE.Group();
    sub.add(box, r1, r2, bow);
    const a = rng() * Math.PI * 2;
    const r = 1.75 + rng() * 0.75;
    sub.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
    sub.rotation.y = rng() * Math.PI;
    box.castShadow = Q.shadows;
    group.add(sub);
  }
  scene.add(group);
}

/* ---------- 汇总 ---------- */

export function buildEnvironment(scene, Q, rng) {
  const { stars } = buildSky(scene);
  buildMoon(scene);
  const groundR = buildGround(scene, Q);
  const snow = buildSnowfall(scene, Q);
  buildSnowman(scene, Q);
  buildGifts(scene, Q, rng);
  return { stars, snow, ground: groundR.ground };
}

export { barkTexture, canvasTex };
