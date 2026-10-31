export function getLocalOriginRedirect(
  requestHost: string | undefined,
  originalUrl: string,
  port: number,
): string | null {
  if (requestHost?.toLowerCase() !== `127.0.0.1:${port}`) {
    return null;
  }

  return `http://localhost:${port}${originalUrl.startsWith("/") ? originalUrl : `/${originalUrl}`}`;
}
