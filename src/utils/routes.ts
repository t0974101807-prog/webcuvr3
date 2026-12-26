export function toRouteSlug(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function getPathSegment(pathname: string): string {
  const segments = pathname.split('/').filter(Boolean);
  return segments.at(-1) ? decodeURIComponent(segments.at(-1) as string) : '';
}

export function getMappedPathId(
  pathname: string,
  slugs: Record<string, string>,
  fallback: string,
): string {
  const segment = getPathSegment(pathname);
  return slugs[segment] || fallback;
}
