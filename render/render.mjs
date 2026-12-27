// node render/render.mjs scene.js out.mp4  (720x1280, 24 fps). The scene sets window.renderFrame(t) and window.DURATION.
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const [scene, out = 'out.mp4', check] = process.argv.slice(2);
const html = `<!doctype html><body style="margin:0;background:#000;overflow:hidden">
<script type="importmap">{"imports":{"three":"http://scene.local/three/three.module.js","three/addons/":"http://scene.local/addons/"}}</script>
<script type="module" src="http://scene.local/scene.js"></script></body>`;
const fail = (m) => { console.error(m); process.exit(1); };
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 720, height: 1280 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.addInitScript(() => { window.requestAnimationFrame = () => 0; }); // only renderFrame may draw
await page.route('**/*', (r) => {
  const u = new URL(r.request().url());
  if (u.hostname !== 'scene.local') return r.abort();
  const p = u.pathname;
  if (p === '/') return r.fulfill({ contentType: 'text/html', body: html });
  if (p === '/favicon.ico') return r.fulfill({ status: 204 });
  const file = p === '/scene.js' ? resolve(scene)
    : p.startsWith('/three/') ? join(here, 'node_modules/three/build', p.slice(7))
    : p.startsWith('/assets/') ? join(here, 'assets', p.slice(8)) : p.startsWith('/addons/') ? join(here, 'node_modules/three/examples/jsm', p.slice(8)) : null;
  if (!file || !existsSync(file)) return r.fulfill({ status: 404, body: '' });
  return r.fulfill({ contentType: 'text/javascript', body: readFileSync(file) });
});
await page.goto('http://scene.local/');
await page.waitForFunction(() => typeof window.renderFrame === 'function', null, { timeout: 30000 })
  .catch(() => fail('window.renderFrame was not defined. ' + errors.join(' | ')));
const seconds = Math.min(10, await page.evaluate(() => window.DURATION || 6));
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '24', '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '25', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
const test = check ? readFileSync(check, 'utf8') : null;
for (let i = 0; i < seconds * 24; i++) {
  await page.evaluate((t) => window.renderFrame(t), i / 24).catch((e) => errors.push(e.message));
  if (errors.length) fail(errors.slice(0, 3).join(' | '));
  if (test) { const bad = await page.evaluate(`(${test})(${i / 24}, ${i === seconds * 24 - 1})`); if (bad) fail(bad); }
  const shot = await page.screenshot({ type: 'jpeg', quality: 90 });
  if (!ff.stdin.write(shot)) await new Promise((r) => ff.stdin.once('drain', r));
}
ff.stdin.end();
const code = await new Promise((r) => ff.on('close', r));
await browser.close();
if (code) fail('ffmpeg failed');
console.log('OK ' + out);
