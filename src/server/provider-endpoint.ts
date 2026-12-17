/** Trusted operator configuration only; never accept provider endpoints from arbitrary HTTP requests. */
export function providerEndpoint(value: string): string {
  const url = new URL(value);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.username || url.password || url.search || url.hash ||
      (url.protocol !== "https:" && !(url.protocol === "http:" && loopback))) {
    throw new Error("Provider endpoint must use HTTPS or an HTTP loopback address");
  }
  return url.href.replace(/\/+$/u, "");
}
