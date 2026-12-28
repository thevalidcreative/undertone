import type { Play, Track } from "./types.ts";
export type Ranked<T> = { item: T; plays: number };
function rank<T>(plays: Play[], key: (t: Track) => string | undefined, item: (t: Track) => T): Ranked<T>[] {
  const m = new Map<string, Ranked<T>>();
  for (const { track } of plays) {
    const k = key(track);
    if (!k) continue;
    const r = m.get(k);
    if (r) r.plays++; else m.set(k, { item: item(track), plays: 1 });
  }
  return [...m.values()].sort((a, b) => b.plays - a.plays);
}
export function stats(history: Play[], since = 0) {
  const h = history.filter((p) => p.at >= since);
  return {
    plays: h.length, minutes: Math.round(h.reduce((n, p) => n + p.seconds, 0) / 60),
    tracks: rank(h, (t) => t.id, (t) => t),
    artists: rank(h, (t) => t.artistId ?? t.artist, (t) => ({ name: t.artist, id: t.artistId })),
    genres: rank(h, (t) => t.genre, (t) => t.genre!),
  };
}
export const recent = (history: Play[], n: number) => [...new Map(history.toReversed().map((p) => [p.track.id, p])).values()].sort((a, b) => b.at - a.at).slice(0, n).map((p) => p.track);
export const time = (s: number) => {
  s = Math.max(0, Math.floor(s || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`;
};
