import { isIPv4, isIPv6 } from "node:net";

export function getLocalOriginRedirect(
  requestHost: string | undefined,
  originalUrl: string,
  allowedPorts: readonly number[],
  protocol: "http" | "https" = "http",
): string | null {
  if (!requestHost) return null;

  let parsedHost: URL;
  try {
    parsedHost = new URL(`${protocol}://${requestHost}`);
  } catch {
    return null;
  }

  if (
    parsedHost.username
    || parsedHost.password
    || parsedHost.pathname !== "/"
    || parsedHost.search
    || parsedHost.hash
  ) return null;

  const hostname = parsedHost.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const isLoopback = (isIPv4(hostname) && hostname.startsWith("127."))
    || (isIPv6(hostname) && hostname === "::1");
  if (!isLoopback) return null;

  const port = parsedHost.port
    ? Number(parsedHost.port)
    : protocol === "https" ? 443 : 80;
  if (!allowedPorts.includes(port)) return null;

  return `${protocol}://localhost:${port}${originalUrl.startsWith("/") ? originalUrl : `/${originalUrl}`}`;
}
