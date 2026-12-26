import dotenv from "dotenv";
import path from "node:path";
import { isIP } from "node:net";
import { fileURLToPath } from "node:url";

export function validateMobileApiBaseUrl(value) {
  let url;
  try {
    url = new URL(String(value || "").trim());
  } catch {
    throw new Error("Mobile builds require VITE_API_BASE_URL in .env.mobile.");
  }

  if (
    url.protocol !== "https:"
    || url.username
    || url.password
    || url.pathname !== "/"
    || url.search
    || url.hash
    || isIP(url.hostname.replace(/^\[|\]$/g, "")) !== 0
    || url.hostname === "localhost"
    || url.hostname.endsWith(".localhost")
    || url.hostname.endsWith(".local")
    || !url.hostname.includes(".")
  ) {
    throw new Error(
      "Mobile VITE_API_BASE_URL must be a public HTTPS origin without credentials, path, query, or fragment."
    );
  }

  return url.origin;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  dotenv.config({ path: path.resolve(".env.mobile"), quiet: true });
  const apiBaseUrl = validateMobileApiBaseUrl(process.env.VITE_API_BASE_URL);
  console.log("Mobile API configuration:", apiBaseUrl);
}
