import type { Track } from "./types.ts";
/** Lower case, no accents or punctuation, single spaces. */
export const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/['’`]/g, "").replace(/&/g, " and ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
// Words people add around a title that say nothing about which song it is.
const FILLER = new Set("by ft feat featuring with and x the a an song songs music video official audio lyric lyrics live mp3 download new latest from of".split(" "));
export function terms(q: string) {
  const all = plain(q).split(" ").filter(Boolean), key = all.filter((w) => !FILLER.has(w));
  return key.length ? key : all;
}
/** Edit distance where swapping two neighbouring letters counts once. Stops early past `max`. */
export function distance(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let two: number[] = [], one = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(one[j] + 1, row[j - 1] + 1, one[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], two[j - 2] + 1);
    }
    if (Math.min(...row) > max) return max + 1;
    two = one; one = row;
  }
  return one[b.length];
}
function wordScore(w: string, words: string[], joined: string) {
  let best = 0;
  for (const x of words) {
    if (x === w) return 1;
    if (x.startsWith(w) && w.length > 1) best = Math.max(best, 0.88);
    else if (w.length >= 4) {
      const max = w.length >= 8 ? 2 : 1, d = distance(w, x, max);
      if (d <= max) best = Math.max(best, 0.86 - d * 0.1);
    }
  }
  // "wakeup" finds "Wake Up".
  if (best < 0.9 && w.length >= 5 && joined.includes(w)) best = 0.92;
  return best;
}
export const BACKING = /\b(performance track|karaoke|instrumental|backing track|made popular by|originally performed|in the style of|tribute)\b/;
/** How well a song fits the search, from 0 to about 1.2. Under MATCH it isn't a match. */
export const MATCH = 0.62;
export function score(q: string, title: string, artist: string) {
  const want = terms(q);
  if (!want.length) return 0;
  const t = plain(title), a = plain(artist), tw = t.split(" "), aw = a.split(" "), tj = tw.join(""), aj = aw.join("");
  // "wake up" also finds "Wakeup": try each pair of words joined.
  const pairs = want.map((w, i) => (i + 1 < want.length ? w + want[i + 1] : ""));
  let sum = 0, weight = 0, inTitle = 0;
  want.forEach((w, i) => {
    let ts = wordScore(w, tw, tj);
    if (ts < 0.8 && [pairs[i], pairs[i - 1]].some((p) => p && p.length >= 5 && tw.includes(p))) ts = 0.92;
    const n = Math.min(w.length, 8) + 2; // longer words say more
    sum += Math.max(ts, wordScore(w, aw, aj)) * n; weight += n;
    if (ts >= 0.7) inTitle += n;
  });
  const cover = sum / weight, key = want.join(" "), core = tw.filter((w) => !FILLER.has(w) && !aw.includes(w)).join(" ");
  const nonArtist = want.filter((w) => wordScore(w, aw, aj) < 0.7).join(" ");
  let bonus = (inTitle / weight) * 0.06;
  if (core && core === nonArtist) bonus += 0.12; // the whole title was typed
  else if (nonArtist && ` ${t} `.includes(` ${nonArtist} `)) bonus += 0.07;
  if (!nonArtist && want.every((w) => wordScore(w, aw, aj) >= 0.7)) bonus += 0.15; // only the artist was typed: their own songs lead
  if (want.some((w) => wordScore(w, aw, aj) >= 0.8)) bonus += 0.05; // really by the artist, not just naming them
  if (BACKING.test(t) && !BACKING.test(plain(q))) bonus -= 0.3;
  return cover + bonus;
}
/** Best first. Ties keep the order they came in, which is popularity. */
export function rank(q: string, tracks: Track[], min = MATCH) {
  return [...new Map(tracks.map((t) => [t.id, t])).values()].map((track, i) => ({ track, s: score(q, track.title, track.artist) - i * 1e-6 })).filter((x) => x.s >= min).sort((x, y) => y.s - x.s);
}
/** Share of the typed phrase found, in order, in a longer text. Used to find songs by a line you remember. */
export function phraseScore(q: string, text: string) {
  const w = plain(q).split(" ").filter(Boolean);
  if (w.length < 3) return 0;
  const hay = ` ${text} `;
  if (hay.includes(` ${w.join(" ")} `)) return 1;
  const pairs = w.slice(1).map((x, i) => `${w[i]} ${x}`);
  return (pairs.filter((p) => hay.includes(` ${p} `)).length / pairs.length) * 0.95;
}
