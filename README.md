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

## Put the site online

The site is live at trywest.app. To update it: `npm run deploy -w site` (sign in with `npx wrangler login` first).

To bring back the old "Ready soon" page, point the `trywest.app/*` route at the `trywest-homepage-notice` Worker in Cloudflare.

Build with `VITE_RELEASED=no` to hide the download buttons.

`DAILY_TOKENS` in `site/wrangler.jsonc` caps what the free AI can use in a day.

## Gmail

Create an OAuth client of type "Desktop app" in Google Cloud with the Gmail API on. In GitHub, save its ID as the variable `GOOGLE_CLIENT_ID` and its secret as the secret `GOOGLE_CLIENT_SECRET`. Without them the app still works with pasted emails.

## Your data

Tasks, drafts and notes stay on your computer. West sends the AI you picked only the text it needs. The free AI server stores a token count per device, never what you wrote. Nothing is emailed until you click Send.

The parts in `shared/src/ui/uilib` come from [UI Library](https://uilibrary.dev) under the MIT license.

## Artwork

West, his outfits and the vehicles are made in Blender by the scripts in `shared/art-source`. The seven cities were made with Canva's AI and cut out with a script; `shared/src/art/City.tsx` lists the outline of each landmark, so it can rise on its own.
