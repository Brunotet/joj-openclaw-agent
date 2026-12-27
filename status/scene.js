import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(720, 1280);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x111118);

const camera = new THREE.PerspectiveCamera(45, 720 / 1280, 0.1, 100);
camera.position.set(0, 3, 7);
camera.lookAt(0, 0, 0);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.enablePan = false;
controls.enableZoom = false;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.5;
controls.target.set(0, 0, 0);

// Lights
const ambient = new THREE.AmbientLight(0xffffff, 0.4);
scene.add(ambient);

const dirLight = new THREE.DirectionalLight(0xffffff, 1.5);
dirLight.position.set(3, 8, 5);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(1024, 1024);
dirLight.shadow.camera.near = 0.5;
dirLight.shadow.camera.far = 20;
dirLight.shadow.camera.left = -5;
dirLight.shadow.camera.right = 5;
dirLight.shadow.camera.top = 5;
dirLight.shadow.camera.bottom = -5;
scene.add(dirLight);

const fillLight = new THREE.DirectionalLight(0x8888ff, 0.3);
fillLight.position.set(-3, 4, -2);
scene.add(fillLight);

const spotLight = new THREE.SpotLight(0xffffff, 1.0, 20, Math.PI / 6, 0.5);
spotLight.position.set(0, 6, 0);
spotLight.castShadow = true;
scene.add(spotLight);

// Glossy floor
const floorGeo = new THREE.PlaneGeometry(20, 20);
const floorMat = new THREE.MeshStandardMaterial({
  color: 0x222233,
  metalness: 0.8,
  roughness: 0.15,
});
const floor = new THREE.Mesh(floorGeo, floorMat);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -1.5;
floor.receiveShadow = true;
scene.add(floor);

// Newton's cradle setup
const ballCount = 5;
const ballRadius = 0.35;
const ballSpacing = ballRadius * 2.05;
const stringLength = 3.0;
const pivotY = stringLength - 1.5;

const ballMat = new THREE.MeshStandardMaterial({
  color: 0xccccdd,
  metalness: 0.95,
  roughness: 0.08,
});

const balls = [];
const strings = [];
const pivots = [];

for (let i = 0; i < ballCount; i++) {
  const pivotX = (i - (ballCount - 1) / 2) * ballSpacing;

  // Pivot point (top attachment)
  const pivotGeo = new THREE.SphereGeometry(0.06, 16, 16);
  const pivotMat = new THREE.MeshStandardMaterial({ color: 0x888899, metalness: 0.8, roughness: 0.2 });
  const pivot = new THREE.Mesh(pivotGeo, pivotMat);
  pivot.position.set(pivotX, pivotY + stringLength, 0);
  scene.add(pivot);
  pivots.push(pivot);

  // String (thin cylinder)
  const stringGeo = new THREE.CylinderGeometry(0.015, 0.015, stringLength, 8);
  const stringMat = new THREE.MeshStandardMaterial({ color: 0x666677, metalness: 0.3, roughness: 0.5 });
  const string = new THREE.Mesh(stringGeo, stringMat);
  string.position.set(pivotX, pivotY + stringLength / 2, 0);
  scene.add(string);
  strings.push(string);

  // Ball
  const ballGeo = new THREE.SphereGeometry(ballRadius, 32, 32);
  const ball = new THREE.Mesh(ballGeo, ballMat);
  ball.position.set(pivotX, pivotY, 0);
  ball.castShadow = true;
  ball.receiveShadow = true;
  scene.add(ball);
  balls.push(ball);
}

// Physics state
const state = [];
for (let i = 0; i < ballCount; i++) {
  state.push({ angle: 0, angularVel: 0, damping: 0.998 });
}

