# Deploying Guesstimate for real

Two things go live: the **proxy** (Cloudflare, holds the Groq key and the shared question pool) and the **extension** (Chrome Web Store). Do them in this order. Everything marked **you** needs your own accounts; nothing here is done for you.

Run commands from the folder named in each step. On Windows, use PowerShell and refresh PATH if `node` is not found.

## 0. Before you start

- [ ] A Groq API key from <https://console.groq.com/keys> (free). Do not paste it into chat, files or the extension.
- [ ] A Cloudflare account (free plan is enough). `npx wrangler login`, then `npx wrangler whoami` to check it is the right account.
- [ ] A Google account for the Chrome Web Store developer dashboard.
- [ ] Delete leftovers from the Gemini version: the old Google key (Google AI Studio), `npx wrangler secret delete GEMINI_API_KEY`, and the old KV namespace (Cloudflare dashboard, Workers & Pages, KV).

## 1. The proxy (folder: `proxy`)

1. **Create the database (once):** `npx wrangler d1 create guesstimate`. Copy the `database_id` it prints into `wrangler.toml`, replacing the placeholder.
2. **Create the tables:** `npx wrangler d1 execute guesstimate --remote --file=schema.sql` (safe to run again).
3. **Check the model name.** In `wrangler.toml`, `MODEL` must be a model your Groq account lists (Groq console, Docs, Models). Names change over time.
4. **Store the key as a secret:** `npx wrangler secret put GROQ_API_KEY`, then paste the key at the prompt. It is saved nowhere else.
5. **Allow your extension.** Set `ALLOWED_ORIGIN` in `wrangler.toml` to `chrome-extension://<ID>`. For now use your test copy's ID (`chrome://extensions`, Developer mode). In step 3 below you add the store ID too, separated by a comma.
6. **Deploy:** `npx wrangler deploy`. Note the address it prints. It should match `PROXY.url` in `src/config.ts`.
7. **Check it:**
   - `curl -i -X OPTIONS https://<your-address>/generate -H "Origin: chrome-extension://<ID>"` should answer `204`.
   - The same without the `Origin` header (or with a different one) should answer `403`.

## 2. Test the extension on your computer (folder: project root)

1. `npm install`, then `npm test` and `npm run build`. All tests should pass.
2. `chrome://extensions`, Developer mode on, Load unpacked, choose `dist/`. Pin it and click the icon: the side panel opens.
3. With no key saved, turn on **AI-written questions**. After a few seconds an "AI" question should appear. Answer it and use the **Recommend** toggle.
4. Try a custom topic (for example "Space") and a topic-only game.
5. In Settings, "Last AI problem" should be empty. If it shows a number, that is the AI service's status: 429 means a rate limit, 400 or 404 usually means a wrong `MODEL`.
6. Watch live requests with `npx wrangler tail` (from `proxy`).

## 3. The Chrome Web Store

1. **Build the package:** `npm run build`, then zip the *contents* of `dist/` (so `manifest.json` is at the top of the zip, not inside a folder). A ready zip: `release/guesstimate-<version>.zip` if one was made for you.
2. **Developer account (you):** open the Chrome Web Store developer dashboard and register. There is a one-time registration fee and Google requires 2-step verification; check the current amount on the sign-up page.
3. **Upload as a new item.** The dashboard now shows the item's **ID**. Copy it.
4. **Allow the store version on the proxy.** In `proxy/wrangler.toml` set
   `ALLOWED_ORIGIN = "chrome-extension://<test ID>,chrome-extension://<store ID>"` and run `npx wrangler deploy`. Do this before publishing, or store users get built-in questions only.
5. **Fill in the listing:**
   - Name, short description, full description, category, language.
   - Store icon: `public/icons/icon-128.png`.
   - Screenshots (the dashboard states the required sizes; 1280×800 has been accepted) and, if requested, a small promo tile.
   - **Privacy policy URL:** host `PRIVACY.md` somewhere public (for example a GitHub page or a gist) and paste the link. Add your contact in it first.
6. **Privacy practices tab:**
   - *Single purpose:* "A game that trains estimation (Fermi-style) skills."
   - *Permission reasons:* `storage` to save progress and settings on the device; `sidePanel` to show the game in the browser side panel; host permission for `api.groq.com` to let players who paste their own key fetch AI questions.
   - *Remote code:* No. The extension runs only the code in its package.
   - *Data:* say honestly what is in `PRIVACY.md`: question requests (category or custom topic) go to Groq and to the Guesstimate server; a pasted Groq key is stored locally and sent only to Groq; no personal information is collected or sold. Tick the declarations that match, and don't tick ones that don't apply.
7. **Visibility:** choose **Unlisted** first, publish, and test the installed store version from its link. Switch to **Public** when you are happy.
8. **Review:** Google reviews before it goes live. It can take from hours to days. Keep the privacy text and the permission reasons consistent with what the extension does, or it may be rejected.

## 4. After launch

- **Watch the pool:** `npx wrangler d1 execute guesstimate --remote --command "SELECT category, COUNT(*), SUM(up), SUM(down) FROM questions GROUP BY category"`.
- **Remove a bad question:** `npx wrangler d1 execute guesstimate --remote --command "UPDATE questions SET hidden = 1 WHERE id = '<its id>'"`.
- **Watch your limits:** the Groq console (usage and limits) and `wrangler tail`. If the free allowance runs out, players quietly get built-in questions. Lower `DAILY_LIMIT` in `wrangler.toml` to stay inside it, or move Groq to a paid plan.
- **If the Groq key leaks:** create a new key in the Groq console, run `npx wrangler secret put GROQ_API_KEY` again, and delete the old one.
- **Releasing an update:** raise `version` in `public/manifest.json`, `npm test && npm run build`, zip `dist/`, upload it as a new version. If you change the proxy, `npx wrangler deploy` first (the proxy keeps working for older extension versions unless noted).

## Known limits to be honest about

- The origin check keeps other websites out but a script that fakes the header can still call the proxy. The per-visitor and daily limits cap the damage.
- The word filter on custom topics is a first line only; the AI's instructions and the question checks do the rest.
- AI-written questions can still be wrong or odd. The code checks the maths and the units, not whether an assumption is realistic. The Recommend toggle and automatic hiding are how weak questions fade out.
