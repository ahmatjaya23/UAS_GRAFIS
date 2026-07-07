// ═══════════════════════════════════════════════════════════════
//  Simulasi Peluncuran Roket 3D — main.js
//  Grafika Komputer | Three.js r128
//  Memenuhi spesifikasi: Objek 3D, Texture Mapping, Lighting,
//  Kontrol Mouse, GUI, Particle System, Physics Engine
// ═══════════════════════════════════════════════════════════════

// ─── GLOBALS ─────────────────────────────────────────────────
let scene, camera, renderer, clock;
let rocket, rocketGroup;
let particles = [], smokeParticles = [], clouds = [];
let state = 'idle';
let altitude = 0, velocity = 0, simTime = 0;
let isDaytime = true;
let camAngleH = 0.45, camAngleV = 0.32, camDist = 30;
let isDragging = false, lastMX = 0, lastMY = 0;
let followRocket = false;
let countdownNum = 5, countdownInterval = null;
let shakeIntensity = 0;
let textures = {};

const canvas = document.getElementById('rocketCanvas');

// ─── TEXTURE LOADER ──────────────────────────────────────────
function loadTextures(callback) {
  const loader = new THREE.TextureLoader();
  let loaded = 0;
  const total = 3; // hanya 3 texture objek, skybox pakai shader
  const done = () => { loaded++; if (loaded >= total) callback(); };

  // Rocket body texture
  loader.load('textures/rocket_body.jpg',
    tex => { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; textures.rocketBody = tex; done(); },
    undefined, () => { textures.rocketBody = null; done(); }
  );

  // Ground texture
  loader.load('textures/ground.jpg',
    tex => { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(8, 8); textures.ground = tex; done(); },
    undefined, () => { textures.ground = null; done(); }
  );

  // Concrete texture
  loader.load('textures/concrete.jpg',
    tex => { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(3, 3); textures.concrete = tex; done(); },
    undefined, () => { textures.concrete = null; done(); }
  );
}

// ─── INIT ─────────────────────────────────────────────────────
function init() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87ceeb);
  scene.fog = new THREE.Fog(0xc8e8ff, 120, 600);

  camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 2000);
  clock  = new THREE.Clock();

  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.8;
  renderer.setClearColor(0x87ceeb, 1);

  // Load textures dulu, baru build scene
  loadTextures(() => {
    buildScene();
    setupLights();
    createSkybox();
    createStars();
    createClouds();
    updateCamera();
    setupEvents();
    animate();
  });

  document.getElementById('speedSlider').oninput = function () {
    document.getElementById('speedVal').textContent = this.value + 'x';
  };
}

// ─── SKYBOX ──────────────────────────────────────────────────
function createSkybox() {
  // Siang: atmospheric scattering shader (gradient realistis + matahari)
  const daySky = createDaySky();
  scene.add(daySky);
  scene.userData.sky = daySky;
  scene.userData.skyType = 'day';
  scene.background = null;
  renderer.setClearColor(0x87ceeb, 1);
}

