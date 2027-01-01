# How Undertone works

Undertone is a [React](https://react.dev) app served as static files, with three small server functions on [Vercel](https://vercel.com). There are no accounts and no database. A listener's library stays on their device.

## Overview

```mermaid
flowchart LR
  app[App on the device]
  store[(Library and files<br>on the device)]
  api[Server functions]
  apple[iTunes Search API]
  audius[Audius]
  yt[YouTube player]
  data[YouTube feeds and Data API]
  app --- store
  app -->|songs, albums, covers| apple
  app -->|search and audio| audius
  app -->|plays videos| yt
  app --> api --> data
```

## Server functions

| Address | What it returns |
| --- | --- |
| `GET /api/gospel` | Popular and newest videos for every channel in `src/lib/channels.ts` |
| `GET /api/search?q=` | Videos whose description contains the typed words. Add `full=1` to search all of YouTube, and `words=0` to skip the description match. |
| `GET /api/video?id=` | Title and channel for one video, used when a link is pasted |

Video descriptions are matched on the server and never sent to the app. Answers are cached on Vercel's network: six hours for gospel lists and seven days for searches.

## Search

`src/lib/rank.ts` scores every song against the search. It ignores case, accents, punctuation and filler words such as "by" and "ft", allows small misspellings, and joins split words, so "wakeup" finds "Wake Up".

1. The app asks Apple's catalogue and Audius, and checks the gospel channels it has already loaded.
2. If nothing fits well, it searches all of YouTube.
3. YouTube copes with misspellings better, so its best result is looked up in the catalogue to get the real song and cover.

## Choosing a video

A catalogue song has details but no audio. `src/lib/match.ts` picks the YouTube video to play. It prefers the artist's own upload and a matching length, and marks down live versions, covers, karaoke, sped-up versions and teasers. The choice is remembered on the device.

## Limits

| Service | Limit | How the app stays within it |
| --- | --- | --- |
| YouTube Data API | 10,000 units a day. One search costs 100. | Caches searches, remembers matches, and searches only when needed |
| iTunes Search API | About 20 requests a minute for each address | Each device asks for itself, one request at a time, and keeps answers for a day |

## Offline

A service worker stores the app itself, so it opens without internet. Songs play offline if they are the listener's own files, or Audius songs whose artist allows downloads. YouTube songs always need internet.

## Adding an artist

Add a line to `CHANNELS` in `src/lib/channels.ts` with the country, the channel ID and the name:

```ts
c("Nigeria", "UC9unpsMUkOGDIMraqBfZtYg", "Dunsin Oyekan"),
```

Check that the channel is the artist's official one before adding it.
