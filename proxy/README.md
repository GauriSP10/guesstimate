# Guesstimate hosted-key proxy

A tiny Cloudflare Worker that holds ONE Groq API key so players don't need
their own. The extension sends it the game's question request; the Worker adds
the key, asks Groq, and hands the answer back in the format the extension reads.
The key lives only in Cloudflare (as a secret), never in the extension or this
repo.

Players who paste their own Groq key in Settings still skip the proxy and talk
to Groq directly for their own questions.

## The shared question pool

The Worker also keeps a pool of good AI questions that all players share:

- `POST /generate` asks Groq for a new question (uses the secret key).
- `POST /pool/add` offers a question to the pool. The Worker runs the **same checks the
  game runs** (schema, three hints, plausible numbers, units that add up) before
  storing it, refuses repeats and near-repeats, and stops at `POOL_CAP_PER_CATEGORY`.
- `POST /pool/next` returns up to five questions in the player's categories. Better-
  liked ones are picked more often, and new ones with few votes get a boost so they
  still get shown. The extension picks the first one that player hasn't seen, so the
  server never learns what anyone has seen.
- `POST /pool/vote` records an anonymous "recommend" (yes, no, or taken back). A
  question that enough players dislike is hidden automatically.

A question in the pool serves many players, so fewer fresh questions are generated and
less of the Groq allowance is used. Nothing about players is stored: only question
text and recommend counts.

## What protects your key and your bill

- **Origin check:** only your extension's origin gets an answer. This stops other
  websites from using the key in a browser. It does NOT stop a script that fakes
  the header, which is why the limits below exist.
- **Fixed request shape:** the Worker rebuilds every request from only the parts
  the game uses. Extra fields (tools, system prompts, bigger output) are dropped,
  and the model is chosen by the Worker, not the caller. So the key can't be used
  as a general chatbot, and a single call is small.
- **Limits:** for `/generate`, 30 requests per visitor per hour and 400 per day in total
  (change `PER_IP_PER_HOUR` and `DAILY_LIMIT` in `wrangler.toml`). The pool routes have
  their own, higher, per-visitor hourly limits because they cost no Groq calls. When a
  limit is hit the game quietly falls back to its built-in questions. Counters live in
  the database and expire within the hour.
- **Pool content is re-checked on the server.** The Worker never trusts what the
  extension says about a question, and the extension re-checks what the pool hands
  back.
- Groq's error messages are never passed on to players. Only its status number is,
  so a problem can be diagnosed.
- The Worker retries up to 3 times when Groq is overloaded (5xx) or stalls.

Worst case is roughly `DAILY_LIMIT` Groq calls per day. Groq's free plan has its
own daily and per-minute caps per model (see the Limits page in your Groq
console); if you hit them, the game quietly uses its built-in questions.

## Cost, honestly

- Cloudflare Workers has a free plan, and so does D1 (the database for the pool and
  the counters). As I understand it, D1's free plan allows 5 million row reads and
  100,000 row writes a day. Each request writes a row or two, so this is far more than
  the defaults need. Check Cloudflare's current limits before raising anything.
- Groq's free plan has its own rate limits. Check your account's limits page.

## Deploy (you do these steps; they use YOUR accounts)

You need Node (you have it), a free Cloudflare account, and a Groq API key
(create one at https://console.groq.com/keys). Run everything from the `proxy`
folder.

1. **Find your extension's ID.** Open `chrome://extensions`, turn on Developer
   mode, and copy the "ID" under Guesstimate (32 letters). For an unpacked
   extension this stays the same as long as you load it from the same folder.
   Edit `wrangler.toml` so the line reads
   `ALLOWED_ORIGIN = "chrome-extension://<your id>"`.
2. **Log in to Cloudflare:** `npx wrangler login` (opens your browser). Check the
   account with `npx wrangler whoami`.
3. **Create the database (once):** `npx wrangler d1 create guesstimate`. Copy the
   `database_id` it prints into `wrangler.toml`, replacing the placeholder. Then create
   the tables: `npx wrangler d1 execute guesstimate --remote --file=schema.sql`. (It is
   safe to run again.)
4. **Pick the model:** in `wrangler.toml` set `MODEL` to a model your Groq account
   lists (Docs, then Models, in the Groq console). Names change over time. A wrong
   name shows up as "Last AI problem" with a 400 or 404 in the extension's
   Settings.
5. **Store the key as a secret:** `npx wrangler secret put GROQ_API_KEY`, then
   paste the key when asked. It is not saved in any file.
6. **Deploy:** `npx wrangler deploy`.
7. **Point the extension at it:** `PROXY.url` in `src/config.ts` is the address
   Wrangler printed (no trailing slash). It stays the same when you redeploy. Run `npm run build` in the project folder,
   then reload the extension at `chrome://extensions`.

No new extension permission is needed: the Worker sends the headers that let
the extension call it.

## If you publish the extension in the Chrome Web Store

The store gives it a different ID. Update `ALLOWED_ORIGIN` to the new origin and
run `npx wrangler deploy` again.

## Checking it works

- In the extension, turn on **AI-written questions** with no key saved. After a
  few seconds, an "AI" tagged question should appear.
- Play a few games. AI questions you get after the first few should often be ones
  other players made, and a "Recommend this question?" toggle appears after answering
  an AI question.
- See what is in the pool:
  `npx wrangler d1 execute guesstimate --remote --command "SELECT category, COUNT(*), SUM(up), SUM(down) FROM questions GROUP BY category"`.
- Remove a bad question by hand:
  `npx wrangler d1 execute guesstimate --remote --command "UPDATE questions SET hidden = 1 WHERE id = '<its id>'"`.
- Watch live requests with `npx wrangler tail`.
- Run the proxy's tests with `npm test` in the project folder (they use a fake
  provider and a real in-memory SQLite database, so they cost nothing).

## Moving from the earlier version (KV counters)

The counters moved from Cloudflare KV to the new database. After deploying, the old KV
namespace is unused; you can delete it in the Cloudflare dashboard (Workers & Pages,
then KV). Do steps 3 and 6 again before the new extension build is used, or the proxy
answers "not set up yet" and players get built-in questions.
