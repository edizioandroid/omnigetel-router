/**
 * Persistence layer — SQLite with WAL and concurrency PRAGMAs.
 * Runs on Node 22+ (`node:sqlite`) or Bun (`bun:sqlite`) through one adapter.
 * This file is server-only. Nothing here is ever bundled into the browser.
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";

/** Minimal .env loader so the API process does not depend on Vite's env injection. */
export function loadDotEnv() {
  const file = resolve(process.cwd(), ".env");
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (!match || match[1].startsWith("#")) continue;
    const key = match[1];
    let value = match[2] ?? "";
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

const DB_FILE = () => resolve(process.cwd(), process.env.ROUTER_DB_PATH || "data/router.db");

let dbPromise;

async function openDatabase() {
  const file = DB_FILE();
  mkdirSync(dirname(file), { recursive: true });

  const onBun = typeof globalThis.Bun !== "undefined";
  let raw;
  let prepare;
  if (onBun) {
    const { Database } = await import("bun:sqlite");
    raw = new Database(file, { create: true });
    prepare = (sql) => raw.query(sql);
  } else {
    const { DatabaseSync } = await import("node:sqlite");
    raw = new DatabaseSync(file);
    prepare = (sql) => raw.prepare(sql);
  }

  const db = {
    exec: (sql) => raw.exec(sql),
    get: (sql, ...params) => prepare(sql).get(...params) ?? null,
    all: (sql, ...params) => prepare(sql).all(...params) ?? [],
    run: (sql, ...params) => prepare(sql).run(...params),
  };

  // Mandatory WAL + high-concurrency PRAGMAs (SQLite standard).
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    PRAGMA cache_size = -20000;
    PRAGMA temp_store = MEMORY;
    PRAGMA mmap_size = 30000000000;
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS app_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      payload TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      name TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'operator',
      active INTEGER NOT NULL DEFAULT 1,
      access_mode TEXT NOT NULL DEFAULT 'all',
      combos TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);
  `);

  seedAdmin(db);
  return db;
}

export function getDb() {
  if (!dbPromise) dbPromise = openDatabase();
  return dbPromise;
}

/** First-run bootstrap. Credentials come from .env, never from client code. */
function seedAdmin(db) {
  const count = db.get("SELECT COUNT(*) AS n FROM users");
  if (count && count.n > 0) return;
  const username = (process.env.ADMIN_USER || "admin").trim();
  const password = process.env.ADMIN_PASSWORD || "admin123";
  const salt = randomBytes(16).toString("hex");
  db.run(
    `INSERT INTO users (id, username, password_hash, salt, name, email, role, active, access_mode, combos, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'admin', 1, 'all', '[]', ?)`,
    randomUUID(),
    username,
    hashPassword(password, salt),
    salt,
    "Administrator",
    "",
    Date.now(),
  );
}

// ---------------------------------------------------------------------------
// Crypto helpers
// ---------------------------------------------------------------------------
export function hashPassword(password, salt) {
  return scryptSync(String(password), salt, 64).toString("hex");
}

export function verifyPassword(password, salt, expected) {
  try {
    const actual = Buffer.from(hashPassword(password, salt), "hex");
    const target = Buffer.from(expected, "hex");
    return actual.length === target.length && timingSafeEqual(actual, target);
  } catch {
    return false;
  }
}

export const sha256 = (value) => createHash("sha256").update(value).digest("hex");
export const newId = () => randomUUID();
export const newSalt = () => randomBytes(16).toString("hex");
export const newSecret = () => randomBytes(32).toString("hex");
export const newGatewayKey = () => `sk-gw-${randomBytes(24).toString("hex")}`;

// ---------------------------------------------------------------------------
// State document
// ---------------------------------------------------------------------------
export const DEFAULT_SETTINGS = {
  orchestrator: false,
  tokenLevel: 70,
  visionModel: "getel-vision",
  ocrModel: "getel-vision",
  searchModel: "getel-auto",
  memory: true,
  reserve: 1024,
  interceptor: false,
};

const CATALOG_SEED = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), "catalog-seed.json"), "utf8"),
);

const clone = (value) => JSON.parse(JSON.stringify(value));

/**
 * The bundled providers, models and combos are a fixed catalog. Users add
 * their own API keys, may hide a fixed provider, and may create additional
 * providers/models/combos, but fixed catalog entries cannot be deleted or
 * rewritten through the state API.
 */
export function enforceFixedCatalog(state) {
  const currentProviders = Array.isArray(state.providers) ? state.providers : [];
  const currentModels = Array.isArray(state.models) ? state.models : [];
  const currentCombos = Array.isArray(state.combos) ? state.combos : [];

  const fixedProviders = CATALOG_SEED.providers.map((seed) => {
    const current = currentProviders.find((provider) => provider?.id === seed.id) ?? {};
    return {
      ...clone(seed),
      apiKey: typeof current.apiKey === "string" ? current.apiKey : "",
      apiKeys: Array.isArray(current.apiKeys) ? clone(current.apiKeys) : [],
      hidden: current.hidden === true,
      blocked: current.blocked === true,
      status: ["active", "inactive", "error"].includes(current.status)
        ? current.status
        : seed.status,
      ...(Number.isFinite(current.latency) ? { latency: current.latency } : {}),
    };
  });
  const fixedProviderIds = new Set(fixedProviders.map((provider) => provider.id));
  const fixedProviderPrefixes = new Set(fixedProviders.map((provider) => provider.prefix));
  const customProviders = currentProviders
    .filter(
      (provider) =>
        provider &&
        !fixedProviderIds.has(provider.id) &&
        !fixedProviderPrefixes.has(provider.prefix),
    )
    .map((provider) => ({ ...clone(provider), fixed: false }));

  const fixedModels = CATALOG_SEED.models.map((seed) => {
    const current = currentModels.find((model) => model?.id === seed.id) ?? {};
    return {
      ...clone(seed),
      hidden: current.hidden === true,
      quarantined:
        typeof current.quarantined === "boolean" ? current.quarantined : seed.quarantined,
      ...(current.testResult ? { testResult: clone(current.testResult) } : {}),
    };
  });
  const fixedModelIds = new Set(fixedModels.map((model) => model.id));
  const fixedModelPrefixedIds = new Set(fixedModels.map((model) => model.prefixedId));
  const customModels = currentModels
    .filter(
      (model) =>
        model && !fixedModelIds.has(model.id) && !fixedModelPrefixedIds.has(model.prefixedId),
    )
    .map((model) => ({ ...clone(model), fixed: false }));

  const fixedCombos = CATALOG_SEED.combos.map((seed) => clone(seed));
  const fixedComboIds = new Set(fixedCombos.map((combo) => combo.id));
  const fixedComboNames = new Set(fixedCombos.map((combo) => combo.name));
  const customCombos = currentCombos
    .filter((combo) => combo && !fixedComboIds.has(combo.id) && !fixedComboNames.has(combo.name))
    .map((combo) => ({ ...clone(combo), fixed: false }));

  return {
    ...state,
    providers: [...fixedProviders, ...customProviders],
    models: [...fixedModels, ...customModels],
    combos: [...fixedCombos, ...customCombos],
  };
}

/** Clean state: fixed catalog included, but no keys, users, logs or history. */
export function emptyState() {
  return enforceFixedCatalog({
    currentUserId: "",
    providers: [],
    models: [],
    combos: [],
    skills: [],
    knowledge: [],
    keys: [],
    users: [],
    logs: [],
    audit: [],
    settings: { ...DEFAULT_SETTINGS },
  });
}

export function readState(db) {
  const row = db.get("SELECT payload FROM app_state WHERE id = 1");
  if (!row) {
    const fresh = emptyState();
    writeState(db, fresh);
    return fresh;
  }
  try {
    const parsed = JSON.parse(row.payload);
    const base = emptyState();
    return enforceFixedCatalog({
      ...base,
      ...parsed,
      skills: [],
      settings: { ...base.settings, ...(parsed.settings ?? {}) },
    });
  } catch {
    const fresh = emptyState();
    writeState(db, fresh);
    return fresh;
  }
}

export function writeState(db, state) {
  const payload = JSON.stringify(enforceFixedCatalog(state));
  db.run(
    `INSERT INTO app_state (id, payload, updated_at) VALUES (1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`,
    payload,
    Date.now(),
  );
}

// ---------------------------------------------------------------------------
// Users / sessions
// ---------------------------------------------------------------------------
function parseCombos(value) {
  try {
    const parsed = JSON.parse(value || "[]");
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    name: row.name,
    email: row.email,
    role: row.role,
    active: !!row.active,
    accessMode: row.access_mode || "all",
    combos: parseCombos(row.combos),
  };
}

/** Operator projection used by the existing UI (`Data.users`). Never exposes hashes. */
export function operatorProjection(row) {
  const user = publicUser(row);
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    email: user.email,
    role: user.role,
    active: user.active,
    accessMode: user.accessMode,
    combos: user.combos,
  };
}

export function listUsers(db) {
  return db
    .all("SELECT * FROM users ORDER BY created_at ASC")
    .map(operatorProjection)
    .filter(Boolean);
}

export function getUserByUsername(db, username) {
  return db.get(
    "SELECT * FROM users WHERE lower(username) = lower(?)",
    String(username || "").trim(),
  );
}

export function createSession(db, userId) {
  const token = newSecret();
  const ttlHours = Number(process.env.SESSION_TTL_HOURS || 168);
  const now = Date.now();
  db.run(
    "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
    sha256(token),
    userId,
    now,
    now + ttlHours * 3600_000,
  );
  return token;
}

export function sessionFromToken(db, token) {
  if (!token) return null;
  const row = db.get(
    `SELECT u.*, s.expires_at AS session_expires_at FROM sessions s
     JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`,
    sha256(token),
  );
  if (!row || !row.active || row.session_expires_at <= Date.now()) {
    if (row) db.run("DELETE FROM sessions WHERE token_hash = ?", sha256(token));
    return null;
  }
  return publicUser(row);
}

/** State as seen by this specific authenticated user (server-enforced isolation). */
export function viewState(db, session) {
  const state = readState(db);
  const users = listUsers(db);
  state.currentUserId = session.id;
  if (session.role === "admin") {
    state.users = users;
    return state;
  }
  // Non-admins only ever receive their own account, their own keys and no secrets.
  state.users = users.filter((u) => u.id === session.id);
  state.keys = state.keys.filter((k) => k.ownerId === session.id);
  state.providers = state.providers.map((p) => ({ ...p, apiKey: "", apiKeys: [] }));
  state.audit = [];
  return state;
}
