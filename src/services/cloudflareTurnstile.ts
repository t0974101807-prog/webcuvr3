const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const MAX_TOKEN_LENGTH = 2048;

export interface TurnstileValidationOptions {
  secret: string;
  remoteIp?: string;
  expectedAction: string;
  expectedHostnames?: string[];
}

export async function validateCloudflareTurnstile(
  token: string,
  options: TurnstileValidationOptions,
  fetchImplementation: typeof fetch = fetch,
): Promise<boolean> {
  if (!token || token.length > MAX_TOKEN_LENGTH || !options.secret.trim()) return false;

  const body = new URLSearchParams({ secret: options.secret, response: token });
  if (options.remoteIp) body.set("remoteip", options.remoteIp);
  const response = await fetchImplementation(SITEVERIFY_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) return false;

  const result = await response.json().catch(() => null) as {
    success?: unknown;
    action?: unknown;
    hostname?: unknown;
  } | null;
  if (result?.success !== true || result.action !== options.expectedAction) return false;

  const expectedHostnames = options.expectedHostnames || [];
  return expectedHostnames.length === 0 || (
    typeof result.hostname === "string" && expectedHostnames.includes(result.hostname.toLowerCase())
  );
}

export function turnstileHostnameAllowlist(value = process.env.CLOUDFLARE_TURNSTILE_HOSTNAME || ""): string[] {
  return value.split(",").map((hostname) => hostname.trim().toLowerCase()).filter(Boolean);
}