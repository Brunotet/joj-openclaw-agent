import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// ---------------------------------------------------------------------------
// Renderer: 720x1280 vertical, soft shadows, ACES tone mapping
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(720, 1280);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
document.body.appendChild(renderer.domElement);

// ---------------------------------------------------------------------------
// Scene + camera
// ---------------------------------------------------------------------------
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05030f);
scene.fog = new THREE.FogExp2(0x05030f, 0.028);

const camera = new THREE.PerspectiveCamera(40, 720 / 1280, 0.1, 100);
camera.position.set(0, 3.5, 14);
camera.lookAt(0, 2.5, 0);

// ---------------------------------------------------------------------------
// Stage: dark glossy floor + subtle back wall
// ---------------------------------------------------------------------------
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(16, 64),
  new THREE.MeshStandardMaterial({
    color: 0x0a0a14,
    metalness: 0.9,
    roughness: 0.15,
    envMapIntensity: 0.6,
  })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const backWall = new THREE.Mesh(
  new THREE.PlaneGeometry(40, 20),
  new THREE.MeshStandardMaterial({ color: 0x07051a, roughness: 0.9, metalness: 0.1 })
);
backWall.position.set(0, 10, -9);
scene.add(backWall);

// Soft fill so the dancer is never fully black
const hemi = new THREE.HemisphereLight(0x4a3f7a, 0x0a0818, 0.6);
scene.add(hemi);

// ---------------------------------------------------------------------------
// Three coloured sweeping spotlights
// ---------------------------------------------------------------------------
function makeSpot(color, intensity) {
  const s = new THREE.SpotLight(color, intensity, 40, Math.PI / 7, 0.35, 1.6);
  s.castShadow = true;
  s.shadow.mapSize.set(1024, 1024);
  s.shadow.bias = -0.0004;
  s.target.position.set(0, 2, 0);
  scene.add(s, s.target);
  return s;
}

const spotA = makeSpot(0xff2d78, 900); // hot pink
const spotB = makeSpot(0x2d7bff, 900); // electric blue
const spotC = makeSpot(0x3dffc0, 800); // mint green

// Small glowing spheres at each light position so beams read visually
const spotBulbs = [0xff2d78, 0x2d7bff, 0x3dffc0].map((c) => {
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 16, 12),
    new THREE.MeshBasicMaterial({ color: c })
  );
  scene.add(bulb);
  return bulb;
});

function sweepSpot(spot, bulb, t, cx, cz, radius, speed, phase, height) {
  const a = t * speed + phase;
  const x = cx + Math.cos(a) * radius;
  const z = cz + Math.sin(a) * radius * 0.6;
  spot.position.set(x, height, z);
  bulb.position.set(x, height, z);
  spot.target.position.set(Math.sin(a * 0.7) * 1.4, 1.5, Math.cos(a * 0.5) * 1.2);
}

// ---------------------------------------------------------------------------
// Emissive props: bouncing balls, spinning rings, floating cubes
// ---------------------------------------------------------------------------
const actors = [];

// Deterministic pseudo-random values (no Math.random at render time)
const seed = (i) => {
  const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

// 4 bouncing balls
for (let i = 0; i < 4; i++) {
  const hue = [0xff3d8e, 0x35c4ff, 0xffd23d, 0x9a5cff][i];
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.28 + seed(i) * 0.12, 24, 18),
    new THREE.MeshStandardMaterial({
      color: 0x111122,
      emissive: hue,
      emissiveIntensity: 1.4,
      roughness: 0.35,
      metalness: 0.2,
    })
  );
  ball.castShadow = true;
  ball.userData = {
    kind: 'ball',
    x: -2.2 + i * 1.45,
    z: 1.2 + seed(i + 9) * 1.2,
    speed: 2.2 + seed(i + 3) * 1.4,
    phase: seed(i + 5) * Math.PI * 2,
    baseR: ball.geometry.parameters.radius,
  };
  scene.add(ball);
  actors.push(ball);
}