function createDaySky() {
  const vertexShader = `
    varying vec3 vDir;
    void main() {
      vDir = normalize((modelMatrix * vec4(position, 0.0)).xyz);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      gl_Position.z = gl_Position.w;
    }
  `;
  const fragmentShader = `
    varying vec3 vDir;
    void main() {
      vec3 dir = normalize(vDir);
      float up = clamp(dir.y, 0.0, 1.0);
      float upSigned = dir.y;

      // Warna langit berlapis
      vec3 zenith  = vec3(0.05, 0.22, 0.60);   // biru tua atas
      vec3 mid     = vec3(0.15, 0.52, 0.90);   // biru cerah tengah
      vec3 horizon = vec3(0.70, 0.88, 1.00);   // putih biru horizon
      vec3 haze    = vec3(0.98, 0.92, 0.80);   // kekuningan horizon bawah

      vec3 sky = mix(horizon, mid,  smoothstep(0.0, 0.30, up));
      sky       = mix(sky,   zenith, smoothstep(0.30, 1.0, up));
      sky       = mix(haze,  sky,    smoothstep(0.0, 0.08, up));

      // Bawah horizon: tanah imajiner
      if (upSigned < 0.0) {
        sky = mix(sky, vec3(0.38, 0.46, 0.32), smoothstep(0.0, -0.3, upSigned));
      }

      // Matahari
      vec3 sunDir = normalize(vec3(0.55, 0.38, -0.74));
      float cosA  = dot(dir, sunDir);
      float sun   = smoothstep(0.9996, 0.9999, cosA);
      float glow1 = pow(max(0.0, cosA), 64.0) * 0.6;
      float glow2 = pow(max(0.0, cosA), 10.0) * 0.12;
      sky += vec3(1.0, 1.0, 0.88) * sun;
      sky += vec3(1.0, 0.80, 0.40) * glow1;
      sky += vec3(1.0, 0.65, 0.20) * glow2;

      // Sedikit haze di sekitar matahari
      float hazeSun = pow(max(0.0, cosA), 4.0) * 0.08;
      sky += vec3(1.0, 0.88, 0.70) * hazeSun;

      gl_FragColor = vec4(sky, 1.0);
    }
  `;
  const geo = new THREE.SphereGeometry(1500, 32, 20);
  const mat = new THREE.ShaderMaterial({
    vertexShader, fragmentShader,
    side: THREE.BackSide,
    depthWrite: false,
  });
  return new THREE.Mesh(geo, mat);
}

function createNightSky() {
  const vertexShader = `
    varying vec3 vDir;
    void main() {
      vDir = normalize((modelMatrix * vec4(position, 0.0)).xyz);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      gl_Position.z = gl_Position.w;
    }
  `;
  const fragmentShader = `
    varying vec3 vDir;
    void main() {
      vec3 dir = normalize(vDir);
      float up = dir.y;

      // Langit malam: gradient biru gelap ke hitam
      vec3 nightZenith  = vec3(0.01, 0.02, 0.08);
      vec3 nightMid     = vec3(0.02, 0.04, 0.12);
      vec3 nightHorizon = vec3(0.05, 0.08, 0.18);

      vec3 sky = mix(nightHorizon, nightMid,  smoothstep(0.0, 0.3,  clamp(up,0.0,1.0)));
      sky       = mix(sky, nightZenith,         smoothstep(0.3, 1.0,  clamp(up,0.0,1.0)));

      if (up < 0.0) sky = vec3(0.02, 0.03, 0.05);

      // Bulan
      vec3 moonDir = normalize(vec3(-0.5, 0.65, 0.3));
      float cosM   = dot(dir, moonDir);
      float moon   = smoothstep(0.9990, 0.9996, cosM);
      float moonGlow = pow(max(0.0, cosM), 20.0) * 0.15;
      sky += vec3(0.95, 0.95, 0.85) * moon;
      sky += vec3(0.70, 0.75, 0.85) * moonGlow;

      gl_FragColor = vec4(sky, 1.0);
    }
  `;
  const geo = new THREE.SphereGeometry(1500, 32, 20);
  const mat = new THREE.ShaderMaterial({
    vertexShader, fragmentShader,
    side: THREE.BackSide,
    depthWrite: false,
  });
  return new THREE.Mesh(geo, mat);
}


