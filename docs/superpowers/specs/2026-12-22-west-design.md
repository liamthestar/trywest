# West: design

Approved in chat on 2026-12-22.

## Why
Busy people lose their day to email and meetings. West is a desktop assistant that speaks first, does the first draft of the boring work, and makes finishing things feel good. It is meant to be sold.

## The idea
West is a small sun travelling west. Every finished task moves it along. Levels are places it reaches, always further west: New York, Mount Fuji, Shanghai, Istanbul, Berlin, Madrid, Lisbon, and round again.

## What it does
- **Morning hello.** West talks first: what is waiting, one thing to start with, and a real, sourced quote that fits the day. In the evening you leave one task for tomorrow, and West opens with it.
- **Tasks.** A side panel, hidden with one shortcut. Points per task (quick 5, normal 10, big 20). Points fly to the total. Days off never cost anything: West counts days you showed up, not an unbroken streak.
- **Mail.** Drafts replies. Nothing is sent without a click on Send.
- **Meeting notes.** Paste notes; West shows what's good, what was decided, and what is yours to do.
- **Meeting mode.** You choose what goes quiet, and set a limit. A bar stays at the bottom with the time left, a warning five minutes before the end, and an optional reply helper.
- **Your own AI, the OpenBot way.** West runs the provider's own official app (Claude Code, Codex, Grok) on the person's computer. Sign-in happens on the provider's page. West never sees, stores or passes on a login. API keys are the backup, and the only route for Gemini for now.
- **Free AI.** Runs on Cloudflare. Email text passes through and is not stored.
- **Language trips.** Changing language plays a small trip to that place.
- **Plans.**

| Plan | Per month | West AI, tokens | Longest meeting | Buddy hours |
|---|---|---|---|---|
| Free | $0 | 150,000 | 30 min | 0 |
| Got it | $8 | 1,500,000 | 1 hour | 3 |
| Busy | $18 | 6,000,000 | 2 hours | 10 |
| Workaholic | $39 | 20,000,000 | 4 hours | 25 |

Using your own AI is free on every plan and never counts against the limit.

## Step 2, not in this build
- **Background listening:** captions and replies only on your screen, text kept, audio never kept. Asks you to confirm you have any consent you need before each session, and offers a ready-made message. Never advertised as secret.
- **Buddy:** joins as a guest named "West, <name>'s assistant". Never poses as a human. Posts only what you approve.

## Look
Chunky, bright and tactile, in the spirit of Duolingo, with none of its art. Flat colour, 2px outlines, buttons with a solid lower edge that press down. Sunset palette: hot pink for actions, sun yellow for West and points, teal for done, plum ink for text. One rounded typeface, M PLUS Rounded 1c, chosen because it also covers Turkish and Japanese. The paywall is the same world at night.

Avoid: gradients as decoration, glass, purple-on-white defaults, card grids with icon tiles, emoji as icons, invented statistics or testimonials, rising-sun rays.

## Approaches considered
- **Electron (picked).** One codebase for Mac and Windows, runs provider apps as child processes, and has the audio access step 2 needs.
- **Tauri.** Smaller download, but call audio needs separate native code per system.
- **Web app only.** Cannot run provider apps, stay on top of other windows or start with the computer.

## Constraints
- The repo is public. UI Library free components (MIT) only; Pro ones may not be published. open-ui has no license, so it is reference only. OpenBot (nightly-labs) is non-commercial, so no code from it.
- `api.trywest.app` belongs to another project. West uses `trywest.app/api`.
- Mail text is untrusted. AI calls run with no tools.
