import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// ---------------------------------------------------------------------------
// Renderer: 720x1280 vertical, soft shadows, ACES tone mapping
// ---------------------------------------------------------------------------
const W = 720;
const H = 1280;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

// ---------------------------------------------------------------------------
// Scene + camera (camera is fixed by spec)
// ---------------------------------------------------------------------------
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05030d);
scene.fog = new THREE.FogExp2(0x05030d, 0.026);

const camera = new THREE.PerspectiveCamera(40, W / H, 0.1, 100);
camera.position.set(0, 3.5, 14);
camera.lookAt(0, 2.5, 0);

// ---------------------------------------------------------------------------
// Cheap neon environment map so the glossy floor and metal props get reflections
// ---------------------------------------------------------------------------
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x070516);

  const panels = [
    { color: 0xff3d8e, pos: [-7, 3, 0], rot: [0, Math.PI / 2, 0] },
    { color: 0x2ee6ff, pos: [7, 3, 0], rot: [0, -Math.PI / 2, 0] },
    { color: 0xa855ff, pos: [0, 8, -4], rot: [-Math.PI / 2, 0, 0] },
    { color: 0xffb347, pos: [0, 1.5, 7], rot: [0, Math.PI, 0] },
  ];
  const envMeshes = panels.map((p) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 8),
      new THREE.MeshBasicMaterial({ color: p.color })
    );
    m.position.set(...p.pos);
    m.rotation.set(...p.rot);
    envScene.add(m);
    return m;
  });

  const rt = pmrem.fromScene(envScene, 0.03);
  scene.environment = rt.texture;
  scene.environmentIntensity = 0.55;

  envMeshes.forEach((m) => {
    m.geometry.dispose();
    m.material.dispose();
  });
  pmrem.dispose();
}

// ---------------------------------------------------------------------------
// Stage: dark glossy floor, back wall, neon decor
// ---------------------------------------------------------------------------
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(18, 96),
  new THREE.MeshStandardMaterial({
    color: 0x08080f,
    metalness: 0.92,
    roughness: 0.14,
    envMapIntensity: 1.0,
  })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const backWall = new THREE.Mesh(
  new THREE.PlaneGeometry(44, 22),
  new THREE.MeshStandardMaterial({
    color: 0x07051a,
    roughness: 0.85,
    metalness: 0.15,
  })
);
backWall.position.set(0, 10, -9);
backWall.receiveShadow = true;
scene.add(backWall);

// Glowing floor ring under the dancer (decor, not an actor)
const floorRing = new THREE.Mesh(
  new THREE.TorusGeometry(3.1, 0.06, 12, 96),
  new THREE.MeshStandardMaterial({
    color: 0x120a20,
    emissive: 0x2ee6ff,
    emissiveIntensity: 2.2,
    roughness: 0.3,
    metalness: 0.4,
  })
);
floorRing.rotation.x = -Math.PI / 2;
floorRing.position.set(0, 0.03, 0);
scene.add(floorRing);

// Vertical neon bars on the back wall
const wallBars = [];
for (let i = 0; i < 7; i++) {
  const bar = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 6.2, 0.16),
    new THREE.MeshStandardMaterial({
      color: 0x0d0a1c,
      emissive: [0xff3d8e, 0x2ee6ff, 0xa855ff, 0xffb347][i % 4],
      emissiveIntensity: 1.6,
      roughness: 0.4,
      metalness: 0.3,
    })
  );
  bar.position.set(-6 + i * 2, 4.2, -8.6);
  wallBars.push(bar);
  scene.add(bar);
}

// ---------------------------------------------------------------------------
// Lights: soft fill + rim, plus three coloured sweeping spotlights
// ---------------------------------------------------------------------------
scene.add(new THREE.HemisphereLight(0x4b3f7d, 0x0a0818, 0.55));
scene.add(new THREE.AmbientLight(0x241a3a, 0.6));

const rim = new THREE.DirectionalLight(0xbfd8ff, 1.1);
rim.position.set(-4, 7, -7);
scene.add(rim);

function makeSpot(color, intensity, angle) {
  const s = new THREE.SpotLight(color, intensity, 60, angle, 0.45, 1.5);
  s.castShadow = true;
  s.shadow.mapSize.set(1024, 1024);
  s.shadow.bias = -0.0006;
  s.shadow.camera.near = 1;
  s.shadow.camera.far = 45;
  s.target.position.set(0, 2.2, 0);
  scene.add(s, s.target);

  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 20, 14),
    new THREE.MeshBasicMaterial({ color })
  );
  scene.add(bulb);

  // Visible volumetric-ish beam cone (apex at origin, pointing +Z)
  const beamGeo = new THREE.ConeGeometry(0.3, 1, 28, 1, true);
  beamGeo.translate(0, -0.5, 0);
  beamGeo.rotateX(-Math.PI / 2);
  const beam = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  scene.add(beam);

  return { light: s, bulb, beam, baseIntensity: intensity };
}

