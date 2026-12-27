// node tools/look.mjs video.mp4 "what it should show"  -> saves a 4-frame sheet and asks the vision model.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';

const [video, want = ''] = process.argv.slice(2);
const sheet = video.replace(/\.mp4$/, '') + '-frames.jpg';
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', video, '-vf', "select='not(mod(n\\,36))',scale=270:-1,tile=4x1", '-frames:v', '1', sheet]);
const key = process.env.LITELLM_MASTER_KEY || readFileSync(homedir() + '/.agent/env', 'utf8').match(/LITELLM_MASTER_KEY=(\S+)/)[1];
const res = await fetch('http://127.0.0.1:4000/v1/chat/completions', {
  method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
  body: JSON.stringify({ model: 'qwen', max_tokens: 12000, messages: [{ role: 'user', content: [
    { type: 'text', text: `These are 4 frames in time order from one video. It should show: ${want}. Describe what you actually see, say whether the objects move between frames, list visual faults, and end with PASS or FAIL.` },
    { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + readFileSync(sheet).toString('base64') } }] }] }),
});
const data = await res.json();
console.log(data.choices?.[0]?.message?.content || JSON.stringify(data).slice(0, 300));
