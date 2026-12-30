import { AudioLines, ChartNoAxesColumn, Church, Heart, History, House, Library as LibIcon, Plus, Search as SearchIcon, Settings as Cog, Upload, WifiOff } from "lucide-react";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { NavLink, Route, Routes, useLocation, useNavigate } from "react-router";
import { lib, useLibrary, useOfflineMode } from "./lib/library.ts";
import { current, player, useCurrent, usePlayer } from "./lib/player.ts";
import { useToast } from "./lib/toast.ts";
import { Deck, Mini } from "./ui/deck.tsx";
import { Dialogs, openPlaylist, useSheet } from "./ui/dialogs.tsx";
import { ArtistPage, CollectionPage, GenrePage, GospelPage, Home, Search, Shared } from "./pages/browse.tsx";
import { HistoryPage, LibraryPage, Liked, NotFound, Offline, OfflineOnly, PlaylistPage, SettingsPage, Stats, Uploads } from "./pages/library.tsx";

const wideQuery = matchMedia("(min-width: 1080px)");
const useWide = () => useSyncExternalStore((f) => { wideQuery.addEventListener("change", f); return () => wideQuery.removeEventListener("change", f); }, () => wideQuery.matches);
const useOnline = () => useSyncExternalStore((f) => { addEventListener("online", f); addEventListener("offline", f); return () => { removeEventListener("online", f); removeEventListener("offline", f); }; }, () => navigator.onLine);

export function App() {
  const only = useOfflineMode();
  const wide = useWide(), online = useOnline();
  const theme = useLibrary((s) => s.settings.theme), playlists = useLibrary((s) => s.playlists);
  const t = useCurrent(), playing = usePlayer((s) => s.playing), sheet = useSheet((s) => s.open);
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  const nav = useNavigate();
  useEffect(() => { main.current?.scrollTo(0, 0); }, [pathname]);
  useEffect(() => { document.documentElement.dataset.theme = theme; document.querySelector("meta[name=theme-color]")?.setAttribute("content", theme === "dark" ? "#1b1026" : "#f6effb"); }, [theme]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select")) return;
      const k = e.key.toLowerCase();
      if (k === " " && !el.closest("button, a")) player.toggle();
      else if (k === "/") nav("/search");
      else if (k === "arrowright") e.shiftKey ? player.next() : player.seek(usePlayer.getState().position + 5);
      else if (k === "arrowleft") e.shiftKey ? player.prev() : player.seek(usePlayer.getState().position - 5);
      else if (k === "m") player.mute(); else if (k === "s") player.shuffle(); else if (k === "r") player.repeat();
      else if (k === "l" && current()) lib.like(current()!); else return;
      e.preventDefault();
    };
    addEventListener("keydown", f); return () => removeEventListener("keydown", f);
  }, [nav]);
  const video = t?.source === "youtube";
  return (
    <div className={`app ${t ? "has-song" : ""} ${video ? "has-video" : ""} ${sheet ? "sheet-open" : ""}`}>
      <nav className="rail" aria-label="Main">
        <NavLink to="/" className="brand"><AudioLines aria-hidden />Undertone</NavLink>
        <NavLink to="/" end><House />Home</NavLink><NavLink to="/search"><SearchIcon />Search</NavLink><NavLink to="/gospel"><Church />Gospel</NavLink><NavLink to="/library"><LibIcon />Library</NavLink>
        <hr />
        <NavLink to="/liked"><Heart />Liked songs</NavLink><NavLink to="/uploads"><Upload />Your files</NavLink><NavLink to="/offline"><WifiOff />Saved offline</NavLink>
        <NavLink to="/history"><History />History</NavLink><NavLink to="/stats"><ChartNoAxesColumn />Your listening</NavLink><NavLink to="/settings"><Cog />Settings</NavLink>
        <div className="sec"><h2>Playlists</h2><button className="icon" aria-label="New playlist" onClick={() => openPlaylist()}><Plus /></button></div>
        {playlists.map((p) => <NavLink key={p.id} to={`/playlist/${p.id}`} className="pl">{p.name}</NavLink>)}
      </nav>
      <main ref={main} tabIndex={-1}>
        {only ? <p className="offline">Offline mode is on. <button className="link" onClick={() => lib.setting({ offlineMode: false })}>Turn off</button></p>
          : !online && <p className="offline">You’re offline. Your files and offline songs still play. <button className="link" onClick={() => lib.setting({ offlineMode: true })}>Show only those</button></p>}
        <Routes>
          <Route path="/" element={only ? <OfflineOnly /> : <Home />} /><Route path="/search" element={only ? <OfflineOnly search /> : <Search />} /><Route path="/genre/:name" element={only ? <OfflineOnly /> : <GenrePage />} />
          <Route path="/gospel" element={only ? <OfflineOnly /> : <GospelPage />} /><Route path="/artist/:id" element={only ? <OfflineOnly /> : <ArtistPage />} /><Route path="/set/:id" element={only ? <OfflineOnly /> : <CollectionPage />} /><Route path="/shared" element={only ? <OfflineOnly /> : <Shared />} />
          <Route path="/library" element={<LibraryPage />} /><Route path="/liked" element={<Liked />} /><Route path="/uploads" element={<Uploads />} />
          <Route path="/offline" element={<Offline />} /><Route path="/history" element={<HistoryPage />} /><Route path="/stats" element={<Stats />} />
          <Route path="/playlist/:id" element={<PlaylistPage />} /><Route path="/settings" element={<SettingsPage />} /><Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Deck wide={wide} />
      <div id="yt-slot" aria-hidden={!video} />
      <div className="dock">
        <Mini />
        <nav className="tabs" aria-label="Main"><NavLink to="/" end><House />Home</NavLink><NavLink to="/search"><SearchIcon />Search</NavLink><NavLink to="/library"><LibIcon />Library</NavLink><NavLink to="/settings"><Cog />Settings</NavLink></nav>
      </div>
      <Dialogs /><Toast />
      <span className="sr" aria-live="polite">{t && playing ? `Playing ${t.title} by ${t.artist}` : ""}</span>
    </div>
  );
}
function Toast() {
  const toast = useToast((s) => s.toast);
  return <div className="toast" role="status">{toast && <div>{toast.text}{toast.action && <button className="link" onClick={toast.action.run}>{toast.action.label}</button>}</div>}</div>;
}
