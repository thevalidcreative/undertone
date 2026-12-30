import { create } from "zustand";
import { radio as audiusRadio, streamUrl } from "./audius.ts";
import { channel } from "./channels.ts";
import { artistCatalog } from "./catalog.ts";
import { blend, findVideo, forgetVideo, gospelRadio } from "./gospel.ts";
import { audioBlobs, lib, playsOffline, useLibrary } from "./library.ts";
import * as ms from "./media-session.ts";
import { build, enqueue, entry, move, nextPlayable, remove, setShuffle, type Entry, type Repeat } from "./queue.ts";
import { errorText, toast } from "./toast.ts";
import type { Track } from "./types.ts";
import { loadYouTube } from "./youtube.ts";

async function fetchRadio(t: Track): Promise<Track[]> {
  if (channel(t.artistId)) return gospelRadio(t);
  if (!t.artistId?.startsWith("am:")) return audiusRadio(t);
  const own = (await artistCatalog(t.artistId)).songs.filter((s) => s.id !== t.id);
  if (!/christian|gospel/i.test(t.genre ?? "")) return own.slice(0, 40);
  return blend([own.slice(0, 12), await gospelRadio(t).catch(() => [])]);
}
/** In Offline mode, only songs on this device are played. */
const offlineMode = () => useLibrary.getState().settings.offlineMode;
const allowed = (t?: Track) => Boolean(t) && (!offlineMode() || playsOffline(t!));
type State = {
  queue: Entry[]; index: number; from: string; playing: boolean; loading: boolean; position: number; duration: number;
  volume: number; muted: boolean; rate: number; shuffle: boolean; repeat: Repeat; sleepAt: number | null; sleepAfterSong: boolean;
};
const KEY = "undertone.player";
function restore(): Partial<State> {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    // Fresh keys, so restored entries never collide with new ones.
    const queue = (s.queue ?? []).map((e: Entry) => entry(e.track, e.order, e.added));
    return { ...s, queue, index: queue[s.index] ? s.index : queue.length ? 0 : -1 };
  } catch { return {}; }
}
export const usePlayer = create<State>(() => ({
  queue: [], index: -1, from: "", playing: false, loading: false, position: 0, duration: 0, volume: 1, muted: false,
  rate: 1, shuffle: false, repeat: "off", sleepAt: null, sleepAfterSong: false, ...restore(),
}));
const set = usePlayer.setState;
const get = usePlayer.getState;
export const useCurrent = () => usePlayer((s) => s.queue[s.index]?.track);
export const current = () => get().queue[get().index]?.track;

function save() {
  const { queue, index, from, position, volume, muted, rate, shuffle, repeat } = get();
  const start = Math.max(0, index - 50); // keep storage small
  try { localStorage.setItem(KEY, JSON.stringify({ queue: queue.slice(start, start + 250), index: index - start, from, position, volume, muted, rate, shuffle, repeat })); } catch { /* full */ }
}

// Two audio elements, so one song can fade into the next.
type Deck = { el: HTMLAudioElement; gain: number; url?: string };
const decks: Deck[] = [0, 1].map(() => { const el = new Audio(); el.preload = "auto"; return { el, gain: 1 }; });
let active = 0;
const deck = () => decks[active];
let yt: any, ytReady: Promise<void> | undefined, ytPoll = 0;
let token = 0, loadedKey = "", failures = 0, listened = 0, lastPos = 0, counted = false;
let fade = 0;

/* ---------- equaliser ---------- */
export const BANDS = [60, 230, 910, 3600, 14000];
let ctx: AudioContext | undefined, filters: BiquadFilterNode[] = [];
function ensureEq() {
  if (!ctx) {
    ctx = new AudioContext();
    filters = BANDS.map((f, i) => new BiquadFilterNode(ctx!, { type: i === 0 ? "lowshelf" : i === 4 ? "highshelf" : "peaking", frequency: f, Q: 1 }));
    const input = new GainNode(ctx);
    filters.reduce<AudioNode>((a, b) => a.connect(b), input).connect(ctx.destination);
    for (const d of decks) { d.el.crossOrigin = "anonymous"; ctx.createMediaElementSource(d.el).connect(input); }
  }
  void ctx.resume();
}
export function applyEq() {
  const { eqOn, eq } = useLibrary.getState().settings;
  const first = eqOn && !ctx;
  if (eqOn) ensureEq();
  filters.forEach((f, i) => { f.gain.value = eqOn ? eq[i] : 0; });
  // A loaded song must be fetched again with cross-origin access before it can be filtered.
  if (first && loadedKey && current()?.source !== "youtube") void load(get().playing, get().position);
}

