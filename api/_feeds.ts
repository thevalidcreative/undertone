// YouTube data for the app. Public RSS feeds need no key. With YOUTUBE_API_KEY set, whole channels and all of YouTube are searchable.
import { CHANNELS } from "../src/lib/channels.ts";
import { phraseScore, plain } from "../src/lib/rank.ts";
export type Video = { id: string; title: string };
type Full = Video & { text: string }; // `text` is the description, used for matching and never sent to the app
type Loaded = { id: string; popular: Full[]; latest: Full[] };
const KEY = () => process.env.YOUTUBE_API_KEY?.trim();

const decode = (s: string) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const clean = (t: string) => decode(t).replace(/\s*#[\p{L}\p{N}_]+/gu, "").trim() || decode(t);
export function parseFeed(xml: string): Full[] {
  return xml.split("<entry>").slice(1).flatMap((e) => {
    const id = /<yt:videoId>([\w-]{11})<\/yt:videoId>/.exec(e)?.[1], title = /<title>([^<]*)<\/title>/.exec(e)?.[1];
    if (!id || !title || /\/shorts\//.test(e) || /#shorts?\b/i.test(title)) return [];
    return [{ id, title: clean(title), text: plain(decode(/<media:description>([^<]*)/.exec(e)?.[1] ?? "")) }];
  });
}
async function feed(playlist: string) {
  const r = await fetch(`https://www.youtube.com/feeds/videos.xml?playlist_id=${playlist}`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(String(r.status));
  return parseFeed(await r.text());
}
async function google(path: string, params: Record<string, string>) {
  const r = await fetch(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams(params)}`, { headers: { "X-Goog-Api-Key": KEY()! }, signal: AbortSignal.timeout(9000) });
  if (!r.ok) throw new Error(`YouTube ${r.status}`);
  return r.json() as Promise<any>;
}
/** A channel's newest 100 full videos. Costs 1 unit per 50. */
async function uploads(playlist: string) {
  const out: Full[] = [];
  let pageToken = "";
  for (let i = 0; i < 2; i++) {
    const d = await google("playlistItems", { part: "snippet", maxResults: "50", playlistId: playlist, ...(pageToken && { pageToken }) });
    for (const { snippet: s } of d.items) if (s.title !== "Private video" && s.title !== "Deleted video") out.push({ id: s.resourceId.videoId, title: clean(s.title), text: plain(s.description ?? "") });
    if (!(pageToken = d.nextPageToken ?? "")) break;
  }
  return out;
}
const memory = new Map<boolean, { at: number; data: Promise<Loaded[]> }>();
function channels(keyed: boolean) {
  const old = memory.get(keyed);
  if (old && Date.now() - old.at < 6 * 3600_000) return old.data;
  const data = read(keyed).then((d) => { if (d.length < CHANNELS.length / 2) throw new Error("YouTube didn’t answer."); return d; });
  memory.set(keyed, { at: Date.now(), data });
  data.catch(() => memory.delete(keyed));
  return data;
}
async function read(keyed: boolean) {
  const got = new Map<string, Loaded>(), todo = [...CHANNELS];
  await Promise.all([...Array(20)].map(async () => {
    for (let c = todo.shift(); c; c = todo.shift()) {
      // UULF lists full videos only. The plain channel feed fills up with shorts and live services.
      const id = c.id, all = `UULF${id.slice(2)}`, rss = () => feed(all).catch(() => []);
      const [popular, latest] = await Promise.all([feed(`UULP${id.slice(2)}`).catch(() => []), keyed ? uploads(all).catch(rss) : rss()]);
      if (popular.length || latest.length) got.set(id, { id, popular, latest });
    }
  }));
  return CHANNELS.flatMap((c) => got.get(c.id) ?? []);
}
const headers = (cache: string) => ({ "Access-Control-Allow-Origin": "*", "Cache-Control": cache });
const send = (d: unknown, cache = "no-store", status = 200) => Response.json(d, { status, headers: headers(cache) });

export async function gospelResponse() {
  try {
    const slim = (v: Full[]): Video[] => v.map(({ id, title }) => ({ id, title }));
    const d = await channels(Boolean(KEY()));
    return send({ channels: d.map((c) => ({ id: c.id, popular: slim(c.popular), latest: slim(c.latest) })) }, "public, max-age=600, s-maxage=21600, stale-while-revalidate=604800");
  } catch { return send({ error: "YouTube didn’t answer." }, "no-store", 502); }
}
/** Songs whose video description contains the typed line. Many artists post their words there. */
export async function byLine(q: string) {
  const names = new Map(CHANNELS.map((c) => [c.id, c.name]));
  // Uses the free feeds, so searching never spends quota on channel lists.
  const hits = (await channels(false)).flatMap((c) => [...new Map([...c.popular, ...c.latest].map((v) => [v.id, v])).values()].map((v) => ({ id: v.id, title: v.title, artist: names.get(c.id)!, channel: c.id, s: phraseScore(q, v.text) })));
  return hits.filter((h) => h.s >= 0.6).sort((a, b) => b.s - a.s).slice(0, 8).map(({ s: _, ...h }) => h);
}
async function everywhere(q: string) {
  const found = await google("search", { part: "snippet", type: "video", videoCategoryId: "10", videoEmbeddable: "true", maxResults: "25", q });
  const ids = found.items.map((i: any) => i.id.videoId).join(",");
  if (!ids) return [];
  const { items } = await google("videos", { part: "snippet,contentDetails", id: ids });
  return items.map((v: any) => ({ id: v.id, title: clean(v.snippet.title), artist: v.snippet.channelTitle.replace(/ - Topic$/, ""), channel: v.snippet.channelId, length: v.contentDetails.duration }));
}
/** `line` matches come free. `full` also searches all of YouTube, when the site has a key. */
export async function searchResponse(raw: string | null, full: boolean, words = true) {
  const q = plain(raw ?? "").slice(0, 120);
  if (q.length < 2) return send({ error: "Type a longer search." }, "no-store", 400);
  const [lines, all] = await Promise.allSettled([words ? byLine(q) : Promise.resolve([]), full && KEY() ? everywhere(q) : Promise.resolve([])]);
  const failed = all.status === "rejected";
  return send({ keyed: Boolean(KEY()), failed, lines: lines.status === "fulfilled" ? lines.value : [], videos: failed ? [] : all.value },
    failed || lines.status === "rejected" ? "no-store" : "public, max-age=3600, s-maxage=604800, stale-while-revalidate=604800");
}
export async function videoResponse(id: string | null) {
  if (!id || !/^[\w-]{11}$/.test(id)) return send({ error: "Not a video ID." }, "no-store", 400);
  const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`, { signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!r?.ok) return send({ error: "This video isn’t available to play here." }, "public, s-maxage=300", 404);
  const d = (await r.json()) as { title: string; author_name: string };
  return send({ id, title: d.title, artist: d.author_name }, "public, max-age=3600, s-maxage=86400");
}
