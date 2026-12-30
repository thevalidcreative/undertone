import { test } from "node:test";
import assert from "node:assert/strict";
import { build, enqueue, move, nextIndex, remove, setShuffle } from "../src/lib/queue.ts";
import { recent, stats, time } from "../src/lib/stats.ts";
import { parseDuration } from "../src/lib/youtube.ts";
import { toTrack } from "../src/lib/audius.ts";
import { parseBackup } from "../src/lib/library.ts";
import type { Track } from "../src/lib/types.ts";
const T = (id: string, x: Partial<Track> = {}): Track => ({ id: `a:${id}`, source: "audius", title: id, artist: "x", duration: 60, ...x });
const ids = (q: { track: Track }[]) => q.map((e) => e.track.title).join("");
const abc = [..."abcdef"].map((c) => T(c));

test("shuffle keeps the current song and every song, and turning it off restores order", () => {
  const s = build(abc, 2, true);
  assert.equal(s.queue[0].track.title, "c");
  assert.equal([...ids(s.queue)].sort().join(""), "abcdef");
  const back = setShuffle(s.queue, 3, false);
  assert.equal(ids(back.queue), "abcdef");
  assert.equal(back.queue[back.index].key, s.queue[3].key);
});
test("hand-queued songs play in order before the rest, and survive shuffle changes", () => {
  let { queue, index } = build(abc, 0, false);
  queue = enqueue(queue, index, [T("1")], false);
  queue = enqueue(queue, index, [T("2")], false);
  assert.equal(ids(queue), "a12bcdef");
  assert.equal(ids(enqueue(queue, index, [T("3")], true)), "a312bcdef");
  assert.match(ids(setShuffle(queue, index, true).queue), /^a12/);
  assert.equal(ids(setShuffle(setShuffle(queue, index, true).queue, 0, false).queue), "a12bcdef");
});
test("moving and removing keep the current song current", () => {
  const { queue } = build(abc, 2, false);
  const m = move(queue, 2, 0, 4);
  assert.equal(ids(m.queue), "bcdeaf");
  assert.equal(m.queue[m.index].track.title, "c");
  const r = remove(queue, 2, 0);
  assert.equal(r.queue[r.index].track.title, "c");
  assert.equal(remove(queue, 2, 2).queue.length, 6);
});
test("next song honours repeat", () => {
  assert.equal(nextIndex(3, 2, "off", true), -1);
  assert.equal(nextIndex(3, 2, "all", true), 0);
  assert.equal(nextIndex(3, 1, "one", true), 1);
  assert.equal(nextIndex(3, 1, "one", false), 2);
  assert.equal(nextIndex(0, 0, "all", true), -1);
});
test("stats and recents", () => {
  const h = [{ track: T("a", { genre: "Jazz" }), at: 3, seconds: 90 }, { track: T("b"), at: 2, seconds: 30 }, { track: T("a", { genre: "Jazz" }), at: 1, seconds: 60 }];
  const s = stats(h);
  assert.deepEqual([s.plays, s.minutes, s.tracks[0].plays, s.genres.length], [3, 3, 2, 1]);
  assert.equal(stats(h, 2).plays, 2);
  assert.equal(recent(h, 5).map((t) => t.title).join(""), "ab");
});
test("times", () => {
  assert.deepEqual([time(5), time(65), time(3661), time(NaN)], ["0:05", "1:05", "1:01:01", "0:00"]);
  assert.deepEqual([parseDuration("PT3M7S"), parseDuration("PT1H"), parseDuration("P1DT1S"), parseDuration("x")], [187, 3600, 86401, 0]);
});
test("Audius songs without artwork or user still map", () => assert.equal(toTrack({ id: "z", title: "t", duration: 1, artwork: null }).artist, "Unknown artist"));
test("bad backups are refused", () => {
  assert.throws(() => parseBackup("nope"));
  assert.throws(() => parseBackup('{"app":"undertone","liked":[{}],"playlists":[],"collections":[],"artists":[],"history":[]}'));
  assert.equal(parseBackup(JSON.stringify({ app: "undertone", liked: [T("a")], playlists: [], collections: [], artists: [], history: [] })).liked.length, 1);
});
test("YouTube links and feeds", async () => {
  const { videoId, blend, findGospel } = await import("../src/lib/gospel.ts");
  const { parseFeed } = await import("../api/_feeds.ts");
  for (const u of ["https://youtu.be/awexlghI7gM?si=x", "https://www.youtube.com/watch?app=desktop&v=awexlghI7gM&t=3", "https://m.youtube.com/watch?v=awexlghI7gM", "https://music.youtube.com/watch?v=awexlghI7gM"]) assert.equal(videoId(u), "awexlghI7gM");
  assert.equal(videoId("dunsin oyekan"), undefined);
  const e = (id: string, t: string, l: string) => `<entry><yt:videoId>${id}</yt:videoId><title>${t}</title><link rel="alternate" href="https://www.youtube.com/${l}"/></entry>`;
  const v = parseFeed("<feed><title>x</title>" + e("aaaaaaaaaaa", "Praise &amp; Worship #gospel", "watch?v=a") + e("bbbbbbbbbbb", "Clip", "shorts/b"));
  assert.deepEqual(v.map((x) => x.title), ["Praise & Worship"]);
  assert.equal(blend([[T("a"), T("b")], [T("c"), T("a")]]).map((t) => t.title).join(""), "acb");
  const ch = [{ id: "UC1", name: "Aimé Test", country: "Rwanda", popular: [T("s")], latest: [] }];
  assert.equal(findGospel(ch, "aime").artists.length, 1);
  assert.equal(findGospel(ch, "zzz").artists.length, 0);
});

