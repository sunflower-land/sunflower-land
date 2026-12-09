/**
 * The URL to fetch cross-origin art from, for a texture or a decode.
 *
 * The DOM shows the same CDN art (buds) in plain <img> tags, whose responses
 * carry no CORS header and are cached for a day with no `Vary: Origin`. A
 * CORS request for the same URL reuses that cached copy and fails its CORS
 * check, so the art never loaded (an invisible bud, shadow only) for anyone
 * who had seen it in the DOM recently. A distinct query string gives the
 * canvas its own cache entry. Same-origin URLs are returned unchanged.
 */
export function corsUrl(url: string): string {
  if (!/^https?:\/\//.test(url)) return url;
  if (typeof location !== "undefined" && url.startsWith(location.origin + "/"))
    return url;
  return `${url}${url.includes("?") ? "&" : "?"}cors=1`;
}
