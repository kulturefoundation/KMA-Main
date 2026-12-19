import { sdk } from "@audius/sdk";

const apiKey = import.meta.env.VITE_AUDIUS_API_KEY;

export const audiusConfigured = Boolean(apiKey);

export const audius = apiKey
  ? sdk({ apiKey })
  : null;

export type AudiusTrack = {
  id: string;
  title: string;
  user?: { name?: string; handle?: string };
  artwork?: { _480x480?: string; _1000x1000?: string };
  duration?: number;
  genre?: string;
  permalink?: string;
};

export async function searchAudiusTracks(query: string): Promise<AudiusTrack[]> {
  if (!audius) throw new Error("Audius API key is not configured.");
  const result = await audius.tracks.searchTracks({
    query,
    limit: 12,
    sortMethod: "relevant",
  });
  return (result.data ?? []) as AudiusTrack[];
}

export async function getAudiusTrending(): Promise<AudiusTrack[]> {
  if (!audius) throw new Error("Audius API key is not configured.");
  const result = await audius.tracks.getTrendingTracks({
    time: "week",
    limit: 12,
  });
  return (result.data ?? []) as AudiusTrack[];
}