// ─── SCENE ────────────────────────────────────────────────────
function buildScene() {
  // Ground — dengan texture rumput
  const groundMat = new THREE.MeshStandardMaterial({
    map: textures.ground || null,
    color: textures.ground ? 0xffffff : 0x3d4a35,
    roughness: 0.95
  });
  const ground = new THREE.Mesh(new THREE.CylinderGeometry(120, 120, 0.6, 64), groundMat);
  ground.position.y = -0.3;
  ground.receiveShadow = true;
  scene.add(ground);

  // Concrete pad — dengan texture beton
  const concreteMat = new THREE.MeshStandardMaterial({
    map: textures.concrete || null,
    color: textures.concrete ? 0xffffff : 0x888888,
    roughness: 0.85
  });
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 0.35, 48), concreteMat);
  pad.position.y = 0.17;
  pad.receiveShadow = true;
  scene.add(pad);

  // Exhaust channels
  const chMat = new THREE.MeshStandardMaterial({ color: 0x222222 });
  const chGeo = new THREE.BoxGeometry(1.2, 0.4, 5);
  const ch1 = new THREE.Mesh(chGeo, chMat); ch1.position.y = 0.15; scene.add(ch1);
  const ch2 = new THREE.Mesh(chGeo, chMat); ch2.position.y = 0.15; ch2.rotation.y = Math.PI/2; scene.add(ch2);

  // Platform legs
  const legMat = new THREE.MeshStandardMaterial({
    map: textures.concrete || null,
    color: 0x555555, roughness: 0.6, metalness: 0.5
  });
  for (let i = 0; i < 4; i++) {
    const a = (i/4)*Math.PI*2 + Math.PI/4;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 3, 10), legMat);
    leg.position.set(Math.cos(a)*3, 1.5, Math.sin(a)*3);
    leg.castShadow = true;
    scene.add(leg);
  }

  // Platform deck
  const deck = new THREE.Mesh(
    new THREE.CylinderGeometry(3.5, 3.5, 0.25, 16),
    new THREE.MeshStandardMaterial({ map: textures.concrete || null, color: 0x666666, roughness: 0.7, metalness: 0.3 })
  );
  deck.position.y = 3;
  deck.castShadow = true; deck.receiveShadow = true;
  scene.add(deck);

  // Flame deflector ramp
  const ramp = new THREE.Mesh(
    new THREE.BoxGeometry(2, 0.15, 3.5),
    new THREE.MeshStandardMaterial({ color: 0x777777 })
  );
  ramp.position.set(0, 0.2, -3.5);
  ramp.rotation.x = -0.18;
  scene.add(ramp);

  buildTower(-5.5, 0, 0);

  const arm = new THREE.Mesh(
    new THREE.BoxGeometry(4, 0.2, 0.2),
    new THREE.MeshStandardMaterial({ color: 0xcc4400, metalness: 0.4 })
  );
  arm.position.set(-3.5, 8, 0);
  scene.add(arm);

  buildRocket();
}

function buildTower(x, y, z) {
  const tMat = new THREE.MeshStandardMaterial({
    map: textures.metal || null,
    color: textures.metal ? 0xffffff : 0xcc4400,
    roughness: 0.5, metalness: 0.4
  });
  const group = new THREE.Group();
  [[-0.7,-0.7],[0.7,-0.7],[-0.7,0.7],[0.7,0.7]].forEach(([cx,cz]) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 16, 8), tMat);
    col.position.set(cx, 8, cz); col.castShadow = true;
    group.add(col);
  });
  for (let h = 0; h <= 14; h += 2) {
    const br  = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 0.1), tMat); br.position.set(0,h,0); group.add(br);
    const br2 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.4), tMat); br2.position.set(0,h,0); group.add(br2);
  }
  for (let h = 0; h < 14; h += 4) {
    const diag = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.08), tMat);
    diag.position.set(0, h+1, 0); diag.rotation.z = Math.PI/4; group.add(diag);
  }
  group.position.set(x, y, z);
  scene.add(group);
}

