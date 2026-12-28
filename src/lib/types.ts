export type Source = "audius" | "youtube" | "file";
export type Track = {
  id: string; // "a:<audius id>", "y:<video id>" or "f:<uuid>"
  source: Source; title: string; artist: string; artistId?: string; album?: string;
  art?: string; artBig?: string; duration: number; genre?: string; offlineOk?: boolean;
};
export type Artist = { id: string; name: string; handle?: string; art?: string; followers?: number; bio?: string };
export type Collection = { id: string; name: string; by: string; byId?: string; art?: string; isAlbum: boolean; description?: string; count?: number };
export type Playlist = { id: string; name: string; description: string; tracks: Track[]; createdAt: number };
export type Play = { track: Track; at: number; seconds: number };
export const rawId = (t: Pick<Track, "id">) => t.id.slice(2);
