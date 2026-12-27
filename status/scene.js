import * as THREE from 'three';

// ---- Renderer ----
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(720, 1280);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setPixelRatio(1);
document.body.appendChild(renderer.domElement);

// ---- Scene & Camera ----
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1a1f);

const camera = new THREE.PerspectiveCamera(45, 720 / 1280, 0.1, 100);
window.camera = camera;

// ---- Environment (studio reflections for chrome) ----
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
envScene.background = new THREE.Color(0x9a9a9a);
function addPanel(w, h, color, x, y, z, rx, ry) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
  );
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, 0);
  envScene.add(m);
}
addPanel(12, 12, 0xffffff, 0, 7, 0, -Math.PI / 2, 0);      // top softbox
addPanel(8, 6, 0xffffff, -7, 2, 0, 0, Math.PI / 2);        // left fill
addPanel(8, 6, 0xffffff, 7, 2, 0, 0, -Math.PI / 2);        // right fill
addPanel(12, 6, 0xdfe4ee, 0, 2, -7, 0, 0);                 // back
scene.environment = pmrem.fromScene(envScene, 0.04).texture;

// ---- Lighting ----
scene.add(new THREE.AmbientLight(0x404040, 0.6));
const key = new THREE.DirectionalLight(0xffffff, 2.2);
key.position.set(5, 10, 7);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -6;
key.shadow.camera.right = 6;
key.shadow.camera.top = 6;
key.shadow.camera.bottom = -6;
key.shadow.camera.near = 1;
key.shadow.camera.far = 30;
scene.add(key);
const fill = new THREE.DirectionalLight(0xbfd4ff, 0.8);
fill.position.set(-6, 4, -4);
scene.add(fill);

// ---- Constants ----
const R = 0.35;          // ball radius
const L = 3;             // string length
const H = 3.5;           // pivot bar height
const SPACING = 0.71;    // ball centre spacing

// ---- Glossy floor ----
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(40, 40),
  new THREE.MeshStandardMaterial({ color: 0x202024, metalness: 0.6, roughness: 0.15 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = 0;
floor.receiveShadow = true;
scene.add(floor);

// ---- Support frame ----
const frameMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.85, roughness: 0.3 });
function bar(w, h, d, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), frameMat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  scene.add(m);
  return m;
}
bar(4.6, 0.16, 0.16, 0, H, 0);            // top bar
bar(0.16, H, 0.16, -2.2, H / 2, 0);       // left post
bar(0.16, H, 0.16, 2.2, H / 2, 0);        // right post
bar(4.8, 0.12, 0.7, 0, 0.06, 0);          // base

// ---- Balls & strings ----
const ballGeo = new THREE.SphereGeometry(R, 48, 32);
const ballMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1.0, roughness: 0.08 });
const stringMat = new THREE.LineBasicMaterial({ color: 0x222222 });

const balls = [];
const strings = [];
const pivots = [];
for (let i = 0; i < 5; i++) {
  const px = (i - 2) * SPACING;
  pivots.push(px);

  const ball = new THREE.Mesh(ballGeo, ballMat);
  ball.castShadow = true;
  ball.receiveShadow = true;
  scene.add(ball);
  balls.push(ball);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const line = new THREE.Line(geo, stringMat);
  scene.add(line);
  strings.push(line);
}
window.balls = balls;

// ---- Animation ----
window.DURATION = 6;
window.renderFrame = (t) => {
  const phase = t % 2;

  for (let i = 0; i < 5; i++) {
    let a = 0;
    if (i === 0) {
      if (phase < 1) a = -0.45 * Math.sin(Math.PI * phase);
    } else if (i === 4) {
      if (phase >= 1) a = 0.45 * Math.sin(Math.PI * (phase - 1));
    }

    const px = pivots[i];
    const x = px + L * Math.sin(a);
    const y = H - L * Math.cos(a);

    balls[i].position.set(x, y, 0);

    const pos = strings[i].geometry.attributes.position.array;
    pos[0] = px; pos[1] = H; pos[2] = 0;
    pos[3] = x;  pos[4] = y; pos[5] = 0;
    strings[i].geometry.attributes.position.needsUpdate = true;
    strings[i].geometry.computeBoundingSphere();
  }

  const ang = 0.25 * Math.sin(t * Math.PI / 3);
  camera.position.set(15 * Math.sin(ang), 2.5, 15 * Math.cos(ang));
  camera.lookAt(0, 1.5, 0);

  renderer.render(scene, camera);
};
