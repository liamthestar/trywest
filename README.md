# West

The assistant that talks to you first. West opens with your computer, writes your email replies, sorts your meeting notes, and knows the one thing to start with.

| Folder | What it is |
| --- | --- |
| `desktop` | The app (Electron and React) |
| `site` | The website and free AI server (Cloudflare Worker, D1, Workers AI) |
| `home` | The home page on trywest.app: plain HTML and Tailwind |
| `shared` | Rules, prompts, seven languages and artwork used by both |

## Run it

```bash
npm install
npm run app    # the desktop app
npm run site   # the website and server, on this computer
npm test
```

To point the app at a server on your computer, start it with `WEST_API_URL=http://localhost:8787`. The free AI itself runs on Cloudflare, so sign in with `npx wrangler login` first.

## Installers

Every push to `main` builds a Mac and a Windows installer. Find them under Actions, in the latest run. To release, publish a new release on GitHub with a new tag such as `v0.1.0`. The installers are added to it a few minutes later.

The installers aren't signed yet, so macOS and Windows show a warning the first time.

## Updates

West looks for a newer release on GitHub at the start and every four hours, downloads it, and checks its size and fingerprint. On Windows it goes in the next time West opens. On a Mac the person clicks **Restart to update**, because without an Apple Developer ID the Mac asks for the keychain password after each new version. It can be switched off in Settings.

Every release needs `West-mac.zip` and `West-windows.exe`; the build adds them. The build also lets an old version update itself on a real Mac and Windows computer (`desktop/test/update.mjs`).

## The home page

`home/index.html` is the page, `home/src` has its Tailwind styles and scripts, and `home/public` its fonts. `npm run build -w home` puts the finished page in `home/dist`; `npm run preview -w home` does the same with links that work outside trywest.app. The keyboards with contour lines are `home/src/keys.js`: any `<canvas data-keys="board">` or `"one">` gets one, with its colors, height and lettering set in `data-` attributes. The bots are the app's own, drawn by `home/src/bot.js`. Its styles and script are called `landing.css` and `landing.js`, because the other pages use the live `style.css` and `home.js`.

It's online since 1 January 2027. To update it: `npm run deploy -w home` (sign in with `npx wrangler@4 login` first). It runs on a small Worker, `west-home`, which answers only `trywest.app/`, `landing.css`, `landing.js` and `fonts/`. The waitlist, pictures and every other page stay with `west-site`. To go back to the old page: `npx wrangler@4 delete -c home/wrangler.jsonc`.

Addresses with a query, like `trywest.app/?ref=x`, still show the old page, because a route can't name a query.

## Put the site online

This Worker runs the desktop app's server, downloads and legal pages on trywest.app. The home page and the chat app are another Worker, `west-site`, whose code isn't in this repository. To update this one: `npm run deploy -w site` (sign in with `npx wrangler login` first).

To bring back the old "Ready soon" page, point the `trywest.app/*` route at the `trywest-homepage-notice` Worker in Cloudflare.

Build with `VITE_RELEASED=no` to hide the download buttons.

`DAILY_TOKENS` in `site/wrangler.jsonc` caps what the free AI can use in a day.

## Gmail

Create an OAuth client of type "Desktop app" in Google Cloud with the Gmail API on. In GitHub, save its ID as the variable `GOOGLE_CLIENT_ID` and its secret as the secret `GOOGLE_CLIENT_SECRET`. Without them the app still works with pasted emails.

## Your own AI

West uses the AI plans people already have, the way OpenBot does: through each company's own app and its own login. West never sees the login.

- **Claude, ChatGPT, Grok and OpenCode** run through Claude Code, Codex, Grok and OpenCode. If one is missing, **Get it** downloads the company's package from npm, checks its fingerprint, and opens the sign-in page. Every tool is switched off when West asks something.
- **Ollama and LM Studio** show up by themselves while they're open.
- **Your own server** is any address that speaks OpenAI's format. Without https it has to be on your own network.
- **API keys** for Claude, OpenAI, Gemini and Grok.

## Bots

A bot has a look, a job in the person's own words, and an AI of its own. The look is a color, a shape and a texture, drawn in `desktop/src/renderer/src/lib/body.ts`. A team needs at least two bots (`TEAM_MIN` in `shared/src/core/bots.ts`), so it isn't offered before then. In the team's chat they answer one after another, or only the one called with `@name`.

Bots on West's free AI need the server from this version: run `npm run deploy -w site` before releasing the app.

## Accounts

People connect their own accounts in the app: email (IMAP and SMTP with an app password), any calendar with a private iCal link, Notion and Linear. West can only read them, except for replies you click Send on.

## Calls

Paste a Google Meet or Zoom link and West joins as a guest, with its logo as its camera and its name saying that it's an AI. The host has to let it in. The call's sound goes to the server in short pieces, is turned into text and isn't stored. `DAILY_SECONDS` in `site/wrangler.jsonc` caps this per day.

## Policies

The privacy, terms, refund, cookie and HIPAA pages are in `site/src/legal.tsx`. Who runs West is in `shared/src/core/owner.ts`; if a field there is empty, the pages aren't built and nothing links to them. Have a lawyer read them.

## Your data

Tasks, drafts, notes and chat stay on your computer, locked with a key from its keychain. West sends the AI you picked only the text it needs. The free AI server stores a token count per device, never what you wrote or said. Nothing is emailed until you click Send.

The parts in `shared/src/ui/uilib` come from [UI Library](https://uilibrary.dev) under the MIT license.

## Artwork

The vehicles are made in Blender by a script in `shared/art-source`. The seven cities were made with Canva's AI and cut out with a script; `shared/src/art/City.tsx` lists the outline of each landmark, so it can rise on its own.
