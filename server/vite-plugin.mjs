/**
 * Wires the same-origin JSON API into Vite's dev and preview servers.
 * The API module is plain ESM and loaded at runtime with an absolute file URL,
 * with hot-reloading when server/api.mjs is updated.
 */
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { statSync } from "node:fs";

export function routerApiPlugin() {
  const filePath = resolve(process.cwd(), "server/api.mjs");
  const entry = pathToFileURL(filePath).href;

  let cachedMtime = 0;
  let cachedHandler = null;

  async function getHandler() {
    let mtime = 0;
    try {
      mtime = statSync(filePath).mtimeMs;
    } catch {}

    if (!cachedHandler || mtime > cachedMtime) {
      cachedMtime = mtime;
      const mod = await import(`${entry}?v=${mtime || Date.now()}`);
      cachedHandler = mod.createApiHandler();
    }
    return cachedHandler;
  }

  const middleware = (req, res, next) => {
    getHandler()
      .then((handler) => handler(req, res, next))
      .catch(next);
  };

  return {
    name: "omnigetel-router-api",
    // Mounted at the root (before internal middlewares) so both /api and /v1
    // win over the SSR catch-all. Non-API requests are passed through untouched.
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
