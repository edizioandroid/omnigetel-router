/**
 * Same-origin JSON API served by a Vite middleware in dev and preview.
 * All authentication, authorization, validation and persistence happen here.
 */
import { resolve } from "node:path";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import {
  createSession,
  emptyState,
  getDb,
  getUserByUsername,
  hashPassword,
  listUsers,
  loadDotEnv,
  newGatewayKey,
  newId,
  newSalt,
  publicUser,
  readState,
  sessionFromToken,
  sha256,
  verifyPassword,
  viewState,
  writeState,
  DEFAULT_SETTINGS,
} from "./db.mjs";

loadDotEnv();

const COOKIE = "og_session";
const MAX_BODY = 2_000_000;
const loginAttempts = new Map();

export function createApiHandler() {
  return async function apiMiddleware(req, res, next) {
    // Full CORS for external clients (Kilo Code, VS Code webviews, Cursor, Cline, etc.)
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, x-api-key, anthropic-version, x-requested-with, *",
    );
    if (req.method === "OPTIONS") {
      res.statusCode = 204;
      return res.end();
    }

    const rawPath = (req.url || "/").split("?")[0];
    const isDirectModelGet =
      (req.method || "GET").toUpperCase() === "GET" &&
      rawPath.startsWith("/models/") &&
      !rawPath.startsWith("/api/");
    const isGateway =
      rawPath.startsWith("/v1/") ||
      rawPath === "/v1" ||
      rawPath === "/models" ||
      isDirectModelGet ||
      rawPath === "/chat/completions" ||
      rawPath === "/responses" ||
      rawPath === "/completions" ||
      rawPath === "/messages" ||
      rawPath === "/messages/count_tokens" ||
      rawPath === "/embeddings";

    if (!rawPath.startsWith("/api/") && !isGateway && rawPath !== "/health") return next();

    let path = rawPath;
    if (path.startsWith("/api/")) {
      path = path.slice(4);
    }
    if (path === "/models") path = "/v1/models";
    else if (isDirectModelGet) path = `/v1${path}`;
    if (path === "/chat/completions") path = "/v1/chat/completions";
    if (path === "/responses") path = "/v1/responses";
    if (path === "/completions") path = "/v1/completions";
    if (path === "/messages") path = "/v1/messages";
    if (path === "/messages/count_tokens") path = "/v1/messages/count_tokens";
    if (path === "/embeddings") path = "/v1/embeddings";
    if (!path.startsWith("/")) path = `/${path}`;

    // Only our namespace is handled here; everything else belongs to TanStack Start.
    if (
      !isGateway &&
      ![
        "/health",
        "/auth/",
        "/state",
        "/users",
        "/keys",
        "/providers/",
        "/models/",
        "/playground/",
        "/export",
      ].some((p) => path === p || path.startsWith(p))
    ) {
      return next();
    }

    try {
      await route(req, res, path);
    } catch (error) {
      const expected = error instanceof HttpError;
      if (!expected) console.error("[api] unhandled", error);
      if (!res.headersSent) {
        send(res, expected ? error.status : 500, {
          error: expected ? error.message : "Internal server error",
          ...(expected ? {} : { detail: String(error?.message ?? error) }),
        });
      } else {
        res.end();
      }
    }
  };
}

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------
function send(res, status, body, headers = {}) {
  if (res.headersSent) return;
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, "Payload too large");
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "Invalid JSON body");
  }
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function cookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || "").split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function sessionToken(req) {
  return cookies(req)[COOKIE] || "";
}

function sessionCookie(token, maxAgeSeconds) {
  const secure = process.env.COOKIE_SECURE === "1" ? "; Secure" : "";
  return `${COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}${secure}`;
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const originUrl = new URL(origin);
    const host = req.headers.host || req.headers[":authority"];
    if (originUrl.host === host) return true;

    // Behind an HTTPS reverse proxy, Host can be the internal allocation
    // address while Origin is the public domain. Trust only the configured
    // public origin or the forwarded host supplied by that proxy.
    const publicOrigin = String(process.env.PUBLIC_ORIGIN || "").trim();
    if (publicOrigin && originUrl.origin === new URL(publicOrigin).origin) return true;

    const forwardedHost = String(req.headers["x-forwarded-host"] || "")
      .split(",")[0]
      .trim();
    const forwardedProto = String(req.headers["x-forwarded-proto"] || "")
      .split(",")[0]
      .trim();
    if (forwardedHost && originUrl.host === forwardedHost) {
      return !forwardedProto || originUrl.protocol === `${forwardedProto}:`;
    }
    return false;
  } catch {
    return false;
  }
}

function guardCsrf(req) {
  if (!sameOrigin(req)) throw new HttpError(403, "Cross-origin requests are not allowed");
}

function rateLimit(req) {
  const ip = req.socket?.remoteAddress || "local";
  const now = Date.now();
  const entry = loginAttempts.get(ip) || { count: 0, reset: now + 300_000 };
  if (entry.reset < now) {
    entry.count = 0;
    entry.reset = now + 300_000;
  }
  entry.count += 1;
  loginAttempts.set(ip, entry);
  if (entry.count > 20) throw new HttpError(429, "Too many attempts. Try again in a few minutes.");
}

async function requireSession(req) {
  const db = await getDb();
  const session = sessionFromToken(db, sessionToken(req));
  if (!session) throw new HttpError(401, "Authentication required");
  return { db, session };
}

function requireAdmin(session) {
  if (session.role !== "admin" || !session.active)
    throw new HttpError(403, "Administrator access required");
}

function providerApiKey(provider) {
  const active = Array.isArray(provider?.apiKeys)
    ? provider.apiKeys.find((key) => key?.active && typeof key.key === "string" && key.key.trim())
    : null;
  if (active) return active.key.trim();
  const any = Array.isArray(provider?.apiKeys)
    ? provider.apiKeys.find((key) => typeof key?.key === "string" && key.key.trim())
    : null;
  if (any) return any.key.trim();
  return typeof provider?.apiKey === "string" ? provider.apiKey.trim() : "";
}

function providerCanRoute(provider, model) {
  return Boolean(
    provider &&
    model &&
    !provider.hidden &&
    !provider.blocked &&
    !model.hidden &&
    !model.quarantined &&
    providerApiKey(provider),
  );
}