const spots = [
  { ...makeSpot(0xff2d78, 1400, Math.PI / 7), cx: -2.6, cz: 3.4, rx: 2.4, rz: 1.6, y: 7.4, speed: 0.75, phase: 0.0 },
  { ...makeSpot(0x2ee6ff, 1250, Math.PI / 7), cx: 2.6, cz: 4.0, rx: 2.2, rz: 1.8, y: 7.0, speed: -0.62, phase: 2.2 },
  { ...makeSpot(0xa855ff, 1100, Math.PI / 6), cx: 0.0, cz: 5.0, rx: 3.2, rz: 2.0, y: 8.0, speed: 0.5, phase: 4.1 },
];

const _aim = new THREE.Vector3();
function updateSpot(s, t, beat) {
  const a = t * s.speed + s.phase;
  const x = s.cx + Math.cos(a) * s.rx;
  const z = s.cz + Math.sin(a) * s.rz;
  s.light.position.set(x, s.y, z);
  s.bulb.position.set(x, s.y, z);

  const tx = Math.sin(a * 0.8) * 1.1;
  const ty = 2.2 + Math.sin(t * 1.4 + s.phase) * 0.5;
  const tz = Math.cos(a * 0.6) * 0.8;
  s.light.target.position.set(tx, ty, tz);
  s.light.target.updateMatrixWorld();

  _aim.set(tx, ty, tz).sub(s.light.position);
  const len = _aim.length() || 1;
  s.beam.position.copy(s.light.position);
  s.beam.lookAt(tx, ty, tz);
  s.beam.scale.set(1, 1, len);
  s.beam.material.opacity = 0.07 + 0.05 * (0.5 + 0.5 * Math.sin(t * 4 + s.phase));

  s.light.intensity = s.baseIntensity * (0.8 + 0.35 * beat);
}

// ---------------------------------------------------------------------------
// Emissive props: bouncing balls, spinning rings, floating cubes, disco ball
// ---------------------------------------------------------------------------
const actors = [];

// Deterministic pseudo-random values (no Math.random anywhere)
const seed = (i) => {
  const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

// 4 bouncing neon balls
for (let i = 0; i < 4; i++) {
  const hue = [0xff3d8e, 0x2ee6ff, 0xffd23d, 0xa855ff][i];
  const r = 0.26 + seed(i) * 0.12;
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(r, 28, 20),
    new THREE.MeshStandardMaterial({
      color: 0x12121f,
      emissive: hue,
      emissiveIntensity: 1.4,
      roughness: 0.3,
      metalness: 0.25,
    })
  );
  ball.castShadow = true;
  ball.userData = {
    kind: 'ball',
    x: -1.9 + i * 1.27,
    z: 1.3 + seed(i + 9) * 1.1,
    speed: 2.1 + seed(i + 3) * 1.3,
    phase: seed(i + 5) * Math.PI * 2,
    baseR: r,
  };
  scene.add(ball);
  actors.push(ball);
}

// 3 spinning neon rings
for (let i = 0; i < 3; i++) {
  const hue = [0x2ee6ff, 0xff2d78, 0x3dffd2][i];
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.45 + i * 0.13, 0.05, 18, 56),
    new THREE.MeshStandardMaterial({
      color: 0x0a0a18,
      emissive: hue,
      emissiveIntensity: 2.0,
      roughness: 0.28,
      metalness: 0.55,
    })
  );
  ring.castShadow = true;
  ring.userData = {
    kind: 'ring',
    x: -1.3 + i * 1.3,
    y: 4.5 + seed(i + 20) * 0.4,
    z: -0.6 - seed(i + 21) * 0.7,
    spin: 1.5 + seed(i + 22) * 1.1,
    phase: seed(i + 23) * Math.PI * 2,
  };
  scene.add(ring);
  actors.push(ring);
}

// 4 floating emissive cubes
for (let i = 0; i < 4; i++) {
  const hue = [0xffa63d, 0x3dffd2, 0xc23dff, 0x3d8aff][i];
  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.38, 0.38),
    new THREE.MeshStandardMaterial({
      color: 0x101020,
      emissive: hue,
      emissiveIntensity: 1.3,
      roughness: 0.35,
      metalness: 0.35,
    })
  );
  cube.castShadow = true;
  cube.userData = {
    kind: 'cube',
    x: -2.1 + i * 1.4,
    y: 2.6 + seed(i + 40) * 1.2,
    z: -1.7 + seed(i + 41) * 0.9,
    bob: 0.28 + seed(i + 42) * 0.28,
    speed: 1.1 + seed(i + 43) * 0.8,
    phase: seed(i + 44) * Math.PI * 2,
    spinX: 0.7 + seed(i + 45) * 0.8,
    spinY: 0.9 + seed(i + 46) * 1.0,
  };
  scene.add(cube);
  actors.push(cube);
}