// 3 spinning rings
for (let i = 0; i < 3; i++) {
  const hue = [0x2dffd0, 0xff2d78, 0x2d7bff][i];
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.5 + i * 0.15, 0.05, 16, 48),
    new THREE.MeshStandardMaterial({
      color: 0x0a0a18,
      emissive: hue,
      emissiveIntensity: 1.8,
      roughness: 0.3,
      metalness: 0.5,
    })
  );
  ring.castShadow = true;
  ring.userData = {
    kind: 'ring',
    x: -1.8 + i * 1.8,
    y: 4.6 + seed(i + 20) * 0.5,
    z: -0.5 - seed(i + 21) * 0.8,
    spin: 1.6 + seed(i + 22) * 1.2,
    phase: seed(i + 23) * Math.PI * 2,
  };
  scene.add(ring);
  actors.push(ring);
}

// 4 floating cubes
for (let i = 0; i < 4; i++) {
  const hue = [0xffa63d, 0x3dffd2, 0xc23dff, 0x3d8aff][i];
  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.38, 0.38),
    new THREE.MeshStandardMaterial({
      color: 0x101020,
      emissive: hue,
      emissiveIntensity: 1.2,
      roughness: 0.4,
      metalness: 0.3,
    })
  );
  cube.castShadow = true;
  cube.userData = {
    kind: 'cube',
    x: -2.3 + i * 1.55,
    y: 2.6 + seed(i + 40) * 1.2,
    z: -1.6 + seed(i + 41) * 0.9,
    bob: 0.3 + seed(i + 42) * 0.3,
    speed: 1.2 + seed(i + 43) * 0.8,
    phase: seed(i + 44) * Math.PI * 2,
    spinX: 0.8 + seed(i + 45) * 0.8,
    spinY: 1.0 + seed(i + 46) * 1.0,
  };
  scene.add(cube);
  actors.push(cube);
}

// ---------------------------------------------------------------------------
// Load the dancer
// ---------------------------------------------------------------------------
const gltf = await new GLTFLoader().loadAsync('/assets/RobotExpressive.glb');
const dancer = gltf.scene;
dancer.traverse((o) => {
  if (o.isMesh) {
    o.castShadow = true;
    o.frustumCulled = false; // safe against pose-moved bounding spheres
  }
});
scene.add(dancer);

const mixer = new THREE.AnimationMixer(dancer);
mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations, 'Dance')).play();

// ---------------------------------------------------------------------------
// Frame driver (deterministic: everything is a pure function of t)
// ---------------------------------------------------------------------------
window.actors = actors;
window.dancer = dancer;
window.camera = camera;
window.DURATION = 8;

window.renderFrame = (t) => {
  mixer.setTime(t);
  mixer.getRoot().updateMatrixWorld();

  // Sweep the three spotlights around the dancer on different orbits
  sweepSpot(spotA, spotBulbs[0], t, -2.5, 3.5, 3.2, 0.8, 0.0, 6.5);
  sweepSpot(spotB, spotBulbs[1], t, 2.5, 4.0, 3.4, -0.65, 2.1, 6.8);
  sweepSpot(spotC, spotBulbs[2], t, 0.0, 5.0, 4.0, 0.5, 4.2, 7.2);

  // Move the props
  for (const prop of actors) {
    const u = prop.userData;
    if (u.kind === 'ball') {
      const bounce = Math.abs(Math.sin(t * u.speed + u.phase));
      prop.position.set(
        u.x + Math.sin(t * 0.6 + u.phase) * 0.35,
        u.baseR + bounce * 2.4,
        u.z
      );
      prop.scale.setScalar(1 - bounce * 0.08); // squash feel
      prop.material.emissiveIntensity = 1.0 + bounce * 1.0;
    } else if (u.kind === 'ring') {
      prop.rotation.set(
        t * u.spin + u.phase,
        u.phase,
        t * u.spin * 0.6
      );
      prop.position.set(
        u.x + Math.sin(t * 0.9 + u.phase) * 0.4,
        u.y + Math.sin(t * 1.3 + u.phase) * 0.35,
        u.z
      );
    } else if (u.kind === 'cube') {
      prop.rotation.set(t * u.spinX, t * u.spinY, u.phase + t * 0.3);
      prop.position.set(
        u.x,
        u.y + Math.sin(t * u.speed + u.phase) * u.bob,
        u.z
      );
    }
  }

  renderer.render(scene, camera);
};