/* ---------- loading ---------- */
const applyVolume = () => {
  const v = get().muted ? 0 : get().volume;
  for (const d of decks) d.el.volume = Math.min(1, Math.max(0, v * d.gain));
  yt?.setVolume?.(v * 100);
};
function clear(d: Deck) {
  d.el.pause(); d.el.removeAttribute("src"); d.el.load(); d.gain = 1;
  if (d.url) URL.revokeObjectURL(d.url);
  d.url = undefined;
}
function stopFade() { if (fade) { clearInterval(fade); fade = 0; clear(decks[1 - active]); deck().gain = 1; applyVolume(); } }

function countPlay() {
  const t = current();
  if (t && !counted && listened >= Math.min(30, (get().duration || t.duration || 60) / 2)) counted = true;
  if (t && counted) lib.played(t, listened);
  listened = 0; counted = false;
}
function tick(position: number) {
  const d = position - lastPos;
  if (d > 0 && d < 2) listened += d;
  lastPos = position;
  set({ position });
}

/** Loads the current queue entry. Songs streamed from the network start without awaiting, which mobile browsers require. */
async function load(play: boolean, at = 0, fadeSeconds = 0) {
  const e = get().queue[get().index];
  if (!e) return;
  const t = e.track, mine = ++token;
  loadedKey = e.key; lastPos = at;
  set({ position: at, duration: t.duration, loading: play, playing: play });
  ms.setMeta(t); save();
  const { eqOn } = useLibrary.getState().settings;

  if (t.source === "youtube") {
    stopFade(); decks.forEach(clear);
    try {
      stopYouTube();
      const [videoId] = await Promise.all([findVideo(t, useLibrary.getState().settings.youtubeKey), ensureYouTube()]);
      if (mine !== token) return;
      yt[play ? "loadVideoById" : "cueVideoById"]({ videoId, startSeconds: at });
      applyVolume(); yt.setPlaybackRate(get().rate);
    } catch (err) { if (mine === token) fail(err); }
    return;
  }
  stopYouTube();
  if (eqOn) ensureEq();
  const stored = t.source === "file" || useLibrary.getState().offline.some((x) => x.id === t.id);
  let url: string | undefined, src = "";
  if (stored) {
    // Stop the old song while the file is read, unless it is fading out.
    if (!fadeSeconds) deck().el.pause();
    const b = await audioBlobs.get(t.id).catch(() => undefined);
    if (mine !== token) return;
    if (b) src = url = URL.createObjectURL(b);
  }
  if (!src) {
    if (t.source === "file") return fail(new Error(`“${t.title}” isn’t on this device. Add the file again.`));
    src = streamUrl(t);
  }
  stopFade();
  if (fadeSeconds) { active = 1 - active; deck().gain = 0; }
  const d = deck();
  const old = d.url;
  d.url = url; d.el.src = src;
  if (old) URL.revokeObjectURL(old);
  d.el.defaultPlaybackRate = d.el.playbackRate = get().rate;
  if (at) d.el.currentTime = at;
  applyVolume();
  if (fadeSeconds) startFade(fadeSeconds);
  if (play) try { await d.el.play(); } catch (err) {
    if (mine !== token || (err as Error).name === "AbortError") return;
    if ((err as Error).name === "NotAllowedError") set({ playing: false, loading: false }); // needs a tap first
    // Other failures also raise the element's error event, handled below.
  }
}
function startFade(seconds: number) {
  const began = Date.now(), out = decks[1 - active], into = deck();
  fade = window.setInterval(() => {
    const k = Math.min(1, (Date.now() - began) / 1000 / seconds);
    into.gain = Math.sin((k * Math.PI) / 2); out.gain = Math.cos((k * Math.PI) / 2);
    applyVolume();
    if (k === 1) stopFade();
  }, 50);
}
function fail(err: unknown) {
  const t = current();
  failures++;
  const { queue, index } = get();
  const next = nextPlayable(queue.length, index, "off", true, (k) => allowed(queue[k].track));
  const more = failures < 3 && next >= 0 && (navigator.onLine || offlineMode());
  toast(!navigator.onLine || /limit|isn’t on YouTube/.test(errorText(err)) ? errorText(err) : `Couldn’t play “${t?.title}”.${more ? " Skipping to the next song." : ""}`);
  if (more) { set({ index: next }); void load(true); } else { failures = 0; loadedKey = ""; set({ playing: false, loading: false }); }
}

