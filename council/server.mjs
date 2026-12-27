// OpenAI-compatible "council" model on 127.0.0.1 only. Driver does the work, the big 3 check every final answer.
import http from 'node:http';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const env = process.env;
if (!env.AGENT_KEY) throw new Error('AGENT_KEY missing');
const roles = JSON.parse(readFileSync(new URL('../providers.json', import.meta.url)));
const LLM = env.LITELLM_URL || 'http://127.0.0.1:4000/v1';
const PORT = +(env.COUNCIL_PORT || 4100);
const DIR = env.AGENT_DIR || join(homedir(), '.agent');
mkdirSync(DIR, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const estimate = (x) => Math.ceil(JSON.stringify(x ?? '').length / 4);
const log = (...a) => console.log(new Date().toISOString(), ...a);

// Daily budget: stops loops or anyone burning tokens.
const usageFile = join(DIR, 'usage.json');
function usage() {
  const day = new Date().toISOString().slice(0, 10);
  try { const u = JSON.parse(readFileSync(usageFile)); if (u.day === day) return u; } catch {}
  return { day, calls: 0, tokens: 0 };
}
function spend(calls, tokens) { const u = usage(); u.calls += calls; u.tokens += tokens; writeFileSync(usageFile, JSON.stringify(u)); }
function checkBudget() {
  const u = usage();
  if (u.calls >= +(env.DAILY_MAX_CALLS || 600) || u.tokens >= +(env.DAILY_MAX_TOKENS || 3000000))
    throw Object.assign(new Error('Daily budget reached'), { budget: true });
}

async function once(model, messages, extra) {
  checkBudget(); spend(1, estimate(messages));
  let content = '', finish = null, buf = ''; const tools = [];
  const res = await fetch(LLM + '/chat/completions', {
    method: 'POST', signal: AbortSignal.timeout(+(env.ROUND_MS || 600000)),
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (env.LITELLM_MASTER_KEY || 'x') },
    body: JSON.stringify({ model, messages, max_tokens: 8192, ...extra, stream: true }),
  });
  if (!res.ok) throw new Error(`${model} HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  const dec = new TextDecoder();
  try {
    for await (const chunk of res.body) {
      buf += dec.decode(chunk, { stream: true });
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line.startsWith('data:') || line.includes('[DONE]')) continue;
        const j = JSON.parse(line.slice(5));
        if (j.error) throw new Error(j.error.message);
        const c = j.choices?.[0]; if (!c) continue;
        const d = c.delta || c.message || {};
        if (d.content) content += d.content;
        for (const [n, t] of (d.tool_calls || []).entries()) {
          const s = (tools[t.index ?? n] ||= { id: '', type: 'function', function: { name: '', arguments: '' } });
          if (t.id) s.id = t.id;
          if (t.function?.name && !s.function.name) s.function.name = t.function.name;
          if (t.function?.arguments) s.function.arguments += t.function.arguments;
        }
        if (c.finish_reason) finish = c.finish_reason;
      }
    }
  } catch (e) { if (!content) throw e; finish = 'cut'; }
  finally { spend(0, estimate(content)); }
  return { content, tool_calls: tools.filter(Boolean), finish };
}

// Malibu cuts long replies: keep asking it to continue.
async function ask(model, messages, extra = {}) {
  let r = await once(model, messages, extra);
  for (let k = 0; k < 4 && !r.tool_calls.length && r.content && (!r.finish || r.finish === 'cut' || r.finish === 'length'); k++) {
    const more = await once(model, [...messages, { role: 'assistant', content: r.content },
      { role: 'user', content: 'Continue exactly where you stopped. Output only the rest. Do not repeat anything.' }], extra).catch(() => null);
    if (!more) break;
    r = { ...more, content: r.content + more.content };
  }
  if (!r.content.trim() && !r.tool_calls.length) throw new Error(model + ' empty reply');
  for (const t of r.tool_calls) JSON.parse(t.function.arguments || '{}');
  return r;
}

async function first(list, messages, extra) {
  let last;
  for (const m of list) {
    try { return { model: m, ...(await ask(m, messages, extra)) }; }
    catch (e) { if (e.budget) throw e; last = e; log('fail', m, e.message); }
  }
  throw last;
}

async function council(request, draft) {
  const prompt = [
    { role: 'system', content: 'Check the draft against the original request. List only real problems: wrong facts, broken code, missed instructions, weak writing. Be brief. If there are none, reply LGTM.' },
    { role: 'user', content: `REQUEST:\n${request}\n\nDRAFT:\n${draft}` }];
  const done = await Promise.allSettled(roles.reviewers.map(async (m) => ({ m, r: await ask(m, prompt, { max_tokens: 3000 }) })));
  const reviews = done.filter((x) => x.status === 'fulfilled').map((x) => x.value);
  done.filter((x) => x.status === 'rejected').forEach((x) => log('review failed', x.reason.message));
  log('reviewed by', reviews.map((x) => x.m).join(',') || 'nobody');
  if (reviews.every((x) => /^\W*LGTM/i.test(x.r.content))) return draft;
  const notes = reviews.map((x) => `${x.m}${roles.advisory.includes(x.m) ? ' (weak model: verify before trusting)' : ''}:\n${x.r.content.slice(0, 1500)}`).join('\n\n');
  try {
    const f = await first(roles.finalizer, [
      { role: 'system', content: 'Write the final answer to the request. Keep what is right in the draft and fix only real problems from the reviews. Never claim actions the draft did not do. Output only the answer.' },
      { role: 'user', content: `REQUEST:\n${request}\n\nDRAFT:\n${draft}\n\nREVIEWS:\n${notes}` }]);
    return f.content;
  } catch (e) { log('finalizer failed', e.message); return draft; }
}

// Only when every free API is down: Kaggle Qwen3 first, Modal Qwen 3.6 last.
async function lastResort(prompt) {
  const base = env.N8N_WEBHOOK_BASE; if (!base) throw new Error('All models failed');
  try {
    const h = { 'content-type': 'application/json', 'x-tm-secret': env.QWEN_ROUTER_KEY };
    const job = await (await fetch(base + '/qr-ask', { method: 'POST', headers: h, body: JSON.stringify({ prompt, quality: 'high', max_tokens: 2000, label: 'agent' }) })).json();
    if (String(job.routing || '').startsWith('no worker online')) await fetch(base + '/' + env.QWEN_WAKE_PATH, { method: 'POST' });
    const end = Date.now() + 1000 * +(env.KAGGLE_WAIT_SECONDS || 480);
    while (Date.now() < end) {
      await sleep(10000);
      const r = await (await fetch(`${base}/qr-result?job_id=${job.job_id}`, { headers: h })).json().catch(() => null);
      if (r?.result && !['pending', 'working'].includes(r.status)) return r.result;
    }
  } catch (e) { log('kaggle failed', e.message); }
  const r = await fetch(base + '/ask-ai', { method: 'POST', signal: AbortSignal.timeout(600000),
    headers: { 'content-type': 'application/json', 'x-api-key': env.ASK_AI_KEY }, body: JSON.stringify({ task: prompt, max_tokens: 4000 }) });
  const text = await r.text(); if (!r.ok || !text.trim()) throw new Error('All models failed');
  return text;
}

const text = (c) => (typeof c === 'string' ? c : (c || []).map((p) => p.text || '').join('\n'));
const clean = (list) => list.map((m) => {
  const o = { role: m.role === 'developer' ? 'system' : m.role, content: m.content ?? '' };
  for (const k of ['tool_calls', 'tool_call_id', 'name']) if (m[k]) o[k] = m[k];
  return o;
});

async function run(body) {
  const messages = clean(body.messages);
  const extra = body.tools?.length ? { tools: body.tools, ...(body.tool_choice && { tool_choice: body.tool_choice }) } : {};
  const request = text([...messages].reverse().find((m) => m.role === 'user')?.content).slice(0, 40000);
  let d;
  try { d = await first(roles.driver, messages, extra); }
  catch (e) { if (e.budget) throw e; return { content: await lastResort(request), tool_calls: [] }; }
  log('driver', d.model, d.tool_calls.length ? 'tools' : 'answer');
  if (d.tool_calls.length) return d;
  return { content: await council(request, d.content), tool_calls: [] };
}

async function chat(body, res) {
  const base = { id: 'council-' + Date.now(), created: Math.floor(Date.now() / 1000), model: 'council' };
  const send = (o) => res.write(`data: ${JSON.stringify(o)}\n\n`);
  let ping;
  if (body.stream) {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
    ping = setInterval(() => res.write(': working\n\n'), 10000);
  }
  try {
    const out = await run(body);
    const calls = out.tool_calls;
    const message = { role: 'assistant', content: out.content || null, ...(calls.length && { tool_calls: calls }) };
    const finish = calls.length ? 'tool_calls' : 'stop';
    const p = estimate(body.messages), c = estimate(message);
    const u = { prompt_tokens: p, completion_tokens: c, total_tokens: p + c };
    if (body.stream) {
      send({ ...base, object: 'chat.completion.chunk', choices: [{ index: 0, delta: { ...message, ...(calls.length && { tool_calls: calls.map((t, index) => ({ index, ...t })) }) }, finish_reason: null }] });
      send({ ...base, object: 'chat.completion.chunk', choices: [{ index: 0, delta: {}, finish_reason: finish }], usage: u });
      res.end('data: [DONE]\n\n');
    } else {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ...base, object: 'chat.completion', choices: [{ index: 0, message, finish_reason: finish }], usage: u }));
    }
  } catch (e) {
    log('error', e.message);
    const error = { error: { message: e.message } };
    if (body.stream) { send(error); res.end(); }
    else { res.writeHead(e.budget ? 429 : 503, { 'content-type': 'application/json' }); res.end(JSON.stringify(error)); }
  } finally { clearInterval(ping); }
}

http.createServer((req, res) => {
  const json = (code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (req.url === '/health') return json(200, { ok: true, usage: usage() });
  if (req.headers.authorization !== 'Bearer ' + env.AGENT_KEY) return json(401, { error: { message: 'unauthorized' } });
  if (req.url === '/v1/models') return json(200, { data: [{ id: 'council', object: 'model' }] });
  if (req.method !== 'POST' || req.url !== '/v1/chat/completions') return json(404, {});
  let raw = '';
  req.on('data', (d) => { raw += d; if (raw.length > 8e6) req.destroy(); });
  req.on('end', () => { let body; try { body = JSON.parse(raw); } catch { return json(400, {}); } chat(body, res); });
}).listen(PORT, '127.0.0.1', () => log('council on 127.0.0.1:' + PORT));