// ─── ROCKET ───────────────────────────────────────────────────
function buildRocket() {
  rocketGroup = new THREE.Group();

  // Material dengan texture pada badan utama
  const bodyMat = new THREE.MeshStandardMaterial({
    map: textures.rocketBody || null,
    color: textures.rocketBody ? 0xffffff : 0xf2f2f2,
    roughness: 0.25, metalness: 0.1
  });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.25, metalness: 0.1 });
  const grayMat  = new THREE.MeshStandardMaterial({ color: 0xaaaaaa, roughness: 0.4, metalness: 0.2 });
  const redMat   = new THREE.MeshStandardMaterial({ color: 0xdd2222, roughness: 0.3 });
  const darkMat  = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.5 });
  const goldMat  = new THREE.MeshStandardMaterial({ color: 0xddaa22, roughness: 0.25, metalness: 0.7 });
  const blueMat  = new THREE.MeshStandardMaterial({ color: 0x1144cc, roughness: 0.3 });
  const winMat   = new THREE.MeshStandardMaterial({ color: 0x88ccff, emissive: 0x113355, emissiveIntensity: 0.5 });
  const nzMat    = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.5, metalness: 0.6 });
  const blMat    = new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.4, metalness: 0.7 });

  const add = (mesh, mat) => { mesh.castShadow = true; rocketGroup.add(mesh); return mesh; };

  // Stage 1 body — pakai texture
  const s1 = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.78, 5.5, 36), bodyMat);
  s1.position.y = 2.75; s1.castShadow = true; rocketGroup.add(s1);

  // Stage separator
  const sep = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.2, 36), grayMat);
  sep.position.y = 5.6; rocketGroup.add(sep);

  // Stage 2 body — pakai texture
  const s2 = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 4.5, 36), bodyMat);
  s2.position.y = 8.05; s2.castShadow = true; rocketGroup.add(s2);

  // Fairing transition
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.68, 1.8, 36), whiteMat)).position.y = 11.2;
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 2.2, 36), whiteMat)).position.y = 13.3;

  // Nose cone
  add(new THREE.Mesh(new THREE.ConeGeometry(0.56, 3.2, 36), whiteMat)).position.y = 16;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 14, 0, Math.PI*2, 0, Math.PI/2), grayMat);
  tip.position.y = 17.6;
  rocketGroup.add(tip);

  // Stripes & bands
  [1.5, 4.2, 7.2, 9.8].forEach(y => {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.785, 0.785, 0.2, 36), redMat);
    s.position.y = y; rocketGroup.add(s);
  });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 0.8, 36), blueMat); band.position.y = 6.8; rocketGroup.add(band);
  const gold = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.3, 36), goldMat); gold.position.y = 5.4; rocketGroup.add(gold);

  // Portholes
  for (let i = 0; i < 3; i++) {
    const angle = (i/3)*Math.PI*2;
    const win = new THREE.Mesh(new THREE.CircleGeometry(0.18, 18), winMat);
    win.position.set(Math.cos(angle)*0.73, 9.5, Math.sin(angle)*0.73);
    win.lookAt(Math.cos(angle)*10, 9.5, Math.sin(angle)*10);
    rocketGroup.add(win);
    const rim = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.23, 18), grayMat);
    rim.position.copy(win.position); rim.rotation.copy(win.rotation);
    rim.position.addScaledVector(new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)), 0.01);
    rocketGroup.add(rim);
  }

  // 4 sirip delta — simetris
  const BODY_R = 0.78;
  for (let i = 0; i < 4; i++) {
    const angle = (i/4)*Math.PI*2;
    const fg = new THREE.Group();
    const shape = new THREE.Shape();
    shape.moveTo(BODY_R,        0);
    shape.lineTo(BODY_R + 1.8,  0);
    shape.lineTo(BODY_R + 1.4,  0.5);
    shape.lineTo(BODY_R + 0.4,  3.0);
    shape.lineTo(BODY_R,        3.2);
    shape.closePath();
    const fin = new THREE.Mesh(
      new THREE.ExtrudeGeometry(shape, { depth:0.1, bevelEnabled:true, bevelThickness:0.03, bevelSize:0.03, bevelSegments:2 }),
      redMat
    );
    fin.position.z = -0.05;
    fin.castShadow = true;
    fg.add(fin);
    fg.position.set(0, 0.1, 0);
    fg.rotation.y = angle;
    rocketGroup.add(fg);
  }

  // Engine nozzles
  const cn = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 0.9, 16), nzMat); cn.position.y=-0.3; rocketGroup.add(cn);
  const cb = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.5, 16), blMat); cb.position.y=-0.7; rocketGroup.add(cb);
  for (let i=0; i<3; i++) {
    const a=(i/3)*Math.PI*2;
    const nz = new THREE.Mesh(new THREE.CylinderGeometry(0.18,0.26,0.8,14), nzMat); nz.position.set(Math.cos(a)*0.38,-0.2,Math.sin(a)*0.38); rocketGroup.add(nz);
    const bl = new THREE.Mesh(new THREE.CylinderGeometry(0.14,0.2,0.45,14), blMat); bl.position.set(Math.cos(a)*0.38,-0.56,Math.sin(a)*0.38); rocketGroup.add(bl);
  }
  const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.82,0.82,0.12,32), darkMat); shield.position.y=0.1; rocketGroup.add(shield);

  // Engine glow
  const engineGlow = new THREE.PointLight(0xff6600, 0, 12);
  engineGlow.position.y = -1.2;
  rocketGroup.add(engineGlow);
  scene.userData.engineGlow = engineGlow;

  rocket = rocketGroup;
  rocket.position.set(0, 3, 0);
  scene.add(rocket);
}

