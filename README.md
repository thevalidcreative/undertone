# Undertone

A music streaming app for the web and phones, with a focus on gospel and independent artists.

**[Open the app](https://undertone.thevalidcreative.com)** · [How it works](docs/architecture.md) · [Contributing](CONTRIBUTING.md) · [Report a problem](https://github.com/thevalidcreative/undertone/issues)

![Undertone on a computer, showing a genre list and the player](docs/images/desktop.png)

Undertone installs from the browser as an app (PWA), and the same code has Android and iOS projects ready to build.

<p>
  <img src="docs/images/phone-genre.png" width="260" alt="A genre list on a phone">
  <img src="docs/images/phone-library.png" width="260" alt="The library on a phone">
</p>

## Features

- **Songs with real covers:** titles, albums and artwork from Apple's song catalogue, matched to the official video that plays
- **Gospel:** 99 official artist and label channels from Africa, the United States, Australia and the United Kingdom, with popular and newest songs
- **Search that forgives typing:** handles misspellings, joined words and "song by artist", and can find a song from words you remember
- **Player:** queue, shuffle, repeat, crossfade, equaliser, playback speed, sleep timer, lock-screen controls and autoplay of similar songs
- **Library:** liked songs, playlists you can reorder and share, followed artists, history and listening stats
- **Your own files:** add music you own and play it offline
- **Offline mode:** one switch that shows and plays only the songs on your device
- **Any YouTube song:** paste a link into the search box
- Dark and light themes, keyboard shortcuts, and backup and restore

## Where the music comes from

| Source | What it provides |
| --- | --- |
| [Audius](https://audius.co) | Full songs from independent artists |
| [YouTube](https://www.youtube.com) | Official channels and search, played in YouTube's own visible player |
| [iTunes Search API](https://performance-partners.apple.com/search-api) | Song details and cover art. No key needed. |
| Your files | Stored only on your device |

Undertone hosts no music. Songs belong to their artists and rights holders. YouTube playback follows the [YouTube Terms of Service](https://www.youtube.com/t/terms).

## Run it

Needs [Node.js](https://nodejs.org) 24 or newer.

```bash
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm test` | Run the unit tests |
| `npm run build` | Type-check and build into `dist/` |
| `npm run preview` | Serve the build, including the API |
| `npm run android` | Build, then open Android Studio |
| `npm run ios` | Build, then open Xcode (Mac only) |

## Settings

| Variable | Needed | Purpose |
| --- | --- | --- |
| `YOUTUBE_API_KEY` | Optional | Searches all of YouTube and lists whole channels. Create one in the [Google Cloud Console](https://console.cloud.google.com) with [YouTube Data API v3](https://developers.google.com/youtube/v3/getting-started) enabled. |
| `VITE_SITE_URL` | Optional | The website address that the native apps use for the API and share links |

Keep `YOUTUBE_API_KEY` on the server only. Never commit it or give it a `VITE_` prefix, which would publish it.

## Deploy

The live site runs on [Vercel](https://vercel.com), which is connected to this repository. A push to `main` publishes to [undertone.thevalidcreative.com](https://undertone.thevalidcreative.com), and other branches get a preview address.

To run your own copy, import the repository into Vercel, add `YOUTUBE_API_KEY` under Environment Variables, and deploy.

## How it's organised

| Path | Contents |
| --- | --- |
| `src/lib/channels.ts` | The gospel artist list. Add an artist by adding a line. |
| `src/lib/catalog.ts` | Song catalogue, albums and cover art |
| `src/lib/match.ts` | Picks the right video for a song |
| `src/lib/rank.ts` | Search matching and ranking |
| `src/lib/player.ts` | Playback, queue, crossfade and equaliser |
| `src/lib/library.ts` | Saved data, kept on the device |
| `src/pages`, `src/ui` | Screens and components |
| `api/` | Server functions for YouTube feeds and search |
| `android/`, `ios/` | [Capacitor](https://capacitorjs.com) projects |

Built with [React](https://react.dev), [Vite](https://vite.dev), [Zustand](https://zustand.docs.pmnd.rs) and Capacitor.
