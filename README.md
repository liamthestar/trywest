# West

The assistant that talks to you first. West opens with your computer, writes your email replies, sorts your meeting notes, and knows the one thing to start with.

| Folder | What it is |
| --- | --- |
| `desktop` | The app (Electron and React) |
| `site` | The website and free AI server (Cloudflare Worker, D1, Workers AI) |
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

## Put the site online

The site is live at trywest.app. To update it: `npm run deploy -w site` (sign in with `npx wrangler login` first).

To bring back the old "Ready soon" page, point the `trywest.app/*` route at the `trywest-homepage-notice` Worker in Cloudflare.

Build with `VITE_RELEASED=no` to hide the download buttons.

`DAILY_TOKENS` in `site/wrangler.jsonc` caps what the free AI can use in a day.

## Gmail

Create an OAuth client of type "Desktop app" in Google Cloud with the Gmail API on. In GitHub, save its ID as the variable `GOOGLE_CLIENT_ID` and its secret as the secret `GOOGLE_CLIENT_SECRET`. Without them the app still works with pasted emails.

## Accounts

People connect their own accounts in the app: email (IMAP and SMTP with an app password), any calendar with a private iCal link, Notion and Linear. West can only read them, except for replies you click Send on.

## Calls

Paste a Google Meet or Zoom link and West joins as a guest, with its logo as its camera and its name saying that it's an AI. The host has to let it in. The call's sound goes to the server in short pieces, is turned into text and isn't stored. `DAILY_SECONDS` in `site/wrangler.jsonc` caps this per day.

## Sidekick

Press Ctrl+Alt+W (Control+Option+W on a Mac), or click West at the left edge, and talk. He takes one picture of the screen the mouse is on, answers out loud, and draws on what he means. The phone button keeps him listening after each answer. Questions about mail, the calendar, notes or tasks go to the chat. He can't click or type.

The picture goes to the free AI (`/api/screen`) or to the person's own API key. The voice (`/api/speak`) is the expensive part: `voice` in `shared/src/core/plans.ts` caps it per person and day, and `DAILY_CHARS` in `site/wrangler.jsonc` for everyone. After that, and in languages other than English and Spanish, the computer's own voice speaks. Put the site online before releasing an app that needs these routes.

## Policies

The privacy, terms, refund, cookie and HIPAA pages are in `site/src/legal.tsx`. Who runs West is in `shared/src/core/owner.ts`; if a field there is empty, the pages aren't built and nothing links to them. Have a lawyer read them.

## Your data

Tasks, drafts, notes and chat stay on your computer, locked with a key from its keychain. West sends the AI you picked only the text it needs. The free AI server stores a token count per device, never what you wrote or said. Nothing is emailed until you click Send.

The parts in `shared/src/ui/uilib` come from [UI Library](https://uilibrary.dev) under the MIT license.

## Artwork

The vehicles are made in Blender by a script in `shared/art-source`. The seven cities were made with Canva's AI and cut out with a script; `shared/src/art/City.tsx` lists the outline of each landmark, so it can rise on its own.
