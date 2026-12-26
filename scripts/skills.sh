#!/usr/bin/env bash
# Latest community skills from two reputable repos, then our own on top.
cd "$(dirname "$0")/.."
dest=~/.openclaw/skills; mkdir -p "$dest"
get() { repo=$1; shift; dir=/tmp/$(basename "$repo"); rm -rf "$dir"
  git clone -q --depth 1 "https://github.com/$repo" "$dir" && for s in "$@"; do cp -r "$dir/skills/$s" "$dest/"; done; }
get obra/superpowers brainstorming writing-plans systematic-debugging test-driven-development verification-before-completion
get anthropics/skills frontend-design webapp-testing algorithmic-art skill-creator
cp -r skills/. "$dest/"
