import { Capacitor } from "@capacitor/core";
import type { Track } from "./types.ts";
// The plugin maps to a foreground media service on Android and to the browser API elsewhere.
type Plugin = (typeof import("@capgo/capacitor-media-session"))["MediaSession"];
let native: Plugin | undefined;
const web = typeof navigator !== "undefined" && "mediaSession" in navigator ? navigator.mediaSession : undefined;
type Actions = { play(): void; pause(): void; next(): void; prev(): void; seek(s: number): void; position(): number };

export async function initMediaSession(a: Actions) {
  const map: [MediaSessionAction, (d: { seekTime?: number | null }) => void][] = [
    ["play", a.play], ["pause", a.pause], ["nexttrack", a.next], ["previoustrack", a.prev],
    ["seekto", (d) => d.seekTime != null && a.seek(d.seekTime)],
    ["seekbackward", () => a.seek(a.position() - 10)], ["seekforward", () => a.seek(a.position() + 10)],
  ];
  if (Capacitor.isNativePlatform()) {
    native = (await import("@capgo/capacitor-media-session")).MediaSession;
    for (const [action, fn] of map) void native.setActionHandler({ action } as Parameters<Plugin["setActionHandler"]>[0], fn);
  } else for (const [action, fn] of map) { try { web?.setActionHandler(action, fn); } catch { /* unsupported action */ } }
}
export function setMeta(t: Track) {
  const src = t.artBig ?? t.art;
  const m = { title: t.title, artist: t.artist, album: t.album ?? "", artwork: src ? [{ src, sizes: "480x480" }] : [] };
  if (native) void native.setMetadata(m); else if (web) web.metadata = new MediaMetadata(m);
}
export function setState(playing: boolean) {
  const playbackState = playing ? "playing" : "paused";
  if (native) void native.setPlaybackState({ playbackState }); else if (web) web.playbackState = playbackState;
}
export function setPosition(position: number, duration: number, playbackRate: number) {
  if (!(duration > 0) || !Number.isFinite(duration)) return;
  const p = { position: Math.min(Math.max(0, position), duration), duration, playbackRate };
  if (native) void native.setPositionState(p); else try { web?.setPositionState?.(p); } catch { /* ignore */ }
}
