// Task worker: runs queued tasks, saves every step, resumes after restarts, stops the Codespace when all succeed.
import { execFile } from 'node:child_process';
import { writeFileSync, readFileSync, readdirSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';

const env = process.env;
process.chdir(resolve(import.meta.dirname, '..'));
mkdirSync('tasks/done', { recursive: true });
const secrets = Object.entries(env).filter(([k, v]) => /KEY|TOKEN|SECRET|WAKE/.test(k) && v?.length > 6).map(([, v]) => v);
const redact = (s) => secrets.reduce((a, v) => a.split(v).join('***'), String(s));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sh = (cmd, args, ms = 60000) => new Promise((done) => execFile(cmd, args, { timeout: ms, maxBuffer: 1e8 },
  (e, out, err) => done({ ok: !e, out: String(out), err: String(err || e?.message || '') })));
const read = (f, n = 20000) => { try { return readFileSync(f, 'utf8').slice(0, n); } catch { return ''; } };
const git = async (msg) => {
  await sh('git', ['add', '-A', 'tasks']); await sh('git', ['commit', '-qm', msg]);
  await sh('git', ['pull', '-q', '--rebase', '--autostash']); await sh('git', ['push', '-q']);
};
const save = async (t, note) => { t.note = note; writeFileSync(`tasks/${t.id}.json`, redact(JSON.stringify(t, null, 1))); await git(`task ${t.id}: ${note}`); };
const SKILLS = {
  research: ['research'],
  script: ['viral-script', 'humanizer', 'social', 'storytelling'],
  video: ['threejs-dance', 'threejs-animation', 'threejs-lighting'],
  code: ['systematic-debugging', 'test-driven-development', 'verification-before-completion'],
};
const skills = (type) => (SKILLS[type] || []).map((n) => { const s = read(`${homedir()}/.openclaw/skills/${n}/SKILL.md`, 5000); return s && `\n## Skill: ${n}\n${s}`; }).join('');
const agent = async (t, message) => {
  const r = await sh('openclaw', ['agent', '--local', '--agent', 'main', '--session-id', 'task-' + t.id, '--message', message], 1800000);
  const text = r.out.split('\n').filter((l) => !l.startsWith('\x1b') && !/^\[[a-z-]+\]/.test(l)).join('\n').trim();
  if (!text) throw new Error(('agent gave no answer: ' + r.err).slice(-300));
  return text;
};
const qwen = async (content) => {
  let last = '';
  for (let i = 0; i < 4; i++) {
    try {
      const r = await (await fetch('http://127.0.0.1:4000/v1/chat/completions', { method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + env.LITELLM_MASTER_KEY },
        body: JSON.stringify({ model: 'qwen', max_tokens: 16000, messages: [{ role: 'user', content }] }) })).json();
      if (r.choices?.[0]?.message?.content) return r.choices[0].message.content;
      last = r.error?.message || 'empty reply';
    } catch (e) { last = e.message; }
    await sleep(30000);
  }
  throw new Error('qwen: ' + last);
};
const SLOP = [/—/, /\b(isn'?t|not (just|about))\b[^.]{0,60}[.,;] *it'?s\b/i, /here'?s the (thing|truth|kicker)/i, /sounds (clean|simple)/i,
  /\b(delve|game.?changer|unlock|unpack)\b/i, /in a world where/i, /let that sink in/i, /studies show/i, /you think .{0,60}means/i];

async function script(t) {
  if (!t.research) {
    t.research = (await agent(t, `${skills('research')}\n\nUse the web_search tool, then web_fetch the best pages, to research this: ${t.prompt}\nReturn 6 concrete, surprising facts you actually read, each with who, what happened and the source URL. If search fails, start with SEARCH FAILED.`)).slice(0, 6000);
    await save(t, 'research done');
  }
  for (let i = 0; i < 4; i++) {
    const draft = await agent(t, `${skills('script')}\n\n## Research notes\n${t.research}\n\n## Task\n${t.prompt}\n${t.feedback ? `Your last draft was rejected. Fix: ${t.feedback}\nLast draft:\n${t.draft}` : ''}\nReply with only the spoken lines of the script, one per line.`);
    t.draft = draft; t.round = (t.round || 0) + 1;
    const hits = SLOP.filter((r) => r.test(draft)).map(String);
    const verdict = await qwen(`You are a harsh short-video editor. Score this script 1-10 for hook, specific (real names, places, events), human (sounds spoken, not AI) and true (every claim is in the research). Reply with only JSON: {"hook":0,"specific":0,"human":0,"true":0,"fix":"what to change"}\n\nRESEARCH:\n${t.research}\n\nSCRIPT:\n${draft}`);
    let s = {}; try { s = JSON.parse(verdict.match(/\{[\s\S]*\}/)[0]); } catch {}
    const scores = ['hook', 'specific', 'human', 'true'].map((k) => +s[k] || 0);
    const total = scores.reduce((a, b) => a + b, 0) - hits.length * 5;
    if (!t.best || total > t.best.total) t.best = { total, scores, text: draft };
    t.feedback = [s.fix, hits.length && 'remove these AI patterns: ' + hits.join(' ')].filter(Boolean).join('; ') || 'be more specific';
    const pass = !hits.length && scores.every((x) => x >= 8);
    await save(t, `round ${t.round}: scores ${scores.join('/')}, ${hits.length} AI patterns`);
    if (pass) { t.best = { total, scores, text: draft }; t.passed = true; break; }
  }
  if (!t.passed && t.round < 12) return;
  writeFileSync(`tasks/done/${t.id}.md`, redact(`${t.best.text}\n\n---\nScores (hook/specific/human/true): ${t.best.scores.join('/')}${t.passed ? '' : ' (below target)'}\n\nResearch:\n${t.research}\n`));
  t.status = t.passed ? 'done' : 'failed';
}

async function video(t) {
  const scene = resolve(`tasks/${t.id}.scene.js`), out = resolve(`tasks/done/${t.id}.mp4`);
  for (let i = 0; i < 4; i++) {
    const ask = `${skills('video')}\n\n## Task\n${t.prompt}\n` + (t.error ? `\nThe last version failed this test: ${t.error}\n` : '');
    const before = read(scene);
    if (!t.usedAgent) {
      t.usedAgent = true;
      try { await agent(t, `${ask}\nWrite the scene module to ${scene}. Do not render it yourself.`); } catch (e) { t.agentError = e.message; }
    }
    if (read(scene) === before) {
      const text = await qwen(`${ask}${before ? 'Previous code:\n' + before.slice(0, 12000) : ''}\nReply with only one javascript code block containing the whole module.`);
      const code = text.match(/```(?:javascript|js)?\n([\s\S]*?)```/)?.[1];
      if (code) writeFileSync(scene, code);
    }
    t.round = (t.round || 0) + 1;
    rmSync(out, { force: true });
    const r = await sh('node', ['render/render.mjs', scene, out, 'demo/stage-check.js'], 1200000);
    if (r.ok) {
      t.status = 'done'; t.passed = true; delete t.error;
      t.look = (await sh('node', ['tools/look.mjs', out, t.prompt], 600000)).out.slice(-500);
      return;
    }
    rmSync(out, { force: true });
    t.error = r.err.slice(-500);
    await save(t, `round ${t.round} failed: ${t.error.slice(0, 150)}`);
  }
  if (t.round >= 12) t.status = 'failed';
}

async function code(t) {
  const answer = await agent(t, `${skills('code')}\n\n## Task\n${t.prompt}\nRun and test what you build before you answer.`);
  writeFileSync(`tasks/done/${t.id}.md`, redact(answer));
  t.status = 'done';
}

for (let i = 0; i < 120; i++) {
  if ((await fetch('http://127.0.0.1:4000/health/liveliness').catch(() => null))?.ok) break;
  await sleep(2000);
}
writeFileSync('tasks/skills.txt', (await sh('ls', [homedir() + '/.openclaw/skills'])).out);
await git('worker started');
const tried = new Set();
let ran = 0, good = 0;
for (;;) {
  await sh('git', ['pull', '-q', '--rebase', '--autostash']);
  const id = readdirSync('tasks').filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).find((x) => !tried.has(x));
  if (!id) {
    if (ran && ran === good && env.STOP_SECRET) {
      await fetch(env.N8N_WEBHOOK_BASE + '/joj-stop', { method: 'POST', headers: { 'content-type': 'application/json', 'x-agent-secret': env.STOP_SECRET }, body: JSON.stringify({ name: env.CODESPACE_NAME }) }).catch(() => {});
    }
    ran = 0; good = 0;
    await sleep(60000);
    continue;
  }
  tried.add(id); ran++;
  let t;
  try { t = JSON.parse(readFileSync(`tasks/${id}.json`, 'utf8')); } catch { continue; }
  t.starts = (t.starts || 0) + 1; t.status = 'running';
  await save(t, 'started');
  if (t.starts > 8) t.status = 'failed';
  else {
    try { await ({ script, video, code }[t.type] || code)(t); }
    catch (e) { t.error = e.message.slice(0, 500); if (t.starts >= 6) t.status = 'failed'; }
  }
  if (t.status === 'done') good++;
  if (t.status === 'done' || t.status === 'failed') {
    await save(t, t.status);
    renameSync(`tasks/${id}.json`, `tasks/done/${id}.json`);
    await git(`task ${id} ${t.status}`);
  } else { t.status = 'pending'; await save(t, 'will resume: ' + (t.error || 'quality target not reached').slice(0, 150)); }
}
