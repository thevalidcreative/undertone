import { ChevronDown, Ellipsis, ListMusic, LoaderCircle, Moon, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume2, VolumeX } from "lucide-react";
import { useEffect, useState } from "react";
import { playsOffline, useOfflineMode } from "../lib/library.ts";
import { player, useCurrent, usePlayer } from "../lib/player.ts";
import { time } from "../lib/stats.ts";
import { openAdd, openMenu, useSheet } from "./dialogs.tsx";
import { ArtistName, Cover, Like } from "./parts.tsx";

const PlayIcon = () => {
  const playing = usePlayer((s) => s.playing), loading = usePlayer((s) => s.loading);
  return playing && loading ? <LoaderCircle className="spin" /> : playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />;
};
function Seek() {
  const position = usePlayer((s) => s.position), duration = usePlayer((s) => s.duration);
  const [drag, setDrag] = useState<number | null>(null);
  const v = drag ?? position;
  const commit = () => { if (drag !== null) { player.seek(drag); setDrag(null); } };
  return <div className="seek">
    <input type="range" aria-label="Position in song" aria-valuetext={`${time(v)} of ${time(duration)}`} min={0} max={duration || 1} step={1} value={Math.min(v, duration || 1)} style={{ "--p": `${duration ? (v / duration) * 100 : 0}%` } as React.CSSProperties}
      onChange={(e) => setDrag(+e.target.value)} onPointerUp={commit} onKeyUp={commit} onBlur={commit} />
    <div><span>{time(v)}</span><span>{time(duration)}</span></div>
  </div>;
}
/** Now playing. A column on wide screens, a full-screen sheet on phones. */
export function Deck({ wide }: { wide: boolean }) {
  const t = useCurrent();
  const open = useSheet((s) => s.open);
  const { shuffle, repeat, volume, muted, rate, from, sleepAt, sleepAfterSong, playing } = usePlayer();
  useEffect(() => {
    if (wide || !open) return;
    const f = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("dialog[open]") && useSheet.setState({ open: false });
    addEventListener("keydown", f); return () => removeEventListener("keydown", f);
  }, [open, wide]);
  return (
    <aside className={`deck ${open ? "open" : ""}`} aria-label="Now playing" inert={!wide && !open}>
      <div className="deck-top">
        <button className="icon down" aria-label="Close player" onClick={() => useSheet.setState({ open: false })}><ChevronDown /></button>
        <span>{t ? from || "Now playing" : "Nothing playing"}</span>
        {t && <button className="icon" aria-label="More for this song" onClick={() => openMenu(t)}><Ellipsis /></button>}
      </div>
      <div className={`stage ${playing ? "live" : ""}`}><Cover src={t?.artBig ?? t?.art} /></div>
      {t ? <>
        <div className="deck-title"><div><h2>{t.title}</h2><p onClick={() => useSheet.setState({ open: false })}><ArtistName track={t} /></p></div><Like track={t} /></div>
        <Seek />
        <div className="controls">
          <button className={`icon ${shuffle ? "on" : ""}`} aria-pressed={shuffle} aria-label="Shuffle" onClick={player.shuffle}><Shuffle /></button>
          <button className="icon big" aria-label="Previous song" onClick={player.prev}><SkipBack fill="currentColor" /></button>
          <button className="play" aria-label={playing ? "Pause" : "Play"} onClick={player.toggle}><PlayIcon /></button>
          <button className="icon big" aria-label="Next song" onClick={player.next}><SkipForward fill="currentColor" /></button>
          <button className={`icon ${repeat !== "off" ? "on" : ""}`} aria-label={`Repeat: ${repeat === "one" ? "this song" : repeat}`} onClick={player.repeat}>{repeat === "one" ? <Repeat1 /> : <Repeat />}</button>
        </div>
        <div className="extras">
          <button className="icon" aria-label={muted ? "Unmute" : "Mute"} onClick={player.mute}>{muted || !volume ? <VolumeX /> : <Volume2 />}</button>
          <input type="range" aria-label="Volume" min={0} max={1} step={0.01} value={muted ? 0 : volume} style={{ "--p": `${(muted ? 0 : volume) * 100}%` } as React.CSSProperties} onChange={(e) => player.volume(+e.target.value)} />
          <select aria-label="Speed" value={rate} onChange={(e) => player.rate(+e.target.value)}>{[0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => <option key={r} value={r}>{r}×</option>)}</select>
          <label className={`sleep icon ${sleepAt || sleepAfterSong ? "on" : ""}`}><Moon />
            <select aria-label="Sleep timer" value={sleepAfterSong ? "song" : sleepAt ? "set" : ""} onChange={(e) => player.sleep(e.target.value === "" ? null : e.target.value === "song" ? "song" : +e.target.value)}>
              <option value="">Sleep timer off</option>{sleepAt && <option value="set" disabled>Timer running</option>}<option value="song">End of this song</option>
              {[15, 30, 45, 60, 90].map((m) => <option key={m} value={m}>{m} minutes</option>)}
            </select></label>
        </div>
        <UpNext />
      </> : <p className="note">Pick a song and it will show up here.</p>}
    </aside>
  );
}
function UpNext() {
  const queue = usePlayer((s) => s.queue), index = usePlayer((s) => s.index);
  const [drag, setDrag] = useState<number | null>(null);
  const only = useOfflineMode();
  const next = queue.map((e, i) => ({ e, i })).slice(index + 1).filter(({ e }) => !only || playsOffline(e.track)).slice(0, 100);
  return <div className="upnext">
    <div className="sec"><h3>Up next</h3><span>
      <button className="icon" aria-label="Save queue as a playlist" onClick={() => openAdd(queue.map((e) => e.track))}><ListMusic /></button>
      {next.length > 0 && <button className="link" onClick={player.clearUpcoming}>Clear</button>}</span></div>
    {next.length ? <ol>{next.map(({ e, i }) => { return (
      <li key={e.key} draggable onDragStart={() => setDrag(i)} onDragOver={(x) => drag !== null && x.preventDefault()} onDrop={() => { if (drag !== null) player.move(drag, i); setDrag(null); }}>
        <button className="q" onClick={() => player.jump(i)}><Cover src={e.track.art} /><span><strong>{e.track.title}</strong><small>{e.track.artist}</small></span></button>
        <button className="icon" aria-label={`More for ${e.track.title}`} onClick={() => openMenu(e.track, { at: i, length: queue.length, queue: true })}><Ellipsis /></button>
      </li>); })}</ol> : <p className="muted">Nothing queued. Similar songs play next if autoplay is on.</p>}
  </div>;
}
export function Mini() {
  const t = useCurrent();
  const p = usePlayer((s) => (s.duration ? (s.position / s.duration) * 100 : 0));
  const playing = usePlayer((s) => s.playing);
  if (!t) return null;
  return <div className="mini" style={{ "--p": `${p}%` } as React.CSSProperties}>
    <button className="q" aria-label={`Open player: ${t.title} by ${t.artist}`} onClick={() => useSheet.setState({ open: true })}><Cover src={t.art} /><span><strong>{t.title}</strong><small>{t.artist}</small></span></button>
    <button className="icon big" aria-label={playing ? "Pause" : "Play"} onClick={player.toggle}><PlayIcon /></button>
    <button className="icon big" aria-label="Next song" onClick={player.next}><SkipForward fill="currentColor" /></button>
  </div>;
}
