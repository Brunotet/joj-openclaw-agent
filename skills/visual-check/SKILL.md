---
name: visual-check
description: Use to see whether a rendered video or animation really shows what was asked.
---
# Visual check
Run from the repo root: `node tools/look.mjs path/video.mp4 "what it should show"`
If it ends with FAIL, fix the listed faults, render again and re-check. At most 3 rounds, then report honestly.
