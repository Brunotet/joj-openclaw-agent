#!/usr/bin/env bash
# Every start: only the skills that passed testing, the 3D character, web search and small upgrades.
cd "$(dirname "$0")/.."
S=~/.openclaw/skills; mkdir -p "$S" render/assets ~/.agent
d=/tmp/sk-superpowers; [ -d "$d" ] || git clone -q --depth 1 https://github.com/obra/superpowers "$d"
cp -r "$d/skills/verification-before-completion" "$S/"
cp -r skills/. "$S/"
(cd "$S" && rm -rf humanizer social copywriting copy-editing storytelling threejs-animation threejs-lighting threejs-loaders threejs-materials frontend-design webapp-testing systematic-debugging test-driven-development)
[ -s render/assets/RobotExpressive.glb ] || curl -sfL -o render/assets/RobotExpressive.glb https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/RobotExpressive/RobotExpressive.glb
openclaw plugins list 2>/dev/null | grep -qi duckduckgo || openclaw plugins install @openclaw/duckduckgo-plugin < /dev/null >> ~/.agent/update.log 2>&1
grep -q "'/assets/'" render/render.mjs || sed -i "s#: p.startsWith('/addons/')#: p.startsWith('/assets/') ? join(here, 'assets', p.slice(8)) : p.startsWith('/addons/')#" render/render.mjs
sed -i 's/175000/600000/; s/slice(0, 12000)/slice(0, 40000)/' council/server.mjs
sed -i 's/max_tokens: 3000,/max_tokens: 12000,/' tools/look.mjs
git commit -qm 'apply upgrades' render/render.mjs council/server.mjs tools/look.mjs 2>/dev/null && git push -q
# One-off skill evaluation: runs in the background until eval/results.json says done.
if [ -f eval/skills.py ] && ! grep -q '"done"' eval/results.json 2>/dev/null; then
  setsid nohup bash -c 'python3 -m pip install -q bpy; python3 eval/skills.py; git add eval/results.json; git commit -qm "eval results"; git pull -q --rebase --autostash; git push -q' > ~/.agent/eval.log 2>&1 &
fi
true
