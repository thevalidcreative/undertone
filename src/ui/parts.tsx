import { Disc3, Ellipsis, Heart, Music2, Pause, Play, Shuffle } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { lib, playsOffline, useLibrary, useOfflineMode } from "../lib/library.ts";
import { player, useCurrent, usePlayer } from "../lib/player.ts";
import { time } from "../lib/stats.ts";
import { errorText } from "../lib/toast.ts";
import type { Artist, Collection, Track } from "../lib/types.ts";
import { openMenu, type MenuContext } from "./dialogs.tsx";

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [s, setS] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    setS({ loading: true });
    fn().then((data) => live && setS({ data, loading: false }), (e) => live && setS({ error: errorText(e), loading: false }));
    return () => { live = false; };
  }, [...deps, n]);
  return { ...s, retry: () => setN((x) => x + 1) };
}
export function Load<T>({ state, children, empty }: { state: ReturnType<typeof useAsync<T>>; children: (d: T) => ReactNode; empty?: string }) {
  if (state.loading) return <div className="skeleton" role="status" aria-label="Loading">{[...Array(5)].map((_, i) => <i key={i} />)}</div>;
  if (state.error) return <div className="note"><p>{state.error}</p><button className="btn" onClick={state.retry}>Try again</button></div>;
  if (empty && Array.isArray(state.data) && !state.data.length) return <p className="note">{empty}</p>;
  return <>{children(state.data as T)}</>;
}
// Audius covers live on many independent servers. If one is down, try the main one before giving up.
const mainHost = (u: string) => u.replace(/^https:\/\/[^/]+(?=\/content\/)/, "https://creatornode.audius.co");
export function Cover({ src, className = "" }: { src?: string; className?: string }) {
  const [failed, setFailed] = useState<string[]>([]);
  const url = src && [src, mainHost(src)].find((u) => !failed.includes(u));
  return <span className={`cover ${className}`}>{url ? <img src={url} alt="" loading="lazy" onError={() => setFailed((f) => [...f, url])} /> : <Music2 aria-hidden />}</span>;
}
export function Mosaic({ tracks, className = "" }: { tracks: Track[]; className?: string }) {
  const arts = [...new Set(tracks.flatMap((t) => t.art ?? []))].slice(0, 4);
  return arts.length < 4 ? <Cover src={arts[0]} className={className} /> : <span className={`cover mosaic ${className}`}>{arts.map((a) => <img key={a} src={a} alt="" loading="lazy" />)}</span>;
}
export function Like({ track }: { track: Track }) {
  const on = useLibrary((s) => s.liked.some((t) => t.id === track.id));
  return <button className={`icon ${on ? "on" : ""}`} aria-pressed={on} aria-label={`Like ${track.title}`} onClick={() => lib.like(track)}><Heart fill={on ? "currentColor" : "none"} /></button>;
}
export const ArtistName = ({ track }: { track: Track }) =>
  track.artistId ? <Link to={`/artist/${track.artistId}`}>{track.artist}</Link> : <span>{track.artist}</span>;

