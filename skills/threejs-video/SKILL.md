---
name: threejs-video
description: Use when asked for 3D objects, 3D animation, or a video of something moving. Writes a three.js scene and renders it to MP4.
---
# three.js video
Repo: the folder under /workspaces that holds render/render.mjs.
Write one ES module file:
- `import * as THREE from 'three';` (addons from 'three/addons/...')
- renderer size 720x1280, append renderer.domElement to document.body. Portrait camera: frame the subject to fit the narrow width.
- `window.DURATION = 6;` and `window.renderFrame = (t) => { ...set every position from t...; renderer.render(scene, camera); };`
- Motion must depend only on t. No requestAnimationFrame, no Math.random in renderFrame, no external files or textures.
- Use lights, shadows, a floor and MeshStandardMaterial so it looks solid.
Render: `node render/render.mjs path/scene.js path/out.mp4`. Fix every error it prints.
Then use the visual-check skill. At most 3 fix rounds.
