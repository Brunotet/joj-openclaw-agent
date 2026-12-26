#!/usr/bin/env bash
# Runs on every Codespace start: keys, config, router, council, first-run test.
cd "$(dirname "$0")/.."
export PATH="$PATH:$HOME/.local/bin"
git pull -q --rebase || true
mkdir -p ~/.agent ~/.openclaw/skills && cp -r skills/. ~/.openclaw/skills/
if [ ! -f ~/.agent/env ]; then
  (umask 077; printf 'export AGENT_KEY=%s\nexport LITELLM_MASTER_KEY=sk-%s\n' "$(openssl rand -hex 24)" "$(openssl rand -hex 24)" > ~/.agent/env)
fi
. ~/.agent/env
node scripts/build-config.mjs
pkill -f 'litellm --config'; pkill -f 'council/server.mjs'
setsid nohup litellm --config litellm.yaml --host 127.0.0.1 --port 4000 > ~/.agent/litellm.log 2>&1 &
setsid nohup node council/server.mjs > ~/.agent/council.log 2>&1 &
[ -f ~/.agent/demo-done ] || setsid nohup node demo/run.mjs > ~/.agent/demo.log 2>&1 &
sleep 2
