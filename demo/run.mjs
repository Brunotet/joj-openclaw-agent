// Job 3: make the agent fix the 3D scene until it passes a physics test.
import { execFile } from 'node:child_process';
import { writeFileSync, readFileSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';

const env = process.env;
process.chdir(resolve(import.meta.dirname, '..'));
const secrets = Object.entries(env).filter(([k, v]) => /KEY|TOKEN|SECRET|WAKE/.test(k) && v?.length > 6).map(([, v]) => v);
const redact = (s) => secrets.reduce((a, v) => a.split(v).join('***'), String(s));
const sh = (cmd, args, ms = 60000) => new Promise((done) => execFile(cmd, args, { timeout: ms, maxBuffer: 1e7 },
  (e, out, err) => done({ ok: !e, out: String(out).trim(), err: String(err || e?.message || '').trim() })));
let result = {};
try { result = JSON.parse(readFileSync('status/result.json', 'utf8')); } catch {}
for (const k of ['visionCheck', 'video', 'render', 'councilLog', 'foundFromLastRun']) delete result[k];
async function publish(stage) {
  result.stage = stage; result.at = new Date().toISOString();
  writeFileSync('status/result.json', redact(JSON.stringify(result, null, 1)));
  await sh('git', ['add', '-A', 'status']); await sh('git', ['commit', '-qm', 'status: ' + stage]);
  await sh('git', ['pull', '-q', '--rebase', '--autostash']); await sh('git', ['push', '-q']);
}
const ask = async (port, key, model, content) => {
  const r = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, { method: 'POST', signal: AbortSignal.timeout(900000),
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
    body: JSON.stringify({ model, max_tokens: 16000, messages: [{ role: 'user', content }] }) }).then((x) => x.json()).catch((e) => ({ error: { message: e.message } }));
  return r.choices?.[0]?.message?.content || r.error?.message || '';
};
const spec = `Write one three.js ES module showing a Newton's cradle. Rules:
- import * as THREE from 'three' only. Renderer 720x1280 appended to document.body, antialias, soft shadows.
- Five chrome balls, radius 0.35, centres exactly 0.71 apart. Set window.balls = [the five ball meshes, left to right] and window.camera = camera. Add the balls directly to the scene.
- Ball i hangs from pivot (px, H) on a top bar with string length L=3: x = px + L*sin(a), y = H - L*cos(a). Each string runs from its pivot to its ball.
- Period 2 s, phase = t % 2. While phase < 1 only the LEFT ball moves: a = -0.45*sin(PI*phase). Otherwise only the RIGHT ball moves: a = +0.45*sin(PI*(phase-1)). All other balls have a = 0.
- Support frame, bright studio lighting with an environment so chrome reflects, glossy floor below the balls.
- Camera: fov 45, distance 15, looking at the middle of the cradle, orbit angle 0.25*sin(t*PI/3).
- window.DURATION = 6; window.renderFrame = (t) => { set everything from t; renderer.render(scene, camera); };
- No OrbitControls, no requestAnimationFrame, no external files.
Reply with one javascript code block only.`;
const scene = resolve('status/scene.js'), video = resolve('status/demo.mp4');
for (let i = 0; i < 90; i++) {
  if ((await fetch('http://127.0.0.1:4000/health/liveliness').catch(() => null))?.ok) break;
  await new Promise((r) => setTimeout(r, 2000));
}
rmSync(video, { force: true }); rmSync(resolve('status/demo-frames.jpg'), { force: true });
await publish('fix-start');
let error = 'The last version was broken: end balls swung inward through the others, dropped instead of rising, and strings came loose.';
let passed = false;
for (let n = 1; n <= 4 && !passed; n++) {
  const text = n === 1 ? await ask(4100, env.AGENT_KEY, 'council', spec + '\n' + error)
    : await ask(4000, env.LITELLM_MASTER_KEY, 'qwen', spec + '\n' + error);
  const code = text.match(/```(?:javascript|js)?\n([\s\S]*?)```/)?.[1] || text;
  writeFileSync(scene, code);
  const r = await sh('node', ['render/render.mjs', scene, video, 'demo/cradle-check.js'], 900000);
  passed = r.ok;
  result['fix' + n] = (n === 1 ? 'council: ' : 'qwen: ') + (r.ok ? 'passed the physics test' : r.err.slice(-300));
  result.videoBy = n === 1 ? 'council' : 'qwen';
  if (!r.ok) { rmSync(video, { force: true }); error = 'Your last code failed this test: ' + r.err.slice(-500) + '\nCode was:\n' + code.slice(0, 8000); }
  await publish('fix' + n);
}
result.passed = passed;
writeFileSync(homedir() + '/.agent/demo-done', '');
if (passed) {
  result.video = (await sh('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size', '-of', 'compact', video])).out;
  await publish('video');
  result.visionCheck = (await sh('node', ['tools/look.mjs', video, "a Newton's cradle"], 300000)).out.slice(0, 900);
}
await publish(passed ? 'done' : 'failed');