const isObject = (value) => !!value && typeof value === "object" && !Array.isArray(value);
const clampString = (value, max = 500) => (typeof value === "string" ? value.slice(0, max) : "");

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------
async function route(req, res, path) {
  const method = (req.method || "GET").toUpperCase();

  // ---- Live gateway models discovery (OpenAI / Anthropic compatible) --------
  if (path === "/v1/models") {
    if (method !== "GET") throw new HttpError(405, "Method not allowed");
    return handleGatewayModels(req, res);
  }
  if (path.startsWith("/v1/models/") && method === "GET") {
    const modelId = decodeURIComponent(path.slice("/v1/models/".length));
    return handleGatewaySingleModel(req, res, modelId);
  }

  // ---- Anthropic token counting -------------------------------------------
  if (path === "/v1/messages/count_tokens") {
    if (method !== "POST") throw new HttpError(405, "Method not allowed");
    return handleAnthropicCountTokens(req, res);
  }

  // ---- OpenAI embeddings passthrough --------------------------------------
  if (path === "/v1/embeddings") {
    if (method !== "POST") throw new HttpError(405, "Method not allowed");
    return handleGatewayEmbeddings(req, res);
  }

  // ---- Live gateway (API-key authenticated, OpenAI Chat/Responses/Completions & Anthropic) --
  if (isGatewayPath(path)) {
    if (method !== "POST") throw new HttpError(405, "Method not allowed");
    return gatewayRequest(req, res, path);
  }

  if (path === "/v1") {
    return send(res, 200, {
      status: "ok",
      service: "OmniGetel Router Gateway",
      endpoints: {
        openai_chat: "/v1/chat/completions",
        openai_responses: "/v1/responses",
        openai_completions: "/v1/completions",
        openai_embeddings: "/v1/embeddings",
        anthropic_messages: "/v1/messages",
        anthropic_count_tokens: "/v1/messages/count_tokens",
        models: "/v1/models",
      },
    });
  }

  // ---- Public -------------------------------------------------------------
  if (path === "/health" && method === "GET") {
    const db = await getDb();
    const wal = db.get("PRAGMA journal_mode");
    const users = db.get("SELECT COUNT(*) AS n FROM users");
    const sessions = db.get("SELECT COUNT(*) AS n FROM sessions WHERE expires_at > ?", Date.now());
    return send(res, 200, {
      database: {
        ok: true,
        engine: "sqlite",
        journalMode: wal?.journal_mode ?? "unknown",
        users: users?.n ?? 0,
      },
      api: { ok: true },
      sessions: { ok: true, active: sessions?.n ?? 0 },
      checkedAt: Date.now(),
    });
  }

  if (path === "/auth/login" && method === "POST") {
    guardCsrf(req);
    rateLimit(req);
    const body = await readBody(req);
    const username = clampString(body.username, 120).trim();
    const password = String(body.password ?? "");
    if (!username || !password) throw new HttpError(400, "Username and password are required");
    const db = await getDb();
    const row = getUserByUsername(db, username);
    // Constant-ish time: always compute a hash even when the user does not exist.
    const salt = row?.salt ?? newSalt();
    const expected = row?.password_hash ?? hashPassword("invalid", salt);
    const valid = verifyPassword(password, salt, expected) && !!row && !!row.active;
    if (!valid) throw new HttpError(401, "Invalid username or password");
    const session = publicUser(row);
    const token = createSession(db, session.id);
    return send(
      res,
      200,
      { session, data: viewState(db, session) },
      {
        "Set-Cookie": sessionCookie(token, 7 * 24 * 3600),
      },
    );
  }

  if (path === "/auth/me" && method === "GET") {
    const db = await getDb();
    const session = sessionFromToken(db, sessionToken(req));
    if (!session) return send(res, 401, { error: "Authentication required", session: null });
    return send(res, 200, { session, data: viewState(db, session) });
  }

  // ---- Authenticated ------------------------------------------------------
  if (path === "/auth/logout" && method === "POST") {
    guardCsrf(req);
    const db = await getDb();
    const token = sessionToken(req);
    if (token) db.run("DELETE FROM sessions WHERE token_hash = ?", sha256(token));
    return send(res, 200, { ok: true }, { "Set-Cookie": sessionCookie("", 0) });
  }

  if (path === "/auth/credentials" && method === "POST") {
    guardCsrf(req);
    const { db, session } = await requireSession(req);
    const body = await readBody(req);
    const row = db.get("SELECT * FROM users WHERE id = ?", session.id);
    if (!row || !verifyPassword(String(body.currentPassword ?? ""), row.salt, row.password_hash)) {
      throw new HttpError(401, "Current password is incorrect");
    }
    const nextUsername = clampString(body.newUsername, 64).trim();
    const nextPassword = String(body.newPassword ?? "");
    const nextName = clampString(body.name, 120).trim();
    const nextEmail = clampString(body.email, 160).trim();
    if (nextUsername && nextUsername.length < 3)
      throw new HttpError(400, "Username must have at least 3 characters");
    if (nextPassword && nextPassword.length < 8)
      throw new HttpError(400, "Password must have at least 8 characters");
    if (nextUsername && nextUsername !== row.username) {
      const clash = getUserByUsername(db, nextUsername);
      if (clash && clash.id !== row.id) throw new HttpError(409, "Username is already in use");
    }
    const username = nextUsername || row.username;
    const salt = nextPassword ? newSalt() : row.salt;
    const passwordHash = nextPassword ? hashPassword(nextPassword, salt) : row.password_hash;
    db.run(
      "UPDATE users SET username = ?, password_hash = ?, salt = ?, name = ?, email = ? WHERE id = ?",
      username,
      passwordHash,
      salt,
      nextName || row.name,
      nextEmail || row.email,
      row.id,
    );
    // Invalidate every other session for this account after a credential change.
    const currentToken = sessionToken(req);
    db.run(
      "DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?",
      row.id,
      sha256(currentToken),
    );
    const updated = publicUser(db.get("SELECT * FROM users WHERE id = ?", row.id));
    return stateResponse(res, db, updated, "Credentials updated");
  }

  if (path === "/state" && method === "GET") {
    const { db, session } = await requireSession(req);
    return send(res, 200, { session, data: viewState(db, session) });
  }

  if (path === "/state" && method === "PUT") {
    guardCsrf(req);
    const { db, session } = await requireSession(req);
    const body = await readBody(req);
    if (!isObject(body.data)) throw new HttpError(400, "Expected { data } object");
    const stored = readState(db);
    const next = sanitizeState(body.data, stored, session, db);
    writeState(db, next);
    return send(res, 200, { session, data: viewState(db, session) });
  }

  if (path === "/state/reset" && method === "POST") {
    guardCsrf(req);
    const { db, session } = await requireSession(req);
    requireAdmin(session);
    const fresh = emptyState();
    fresh.audit = [
      { id: newId(), ts: Date.now(), action: "Operational data purged by administrator" },
    ];
    writeState(db, fresh);
    return send(res, 200, { session, data: viewState(db, session) });
  }

  if (path === "/state/restore" && method === "POST") {
    guardCsrf(req);
    const { db, session } = await requireSession(req);
    requireAdmin(session);
    const body = await readBody(req);
    if (
      !isObject(body.data) ||
      !Array.isArray(body.data.providers) ||
      !Array.isArray(body.data.models) ||
      !isObject(body.data.settings)
    ) {
      throw new HttpError(400, "Invalid backup file");
    }
    const next = sanitizeState(body.data, readState(db), session, db);
    next.audit = [
      { id: newId(), ts: Date.now(), action: "Backup restored by administrator" },
      ...next.audit,
    ].slice(0, 100);
    writeState(db, next);
    return send(res, 200, { session, data: viewState(db, session) });
  }

  if (path === "/export" && method === "GET") {
    const { db, session } = await requireSession(req);
    requireAdmin(session);
    return send(
      res,
      200,
      { data: viewState(db, session) },
      {
        "Content-Disposition": `attachment; filename="omnigetel-backup-${Date.now()}.json"`,
      },
    );
  }

  // ---- User management ----------------------------------------------------
  if (path === "/users" && method === "POST") {
    guardCsrf(req);
    const { db, session } = await requireSession(req);
    requireAdmin(session);
    const body = await readBody(req);
    const username = clampString(body.username, 64).trim();
    const password = String(body.password ?? "");
    const email = clampString(body.email, 160).trim();
    const role = ["admin", "operator", "viewer"].includes(body.role) ? body.role : "operator";
    if (username.length < 3) throw new HttpError(400, "Username must have at least 3 characters");
    if (password.length < 8) throw new HttpError(400, "Password must have at least 8 characters");
    if (email && !/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, "Invalid email");
    if (getUserByUsername(db, username)) throw new HttpError(409, "Username is already in use");
    const salt = newSalt();
    const id = newId();
    db.run(
      `INSERT INTO users (id, username, password_hash, salt, name, email, role, active, access_mode, combos, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      id,
      username,
      hashPassword(password, salt),
      salt,
      clampString(body.name, 120).trim() || username,
      email,
      role,
      body.accessMode === "combos" ? "combos" : "all",
      JSON.stringify(
        Array.isArray(body.combos)
          ? body.combos.filter((c) => typeof c === "string").slice(0, 200)
          : [],
      ),
      Date.now(),
    );
    return stateResponse(res, db, session, `Created user ${username}`);
  }

  const userMatch = /^\/users\/([^/]+)(?:\/(password))?$/.exec(path);
  if (userMatch) {
    guardCsrf(req);
    const { db, session } = await requireSession(req);
    requireAdmin(session);
    const id = decodeURIComponent(userMatch[1]);
    const action = userMatch[2];
    const row = db.get("SELECT * FROM users WHERE id = ?", id);
    if (!row) throw new HttpError(404, "User not found");
    if (id === session.id && (method === "DELETE" || action === "password")) {
      throw new HttpError(400, "Use the credentials panel to change your own account");
    }

    if (path.endsWith("/password") && method === "POST") {
      const body = await readBody(req);
      const password = String(body.password ?? "");
      if (password.length < 8) throw new HttpError(400, "Password must have at least 8 characters");
      const salt = newSalt();
      db.run(
        "UPDATE users SET password_hash = ?, salt = ? WHERE id = ?",
        hashPassword(password, salt),
        salt,
        id,
      );
      db.run("DELETE FROM sessions WHERE user_id = ?", id);
      return stateResponse(res, db, session, `Password reset for ${row.username}`);
    }

    if (method === "PATCH") {
      const body = await readBody(req);
      const role = ["admin", "operator", "viewer"].includes(body.role) ? body.role : row.role;
      const active = typeof body.active === "boolean" ? (body.active ? 1 : 0) : row.active;
      if (id === session.id && (active === 0 || role !== "admin")) {
        throw new HttpError(400, "You cannot deactivate or demote your own admin account");
      }
      if (role !== "admin" && row.role === "admin") {
        const admins = db.get(
          "SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND active = 1",
        );
        if ((admins?.n ?? 0) <= 1)
          throw new HttpError(400, "At least one active administrator is required");
      }
      db.run(
        `UPDATE users SET name = ?, email = ?, role = ?, active = ?, access_mode = ?, combos = ? WHERE id = ?`,
        clampString(body.name, 120).trim() || row.name,
        clampString(body.email, 160).trim() || row.email,
        role,
        active,
        body.accessMode === "combos" ? "combos" : "all",
        JSON.stringify(
          Array.isArray(body.combos)
            ? body.combos.filter((c) => typeof c === "string").slice(0, 200)
            : [],
        ),
        id,
      );
      return stateResponse(res, db, session, `Updated user ${row.username}`);
    }

    if (method === "DELETE") {
      if (row.role === "admin") {
        const admins = db.get(
          "SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND active = 1",
        );
        if ((admins?.n ?? 0) <= 1)
          throw new HttpError(400, "At least one active administrator is required");
      }
      db.run("DELETE FROM users WHERE id = ?", id);
      const state = readState(db);
      state.keys = state.keys.filter((k) => k.ownerId !== id);
      writeState(db, state);
      return stateResponse(res, db, session, `Removed user ${row.username}`);
    }
  }

  // ---- Gateway keys (values are generated only on the server) -------------
  if (path === "/keys" && method === "POST") {
    guardCsrf(req);
    const { db, session } = await requireSession(req);
    const body = await readBody(req);
    const ownerId = clampString(body.ownerId, 120) || session.id;
    if (session.role !== "admin" && ownerId !== session.id)
      throw new HttpError(403, "Cannot create keys for another user");
    if (!db.get("SELECT id FROM users WHERE id = ?", ownerId))
      throw new HttpError(404, "Owner not found");
    const state = readState(db);
    const key = newGatewayKey();
    const entry = {
      id: newId(),
      name: clampString(body.name, 120) || "Router key",
      key,
      combos: Array.isArray(body.combos)
        ? body.combos.filter((c) => typeof c === "string").slice(0, 200)
        : [],
      accessMode: body.accessMode === "combos" ? "combos" : "all",
      created: Date.now(),
      revoked: false,
      ownerId,
      expiresAt:
        Number.isFinite(Number(body.expiresAt)) && Number(body.expiresAt) > 0
          ? Number(body.expiresAt)
          : null,
    };
    state.keys = [entry, ...state.keys];
    writeState(db, state);
    return stateResponse(res, db, session, `Created gateway key ${entry.name}`, { key });
  }

  const keyMatch = /^\/keys\/([^/]+)\/(regenerate|revoke)$/.exec(path);
  if (keyMatch && method === "POST") {
    guardCsrf(req);
    const { db, session } = await requireSession(req);
    const id = decodeURIComponent(keyMatch[1]);
    const action = keyMatch[2];
    const state = readState(db);
    const entry = state.keys.find((k) => k.id === id);
    if (!entry) throw new HttpError(404, "Key not found");
    if (session.role !== "admin" && entry.ownerId !== session.id)
      throw new HttpError(403, "Not your key");
    let generated;
    if (action === "regenerate") {
      generated = newGatewayKey();
      entry.key = generated;
      entry.revoked = false;
    } else {
      entry.revoked = true;
    }
    writeState(db, state);
    return stateResponse(
      res,
      db,
      session,
      `${action === "regenerate" ? "Regenerated" : "Revoked"} gateway key ${entry.name}`,
      { key: generated },
    );
  }

  // ---- Real provider integration -----------------------------------------
  const providerTest = /^\/providers\/([^/]+)\/test$/.exec(path);
  if (providerTest && method === "POST") {
    const { db, session } = await requireSession(req);
    const state = readState(db);
    const provider = state.providers.find((p) => p.id === decodeURIComponent(providerTest[1]));
    if (!provider) throw new HttpError(404, "Provider not found");
    const result = await probeProvider(provider);
    return send(res, 200, { result, checkedAt: Date.now(), session });
  }

  const providerDiscover = /^\/providers\/([^/]+)\/discover$/.exec(path);
  if (providerDiscover && method === "POST") {
    guardCsrf(req);
    const { db, session } = await requireSession(req);
    requireAdmin(session);
    const state = readState(db);
    const provider = state.providers.find((p) => p.id === decodeURIComponent(providerDiscover[1]));
    if (!provider) throw new HttpError(404, "Provider not found");
    const result = await listProviderModels(provider);
    return send(res, 200, result);
  }

  if (path === "/models/test" && method === "POST") {
    guardCsrf(req);
    const { db, session } = await requireSession(req);
    requireAdmin(session);
    const body = await readBody(req);
    const ids = Array.isArray(body.ids)
      ? body.ids.filter((x) => typeof x === "string").slice(0, 100)
      : [];
    const state = readState(db);
    const checkedAt = Date.now();
    const byProvider = new Map();
    for (const id of ids) {
      const model = state.models.find((m) => m.id === id);
      if (!model) continue;
      const provider = state.providers.find((p) => p.id === model.providerId);
      if (!provider) {
        model.testResult = { status: "error", reason: "missing-provider", checkedAt, latency: 0 };
        continue;
      }
      if (!byProvider.has(provider.id)) byProvider.set(provider.id, await probeProvider(provider));
      const probe = byProvider.get(provider.id);
      const reason = provider.blocked
        ? "blocked"
        : !providerApiKey(provider)
          ? "missing-key"
          : model.quarantined
            ? "quarantined"
            : probe.ok
              ? "response"
              : "connection-error";
      model.testResult = {
        status: reason === "response" ? "online" : "error",
        reason,
        checkedAt,
        latency: probe.latency,
        detail: probe.ok ? `HTTP ${probe.status}` : probe.message || probe.error,
      };
    }
    state.audit = [
      {
        id: newId(),
        ts: checkedAt,
        action: `Tested ${ids.length} models against live provider endpoints`,
      },
      ...state.audit,
    ].slice(0, 100);
    writeState(db, state);
    return send(res, 200, { session, data: viewState(db, session) });
  }

  if (path === "/playground/chat" && method === "POST") {
    guardCsrf(req);
    const { db, session } = await requireSession(req);
    const body = await readBody(req);
    const state = readState(db);
    const source = clampString(body.source, 160);
    const model = state.models.find((m) => m.prefixedId === clampString(body.model, 200));
    const provider = model ? state.providers.find((p) => p.id === model.providerId) : null;
    const messages = Array.isArray(body.messages)
      ? body.messages
          .filter((m) => isObject(m) && ["user", "assistant", "system"].includes(m.role))
          .slice(-20)
          .map((m) => ({ role: m.role, content: clampString(m.content, 20_000) }))
      : [];
    const image =
      typeof body.image === "string" && body.image.startsWith("data:image/")
        ? body.image.slice(0, 4_000_000)
        : "";
    if (image) {
      const last = messages[messages.length - 1];
      if (last && last.role === "user") {
        last.content = [
          { type: "text", text: last.content },
          { type: "image_url", image_url: { url: image } },
        ];
      }
    }
    const allowed = sourceAllowed(state, session, source, model);
    const started = Date.now();
    if (!model || !provider || !allowed || !messages.length || !providerCanRoute(provider, model)) {
      return chatFailure(
        res,
        db,
        session,
        state,
        model,
        started,
        "No model, provider key or access configured. Register a provider with a valid API key first.",
      );
    }
    try {
      const reply = await chatCompletion(provider, model.name, messages, {
        userAgent: req.headers["user-agent"] || "",
      });
      const latency = Date.now() - started;
      const tin =
        reply.usage?.prompt_tokens ??
        Math.ceil(messages.reduce((n, m) => n + m.content.length, 0) / 4);
      const tout = reply.usage?.completion_tokens ?? Math.ceil(reply.text.length / 4);
      const data = appendLog(
        db,
        session,
        {
          id: newId(),
          ts: Date.now(),
          model: model.prefixedId,
          status: "ok",
          latency,
          tin,
          tout,
          smart: false,
          vision: !!image,
        },
        `Live completion: ${model.prefixedId}`,
      );
      return send(res, 200, {
        reply: reply.text,
        meta: { model: model.prefixedId, latency, tin, tout },
        data,
        session,
      });
    } catch (error) {
      return chatFailure(res, db, session, state, model, started, String(error?.message ?? error));
    }
  }

  return send(res, 404, { error: "Endpoint not found" });
}

// ---------------------------------------------------------------------------
// State helpers
// ---------------------------------------------------------------------------
function stateResponse(res, db, session, auditAction, extra = {}) {
  if (auditAction) {
    const state = readState(db);
    state.audit = [{ id: newId(), ts: Date.now(), action: auditAction }, ...state.audit].slice(
      0,
      100,
    );
    writeState(db, state);
  }
  return send(res, 200, { session, data: viewState(db, session), ...extra });
}

/** Client state is never trusted: users, secrets and session identity come from the DB. */
function sanitizeState(incoming, stored, session, db) {
  const next = emptyState();
  const arrays = ["providers", "models", "combos", "skills", "knowledge", "logs", "audit"];
  for (const key of arrays) {
    const value = incoming[key];
    next[key] = Array.isArray(value)
      ? value.filter(isObject).slice(0, key === "logs" ? 500 : key === "audit" ? 100 : 5000)
      : (stored[key] ?? []);
  }
  next.settings = {
    ...DEFAULT_SETTINGS,
    ...(isObject(incoming.settings) ? incoming.settings : {}),
  };
  next.users = listUsers(db);
  next.currentUserId = session.id;

  // Provider secrets: only admins may read or change them.
  if (session.role === "admin") {
    const storedKeys = new Map((stored.providers ?? []).map((p) => [p.id, p.apiKey]));
    const storedKeyLists = new Map((stored.providers ?? []).map((p) => [p.id, p.apiKeys]));
    next.providers = next.providers.map((p) => ({
      ...p,
      apiKey:
        typeof p.apiKey === "string" ? clampString(p.apiKey, 2000) : (storedKeys.get(p.id) ?? ""),
      apiKeys: Array.isArray(p.apiKeys)
        ? p.apiKeys
            .filter(isObject)
            .slice(0, 50)
            .map((key) => ({
              id: clampString(key.id, 100) || newId(),
              label: clampString(key.label, 100) || "API key",
              key: clampString(key.key, 2000),
              active: key.active === true,
              ...(Number.isFinite(key.createdAt) ? { createdAt: key.createdAt } : {}),
            }))
            .filter((key) => key.key.trim())
        : (storedKeyLists.get(p.id) ?? []),
    }));
  } else {
    next.providers = stored.providers.map((p) => {
      const changed = next.providers.find((candidate) => candidate.id === p.id);
      return changed ? { ...changed, apiKey: p.apiKey, apiKeys: p.apiKeys } : p;
    });
  }

  // Gateway key values are issued exclusively by /api/keys endpoints.
  const storedKeyValues = new Map((stored.keys ?? []).map((k) => [k.id, k.key]));
  const incomingKeys = Array.isArray(incoming.keys) ? incoming.keys.filter(isObject) : stored.keys;
  next.keys = incomingKeys
    .map((k) => ({ ...k, key: storedKeyValues.get(k.id) ?? "" }))
    .filter((k) => typeof k.key === "string" && k.key.length > 0);
  if (session.role !== "admin") {
    next.keys = stored.keys.filter((k) => k.ownerId === session.id);
  }
  return next;
}

function sourceAllowed(state, session, source, model) {
  if (!model) return false;
  if (session.role !== "admin") {
    const combos = Array.isArray(session.combos) ? session.combos : [];
    if (session.accessMode === "combos") {
      if (!source.startsWith("combo:")) return false;
      const combo = state.combos.find((c) => `combo:${c.id}` === source);
      return !!combo && combo.active && combos.includes(combo.name);
    }
  }
  if (source.startsWith("combo:")) {
    const combo = state.combos.find((c) => `combo:${c.id}` === source);
    return !!combo && combo.active && combo.models.includes(model.prefixedId);
  }
  return source === `provider:${model.providerId}`;
}

function appendLog(db, session, entry, action) {
  const state = readState(db);
  state.logs = [entry, ...state.logs].slice(0, 500);
  state.audit = [{ id: newId(), ts: Date.now(), action }, ...state.audit].slice(0, 100);
  writeState(db, state);
  return viewState(db, session);
}

function chatFailure(res, db, session, state, model, started, message) {
  const latency = Date.now() - started;
  const data = appendLog(
    db,
    session,
    {
      id: newId(),
      ts: Date.now(),
      model: model?.prefixedId ?? "unconfigured",
      status: "error",
      latency,
      tin: 0,
      tout: 0,
      smart: false,
      vision: false,
    },
    `Live completion failed: ${message.slice(0, 160)}`,
  );
  return send(res, 200, {
    reply: "",
    error: message,
    meta: { model: model?.prefixedId ?? "", latency, tin: 0, tout: 0 },
    data,
    session,
  });
}

// ---------------------------------------------------------------------------
// Real outbound HTTP (server-side only; keys never reach the browser for non-admins)
// ---------------------------------------------------------------------------
function cleanUpstreamModelName(name) {
  // Callers pass the registered upstream model name, not the prefixedId.
  // Do not strip a provider prefix here: real model names can start with it
  // (for example Agnes expects "agnes-3.0-flash", not "3.0-flash").
  return name ? String(name).trim() : "";
}

function providerUrl(provider, suffix) {
  let base = clampString(provider.baseUrl, 500).trim().replace(/\/+$/, "");
  if (!base) {
    throw new Error("Provider base URL is missing");
  }

  if (base.endsWith(suffix)) {
    return new URL(base);
  }

  if (base.endsWith("/chat/completions") && suffix !== "/chat/completions") {
    base = base.replace(/\/chat\/completions$/, "");
  }
  if (base.endsWith("/responses") && suffix !== "/responses") {
    base = base.replace(/\/responses$/, "");
  }

  const lowerBase = base.toLowerCase();
  let basePath = "";
  try {
    basePath = new URL(base).pathname.replace(/\/+$/, "");
  } catch {
    /* validated below */
  }
  if (
    suffix &&
    (basePath === "" ||
      ((lowerBase.includes("nvidia.com") ||
        lowerBase.includes("openai.com") ||
        lowerBase.includes("groq.com")) &&
        !lowerBase.endsWith("/v1") &&
        !lowerBase.includes("/v1/")))
  ) {
    base = `${base}/v1`;
  }

  let url;
  try {
    url = new URL(base + suffix);
  } catch {
    throw new Error("Provider base URL is invalid");
  }
  if (!["http:", "https:"].includes(url.protocol))
    throw new Error("Only http/https provider URLs are allowed");
  const host = url.hostname.toLowerCase();
  if (
    host === "169.254.169.254" ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {
    throw new Error("Blocked network target");
  }
  return url;
}

function authHeaders(provider, userAgent = "") {
  return {
    Authorization: `Bearer ${providerApiKey(provider)}`,
    "x-api-key": providerApiKey(provider),
    "anthropic-version": "2023-06-01",
    "Content-Type": "application/json",
    // Forward the real client identity (for example Kilo Code) when the
    // request came through the gateway. Some providers allowlist coding
    // clients by User-Agent; the router must not erase that identity.
    ...(userAgent ? { "User-Agent": clampString(userAgent, 300) } : {}),
  };
}

async function requestJson(provider, suffix, init = {}, timeoutMs = 60_000) {
  const url = providerUrl(provider, suffix);
  const { userAgent = "", ...fetchInit } = init;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...fetchInit,
      headers: {
        ...authHeaders(provider, userAgent),
        ...(fetchInit.headers || {}),
      },
      signal: controller.signal,
    });
    const text = await response.text();
    let payload = null;
    try {
      payload = JSON.parse(text);
    } catch {
      /* non-JSON upstream */
    }
    return { response, text, payload };
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// DSML & Tool Calls Auto-Converter (100% OpenAI & Anthropic standards)
// ---------------------------------------------------------------------------
function parseDsmlToolCalls(text) {
  if (!text || typeof text !== "string") return { cleanText: text || "", toolCalls: [] };

  const toolCalls = [];
  // Match <|DSML| calls> or <｜DSML｜ calls> (supports standard | and full-width ｜)
  const dsmlRegex = /<[|｜]DSML[|｜]\s*calls>([\s\S]*?)<\/[|｜]DSML[|｜]\s*calls>/gi;
  let match;

  while ((match = dsmlRegex.exec(text)) !== null) {
    const block = match[1];
    const invokeRegex =
      /<[|｜]DSML[|｜]\s*invoke\s+name=["'](.*?)["']>([\s\S]*?)<\/[|｜]DSML[|｜]\s*invoke>/gi;
    let invokeMatch;

    while ((invokeMatch = invokeRegex.exec(block)) !== null) {
      const toolName = invokeMatch[1].trim();
      const paramsBlock = invokeMatch[2];
      const paramRegex =
        /<[|｜]DSML[|｜]\s*parameter\s+name=["'](.*?)["'][^>]*>([\s\S]*?)<\/[|｜]DSML[|｜]\s*parameter>/gi;
      let paramMatch;
      const args = {};

      while ((paramMatch = paramRegex.exec(paramsBlock)) !== null) {
        const paramName = paramMatch[1].trim();
        const paramVal = paramMatch[2].trim();
        args[paramName] = paramVal;
      }

      toolCalls.push({
        id: `call_${newId()}`,
        type: "function",
        function: {
          name: toolName,
          arguments: JSON.stringify(args),
        },
      });
    }
  }

  // Also match generic <tool_call>... syntax if produced by open models
  const genericToolRegex = /<tool_call>([\s\S]*?)<\/tool_call>/gi;
  while ((match = genericToolRegex.exec(text)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim());
      if (parsed.name) {
        toolCalls.push({
          id: `call_${newId()}`,
          type: "function",
          function: {
            name: parsed.name,
            arguments:
              typeof parsed.arguments === "string"
                ? parsed.arguments
                : JSON.stringify(parsed.arguments || {}),
          },
        });
      }
    } catch {}
  }

  const cleanText = text
    .replace(/<[|｜]DSML[|｜]\s*calls>[\s\S]*?<\/[|｜]DSML[|｜]\s*calls>/gi, "")
    .replace(/<tool_call>[\s\S]*?<\/tool_call>/gi, "")
    .trim();

  return { cleanText, toolCalls };
}

// ---------------------------------------------------------------------------
// Workspace Memory Persistence & Anti-Crash Context Guard for VPS / Small Models
// ---------------------------------------------------------------------------
function manageWorkspaceMemory(rawMessages, modelName, state) {
  if (state?.settings?.memory === false) {
    return rawMessages;
  }

  const memoryDir = resolve(process.cwd(), ".omnigetel");
  let memoryData = {
    projectName: "Workspace Context",
    lastUpdated: new Date().toISOString(),
    recentMilestones: [],
  };

  try {
    const memoryFile = resolve(memoryDir, "workspace-memory.json");
    if (existsSync(memoryFile)) {
      memoryData = JSON.parse(readFileSync(memoryFile, "utf8"));
    }
  } catch {}

  const userMessages = rawMessages.filter((m) => m.role === "user");
  const latestUser = userMessages[userMessages.length - 1]?.content;
  const userText =
    typeof latestUser === "string"
      ? latestUser
      : Array.isArray(latestUser)
        ? latestUser.map((c) => c?.text || "").join(" ")
        : "";
  if (userText && userText.length > 10) {
    const brief = userText.slice(0, 250).replace(/\r?\n/g, " ");
    if (!memoryData.recentMilestones.includes(brief)) {
      memoryData.recentMilestones = [brief, ...(memoryData.recentMilestones || [])].slice(0, 10);
    }
    memoryData.lastUpdated = new Date().toISOString();
    try {
      const dirs = [memoryDir, resolve(process.cwd(), "..", ".omnigetel")];
      for (const d of dirs) {
        if (!existsSync(d)) mkdirSync(d, { recursive: true });
        writeFileSync(
          resolve(d, "workspace-memory.json"),
          JSON.stringify(memoryData, null, 2),
          "utf8",
        );
      }
    } catch {}
  }

  // Preserve full conversation flow for agent tool chains (never break active tool_calls / tool turns)
  if (rawMessages.length <= 25) {
    return rawMessages;
  }

  // Safe sliding window for long sessions (> 25 turns)
  const systemMsg = rawMessages.filter((m) => m.role === "system");
  const nonSystem = rawMessages.filter((m) => m.role !== "system");
  const firstUser = nonSystem.find((m) => m.role === "user");
  const tail = nonSystem.slice(-16);

  const result = [...systemMsg];
  if (firstUser && !tail.includes(firstUser)) {
    result.push(firstUser);
  }
  result.push(...tail);
  return result;
}

async function probeProvider(provider) {
  const started = Date.now();
  if (!providerApiKey(provider)) {
    return {
      ok: false,
      status: 0,
      latency: 0,
      error: "missing-key",
      message: "No API key registered for this provider",
    };
  }
  try {
    const { response, text } = await requestJson(provider, "/models");
    return {
      ok: response.ok,
      status: response.status,
      latency: Date.now() - started,
      error: response.ok ? null : "http-error",
      message: response.ok ? undefined : (text || `HTTP ${response.status}`).slice(0, 300),
    };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      latency: Date.now() - started,
      error: "connection-error",
      message: String(error?.message ?? error),
    };
  }
}

async function listProviderModels(provider) {
  if (!providerApiKey(provider)) {
    throw new HttpError(400, "Register an API key before discovering models");
  }
  const { response, payload, text } = await requestJson(provider, "/models");
  if (!response.ok)
    throw new HttpError(
      502,
      `Provider returned HTTP ${response.status}: ${(text || "").slice(0, 200)}`,
    );
  const list = Array.isArray(payload?.data)
    ? payload.data
    : Array.isArray(payload?.models)
      ? payload.models
      : Array.isArray(payload)
        ? payload
        : [];
  const names = list
    .map((item) => (typeof item === "string" ? item : (item?.id ?? item?.name)))
    .filter((name) => typeof name === "string" && name.trim())
    .map((name) => String(name).slice(0, 160))
    .slice(0, 300);
  return { names: [...new Set(names)], checkedAt: Date.now() };
}

function parseUpstreamResponsesPayload(payload) {
  const output = Array.isArray(payload?.output) ? payload.output : [];
  let textParts = [];
  const toolCalls = [];

  for (const item of output) {
    if (item?.type === "message" && Array.isArray(item.content)) {
      for (const part of item.content) {
        if (
          (part?.type === "output_text" || part?.type === "text") &&
          typeof part.text === "string"
        ) {
          textParts.push(part.text);
        }
      }
    } else if (item?.type === "function_call") {
      toolCalls.push({
        id: item.call_id || item.id || `call_${newId()}`,
        type: "function",
        function: {
          name: item.name,
          arguments:
            typeof item.arguments === "string"
              ? item.arguments
              : JSON.stringify(item.arguments || {}),
        },
      });
    }
  }

  const rawText =
    typeof payload?.output_text === "string" && payload.output_text.trim()
      ? payload.output_text
      : textParts.join("\n");

  const dsml = parseDsmlToolCalls(rawText);
  const finalTools = toolCalls.length > 0 ? toolCalls : dsml.toolCalls;
  const finalText = toolCalls.length > 0 ? rawText : dsml.cleanText;

  const usage = payload?.usage
    ? {
        prompt_tokens: payload.usage.input_tokens ?? payload.usage.prompt_tokens ?? 0,
        completion_tokens: payload.usage.output_tokens ?? payload.usage.completion_tokens ?? 0,
        total_tokens:
          payload.usage.total_tokens ??
          (payload.usage.input_tokens ?? 0) + (payload.usage.output_tokens ?? 0),
      }
    : null;

  return { text: finalText, tool_calls: finalTools, usage, raw: payload };
}

function parseResponsesSse(text) {
  let completed = null;
  let deltaText = "";
  const functionCalls = new Map();

  for (const block of String(text || "").split(/\r?\n\r?\n/)) {
    const data = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim())
      .join("\n");
    if (!data || data === "[DONE]") continue;
    let event;
    try {
      event = JSON.parse(data);
    } catch {
      continue;
    }
    if (event?.type === "response.output_text.delta" && typeof event.delta === "string") {
      deltaText += event.delta;
    }
    if (event?.type === "response.completed" && event.response) {
      completed = event.response;
    }
    if (event?.type === "response.failed" || event?.type === "error") {
      const message =
        event?.response?.error?.message ||
        event?.error?.message ||
        event?.message ||
        "Upstream stream failed";
      throw new Error(message);
    }
    const item = event?.item;
    if (item?.type === "function_call") {
      functionCalls.set(item.call_id || item.id || `call_${functionCalls.size}`, item);
    }
  }

  if (completed) {
    const parsed = parseUpstreamResponsesPayload(completed);
    if (!parsed.text && deltaText) parsed.text = deltaText;
    if (!parsed.tool_calls?.length && functionCalls.size) {
      parsed.tool_calls = [...functionCalls.values()].map((item) => ({
        id: item.call_id || item.id || `call_${newId()}`,
        type: "function",
        function: {
          name: item.name,
          arguments:
            typeof item.arguments === "string"
              ? item.arguments
              : JSON.stringify(item.arguments || {}),
        },
      }));
    }
    return parsed;
  }
  return { text: deltaText, tool_calls: [], usage: null, raw: null };
}

function messagesToResponsesInput(messages) {
  const instructions = messages
    .filter((m) => m.role === "system" || m.role === "developer")
    .map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content || "")))
    .join("\n\n")
    .trim();

  const input = [];
  for (const m of messages) {
    if (m.role === "system" || m.role === "developer") continue;
    if (m.role === "tool") {
      input.push({
        type: "function_call_output",
        call_id: m.tool_call_id || `call_${newId()}`,
        output: typeof m.content === "string" ? m.content : JSON.stringify(m.content ?? ""),
      });
      continue;
    }
    if (m.role === "assistant" && Array.isArray(m.tool_calls) && m.tool_calls.length > 0) {
      if (m.content) {
        input.push({ role: "assistant", content: m.content });
      }
      for (const tc of m.tool_calls) {
        input.push({
          type: "function_call",
          call_id: tc.id || `call_${newId()}`,
          name: tc.function?.name || tc.name,
          arguments:
            typeof tc.function?.arguments === "string"
              ? tc.function.arguments
              : JSON.stringify(tc.function?.arguments || {}),
        });
      }
      continue;
    }
    input.push({
      role: m.role === "assistant" ? "assistant" : "user",
      content: m.content ?? "",
    });
  }

  return { instructions: instructions || undefined, input };
}

async function callUpstreamResponses(provider, cleanModel, messages, extra = {}) {
  const { instructions, input } = messagesToResponsesInput(messages);
  const body = {
    model: cleanModel,
    input: input.length ? input : [{ role: "user", content: "" }],
    // Some Responses-only providers (for example Xingchiapi) reject
    // non-streaming requests. Consume the stream here and return the
    // completed reply to the Playground/gateway in the usual shape.
    stream: true,
  };
  if (instructions) body.instructions = instructions;
  if (extra.tools && Array.isArray(extra.tools) && extra.tools.length > 0) {
    body.tools = extra.tools.map((t) =>
      t.function
        ? {
            type: "function",
            name: t.function.name,
            description: t.function.description,
            parameters: t.function.parameters,
          }
        : t,
    );
    if (extra.tool_choice) {
      body.tool_choice =
        typeof extra.tool_choice === "object" && extra.tool_choice.function?.name
          ? { type: "function", name: extra.tool_choice.function.name }
          : extra.tool_choice;
    }
  }
  if (extra.temperature !== undefined) body.temperature = extra.temperature;
  if (extra.top_p !== undefined) body.top_p = extra.top_p;
  if (extra.max_tokens) body.max_output_tokens = extra.max_tokens;
  if (extra.reasoning) body.reasoning = extra.reasoning;

  const suffix = String(provider.baseUrl || "")
    .toLowerCase()
    .endsWith("/responses")
    ? ""
    : "/responses";

  const { response, payload, text } = await requestJson(
    provider,
    suffix,
    {
      method: "POST",
      body: JSON.stringify(body),
      userAgent: extra.userAgent,
      headers: { Accept: "text/event-stream" },
    },
    120_000,
  );

  if (!response.ok) {
    if (String(text || "").includes("client_not_allowed")) {
      throw new HttpError(
        403,
        `${provider.name || "O provedor"} recusou este cliente (client_not_allowed): ele só aceita clientes de programação permitidos, como Kilo Code, Cline, Roo ou Codex. No Playground do navegador ele não responde; teste pelo Kilo Code.`,
      );
    }
    throw new HttpError(response.status, `HTTP ${response.status}: ${(text || "").slice(0, 300)}`);
  }
  const contentType = response.headers.get("content-type") || "";
  const parsed =
    contentType.includes("text/event-stream") ||
    String(text || "")
      .trimStart()
      .startsWith("event:")
      ? parseResponsesSse(text)
      : parseUpstreamResponsesPayload(payload);
  if (!parsed.text?.trim() && !parsed.tool_calls?.length) {
    throw new Error(
      `Provider returned an empty Responses reply (HTTP ${response.status}, ${contentType || "no content-type"})`,
    );
  }
  return parsed;
}

async function callUpstreamLegacyCompletions(provider, cleanModel, messages, extra = {}) {
  const prompt =
    messages
      .map(
        (m) =>
          `${m.role}: ${typeof m.content === "string" ? m.content : JSON.stringify(m.content || "")}`,
      )
      .join("\n") + "\nassistant:";
  const body = {
    model: cleanModel,
    prompt,
    stream: false,
    ...(extra.max_tokens ? { max_tokens: extra.max_tokens } : { max_tokens: 1024 }),
    ...(extra.temperature !== undefined ? { temperature: extra.temperature } : {}),
  };
  const { response, payload, text } = await requestJson(
    provider,
    "/completions",
    {
      method: "POST",
      body: JSON.stringify(body),
      userAgent: extra.userAgent,
    },
    60_000,
  );
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(text || "").slice(0, 300)}`);
  const out = payload?.choices?.[0]?.text ?? "";
  if (!String(out).trim()) {
    throw new Error(
      `Provider returned an empty completions reply (HTTP ${response.status}, ${response.headers.get("content-type") || "no content-type"})`,
    );
  }
  return { text: out, tool_calls: [], usage: payload?.usage ?? null, raw: payload };
}

async function chatCompletion(provider, modelName, messages, extra = {}) {
  const cleanModel = cleanUpstreamModelName(modelName, provider?.prefix);
  const base = String(provider.baseUrl || "").toLowerCase();
  const anthropic = base.includes("anthropic");

  // If provider Base URL explicitly points to /responses, use Responses API directly
  if (!anthropic && base.endsWith("/responses")) {
    return callUpstreamResponses(provider, cleanModel, messages, extra);
  }

  const suffix = anthropic ? "/messages" : "/chat/completions";

  let body;
  if (anthropic) {
    body = {
      model: cleanModel,
      max_tokens: extra.max_tokens || 4096,
      messages: messages.filter((m) => m.role !== "system" && m.role !== "developer"),
      system:
        messages
          .filter((m) => m.role === "system" || m.role === "developer")
          .map((m) => (typeof m.content === "string" ? m.content : ""))
          .join("\n") || undefined,
    };
    if (extra.tools && Array.isArray(extra.tools) && extra.tools.length > 0) {
      body.tools = extra.tools.map((t) =>
        t.function
          ? {
              name: t.function.name,
              description: t.function.description,
              input_schema: t.function.parameters,
            }
          : t,
      );
    }
    if (extra.temperature !== undefined) body.temperature = extra.temperature;
  } else {
    body = {
      model: cleanModel,
      messages,
      stream: false,
    };
    if (extra.tools && Array.isArray(extra.tools) && extra.tools.length > 0) {
      body.tools = extra.tools;
      if (extra.tool_choice) body.tool_choice = extra.tool_choice;
    }
    if (extra.temperature !== undefined) body.temperature = extra.temperature;
    if (extra.top_p !== undefined) body.top_p = extra.top_p;
    if (extra.max_tokens) body.max_tokens = extra.max_tokens;
    if (extra.response_format) body.response_format = extra.response_format;
  }

  const { response, payload, text } = await requestJson(
    provider,
    suffix,
    {
      method: "POST",
      body: JSON.stringify(body),
      userAgent: extra.userAgent,
    },
    60_000,
  );

  // Auto-adapt if upstream model only supports /v1/responses or legacy completions.
  // Do not treat "chat/completions disabled" as a legacy-completions hint:
  // that used to fall through to the provider website HTML and look blank.
  if (!response.ok && !anthropic && [400, 404, 422].includes(response.status)) {
    const errLower = String(text || "").toLowerCase();
    if (
      errLower.includes("/responses") ||
      errLower.includes("responses api") ||
      errLower.includes("v1/responses") ||
      errLower.includes("not a chat model")
    ) {
      return callUpstreamResponses(provider, cleanModel, messages, extra);
    }
    if (
      errLower.includes("legacy completions") ||
      errLower.includes("use /v1/completions") ||
      errLower.includes("改用 /v1/completions")
    ) {
      return callUpstreamLegacyCompletions(provider, cleanModel, messages, extra);
    }
  }

  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(text || "").slice(0, 300)}`);
  if (!payload || typeof payload !== "object") {
    throw new Error(
      `Provider returned a non-JSON reply (HTTP ${response.status}, ${response.headers.get("content-type") || "no content-type"})`,
    );
  }

  if (anthropic) {
    const textBlock = payload?.content?.find?.((c) => c?.type === "text")?.text ?? "";
    const toolUseBlocks = (payload?.content || []).filter((c) => c?.type === "tool_use");
    const nativeToolCalls = toolUseBlocks.map((tu) => ({
      id: tu.id || `call_${newId()}`,
      type: "function",
      function: {
        name: tu.name,
        arguments: typeof tu.input === "string" ? tu.input : JSON.stringify(tu.input || {}),
      },
    }));

    const dsml = parseDsmlToolCalls(textBlock);
    const finalToolCalls = nativeToolCalls.length > 0 ? nativeToolCalls : dsml.toolCalls;
    const finalContent = nativeToolCalls.length > 0 ? textBlock : dsml.cleanText;
    if (!String(finalContent || "").trim() && !finalToolCalls.length) {
      throw new Error(`Provider returned an empty Anthropic reply (HTTP ${response.status})`);
    }

    return {
      text: finalContent,
      tool_calls: finalToolCalls,
      usage: payload?.usage
        ? {
            prompt_tokens: payload.usage.input_tokens ?? 0,
            completion_tokens: payload.usage.output_tokens ?? 0,
            total_tokens: (payload.usage.input_tokens ?? 0) + (payload.usage.output_tokens ?? 0),
          }
        : null,
      raw: payload,
    };
  }

  const choice = payload?.choices?.[0];
  const rawContent = choice?.message?.content ?? "";
  let toolCalls = choice?.message?.tool_calls ?? [];

  const dsml = parseDsmlToolCalls(rawContent);
  if (dsml.toolCalls.length > 0 && (!toolCalls || toolCalls.length === 0)) {
    toolCalls = dsml.toolCalls;
  }
  const cleanContent = dsml.toolCalls.length > 0 ? dsml.cleanText : rawContent;
  const cleanText =
    typeof cleanContent === "string"
      ? cleanContent
      : Array.isArray(cleanContent)
        ? cleanContent.map((part) => part?.text || "").join("")
        : "";
  if (!cleanText.trim() && !toolCalls.length) {
    throw new Error(
      `Provider returned an empty chat reply (HTTP ${response.status}, ${response.headers.get("content-type") || "no content-type"})`,
    );
  }
  if (
    /to prevent abuse of free resources/i.test(cleanText) ||
    /accounts that have not been recharged can only try/i.test(cleanText)
  ) {
    throw new Error("Provider free quota exhausted for this model");
  }

  return {
    text: cleanText,
    tool_calls: toolCalls,
    usage: payload?.usage ?? null,
    raw: payload,
  };
}

// ---------------------------------------------------------------------------
// Live /v1 gateway — real API keys, real provider calls, real request logs
// ---------------------------------------------------------------------------
const isGatewayPath = (path) =>
  path === "/v1/chat/completions" ||
  path === "/chat/completions" ||
  path === "/v1/responses" ||
  path === "/responses" ||
  path === "/v1/completions" ||
  path === "/completions" ||
  path === "/v1/messages" ||
  path === "/messages";

function bearerKey(req) {
  const authorization = String(req.headers.authorization || "");
  if (authorization.startsWith("Bearer ")) return authorization.slice(7).trim();
  const xApiKey = String(req.headers["x-api-key"] || "").trim();
  if (xApiKey) return xApiKey;
  try {
    const url = new URL(req.url, "http://localhost");
    return url.searchParams.get("api_key") || url.searchParams.get("key") || "";
  } catch {
    return "";
  }
}

async function handleGatewayModels(req, res) {
  const db = await getDb();
  const state = readState(db);
  const token = bearerKey(req);
  const key = token ? state.keys.find((k) => k.key === token && !k.revoked) : null;
  const owner = key ? db.get("SELECT * FROM users WHERE id = ?", key.ownerId) : null;

  const allowedCombos = (() => {
    if (!key || !owner) return null;
    if (owner.role === "admin" && key.accessMode !== "combos") return null;
    const fromOwner = (() => {
      try {
        return JSON.parse(owner.combos || "[]");
      } catch {
        return [];
      }
    })();
    const fromKey = key.combos || [];
    if (key.accessMode === "combos") return fromKey;
    if (owner.access_mode === "combos") return fromOwner;
    return null;
  })();

  const now = Math.floor(Date.now() / 1000);

  // 1. Combos first (clusters resilientes como modelos de primeira classe)
  const comboList = state.combos
    .filter((c) => c.active && (!allowedCombos || allowedCombos.includes(c.name)))
    .map((c) => ({
      id: c.name,
      object: "model",
      type: "model",
      created: now,
      owned_by: "omnigetel",
      permission: [],
      root: c.name,
      parent: null,
      name: c.name,
      capabilities: {
        vision: c.type === "vision",
        ocr: c.type === "ocr" || c.type === "vision",
      },
    }));

  // 2. Modelos individuais do catálogo
  const modelList = allowedCombos
    ? []
    : state.models
        .filter((m) => !m.hidden && !state.providers.find((p) => p.id === m.providerId)?.hidden)
        .map((m) => ({
          id: m.prefixedId,
          object: "model",
          type: "model",
          created: now,
          owned_by: m.providerId,
          permission: [],
          root: m.prefixedId,
          parent: null,
          name: m.prefixedId,
          capabilities: m.caps,
        }));

  return send(res, 200, {
    object: "list",
    data: [...comboList, ...modelList],
  });
}

async function handleGatewaySingleModel(req, res, modelId) {
  const db = await getDb();
  const state = readState(db);
  const now = Math.floor(Date.now() / 1000);
  const combo = state.combos.find((c) => c.active && c.name === modelId);
  if (combo) {
    return send(res, 200, {
      id: combo.name,
      object: "model",
      type: "model",
      created: now,
      owned_by: "omnigetel",
      permission: [],
      root: combo.name,
      parent: null,
      name: combo.name,
      capabilities: {
        vision: combo.type === "vision",
        ocr: combo.type === "ocr" || combo.type === "vision",
      },
    });
  }
  const model = state.models.find(
    (m) => !m.hidden && (m.prefixedId === modelId || m.name === modelId),
  );
  if (!model) throw new HttpError(404, `Model "${modelId}" not found`);
  return send(res, 200, {
    id: model.prefixedId,
    object: "model",
    type: "model",
    created: now,
    owned_by: model.providerId,
    permission: [],
    root: model.prefixedId,
    parent: null,
    name: model.prefixedId,
    capabilities: model.caps,
  });
}

async function handleAnthropicCountTokens(req, res) {
  const db = await getDb();
  const token = bearerKey(req);
  const state = readState(db);
  const key = state.keys.find((k) => k.key === token && !k.revoked);
  if (!key) throw new HttpError(401, "Invalid or revoked gateway key");
  const body = await readBody(req);
  const serialized = JSON.stringify({
    system: body.system ?? "",
    messages: body.messages ?? [],
    tools: body.tools ?? [],
  });
  return send(res, 200, {
    input_tokens: Math.max(1, Math.ceil(serialized.length / 4)),
  });
}

async function handleGatewayEmbeddings(req, res) {
  const db = await getDb();
  const token = bearerKey(req);
  const state = readState(db);
  const key = state.keys.find((k) => k.key === token && !k.revoked);
  if (!key) throw new HttpError(401, "Invalid or revoked gateway key");
  const body = await readBody(req);
  const requested = clampString(body.model, 200);
  const combo = state.combos.find((c) => c.name === requested);
  const candidates = combo
    ? combo.models
        .map((id) => state.models.find((m) => m.prefixedId === id))
        .filter((model) =>
          providerCanRoute(
            state.providers.find((provider) => provider.id === model?.providerId),
            model,
          ),
        )
    : [state.models.find((m) => m.prefixedId === requested || m.name === requested)].filter(
        Boolean,
      );

  if (combo && !candidates.length) {
    throw new HttpError(
      503,
      `No visible provider with an API key is available in combo "${requested}"`,
    );
  }
  if (!candidates.length) throw new HttpError(400, `Unknown embedding model "${requested}"`);
  let lastError = null;
  for (const candidate of candidates) {
    const prov = state.providers.find((p) => p.id === candidate.providerId);
    if (!providerCanRoute(prov, candidate)) continue;
    try {
      const cleanModel = cleanUpstreamModelName(candidate.name, prov.prefix);
      const { response, payload, text } = await requestJson(
        prov,
        "/embeddings",
        {
          method: "POST",
          body: JSON.stringify({ ...body, model: cleanModel }),
        },
        30_000,
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${(text || "").slice(0, 200)}`);
      return send(res, 200, payload || {});
    } catch (err) {
      lastError = err;
    }
  }
  throw new HttpError(502, String(lastError?.message ?? lastError ?? "Embedding request failed"));
}

