import { Heart, ListPlus, Search as SearchIcon, Share2, UserCheck, UserPlus } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import * as api from "../lib/audius.ts";
import { channel, CHANNELS } from "../lib/channels.ts";
import { blend, findGospel, siteSearch, useGospel, videoId, videoTrack, type ChannelSongs } from "../lib/gospel.ts";
import { lib, useLibrary } from "../lib/library.ts";
import { player } from "../lib/player.ts";
import { rank, score, terms } from "../lib/rank.ts";
import { recent, stats } from "../lib/stats.ts";
import { shareTracks } from "../lib/actions.ts";
import { toast } from "../lib/toast.ts";
import type { Track } from "../lib/types.ts";
import { searchYouTube } from "../lib/youtube.ts";
import { ArtistCard, CollectionCard, Cover, Head, Load, PlayButtons, Section, Shelf, TrackCard, TrackList, useAsync } from "../ui/parts.tsx";
import { openAdd } from "../ui/dialogs.tsx";

const greeting = () => { const h = new Date().getHours(); return h < 5 ? "Up late?" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"; };
export function Home() {
  const history = useLibrary((s) => s.history);
  const again = recent(history, 12);
  const top = stats(history).genres.slice(0, 4).map((g) => g.item).filter((g) => api.GENRES.includes(g));
  const mixes = top.length ? top : ["Electronic", "Hip-Hop/Rap", "R&B/Soul", "Lo-Fi"];
  const gospel = useGospel();
  const hot = useAsync(() => api.trending(), []), fresh = useAsync(api.underground, []), lists = useAsync(api.trendingPlaylists, []);
  return <>
    <Head title={greeting()} />
    <Section title={top.length ? "Mixes from what you play" : "Start with a mix"}>
      <ul className="mixes">{mixes.map((g) => <li key={g}><button style={{ "--h": hue(g) } as React.CSSProperties} onClick={() => mix(g)}>{g}<small>mix</small></button></li>)}</ul>
    </Section>
    {again.length > 0 && <Section title="Play again" more={<Link to="/history">History</Link>}><Shelf>{again.map((t, i) => <TrackCard key={t.id} tracks={again} i={i} from="Play again" />)}</Shelf></Section>}
    <Section title="African gospel" more={<Link to="/gospel">See all</Link>}><Load state={gospel}>{(d) => <Shelf>{d.slice(0, 16).map((c) => <ChannelCard key={c.id} c={c} />)}</Shelf>}</Load></Section>
    <Section title="Trending this week"><Load state={hot} empty="Nothing is trending right now.">{(d) => <TrackList tracks={d.slice(0, 10)} from="Trending" numbered />}</Load></Section>
    <Section title="Popular playlists"><Load state={lists} empty="No playlists right now.">{(d) => <Shelf>{d.slice(0, 16).map((c) => <CollectionCard key={c.id} c={c} />)}</Shelf>}</Load></Section>
    <Section title="From smaller artists"><Load state={fresh} empty="Nothing here right now.">{(d) => <Shelf>{d.slice(0, 20).map((t, i) => <TrackCard key={t.id} tracks={d} i={i} from="Smaller artists" />)}</Shelf>}</Load></Section>
  </>;
}
const hue = (g: string) => (api.GENRES.indexOf(g) * 47 + 10) % 360;
async function mix(genre: string) {
  try {
    const [a, b] = await Promise.all([api.trending(genre, "week", 40), api.trending(genre, "month", 60)]);
    const liked = useLibrary.getState().liked.filter((t) => t.genre === genre);
    const all = [...new Map([...liked, ...a, ...b].map((t) => [t.id, t])).values()];
    if (all.length) player.play(all, undefined, `${genre} mix`, true); else toast("No songs found for this mix.");
  } catch { toast("The mix couldn’t load. Try again."); }
}
export function GenrePage() {
  const { name = "" } = useParams();
  const [time, setTime] = useState("week");
  const s = useAsync(() => api.trending(name, time, 100), [name, time]);
  return <>
    <Head title={name}><PlayButtons tracks={s.data ?? []} from={name} /></Head>
    <Tabs label="Period" value={time} onChange={setTime} items={[["week", "This week"], ["month", "This month"], ["allTime", "All time"]]} />
    <Load state={s} empty="No songs in this genre yet.">{(d) => <TrackList tracks={d} from={name} numbered />}</Load>
  </>;
}
export function Tabs({ label, value, onChange, items }: { label: string; value: string; onChange: (v: string) => void; items: [string, string][] }) {
  return <div className="chips" role="group" aria-label={label}>{items.map(([v, l]) => <button key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>)}</div>;
}
export function Search() {
  const [sp, setSp] = useSearchParams();
  const q = sp.get("q") ?? "", tab = sp.get("in") ?? "songs";
  const [text, setText] = useState(q);
  const searches = useLibrary((s) => s.searches);
  const go = (v: string, t = tab, entered = false) => setSp(v ? { q: v, in: t, ...(entered && { go: "1" }) } : {}, { replace: true });
  useEffect(() => setText(q), [q]);
  useEffect(() => { if (text.trim() === q) return; const h = setTimeout(() => go(text.trim()), 350); return () => clearTimeout(h); }, [text, tab]);
  useEffect(() => { document.title = "Search | Undertone"; }, []);
  return <>
    <form className="searchbar" role="search" onSubmit={(e) => { e.preventDefault(); const v = text.trim(); go(v, tab, true); if (v) lib.searched(v); (document.activeElement as HTMLElement)?.blur(); }}>
      <SearchIcon aria-hidden /><input type="search" autoFocus aria-label="Search songs, artists and playlists, or paste a YouTube link" placeholder="Song, artist or words you remember" value={text} onChange={(e) => setText(e.target.value)} />
    </form>
    {q ? <>
      <Tabs label="Search in" value={tab} onChange={(t) => go(text.trim() || q, t)} items={[["songs", "Songs"], ["artists", "Artists"], ["sets", "Albums and playlists"]]} />
      <Results key={tab} q={q} tab={tab} />
    </> : <>
      {searches.length > 0 && <Section title="Recent searches" more={<button className="link" onClick={lib.clearSearches}>Clear</button>}><div className="chips">{searches.map((s) => <button key={s} onClick={() => go(s, tab, true)}>{s}</button>)}</div></Section>}
      <Section title="Browse by genre"><ul className="genres"><li><Link to="/gospel" style={{ "--h": 262 } as React.CSSProperties}>African gospel</Link></li>{api.GENRES.map((g) => <li key={g}><Link to={`/genre/${encodeURIComponent(g)}`} style={{ "--h": hue(g) } as React.CSSProperties}>{g}</Link></li>)}</ul></Section>
    </>}
  </>;
}
function Results({ q, tab }: { q: string; tab: string }) {
  const dq = useDeferredValue(q);
  if (tab === "artists") return <Artists q={dq} />;
  if (tab === "sets") return <Sets q={dq} />;
  return <Songs q={dq} />;
}
function Pasted({ id }: { id: string }) {
  return <Section title="From your link"><Load state={useAsync(() => videoTrack(id).then((t) => [t]), [id])}>{(d) => <TrackList tracks={d} from="YouTube link" />}</Load></Section>;
}
function Songs({ q }: { q: string }) {
  const link = videoId(q);
  return link ? <Pasted id={link} /> : <Found q={q} />;
}
const NOTHING: Track[] = [];
/** One ranked list from your files, African gospel, Audius and YouTube. */
function Found({ q }: { q: string }) {
  const [sp] = useSearchParams();
  const entered = sp.get("go") === "1", ownKey = useLibrary((x) => x.settings.youtubeKey);
  const library = useLibrary();
  const gospel = useGospel(), found = useMemo(() => findGospel(gospel.data, q), [gospel.data, q]);
  const audius = useAsync(() => api.searchTracks(terms(q).join(" ")), [q]);
  const mine = useMemo(() => [...library.uploads, ...library.liked, ...library.playlists.flatMap((p) => p.tracks)], [library.uploads, library.liked, library.playlists]);
  const near = useMemo(() => rank(q, [...mine, ...found.songs, ...(audius.data ?? NOTHING)]), [q, mine, found, audius.data]);
  // Search all of YouTube on Enter, or after a pause when nothing here fits well. Each search uses up daily quota.
  const sure = (near[0]?.s ?? 0) >= 0.98 || found.artists.length > 0;
  const [paused, setPaused] = useState("");
  useEffect(() => { const h = setTimeout(() => setPaused(q), 1300); return () => clearTimeout(h); }, [q]);
  const full = entered || (paused === q && !audius.loading && !gospel.loading && !sure && q.length > 3);
  const site = useAsync(async () => {
    const r = await siteSearch(q, full);
    if (full && (!r.keyed || r.failed) && ownKey) return { ...r, videos: await searchYouTube(q, ownKey), keyed: true, failed: false };
    return r;
  }, [q, full, ownKey]);
  // YouTube already matched these, on more than the title, so keep the ones our title check would drop.
  const tube = site.data?.videos ?? NOTHING;
  const best = [...near, ...tube.map((track, i) => ({ track, s: Math.max(score(q, track.title, track.artist), 0.8 - i * 0.02) }))].sort((x, y) => y.s - x.s);
  const list = [...new Map(best.map((x) => [x.track.id, x.track])).values()].slice(0, 60);
  const lines = (site.data?.lines ?? NOTHING).filter((t) => !list.slice(0, 5).some((x) => x.id === t.id));
  const busy = audius.loading || gospel.loading || site.loading;
  const from = `Search: ${q}`;
  return <>
    {found.artists.length > 0 && <Section title="Artists"><Shelf>{found.artists.slice(0, 8).map((c) => <ChannelCard key={c.id} c={c} />)}</Shelf></Section>}
    {!busy && site.data && !site.data.keyed && !sure && <YouTubeHelp q={q} />}
    {lines.length > 0 && list.length === 0 && <Section title="Matches the words"><TrackList tracks={lines} from={from} /></Section>}
    {list.length > 0 && <Section title="Songs"><TrackList tracks={list} from={from} /></Section>}
    {lines.length > 0 && list.length > 0 && <Section title="Matches the words"><TrackList tracks={lines} from={from} /></Section>}
    {!list.length && !lines.length && (busy ? <div className="skeleton" role="status" aria-label="Searching">{[...Array(5)].map((_, i) => <i key={i} />)}</div> : <p className="note">No songs match “{q}”.</p>)}
    {site.data?.failed && !ownKey && <p className="note">YouTube search isn’t answering, or it has reached today’s limit. Everything else still works.</p>}
    {site.data?.keyed && !full && <p><Link className="btn" to={`/search?${new URLSearchParams({ q, in: "songs", go: "1" })}`} replace>Search all of YouTube</Link></p>}
  </>;
}
const YouTubeHelp = ({ q }: { q: string }) => <div className="note"><p>No exact match for “{q}”. If it’s on YouTube, copy its link and paste it in the search box above.</p>
  <div className="actions"><a className="btn" target="_blank" rel="noreferrer" href={`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`}>Open YouTube</a><Link className="btn" to="/settings">Add a YouTube key</Link></div></div>;
const Artists = ({ q }: { q: string }) => <Load state={useAsync(() => api.searchArtists(q), [q])} empty="No artists match.">{(d) => <ul className="cards">{d.map((a) => <ArtistCard key={a.id} a={a} />)}</ul>}</Load>;
const Sets = ({ q }: { q: string }) => <Load state={useAsync(() => api.searchCollections(q), [q])} empty="No albums or playlists match.">{(d) => <ul className="cards">{d.map((c) => <CollectionCard key={c.id} c={c} />)}</ul>}</Load>;
const ChannelCard = ({ c }: { c: ChannelSongs }) => <ArtistCard a={{ id: c.id, name: c.name, art: c.art }} />;
export function GospelPage() {
  const s = useGospel();
  const [country, setCountry] = useState("All");
  const shown = s.data.filter((c) => country === "All" || c.country === country);
  const popular = blend(shown.map((c) => c.popular.slice(0, 6)));
  const fresh = blend(shown.map((c) => c.latest.slice(0, 3)));
  return <>
    <Head title="African gospel" sub="Worship and praise from artists’ official YouTube channels"><PlayButtons tracks={popular} from="African gospel" /></Head>
    <Tabs label="Country" value={country} onChange={setCountry} items={["All", ...new Set(CHANNELS.map((c) => c.country))].map((x) => [x, x])} />
    <Load state={s}>{() => <>
      <Section title="Artists"><ul className="cards">{shown.map((c) => <ChannelCard key={c.id} c={c} />)}</ul></Section>
      <Section title="New songs"><TrackList tracks={fresh.slice(0, 20)} from="New African gospel" /></Section>
      <Section title="Popular songs"><TrackList tracks={popular.slice(0, 60)} from="African gospel" /></Section>
    </>}</Load>
  </>;
}
function ChannelPage({ id }: { id: string }) {
  const s = useGospel();
  const [tab, setTab] = useState("popular");
  const info = channel(id)!, c = s.data.find((x) => x.id === id);
  const on = useLibrary((x) => x.artists.some((a) => a.id === id));
  const list = (tab === "popular" ? c?.popular : c?.latest) ?? [];
  return <>
    <Head round title={info.name} art={<Cover src={c?.art} />} sub={`${info.label ? "Label" : "Gospel"}, ${info.country}`}>
      <PlayButtons tracks={list} from={info.name}><button className="btn" aria-pressed={on} onClick={() => lib.follow({ id, name: info.name, art: c?.art })}>{on ? <UserCheck /> : <UserPlus />}{on ? "Following" : "Follow"}</button></PlayButtons>
    </Head>
    <Tabs label="Order" value={tab} onChange={setTab} items={[["popular", "Popular"], ["latest", "Newest"]]} />
    <Load state={{ ...s, data: list }} empty="No songs from this channel right now.">{(d) => <TrackList tracks={d} from={info.name} numbered />}</Load>
    <p><Link className="btn" to={`/search?q=${encodeURIComponent(info.name)}&in=songs&go=1`}>Search for more by {info.name}</Link></p>
  </>;
}
export function ArtistPage() {
  const { id = "" } = useParams();
  return channel(id) ? <ChannelPage key={id} id={id} /> : <AudiusArtist key={id} id={id} />;
}
function AudiusArtist({ id }: { id: string }) {
  const a = useAsync(() => api.artist(id), [id]), songs = useAsync(() => api.artistTracks(id), [id]), albums = useAsync(() => api.artistAlbums(id), [id]), like = useAsync(() => api.relatedArtists(id), [id]);
  const on = useLibrary((s) => s.artists.some((x) => x.id === id));
  return <Load state={a}>{(x) => <>
    <Head round title={x.name} art={<Cover src={x.art} />} sub={x.followers !== undefined && `${x.followers.toLocaleString()} followers on Audius`}>
      <PlayButtons tracks={songs.data ?? []} from={x.name}><button className="btn" aria-pressed={on} onClick={() => lib.follow(x)}>{on ? <UserCheck /> : <UserPlus />}{on ? "Following" : "Follow"}</button></PlayButtons>
    </Head>
    <Section title="Popular"><Load state={songs} empty="This artist has no songs you can stream.">{(d) => <TrackList tracks={d} from={x.name} numbered />}</Load></Section>
    {!!albums.data?.length && <Section title="Albums"><Shelf>{albums.data.map((c) => <CollectionCard key={c.id} c={c} />)}</Shelf></Section>}
    {!!like.data?.length && <Section title="Similar artists"><Shelf>{like.data.map((r) => <ArtistCard key={r.id} a={r} />)}</Shelf></Section>}
    {x.bio && <Section title="About"><p className="bio">{x.bio}</p></Section>}
  </>}</Load>;
}
export function CollectionPage() {
  const { id = "" } = useParams();
  const c = useAsync(() => api.collection(id), [id]), songs = useAsync(() => api.collectionTracks(id), [id]);
  const on = useLibrary((s) => s.collections.some((x) => x.id === id));
  return <Load state={c}>{(x) => <>
    <Head title={x.name} art={<Cover src={x.art} />} sub={<>{x.isAlbum ? "Album" : "Playlist"} by {x.byId ? <Link to={`/artist/${x.byId}`}>{x.by}</Link> : x.by}</>}>
      <PlayButtons tracks={songs.data ?? []} from={x.name}>
        <button className="btn" aria-pressed={on} onClick={() => lib.saveCollection(x)}><Heart fill={on ? "currentColor" : "none"} />{on ? "Saved" : "Save"}</button>
        <button className="icon" aria-label="Add all to a playlist" onClick={() => songs.data && openAdd(songs.data)}><ListPlus /></button>
        <button className="icon" aria-label="Share" onClick={() => songs.data && void shareTracks(x.name, songs.data)}><Share2 /></button>
      </PlayButtons>
    </Head>
    <Load state={songs} empty="There are no songs here you can stream.">{(d) => <TrackList tracks={d} from={x.name} numbered />}</Load>
  </>}</Load>;
}
export function Shared() {
  const [sp] = useSearchParams();
  const name = (sp.get("n") || "Shared songs").slice(0, 100), ids = (sp.get("t") ?? "").split(".").filter((x) => /^[A-Za-z0-9]{1,20}$/.test(x)).slice(0, 200);
  const s = useAsync(() => api.tracksByIds(ids), [ids.join()]);
  return <>
    <Head title={name} sub="Shared with you"><PlayButtons tracks={s.data ?? []} from={name}><button className="btn" disabled={!s.data?.length} onClick={() => { lib.createPlaylist(name, s.data); toast("Saved to your playlists"); }}>Save as playlist</button></PlayButtons></Head>
    <Load state={s} empty="These songs are no longer available.">{(d) => <TrackList tracks={d} from={name} />}</Load>
  </>;
}
