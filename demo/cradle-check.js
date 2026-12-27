(t, last) => {
  const b = window.balls, at = ' at t=' + t.toFixed(2);
  if (!b || b.length !== 5 || !window.camera) return 'Set window.balls to the 5 ball meshes (left to right) and window.camera to the camera.';
  const p = b.map((m) => { const e = m.matrixWorld.elements; return { x: e[12], y: e[13], z: e[14] }; });
  const r = b[0].geometry.parameters.radius;
  const rest = [p[1].x - (p[2].x - p[1].x), p[3].x + (p[3].x - p[2].x)];
  for (let i = 0; i < 4; i++) if (Math.hypot(p[i + 1].x - p[i].x, p[i + 1].y - p[i].y) < 1.96 * r) return 'Balls pass through each other' + at;
  window.__m ??= p[2].x;
  if (Math.abs(p[2].x - window.__m) > 0.02 || [1, 3].some((i) => Math.abs(p[i].y - p[2].y) > 0.02)) return 'The three middle balls must stay still' + at;
  if (p[0].x > rest[0] + 0.02 || p[4].x < rest[1] - 0.02) return 'An end ball swung inward; end balls only swing outward' + at;
  if (p[0].y < p[2].y - 0.02 || p[4].y < p[2].y - 0.02) return 'A swinging ball must rise, not drop' + at;
  if (rest[0] - p[0].x > 0.08 && p[4].x - rest[1] > 0.08) return 'Only one end ball may be raised at a time' + at;
  for (let i = 0; i < 5; i++) { const v = b[i].position.clone().set(p[i].x, p[i].y, p[i].z).project(window.camera); if (Math.abs(v.x) > 0.95 || Math.abs(v.y) > 0.95) return 'A ball leaves the frame' + at; }
  window.__l = Math.max(window.__l || 0, rest[0] - p[0].x); window.__r = Math.max(window.__r || 0, p[4].x - rest[1]);
  if (last && (window.__l < 0.3 || window.__r < 0.3)) return 'Both end balls must visibly swing during the video';
  return '';
}