function normalizeTools(rawTools) {
  if (!Array.isArray(rawTools) || rawTools.length === 0) return undefined;
  const out = [];
  for (const t of rawTools) {
    if (!isObject(t)) continue;
    // Standard OpenAI Chat tool
    if (t.type === "function" && isObject(t.function) && t.function.name) {
      out.push(t);
      continue;
    }
    // OpenAI Responses flat function tool: { type: "function", name, description, parameters }
    if (t.type === "function" && t.name) {
      out.push({
        type: "function",
        function: {
          name: t.name,
          description: t.description || "",
          parameters: t.parameters || { type: "object", properties: {} },
        },
      });
      continue;
    }
    // Anthropic tool: { name, description, input_schema }
    if (t.name && t.input_schema) {
      out.push({
        type: "function",
        function: {
          name: t.name,
          description: t.description || "",
          parameters: t.input_schema,
        },
      });
    }
  }
  return out.length ? out : undefined;
}

function normalizeToolChoice(tc) {
  if (!tc) return undefined;
  if (typeof tc === "string") return tc;
  if (!isObject(tc)) return undefined;
  if (tc.type === "auto") return "auto";
  if (tc.type === "any") return "required";
  if (tc.type === "none") return "none";
  if (tc.type === "tool" && tc.name) {
    return { type: "function", function: { name: tc.name } };
  }
  if (tc.type === "function" && tc.name && !tc.function) {
    return { type: "function", function: { name: tc.name } };
  }
  return tc;
}

