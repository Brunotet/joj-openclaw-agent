---
name: threejs-dance
description: Use for videos of a dancing 3D character with moving objects, using the local rigged RobotExpressive model.
---
# Dance stage
Write one ES module. `import * as THREE from 'three';`
`import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';`
`const gltf = await new GLTFLoader().loadAsync('/assets/RobotExpressive.glb');`
`const dancer = gltf.scene; scene.add(dancer);` It is about 4.5 units tall, feet at y=0, facing +Z.
`const mixer = new THREE.AnimationMixer(dancer);`
`mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations, 'Dance')).play();`
Other clips: Idle, Jump, Wave, Punch, ThumbsUp, Walking, Running.
Renderer 720x1280 appended to document.body, soft shadows, ACES tone mapping.
Camera fov 40 near (0, 3.5, 14) looking at (0, 2.5, 0). Keep the whole dancer in frame and props within x -2.5..2.5.
Stage: dark glossy floor, 3 coloured spotlights that sweep, 6 or more emissive props (bouncing balls, spinning rings, cubes).
Set `window.actors` = the props (add them directly to the scene), `window.dancer` = dancer, `window.camera` = camera.
`window.DURATION = 8; window.renderFrame = (t) => { mixer.setTime(t); /* move props and lights from t */ renderer.render(scene, camera); };`
Define renderFrame only after the model has loaded. No requestAnimationFrame, no OrbitControls, no Math.random inside renderFrame.
