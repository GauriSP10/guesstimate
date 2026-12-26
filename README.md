# Guesstimate

A Chrome extension (Manifest V3) that trains **Fermi-style estimation**. You get a question like "How many piano tuners work in Chicago?", guess a **range**, and code checks it against a reference answer it computed itself. Built for fun: treat every answer as a good estimate, not a fact.

<video src="docs/demo.mp4" controls muted width="100%"></video>

**[Watch the demo video](docs/demo.mp4)**: three questions, hints, a miss, and the step-by-step breakdown. Recorded and edited by AI with [OpenScreen](https://github.com/getopenscreen/openscreen).

## Why Fermi-style reasoning

Fermi estimation turns "I have no idea" into a number you can defend. Split a hard question into pieces you can estimate, make an assumption for each, combine them, and sanity-check the result. Aim for a range, not a single number. When you miss, the steps show which assumption to question, so the next guess is better.

## Features

- Range guess in the question's unit; high can be at most 10x low
- Up to 3 hints that never change pass or fail
- PASS or FAIL against a reference answer computed by code, never judged by AI
- Step-by-step breakdown of how the answer adds up, with your range drawn against it
- Session summary of every question, tap any one to review it
- Six categories, plus your own topics (up to 5), light and dark mode, a color wheel
- AI-written questions (optional), checked by code before you see them
- Opens in the browser side panel; progress is saved if you close it

## Quick start

Needs Node.js 20+ and Chrome 114+.

```
npm install
npm run build
```

In Chrome: `chrome://extensions` → turn on **Developer mode** → **Load unpacked** → choose `dist/` → click the Guesstimate icon.

| Command | Purpose |
|---|---|
| `npm test` | Unit tests (Vitest) |
| `npm run lint` | ESLint (also blocks browser APIs in `src/core/`) |
| `npm run typecheck` | Strict TypeScript |
| `npm run validate-bank` | Validates the built-in questions and prints their computed answers |

Windows Smart App Control can block Rollup's native binary; turn it off or map `rollup` to `npm:@rollup/wasm-node` with an npm override.

## AI-written questions

The game works offline with 12 built-in questions. AI questions come from [Groq](https://groq.com) (`openai/gpt-oss-20b`, set in `src/config.ts`):

- **Hosted key:** deploy the proxy in `proxy/` and set `PROXY.url` in `src/config.ts`. Players need no key. See `proxy/README.md`.
- **Your own key:** create one at <https://console.groq.com/keys>, paste it in **Settings**. It wins over the hosted one.

Then turn on **AI-written questions**. If a key is missing, rate-limited or rejected, the game quietly uses a built-in question.

**Your own topics:** type a subject ("Space", "Cricket") and the AI writes questions about it. Topics are cleaned and filtered, stay on your device, and are never added to the shared pool.

**Shared pool:** questions made with the shared key are re-checked on the server and reused by all players. A **Recommend this question?** toggle decides which are shown more often; disliked ones are hidden.

## How it works

- **The reference answer is never taken from an LLM.** `evaluateChain` applies each assumption's `multiply` or `divide` in order, and the same assumptions fill the explanation, so they can't disagree.
- **AI output is untrusted.** Every question passes the same pipeline as the built-in ones: schema, exactly 3 hints, plausible bounds, finite positive reference, and **dimensional analysis** (units like `tunings/piano/year` must reduce to the target unit). Failures retry twice, then are discarded.
- **Pure core.** `src/core/` has no browser APIs, so scoring and validation are easy to test. `src/llm/` holds the provider interface and Groq adapter, `src/background/` the service worker and prefetch buffer, `src/popup/` the vanilla TypeScript UI (text nodes only, never HTML).
- **Hosted proxy.** A small Cloudflare Worker (D1 database) keeps the Groq key secret, accepts only this extension's origin, forwards only the game's request shape, and rate-limits.
- **Accessible.** PASS/FAIL differ by word, icon and border, not color alone; everything is keyboard-reachable; `prefers-reduced-motion` turns animation off.
- **One runtime dependency:** `lottie-web` (light build). The rest is dev tooling.

## Security and privacy

- Data stays on your device in `chrome.storage.local`. No accounts, analytics or tracking. Full details in [PRIVACY.md](PRIVACY.md).
- Sent off-device: a category or topic plus recent question titles, to Groq (directly with your key, or via the proxy). Votes are anonymous counts. The proxy keeps request counters by network address for under an hour.
- Your key is read only by the service worker, sent as a header, never logged. The hosted key is a Cloudflare secret, not in this repo.
- Manifest V3 default CSP (no inline or remote scripts, no `eval`), one host permission (`api.groq.com`), and messages accepted only from the extension itself.
- Known limit: the origin check can't stop someone faking the header; request limits cap the damage.

## Releasing

See [DEPLOY.md](DEPLOY.md). The proxy only answers extension IDs listed in `ALLOWED_ORIGIN` (`proxy/wrangler.toml`, comma-separated). Your unpacked copy and the store version have different IDs, so list both and run `npx wrangler deploy` before publishing.

## Credits

Built with [Claude Code](https://claude.com/claude-code). The demo video was recorded and edited with [OpenScreen](https://github.com/getopenscreen/openscreen), a free, open-source screen recorder made by its [contributors](https://github.com/getopenscreen/openscreen/graphs/contributors), driven by Claude Code through MCP. Animations by [lottie-web](https://github.com/airbnb/lottie-web), questions by [Groq](https://groq.com).

## License

MIT, see [LICENSE](LICENSE).
