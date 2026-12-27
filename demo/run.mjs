// 3D video test. Keeps earlier results and work, and publishes after every step.
import { execFile } from 'node:child_process';
import { writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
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
delete result.setupLog;
async function publish(stage) {
  result.stage = stage; result.at = new Date().toISOString();
  writeFileSync('status/result.json', redact(JSON.stringify(result, null, 1)));
  await sh('git', ['add', 'status']); await sh('git', ['commit', '-qm', 'status: ' + stage]);
  await sh('git', ['pull', '-q', '--rebase', '--autostash']); await sh('git', ['push', '-q']);
}
const qwen = async (content) => {
  const r = await fetch('http://127.0.0.1:4000/v1/chat/completions', { method: 'POST', signal: AbortSignal.timeout(300000),
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + env.LITELLM_MASTER_KEY },
    body: JSON.stringify({ model: 'qwen', max_tokens: 16000, messages: [{ role: 'user', content }] }) }).then((x) => x.json()).catch((e) => ({ error: { message: e.message } }));
  return r.choices?.[0]?.message?.content || r.error?.message || '';
};
const scene = resolve('status/scene.js'), video = resolve('status/demo.mp4');
const brief = "a Newton's cradle with five shiny steel balls on strings, the end balls swinging and passing momentum, on a glossy floor, camera slowly orbiting";
const good = async () => existsSync(video) && +(await sh('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video])).out > 1;
const render = () => sh('node', ['render/render.mjs', scene, video], 900000);

for (let i = 0; i < 90; i++) {
  if ((await fetch('http://127.0.0.1:4000/health/liveliness').catch(() => null))?.ok) break;
  await new Promise((r) => setTimeout(r, 2000));
}
result.foundFromLastRun = { scene: existsSync(scene), video: await good() };
await publish('video-start');
if (!(await good())) {
  rmSync(video, { force: true });
  if (!existsSync(scene)) {
    const a = await sh('openclaw', ['agent', '--local', '--agent', 'main', '--session-id', 'demo-3d-b', '--message', `Use the threejs-video skill. In the repo ${process.cwd()} write ${scene} showing ${brief}. Render it to ${video}.`], 600000);
    result.agentReply = (a.out || a.err).slice(-500);
    result.videoBy = 'openclaw agent';
    await publish('agent-3d');
  }
  let error = '';
  if (!(await good()) && existsSync(scene)) {
    rmSync(video, { force: true });
    const r = await render();
    result.videoBy = 'agent scene, rendered by the test';
    result.render = r.ok ? 'ok' : r.err.slice(-300);
    if (!r.ok) { rmSync(video, { force: true }); error = 'Your last code failed with: ' + r.err.slice(-600) + '\nCode was:\n' + readFileSync(scene, 'utf8').slice(0, 8000); }
    await publish('render');
  }
  for (let n = 1; n <= 3 && !(await good()); n++) {
    const text = await qwen(`${readFileSync('skills/threejs-video/SKILL.md', 'utf8')}\nWrite the full scene module showing ${brief}. Reply with only one javascript code block.\n${error}`);
    const code = text.match(/```(?:javascript|js)?\n([\s\S]*?)```/)?.[1] || text;
    writeFileSync(scene, code);
    rmSync(video, { force: true });
    const r = await render();
    result.videoBy = 'qwen directly';
    result['try' + n] = r.ok ? 'rendered' : r.err.slice(-300);
    if (!r.ok) rmSync(video, { force: true });
    error = 'Your last code failed with: ' + r.err.slice(-600) + '\nCode was:\n' + code.slice(0, 8000);
    await publish('try' + n);
  }
}
if (await good()) {
  result.video = (await sh('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size:stream=width,height', '-of', 'compact', video])).out;
  await publish('video');
  result.visionCheck = (await sh('node', ['tools/look.mjs', video, brief], 300000)).out.slice(-900);
} else result.video = 'not produced';
result.usage = await fetch('http://127.0.0.1:4100/health').then((r) => r.json()).then((j) => j.usage).catch(() => null);
writeFileSync(homedir() + '/.agent/demo-done', '');
await publish('done');
