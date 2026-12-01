/* Handles both the modern Guid array and the legacy agent form
   (com.plexapp.agents.themoviedb://123?lang=en). */
export function tmdbId(item: PlexItem | null | undefined): string | null {
  const modern = (item?.Guid ?? []).find((guid) => (guid.id ?? '').startsWith('tmdb://'));
  if (modern?.id) return modern.id.substring(7);
  const legacy = /themoviedb:\/\/(\d+)/.exec(String(item?.guid ?? ''));
  return legacy?.[1] ?? null;
}
