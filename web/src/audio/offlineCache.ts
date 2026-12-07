const CACHE_NAME = 'nik-listen-offline-v1';

export async function cacheTrackAudio(videoId: string, streamUrl: string): Promise<boolean> {
  if (!('caches' in window)) return false;
  const cache = await caches.open(CACHE_NAME);
  const key = `/offline-audio/${videoId}`;
  const resp = await fetch(streamUrl);
  if (!resp.ok) throw new Error(`Download failed (${resp.status})`);
  await cache.put(key, resp);
  return true;
}

export async function getCachedTrackBlobUrl(videoId: string): Promise<string | null> {
  if (!('caches' in window)) return null;
  const cache = await caches.open(CACHE_NAME);
  const match = await cache.match(`/offline-audio/${videoId}`);
  if (!match) return null;
  const blob = await match.blob();
  return URL.createObjectURL(blob);
}

export async function removeCachedTrack(videoId: string): Promise<void> {
  if (!('caches' in window)) return;
  const cache = await caches.open(CACHE_NAME);
  await cache.delete(`/offline-audio/${videoId}`);
}
