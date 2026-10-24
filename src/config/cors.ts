import { isIPv4 } from "node:net";

export function isAllowedCorsOrigin(
  origin: string | undefined,
  allowedOrigins: readonly string[],
  allowLocalhostAliases: boolean
): boolean {
  if (!origin) return true;
  if (allowedOrigins.includes(origin)) return true;
  if (!allowLocalhostAliases) return false;

  try {
    const parsedOrigin = new URL(origin);
    if (parsedOrigin.origin !== origin || !["http:", "https:"].includes(parsedOrigin.protocol)) {
      return false;
    }

    const hostname = parsedOrigin.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    const isLocalhost = hostname === "localhost" || hostname.endsWith(".localhost");
    const isIpv4Loopback = isIPv4(hostname) && hostname.startsWith("127.");
    return isLocalhost || isIpv4Loopback || hostname === "::1";
  } catch {
    return false;
  }
}
