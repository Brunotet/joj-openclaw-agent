# joj-openclaw-agent

OpenClaw in GitHub Codespaces, running on free LLM APIs.

**This repo is public. Never put API keys in it.**

## Use it

1. Add each key in GitHub Settings > Codespaces > Secrets and give this repo access.
2. Add the provider and its models to `providers.json`, strongest model first.
3. Stop and start the Codespace, then run `openclaw chat` in its terminal.

## providers.json example

```json
{
  "providers": {
    "myprovider": { "baseUrl": "https://example.com/v1", "keyEnv": "MYPROVIDER_API_KEY" }
  },
  "models": ["myprovider/strong-model", "myprovider/fast-model"]
}
```

When a model hits its limit, OpenClaw moves to the next one in the list.