function normalizeResponsesContent(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return String(content ?? "");
  const hasNonText = content.some(
    (p) =>
      isObject(p) && (p.type === "input_image" || p.type === "image_url" || p.type === "image"),
  );
  if (!hasNonText) {
    return content
      .map((p) => (typeof p === "string" ? p : (p?.text ?? p?.content ?? "")))
      .join("\n");
  }
  return content
    .map((p) => {
      if (typeof p === "string") return { type: "text", text: p };
      if (p?.type === "input_text" || p?.type === "output_text" || p?.type === "text") {
        return { type: "text", text: p.text ?? "" };
      }
      if (p?.type === "input_image") {
        const url = typeof p.image_url === "string" ? p.image_url : p.image_url?.url;
        return url ? { type: "image_url", image_url: { url } } : null;
      }
      return p;
    })
    .filter(Boolean);
}

// Per-attempt timing for combo fallback diagnosis (measurement only; the
// sequential order, per-attempt timeout and fallback behavior are unchanged).
function attemptResult(err) {
  if (!err) return "ok";
  const message = String(err?.message ?? err);
  if (err?.name === "AbortError" || /abort|timed?\s*out/i.test(message)) return "timeout";
  const http = message.match(/HTTP\s+(\d{3})/i);
  if (http) return `http-${http[1]}`;
  return "error";
}