// ─── LIGHTS ───────────────────────────────────────────────────
function setupLights() {
  const ambient = new THREE.AmbientLight(0xffffff, 0.8);
  scene.add(ambient);
  scene.userData.ambient = ambient;

  const sun = new THREE.DirectionalLight(0xfff4e0, 1.8);
  sun.position.set(50, 100, 30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 300;
  sun.shadow.camera.left = -60; sun.shadow.camera.right = 60;
  sun.shadow.camera.top = 60; sun.shadow.camera.bottom = -60;
  scene.add(sun);
  scene.userData.sunLight = sun;

  const hemi = new THREE.HemisphereLight(0x87ceeb, 0x3d4a35, 0.6);
  scene.add(hemi);
  scene.userData.hemi = hemi;

  const fill = new THREE.DirectionalLight(0x334488, 0.3);
  fill.position.set(-20, 10, -10);
  scene.add(fill);
}

// ─── STARS ────────────────────────────────────────────────────
function createStars() {
  const count = 2500;
  const pos = new Float32Array(count*3);
  for (let i=0; i<count; i++) {
    const theta = Math.random()*Math.PI*2;
    const phi   = Math.acos(2*Math.random()-1);
    const r     = 800 + Math.random()*200;
    pos[i*3]   = r*Math.sin(phi)*Math.cos(theta);
    pos[i*3+1] = Math.abs(r*Math.sin(phi)*Math.sin(theta));
    pos[i*3+2] = r*Math.cos(phi);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos,3));
  const mat = new THREE.PointsMaterial({ color:0xffffff, size:2.2, sizeAttenuation:true, transparent:true, opacity:0 });
  scene.userData.stars = new THREE.Points(geo, mat);
  scene.add(scene.userData.stars);
}

// ─── CLOUDS ───────────────────────────────────────────────────
function createClouds() {
  const cMat = new THREE.MeshStandardMaterial({ color:0xffffff, transparent:true, opacity:0.85, roughness:1 });
  for (let i=0; i<10; i++) {
    const cg = new THREE.Group();
    for (let j=0; j<5+Math.floor(Math.random()*4); j++) {
      const blob = new THREE.Mesh(new THREE.SphereGeometry(3+Math.random()*5,10,8), cMat);
      blob.position.set((Math.random()-0.5)*14, (Math.random()-0.5)*4, (Math.random()-0.5)*8);
      blob.scale.y = 0.55+Math.random()*0.3;
      cg.add(blob);
    }
    const a=(i/10)*Math.PI*2; const d=45+Math.random()*55;
    cg.position.set(Math.cos(a)*d, 50+Math.random()*30, Math.sin(a)*d);
    cg.userData.baseY = cg.position.y;
    cg.userData.driftAngle = Math.random()*Math.PI*2;
    cg.userData.driftSpeed = 0.008+Math.random()*0.012;
    scene.add(cg);
    clouds.push(cg);
  }
}

