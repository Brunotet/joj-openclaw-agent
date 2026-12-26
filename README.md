# joj-openclaw-agent
OpenClaw with a "council" model: one model does the work, three check every final answer.

**Public repo: never commit keys.** Keys live in Codespaces secrets.

- Talk to it: `openclaw chat` in the Codespace terminal.
- Models: `litellm.yaml`. Roles (driver, reviewers, finalizer): `providers.json`. Restart the Codespace after changes.
- Video: `node render/render.mjs scene.js out.mp4`
- Safety: everything listens on 127.0.0.1 with a random key, and there is a daily budget (600 calls, 3,000,000 tokens).
- Test results: `status/`
