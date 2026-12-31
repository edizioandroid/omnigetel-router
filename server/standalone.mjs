/**
 * Local production server for the OmniGetel Router.
 *
 * Why this exists: the TanStack build emits a Cloudflare Nitro bundle in
 * `.output/server/index.mjs`, while `vite preview` expects `dist/server/server.js`.
 * This server runs that same built bundle on plain Node (required for node:sqlite),
 * serves the built client assets, and mounts the same JSON API used in dev.
 *
 * Usage: npm run build && npm start
 * Config: HOST (default 127.0.0.1), PORT (default 3000)
 */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { createApiHandler } from "./api.mjs";

const root = process.cwd();
const publicDir = resolve(root, ".output/public");
const serverEntry = resolve(root, ".output/server/index.mjs");
const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 3000);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".webmanifest": "application/manifest+json",
};

let nitro;
try {
  nitro = (await import(pathToFileURL(serverEntry).href)).default;
} catch (error) {
  console.error(
    `Cannot load the built server at ${serverEntry}. Run "npm run build" first.\n${String(error?.message ?? error)}`,
  );
  process.exit(1);
}

const api = createApiHandler();

async function toWebRequest(req) {
  const url = `http://${req.headers.host || host}${req.url || "/"}`;
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value == null) continue;
    headers.set(key, Array.isArray(value) ? value.join(", ") : String(value));
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  return new Request(url, {
    method: req.method,
    headers,
    ...(body ? { body } : {}),
  });
}

async function sendWebResponse(res, webRes, method) {
  res.statusCode = webRes.status;
  for (const [key, value] of webRes.headers) {
    // The body may have been decompressed by fetch; never forward stale framing.
    if (["content-length", "content-encoding", "transfer-encoding", "connection"].includes(key))
      continue;
    if (key === "set-cookie") {
      res.setHeader(key, webRes.headers.getSetCookie?.() ?? value);
      continue;
    }
    res.setHeader(key, value);
  }
  const buffer = Buffer.from(await webRes.arrayBuffer());
  res.setHeader("Content-Length", buffer.length);
  res.end(method === "HEAD" ? undefined : buffer);
}

async function serveStatic(pathname, res) {
  if (pathname === "/" || pathname.startsWith("//") || pathname.includes("\0")) return false;
  let file;
  try {
    file = normalize(join(publicDir, decodeURIComponent(pathname)));
  } catch {
    return false;
  }
  // Use the OS separator: on Windows paths use "\", so a hardcoded "/"
  // here rejects every asset and the panel renders unstyled and stuck.
  if (file !== publicDir && !file.startsWith(publicDir + sep)) return false;
  try {
    const content = await readFile(file);
    res.setHeader("Content-Type", MIME[extname(file).toLowerCase()] || "application/octet-stream");
    res.setHeader("Content-Length", content.length);
    res.end(content);
    return true;
  } catch {
    return false;
  }
}

const server = createServer(async (req, res) => {
  const pathname = (req.url || "/").split("?")[0];
  if (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/v1/") ||
    pathname === "/v1" ||
    pathname === "/health"
  ) {
    return api(req, res, () => {
      res.statusCode = 404;
      res.end(JSON.stringify({ error: "Endpoint not found" }));
    });
  }
  try {
    if (await serveStatic(pathname, res)) return;
    const request = await toWebRequest(req);
    const webRes = await nitro.fetch(request, {}, { waitUntil() {} });
    await sendWebResponse(res, webRes, req.method);
  } catch (error) {
    console.error("[standalone] request failed", error);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
    }
    res.end(JSON.stringify({ error: "Internal server error" }));
  }
});

server.listen(port, host, () => {
  console.log(`OmniGetel Router listening on http://${host}:${port}`);
  console.log("Database: data/router.db (SQLite WAL).");
});
