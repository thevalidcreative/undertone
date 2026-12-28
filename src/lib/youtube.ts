import type { Track } from "./types.ts";
export function parseDuration(iso: string) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso);
  return m ? (+(m[1] ?? 0) * 24 + +(m[2] ?? 0)) * 3600 + +(m[3] ?? 0) * 60 + +(m[4] ?? 0) : 0;
}
const API = "https://www.googleapis.com/youtube/v3";
/** Official Data API. Each search uses 100 of the key's 10,000 free daily units. */
export async function searchYouTube(query: string, key: string): Promise<Track[]> {
  const call = async (path: string, p: Record<string, string>) => {
    const r = await fetch(`${API}/${path}?${new URLSearchParams({ ...p, key })}`, { signal: AbortSignal.timeout(15_000) });
    if (r.ok) return r.json();
    if (r.status === 403) throw new Error("YouTube refused this key. It may have hit its daily limit, or the YouTube Data API isn’t enabled for it.");
    throw new Error(r.status === 400 ? "YouTube didn’t accept this key. Check it in Settings." : `YouTube returned an error (${r.status}).`);
  };
  const found = await call("search", { part: "snippet", type: "video", videoCategoryId: "10", videoEmbeddable: "true", maxResults: "20", q: query });
  const ids = found.items.map((i: any) => i.id.videoId).join(",");
  if (!ids) return [];
  const { items } = await call("videos", { part: "snippet,contentDetails", id: ids });
  return items.map((v: any): Track => ({
    id: `y:${v.id}`, source: "youtube", title: v.snippet.title, artist: v.snippet.channelTitle.replace(/ - Topic$/, ""),
    art: v.snippet.thumbnails.medium?.url, artBig: v.snippet.thumbnails.high?.url, duration: parseDuration(v.contentDetails.duration),
  }));
}
declare global { interface Window { YT?: any; onYouTubeIframeAPIReady?: () => void } }
let api: Promise<any> | undefined;
export function loadYouTube(): Promise<any> {
  return (api ??= new Promise((ok, no) => {
    if (window.YT?.Player) return ok(window.YT);
    window.onYouTubeIframeAPIReady = () => ok(window.YT);
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.onerror = () => { api = undefined; s.remove(); no(new Error("YouTube’s player couldn’t load.")); };
    document.head.append(s);
  }));
}
