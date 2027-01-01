# Contributing

Bug reports and ideas are welcome in [Issues](https://github.com/thevalidcreative/undertone/issues). For a bug, say what you did, what happened, and which device and browser you used. For a search problem, include exactly what you typed.

## Making a change

1. Read [How Undertone works](docs/architecture.md).
2. Create a branch from `main`.
3. Run `npm install`, then `npm run dev`.
4. Before you open a pull request, run `npm test` and `npm run build`. Both must pass.
5. Describe what changed and why. Add a screenshot if it changes a screen.

Add a test when you change search, video matching or the queue.

## Ground rules

- Use only official sources. Don't add anything that downloads or extracts audio from YouTube or other services.
- Keep YouTube's player visible while it plays.
- Don't display song lyrics, which need a licence.
- Never commit API keys or other secrets.
