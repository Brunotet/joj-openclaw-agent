#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
git pull --ff-only || echo "git pull skipped"
mkdir -p ~/.openclaw/skills
cp -r skills/. ~/.openclaw/skills/
node scripts/build-config.mjs