for (const d of decks) {
  const on = (ev: string, f: () => void) => d.el.addEventListener(ev, () => d === deck() && loadedKey && current()?.source !== "youtube" && f());
  on("playing", () => { failures = 0; set({ playing: true, loading: false }); });
  on("waiting", () => set({ loading: true }));
  on("canplay", () => set({ loading: false }));
  on("pause", () => { if (!d.el.ended && d.el.src) set({ playing: false }); });
  on("durationchange", () => { if (Number.isFinite(d.el.duration) && d.el.duration > 0) set({ duration: d.el.duration }); });
  on("ended", () => void ended());
  on("error", () => { if (d.el.getAttribute("src")) fail(d.el.error); });
  on("timeupdate", () => {
    tick(d.el.currentTime);
    const { duration, position, repeat, index, queue, sleepAfterSong, playing } = get();
    const cf = useLibrary.getState().settings.crossfade;
    const nextTrack = queue[index + 1]?.track;
    if (cf && !fade && playing && !sleepAfterSong && repeat !== "one" && nextTrack && allowed(nextTrack) && nextTrack.source !== "youtube" && duration > cf * 3 && duration - position <= cf) {
      countPlay(); set({ index: index + 1 }); void load(true, 0, Math.max(1, duration - position));
    }
  });
}

/* ---------- YouTube ---------- */
/** Uses YouTube's own player, which must stay visible while it plays. */
function ensureYouTube() {
  return (ytReady ??= (async () => {
    const YT = await loadYouTube();
    const host = document.getElementById("yt-slot")!;
    const box = document.createElement("div");
    host.replaceChildren(box);
    await new Promise<void>((ok) => {
      yt = new YT.Player(box, {
        width: "100%", height: "100%", playerVars: { playsinline: 1, rel: 0, origin: location.origin },
        events: {
          onReady: () => ok(),
          onError: () => { const t = current(); if (t?.source !== "youtube") return; forgetVideo(t); fail(new Error("YouTube couldn’t play this video.")); },
          onStateChange: ({ data }: { data: number }) => {
            if (current()?.source !== "youtube") return;
            if (data === 1) { failures = 0; set({ playing: true, loading: false, duration: yt.getDuration() || get().duration }); }
            if (data === 2) set({ playing: false });
            if (data === 3) set({ loading: true });
            if (data === 0) void ended();
          },
        },
      });
    });
    ytPoll = window.setInterval(() => { if (current()?.source === "youtube" && get().playing) tick(yt.getCurrentTime()); }, 500);
  })().catch((e) => { ytReady = undefined; clearInterval(ytPoll); throw e; }));
}
const stopYouTube = () => { try { yt?.stopVideo?.(); } catch { /* not ready */ } };

/* ---------- moving through the queue ---------- */
async function ended() {
  countPlay();
  if (get().sleepAfterSong) { set({ sleepAfterSong: false, playing: false }); loadedKey = ""; set({ position: 0 }); return; }
  await advance(true);
}
async function advance(auto: boolean) {
  const { queue, index, repeat } = get();
  const i = nextPlayable(queue.length, index, repeat, auto, (k) => allowed(queue[k].track));
  if (i >= 0) { set({ index: i }); return load(true); }
  const last = queue[index]?.track;
  if (last && !offlineMode() && useLibrary.getState().settings.autoplay) {
    const mine = token;
    try {
      const have = new Set(queue.map((e) => e.track.id));
      const more = (await fetchRadio(last)).filter((t) => !have.has(t.id)).slice(0, 25);
      if (mine !== token) return;
      if (more.length) {
        const at = get().queue.length;
        set((s) => ({ queue: [...s.queue, ...more.map((t, k) => entry(t, at + k))], index: at, from: `Songs like ${last.title}` }));
        return load(true);
      }
    } catch { /* fall through and stop */ }
  }
  if (auto) { loadedKey = ""; set({ playing: false, position: 0 }); }
}