// Newton's cradle physics: only end balls swing, middle ones stay still
function updatePhysics(dt) {
  const gravity = 9.8;
  const gOverL = gravity / stringLength;

  // Only end balls swing
  for (let i = 0; i < ballCount; i++) {
    const isEnd = (i === 0 || i === ballCount - 1);
    if (!isEnd) {
      state[i].angle = 0;
      state[i].angularVel = 0;
      continue;
    }

    // Simple pendulum
    let acc = -gOverL * Math.sin(state[i].angle);
    state[i].angularVel += acc * dt;
    state[i].angularVel *= state[i].damping;
    state[i].angle += state[i].angularVel * dt;

    // Collision detection between adjacent balls
    if (i === 0) {
      // Left end ball collides with ball 1
      const dx = balls[0].position.x - balls[1].position.x;
      if (dx < ballRadius * 2) {
        // Simple elastic collision: swap velocities
        const temp = state[0].angularVel;
        state[0].angularVel = 0;
        state[1].angularVel = temp * 0.95;
      }
    } else if (i === ballCount - 1) {
      // Right end ball collides with ball 3
      const dx = balls[ballCount - 1].position.x - balls[ballCount - 2].position.x;
      if (dx < ballRadius * 2) {
        const temp = state[ballCount - 1].angularVel;
        state[ballCount - 1].angularVel = 0;
        state[ballCount - 2].angularVel = temp * 0.95;
      }
    }
  }
}

// Animation loop
let lastTime = performance.now();
function animate() {
  const now = performance.now();
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  updatePhysics(dt);

  // Update ball positions based on angles
  for (let i = 0; i < ballCount; i++) {
    const pivotX = (i - (ballCount - 1) / 2) * ballSpacing;
    const angle = state[i].angle;

    balls[i].position.x = pivotX + Math.sin(angle) * stringLength;
    balls[i].position.y = pivotY + Math.cos(angle) * stringLength - stringLength;

    // Update string
    strings[i].position.x = pivotX + Math.sin(angle) * stringLength / 2;
    strings[i].position.y = pivotY + stringLength / 2 + Math.cos(angle) * stringLength / 2 - stringLength / 2;
    strings[i].rotation.z = angle;
  }

  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

// Set initial conditions: end balls displaced
state[0].angle = 0.4;
state[ballCount - 1].angle = -0.4;

animate();

// Export for render harness
window.DURATION = 6;
window.renderFrame = (t) => {
  // Reset physics for each frame (deterministic from time)
  for (let i = 0; i < ballCount; i++) {
    state[i].angle = 0;
    state[i].angularVel = 0;
  }

  // Drive from time
  const cycle = t % 4;
  const swing = Math.sin(cycle * Math.PI / 2);

  state[0].angle = swing * 0.4;
  state[0].angularVel = 0;
  state[ballCount - 1].angle = -swing * 0.4;
  state[ballCount - 1].angularVel = 0;

  // Simple momentum transfer simulation
  if (cycle < 1) {
    // Left ball swings right
    state[0].angle = swing * 0.4;
  } else if (cycle < 2) {
    // Collision - transfer to right ball
    state[0].angle = 0;
    state[ballCount - 1].angle = -swing * 0.4;
  } else if (cycle < 3) {
    // Right ball swings left
    state[ballCount - 1].angle = -swing * 0.4;
  } else {
    // Collision - transfer to left ball
    state[ballCount - 1].angle = 0;
    state[0].angle = swing * 0.4;
  }

  for (let i = 0; i < ballCount; i++) {
    const pivotX = (i - (ballCount - 1) / 2) * ballSpacing;
    const angle = state[i].angle;
    balls[i].position.x = pivotX + Math.sin(angle) * stringLength;
    balls[i].position.y = pivotY + Math.cos(angle) * stringLength - stringLength;
    strings[i].position.x = pivotX + Math.sin(angle) * stringLength / 2;
    strings[i].position.y = pivotY + stringLength / 2 + Math.cos(angle) * stringLength / 2 - stringLength / 2;
    strings[i].rotation.z = angle;
  }

  controls.update();
  renderer.render(scene, camera);
};
