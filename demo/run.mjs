// First-run test: checks, a viral script and a 3D video made by the agent. Pushes results to status/.
import { execFile } from 'node:child_process';
import { writeFileSync, readFileSync, existsSync, rmSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';

const env = process.env;
process.chdir(resolve(import.meta.dirname, '..'));
mkdirSync('status', { recursive: true });
const secrets = Object.entries(env).filter(([k, v]) => /KEY|TOKEN|SECRET|WAKE/.test(k) && v?.length > 6).map(([, v]) => v);
const redact = (s) => secrets.reduce((a, v) => a.split(v).join('***'), String(s));
const sh = (cmd, args, ms = 60000) => new Promise((done) => execFile(cmd, args, { timeout: ms, maxBuffer: 1e7 },
  (e, out, err) => done({ ok: !e, out: String(out).trim(), err: String(err || e?.message || '').trim() })));
const tail = (f, n = 1200) => { try { return readFileSync(f, 'utf8').slice(-n); } catch { return ''; } };
const result = {};
async function publish(stage) {
  result.stage = stage; result.at = new Date().toISOString();
  result.councilLog = tail(homedir() + '/.agent/council.log');
  writeFileSync('status/result.json', redact(JSON.stringify(result, null, 1)));
  await sh('git', ['add', 'status']); await sh('git', ['commit', '-qm', 'status: ' + stage]);
  await sh('git', ['pull', '-q', '--rebase']); await sh('git', ['push', '-q']);
}
const post = async (url, key, body, ms = 600000) => {
  const t = Date.now();
  try {
    const r = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(ms), headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    return { status: r.status, s: Math.round((Date.now() - t) / 1000), text: j.choices?.[0]?.message?.content || j.error?.message || '' };
  } catch (e) { return { status: 0, text: e.message }; }
};
const agent = (id, message, ms) => sh('openclaw', ['agent', '--local', '--agent', 'main', '--session-id', id, '--message', message], ms);
const council = (content) => post('http://127.0.0.1:4100/v1/chat/completions', env.AGENT_KEY, { messages: [{ role: 'user', content }] }, 900000);

for (let i = 0; i < 90; i++) {
  if ((await fetch('http://127.0.0.1:4000/health/liveliness').catch(() => null))?.ok) break;
  await new Promise((r) => setTimeout(r, 2000));
}
result.versions = {};
for (const [name, cmd, args] of [['openclaw', 'openclaw', ['--version']], ['litellm', 'litellm', ['--version']], ['ffmpeg', 'ffmpeg', ['-version']]]) {
  const r = await sh(cmd, args); result.versions[name] = (r.out || r.err).split('\n')[0];
}
result.models = {};
for (const m of ['qwen', 'glm', 'freeai']) {
  const r = await post('http://127.0.0.1:4000/v1/chat/completions', env.LITELLM_MASTER_KEY, { model: m, max_tokens: 2000, messages: [{ role: 'user', content: 'Reply with only: OK' }] }, 180000);
  result.models[m] = { ...r, text: r.text.slice(0, 160) };
}
result.security = {
  councilNoKey: (await post('http://127.0.0.1:4100/v1/chat/completions', 'wrong', {})).status,
  routerNoKey: (await post('http://127.0.0.1:4000/v1/chat/completions', 'wrong', { model: 'qwen', messages: [] })).status,
};
result.setupLog = tail(homedir() + '/.agent/setup.log', 600);
await publish('checks');

const ask = 'Use the viral-script and storytelling skills. Write a 30 second vertical short script about one body language signal people miss. Reply with only the script.';
let s = await agent('demo-script', ask, 900000);
result.scriptBy = 'openclaw agent';
if (!s.ok || s.out.length < 150) {
  result.scriptAgentError = (s.err + ' ' + s.out).slice(-600);
  const c = await council(readFileSync('skills/viral-script/SKILL.md', 'utf8') + '\n\n' + ask);
  s = { out: c.status === 200 ? c.text : 'FAILED: ' + c.text }; result.scriptBy = 'council directly';
}
writeFileSync('status/script.md', redact(s.out));
await publish('script');

const scene = resolve('status/scene.js'), video = resolve('status/demo.mp4');
rmSync(video, { force: true });
const brief = "a Newton's cradle with five shiny steel balls on strings, the end balls swinging and passing momentum, on a glossy floor, camera slowly orbiting";
const a = await agent('demo-3d', `Use the threejs-video skill. In the repo ${process.cwd()} write ${scene} showing ${brief}. Render it to ${video}, then use the visual-check skill and fix faults.`, 1200000);
result.videoBy = 'openclaw agent';
result.agentReply = (a.out || a.err).slice(-500);
if (!existsSync(video)) {
  result.videoBy = 'council fallback';
  let error = '';
  for (let n = 1; n <= 3 && !existsSync(video); n++) {
    const c = await council(`${readFileSync('skills/threejs-video/SKILL.md', 'utf8')}\nWrite the full scene module showing ${brief}. Reply with only one javascript code block.\n${error}`);
    const code = c.text.match(/```(?:javascript|js)?\n([\s\S]*?)```/)?.[1] || c.text;
    writeFileSync(scene, code);
    const r = await sh('node', ['render/render.mjs', scene, video], 400000);
    result['try' + n] = r.ok ? 'rendered' : r.err.slice(-300);
    error = 'Your last code failed with: ' + r.err.slice(-600) + '\nCode was:\n' + code.slice(0, 6000);
    if (!r.ok) rmSync(video, { force: true });
  }
}
if (existsSync(video)) {
  result.video = (await sh('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size:stream=width,height', '-of', 'compact', video])).out;
  result.visionCheck = (await sh('node', ['tools/look.mjs', video, brief], 300000)).out.slice(-900);
} else result.video = 'not produced';
result.usage = await fetch('http://127.0.0.1:4100/health').then((r) => r.json()).then((j) => j.usage).catch(() => null);
writeFileSync(homedir() + '/.agent/demo-done', '');
await publish('done');