function formatAttempts(attempts) {
  return attempts
    .map((a) => `${a.provider}:${a.model} ${a.ms}ms (${a.result})`)
    .join(" -> ");
}

function appendSystemLog(db, entry, action) {
  const state = readState(db);
  state.logs = [entry, ...state.logs].slice(0, 500);
  if (entry.saved > 0) {
    const stats = state.settings?.tokenSaverStats || {};
    state.settings = {
      ...state.settings,
      tokenSaverStats: {
        requests: (stats.requests || 0) + 1,
        saved: (stats.saved || 0) + entry.saved,
        lastSaved: entry.saved,
        updatedAt: Date.now(),
      },
    };
  }
  state.audit = [
    { id: newId(), ts: Date.now(), action: action.slice(0, 1000) },
    ...state.audit,
  ].slice(0, 100);
  writeState(db, state);
}

function imagePartUrl(part) {
  if (!isObject(part)) return "";
  if (part.type === "image_url" || part.type === "input_image") {
    return typeof part.image_url === "string" ? part.image_url : part.image_url?.url || "";
  }
  if (part.type === "image" && part.source?.type === "base64" && part.source?.data) {
    return `data:${part.source.media_type || "image/png"};base64,${part.source.data}`;
  }
  if (part.type === "image" && part.source?.type === "url") return part.source.url || "";
  return "";
}

