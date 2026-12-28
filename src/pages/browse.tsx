import { Heart, ListPlus, Search as SearchIcon, Share2, UserCheck, UserPlus } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import * as api from "../lib/audius.ts";
import { albumCatalog, artistCatalog, artistsIn, dress, searchAlbums, searchSongs } from "../lib/catalog.ts";
import { african, CATALOG_ARTISTS, channel, CHANNELS } from "../lib/channels.ts";
import { addCovers, blend, fillCovers, findGospel, loadGospel, siteSearch, useGospel, videoId, videoTrack, type ChannelSongs } from "../lib/gospel.ts";
import { lib, useLibrary } from "../lib/library.ts";
import { bare, pickVideo, sameSong } from "../lib/match.ts";
import { player } from "../lib/player.ts";
import { plain, rank, score, terms } from "../lib/rank.ts";
import { recent, stats } from "../lib/stats.ts";
import { shareTracks } from "../lib/actions.ts";
import { toast } from "../lib/toast.ts";
import { rawId, type Track } from "../lib/types.ts";
import { searchYouTube } from "../lib/youtube.ts";
import { ArtistCard, CollectionCard, Cover, Head, Load, PlayButtons, Section, Shelf, TrackCard, TrackList, useAsync } from "../ui/parts.tsx";
import { openAdd } from "../ui/dialogs.tsx";

