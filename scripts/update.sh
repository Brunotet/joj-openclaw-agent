#!/usr/bin/env bash
# Every start: proven community skills, the 3D character, web search and small upgrades.
cd "$(dirname "$0")/.."
S=~/.openclaw/skills; mkdir -p "$S" render/assets ~/.agent
get() { repo=$1; shift; d=/tmp/sk-$(basename "$repo"); [ -d "$d" ] || git clone -q --depth 1 "https://github.com/$repo" "$d" || return
  for p in "$@"; do n=$(basename "$p"); [ "$p" = . ] && n=$(basename "$repo"); mkdir -p "$S/$n"; cp -r "$d/$p/." "$S/$n/"; rm -rf "$S/$n/.git"; done; }
get blader/humanizer .
get coreyhaines31/marketingskills skills/social skills/copywriting skills/copy-editing
get CloudAI-X/threejs-skills skills/threejs-animation skills/threejs-lighting skills/threejs-loaders skills/threejs-materials
get obra/superpowers skills/systematic-debugging skills/test-driven-development skills/verification-before-completion
get anthropics/skills skills/webapp-testing skills/frontend-design
cp -r skills/. "$S/"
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
