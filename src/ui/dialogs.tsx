import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { create } from "zustand";
import { ArrowDown, ArrowUp, Disc3, Download, ExternalLink, Heart, ListEnd, ListPlus, ListStart, Plus, Radio, Share2, Trash2, User, X } from "lucide-react";
import { saveOffline, shareTrack } from "../lib/actions.ts";
import { lib, useLibrary, useOfflineMode } from "../lib/library.ts";
import { player } from "../lib/player.ts";
import { toast } from "../lib/toast.ts";
import type { Track } from "../lib/types.ts";
import { Cover } from "./parts.tsx";

export type MenuContext = { playlistId?: string; at: number; length: number; queue?: boolean; uploads?: boolean };
type D =
  | { kind: "menu"; track: Track; ctx?: MenuContext }
  | { kind: "add"; tracks: Track[] }
  | { kind: "playlist"; id?: string; tracks?: Track[] }
  | { kind: "confirm"; title: string; body: string; label: string; run: () => void };
const useDialog = create<{ d: D | null }>(() => ({ d: null }));
const open = (d: D | null) => useDialog.setState({ d });
export const openMenu = (track: Track, ctx?: MenuContext) => open({ kind: "menu", track, ctx });
export const openAdd = (tracks: Track[]) => open({ kind: "add", tracks });
export const openPlaylist = (id?: string, tracks?: Track[]) => open({ kind: "playlist", id, tracks });
export const confirm = (title: string, body: string, label: string, run: () => void) => open({ kind: "confirm", title, body, label, run });

export function Dialogs() {
  const d = useDialog((s) => s.d);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (d && !ref.current?.open) ref.current?.showModal(); if (!d) ref.current?.close(); }, [d]);
  return (
    <dialog ref={ref} aria-label="Options" onClose={() => open(null)} onClick={(e) => e.target === ref.current && open(null)}>
      {d && <div className="sheet">
        <button className="icon close" aria-label="Close" onClick={() => open(null)}><X /></button>
        {d.kind === "menu" && <Menu {...d} />}
        {d.kind === "add" && <Add tracks={d.tracks} />}
        {d.kind === "playlist" && <Edit id={d.id} tracks={d.tracks} />}
        {d.kind === "confirm" && <><h2>{d.title}</h2><p>{d.body}</p><div className="actions"><button className="btn solid" onClick={() => { d.run(); open(null); }}>{d.label}</button><button className="btn" onClick={() => open(null)}>Cancel</button></div></>}
      </div>}
    </dialog>
  );
}
function Menu({ track: t, ctx }: { track: Track; ctx?: MenuContext }) {
  const nav = useNavigate(), offlineMode = useOfflineMode();
  const liked = useLibrary((s) => s.liked.some((x) => x.id === t.id));
  const offline = useLibrary((s) => s.offline.some((x) => x.id === t.id));
  const item = (Icon: typeof Heart, label: string, run: () => void) => <li><button onClick={() => { open(null); run(); }}><Icon />{label}</button></li>;
  const shift = (by: number) => (ctx!.queue ? player.move(ctx!.at, ctx!.at + by) : lib.moveIn(ctx!.playlistId!, ctx!.at, ctx!.at + by));
  const movable = ctx && (ctx.queue || ctx.playlistId);
  return <>
    <div className="menu-head"><Cover src={t.art} /><div><strong>{t.title}</strong><small>{t.artist}</small></div></div>
    <ul className="menu">
      {!ctx?.queue && item(ListStart, "Play next", () => player.add([t], true))}
      {!ctx?.queue && item(ListEnd, "Add to queue", () => player.add([t]))}
      {item(Heart, liked ? "Remove from liked songs" : "Like", () => lib.like(t))}
      {item(ListPlus, "Add to playlist", () => openAdd([t]))}
      {!offlineMode && item(Radio, "Play songs like this", () => void player.radio(t))}
      {!offlineMode && t.artistId && item(User, "Go to artist", () => { useSheet.setState({ open: false }); nav(`/artist/${t.artistId}`); })}
      {!offlineMode && t.albumId && item(Disc3, "Go to album", () => { useSheet.setState({ open: false }); nav(`/set/${t.albumId}`); })}
      {t.url && item(ExternalLink, "Open in Apple Music", () => window.open(t.url, "_blank", "noopener"))}
      {t.source === "audius" && !offline && t.offlineOk && item(Download, "Save offline", () => void saveOffline(t))}
      {offline && item(Trash2, "Remove from offline songs", () => void lib.removeOffline(t))}
      {t.source !== "file" && item(Share2, "Share", () => void shareTrack(t))}
      {movable && ctx.at > 0 && item(ArrowUp, "Move up", () => shift(-1))}
      {movable && ctx.at < ctx.length - 1 && item(ArrowDown, "Move down", () => shift(1))}
      {ctx?.queue && item(Trash2, "Remove from queue", () => player.remove(ctx.at))}
      {ctx?.playlistId && item(Trash2, "Remove from this playlist", () => lib.removeFrom(ctx.playlistId!, ctx.at))}
      {ctx?.uploads && item(Trash2, "Delete file", () => confirm("Delete this file?", `“${t.title}” will be removed from Undertone and from your playlists. Your original file isn’t touched.`, "Delete file", () => { player.forget(t.id); void lib.deleteUpload(t); }))}
    </ul>
  </>;
}
function Add({ tracks }: { tracks: Track[] }) {
  const playlists = useLibrary((s) => s.playlists);
  return <><h2>Add to playlist</h2><ul className="menu">
    <li><button onClick={() => openPlaylist(undefined, tracks)}><Plus />New playlist</button></li>
    {playlists.map((p) => <li key={p.id}><button onClick={() => {
      const n = tracks.filter((t) => lib.addTo(p.id, t)).length;
      toast(n ? `Added to ${p.name}` : `Already in ${p.name}`); open(null);
    }}><Cover src={p.tracks[0]?.art} />{p.name}</button></li>)}
  </ul></>;
}
function Edit({ id, tracks }: { id?: string; tracks?: Track[] }) {
  const p = useLibrary((s) => s.playlists.find((x) => x.id === id));
  const [name, setName] = useState(p?.name ?? "");
  const [description, setDescription] = useState(p?.description ?? "");
  const nav = useNavigate();
  return <form onSubmit={(e) => {
    e.preventDefault(); open(null);
    if (p) return lib.editPlaylist(p.id, { name: name.trim() || p.name, description });
    const made = lib.createPlaylist(name, tracks, description);
    if (tracks) toast("Playlist created"); else nav(`/playlist/${made}`);
  }}>
    <h2>{p ? "Edit playlist" : "New playlist"}</h2>
    <label>Name<input autoFocus value={name} maxLength={100} onChange={(e) => setName(e.target.value)} /></label>
    <label>Description<textarea value={description} maxLength={300} rows={3} onChange={(e) => setDescription(e.target.value)} /></label>
    <button className="btn solid">{p ? "Save" : "Create playlist"}</button>
  </form>;
}
/** Whether the full-screen player is open on small screens. */
export const useSheet = create<{ open: boolean }>(() => ({ open: false }));
