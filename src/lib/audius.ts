import type { Artist, Collection, Track } from "./types.ts";
import { rawId } from "./types.ts";
const BASE = "https://api.audius.co/v1";
const APP = "Undertone";
type Json = Record<string, any>;

const cache = new Map<string, { at: number; p: Promise<any> }>();
function get<T = any>(path: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  const q = new URLSearchParams({ app_name: APP });
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") q.set(k, String(v));
  const url = `${BASE}${path}?${q}`;
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < 300_000) return hit.p;
  const p = fetch(url, { signal: AbortSignal.timeout(15_000) }).then(async (r) => {
    if (!r.ok) throw new Error(r.status === 429 ? "Too many requests. Wait a moment, then try again." : `The music service returned an error (${r.status}).`);
    return (await r.json()).data;
  });
  cache.set(url, { at: Date.now(), p });
  p.catch(() => cache.delete(url));
  return p;
}
const art = (a: Json | null | undefined, big = false): string | undefined =>
  a ? (big ? a["1000x1000"] ?? a["480x480"] : a["480x480"] ?? a["150x150"]) ?? undefined : undefined;

export function toTrack(t: Json): Track {
  return {
    id: `a:${t.id}`, source: "audius", title: t.title, artist: t.user?.name ?? "Unknown artist", artistId: t.user?.id,
    art: art(t.artwork), artBig: art(t.artwork, true), duration: Number(t.duration) || 0, genre: t.genre || undefined,
    offlineOk: Boolean(t.is_downloadable ?? t.downloadable) && t.access?.download !== false,
  };
}
const playable = (t: Json) => t && t.is_streamable !== false && t.access?.stream !== false && !t.is_delete;
const tracks = (d: Json[] | null) => (d ?? []).filter(playable).map(toTrack);
export const toArtist = (u: Json): Artist => ({ id: u.id, name: u.name, handle: u.handle, art: art(u.profile_picture), followers: u.follower_count, bio: u.bio ?? undefined });
export const toCollection = (p: Json): Collection => ({
  id: p.id, name: p.playlist_name, by: p.user?.name ?? "", byId: p.user?.id, art: art(p.artwork), isAlbum: Boolean(p.is_album),
  description: p.description ?? undefined, count: p.track_count ?? undefined,
});

export const trending = async (genre?: string, time = "week", limit = 50) => tracks(await get("/tracks/trending", { genre, time, limit }));
export const underground = async () => tracks(await get("/tracks/trending/underground", { limit: 30 }));
export const trendingPlaylists = async () => ((await get("/playlists/trending", { time: "week" })) ?? []).map(toCollection) as Collection[];
export const searchTracks = async (query: string) => tracks(await get("/tracks/search", { query, limit: 50 }));
export const searchArtists = async (query: string) => ((await get("/users/search", { query, limit: 20 })) ?? []).map(toArtist) as Artist[];
export const searchCollections = async (query: string) => ((await get("/playlists/search", { query, limit: 20 })) ?? []).map(toCollection) as Collection[];
export const artist = async (id: string) => toArtist(await get(`/users/${encodeURIComponent(id)}`));
export const artistTracks = async (id: string) => tracks(await get(`/users/${encodeURIComponent(id)}/tracks`, { sort: "plays", limit: 50 }));
export const artistAlbums = async (id: string) => ((await get(`/users/${encodeURIComponent(id)}/albums`, { limit: 30 })) ?? []).map(toCollection) as Collection[];
export const relatedArtists = async (id: string) => ((await get(`/users/${encodeURIComponent(id)}/related`, { limit: 12 })) ?? []).map(toArtist) as Artist[];
export async function collection(id: string): Promise<Collection> {
  const d = await get(`/playlists/${encodeURIComponent(id)}`);
  const p = Array.isArray(d) ? d[0] : d;
  if (!p) throw new Error("This playlist is no longer available.");
  return toCollection(p);
}
export const collectionTracks = async (id: string) => tracks(await get(`/playlists/${encodeURIComponent(id)}/tracks`));
export async function tracksByIds(ids: string[]) {
  const out: Track[] = [];
  for (let i = 0; i < ids.length; i += 40) {
    const q = new URLSearchParams({ app_name: APP });
    ids.slice(i, i + 40).forEach((x) => q.append("id", x));
    const r = await fetch(`${BASE}/tracks?${q}`, { signal: AbortSignal.timeout(15_000) });
    if (!r.ok) throw new Error(`The music service returned an error (${r.status}).`);
    out.push(...tracks((await r.json()).data));
  }
  return ids.flatMap((id) => out.find((t) => t.id === `a:${id}`) ?? []);
}
export const streamUrl = (t: Track) => `${BASE}/tracks/${encodeURIComponent(rawId(t))}/stream?app_name=${APP}`;

/** Songs like this one: the artist's best plus what is popular in the genre. */
export async function radio(seed: Track): Promise<Track[]> {
  const [a, b] = await Promise.all([
    seed.source === "audius" && seed.artistId ? artistTracks(seed.artistId).catch(() => []) : [],
    trending(seed.source === "audius" ? seed.genre : undefined, "month", 60),
  ]);
  const seen = new Set([seed.id]);
  return [...a.slice(0, 8), ...b].filter((t) => !seen.has(t.id) && seen.add(t.id));
}
export const GENRES = ["Electronic", "Hip-Hop/Rap", "R&B/Soul", "Pop", "Alternative", "Rock", "House", "Techno", "Lo-Fi", "Trap", "Dancehall", "Reggae", "World", "Jazz", "Latin", "Ambient", "Drum & Bass", "Dubstep", "Folk", "Acoustic", "Classical", "Metal", "Podcasts", "Audiobooks"];
