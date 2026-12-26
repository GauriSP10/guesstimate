# OpenScreen demo plan (Guesstimate)

The AI records, edits and exports this itself with the openscreen-demo skill. User's request, in their words: highlight the features, glorify Fermi-style reasoning, 3 questions (the MIDDLE one incorrect, the other two correct; one correct using 2 hints, the other correct using only 1), use Chrome in the **Jane Doe profile, which is already open**. For the README and for LinkedIn.

## Decided
- OpenScreen MCP server is registered (`claude mcp add openscreen`, Store app `openscreen.exe mcp`). It only loads in a new session. The user must turn on "MCP edits" in OpenScreen (AI settings, MCP server).
- Browser: the user's already-open Chrome, Jane Doe profile. The user explicitly asked to use that window, so use it; do not open other profiles. The extension (store version, or `dist/` unpacked) must be present in that profile. Check this first; if it isn't, ask the user before installing anything.
- Do NOT touch the mouse while a take records. The user stays hands-off.
- No pull request exists and `gh` is not installed. Output is an MP4 for LinkedIn plus a GIF for the README.
- **Authorized by the user (given in chat on 2026-12-26), so do NOT stop to ask about these:** run the whole job start to finish without per-step confirmation (storyboard, staging, recording, editing, export, review); use the already-open Jane Doe Chrome window; add the small GIF to the repo under `docs/`, embed it in README.md with the feature list, commit it and `git push` to `main` of https://github.com/GauriSP10/guesstimate. This overrides the skill's default "never commit the video"; the user chose it.
- **Still NOT authorized (the user does these themselves):** posting to LinkedIn or anywhere else, commenting, or sending anything. Also not authorized: committing the MP4, `.agents/`, `.claude/`, `skills-lock.json`, or this plan file. Do not change Claude Code's permission settings; if a permission prompt appears, wait for the user.
- At the end show the user the final file paths, one frame, and what was pushed.

## The 3 questions (demo script)
Use built-in questions (AI off) so the take is repeatable. The question shown is random, so the agent reads each question's text and looks up its reference answer in `src/data/bank.json` to choose ranges on purpose.

| # | Result | Hints | Range to enter |
|---|---|---|---|
| 1 | PASS | 2 hints | a range that contains the reference, found with the help of the hints |
| 2 | FAIL (the middle one is the incorrect one) | 0 hints | a valid range (high at most 10x low) that misses the reference |
| 3 | PASS | 1 hint | a range that contains the reference |

Order is fixed by the user: 1 correct, 2 incorrect, 3 correct. The session summary should read "2 of 3 passed, 3 hints used"; confirm that line on screen. The film ends on a pass after the lesson from the miss.

## Storyboard (launch demo, about 50 to 60 s, 16:9)
The first 3 s show a result with a title; no logo intro, no end card; the last beat holds 2 s. Callouts are 6 words or fewer and say only what the screen shows.

| Time | On screen | Callout | Zoom |
|---|---|---|---|
| 0 to 3 s | Home screen, side panel | **Guesstimate: think like a Fermi estimator** (title) | wide |
| 3 to 12 s | Q1: a question, a hint opens, a second hint, range entered, PASS | Hints guide, they never change the result | hints, then the range |
| 12 to 19 s | Q1 breakdown: pieces, assumptions, combine, sanity check | Break it into pieces you can guess | the breakdown |
| 19 to 29 s | Q2: no hints, a range that misses, FAIL, then the reference and its steps | A miss shows where the guess went off | result, the reference, the steps |
| 29 to 38 s | Q3: one hint, a range that lands, PASS | Land inside your range to pass | the range fields, result |
| 38 to 48 s | Session summary, every question listed | Review every question afterward | the summary rows |
| 48 to 52 s | Summary held, 2 s | Code computes answers, never AI | none |

Features to make visible: categories, range with the 10x rule, up to 3 hints, PASS/FAIL with the reference, the 6-part explanation, the session summary with tap-to-review. Optional if time allows: dark mode / color wheel (one second).
One message: you get better at hard questions by splitting them into pieces you can estimate, and code, not AI, checks your answer.

## Staging
- Only the Chrome window with the side panel at about 1600x1000 or the panel cropped. Crop out the address bar, bookmarks, and the Jane Doe profile avatar/name. Blur anything personal that shows.
- Fresh game state: start a new game so no earlier session shows.
- Record with `listSources` to find the window, then `startRecording`. Start the first action after 2.5 s.
- The take can be driven by clicking with the real mouse (cursor and zooms are recorded automatically) or by a script (then log actions and call `setPointerTrack`).
- If the side panel can't be driven by the available tools, fall back to opening the popup page in a normal window, and tell the user.

## Outputs
1. `guesstimate-linkedin.mp4`: 16:9, medium or good quality, under LinkedIn's limits, with the callouts above.
2. `guesstimate-readme.gif` (small, 480p) and/or the MP4 for the README.
3. A short LinkedIn caption is already drafted in the chat (the interview story); update it to mention the video.

## README placement (authorized)
1. Export a small GIF (`gifSize: "small"`, 480p), aim for under about 5 MB (GitHub renders README images up to 10 MB; shorten or speed up waits if over). Save as `docs/demo.gif` in the repo.
2. In README.md, near the top under the title, add the GIF (`![Guesstimate demo](docs/demo.gif)`) and a short "Why Fermi-style reasoning" paragraph that glorifies the method (split a hard question into pieces you can estimate, make an assumption for each, combine, sanity-check, aim for a range) plus a bullet list of the features shown. Keep the tone of the existing README and do not invent features.
3. Check the README renders: open the raw file and make sure the path exists. Run `npm test` quickly to be safe (nothing in code changes).
4. `git add docs/demo.gif README.md` only (never `git add -A`), commit with a clear message ending with the attribution line from the system reminder, then `git push`.
5. Keep the MP4 out of the repo; it is for the user's LinkedIn post.

## When the session starts
Say "continue the OpenScreen demo". Read this file, check that the OpenScreen tools are connected and that the extension is in the Jane Doe profile, show the storyboard, then follow the skill from step 2.
