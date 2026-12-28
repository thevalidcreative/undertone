export type Source = "audius" | "youtube" | "file";
export type Track = {
  id: string; // "a:<audius id>", "y:<video id>", "i:<catalogue id>" or "f:<uuid>"
  source: Source; title: string; artist: string; artistId?: string; album?: string;
  art?: string; artBig?: string; duration: number; genre?: string; offlineOk?: boolean;
  albumId?: string; released?: string; url?: string;
  video?: string; // for catalogue songs, the YouTube video that plays
};
export type Artist = { id: string; name: string; handle?: string; art?: string; followers?: number; bio?: string };
export type Collection = { id: string; name: string; by: string; byId?: string; art?: string; isAlbum: boolean; description?: string; count?: number; released?: string };
export type Playlist = { id: string; name: string; description: string; tracks: Track[]; createdAt: number };
export type Play = { track: Track; at: number; seconds: number };
export const rawId = (t: Pick<Track, "id">) => t.id.slice(2);
export const videoOf = (t: Track) => (t.id.startsWith("y:") ? rawId(t) : t.video);
