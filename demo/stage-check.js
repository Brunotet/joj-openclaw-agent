(t, last) => {
  const d = window.dancer, cam = window.camera, A = window.actors, at = ' at t=' + t.toFixed(2);
  if (!d || !cam || !A || A.length < 6) return 'Set window.dancer (the robot), window.camera and window.actors (at least 6 other objects).';
  const pos = (o) => { const e = o.matrixWorld.elements; return [e[12], e[13], e[14]]; };
  const scr = (q) => cam.position.clone().set(q[0], q[1], q[2]).project(cam);
  const bones = []; d.traverse((o) => { if (o.isBone) bones.push(o); });
  if (bones.length < 10) return 'window.dancer must be the loaded RobotExpressive model with its skeleton.';
  const ys = bones.map((b) => scr(pos(b)));
  if (ys.some((v) => Math.abs(v.x) > 1 || Math.abs(v.y) > 1)) return 'The dancer leaves the frame' + at;
  if (Math.max(...ys.map((v) => v.y)) - Math.min(...ys.map((v) => v.y)) < 0.45) return 'The dancer is too small in frame: move the camera closer.';
  const pose = bones.map((b) => b.quaternion.toArray()), act = A.map(pos);
  if (A.filter((o) => { const v = scr(pos(o)); return Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1; }).length < 4) return 'Fewer than 4 objects are visible' + at;
  window.__p ??= pose; window.__a ??= act; window.__d ??= 0; window.__moved ??= new Set();
  window.__d = Math.max(window.__d, ...pose.map((q, i) => Math.hypot(...q.map((v, k) => v - window.__p[i][k]))));
  act.forEach((q, i) => { if (Math.hypot(...q.map((v, k) => v - window.__a[i][k])) > 0.3) window.__moved.add(i); });
  if (last && window.__d < 0.4) return 'The dancer is not dancing: play the Dance clip and call mixer.setTime(t).';
  if (last && window.__moved.size < 4) return 'At least 4 objects must move noticeably.';
  return '';
}