test("search copes with how people really type", async () => {
  const { rank, phraseScore, plain } = await import("../src/lib/rank.ts");
  const songs = [["Wake Up - Dunsin Oyekan x Bro Gbile Akanni", "Dunsin Oyekan"], ["BREATHE - Dunsin Oyekan", "Dunsin Oyekan"], ["Laughter", "Greatman Takit"], ["Greatman Takit - ADML (Official Music Video)", "Greatman Takit"], ["ADONAI | NATHANIEL BASSEY", "Nathaniel Bassey"], ["Laughter in the Rain", "Someone Else"]]
    .map(([title, artist], i) => T(String(i), { title, artist }));
  const top = (q: string) => rank(q, songs)[0]?.track.title;
  for (const q of ["wakeup by dunsin oyekan", "wake up dunsin", "Wakeup", "dunsin oyekan wake up"]) assert.equal(top(q), songs[0].title, q);
  for (const q of ["laughter by greatman takit", "laughter greatman", "laugther by greatman takit", "Greatman Takit - Laughter (official video)", "laughter"]) assert.equal(top(q), "Laughter", q);
  for (const q of ["adonai nathaniel bassey", "adonai by natheniel bassey", "nathanel basey adonai"]) assert.equal(top(q), songs[4].title, q);
  const duet = T("9", { title: "Praise - Nathaniel Bassey ft Dunsin Oyekan", artist: "Nathaniel Bassey" });
  assert.equal(rank("dunsin oyekan", [duet, ...songs])[0].track.title, songs[0].title);
  assert.equal(rank("completely different thing", songs).length, 0);
  const text = plain("One two three, four five! Six seven eight.");
  assert.equal(phraseScore("three four five six", text), 1);
  assert.ok(phraseScore("two three four fife six seven", text) >= 0.55);
  assert.equal(phraseScore("nine ten eleven", text), 0);
});
test("with a server key, search covers all of YouTube and never leaks the key or descriptions", async () => {
  const real = globalThis.fetch, calls: string[] = [];
  process.env.YOUTUBE_API_KEY = "secret-key";
  let down = false;
  globalThis.fetch = (async (u: string) => {
    calls.push(String(u));
    if (down && u.includes("/search?")) return new Response("{}", { status: 403 });
    if (u.includes("/playlistItems?")) return Response.json({ items: [{ snippet: { title: "Song #gospel", description: "alpha beta gamma delta epsilon", resourceId: { videoId: "aaaaaaaaaaa" } } }] });
    if (u.includes("/search?")) return Response.json({ items: [{ id: { videoId: "bbbbbbbbbbb" } }] });
    if (u.includes("/videos?")) return Response.json({ items: [{ id: "bbbbbbbbbbb", snippet: { title: "Laughter", channelTitle: "Greatman Takit - Topic", channelId: "UCx" }, contentDetails: { duration: "PT3M7S" } }] });
    return new Response("<feed><entry><yt:videoId>aaaaaaaaaaa</yt:videoId><title>Song #gospel</title><media:description>alpha beta gamma delta epsilon</media:description></entry></feed>");
  }) as typeof fetch;
  try {
    const { searchResponse } = await import("../api/_feeds.ts");
    const r = await searchResponse("beta gamma delta", true), body = await r.text(), d = JSON.parse(body);
    assert.deepEqual(d.videos[0], { id: "bbbbbbbbbbb", title: "Laughter", artist: "Greatman Takit", channel: "UCx", length: "PT3M7S" });
    assert.equal(d.lines[0].title, "Song");
    assert.doesNotMatch(body, /alpha|secret-key/);
    assert.ok(!calls.some((c) => c.includes("secret-key")));
    calls.length = 0;
    await searchResponse("beta gamma delta", false);
    assert.ok(!calls.some((c) => c.includes("googleapis"))); // no quota used until a full search is asked for
    down = true;
    const f = await searchResponse("other words here", true);
    assert.equal((await f.json()).failed, true);
    assert.equal(f.headers.get("cache-control"), "no-store");
    assert.equal((await searchResponse("!", true)).status, 400);
  } finally { globalThis.fetch = real; delete process.env.YOUTUBE_API_KEY; }
});