const greeting = () => { const h = new Date().getHours(); return h < 5 ? "Up late?" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"; };
export function Home() {
  const history = useLibrary((s) => s.history);
  const again = recent(history, 12);
  const top = stats(history).genres.slice(0, 4).map((g) => g.item).filter((g) => api.GENRES.includes(g));
  const mixes = top.length ? top : ["Electronic", "Hip-Hop/Rap", "R&B/Soul", "Lo-Fi"];
  const gospel = useGospel(), newest = blend(gospel.data.map((c) => c.latest.slice(0, 1))).slice(0, 30);
  useEffect(() => { const d = gospel.data; fillCovers([...d.filter(african).slice(0, 10), ...d.filter((c) => !african(c)).slice(0, 10)]); }, [gospel.loading]);
  const hot = useAsync(() => api.trending(), []), fresh = useAsync(api.underground, []), lists = useAsync(api.trendingPlaylists, []);
  return <>
    <Head title={greeting()} />
    <Section title={top.length ? "Mixes from what you play" : "Start with a mix"}>
      <ul className="mixes">{mixes.map((g) => <li key={g}><button style={{ "--h": hue(g) } as React.CSSProperties} onClick={() => mix(g)}>{g}<small>mix</small></button></li>)}</ul>
    </Section>
    {again.length > 0 && <Section title="Play again" more={<Link to="/history">History</Link>}><Shelf>{again.map((t, i) => <TrackCard key={t.id} tracks={again} i={i} from="Play again" />)}</Shelf></Section>}
    <Section title="African gospel" more={<Link to="/gospel">See all</Link>}><Load state={gospel}>{(d) => <Shelf>{d.filter(african).slice(0, 16).map((c) => <ChannelCard key={c.id} c={c} />)}</Shelf>}</Load></Section>
    <Section title="American gospel and worship" more={<Link to="/gospel?from=United+States">See all</Link>}><Load state={gospel}>{(d) => <Shelf>{CATALOG_ARTISTS.map((a) => <ArtistCard key={a.id} a={a} />)}{d.filter((c) => !african(c)).slice(0, 24).map((c) => <ChannelCard key={c.id} c={c} />)}</Shelf>}</Load></Section>
    {gospel.data.length > 0 && <Section title="New gospel songs"><Shelf>{newest.map((t, i) => <TrackCard key={t.id} tracks={newest} i={i} from="New gospel songs" />)}</Shelf></Section>}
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
      <Section title="Browse by genre"><ul className="genres"><li><Link to="/gospel" style={{ "--h": 262 } as React.CSSProperties}>Gospel</Link></li>{api.GENRES.map((g) => <li key={g}><Link to={`/genre/${encodeURIComponent(g)}`} style={{ "--h": hue(g) } as React.CSSProperties}>{g}</Link></li>)}</ul></Section>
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
/** Waits for a pause in typing. */
function useSettled(v: string, ms: number) {
  const [x, set] = useState(v);
  useEffect(() => { const h = setTimeout(() => set(v), ms); return () => clearTimeout(h); }, [v, ms]);
  return x;
}
/** One ranked list: catalogue songs with their covers, then your files, gospel channels, Audius and YouTube. */
function Found({ q }: { q: string }) {
  const [sp] = useSearchParams();
  const entered = sp.get("go") === "1", ownKey = useLibrary((x) => x.settings.youtubeKey);
  const library = useLibrary();
  const paused = useSettled(q, 1300), settled = useSettled(q, 500), ready = settled === q;
  const gospel = useGospel(), found = useMemo(() => findGospel(gospel.data, q), [gospel.data, q]);
  const audius = useAsync(() => api.searchTracks(terms(q).join(" ")), [q]);
  const songs = useAsync(() => (settled.length > 1 ? searchSongs(terms(settled).join(" ")) : Promise.resolve(NOTHING)), [settled]);
  const mine = useMemo(() => [...library.uploads, ...library.liked, ...library.playlists.flatMap((p) => p.tracks)], [library.uploads, library.liked, library.playlists]);
  const listed = ready ? songs.data ?? NOTHING : NOTHING;
  const official = useMemo(() => rank(q, [...mine, ...listed]), [q, mine, listed]);
  const near = useMemo(() => rank(q, found.songs), [q, found]);
  // Search all of YouTube on Enter, or after a pause when nothing here fits well. Each search uses up daily quota.
  const sure = Math.max(official[0]?.s ?? 0, near[0]?.s ?? 0) >= 0.98;
  const full = (entered && ready && !songs.loading && !sure) || sp.get("all") === "1" || (paused === q && ready && !songs.loading && !gospel.loading && !sure && q.length > 3);
  const site = useAsync(async () => {
    const r = await siteSearch(q, full);
    if (full && (!r.keyed || r.failed) && ownKey) return { ...r, videos: await searchYouTube(q, ownKey), keyed: true, failed: false };
    return r;
  }, [q, full, ownKey]);
  const tube = site.data?.videos ?? NOTHING;
  // YouTube copes with misspellings that the catalogue doesn't. Look up what it found, to get the real song and its cover.
  const guess = full && !sure && tube[0] ? `${terms(bare(tube[0].title)).slice(0, 7).join(" ")}` : "";
  const second = useAsync(() => (guess ? searchSongs(guess) : Promise.resolve(NOTHING)), [guess]);
  const list = useMemo(() => {
    const extra = second.data ?? NOTHING, all = [...listed, ...extra];
    const named = extra.filter((t) => tube.slice(0, 5).some((v) => sameSong(t, v))).map((track, i) => ({ track, s: Math.max(score(q, track.title, track.artist), 0.95) - i * 0.01 }));
    const videos = dress([...near.map((x) => x.track), ...tube], all);
    const catalog = [...official, ...named];
    // A video that is simply the song's official upload plays behind the catalogue entry, so it isn't listed twice.
    const used = new Set<string>();
    const top = catalog.map((x) => { const v = x.track.id.startsWith("i:") && !x.track.video ? pickVideo(x.track, videos.filter((v) => !used.has(v.id)), 0.85) : undefined; if (!v) return x; used.add(v.id); return { ...x, track: { ...x.track, video: rawId(v) } }; });
    const rest = [
      ...videos.filter((v) => !used.has(v.id)).map((track) => { const i = tube.findIndex((x) => x.id === track.id); return { track, s: Math.max(score(q, track.title, track.artist) - 0.06, i < 0 ? 0 : 0.8 - i * 0.02) }; }),
      ...rank(q, audius.data ?? NOTHING).map((x) => ({ ...x, s: x.s - (listed.length ? 0.25 : 0.05) })),
    ];
    return [...new Map([...top, ...rest].filter((x) => x.s >= 0.4).sort((x, y) => y.s - x.s).map((x) => [x.track.id, x.track])).values()].slice(0, 100);
  }, [q, official, near, tube, listed, second.data, audius.data]);
  const people = useMemo(() => {
    const am = artistsIn([...listed, ...(second.data ?? NOTHING)]).map((a) => ({ a, s: score(q, "", a.name) })).filter((x) => x.s >= 0.75).sort((x, y) => y.s - x.s).map((x) => x.a);
    const have = new Set(am.map((a) => plain(a.name)));
    return [...am, ...found.artists.filter((c) => !have.has(plain(c.name))).map((c) => ({ id: c.id, name: c.name, art: c.art }))].slice(0, 8);
  }, [q, listed, second.data, found]);
  const lines = (site.data?.lines ?? NOTHING).filter((t) => !list.slice(0, 5).some((x) => x.id === t.id));
  const busy = !ready || audius.loading || gospel.loading || site.loading || songs.loading || second.loading;
  const from = `Search: ${q}`;
  return <>
    {people.length > 0 && <Section title="Artists"><Shelf>{people.map((a) => <ArtistCard key={a.id} a={a} />)}</Shelf></Section>}
    {!busy && site.data && !site.data.keyed && !sure && <YouTubeHelp q={q} />}
    {lines.length > 0 && list.length === 0 && <Section title="Matches the words"><TrackList tracks={lines} from={from} /></Section>}
    {list.length > 0 && <Section title="Songs"><TrackList tracks={list} from={from} /></Section>}
    {lines.length > 0 && list.length > 0 && <Section title="Matches the words"><TrackList tracks={lines} from={from} /></Section>}
    {!list.length && !lines.length && (busy ? <div className="skeleton" role="status" aria-label="Searching">{[...Array(5)].map((_, i) => <i key={i} />)}</div> : <p className="note">No songs match “{q}”.</p>)}
    {ready && songs.error && !sure && <p className="note">{songs.error}</p>}
    {site.data?.failed && !ownKey && <p className="note">YouTube search isn’t answering, or it has reached today’s limit. Everything else still works.</p>}
    {site.data?.keyed && !full && <p><Link className="btn" to={`/search?${new URLSearchParams({ q, in: "songs", all: "1" })}`} replace>Search all of YouTube</Link></p>}
  </>;
}
const YouTubeHelp = ({ q }: { q: string }) => <div className="note"><p>No exact match for “{q}”. If it’s on YouTube, copy its link and paste it in the search box above.</p>
  <div className="actions"><a className="btn" target="_blank" rel="noreferrer" href={`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`}>Open YouTube</a><Link className="btn" to="/settings">Add a YouTube key</Link></div></div>;
function Artists({ q }: { q: string }) {
  const settled = useSettled(q, 500);
  const am = useAsync(async () => artistsIn(await searchSongs(terms(settled).join(" "))).map((a) => ({ a, s: score(settled, "", a.name) })).sort((x, y) => y.s - x.s).map((x) => x.a), [settled]);
  const audius = useAsync(() => api.searchArtists(settled), [settled]);
  return <>
    <Load state={am} empty="No artists match.">{(d) => <ul className="cards">{d.slice(0, 24).map((a) => <ArtistCard key={a.id} a={a} />)}</ul>}</Load>
    {!!audius.data?.length && <Section title="On Audius"><ul className="cards">{audius.data.map((a) => <ArtistCard key={a.id} a={a} />)}</ul></Section>}
  </>;
}
function Sets({ q }: { q: string }) {
  const settled = useSettled(q, 500);
  const am = useAsync(() => searchAlbums(terms(settled).join(" ")), [settled]), audius = useAsync(() => api.searchCollections(settled), [settled]);
  return <>
    <Load state={am} empty="No albums match.">{(d) => <ul className="cards">{d.map((c) => <CollectionCard key={c.id} c={c} />)}</ul>}</Load>
    {!!audius.data?.length && <Section title="On Audius"><ul className="cards">{audius.data.map((c) => <CollectionCard key={c.id} c={c} />)}</ul></Section>}
  </>;
}
const ChannelCard = ({ c }: { c: ChannelSongs }) => <ArtistCard a={{ id: c.id, name: c.name, art: c.art }} />;
export function GospelPage() {
  const s = useGospel();
  const [sp, setSp] = useSearchParams();
  const place = sp.get("from") ?? "Africa";
  const shown = s.data.filter((c) => (place === "Africa" ? african(c) : c.country === place));
  useEffect(() => fillCovers(shown), [s.loading, place]);
  const popular = blend(shown.map((c) => c.popular.slice(0, 6)));
  const fresh = blend(shown.map((c) => c.latest.slice(0, 3)));
  const places = ["Africa", ...new Set(CHANNELS.map((c) => c.country))].sort((a, b) => ORDER.indexOf(b) - ORDER.indexOf(a));
  return <>
    <Head title="Gospel" sub="Worship and praise from artists’ official YouTube channels"><PlayButtons tracks={popular} from={`Gospel: ${place}`} /></Head>
    <Tabs label="From" value={place} onChange={(from) => setSp({ from }, { replace: true })} items={places.map((x) => [x, x])} />
    <Load state={s}>{() => <>
      <Section title="Artists"><ul className="cards">{place === "United States" && CATALOG_ARTISTS.map((a) => <ArtistCard key={a.id} a={a} />)}{shown.map((c) => <ChannelCard key={c.id} c={c} />)}</ul></Section>
      <Section title="New songs"><TrackList tracks={fresh.slice(0, 20)} from="New gospel" /></Section>
      <Section title="Popular songs"><TrackList tracks={popular.slice(0, 60)} from={`Gospel: ${place}`} /></Section>
    </>}</Load>
  </>;
}
const ORDER = ["United States", "Africa"]; // these two lead the list
function ChannelPage({ id }: { id: string }) {
  const s = useGospel();
  const [tab, setTab] = useState("popular");
  const info = channel(id)!, c = s.data.find((x) => x.id === id);
  const on = useLibrary((x) => x.artists.some((a) => a.id === id));
  // The channel has videos. The catalogue adds covers, albums and songs that have no video of their own.
  const more = useAsync(async () => {
    const some = await searchSongs(info.name);
    await loadGospel(); addCovers(id, some);
    const hit = artistsIn(some).find((a) => plain(a.name) === plain(info.name) || terms(a.name).join() === terms(info.name).join());
    if (!hit) return;
    const all = await artistCatalog(hit.id).catch(() => ({ songs: some.filter((t) => t.artistId === hit.id), albums: [] }));
    addCovers(id, all.songs);
    return all;
  }, [id]);
  const songs = more.data?.songs ?? NOTHING;
  const base = (tab === "popular" ? c?.popular : c?.latest) ?? NOTHING;
  const list = useMemo(() => (tab === "all" ? songs : dress(base, songs)), [tab, base, songs]);
  const cover = c?.art ?? songs[0]?.art;
  return <>
    <Head round title={info.name} art={<Cover src={cover} />} sub={`${info.label ? "Label" : "Gospel"}, ${info.country}`}>
      <PlayButtons tracks={list} from={info.name}><button className="btn" aria-pressed={on} onClick={() => lib.follow({ id, name: info.name, art: cover })}>{on ? <UserCheck /> : <UserPlus />}{on ? "Following" : "Follow"}</button></PlayButtons>
    </Head>
    <Tabs label="Order" value={tab} onChange={setTab} items={[["popular", "Popular"], ["latest", "Newest"], ...(songs.length ? [["all", "All songs"] as [string, string]] : [])]} />
    <Load state={{ ...s, data: list }} empty="No songs from this channel right now.">{(d) => <TrackList tracks={d} from={info.name} numbered />}</Load>
    {!!more.data?.albums.length && <Section title="Albums and singles"><Shelf>{more.data.albums.map((a) => <CollectionCard key={a.id} c={a} />)}</Shelf></Section>}
  </>;
}
function CatalogArtist({ id }: { id: string }) {
  const [tab, setTab] = useState("popular");
  const on = useLibrary((s) => s.artists.some((x) => x.id === id));
  return <Load state={useAsync(() => artistCatalog(id), [id])}>{(x) => {
    const list = tab === "popular" ? x.songs : [...x.songs].sort((a, b) => (b.released ?? "").localeCompare(a.released ?? ""));
    const cover = x.songs[0]?.art ?? x.albums[0]?.art;
    return <>
      <Head round title={x.name} art={<Cover src={cover} />} sub={`${x.songs.length} songs, ${x.albums.length} albums and singles`}>
        <PlayButtons tracks={list} from={x.name}><button className="btn" aria-pressed={on} onClick={() => lib.follow({ id, name: x.name, art: cover })}>{on ? <UserCheck /> : <UserPlus />}{on ? "Following" : "Follow"}</button></PlayButtons>
      </Head>
      <Tabs label="Order" value={tab} onChange={setTab} items={[["popular", "Popular"], ["latest", "Newest"]]} />
      <TrackList tracks={list} from={x.name} numbered />
      {x.albums.length > 0 && <Section title="Albums and singles"><Shelf>{x.albums.map((a) => <CollectionCard key={a.id} c={a} />)}</Shelf></Section>}
    </>;
  }}</Load>;
}
export function ArtistPage() {
  const { id = "" } = useParams();
  return channel(id) ? <ChannelPage key={id} id={id} /> : id.startsWith("am:") ? <CatalogArtist key={id} id={id} /> : <AudiusArtist key={id} id={id} />;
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
  const { id = "" } = useParams(), am = id.startsWith("am:");
  const c = useAsync(async () => (am ? (await albumCatalog(id)).album : api.collection(id)), [id]), songs = useAsync(async () => (am ? (await albumCatalog(id)).songs : api.collectionTracks(id)), [id]);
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