// ─── CAMERA ───────────────────────────────────────────────────
function updateCamera() {
  const targetY = followRocket ? (rocket.position.y+5) : 5;
  camera.position.set(
    Math.sin(camAngleH)*Math.cos(camAngleV)*camDist,
    Math.sin(camAngleV)*camDist+targetY,
    Math.cos(camAngleH)*Math.cos(camAngleV)*camDist
  );
  camera.lookAt(0, targetY, 0);
}

// ─── EVENTS ───────────────────────────────────────────────────
function setupEvents() {
  canvas.addEventListener('mousedown', e => { isDragging=true; lastMX=e.clientX; lastMY=e.clientY; });
  window.addEventListener('mouseup',   () => isDragging=false);
  window.addEventListener('mousemove', e => {
    if (!isDragging) return;
    camAngleH -= (e.clientX-lastMX)*0.008;
    camAngleV  = Math.max(0.05, Math.min(1.35, camAngleV+(e.clientY-lastMY)*0.006));
    lastMX=e.clientX; lastMY=e.clientY;
  });
  canvas.addEventListener('wheel', e => {
    camDist = Math.max(5, Math.min(120, camDist+e.deltaY*0.06));
  }, {passive:true});
  canvas.addEventListener('touchstart', e => {
    if(e.touches.length===1){ isDragging=true; lastMX=e.touches[0].clientX; lastMY=e.touches[0].clientY; }
  });
  window.addEventListener('touchend',  () => isDragging=false);
  window.addEventListener('touchmove', e => {
    if(!isDragging||e.touches.length!==1) return;
    camAngleH -= (e.touches[0].clientX-lastMX)*0.01;
    camAngleV  = Math.max(0.05,Math.min(1.35,camAngleV+(e.touches[0].clientY-lastMY)*0.008));
    lastMX=e.touches[0].clientX; lastMY=e.touches[0].clientY;
  },{passive:true});
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth/window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
}

// ─── LAUNCH CONTROL ───────────────────────────────────────────
function launchRocket() {
  if (state !== 'idle') return;
  state='countdown'; countdownNum=5;
  document.getElementById('btnLaunch').disabled=true;
  document.getElementById('statusText').textContent='Hitung Mundur...';
  document.getElementById('statusText').style.color='#ff7043';
  const cd = document.getElementById('countdown');
  cd.style.display='block'; cd.textContent=5;

  countdownInterval = setInterval(() => {
    countdownNum--;
    if (countdownNum > 0) { cd.textContent=countdownNum; }
    else {
      clearInterval(countdownInterval);
      cd.textContent='GO!';
      setTimeout(() => cd.style.display='none', 900);
      state='launching'; followRocket=true; shakeIntensity=0.12;
      scene.userData.engineGlow.intensity=6;
      document.getElementById('statusText').textContent='Meluncur!';
      document.getElementById('statusText').style.color='#ff5722';
    }
  }, 1000);
}

function resetRocket() {
  state='idle'; followRocket=false;
  altitude=0; velocity=0; simTime=0;
  rocket.position.set(0,3,0); rocket.rotation.set(0,0,0);
  particles.forEach(p=>scene.remove(p.mesh));      particles=[];
  smokeParticles.forEach(p=>scene.remove(p.mesh)); smokeParticles=[];
  if(countdownInterval) clearInterval(countdownInterval);
  document.getElementById('countdown').style.display='none';
  document.getElementById('btnLaunch').disabled=false;
  document.getElementById('statusText').textContent='Siap Meluncur';
  document.getElementById('statusText').style.color='#4fc3f7';
  document.getElementById('altText').textContent='Ketinggian: 0 m';
  document.getElementById('velText').textContent='Kecepatan: 0 m/s';
  document.getElementById('timeText').textContent='Waktu: 0 s';
  scene.userData.engineGlow.intensity=0;
  shakeIntensity=0; camDist=30;
  if (!isDaytime) toggleDay();
}

