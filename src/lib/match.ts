// Decides which video is a given song.
import { plain, terms } from "./rank.ts";
type Named = { title: string; artist: string; duration?: number };
/** A title without features, brackets or version notes. */
export const coreTitle = (t: string) => plain(t.replace(/[([][^)\]]*[)\]]/g, " ").replace(/\s(?:feat|ft|featuring)\b\.?.*$/i, "").replace(/\s[-–—]\s.*$/, "")) || plain(t);
/** A video title without what comes after "ft", because guests' names aren't part of the song's title. */
export const bare = (t: string) => plain(t.replace(/[([](?:feat|ft|featuring)\b[^)\]]*[)\]]/gi, " ").replace(/\s(?:feat|ft|featuring)\b\.?[^-–—|([]*/gi, " "));
const people = (a: string) => a.split(/\s*(?:,|&|\+|\bx\b|\band\b|\bfeat\b\.?|\bft\b\.?)\s*/i).map((x) => terms(x)).filter((x) => x.join(""));
export function artistFits(song: Named, video: Named) {
  const hay = new Set(plain(`${video.title} ${video.artist}`).split(" ")), joined = plain(video.artist).replace(/ /g, "");
  // "for KING & COUNTRY" is one act, so accept the whole name or the first person in it.
  return [terms(song.artist), people(song.artist)[0] ?? []].some((w) => w.length > 0 && (w.every((x) => hay.has(x)) || joined.includes(w.join(""))));
}
const VERSION = "live acoustic instrumental karaoke cover remix slowed sped reverb reaction tutorial piano drum bass guitar nightcore mashup medley session sessions visualizer rehearsal choir 8d loop hour hours playlist mix compilation reacts reacting lofi vocal shorter motions kids amv".split(" ");
const PROMO = /\b(out (now|tomorrow|today|this|on)|teaser|snippet|trailer|behind the|making of|coming soon|preview|shorts?|interview)\b/;
const NOISE = new Set([...VERSION, ..."official video audio lyric lyrics music hd 4k mv visualiser version extended deluxe worship gospel by ft feat with the a and x of in at from new latest clip performance studio".split(" ")]);
/** Words in the video's title that belong to neither the song nor the artist. */
function extras(song: Named, video: Named) {
  const known = new Set([...plain(song.title).split(" "), ...plain(song.artist).split(" "), ...plain(video.artist).split(" ")]);
  return bare(video.title).split(" ").filter((w) => !known.has(w) && !NOISE.has(w) && !/^\d+$/.test(w)).length;
}
/** True when the video is this song in any version. */
export const sameSong = (song: Named, video: Named) => {
  const core = coreTitle(song.title);
  return Boolean(core) && ` ${bare(video.title)} `.includes(` ${core} `) && artistFits(song, video) && extras(song, video) <= (core.includes(" ") ? 3 : 1);
};
/** How well a video fits a song. Under 0.6 it's the wrong song or a poor version. */
export function videoScore(song: Named, video: Named) {
  if (!sameSong(song, video)) return 0;
  const s = plain(song.title).split(" "), v = plain(video.title), words = v.split(" "), who = plain(video.artist).replace(/ /g, "");
  let score = 0.8 - extras(song, video) * 0.05;
  for (const w of VERSION) if (words.includes(w) !== s.includes(w)) score -= /^(live|acoustic|sessions?|choir|visualizer)$/.test(w) ? 0.25 : 0.6;
  if (PROMO.test(v)) score -= 0.4;
  if (/\blyrics?\b/.test(v)) score -= 0.05;
  if (/\bofficial\b/.test(v)) score += 0.05;
  if (people(song.artist).some((p) => who.includes(p.join(""))) || who.includes(terms(song.artist).join(""))) score += 0.25;
  if (song.duration && video.duration) {
    const off = Math.abs(song.duration - video.duration);
    score += off <= 4 ? 0.2 : off <= 25 ? 0.05 : off > song.duration * 0.6 ? -0.4 : -0.05;
  }
  return score;
}
export function pickVideo<T extends Named>(song: Named, videos: T[], min = 0.6): T | undefined {
  let best: T | undefined, top = min;
  for (const v of videos) { const s = videoScore(song, v); if (s >= top && (s > top || !best)) { best = v; top = s; } }
  return best;
}