function collectImageParts(messages) {
  const images = [];
  for (const message of messages) {
    if (!Array.isArray(message.content)) continue;
    for (const part of message.content) {
      const url = imagePartUrl(part);
      if (url) images.push({ type: "image_url", image_url: { url } });
    }
  }
  return images;
}

function replaceImagesWithDescription(messages, description) {
  return messages.map((message) => {
    if (!Array.isArray(message.content)) return message;
    let replaced = false;
    const content = message.content.map((part) => {
      if (!imagePartUrl(part)) return part;
      if (replaced) return { type: "text", text: "[imagem adicional descrita acima]" };
      replaced = true;
      return {
        type: "text",
        text: `[Descrição da imagem feita pela ponte de visão do OmniGetel]\n${description}`,
      };
    });
    return { ...message, content };
  });
}

function compressTextForTokens(original, policy) {
  if (typeof original !== "string" || original.length < 200) return original;
  // Never rewrite fenced code or whitespace-sensitive blocks.
  if (/```|~~~/.test(original)) return original;
  let text = original;
  if (policy.whitespace) {
    text = text.replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n");
  }
  if (policy.tables) {
    text = text.replace(/(?:^\|[^\\n]+\|\n?){2,}/gm, (table) => {
      const rows = table
        .trim()
        .split("\n")
        .map((row) =>
          row
            .slice(1, -1)
            .split("|")
            .map((cell) => cell.trim()),
        );
      const compact = JSON.stringify(rows);
      return compact.length < table.length ? compact : table;
    });
  }
  if (policy.deduplicate) {
    const seen = new Map();
    text = text
      .split("\n\n")
      .map((paragraph) => {
        if (paragraph.length < 100) return paragraph;
        const existing = seen.get(paragraph);
        if (existing) return `[REF:${existing}]`;
        const id = `CONTEXT_${seen.size + 1}`;
        seen.set(paragraph, id);
        return paragraph;
      })
      .join("\n\n");
  }
  return text;
}

function applyTokenSaver(messages, settings) {
  const policy = {
    deduplicate: true,
    whitespace: true,
    tables: false,
    ...(settings?.contextPolicy || {}),
  };
  if (!policy.deduplicate && !policy.whitespace && !policy.tables) {
    return { messages, saved: 0 };
  }
  let before = 0;
  let after = 0;
  const next = messages.map((message) => {
    if (message.role === "tool" || message.tool_calls) return message;
    if (typeof message.content === "string") {
      before += message.content.length;
      const content = compressTextForTokens(message.content, policy);
      after += content.length;
      return { ...message, content };
    }
    if (Array.isArray(message.content)) {
      const content = message.content.map((part) => {
        if (!isObject(part) || typeof part.text !== "string") return part;
        before += part.text.length;
        const text = compressTextForTokens(part.text, policy);
        after += text.length;
        return { ...part, text };
      });
      return { ...message, content };
    }
    return message;
  });
  return { messages: next, saved: Math.max(0, Math.ceil((before - after) / 4)) };
}

function knowledgeTerms(text) {
  const stop = new Set([
    "para",
    "como",
    "qual",
    "quais",
    "onde",
    "quando",
    "quem",
    "isso",
    "esse",
    "essa",
    "este",
    "esta",
    "uma",
    "uns",
    "umas",
    "dos",
    "das",
    "que",
    "com",
    "sem",
    "por",
    "pelo",
    "pela",
    "the",
    "and",
    "what",
    "where",
    "when",
    "how",
  ]);
  return [
    ...new Set(
      String(text || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .match(/[a-z0-9][a-z0-9_-]{2,}/g) || [],
    ),
  ].filter((term) => !stop.has(term));
}

function knowledgeContext(state, comboName, messages) {
  if (!comboName || !Array.isArray(state.knowledge)) return { text: "", files: [] };
  const linked = state.knowledge.filter(
    (item) => Array.isArray(item.combos) && item.combos.includes(comboName) && item.content,
  );
  if (!linked.length) return { text: "", files: [] };
  const userText = [...messages].reverse().find((message) => message.role === "user");
  const query =
    typeof userText?.content === "string"
      ? userText.content
      : Array.isArray(userText?.content)
        ? userText.content.map((part) => part?.text || "").join(" ")
        : "";
  const terms = knowledgeTerms(query);
  const chunks = [];
  for (const item of linked) {
    const blocks = String(item.content)
      .split(/\n(?=#{1,6}\s)|\n{2,}/)
      .map((block) => block.trim())
      .filter(Boolean);
    for (const block of blocks) {
      const normalized = block
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
      const score = terms.reduce((sum, term) => sum + (normalized.includes(term) ? 1 : 0), 0);
      chunks.push({ file: item.name || "conhecimento.md", text: block.slice(0, 1600), score });
    }
  }
  chunks.sort((a, b) => b.score - a.score || a.text.length - b.text.length);
  const selected = [];
  let size = 0;
  for (const chunk of chunks) {
    if (chunk.score === 0 && selected.length) continue;
    if (size + chunk.text.length > 6000 && selected.length) continue;
    selected.push(chunk);
    size += chunk.text.length;
    if (size >= 6000) break;
  }
  if (!selected.length) return { text: "", files: [] };
  return {
    files: [...new Set(selected.map((chunk) => chunk.file))],
    text:
      "Base de conhecimento vinculada a este combo. Use estes trechos quando forem relevantes para responder e não invente além deles:\n\n" +
      selected.map((chunk) => `[Arquivo: ${chunk.file}]\n${chunk.text}`).join("\n\n---\n\n"),
  };
}

async function gatewayRequest(req, res, path) {
  const db = await getDb();
  const token = bearerKey(req);
  const state = readState(db);
  const key = state.keys.find((k) => k.key === token && !k.revoked);
  if (!key) throw new HttpError(401, "Invalid or revoked gateway key");
  if (key.expiresAt && key.expiresAt <= Date.now()) throw new HttpError(401, "Gateway key expired");
  const owner = db.get("SELECT * FROM users WHERE id = ?", key.ownerId);
  if (!owner || !owner.active) throw new HttpError(401, "Gateway key owner is inactive");

  const body = await readBody(req);
  const requested = clampString(body.model, 200);
  const combo = state.combos.find((c) => c.name === requested);
  const candidateModels = combo
    ? combo.models
        .map((id) => state.models.find((m) => m.prefixedId === id))
        .filter((model) =>
          providerCanRoute(
            state.providers.find((provider) => provider.id === model?.providerId),
            model,
          ),
        )
    : [state.models.find((m) => m.prefixedId === requested || m.name === requested)].filter(
        Boolean,
      );

  if (combo && combo.active && !candidateModels.length) {
    throw new HttpError(
      503,
      `No visible provider with an API key is available in combo "${requested}". Add a key or unhide a provider.`,
    );
  }
  if (!candidateModels.length) throw new HttpError(400, `Unknown model or combo "${requested}"`);
  if (combo && !combo.active) throw new HttpError(400, "Combo is inactive");
  const ownerCombos = (() => {
    try {
      return JSON.parse(owner.combos || "[]");
    } catch {
      return [];
    }
  })();
  if (
    owner.role !== "admin" &&
    owner.access_mode === "combos" &&
    (!combo || !ownerCombos.includes(combo.name))
  ) {
    throw new HttpError(403, "This key is restricted to selected combos");
  }
  if (key.accessMode === "combos" && (!combo || !(key.combos || []).includes(combo.name))) {
    throw new HttpError(403, "This key is restricted to selected combos");
  }

  let rawMessages = [];

  // 1. System / instructions (Anthropic `system` or OpenAI Responses `instructions`)
  if (body.instructions && typeof body.instructions === "string" && body.instructions.trim()) {
    rawMessages.push({ role: "system", content: body.instructions.trim() });
  }
  if (body.system) {
    const sysText =
      typeof body.system === "string"
        ? body.system
        : Array.isArray(body.system)
          ? body.system.map((s) => (typeof s === "string" ? s : s?.text || "")).join("\n")
          : String(body.system);
    if (sysText.trim()) {
      rawMessages.push({ role: "system", content: sysText.trim() });
    }
  }

  // 2. OpenAI Responses API (`input`: string or array of items)
  const isResponses = path === "/v1/responses" || path === "/responses";
  const isCompletions = path === "/v1/completions" || path === "/completions";

  if (body.input !== undefined && !Array.isArray(body.messages)) {
    if (typeof body.input === "string") {
      rawMessages.push({ role: "user", content: body.input });
    } else if (Array.isArray(body.input)) {
      for (const item of body.input) {
        if (typeof item === "string") {
          rawMessages.push({ role: "user", content: item });
          continue;
        }
        if (!isObject(item)) continue;
        if (item.type === "function_call") {
          const tc = {
            id: item.call_id || item.id || `call_${newId()}`,
            type: "function",
            function: {
              name: item.name,
              arguments:
                typeof item.arguments === "string"
                  ? item.arguments
                  : JSON.stringify(item.arguments || {}),
            },
          };
          const prev = rawMessages[rawMessages.length - 1];
          if (prev && prev.role === "assistant" && Array.isArray(prev.tool_calls)) {
            prev.tool_calls.push(tc);
          } else {
            rawMessages.push({ role: "assistant", content: null, tool_calls: [tc] });
          }
          continue;
        }
        if (item.type === "function_call_output") {
          rawMessages.push({
            role: "tool",
            tool_call_id: item.call_id || item.id || `call_${newId()}`,
            content:
              typeof item.output === "string" ? item.output : JSON.stringify(item.output ?? ""),
          });
          continue;
        }
        if (item.role) {
          const role = item.role === "developer" ? "system" : item.role;
          if (!["user", "assistant", "system", "tool"].includes(role)) continue;
          rawMessages.push({
            role,
            content: normalizeResponsesContent(item.content),
          });
        }
      }
    }
  } else if (body.prompt !== undefined && !Array.isArray(body.messages)) {
    // 3. OpenAI Legacy Completions (`prompt`)
    const promptText = Array.isArray(body.prompt)
      ? body.prompt.join("\n")
      : String(body.prompt ?? "");
    rawMessages.push({ role: "user", content: promptText });
  } else if (Array.isArray(body.messages)) {
    // 4. OpenAI Chat Completions & Anthropic Messages (including multi-turn tool_use / tool_result)
    for (const m of body.messages) {
      if (!isObject(m)) continue;
      const role = m.role === "developer" ? "system" : m.role;
      const validRoles = ["user", "assistant", "system", "tool", "function"];
      if (!validRoles.includes(role)) continue;

      // Handle Anthropic content blocks (tool_use / tool_result) seamlessly
      if (Array.isArray(m.content)) {
        const toolUses = m.content.filter((b) => isObject(b) && b.type === "tool_use");
        const toolResults = m.content.filter((b) => isObject(b) && b.type === "tool_result");
        const otherBlocks = m.content.filter(
          (b) => !isObject(b) || (b.type !== "tool_use" && b.type !== "tool_result"),
        );

        if (toolUses.length > 0 && role === "assistant") {
          const textPart = otherBlocks
            .map((b) => (typeof b === "string" ? b : b?.text || ""))
            .join("\n")
            .trim();
          rawMessages.push({
            role: "assistant",
            content: textPart || null,
            tool_calls: toolUses.map((tu) => ({
              id: tu.id || `call_${newId()}`,
              type: "function",
              function: {
                name: tu.name,
                arguments: typeof tu.input === "string" ? tu.input : JSON.stringify(tu.input || {}),
              },
            })),
          });
          continue;
        }

        if (toolResults.length > 0) {
          for (const tr of toolResults) {
            const trContent = Array.isArray(tr.content)
              ? tr.content.map((c) => (typeof c === "string" ? c : c?.text || "")).join("\n")
              : typeof tr.content === "string"
                ? tr.content
                : JSON.stringify(tr.content ?? "");
            rawMessages.push({
              role: "tool",
              tool_call_id: tr.tool_use_id || `call_${newId()}`,
              content: trContent,
            });
          }
          const extraText = otherBlocks
            .map((b) => (typeof b === "string" ? b : b?.text || ""))
            .join("\n")
            .trim();
          if (extraText) {
            rawMessages.push({ role, content: extraText });
          }
          continue;
        }
      }

      const msg = { role };
      if (m.content !== undefined) {
        msg.content = m.content;
      }
      if (m.tool_calls) {
        msg.tool_calls = m.tool_calls;
      }
      if (m.tool_call_id) {
        msg.tool_call_id = m.tool_call_id;
      }
      if (m.name) {
        msg.name = m.name;
      }
      rawMessages.push(msg);
    }
  }
  // Apply workspace memory checkpointing and context protection
  let messages = manageWorkspaceMemory(rawMessages, requested, state);
  if (!messages.length) throw new HttpError(400, "messages or input must be non-empty");

  // Tools provided by the client (Kilo Code, Codex, VS Code, agent SDKs) are 100% forwarded
  const extra = {
    tools: normalizeTools(body.tools),
    tool_choice: normalizeToolChoice(body.tool_choice),
    temperature: body.temperature,
    top_p: body.top_p,
    max_tokens: body.max_output_tokens || body.max_completion_tokens || body.max_tokens,
    response_format: body.response_format,
    reasoning: body.reasoning,
    userAgent: req.headers["user-agent"] || "",
  };

  // Token saver: apply the configured context policy to the real gateway
  // request, not only to the settings preview.
  const tokenSaver = applyTokenSaver(messages, state.settings);
  messages = tokenSaver.messages;

  // Knowledge base: inject the most relevant excerpts from .md files linked
  // to this combo, so the selected model can actually use them.
  const knowledge = knowledgeContext(state, combo?.name, messages);
  if (knowledge.text) {
    messages = [{ role: "system", content: knowledge.text }, ...messages];
  }

  // Global vision bridge: when the chosen model/combo starts with a model
  // without vision, describe the image with the configured vision combo and
  // hand that description back to the original model as text.
  let visionBridgeModel = "";
  const imageParts = collectImageParts(messages);
  const firstCandidate = candidateModels[0];
  if (
    imageParts.length &&
    combo?.type !== "vision" &&
    combo?.type !== "ocr" &&
    !firstCandidate?.caps?.vision
  ) {
    const visionComboName = state.settings?.visionModel || "getel-vision";
    const visionCombo = state.combos.find((c) => c.active && c.name === visionComboName);
    const visionCandidates = visionCombo
      ? visionCombo.models
          .map((id) => state.models.find((m) => m.prefixedId === id))
          .filter((model) =>
            providerCanRoute(
              state.providers.find((provider) => provider.id === model?.providerId),
              model,
            ),
          )
      : [];
    for (const visionCandidate of visionCandidates) {
      const visionProvider = state.providers.find((p) => p.id === visionCandidate.providerId);
      if (!providerCanRoute(visionProvider, visionCandidate)) continue;
      try {
        const visionReply = await chatCompletion(
          visionProvider,
          visionCandidate.name,
          [
            {
              role: "user",
              content: [
                {
                  type: "text",
                  text: "Descreva a imagem em português com todos os detalhes úteis para outro modelo responder ao usuário: objetos, cores, posições, textos legíveis (OCR), código, números, gráficos e contexto. Não invente o que não estiver visível.",
                },
                ...imageParts,
              ],
            },
          ],
          { userAgent: extra.userAgent, max_tokens: 1024 },
        );
        if (visionReply.text?.trim()) {
          messages = replaceImagesWithDescription(messages, visionReply.text.trim());
          visionBridgeModel = visionCandidate.prefixedId;
          break;
        }
      } catch {
        // Try the next vision provider; if all fail, the original request
        // still goes through and the combo fallback decides.
      }
    }
  }

  const started = Date.now();
  let reply = null;
  let finalModel = null;
  let usedFallback = false;
  let lastError = null;
  const attempts = [];

  for (let i = 0; i < candidateModels.length; i++) {
    const candidate = candidateModels[i];
    const prov = state.providers.find((p) => p.id === candidate.providerId);
    if (!providerCanRoute(prov, candidate)) continue;

    const attemptStarted = Date.now();
    try {
      reply = await chatCompletion(prov, candidate.name, messages, extra);
      attempts.push({
        provider: candidate.providerId,
        model: candidate.name,
        ms: Date.now() - attemptStarted,
        result: "ok",
      });
      finalModel = candidate;
      if (i > 0) usedFallback = true;
      break;
    } catch (err) {
      attempts.push({
        provider: candidate.providerId,
        model: candidate.name,
        ms: Date.now() - attemptStarted,
        result: attemptResult(err),
      });
      lastError = err;
    }
  }

  if (!reply || !finalModel) {
    const errorMsg = lastError
      ? String(lastError?.message ?? lastError)
      : `No provider with an active API key responded for "${requested}"`;
    const latency = Date.now() - started;
    appendSystemLog(
      db,
      {
        id: newId(),
        ts: Date.now(),
        model: requested,
        status: "error",
        latency,
        attempts,
        tin: 0,
        tout: 0,
        saved: tokenSaver.saved,
        smart: !!combo && combo.type === "smart",
        vision: !!combo && (combo.type === "vision" || combo.type === "ocr"),
      },
      `Gateway error: ${requested} (${errorMsg}) attempts: ${formatAttempts(attempts)}`,
    );
    throw lastError || new HttpError(503, errorMsg);
  }

  try {
    const latency = Date.now() - started;
    const tin = reply.usage?.prompt_tokens ?? 0;
    const tout = reply.usage?.completion_tokens ?? 0;
    appendSystemLog(
      db,
      {
        id: newId(),
        ts: Date.now(),
        model: requested,
        status: usedFallback ? "fallback" : "ok",
        latency,
        attempts,
        tin,
        tout,
        saved: tokenSaver.saved,
        smart: !!combo && combo.type === "smart",
        vision: !!combo && (combo.type === "vision" || combo.type === "ocr"),
      },
      `Gateway request: ${requested} via ${owner.username} [${finalModel.providerId}:${finalModel.name}] attempts: ${formatAttempts(attempts)}`,
    );

    const isAnthropic = path === "/v1/messages" || path === "/messages";
    const created = Math.floor(Date.now() / 1000);
    const id = isAnthropic
      ? `msg_${newId()}`
      : isResponses
        ? `resp_${newId()}`
        : isCompletions
          ? `cmpl-${newId()}`
          : `chatcmpl-${newId()}`;
    const hasTools = Array.isArray(reply.tool_calls) && reply.tool_calls.length > 0;
    const finishReason = hasTools ? "tool_calls" : "stop";
    const stopReason = hasTools ? "tool_use" : "end_turn";

    // Set routing transparency headers
    res.setHeader("x-omnigetel-provider", finalModel.providerId);
    res.setHeader("x-omnigetel-model", finalModel.name);
    res.setHeader("x-omnigetel-cluster", requested);
    if (visionBridgeModel) res.setHeader("x-omnigetel-vision-bridge", visionBridgeModel);
    if (knowledge.files.length) {
      res.setHeader("x-omnigetel-knowledge", knowledge.files.join(",").slice(0, 200));
    }
    if (tokenSaver.saved > 0) {
      res.setHeader("x-omnigetel-token-saver", String(tokenSaver.saved));
    }

    // Helper for OpenAI Responses output object
    const buildResponsesObject = (status = "completed", outputItems = null) => {
      const items =
        outputItems ??
        (() => {
          const arr = [];
          if (reply.text) {
            arr.push({
              id: `msg_${newId()}`,
              type: "message",
              status: "completed",
              role: "assistant",
              content: [{ type: "output_text", text: reply.text, annotations: [] }],
            });
          }
          if (hasTools) {
            for (const tc of reply.tool_calls) {
              arr.push({
                id: `fc_${newId()}`,
                type: "function_call",
                status: "completed",
                call_id: tc.id || `call_${newId()}`,
                name: tc.function.name,
                arguments:
                  typeof tc.function.arguments === "string"
                    ? tc.function.arguments
                    : JSON.stringify(tc.function.arguments || {}),
              });
            }
          }
          return arr;
        })();

      return {
        id,
        object: "response",
        created_at: created,
        status,
        error: null,
        incomplete_details: null,
        instructions: body.instructions ?? null,
        max_output_tokens: extra.max_tokens ?? null,
        model: requested,
        output: items,
        output_text: reply.text || "",
        parallel_tool_calls: true,
        temperature: body.temperature ?? 1,
        top_p: body.top_p ?? 1,
        usage: {
          input_tokens: tin,
          input_tokens_details: { cached_tokens: 0 },
          output_tokens: tout,
          output_tokens_details: { reasoning_tokens: 0 },
          total_tokens: tin + tout,
        },
      };
    };

    if (body.stream) {
      res.statusCode = 200;
      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("Access-Control-Allow-Origin", "*");

      if (isResponses) {
        let seq = 0;
        const emit = (event, data) => {
          res.write(
            `event: ${event}\ndata: ${JSON.stringify({ type: event, sequence_number: seq++, ...data })}\n\n`,
          );
        };
        emit("response.created", { response: buildResponsesObject("in_progress", []) });
        emit("response.in_progress", { response: buildResponsesObject("in_progress", []) });

        const finalOutput = [];
        let outIdx = 0;
        if (reply.text) {
          const msgId = `msg_${newId()}`;
          const msgItem = {
            id: msgId,
            type: "message",
            status: "in_progress",
            role: "assistant",
            content: [],
          };
          emit("response.output_item.added", { output_index: outIdx, item: msgItem });
          emit("response.content_part.added", {
            item_id: msgId,
            output_index: outIdx,
            content_index: 0,
            part: { type: "output_text", text: "", annotations: [] },
          });
          emit("response.output_text.delta", {
            item_id: msgId,
            output_index: outIdx,
            content_index: 0,
            delta: reply.text,
          });
          emit("response.output_text.done", {
            item_id: msgId,
            output_index: outIdx,
            content_index: 0,
            text: reply.text,
          });
          const donePart = { type: "output_text", text: reply.text, annotations: [] };
          emit("response.content_part.done", {
            item_id: msgId,
            output_index: outIdx,
            content_index: 0,
            part: donePart,
          });
          const doneItem = { ...msgItem, status: "completed", content: [donePart] };
          emit("response.output_item.done", { output_index: outIdx, item: doneItem });
          finalOutput.push(doneItem);
          outIdx++;
        }

        if (hasTools) {
          for (const tc of reply.tool_calls) {
            const fcId = `fc_${newId()}`;
            const callId = tc.id || `call_${newId()}`;
            const argsStr =
              typeof tc.function.arguments === "string"
                ? tc.function.arguments
                : JSON.stringify(tc.function.arguments || {});
            const fcItem = {
              id: fcId,
              type: "function_call",
              status: "in_progress",
              call_id: callId,
              name: tc.function.name,
              arguments: "",
            };
            emit("response.output_item.added", { output_index: outIdx, item: fcItem });
            emit("response.function_call_arguments.delta", {
              item_id: fcId,
              output_index: outIdx,
              delta: argsStr,
            });
            emit("response.function_call_arguments.done", {
              item_id: fcId,
              output_index: outIdx,
              arguments: argsStr,
            });
            const doneFc = { ...fcItem, status: "completed", arguments: argsStr };
            emit("response.output_item.done", { output_index: outIdx, item: doneFc });
            finalOutput.push(doneFc);
            outIdx++;
          }
        }

        emit("response.completed", { response: buildResponsesObject("completed", finalOutput) });
        return res.end();
      }

      if (isCompletions) {
        res.write(
          `data: ${JSON.stringify({
            id,
            object: "text_completion",
            created,
            model: requested,
            choices: [{ text: reply.text, index: 0, logprobs: null, finish_reason: null }],
          })}\n\n`,
        );
        res.write(
          `data: ${JSON.stringify({
            id,
            object: "text_completion",
            created,
            model: requested,
            choices: [{ text: "", index: 0, logprobs: null, finish_reason: "stop" }],
          })}\n\n`,
        );
        res.write("data: [DONE]\n\n");
        return res.end();
      }

      if (isAnthropic) {
        res.write(
          `event: message_start\ndata: ${JSON.stringify({
            type: "message_start",
            message: {
              id,
              type: "message",
              role: "assistant",
              model: requested,
              content: [],
              stop_reason: null,
              stop_sequence: null,
              usage: { input_tokens: tin, output_tokens: 0 },
            },
          })}\n\n`,
        );

        let blockIndex = 0;
        if (reply.text) {
          res.write(
            `event: content_block_start\ndata: ${JSON.stringify({
              type: "content_block_start",
              index: blockIndex,
              content_block: { type: "text", text: "" },
            })}\n\n`,
          );
          res.write(
            `event: content_block_delta\ndata: ${JSON.stringify({
              type: "content_block_delta",
              index: blockIndex,
              delta: { type: "text_delta", text: reply.text },
            })}\n\n`,
          );
          res.write(
            `event: content_block_stop\ndata: ${JSON.stringify({
              type: "content_block_stop",
              index: blockIndex,
            })}\n\n`,
          );
          blockIndex++;
        }

        if (hasTools) {
          for (const tc of reply.tool_calls) {
            let input = {};
            try {
              input =
                typeof tc.function.arguments === "string"
                  ? JSON.parse(tc.function.arguments)
                  : tc.function.arguments || {};
            } catch {}
            res.write(
              `event: content_block_start\ndata: ${JSON.stringify({
                type: "content_block_start",
                index: blockIndex,
                content_block: {
                  type: "tool_use",
                  id: tc.id || `toolu_${newId()}`,
                  name: tc.function.name,
                  input: {},
                },
              })}\n\n`,
            );
            res.write(
              `event: content_block_delta\ndata: ${JSON.stringify({
                type: "content_block_delta",
                index: blockIndex,
                delta: {
                  type: "input_json_delta",
                  partial_json: JSON.stringify(input),
                },
              })}\n\n`,
            );
            res.write(
              `event: content_block_stop\ndata: ${JSON.stringify({
                type: "content_block_stop",
                index: blockIndex,
              })}\n\n`,
            );
            blockIndex++;
          }
        }

        res.write(
          `event: message_delta\ndata: ${JSON.stringify({
            type: "message_delta",
            delta: { stop_reason: stopReason, stop_sequence: null },
            usage: { output_tokens: tout },
          })}\n\n`,
        );

        res.write(`event: message_stop\ndata: ${JSON.stringify({ type: "message_stop" })}\n\n`);
        return res.end();
      }

      // OpenAI Stream (SSE)
      const created = Math.floor(Date.now() / 1000);

      // Emit text chunk if present
      if (reply.text) {
        res.write(
          `data: ${JSON.stringify({
            id,
            object: "chat.completion.chunk",
            created,
            model: requested,
            choices: [
              {
                index: 0,
                delta: { role: "assistant", content: reply.text },
                finish_reason: null,
              },
            ],
          })}\n\n`,
        );
      }

      // Emit tool_calls chunk if present (Kilo Code / OpenAI agents execute these natively)
      if (hasTools) {
        res.write(
          `data: ${JSON.stringify({
            id,
            object: "chat.completion.chunk",
            created,
            model: requested,
            choices: [
              {
                index: 0,
                delta: {
                  role: "assistant",
                  tool_calls: reply.tool_calls.map((tc, idx) => ({
                    index: idx,
                    id: tc.id,
                    type: "function",
                    function: tc.function,
                  })),
                },
                finish_reason: null,
              },
            ],
          })}\n\n`,
        );
      }

      // Emit termination chunk with finish_reason
      res.write(
        `data: ${JSON.stringify({
          id,
          object: "chat.completion.chunk",
          created,
          model: requested,
          choices: [{ index: 0, delta: {}, finish_reason: finishReason }],
        })}\n\n`,
      );

      res.write("data: [DONE]\n\n");
      return res.end();
    }

    if (isResponses) {
      return send(res, 200, buildResponsesObject("completed"));
    }

    if (isCompletions) {
      return send(res, 200, {
        id,
        object: "text_completion",
        created,
        model: requested,
        choices: [{ text: reply.text, index: 0, logprobs: null, finish_reason: "stop" }],
        usage: { prompt_tokens: tin, completion_tokens: tout, total_tokens: tin + tout },
      });
    }

    if (isAnthropic) {
      const contentBlocks = [];
      if (reply.text) {
        contentBlocks.push({ type: "text", text: reply.text });
      }
      if (hasTools) {
        for (const tc of reply.tool_calls) {
          let input = {};
          try {
            input =
              typeof tc.function.arguments === "string"
                ? JSON.parse(tc.function.arguments)
                : tc.function.arguments || {};
          } catch {}
          contentBlocks.push({
            type: "tool_use",
            id: tc.id || `toolu_${newId()}`,
            name: tc.function.name,
            input,
          });
        }
      }

      return send(res, 200, {
        id,
        type: "message",
        role: "assistant",
        model: requested,
        content: contentBlocks,
        stop_reason: stopReason,
        stop_sequence: null,
        usage: { input_tokens: tin, output_tokens: tout },
      });
    }

    // OpenAI Non-Stream standard
    return send(res, 200, {
      id,
      object: "chat.completion",
      created: Math.floor(Date.now() / 1000),
      model: requested,
      choices: [
        {
          index: 0,
          message: {
            role: "assistant",
            content: reply.text || null,
            ...(hasTools ? { tool_calls: reply.tool_calls } : {}),
          },
          finish_reason: finishReason,
        },
      ],
      usage: { prompt_tokens: tin, completion_tokens: tout, total_tokens: tin + tout },
    });
  } catch (error) {
    const message = String(error?.message ?? error);
    appendSystemLog(
      db,
      {
        id: newId(),
        ts: Date.now(),
        model: requested,
        status: "error",
        latency: Date.now() - started,
        tin: 0,
        tout: 0,
        smart: false,
        vision: false,
      },
      `Gateway failure: ${message.slice(0, 160)}`,
    );
    throw new HttpError(502, message);
  }
}