function toggleDay() {
  isDaytime = !isDaytime;
  const btn = document.getElementById('btnDay');

  // Hapus sky lama dari scene
  if (scene.userData.sky) {
    scene.remove(scene.userData.sky);
    scene.userData.sky.geometry.dispose();
    scene.userData.sky.material.dispose();
  }

  if (isDaytime) {
    // Buat sky siang baru
    const daySky = createDaySky();
    scene.add(daySky);
    scene.userData.sky = daySky;
    scene.background = null;
    renderer.setClearColor(0x87ceeb, 1);
    scene.fog = new THREE.Fog(0xc8e8ff, 120, 600);
    scene.userData.sunLight.intensity = 1.8;
    scene.userData.ambient.intensity  = 0.8;
    scene.userData.ambient.color.set(0xffffff);
    scene.userData.hemi.intensity = 0.6;
    scene.userData.stars.material.opacity = 0;
    renderer.toneMappingExposure = 0.8;
    btn.textContent = '☀️ Mode Siang';
  } else {
    // Buat sky malam baru
    const nightSky = createNightSky();
    scene.add(nightSky);
    scene.userData.sky = nightSky;
    scene.background = null;
    renderer.setClearColor(0x01020a, 1);
    scene.fog = new THREE.Fog(0x010208, 150, 700);
    scene.userData.sunLight.intensity = 0.05;
    scene.userData.ambient.intensity  = 0.25;
    scene.userData.ambient.color.set(0x0a1530);
    scene.userData.hemi.intensity = 0.12;
    scene.userData.stars.material.opacity = 0.95;
    renderer.toneMappingExposure = 1.3;
    btn.textContent = '🌙 Mode Malam';
  }
}

// ─── PARTICLES ────────────────────────────────────────────────
function spawnFire() {
  const coreSize  = 0.18 + Math.random()*0.22;
  const outerSize = 0.25 + Math.random()*0.35;
  const a = Math.random()*Math.PI*2;
  const r = Math.random()*0.28;

  // Core (putih/kuning)
  const core = new THREE.Mesh(
    new THREE.ConeGeometry(coreSize, coreSize*3.5, 7, 1, true),
    new THREE.MeshBasicMaterial({ color:new THREE.Color(1,1,0.85), transparent:true, opacity:0.95, side:THREE.DoubleSide })
  );
  core.position.copy(rocket.position);
  core.position.y -= 0.8;
  core.position.x += Math.cos(a)*r;
  core.position.z += Math.sin(a)*r;
  core.rotation.z = (Math.random()-0.5)*0.3;
  scene.add(core);
  particles.push({ mesh:core, life:1, maxLife:0.18+Math.random()*0.15,
    vy:-(7+Math.random()*10), vx:(Math.random()-0.5)*1.2, vz:(Math.random()-0.5)*1.2 });

  // Outer flame (oranye/merah)
  const outer = new THREE.Mesh(
    new THREE.ConeGeometry(outerSize, outerSize*4.5, 8, 1, true),
    new THREE.MeshBasicMaterial({ color:new THREE.Color(1,0.2,0.02), transparent:true, opacity:0.82, side:THREE.DoubleSide })
  );
  outer.position.copy(rocket.position);
  outer.position.y -= 1.1;
  outer.position.x += (Math.random()-0.5)*0.4;
  outer.position.z += (Math.random()-0.5)*0.4;
  outer.rotation.z = (Math.random()-0.5)*0.4;
  scene.add(outer);
  particles.push({ mesh:outer, life:1, maxLife:0.22+Math.random()*0.18,
    vy:-(4+Math.random()*7), vx:(Math.random()-0.5)*1.8, vz:(Math.random()-0.5)*1.8 });
}

