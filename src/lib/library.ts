import { useMemo } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { createStore, del, get, set } from "idb-keyval";
import type { Artist, Collection, Play, Playlist, Track } from "./types.ts";

const main = createStore("undertone", "state");
const blobs = createStore("undertone-audio", "blobs");
export const audioBlobs = {
  get: (id: string) => get<Blob>(id, blobs), set: (id: string, b: Blob) => set(id, b, blobs), del: (id: string) => del(id, blobs),
};
export type Settings = { theme: "dark" | "light"; youtubeKey: string; crossfade: number; autoplay: boolean; eqOn: boolean; eq: number[]; offlineMode: boolean };
type Data = {
  liked: Track[]; playlists: Playlist[]; collections: Collection[]; artists: Artist[]; history: Play[];
  offline: Track[]; uploads: Track[]; searches: string[]; settings: Settings;
};
export const EMPTY: Data = {
  liked: [], playlists: [], collections: [], artists: [], history: [], offline: [], uploads: [], searches: [],
  settings: { theme: "dark", youtubeKey: "", crossfade: 0, autoplay: true, eqOn: false, eq: [0, 0, 0, 0, 0], offlineMode: false },
};
const toggle = <T extends { id: string }>(xs: T[], x: T) => (xs.some((y) => y.id === x.id) ? xs.filter((y) => y.id !== x.id) : [x, ...xs]);

export const useLibrary = create<Data>()(persist(() => EMPTY, {
  name: "library", version: 1, storage: createJSONStorage(() => ({
    getItem: async (k) => (await get<string>(k, main)) ?? null, setItem: (k, v) => set(k, v, main), removeItem: (k) => del(k, main),
  })),
  merge: (saved, cur) => { const s = saved as Partial<Data>; return { ...cur, ...s, settings: { ...cur.settings, ...s?.settings } }; },
}));
/** Whether a song plays without internet: a file you added, or a saved song. */
export const playsOffline = (t: Track, s: Pick<Data, "offline"> = useLibrary.getState()) => t.source === "file" || s.offline.some((x) => x.id === t.id);
export const useOfflineMode = () => useLibrary((s) => s.settings.offlineMode);
/** Your files, then saved songs. */
export const useOfflineSongs = () => { const uploads = useLibrary((s) => s.uploads), offline = useLibrary((s) => s.offline); return useMemo(() => [...uploads, ...offline], [uploads, offline]); };
const S = useLibrary.setState;
const G = useLibrary.getState;
const editPlaylist = (id: string, f: (p: Playlist) => Playlist) => S((s) => ({ playlists: s.playlists.map((p) => (p.id === id ? f(p) : p)) }));

export const lib = {
  like: (t: Track) => S((s) => ({ liked: toggle(s.liked, t) })),
  saveCollection: (c: Collection) => S((s) => ({ collections: toggle(s.collections, c) })),
  follow: (a: Artist) => S((s) => ({ artists: toggle(s.artists, a) })),
  setting: (p: Partial<Settings>) => S((s) => ({ settings: { ...s.settings, ...p } })),
  createPlaylist(name: string, tracks: Track[] = [], description = "") {
    const id = crypto.randomUUID();
    S((s) => ({ playlists: [{ id, name: name.trim() || "New playlist", description, tracks, createdAt: Date.now() }, ...s.playlists] }));
    return id;
  },
  editPlaylist: (id: string, p: Partial<Pick<Playlist, "name" | "description">>) => editPlaylist(id, (x) => ({ ...x, ...p })),
  deletePlaylist: (id: string) => S((s) => ({ playlists: s.playlists.filter((p) => p.id !== id) })),
  /** Returns false when the song was already there. */
  addTo(id: string, t: Track) {
    if (G().playlists.find((p) => p.id === id)?.tracks.some((x) => x.id === t.id)) return false;
    editPlaylist(id, (p) => ({ ...p, tracks: [...p.tracks, t] }));
    return true;
  },
  removeFrom: (id: string, at: number) => editPlaylist(id, (p) => ({ ...p, tracks: p.tracks.toSpliced(at, 1) })),
  moveIn: (id: string, from: number, to: number) => editPlaylist(id, (p) => (p.tracks[to] && p.tracks[from] ? { ...p, tracks: p.tracks.toSpliced(from, 1).toSpliced(to, 0, p.tracks[from]) } : p)),
  played: (track: Track, seconds: number) => S((s) => ({ history: [{ track, at: Date.now(), seconds: Math.round(seconds) }, ...s.history].slice(0, 3000) })),
  clearHistory: () => S({ history: [] }),
  searched: (q: string) => S((s) => ({ searches: [q, ...s.searches.filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 8) })),
  clearSearches: () => S({ searches: [] }),
  async addUpload(t: Track, b: Blob) { await audioBlobs.set(t.id, b); S((s) => ({ uploads: [t, ...s.uploads] })); },
  async deleteUpload(t: Track) {
    const without = (xs: Track[]) => xs.filter((x) => x.id !== t.id);
    S((s) => ({ uploads: without(s.uploads), liked: without(s.liked), playlists: s.playlists.map((p) => ({ ...p, tracks: without(p.tracks) })) }));
    await audioBlobs.del(t.id);
  },
  async saveOffline(t: Track, b: Blob) { await audioBlobs.set(t.id, b); S((s) => ({ offline: [t, ...s.offline.filter((x) => x.id !== t.id)] })); },
  async removeOffline(t: Track) { S((s) => ({ offline: s.offline.filter((x) => x.id !== t.id) })); await audioBlobs.del(t.id); },
  exportBackup() {
    const { liked, playlists, collections, artists, history } = G();
    return JSON.stringify({ app: "undertone", version: 1, liked, playlists, collections, artists, history });
  },
  /** Merges a backup in; nothing already in the library is lost. */
  importBackup(text: string) {
    const b = parseBackup(text);
    const merge = <T extends { id: string }>(a: T[], c: T[]) => [...a, ...c.filter((x) => !a.some((y) => y.id === x.id))];
    S((s) => ({
      liked: merge(s.liked, b.liked), playlists: merge(s.playlists, b.playlists), collections: merge(s.collections, b.collections), artists: merge(s.artists, b.artists),
      history: [...s.history, ...b.history.filter((h) => !s.history.some((x) => x.at === h.at))].sort((x, y) => y.at - x.at).slice(0, 3000),
    }));
  },
};
export function parseBackup(text: string): Pick<Data, "liked" | "playlists" | "collections" | "artists" | "history"> {
  const bad = new Error("This isn’t an Undertone backup file.");
  let b: any;
  try { b = JSON.parse(text); } catch { throw bad; }
  const isTrack = (t: any) => t && /^[ayfi]:/.test(t.id) && ["audius", "youtube", "file"].includes(t.source) && typeof t.title === "string" && typeof t.artist === "string" && typeof t.duration === "number";
  const named = (x: any) => x && typeof x.id === "string" && typeof x.name === "string";
  if (b?.app !== "undertone") throw bad;
  for (const k of ["liked", "playlists", "collections", "artists", "history"]) if (!Array.isArray(b[k])) throw bad;
  if (!b.liked.every(isTrack) || !b.collections.every(named) || !b.artists.every(named)) throw bad;
  if (!b.playlists.every((p: any) => named(p) && Array.isArray(p.tracks) && p.tracks.every(isTrack))) throw bad;
  if (!b.history.every((h: any) => isTrack(h?.track) && typeof h.at === "number" && typeof h.seconds === "number")) throw bad;
  return b;
}