export const player = {
  /** Plays a list from a given song. Omit `start` to begin anywhere when shuffling. */
  play(tracks: Track[], start?: number, from = "", shuffle = get().shuffle) {
    if (!tracks.length) return;
    countPlay(); failures = 0;
    const at = start ?? (shuffle ? Math.floor(Math.random() * tracks.length) : 0);
    set({ ...build(tracks, at, shuffle), from, shuffle });
    void load(true);
  },
  toggle() { get().playing ? player.pause() : player.resume(); },
  resume() {
    const e = get().queue[get().index];
    if (!e) return;
    if (loadedKey !== e.key) return void load(true, get().position);
    if (e.track.source === "youtube") yt?.playVideo?.(); else { void ctx?.resume(); deck().el.play().catch(() => set({ playing: false })); }
  },
  pause() {
    stopFade();
    if (current()?.source === "youtube") yt?.pauseVideo?.(); else deck().el.pause();
    set({ playing: false, loading: false }); save();
  },
  next() { if (get().index < 0) return; countPlay(); void advance(false); },
  prev() {
    const { index, position, repeat, queue } = get();
    if (index < 0) return;
    if (position > 3 || (index === 0 && repeat !== "all")) return player.seek(0);
    countPlay(); let i = index;
    do i = i ? i - 1 : queue.length - 1; while (i !== index && !allowed(queue[i].track));
    set({ index: i }); void load(true);
  },
  jump(i: number) { if (!get().queue[i]) return; countPlay(); set({ index: i }); void load(true); },
  seek(s: number) {
    const p = Math.min(Math.max(0, s), get().duration || 0);
    stopFade();
    if (loadedKey) { if (current()?.source === "youtube") yt?.seekTo?.(p, true); else deck().el.currentTime = p; }
    lastPos = p; set({ position: p }); ms.setPosition(p, get().duration, get().rate);
  },
  volume(v: number) { set({ volume: Math.min(1, Math.max(0, v)), muted: false }); applyVolume(); save(); },
  mute() { set((s) => ({ muted: !s.muted })); applyVolume(); save(); },
  rate(r: number) { set({ rate: r }); for (const d of decks) d.el.defaultPlaybackRate = d.el.playbackRate = r; yt?.setPlaybackRate?.(r); save(); },
  shuffle() { const { queue, index, shuffle } = get(); set({ ...setShuffle(queue, index, !shuffle), shuffle: !shuffle }); save(); },
  repeat() { set((s) => ({ repeat: s.repeat === "off" ? "all" : s.repeat === "all" ? "one" : "off" })); save(); },
  add(tracks: Track[], next = false) {
    if (get().index < 0) { set({ ...build(tracks, 0, false), from: "Queue" }); void load(false); }
    else set((s) => ({ queue: enqueue(s.queue, s.index, tracks, next) }));
    save(); toast(next ? "Playing next" : "Added to queue");
  },
  move(from: number, to: number) { set((s) => move(s.queue, s.index, from, to)); save(); },
  remove(at: number) { set((s) => remove(s.queue, s.index, at)); save(); },
  clearUpcoming() { set((s) => ({ queue: s.queue.slice(0, s.index + 1) })); save(); },
  async radio(t: Track) {
    try { const more = await fetchRadio(t); player.play([t, ...more], 0, `Songs like ${t.title}`, false); } catch (e) { toast(errorText(e)); }
  },
  sleep(minutes: number | "song" | null) {
    set({ sleepAt: typeof minutes === "number" ? Date.now() + minutes * 60_000 : null, sleepAfterSong: minutes === "song" });
    toast(minutes === null ? "Sleep timer off" : minutes === "song" ? "Stopping after this song" : `Stopping in ${minutes} minutes`);
  },
  /** Drops a deleted upload from the queue. */
  forget(id: string) {
    const { queue, index } = get();
    if (current()?.id === id) { player.pause(); decks.forEach(clear); loadedKey = ""; ++token; }
    const q = queue.filter((e) => e.track.id !== id);
    const i = queue.slice(0, index).filter((e) => e.track.id !== id).length;
    set({ queue: q, index: q.length ? Math.min(i, q.length - 1) : -1, position: 0 }); save();
  },
};

export function initPlayer() {
  applyVolume();
  void ms.initMediaSession({ play: player.resume, pause: player.pause, next: player.next, prev: player.prev, seek: player.seek, position: () => get().position });
  if (current()) ms.setMeta(current()!);
  usePlayer.subscribe((s, p) => {
    if (s.playing !== p.playing) ms.setState(s.playing);
    if (s.duration !== p.duration || s.playing !== p.playing) ms.setPosition(s.position, s.duration, s.rate);
  });
  setInterval(() => {
    const { sleepAt, playing } = get();
    if (sleepAt && Date.now() >= sleepAt) { player.pause(); set({ sleepAt: null }); }
    if (playing) save();
  }, 5000);
  addEventListener("pagehide", save);
}