function spawnSmoke() {
  const g = 0.3+Math.random()*0.4;
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.5+Math.random()*0.8, 7, 7),
    new THREE.MeshStandardMaterial({ color:new THREE.Color(g,g,g), transparent:true, opacity:0.5, roughness:1 })
  );
  mesh.position.copy(rocket.position);
  mesh.position.y -= 1.0;
  mesh.position.x += (Math.random()-0.5)*0.6;
  mesh.position.z += (Math.random()-0.5)*0.6;
  scene.add(mesh);
  smokeParticles.push({ mesh, life:1, maxLife:2+Math.random()*2,
    vy:-(0.3+Math.random()*1.2), vx:(Math.random()-0.5)*2.5, vz:(Math.random()-0.5)*2.5, growRate:1.012 });
}

// ─── ANIMATE ──────────────────────────────────────────────────
function animate() {
  requestAnimationFrame(animate);
  const dt    = Math.min(clock.getDelta(), 0.05);
  const speed = parseFloat(document.getElementById('speedSlider').value);

  // Cloud drift
  clouds.forEach((c,i) => {
    c.userData.driftAngle += c.userData.driftSpeed*dt;
    c.position.x += Math.cos(c.userData.driftAngle)*0.012;
    c.position.z += Math.sin(c.userData.driftAngle)*0.012;
    c.position.y  = c.userData.baseY + Math.sin(Date.now()*0.0004+i*1.2)*2;
  });

  if (state === 'launching') {
    const edt = dt*speed;
    simTime += edt;

    // Physics: Thrust - Gravity - Aerodynamic Drag
    const acc = 22 - 9.8 - (velocity*velocity*0.0008);
    velocity += acc*edt;
    altitude += velocity*edt;
    rocket.position.y = 3+altitude;
    rocket.rotation.z = Math.min(simTime*0.005, 0.06); // pitch-over

    document.getElementById('altText').textContent  = 'Ketinggian: '+Math.round(altitude*10)+' m';
    document.getElementById('velText').textContent  = 'Kecepatan: ' +Math.round(velocity*10)+' m/s';
    document.getElementById('timeText').textContent = 'Waktu: '     +Math.round(simTime)+' s';

    for (let i=0; i<8; i++) spawnFire();
    if (Math.random()<0.7) spawnSmoke();

    scene.userData.engineGlow.intensity = 5+Math.sin(simTime*50)*2;
    if (followRocket) camDist = Math.min(80, 30+altitude*0.08);
    shakeIntensity = Math.max(0, 0.1-altitude*0.0006);

    if (altitude > 800) {
      state='orbit';
      document.getElementById('statusText').textContent='Orbit Tercapai!';
      document.getElementById('statusText').style.color='#69f0ae';
      scene.userData.engineGlow.intensity=0;
      shakeIntensity=0;
    }
  }

  // Update fire particles
  particles = particles.filter(p => {
    p.life -= dt/p.maxLife;
    p.mesh.position.y += p.vy*dt;
    p.mesh.position.x += p.vx*dt;
    p.mesh.position.z += p.vz*dt;
    p.vy *= 0.97;
    p.mesh.material.opacity = p.life*0.85;
    p.mesh.scale.setScalar(1+(1-p.life)*2);
    if (p.life<=0){ scene.remove(p.mesh); return false; }
    return true;
  });

  // Update smoke particles
  smokeParticles = smokeParticles.filter(p => {
    p.life -= dt/p.maxLife;
    p.mesh.position.y += p.vy*dt;
    p.mesh.position.x += p.vx*dt;
    p.mesh.position.z += p.vz*dt;
    p.mesh.material.opacity = p.life*0.45;
    p.mesh.scale.setScalar(p.mesh.scale.x*(1+(p.growRate-1)*dt*60));
    if (p.life<=0){ scene.remove(p.mesh); return false; }
    return true;
  });

  updateCamera();
  if (shakeIntensity > 0) {
    camera.position.x += (Math.random()-0.5)*shakeIntensity;
    camera.position.y += (Math.random()-0.5)*shakeIntensity;
  }

  renderer.render(scene, camera);
}

// ─── EXPOSE & START ───────────────────────────────────────────
window.launchRocket = launchRocket;
window.resetRocket  = resetRocket;
window.toggleDay    = toggleDay;

init();
