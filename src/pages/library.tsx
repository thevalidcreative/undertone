import { ChartNoAxesColumn, Heart, History, Pencil, Plus, Search as SearchIcon, Share2, Trash2, Upload, WifiOff } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { downloadText, importFiles, shareTracks } from "../lib/actions.ts";
import { lib, playsOffline, useLibrary, useOfflineMode, useOfflineSongs } from "../lib/library.ts";
import { applyEq, BANDS } from "../lib/player.ts";
import { isInstalled, isIos, useInstall } from "../lib/pwa.ts";
import { score } from "../lib/rank.ts";
import { recent, stats } from "../lib/stats.ts";
import { errorText, toast } from "../lib/toast.ts";
import type { Track } from "../lib/types.ts";
import { confirm, openPlaylist } from "../ui/dialogs.tsx";
import { ArtistCard, CollectionCard, Empty, Head, Mosaic, PlayButtons, Section, TrackList, useShown } from "../ui/parts.tsx";
import { Tabs } from "./browse.tsx";

const songs = (n: number) => `${n} ${n === 1 ? "song" : "songs"}`;
export function OfflineSwitch() {
  const on = useOfflineMode();
  return <label className="opt"><span>Offline mode<small>Show only songs that play without internet</small></span><input type="checkbox" checked={on} onChange={(e) => lib.setting({ offlineMode: e.target.checked })} /></label>;
}
/** Stands in for Home, Search and the other online pages while Offline mode is on. */
export function OfflineOnly({ search }: { search?: boolean }) {
  const all = useOfflineSongs(), [q, setQ] = useState("");
  const list = q.trim() ? all.map((t) => ({ t, s: score(q, t.title, `${t.artist} ${t.album ?? ""}`) })).filter((x) => x.s >= 0.62).sort((a, b) => b.s - a.s).map((x) => x.t) : all;
  return <>
    <Head title={search ? "Search your offline songs" : "Songs on this device"} sub={songs(all.length)}><PlayButtons tracks={list} from="Offline songs" /></Head>
    {all.length ? <>
      <form className="searchbar" role="search" onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement)?.blur(); }}><SearchIcon aria-hidden /><input type="search" autoFocus={search} aria-label="Search offline songs" placeholder="Song or artist" value={q} onChange={(e) => setQ(e.target.value)} /></form>
      {list.length ? <TrackList tracks={list} from="Offline songs" /> : <p className="note">No offline songs match “{q}”.</p>}
    </> : <Empty><p>Nothing on this device yet. Add music files you own, or save an Audius song from its menu. YouTube songs always need internet.</p><Link className="btn solid" to="/uploads">Add files</Link></Empty>}
  </>;
}
export function LibraryPage() {
  const { playlists, collections, artists, liked, uploads, offline } = useLibrary();
  const only = useOfflineMode(), count = (t: Track[]) => songs(only ? t.filter((x) => playsOffline(x, { offline })).length : t.length);
  const tile = (to: string, icon: ReactNode, label: string, sub: string) => <li><Link to={to}>{icon}<span><strong>{label}</strong><small>{sub}</small></span></Link></li>;
  return <>
    <Head title="Library" />
    <OfflineSwitch />
    <ul className="tiles">
      {tile("/liked", <Heart />, "Liked songs", count(liked))}{tile("/uploads", <Upload />, "Your files", songs(uploads.length))}{tile("/offline", <WifiOff />, "Saved offline", songs(offline.length))}
      {tile("/history", <History />, "History", "What you played")}{tile("/stats", <ChartNoAxesColumn />, "Your listening", "Top songs and artists")}
    </ul>
    <Section title="Playlists" more={<button className="btn" onClick={() => openPlaylist()}><Plus />New playlist</button>}>
      {playlists.length ? <ul className="cards">{playlists.map((p) => <li key={p.id}><Link className="card" to={`/playlist/${p.id}`}><Mosaic tracks={p.tracks} /><strong>{p.name}</strong><small>{count(p.tracks)}</small></Link></li>)}</ul> : <p className="muted">You haven’t made a playlist yet.</p>}
    </Section>
    {collections.length > 0 && <Section title="Saved albums and playlists"><ul className="cards">{collections.map((c) => <CollectionCard key={c.id} c={c} />)}</ul></Section>}
    {artists.length > 0 && <Section title="Artists you follow"><ul className="cards">{artists.map((a) => <ArtistCard key={a.id} a={a} />)}</ul></Section>}
  </>;
}
export function Liked() {
  const t = useLibrary((s) => s.liked);
  return <><Head title="Liked songs" sub={songs(useShown(t).length)}><PlayButtons tracks={t} from="Liked songs" /></Head>{t.length ? <TrackList tracks={t} from="Liked songs" /> : <Empty><p>Tap the heart on a song to keep it here.</p></Empty>}</>;
}
const NONE: Track[] = [];
export function PlaylistPage() {
  const { id = "" } = useParams();
  const p = useLibrary((s) => s.playlists.find((x) => x.id === id));
  const nav = useNavigate(), shown = useShown(p?.tracks ?? NONE);
  if (!p) return <NotFound />;
  return <>
    <Head title={p.name} art={<Mosaic tracks={p.tracks} />} sub={<>{p.description && <p>{p.description}</p>}{songs(shown.length)}</>}>
      <PlayButtons tracks={p.tracks} from={p.name}>
        <button className="icon" aria-label="Edit playlist" onClick={() => openPlaylist(p.id)}><Pencil /></button>
        <button className="icon" aria-label="Share playlist" onClick={() => void shareTracks(p.name, p.tracks)}><Share2 /></button>
        <button className="icon" aria-label="Delete playlist" onClick={() => confirm("Delete this playlist?", `“${p.name}” will be gone for good.`, "Delete playlist", () => { nav("/library"); lib.deletePlaylist(p.id); })}><Trash2 /></button>
      </PlayButtons>
    </Head>
    {p.tracks.length ? <TrackList tracks={p.tracks} from={p.name} numbered context={(at) => ({ playlistId: p.id, at, length: p.tracks.length })} onMove={(a, b) => lib.moveIn(p.id, a, b)} />
      : <Empty><p>This playlist is empty. Find a song, open its menu and choose Add to playlist.</p><Link className="btn solid" to="/search">Find songs</Link></Empty>}
  </>;
}
const FilePick = ({ label, accept, multiple, onPick }: { label: string; accept: string; multiple?: boolean; onPick: (f: File[]) => void }) => (
  <label className="btn file">{label}<input type="file" accept={accept} multiple={multiple} onChange={(e) => { onPick([...(e.target.files ?? [])]); e.target.value = ""; }} /></label>
);
export function Uploads() {
  const t = useLibrary((s) => s.uploads);
  return <><Head title="Your files" sub="Stored on this device only, and playable offline."><PlayButtons tracks={t} from="Your files"><FilePick label="Add files" accept="audio/*,.mp3,.m4a,.flac,.ogg,.opus,.wav" multiple onPick={(f) => void importFiles(f)} /></PlayButtons></Head>
    {t.length ? <TrackList tracks={t} from="Your files" context={(at) => ({ at, length: t.length, uploads: true })} /> : <Empty><p>Add MP3, M4A, FLAC, OGG or WAV files you own.</p></Empty>}</>;
}
export function Offline() {
  const t = useLibrary((s) => s.offline);
  return <><Head title="Saved offline" sub={songs(t.length)}><PlayButtons tracks={t} from="Saved offline" /></Head>{t.length ? <TrackList tracks={t} from="Saved offline" /> : <Empty><p>When an artist allows downloads, the song’s menu has a Save offline option.</p></Empty>}</>;
}
export function HistoryPage() {
  const h = useLibrary((s) => s.history), t = recent(h, 200);
  return <><Head title="History">{t.length > 0 && <div className="actions"><button className="btn" onClick={() => confirm("Clear your history?", "This also resets your listening stats and mixes.", "Clear history", lib.clearHistory)}>Clear history</button></div>}</Head>{t.length ? <TrackList tracks={t} from="History" /> : <Empty><p>Songs you play will show up here.</p></Empty>}</>;
}
export function Stats() {
  const h = useLibrary((s) => s.history);
  const [days, setDays] = useState("30");
  const s = stats(h, days === "all" ? 0 : Date.now() - +days * 86_400_000);
  const top = s.tracks.slice(0, 10).map((r) => r.item), max = s.artists[0]?.plays ?? 1;
  return <>
    <Head title="Your listening" />
    <Tabs label="Period" value={days} onChange={setDays} items={[["7", "7 days"], ["30", "30 days"], ["365", "Year"], ["all", "All time"]]} />
    {s.plays ? <>
      <p className="big-stat"><b>{s.minutes.toLocaleString()}</b> {s.minutes === 1 ? "minute" : "minutes"} across {s.plays.toLocaleString()} {s.plays === 1 ? "play" : "plays"}</p>
      <Section title="Top artists"><ol className="bars">{s.artists.slice(0, 8).map((r) => <li key={r.item.id ?? r.item.name}><span>{r.item.name}</span><i style={{ width: `${(r.plays / max) * 100}%` }} /><span className="muted">{r.plays}</span></li>)}</ol></Section>
      {s.genres.length > 0 && <Section title="Top genres"><p>{s.genres.slice(0, 5).map((g) => g.item).join(", ")}</p></Section>}
      <Section title="Top songs"><TrackList tracks={top} from="Your top songs" numbered /></Section>
    </> : <Empty><p>Nothing played in this period. A song counts once you’ve heard 30 seconds of it.</p></Empty>}
  </>;
}
export function SettingsPage() {
  const s = useLibrary((x) => x.settings), event = useInstall((x) => x.event);
  const [key, setKey] = useState(s.youtubeKey);
  const eq = (p: Parameters<typeof lib.setting>[0]) => { lib.setting(p); applyEq(); };
  return <div className="settings">
    <Head title="Settings" />
    <Section title="Install">
      {isInstalled() ? <p>Undertone is installed on this device.</p> : event ? <button className="btn solid" onClick={() => void event.prompt()}>Install app</button>
        : <p>{isIos() ? "In Safari, tap Share, then Add to Home Screen." : "Open your browser’s menu and choose Install app or Add to Home screen."}</p>}
    </Section>
    <Section title="Playback">
      <OfflineSwitch />
      <label className="opt"><span>Autoplay<small>Keep going with similar songs when a list ends</small></span><input type="checkbox" checked={s.autoplay} onChange={(e) => lib.setting({ autoplay: e.target.checked })} /></label>
      <label className="opt"><span>Crossfade<small>{s.crossfade ? `${s.crossfade} seconds` : "Off"}</small></span><input type="range" min={0} max={12} value={s.crossfade} style={{ "--p": `${(s.crossfade / 12) * 100}%` } as React.CSSProperties} onChange={(e) => lib.setting({ crossfade: +e.target.value })} /></label>
      <label className="opt"><span>Equaliser<small>{isIos() ? "On iPhone and iPad this can stop music when the screen locks" : "Doesn’t apply to YouTube"}</small></span><input type="checkbox" checked={s.eqOn} onChange={(e) => eq({ eqOn: e.target.checked })} /></label>
      {s.eqOn && <><div className="chips" role="group" aria-label="Presets">{([["Flat", [0, 0, 0, 0, 0]], ["Bass", [7, 4, 0, 0, 0]], ["Vocal", [-2, 0, 4, 3, 0]], ["Treble", [0, 0, 0, 4, 6]]] as [string, number[]][]).map(([n, v]) => <button key={n} aria-pressed={v.join() === s.eq.join()} onClick={() => eq({ eq: v })}>{n}</button>)}</div>
        {BANDS.map((b, i) => <label className="opt" key={b}><span>{b < 1000 ? `${b} Hz` : `${b / 1000} kHz`}<small>{s.eq[i]} dB</small></span><input type="range" min={-12} max={12} value={s.eq[i]} style={{ "--p": `${((s.eq[i] + 12) / 24) * 100}%` } as React.CSSProperties} onChange={(e) => eq({ eq: s.eq.with(i, +e.target.value) })} /></label>)}</>}
    </Section>
    <Section title="YouTube search">
      <p>Optional. Used when this site’s own YouTube search isn’t set up or has reached its daily limit. In Google Cloud Console, create a project, enable <b>YouTube Data API v3</b>, and make an API key. The free limit is about 100 searches a day. Restrict the key to this site’s address.</p>
      <form className="inline" onSubmit={(e) => { e.preventDefault(); lib.setting({ youtubeKey: key.trim() }); toast(key.trim() ? "Key saved on this device" : "Key removed"); }}>
        <input type="password" autoComplete="off" aria-label="YouTube API key" placeholder="API key" value={key} onChange={(e) => setKey(e.target.value)} /><button className="btn">Save key</button></form>
    </Section>
    <Section title="Appearance"><Tabs label="Theme" value={s.theme} onChange={(theme) => lib.setting({ theme: theme as "dark" | "light" })} items={[["dark", "Dark"], ["light", "Light"]]} /></Section>
    <Section title="Backup">
      <p>Your library lives on this device. Save a backup to move it to another one. Audio files aren’t included.</p>
      <div className="actions"><button className="btn" onClick={() => downloadText("undertone-backup.json", lib.exportBackup())}>Save backup</button>
        <FilePick label="Restore backup" accept="application/json,.json" onPick={async ([f]) => { if (f) try { lib.importBackup(await f.text()); toast("Backup restored"); } catch (e) { toast(errorText(e)); } }} /></div>
    </Section>
    <Section title="Keyboard"><p>Space plays or pauses. Left and right arrows seek, and with Shift they change song. L likes, S shuffles, R repeats, M mutes, / opens search.</p></Section>
    <p className="muted">Independent music from <a href="https://audius.co">Audius</a>. Song details and covers from <a href="https://music.apple.com">Apple Music</a>. YouTube videos play in YouTube’s own player under its <a href="https://www.youtube.com/t/terms">terms</a>.</p>
  </div>;
}
export const NotFound = () => <><Head title="Page not found" /><Link className="btn solid" to="/">Go home</Link></>;
