import { Capacitor } from "@capacitor/core";
import { useEffect } from "react";
import { create } from "zustand";
import { dress, searchSongs } from "./catalog.ts";
import { african, CHANNELS, channel, type Channel } from "./channels.ts";
import { plain, score } from "./rank.ts";
import { errorText } from "./toast.ts";
import { rawId, videoOf, type Track } from "./types.ts";
import { coreTitle, pickVideo } from "./match.ts";
import { parseDuration, searchYouTube } from "./youtube.ts";

export type ChannelSongs = Channel & { art?: string; popular: Track[]; latest: Track[] };
type V = { id: string; title: string };
// The native apps have no server of their own, so they use the website's.
const API = Capacitor.isNativePlatform() ? (import.meta.env?.VITE_SITE_URL || "https://undertone.thevalidcreative.com").replace(/\/$/, "") : "";
// Album covers found for videos, kept on this device. `at` is when each artist was last looked up.
const COVERS = "undertone.covers";
const covers: { art: Record<string, string>; at: Record<string, number> } = (() => { try { return { art: {}, at: {}, ...JSON.parse(localStorage.getItem(COVERS) ?? "{}") }; } catch { return { art: {}, at: {} }; } })();
const thumb = (id: string, size: string) => `https://i.ytimg.com/vi/${id}/${size}.jpg`;
const genreOf = (id?: string) => { const c = channel(id); return c && (african(c) ? "African gospel" : "Christian & Gospel"); };
const track = (v: V, artist: string, artistId?: string): Track => ({
  id: `y:${v.id}`, source: "youtube", title: v.title, artist, artistId, art: covers.art[v.id] ?? thumb(v.id, "mqdefault"), artBig: covers.art[v.id]?.replace("300x300", "600x600") ?? thumb(v.id, "hqdefault"), duration: 0, genre: genreOf(artistId),
});
type State = { channels: ChannelSongs[]; loading: boolean; error?: string };
const useStore = create<State>(() => ({ channels: [], loading: false }));
let going: Promise<ChannelSongs[]> | undefined;
export function loadGospel(): Promise<ChannelSongs[]> {
  return (going ??= (async () => {
    useStore.setState({ loading: true, error: undefined });
    try {
      const r = await fetch(`${API}/api/gospel`, { signal: AbortSignal.timeout(25_000) });
      if (!r.ok) throw new Error("Gospel songs couldn’t load. Try again.");
      const { channels: got } = (await r.json()) as { channels: { id: string; popular: V[]; latest: V[] }[] };
      const channels = CHANNELS.flatMap((c) => {
        const g = got.find((x) => x.id === c.id);
        if (!g) return [];
        const map = (v: V) => track(v, c.name, c.id);
        const popular = g.popular.map(map), latest = g.latest.map(map);
        return [{ ...c, popular: popular.length ? popular : latest, latest, art: ([...popular, ...latest].find((t) => covers.art[rawId(t)]) ?? popular[0] ?? latest[0])?.art }];
      });
      useStore.setState({ channels, loading: false });
      return channels;
    } catch (e) { going = undefined; useStore.setState({ loading: false, error: errorText(e) }); throw e; }
  })());
}
let wanted: string[] = [], filling = false;
/** Swaps video stills for album covers, one artist at a time so searches still get through. */
export function fillCovers(channels: ChannelSongs[]) {
  wanted = channels.filter((c) => !c.label && Date.now() - (covers.at[c.id] ?? 0) > 5 * 86400_000).map((c) => c.id);
  if (!filling && wanted.length) { filling = true; void fill().finally(() => { filling = false; }); }
}
async function fill() {
  let misses = 0;
  for (let id = wanted.shift(); id; id = wanted.shift()) {
    const c = useStore.getState().channels.find((x) => x.id === id);
    if (!c || !navigator.onLine) return;
    try { addCovers(c.id, await searchSongs(c.name)); } catch { if (++misses > 5) return; wanted.push(id); await wait(60_000); }
    await wait(6000);
  }
}
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
/** Puts an artist's covers on their videos and remembers them. */
export function addCovers(id: string, songs: Track[]) {
  const put = (list: Track[]) => dress(list, songs).map((t) => { if (t.album && t.art) covers.art[rawId(t)] = t.art; return t; });
  covers.at[id] = Date.now();
  useStore.setState((s) => ({ channels: s.channels.map((c) => {
    if (c.id !== id) return c;
    const popular = put(c.popular), latest = put(c.latest);
    return { ...c, popular, latest, art: (popular.find((t) => t.album) ?? popular[0] ?? latest[0])?.art };
  }) }));
  try { localStorage.setItem(COVERS, JSON.stringify(covers)); } catch { /* full */ }
}
export function useGospel() {
  const s = useStore();
  useEffect(() => { loadGospel().catch(() => {}); }, []);
  // Shaped like useAsync, so <Load> can show it.
  return { data: s.channels, loading: !s.channels.length && !s.error, error: s.channels.length ? undefined : s.error, retry: () => void loadGospel().catch(() => {}) };
}
/** One song from each artist in turn, so a list isn't all one person. */
export function blend(lists: Track[][]) {
  const seen = new Set<string>(), out: Track[] = [];
  for (let i = 0; i < Math.max(0, ...lists.map((l) => l.length)); i++) for (const l of lists) if (l[i] && !seen.has(l[i].id)) { seen.add(l[i].id); out.push(l[i]); }
  return out;
}
/** Every gospel song, most popular first, and the artists whose names fit the search. */
export function findGospel(channels: ChannelSongs[], q: string) {
  const artists = channels.map((c) => ({ c, s: score(q, "", c.name) })).filter((x) => x.s >= 0.75).sort((x, y) => y.s - x.s).map((x) => x.c);
  return { artists, songs: [...blend(channels.map((c) => c.popular)), ...channels.flatMap((c) => c.latest)] };
}
type Hit = V & { artist: string; channel: string; length?: string };
const hit = (h: Hit): Track => ({ ...track(h, channel(h.channel)?.name ?? h.artist, channel(h.channel)?.id), duration: h.length ? parseDuration(h.length) : 0 });
/** Asks the site's own search. `full` covers all of YouTube and uses its daily quota. */
export async function siteSearch(q: string, full: boolean, words = true) {
  const r = await fetch(`${API}/api/search?${new URLSearchParams({ q: plain(q), ...(full && { full: "1" }), ...(!words && { words: "0" }) })}`, { signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error("Search didn’t answer. Try again.");
  const d = (await r.json()) as { keyed: boolean; failed: boolean; lines: Hit[]; videos: Hit[] };
  const videos = d.videos.map(hit);
  keep(videos);
  return { keyed: d.keyed, failed: d.failed, lines: d.lines.map(hit), videos };
}
export async function gospelRadio(seed: Track) {
  const channels = await loadGospel();
  const own = channels.find((c) => c.id === seed.artistId);
  const from = channel(seed.artistId)?.country;
  const others = channels.filter((c) => c !== own && c.country === from).concat(channels.filter((c) => c !== own && c.country !== from));
  const near = others.map((v) => ({ v, k: Math.random() })).sort((a, b) => a.k - b.k).map((x) => x.v.popular.slice(0, 5));
  return blend([own?.popular.slice(0, 8) ?? [], ...near]).filter((t) => t.id !== seed.id).slice(0, 80);
}
// Videos seen in earlier searches. Each search also turns up the artist's other songs, which then play without another search.
const SEEN = "undertone.seen";
let seen: Pick<Track, "id" | "title" | "artist" | "duration">[] = (() => { try { return JSON.parse(localStorage.getItem(SEEN) ?? "[]"); } catch { return []; } })();
function keep(videos: Track[]) {
  seen = [...new Map([...seen, ...videos.map(({ id, title, artist, duration }) => ({ id, title, artist, duration }))].map((v) => [v.id, v])).values()].slice(-1500);
  try { localStorage.setItem(SEEN, JSON.stringify(seen)); } catch { /* full */ }
}
const KNOWN = "undertone.videos";
const known: Record<string, string> = (() => { try { return JSON.parse(localStorage.getItem(KNOWN) ?? "{}"); } catch { return {}; } })();
const remember = (id: string, video?: string) => {
  if (video) known[id] = video; else delete known[id];
  const all = Object.entries(known);
  if (all.length > 3000) for (const [k] of all.slice(0, 500)) delete known[k];
  try { localStorage.setItem(KNOWN, JSON.stringify(known)); } catch { /* full */ }
};
export const forgetVideo = (t: Track) => { if (t.id.startsWith("i:")) remember(t.id); };
/** Finds the YouTube video for a catalogue song. Artists' own channels are free to check. A full search uses daily quota. */
export async function findVideo(t: Track, youtubeKey = ""): Promise<string> {
  const have = known[t.id] ?? videoOf(t);
  if (have) return have;
  const own = pickVideo(t, useStore.getState().channels.flatMap((c) => [...c.popular, ...c.latest]), 0.85);
  let pick: { id: string } | undefined = own ?? pickVideo(t, seen, 1.02); // above 1 means the artist's own upload
  if (!pick) {
    const q = `${t.artist} ${coreTitle(t.title)} topic`;
    let r = await siteSearch(q, true, false);
    if ((!r.keyed || r.failed) && youtubeKey) r = { ...r, videos: await searchYouTube(q, youtubeKey), keyed: true, failed: false };
    if (r.failed || !r.keyed) throw new Error("YouTube search has reached today’s limit, so this song can’t be found until tomorrow.");
    pick = pickVideo(t, r.videos) ?? pickVideo(t, r.videos, 0.2);
  }
  if (!pick) throw new Error(`“${t.title}” isn’t on YouTube, or can’t play here.`);
  remember(t.id, rawId(pick));
  return rawId(pick);
}
/** Finds the video in a pasted YouTube link. */
export const videoId = (s: string) => /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:\S*&)?v=|shorts\/|live\/|embed\/))([\w-]{11})(?![\w-])/.exec(s)?.[1];
export async function videoTrack(id: string): Promise<Track> {
  const r = await fetch(`${API}/api/video?id=${id}`, { signal: AbortSignal.timeout(12_000) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error ?? "This video isn’t available to play here.");
  return track(d, d.artist);
}
