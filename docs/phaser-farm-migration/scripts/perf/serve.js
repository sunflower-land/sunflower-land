/**
 * Static server for a production build, for the perf rig.
 *
 *   node serve.js <dist dir> [port=4173]
 *
 * Why not `vite preview`: the rig's farm arrives as a ~80 KB `?patch=` query
 * string, and browsers repeat the page URL in the Referer of every same-origin
 * request. Node's default 16 KB header limit answers those with 431. This
 * server raises the limit and does nothing else clever: no compression, no
 * caching headers, index.html for the root.
 */
const http = require("http");
const fs = require("fs");
const path = require("path");

const root = path.resolve(process.argv[2] || "dist");
const port = Number(process.argv[3] || 4173);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".map": "application/json",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".mp4": "video/mp4",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
};

const server = http.createServer(
  { maxHeaderSize: 1024 * 1024 },
  (request, response) => {
    let pathname;
    try {
      pathname = decodeURIComponent(request.url.split("?")[0]);
    } catch {
      response.writeHead(400).end();
      return;
    }
    if (pathname.endsWith("/")) pathname += "index.html";
    const file = path.join(root, pathname);
    if (!file.startsWith(root)) {
      response.writeHead(403).end();
      return;
    }
    fs.stat(file, (error, stat) => {
      if (error || !stat.isFile()) {
        response.writeHead(404).end("not found");
        return;
      }
      response.writeHead(200, {
        "Content-Type":
          TYPES[path.extname(file).toLowerCase()] || "application/octet-stream",
        "Content-Length": stat.size,
        "Cache-Control": "no-cache",
      });
      fs.createReadStream(file).pipe(response);
    });
  },
);

// Loopback only, on both stacks ("localhost" may resolve to either). Open the
// game as http://localhost:<port>/ - the animation API's CORS allow-list has
// localhost origins, not 127.0.0.1, and without it no Bumpkin sprite loads.
const handler = server.listeners("request")[0];
server.listen(port, "127.0.0.1", () => {
  console.log(`serving ${root} at http://localhost:${port}/`);
});
http
  .createServer({ maxHeaderSize: 1024 * 1024 }, handler)
  .on("error", () => {})
  .listen(port, "::1");