test("the right video is chosen for a catalogue song", async () => {
  const { pickVideo, sameSong } = await import("../src/lib/match.ts");
  const V = (title: string, artist: string, duration = 0) => ({ title, artist, duration });
  const wild = V("Run Wild. (feat. Andy Mineo)", "for KING & COUNTRY", 237);
  const official = V("for KING + COUNTRY - Run Wild [Featuring Andy Mineo] (Official Audio)", "for KING + COUNTRY", 238);
  assert.equal(pickVideo(wild, [V("Run Wild Instrumental With Lyrics - for KING & COUNTRY", "for KING - Karaoke", 237), V("for KING & COUNTRY - RUN WILD [LIVE at EOJD 2018]", "BEAM Music", 260), official]), official);
  const mercy = V("His Mercy Endures (feat. Dunsin Oyekan)", "Pelumi Deborah", 400), song = V("Pelumi Deborah ft Dunsin Oyekan - HIS MERCY ENDURES", "Pelumi Deborah", 410);
  assert.equal(pickVideo(mercy, [V("HIS MERCY ENDURES- Pelumi Deborah ft Dunsin Oyekan out tomorrow!", "Pelumi Deborah", 45), song]), song);
  assert.equal(pickVideo(V("GOOD DAY", "Forrest Frank", 170), [V("GOD IS GOOD", "Forrest Frank"), V("Good Day", "Nappy Roots")]), undefined);
  const good = V("GOOD DAY", "Forrest Frank", 170), words = V("Forrest Frank - GOOD DAY (Lyrics)", "Taj Tracks", 171);
  assert.equal(pickVideo(good, [V("GOOD DAY (Instrumental)", "Forrest Frank", 171), V("GOOD DAY (Sped Up)", "Forrest Frank", 153), words]), words);
  assert.equal(pickVideo(V("GOOD DAY (Instrumental)", "Forrest Frank", 170), [words, V("GOOD DAY (Instrumental)", "Forrest Frank", 171)])?.artist, "Forrest Frank");
  assert.ok(!sameSong(V("Up!", "Forrest Frank & Connor Price"), V("Forrest Frank - Never Give Up On Me Today", "Forrest Frank")));
  assert.equal(pickVideo(V("Jireh (Live)", "Elevation Worship & Maverick City Music"), [V("Jireh | Elevation Worship & Maverick City", "Elevation Worship")])?.artist, "Elevation Worship");
});

test("offline mode passes over songs that need internet", async () => {
  const { nextPlayable } = await import("../src/lib/queue.ts");
  const ok = (i: number) => [0, 3].includes(i);
  assert.equal(nextPlayable(5, 0, "off", true, ok), 3);
  assert.equal(nextPlayable(5, 3, "off", true, ok), -1);
  assert.equal(nextPlayable(5, 3, "all", true, ok), 0);
  assert.equal(nextPlayable(5, 3, "one", true, ok), 3);
  assert.equal(nextPlayable(3, 0, "all", true, () => false), -1);
});
