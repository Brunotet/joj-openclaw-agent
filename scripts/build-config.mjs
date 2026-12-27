import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';

try { execFileSync('bash', ['scripts/update.sh'], { stdio: 'inherit', timeout: 900000 }); } catch (e) { console.error('update failed', e.message); }

const dir = join(homedir(), '.openclaw');
const file = join(dir, 'openclaw.json');
mkdirSync(dir, { recursive: true });
const out = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};

out.gateway = { ...out.gateway, mode: 'local' };
out.tools = { ...out.tools, web: { ...out.tools?.web, search: { ...out.tools?.web?.search, provider: 'duckduckgo' } } };
out.models = { ...out.models, providers: { council: {
  baseUrl: 'http://127.0.0.1:4100/v1', apiKey: process.env.AGENT_KEY, api: 'openai-completions', timeoutSeconds: 1800,
  models: [{ id: 'council', name: 'council', input: ['text', 'image'], contextWindow: 128000, maxTokens: 8192 }] } } };
out.agents = { ...out.agents, defaults: { ...out.agents?.defaults, model: { primary: 'council/council' } } };
writeFileSync(file, JSON.stringify(out, null, 2) + '\n', { mode: 0o600 });

// The task worker starts on every boot.
rmSync(join(homedir(), '.agent', 'demo-done'), { force: true });
