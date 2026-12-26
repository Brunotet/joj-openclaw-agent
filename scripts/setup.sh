#!/usr/bin/env bash
# Installs the latest versions. Output goes to ~/.agent/setup.log
cd "$(dirname "$0")/.."
mkdir -p ~/.agent
{
  npm install -g openclaw@latest
  python3 -m pip install --upgrade "litellm[proxy]"
  sudo apt-get update -qq || true
  sudo apt-get install -y -qq ffmpeg
  npm install --prefix render three@latest playwright@latest
  render/node_modules/.bin/playwright install --with-deps chromium
  bash scripts/skills.sh
} > ~/.agent/setup.log 2>&1
