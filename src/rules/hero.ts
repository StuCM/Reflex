interface MetaFacts {
  runtime?: number | null;
  rating?: number | string | null;
  seasons?: number | null;
}

/** "1h 05m", "45m", or '' for none. */
export function runtimeText(minutes: number | null | undefined): string {
  if (!minutes) return '';
  if (minutes < 60) return `${minutes}m`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)}h ${rest < 10 ? '0' : ''}${rest}m`;
}

/** The hero's parts — lead (year unless given), certificate, run time or seasons, rating — whatever is known. */
export function heroMeta(
  item: PlexItem,
  facts: MetaFacts | null,
  lead: string | number | undefined = item.year,
): string[] {
  const parts: (string | number | undefined)[] = [lead, item.contentRating];
  if (item.type === 'show') {
    const seasons = item.childCount || facts?.seasons;
    if (seasons) parts.push(`${seasons} ${seasons === 1 ? 'season' : 'seasons'}`);
  } else {
    const minutes = facts?.runtime || (item.duration ? Math.round(item.duration / 60000) : 0);
    parts.push(runtimeText(minutes));
  }
  if (facts?.rating) parts.push(`★ ${facts.rating}`);
  return parts.filter(Boolean).map(String);
}
