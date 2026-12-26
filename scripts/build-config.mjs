import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const cfg = JSON.parse(readFileSync(new URL('../providers.json', import.meta.url), 'utf8'));
const dir = join(homedir(), '.openclaw');
const file = join(dir, 'openclaw.json');
mkdirSync(dir, { recursive: true });
const out = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};

const providers = {};
const refs = [];
const skipped = [];
for (const entry of cfg.models) {
  const m = typeof entry === 'string' ? { model: entry } : entry;
  const cut = m.model.indexOf('/');
  const pid = m.model.slice(0, cut);
  const id = m.model.slice(cut + 1);
  const p = cfg.providers[pid];
  if (!p || !process.env[p.keyEnv]) { skipped.push(m.model); continue; }
  providers[pid] ??= { baseUrl: p.baseUrl, apiKey: '${' + p.keyEnv + '}', api: 'openai-completions', models: [] };
  providers[pid].models.push({ id, name: id, contextWindow: m.contextWindow ?? 64000, maxTokens: m.maxTokens ?? 8192 });
  refs.push(m.model);
}

out.gateway = { mode: 'local', ...out.gateway };
if (refs.length) {
  out.models = { ...out.models, providers: { ...out.models?.providers, ...providers } };
  out.agents = { ...out.agents, defaults: { ...out.agents?.defaults, model: { primary: refs[0], fallbacks: refs.slice(1) } } };
}
writeFileSync(file, JSON.stringify(out, null, 2) + '\n');
console.log(refs.length ? 'Models, strongest first: ' + refs.join(' -> ') : 'No models yet. Fill providers.json and add the keys as Codespaces secrets.');
if (skipped.length) console.log('Skipped (missing provider or key): ' + skipped.join(', '));
