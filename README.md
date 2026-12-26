# Guesstimate

![Guesstimate demo](docs/demo.gif)

*The demo above was recorded and edited by AI with [OpenScreen](https://github.com/getopenscreen/openscreen), a free, open-source screen recorder and editor. See [Credits](#credits).*

## Why Fermi-style reasoning

Fermi estimation turns "I have no idea" into a number you can defend. Split a hard question into pieces you can estimate, make an assumption for each one, combine them, and sanity-check the result. Aim for a range, not a single number. When you miss, the steps show you which assumption to question, so the next guess is better.

What the demo shows:

- A range guess in the question's unit, with the high end at most 10x the low end
- Up to 3 progressive hints, which never change pass or fail
- PASS or FAIL against a reference answer computed by code, never judged by AI
- A step-by-step breakdown of how the answer adds up, with your range drawn against it
- A session summary of every question, ready to reopen

## About

A puzzle-game Chrome extension (Manifest V3) that trains Fermi-style estimation.
"How many piano tuners work in Chicago?" You give a **range**; code checks it
against a reference answer it computed itself. Built for fun: treat every
answer as a good estimate, not a fact.

- Opens in the browser's **side panel** when you click the toolbar icon, so it stays open while you switch tabs. No new-tab page, no daily question, no analytics.
- Local-first. Everything lives in `chrome.storage.local`. The only server is an optional small proxy that holds a shared Groq key (see `proxy/README.md`).
- Permissions: `storage`, `sidePanel`, and a host permission for `https://api.groq.com/*` only.
- No remote code, no `eval`, no remote fonts, no analytics, no tracking.
- Needs Chrome 114 or newer (for the side panel).

## Setup

Requires Node.js 20+.

```
npm install
npm run build          # type-checks, then bundles into dist/
```

Load it in Chrome:

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `dist/` folder.
4. Click the Guesstimate icon (pin it from the puzzle-piece menu) to open the side panel.

The icon source art is `assets/logo.webp`; the PNG sizes Chrome uses are in `public/icons/`.

After changing code: `npm run build`, then click the reload arrow on the extension card.

| Command | What it does |
|---|---|
| `npm test` | Unit tests (Vitest) |
| `npm run lint` | ESLint (also blocks browser APIs inside `src/core/`) |
| `npm run typecheck` | Strict TypeScript |
| `npm run validate-bank` | Runs the full validation pipeline on every bank question and prints the computed reference answers |

> **Windows note:** if Windows Smart App Control blocks Rollup's native binary
> (`rollup.win32-x64-msvc.node`), either turn Smart App Control off or add an
> npm override mapping `rollup` to `npm:@rollup/wasm-node`.

## AI-written questions

The game works fully offline with the 12 built-in questions. AI questions come from [Groq](https://groq.com) in one of two ways:

- **Hosted key (no setup for players):** if you deploy the proxy in `proxy/` and put its address in `PROXY.url` in `src/config.ts`, everyone gets AI questions without a key. See `proxy/README.md`.
- **Your own key:** create a free key at <https://console.groq.com/keys>, open **Settings** in the extension, paste it and click **Save key**. A key you paste wins over the hosted one.

Then turn on **AI-written questions** on the home screen.

The key is stored in `chrome.storage.local` only (never `sync`), is only read by
the service worker, is sent as a request header (never in a URL), and is never logged.

With neither a key nor a proxy the AI option is shown disabled with an explanation. On a rate
limit (429), a network error, or a rejected key, the game quietly uses a built-in
question and shows a small notice.

## How the game works

1. Pick one or more categories (defined once in `src/config.ts`).
2. Enter a low and a high guess in the question's unit.
3. Blocked (not counted as an attempt) unless: low > 0, low <= high, high/low <= 10.
4. **PASS** if low <= reference <= high, otherwise **FAIL**. Plain math. An LLM never judges anything.
5. Up to 3 progressive hints; they never change pass/fail, and the count is recorded.
6. The result shows the reference, your range and the step-by-step explanation of how the answer adds up, then **Next question** or **End session**.
7. The session summary lists each question with pass/fail and hints used, plus totals ("4 of 6 passed, 5 hints used"). Tap any question in the summary to reopen its full details, with Previous and Next to step through them.

The panel can be closed at any time, so the in-progress session (current question, hints
revealed, even the numbers you've typed) is saved to `chrome.storage.local` and restored.

## Architecture

```
 popup (UI)                         service worker                  Groq API
 ----------                         --------------                  ----------
 screens/*  --- messages --->  getQuestion / prefill / status
 app.ts (state, actions)            |  prefetch buffer (~3 per category set)
   |                                |  generateValidatedQuestion()  --fetch-->  chat/completions
   | pure game logic                |    retry up to 2x, then discard   <--JSON--
   v                                v
 src/core  (no browser APIs)   src/llm  (provider interface + Groq adapter)
   types, schema, units, evaluate,        |
   validate, scoring, explain,            v
   session, pick, format            chrome.storage.local  (session, key, buffer, prefs)
```

- `src/core/` is pure TypeScript with no `chrome`/DOM, so scoring and validation are easy to test.
- `src/llm/provider.ts` defines `LLMProvider { isAvailable(); generateQuestion(categories, avoidList) }`.
  Groq is the only adapter. `promptApi.stub.ts` is a clearly marked, unimplemented placeholder for a future Chrome on-device (Prompt API) adapter.
- `src/background/` holds the service worker and the prefetch buffer.
- `src/popup/` is vanilla TS. Text is always added as text nodes, never HTML, so AI output can't inject markup.

## Design decisions

- **The reference answer is never stored or taken from an LLM.** `evaluateChain` starts at 1 and applies each assumption's `multiply`/`divide` in order. The same assumptions fill the explanation, so the explanation can't disagree with the answer.
- **Everything the AI writes is untrusted.** Each question goes through the same pipeline as the bank: schema, exactly 3 non-empty hints, plausible bounds, reference finite and > 0, and **dimensional analysis**. Units such as `tunings/piano/year` are parsed into dimension vectors, and the whole chain must reduce to `targetUnit`, so a flipped multiply/divide or a wrong unit is rejected. Failures retry up to 2 times, then are discarded.
- **One schema** for bank and AI questions (`src/core/types.ts`); AI questions also carry `modelId` and `promptVersion`.
- **Stateless, single-shot prompts.** No chat history. Each call includes the last ~10 prompts as an "avoid" list.
- **Prefetch buffer**, so the player never waits: if no AI question is ready, a built-in one is used immediately and the buffer keeps filling.
- **Model:** `openai/gpt-oss-20b` on Groq, set as a constant in `src/config.ts` (and `MODEL` in `proxy/wrangler.toml` for the hosted key). Groq model names change over time, so check them against your account's model list.
- **Hosted proxy:** a small Cloudflare Worker keeps one Groq key secret, checks the request comes from this extension, forwards only the game's request shape, and enforces hourly and daily limits.
- **Your own topics:** on the home screen, players can type a subject ("Space", "Cricket", "Coffee"; up to 5, 2 to 30 letters or numbers) and the AI writes questions about it, mixed in with any categories they pick. Topics are cleaned and lightly filtered before they get near a prompt, the prompt tells the AI to treat the topic only as a subject and keep things suitable for all ages, and every question still goes through the same checks, with the answer always computed by code. These questions stay on the player's device: they are never added to the shared pool and have no recommend toggle. Topics need AI-written questions to be on.
- **Shared question pool:** AI questions made with the shared key are checked again on the server and added to a pool that all players draw from, so one generated question serves many people and the Groq allowance goes further. Players never see a question twice. After answering an AI question, a small **Recommend this question?** toggle (Yes / No, changeable) tells the server which ones to show more often; questions that enough players dislike are hidden automatically. Near-duplicate questions are refused. See `proxy/README.md`.
- **Color wheel:** the rainbow button in the header opens a wheel that recolors the whole UI. Text and button colors are adjusted automatically so they stay readable in light and dark mode.
- **Look and accessibility:** a rounded, step-by-step design ("Pick topics → Guess a range → See how it adds up") with system fonts (no font files to bundle; MV3 forbids remote fonts). Light by default, with a moon/sun button for dark mode (the first launch follows the OS setting; your choice is remembered). Four small hand-written Lottie animations (a dartboard on the home screen, PASS burst, FAIL wobble, summary sparkle) play once and are recolored from the theme; the player is `lottie-web`'s light build, which needs no `eval` and so is allowed in MV3. The result screen draws a log-scale number line of your range against the answer. PASS/FAIL differ by word, icon and border style (not color alone), selected categories show a check mark, focus is visible, everything is keyboard-reachable, and `prefers-reduced-motion` turns animation off. No sound.
- **Plain Vite, no CRX plugin, and one runtime dependency**: `lottie-web` (MIT), imported from its `lottie_light` build only. Everything else is a devDependency. This keeps the build easy to understand.

## Security and privacy

- **Your data stays on your device.** Sessions, settings and any key you paste live in `chrome.storage.local` (never `sync`). There is no account, analytics or tracking.
- **What leaves the device:** the text of a question request (a category and a list of recent question titles) goes to Groq, either directly with your own key or through the hosted proxy on Cloudflare. Questions made through the hosted proxy are also stored in the shared pool (question text only). Your recommend votes are sent as anonymous counts ("yes", "no" or "taken back" for one question), with no account or identifier. Which questions you have seen, how you voted, and your custom topics are kept only on your device. A custom topic you type is sent to Groq inside the question request (directly, or through the hosted proxy), like the category names are, but is never stored in the shared pool. No personal information is included. The proxy keeps request counters, keyed by network address, for rate limiting; they expire within the hour.
- **Your own key** is read only by the service worker, sent as an `Authorization` header (never in a URL), and never logged or sent to the panel.
- **The hosted key** exists only as a Cloudflare secret. It is not in this repo or the extension. The proxy only accepts requests from this extension's origin, rebuilds each request from the few fields the game uses, caps request size, output length and request rate, and never passes Groq's error text on to players.
- **AI output is untrusted.** It is validated before use and only ever shown as text, never as HTML.
- **Extension hardening:** Manifest V3's default content security policy (no inline or remote scripts, no `eval`), a single host permission, and messages accepted only from the extension's own pages.
- Known limits: the Origin check keeps other websites out but cannot stop someone who writes their own script and fakes the header. The request limits are what cap the damage there. Worst case, the shared key's daily allowance is used up and everyone falls back to built-in questions.

## Releasing

See **DEPLOY.md** for the full checklist (the proxy, local testing, the Chrome Web Store listing and what to watch afterwards). **PRIVACY.md** is the privacy policy to host and link from the store listing.

The one thing to remember: the proxy only answers extension IDs listed in `ALLOWED_ORIGIN` (`proxy/wrangler.toml`, comma-separated). Your unpacked copy and the Chrome Web Store version have different IDs, so list both and run `npx wrangler deploy` before you publish.

## Credits

- **Demo video:** recorded, edited and exported with [OpenScreen](https://github.com/getopenscreen/openscreen), a free, open-source (MIT) screen recorder and editor made by the [OpenScreen contributors](https://github.com/getopenscreen/openscreen/graphs/contributors). Thank you for building it and for exposing it to AI agents through MCP. Claude Code drove it to film the session, add the zooms and callouts, and export the GIF.
- **Code:** written with [Claude Code](https://claude.com/claude-code).
- **Animations:** [lottie-web](https://github.com/airbnb/lottie-web) (MIT).
- **AI-written questions:** [Groq](https://groq.com), running the open model `openai/gpt-oss-20b`.

## License

MIT, see [LICENSE](LICENSE).
