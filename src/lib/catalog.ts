// Song details and cover art from Apple's public iTunes Search API. It needs no key and allows roughly 20 requests a minute
// per address, so each device asks for itself, one request at a time, and keeps the answers.
import { artistFits, bare, coreTitle, sameSong } from "./match.ts";
import { BACKING, plain } from "./rank.ts";
import type { Collection, Track } from "./types.ts";
type Json = Record<string, any>;
const size = (u: string | undefined, n: number) => u?.replace(/\/\d+x\d+bb\./, `/${n}x${n}bb.`);
export const toSong = (r: Json): Track => ({
  id: `i:${r.trackId}`, source: "youtube", title: r.trackName, artist: r.artistName, artistId: `am:${r.artistId}`, album: r.collectionName, albumId: r.collectionId ? `am:${r.collectionId}` : undefined,
  art: size(r.artworkUrl100, 300), artBig: size(r.artworkUrl100, 600), duration: Math.round((r.trackTimeMillis ?? 0) / 1000), genre: r.primaryGenreName, released: r.releaseDate?.slice(0, 10), url: r.trackViewUrl,
});
const toAlbum = (r: Json): Collection => ({ id: `am:${r.collectionId}`, name: r.collectionName, by: r.artistName, byId: `am:${r.artistId}`, art: size(r.artworkUrl100, 300), isAlbum: true, count: r.trackCount, released: r.releaseDate?.slice(0, 10) });
const unplayable = (r: Json) => r.wrapperType !== "track" || r.kind !== "song";

const cache = new Map<string, Promise<Json[]>>();
let line: Promise<unknown> = Promise.resolve();
function get(path: string, params: Record<string, string>) {
  const url = `https://itunes.apple.com/${path}?${new URLSearchParams({ country: "US", ...params })}`;
  const hit = cache.get(url);
  if (hit) return hit;
  const p = line.then(async () => {
    const r = await fetch(url, { signal: AbortSignal.timeout(12_000) });
    if (!r.ok) throw new Error(r.status === 403 || r.status === 429 ? "The song catalogue is busy. Try again in a minute." : "The song catalogue didn’t answer. Try again.");
    return (await r.json()).results as Json[];
  });
  line = p.catch(() => {});
  cache.set(url, p);
  p.catch(() => cache.delete(url));
  return p;
}
/** Leaves out karaoke and backing tracks, unless they were asked for. */
const real = (songs: Track[], asked = "") => (BACKING.test(plain(asked)) ? songs : songs.filter((t) => !BACKING.test(plain(`${t.title} ${t.album ?? ""} ${t.artist}`))));
/** The same recording is often listed as a single and again on an album. Keeps the first. */
export function unique(songs: Track[]) {
  const seen = new Set<string>();
  return songs.filter((t) => { const k = `${plain(t.title)}|${plain(t.artist)}`; return !seen.has(k) && seen.add(k); });
}
export const searchSongs = async (term: string) => unique(real((await get("search", { term, entity: "song", limit: "100" })).filter((r) => !unplayable(r)).map(toSong), term));
export const searchAlbums = async (term: string) => (await get("search", { term, entity: "album", limit: "30" })).map(toAlbum);
const num = (id: string) => id.replace(/^am:/, "");
export async function artistCatalog(id: string) {
  const [songs, albums] = await Promise.all([get("lookup", { id: num(id), entity: "song", limit: "200" }), get("lookup", { id: num(id), entity: "album", limit: "100" })]);
  const name: string | undefined = [...songs, ...albums].find((r) => r.wrapperType === "artist")?.artistName;
  if (!name) throw new Error("This artist isn’t in the catalogue.");
  return { name, songs: unique(real(songs.filter((r) => !unplayable(r)).map(toSong))), albums: albums.filter((r) => r.wrapperType === "collection").map(toAlbum).sort((a, b) => (b.released ?? "").localeCompare(a.released ?? "")) };
}
export async function albumCatalog(id: string) {
  const all = await get("lookup", { id: num(id), entity: "song", limit: "200" });
  const album = all.find((r) => r.wrapperType === "collection");
  if (!album) throw new Error("This album isn’t in the catalogue.");
  return { album: toAlbum(album), songs: all.filter((r) => !unplayable(r)).map(toSong) };
}
/** Artists in a set of songs, best match first. */
export function artistsIn(songs: Track[]) {
  const seen = new Map<string, { id: string; name: string; art?: string }>();
  for (const t of songs) if (t.artistId && !seen.has(t.artistId) && !/[&,]/.test(t.artist.replace(/king (&|\+) country/i, ""))) seen.set(t.artistId, { id: t.artistId, name: t.artist, art: t.art });
  return [...seen.values()];
}
/** Gives videos their song's cover art, and length where it's missing. */
export function dress(videos: Track[], songs: Track[]) {
  if (!songs.length) return videos;
  const byTitle = songs.map((s) => ({ s, core: coreTitle(s.title) })).sort((a, b) => b.core.length - a.core.length);
  return videos.map((v) => {
    if (v.album) return v;
    const text = ` ${bare(v.title)} `, hit = byTitle.find(({ s, core }) => core && text.includes(` ${core} `) && artistFits(s, v) && sameSong(s, v))?.s;
    return hit ? { ...v, art: hit.art, artBig: hit.artBig, album: hit.album, albumId: hit.albumId, url: hit.url } : v;
  });
}
