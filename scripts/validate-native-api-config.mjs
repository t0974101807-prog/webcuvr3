const apiBaseUrl = (
  process.env.VITE_API_BASE_URL ||
  "http://127.0.0.1:17863"
).trim();

const parsedUrl = new URL(apiBaseUrl);

if (
  parsedUrl.protocol !== "http:" ||
  parsedUrl.hostname !== "127.0.0.1" ||
  parsedUrl.port !== "17863" ||
  parsedUrl.pathname !== "/" ||
  parsedUrl.search ||
  parsedUrl.hash
) {
  throw new Error("Desktop API must use http://127.0.0.1:17863");
}

console.log("Native API configuration:", apiBaseUrl);
