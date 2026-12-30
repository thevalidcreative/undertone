import type { Track } from "./types.ts";
/** `added` marks songs the listener queued by hand; they play before the rest of the list. */
export type Entry = { key: string; track: Track; order: number; added?: boolean };
export type Repeat = "off" | "all" | "one";
let n = 0;
export const entry = (track: Track, order: number, added?: boolean): Entry => ({ key: `q${++n}`, track, order, added });

export function shuffled<T>(xs: T[], rnd = Math.random): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export function build(tracks: Track[], start: number, shuffle: boolean) {
  const q = tracks.map((t, i) => entry(t, i));
  if (!shuffle) return { queue: q, index: start };
  const [first] = q.splice(start, 1);
  return { queue: [first, ...shuffled(q)], index: 0 };
}
/** Shuffles what is still to come, or puts the whole list back in its original order. */
export function setShuffle(queue: Entry[], index: number, on: boolean) {
  const cur = queue[index];
  if (!cur) return { queue, index };
  if (on) {
    const rest = queue.slice(index + 1);
    return { queue: [...queue.slice(0, index + 1), ...rest.filter((e) => e.added), ...shuffled(rest.filter((e) => !e.added))], index };
  }
  const waiting = queue.slice(index + 1).filter((e) => e.added);
  const base = queue.filter((e) => !waiting.includes(e)).sort((a, b) => a.order - b.order);
  const at = base.indexOf(cur);
  return { queue: [...base.slice(0, at + 1), ...waiting, ...base.slice(at + 1)], index: at };
}
export function enqueue(queue: Entry[], index: number, tracks: Track[], next: boolean) {
  let at = index + 1;
  if (!next) while (queue[at]?.added) at++;
  const order = queue[index]?.order ?? 0;
  return queue.toSpliced(at, 0, ...tracks.map((t, i) => entry(t, order + (i + 1) / (tracks.length + 1), true)));
}
export function move(queue: Entry[], index: number, from: number, to: number) {
  if (from === to || !queue[from] || !queue[to]) return { queue, index };
  const key = queue[index]?.key;
  const q = queue.toSpliced(from, 1).toSpliced(to, 0, queue[from]);
  return { queue: q, index: q.findIndex((e) => e.key === key) };
}
export function remove(queue: Entry[], index: number, at: number) {
  if (at === index || !queue[at]) return { queue, index };
  return { queue: queue.toSpliced(at, 1), index: at < index ? index - 1 : index };
}
/** Index to play next, or -1 when the queue is finished. `auto` is true when a song ended by itself. */
export function nextIndex(len: number, index: number, repeat: Repeat, auto: boolean) {
  if (!len) return -1;
  if (repeat === "one" && auto) return index;
  if (index + 1 < len) return index + 1;
  return repeat === "all" ? 0 : -1;
}
/** Like nextIndex, but passes over songs that can't play right now. */
export function nextPlayable(length: number, index: number, repeat: Repeat, auto: boolean, ok: (i: number) => boolean) {
  for (let i = nextIndex(length, index, repeat, auto), tries = 0; i >= 0 && tries < length; i = nextIndex(length, i, repeat, false), tries++) if (ok(i)) return i;
  return -1;
}