// 1 overhead disco ball
const disco = new THREE.Mesh(
  new THREE.IcosahedronGeometry(0.72, 2),
  new THREE.MeshStandardMaterial({
    color: 0xdfe6ff,
    emissive: 0x6a5cff,
    emissiveIntensity: 0.5,
    metalness: 1.0,
    roughness: 0.12,
    flatShading: true,
  })
);
disco.castShadow = true;
disco.userData = { kind: 'disco', x: 0, y: 6.1, z: -1.4 };
scene.add(disco);
actors.push(disco);

// ---------------------------------------------------------------------------
// Load the dancer
// ---------------------------------------------------------------------------
const gltf = await new GLTFLoader().loadAsync('/assets/RobotExpressive.glb');
const dancer = gltf.scene;
dancer.traverse((o) => {
  if (o.isMesh) {
    o.castShadow = true;
    o.receiveShadow = true;
    o.frustumCulled = false; // safe against pose-moved bounding spheres
  }
});
scene.add(dancer);

const mixer = new THREE.AnimationMixer(dancer);
mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations, 'Dance')).play();

// Root bone (hips) used to keep the dancer centred in frame: the Dance clip
// carries root translation, so we cancel/limit it every frame.
let rootBone = null;
dancer.traverse((o) => {
  if (!rootBone && o.isSkinnedMesh && o.skeleton && o.skeleton.bones.length) {
    rootBone = o.skeleton.bones[0];
  }
});
if (!rootBone) {
  dancer.traverse((o) => {
    if (!rootBone && /hip/i.test(o.name)) rootBone = o;
  });
}
if (!rootBone) rootBone = dancer;

const _wp = new THREE.Vector3();
function keepInFrame() {
  dancer.updateMatrixWorld(true);
  rootBone.getWorldPosition(_wp);

  const tx = THREE.MathUtils.clamp(_wp.x, -0.7, 0.7);
  const ty = THREE.MathUtils.clamp(_wp.y, 1.2, 4.2);
  const tz = THREE.MathUtils.clamp(_wp.z, -0.6, 0.6);

  dancer.position.x += tx - _wp.x;
  dancer.position.y += ty - _wp.y;
  dancer.position.z += tz - _wp.z;

  dancer.updateMatrixWorld(true);
}

// ---------------------------------------------------------------------------
// Exports + deterministic frame driver
// ---------------------------------------------------------------------------
window.actors = actors;
window.dancer = dancer;
window.camera = camera;
window.DURATION = 8;

window.renderFrame = (t) => {
  mixer.setTime(t);
  keepInFrame();

  // Disco pulse (16 beats over 8 s)
  const beat = 0.5 + 0.5 * Math.sin(t * Math.PI * 4);

  // Sweeping spotlights
  for (const s of spots) updateSpot(s, t, beat);

  // Decor pulses
  floorRing.material.emissiveIntensity = 1.6 + beat * 1.6;
  floorRing.rotation.z = t * 0.25;
  for (let i = 0; i < wallBars.length; i++) {
    wallBars[i].material.emissiveIntensity =
      1.0 + 1.4 * (0.5 + 0.5 * Math.sin(t * 3 + i * 0.9));
  }

  // Props
  for (const prop of actors) {
    const u = prop.userData;

    if (u.kind === 'ball') {
      const bounce = Math.abs(Math.sin(t * u.speed + u.phase));
      prop.position.set(
        u.x + Math.sin(t * 0.7 + u.phase) * 0.2,
        u.baseR + bounce * 2.2,
        u.z
      );
      prop.scale.set(1 + bounce * 0.07, 1 - bounce * 0.11, 1 + bounce * 0.07);
      prop.rotation.y = t * 0.9 + u.phase;
      prop.material.emissiveIntensity = 1.0 + bounce * 1.3;
    } else if (u.kind === 'ring') {
      prop.rotation.set(
        t * u.spin + u.phase,
        Math.sin(t * 0.8 + u.phase) * 0.9,
        t * u.spin * 0.55
      );
      prop.position.set(
        u.x + Math.sin(t * 0.9 + u.phase) * 0.25,
        u.y + Math.sin(t * 1.2 + u.phase) * 0.28,
        u.z
      );
      prop.material.emissiveIntensity = 1.5 + beat * 1.2;
    } else if (u.kind === 'cube') {
      prop.rotation.set(
        t * u.spinX + u.phase,
        t * u.spinY,
        u.phase + t * 0.3
      );
      prop.position.set(
        u.x + Math.cos(t * 0.5 + u.phase) * 0.12,
        u.y + Math.sin(t * u.speed + u.phase) * u.bob,
        u.z
      );
      prop.material.emissiveIntensity = 1.0 + 0.8 * (0.5 + 0.5 * Math.sin(t * 2.4 + u.phase));
    } else if (u.kind === 'disco') {
      prop.rotation.y = t * 0.7;
      prop.rotation.x = Math.sin(t * 0.4) * 0.2;
      prop.position.set(u.x, u.y + Math.sin(t * 0.9) * 0.15, u.z);
      prop.material.emissiveIntensity = 0.35 + beat * 0.5;
    }
  }

  renderer.render(scene, camera);
};
