import { Capacitor } from "@capacitor/core";
import { useEffect } from "react";
import { create } from "zustand";
import { CHANNELS, channel, type Channel } from "./channels.ts";
import { plain, score } from "./rank.ts";
import { errorText } from "./toast.ts";
import type { Track } from "./types.ts";
import { parseDuration } from "./youtube.ts";

export type ChannelSongs = Channel & { art?: string; popular: Track[]; latest: Track[] };
type V = { id: string; title: string };
// The native apps have no server of their own, so they use the website's.
const API = Capacitor.isNativePlatform() ? (import.meta.env?.VITE_SITE_URL || "https://undertone.thevalidcreative.com").replace(/\/$/, "") : "";
const thumb = (id: string, size: string) => `https://i.ytimg.com/vi/${id}/${size}.jpg`;
const track = (v: V, artist: string, artistId?: string): Track => ({
  id: `y:${v.id}`, source: "youtube", title: v.title, artist, artistId, art: thumb(v.id, "mqdefault"), artBig: thumb(v.id, "hqdefault"), duration: 0, genre: artistId ? "African gospel" : undefined,
});
type State = { channels: ChannelSongs[]; loading: boolean; error?: string };
const useStore = create<State>(() => ({ channels: [], loading: false }));
let going: Promise<ChannelSongs[]> | undefined;
export function loadGospel(): Promise<ChannelSongs[]> {
  return (going ??= (async () => {
    useStore.setState({ loading: true, error: undefined });
    try {
      const r = await fetch(`${API}/api/gospel`, { signal: AbortSignal.timeout(25_000) });
      if (!r.ok) throw new Error("African gospel songs couldn’t load. Try again.");
      const { channels: got } = (await r.json()) as { channels: { id: string; popular: V[]; latest: V[] }[] };
      const channels = CHANNELS.flatMap((c) => {
        const g = got.find((x) => x.id === c.id);
        if (!g) return [];
        const map = (v: V) => track(v, c.name, c.id);
        const popular = g.popular.map(map), latest = g.latest.map(map);
        return [{ ...c, popular: popular.length ? popular : latest, latest, art: (popular[0] ?? latest[0])?.art }];
      });
      useStore.setState({ channels, loading: false });
      return channels;
    } catch (e) { going = undefined; useStore.setState({ loading: false, error: errorText(e) }); throw e; }
  })());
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
export async function siteSearch(q: string, full: boolean) {
  const r = await fetch(`${API}/api/search?${new URLSearchParams({ q: plain(q), ...(full && { full: "1" }) })}`, { signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error("Search didn’t answer. Try again.");
  const d = (await r.json()) as { keyed: boolean; failed: boolean; lines: Hit[]; videos: Hit[] };
  return { keyed: d.keyed, failed: d.failed, lines: d.lines.map(hit), videos: d.videos.map(hit) };
}
export async function gospelRadio(seed: Track) {
  const channels = await loadGospel();
  const own = channels.find((c) => c.id === seed.artistId);
  const from = channel(seed.artistId)?.country;
  const others = channels.filter((c) => c !== own && c.country === from).concat(channels.filter((c) => c !== own && c.country !== from));
  const near = others.map((v) => ({ v, k: Math.random() })).sort((a, b) => a.k - b.k).map((x) => x.v.popular.slice(0, 5));
  return blend([own?.popular.slice(0, 8) ?? [], ...near]).filter((t) => t.id !== seed.id).slice(0, 80);
}
/** Finds the video in a pasted YouTube link. */
export const videoId = (s: string) => /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:\S*&)?v=|shorts\/|live\/|embed\/))([\w-]{11})(?![\w-])/.exec(s)?.[1];
export async function videoTrack(id: string): Promise<Track> {
  const r = await fetch(`${API}/api/video?id=${id}`, { signal: AbortSignal.timeout(12_000) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error ?? "This video isn’t available to play here.");
  return track(d, d.artist);
}