/** Drops songs that need internet while Offline mode is on. */
export function useShown(tracks: Track[]) {
  const only = useOfflineMode(), offline = useLibrary((s) => s.offline);
  return only ? tracks.filter((t) => playsOffline(t, { offline })) : tracks;
}
export function TrackList({ tracks: all, from, context, numbered, onMove }: { tracks: Track[]; from: string; context?: (i: number) => MenuContext; numbered?: boolean; onMove?: (a: number, b: number) => void }) {
  const tracks = useShown(all), part = tracks.length < all.length;
  // Positions in the full list, which menus and moves refer to.
  const at = part ? all.flatMap((t, i) => (tracks.includes(t) ? i : [])) : undefined;
  const cur = useCurrent()?.id;
  const playing = usePlayer((s) => s.playing);
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  if (part && !tracks.length) return <p className="note">None of these songs are on this device. Turn off Offline mode to see them.</p>;
  return (
    <ol className="tracks">
      {tracks.map((t, i) => (
        <li key={`${t.id}-${i}`} className={`${t.id === cur ? "current" : ""} ${over === i && drag !== i ? "over" : ""}`}
          draggable={Boolean(onMove) && !part} onDragStart={() => setDrag(i)} onDragOver={(e) => { if (drag !== null) { e.preventDefault(); setOver(i); } }}
          onDragEnd={() => { setDrag(null); setOver(null); }} onDrop={() => drag !== null && onMove?.(drag, i)}
          onContextMenu={(e) => { e.preventDefault(); openMenu(t, context?.(at?.[i] ?? i)); }}>
          {numbered && <span className="num">{i + 1}</span>}
          <button className="row-play" aria-label={t.id === cur && playing ? `Pause ${t.title}` : `Play ${t.title}`} onClick={() => (t.id === cur ? player.toggle() : player.play(tracks, i, from))}>
            <Cover src={t.art} />{t.id === cur && playing ? <Pause className="ov" fill="currentColor" /> : <Play className="ov" fill="currentColor" />}
          </button>
          <span className="names" onClick={() => t.id !== cur && player.play(tracks, i, from)}>
            <strong>{t.title}</strong><small onClick={(e) => e.stopPropagation()}><ArtistName track={t} />{t.source === "youtube" && " on YouTube"}</small>
          </span>
          <Like track={t} />
          <span className="dur">{t.duration > 0 && time(t.duration)}</span>
          <button className="icon" aria-label={`More for ${t.title}`} onClick={() => openMenu(t, context?.(at?.[i] ?? i))}><Ellipsis /></button>
        </li>
      ))}
    </ol>
  );
}
export function PlayButtons({ tracks: all, from, children }: { tracks: Track[]; from: string; children?: ReactNode }) {
  const tracks = useShown(all);
  return (
    <div className="actions">
      <button className="btn solid" disabled={!tracks.length} onClick={() => player.play(tracks, 0, from, false)}><Play fill="currentColor" />Play</button>
      <button className="btn" disabled={!tracks.length} onClick={() => player.play(tracks, undefined, from, true)}><Shuffle />Shuffle</button>
      {children}
    </div>
  );
}
export function Head({ art, title, sub, children, round }: { art?: ReactNode; title: string; sub?: ReactNode; children?: ReactNode; round?: boolean }) {
  useEffect(() => { document.title = `${title} | Undertone`; }, [title]);
  return <header className={`head ${round ? "round" : ""}`}>{art}<div><h1>{title}</h1>{sub && <div className="sub">{sub}</div>}{children}</div></header>;
}
export const Section = ({ title, more, children }: { title: string; more?: ReactNode; children: ReactNode }) => <section><div className="sec"><h2>{title}</h2>{more}</div>{children}</section>;
export const Shelf = ({ children }: { children: ReactNode }) => <ul className="shelf">{children}</ul>;
export const TrackCard = ({ tracks, i, from }: { tracks: Track[]; i: number; from: string }) => (
  <li><button className="card" onClick={() => player.play(tracks, i, from)}><Cover src={tracks[i].art} /><strong>{tracks[i].title}</strong><small>{tracks[i].artist}</small></button></li>
);
export const CollectionCard = ({ c }: { c: Collection }) => <li><Link className="card" to={`/set/${c.id}`}><Cover src={c.art} /><strong>{c.name}</strong><small>{c.isAlbum ? "Album" : "Playlist"} by {c.by}</small></Link></li>;
export const ArtistCard = ({ a }: { a: Artist }) => <li><Link className="card artist" to={`/artist/${a.id}`}><Cover src={a.art} /><strong>{a.name}</strong><small>Artist</small></Link></li>;
export const Empty = ({ children }: { children: ReactNode }) => <div className="note"><Disc3 aria-hidden />{children}</div>;
