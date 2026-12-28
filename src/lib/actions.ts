import { streamUrl } from "./audius.ts";
import { lib } from "./library.ts";
import { errorText, toast } from "./toast.ts";
import { rawId, videoOf, type Track } from "./types.ts";

/** Asks the browser not to evict saved audio when space runs low. */
const keep = () => void navigator.storage?.persist?.();
export async function saveOffline(t: Track) {
  toast(`Saving “${t.title}”`, undefined, true); keep();
  try {
    const r = await fetch(streamUrl(t));
    if (!r.ok) throw new Error("This song couldn’t be saved.");
    await lib.saveOffline(t, await r.blob());
    toast("Saved offline");
  } catch (e) { toast((e as Error).name === "QuotaExceededError" ? "There’s no space left on this device." : errorText(e)); }
}
async function shrink(bytes: Uint8Array, type: string) {
  const img = await createImageBitmap(new Blob([bytes as BlobPart], { type }));
  const c = document.createElement("canvas"), k = Math.min(1, 480 / Math.max(img.width, img.height));
  c.width = Math.max(1, img.width * k); c.height = Math.max(1, img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.82);
}
const measure = (f: Blob) => new Promise<number>((ok) => {
  const a = new Audio(), u = URL.createObjectURL(f);
  const done = (n: number) => { URL.revokeObjectURL(u); ok(n); };
  a.onloadedmetadata = () => done(Number.isFinite(a.duration) ? a.duration : 0); a.onerror = () => done(-1); a.src = u;
});
export async function importFiles(files: File[]) {
  if (!files.length) return;
  keep(); toast(`Adding ${files.length} ${files.length === 1 ? "file" : "files"}`, undefined, true);
  const { parseBlob } = await import("music-metadata");
  let added = 0;
  try {
    for (const f of files) {
      const seconds = await measure(f);
      if (seconds < 0) continue; // the browser can't play it
      const tags = await parseBlob(f).catch(() => null);
      const pic = tags?.common.picture?.[0];
      const art = pic && (await shrink(pic.data, pic.format).catch(() => undefined));
      await lib.addUpload({
        id: `f:${crypto.randomUUID()}`, source: "file", title: tags?.common.title || f.name.replace(/\.[^.]+$/, ""), artist: tags?.common.artist || "Unknown artist",
        album: tags?.common.album, genre: tags?.common.genres?.[0], art, artBig: art, duration: seconds || tags?.format.duration || 0,
      }, f);
      added++;
    }
    const bad = files.length - added;
    toast(`Added ${added} ${added === 1 ? "song" : "songs"}${bad ? `. ${bad} couldn’t be played on this device` : ""}`);
  } catch (e) { toast((e as Error).name === "QuotaExceededError" ? `Added ${added}, then ran out of space on this device.` : errorText(e)); }
}
const site = () => (import.meta.env.VITE_SITE_URL || location.href.split("#")[0]).replace(/\/?$/, "/");
export function shareTracks(name: string, tracks: Track[]) {
  const ids = tracks.filter((t) => t.source === "audius").map(rawId);
  if (!ids.length) return toast("Only Audius songs can be shared in a link.");
  if (ids.length < tracks.length) toast("The link includes Audius songs only.");
  return share(name, `${site()}#/shared?${new URLSearchParams({ n: name, t: ids.join(".") })}`);
}
export const shareTrack = (t: Track) => (t.source === "youtube" ? share(t.title, videoOf(t) ? `https://youtu.be/${videoOf(t)}` : t.url ?? site()) : shareTracks(t.title, [t]));
async function share(title: string, url: string) {
  try {
    if (navigator.share) await navigator.share({ title, url }); else { await navigator.clipboard.writeText(url); toast("Link copied"); }
  } catch (e) { if ((e as Error).name !== "AbortError") toast("The link couldn’t be shared."); }
}
export function downloadText(name: string, text: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "application/json" })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
