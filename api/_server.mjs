var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// server/vercelApp.ts
import "dotenv/config";
import crypto9 from "crypto";
import express5 from "express";
import fs7 from "fs";
import multer4 from "multer";
import os6 from "os";
import {
  GoogleGenAI as GoogleGenAI4,
  ThinkingLevel as ThinkingLevel2,
  Type as Type3
} from "@google/genai";

// server/accountRouter.ts
import crypto5 from "crypto";
import express from "express";

// src/db/index.ts
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// src/db/schema.ts
var schema_exports = {};
__export(schema_exports, {
  chatMessages: () => chatMessages,
  chatMessagesRelations: () => chatMessagesRelations,
  chatSessions: () => chatSessions,
  chatSessionsRelations: () => chatSessionsRelations,
  emailOtpCodes: () => emailOtpCodes,
  userMemories: () => userMemories,
  userMemoriesRelations: () => userMemoriesRelations,
  userWorkspaceItems: () => userWorkspaceItems,
  userWorkspaceItemsRelations: () => userWorkspaceItemsRelations,
  users: () => users,
  usersRelations: () => usersRelations
});
import { relations } from "drizzle-orm";
import {
  bigint,
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex
} from "drizzle-orm/pg-core";
var users = pgTable("users", {
  id: serial("id").primaryKey(),
  uid: text("uid").notNull().unique(),
  email: text("email").notNull().unique(),
  username: text("username"),
  displayName: text("display_name").notNull().default(""),
  passwordHash: text("password_hash"),
  authProvider: text("auth_provider").notNull().default("email"),
  emailVerified: boolean("email_verified").notNull().default(false),
  onboardingComplete: boolean("onboarding_complete").notNull().default(false),
  roleTitle: text("role_title").notNull().default(""),
  bio: text("bio").notNull().default(""),
  preferredTheme: text("preferred_theme").notNull().default("dark"),
  preferredModel: text("preferred_model").notNull().default("gemini-3.1-flash-lite"),
  lastLoginAt: timestamp("last_login_at").defaultNow(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull()
}, (table) => [uniqueIndex("users_username_unique_idx").on(table.username)]);
var chatSessions = pgTable("chat_sessions", {
  id: text("id").primaryKey(),
  userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  title: text("title").notNull().default("New dialogue"),
  model: text("model").notNull().default("gemini-3.1-flash-lite"),
  thinkingLevel: text("thinking_level").notNull().default("auto"),
  useSearch: boolean("use_search").notNull().default(false),
  useUrlContext: boolean("use_url_context").notNull().default(false),
  systemInstruction: text("system_instruction").notNull().default(""),
  updatedAtMs: bigint("updated_at_ms", { mode: "number" }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var chatMessages = pgTable("chat_messages", {
  id: text("id").primaryKey(),
  sessionId: text("session_id").references(() => chatSessions.id, { onDelete: "cascade" }).notNull(),
  userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  role: text("role").notNull(),
  content: text("content").notNull().default(""),
  model: text("model"),
  sourcesJson: jsonb("sources_json").$type(),
  attachmentsMetaJson: jsonb("attachments_meta_json").$type(),
  createdAtMs: bigint("created_at_ms", { mode: "number" }).notNull()
});
var userMemories = pgTable("user_memories", {
  id: text("id").primaryKey(),
  userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  category: text("category").notNull().default("fact"),
  content: text("content").notNull(),
  source: text("source").notNull().default("user-taught"),
  reinforcements: integer("reinforcements").notNull().default(1),
  createdAtMs: bigint("created_at_ms", { mode: "number" }).notNull(),
  updatedAtMs: bigint("updated_at_ms", { mode: "number" }).notNull()
});
var userWorkspaceItems = pgTable("user_workspace_items", {
  id: text("id").primaryKey(),
  userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  workspace: text("workspace").notNull(),
  title: text("title").notNull().default(""),
  payloadJson: jsonb("payload_json").$type().notNull(),
  updatedAtMs: bigint("updated_at_ms", { mode: "number" }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var emailOtpCodes = pgTable("email_otp_codes", {
  email: text("email").primaryKey(),
  purpose: text("purpose").notNull().default("login"),
  codeHash: text("code_hash").notNull(),
  attempts: integer("attempts").notNull().default(0),
  expiresAtMs: bigint("expires_at_ms", { mode: "number" }).notNull(),
  lastSentAtMs: bigint("last_sent_at_ms", { mode: "number" }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull()
});
var usersRelations = relations(users, ({ many }) => ({
  chatSessions: many(chatSessions),
  chatMessages: many(chatMessages),
  memories: many(userMemories),
  workspaceItems: many(userWorkspaceItems)
}));
var chatSessionsRelations = relations(chatSessions, ({ one, many }) => ({
  user: one(users, {
    fields: [chatSessions.userId],
    references: [users.id]
  }),
  messages: many(chatMessages)
}));
var chatMessagesRelations = relations(chatMessages, ({ one }) => ({
  session: one(chatSessions, {
    fields: [chatMessages.sessionId],
    references: [chatSessions.id]
  }),
  user: one(users, {
    fields: [chatMessages.userId],
    references: [users.id]
  })
}));
var userMemoriesRelations = relations(userMemories, ({ one }) => ({
  user: one(users, {
    fields: [userMemories.userId],
    references: [users.id]
  })
}));
var userWorkspaceItemsRelations = relations(userWorkspaceItems, ({ one }) => ({
  user: one(users, {
    fields: [userWorkspaceItems.userId],
    references: [users.id]
  })
}));

// src/db/index.ts
function getConnectionString() {
  return (process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL || "").trim();
}
function isSqlConfigured() {
  if (getConnectionString()) return true;
  return Boolean(
    process.env.SQL_HOST && process.env.SQL_USER && process.env.SQL_PASSWORD && process.env.SQL_DB_NAME
  );
}
function isAccountStoreConfigured() {
  return isSqlConfigured() || !process.env.VERCEL;
}
var createPool = () => {
  if (!global._postgresPool) {
    const connStr = getConnectionString();
    const wantSsl = process.env.SQL_SSL === "true" || process.env.SQL_SSL !== "false" && Boolean(connStr) && !connStr.includes("localhost") && !connStr.includes("127.0.0.1");
    global._postgresPool = connStr ? new Pool({
      connectionString: connStr,
      ssl: wantSsl ? { rejectUnauthorized: false } : void 0,
      max: process.env.VERCEL ? 4 : 10,
      connectionTimeoutMillis: 15e3
    }) : new Pool({
      host: process.env.SQL_HOST,
      port: process.env.SQL_PORT ? Number(process.env.SQL_PORT) : void 0,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      ssl: process.env.SQL_SSL === "true" ? { rejectUnauthorized: false } : void 0,
      max: process.env.VERCEL ? 4 : 10,
      connectionTimeoutMillis: 15e3
    });
    global._postgresPool.on("error", (err) => {
      console.error("Unexpected error on idle SQL pool client:", err);
    });
  }
  return global._postgresPool;
};
var db = new Proxy(
  {},
  {
    get(_target, prop, receiver) {
      if (!global._drizzleDb) {
        global._drizzleDb = drizzle(createPool(), { schema: schema_exports });
      }
      const value = Reflect.get(global._drizzleDb, prop, receiver);
      return typeof value === "function" ? value.bind(global._drizzleDb) : value;
    }
  }
);

// src/db/users.ts
import crypto2 from "crypto";
import { and, desc, eq, ne, or } from "drizzle-orm";

// src/db/localAuthStore.ts
import crypto from "crypto";
import fs from "fs";
import path from "path";
var AUTH_STORAGE_DIR = path.resolve(process.cwd(), "storage", "auth");
var AUTH_STORAGE_FILE = path.join(AUTH_STORAGE_DIR, "accounts.json");
function createEmptyStore() {
  return {
    nextUserId: 1,
    users: [],
    otps: {},
    chats: {},
    memories: {},
    workspaces: {}
  };
}
function readStore() {
  if (!fs.existsSync(AUTH_STORAGE_DIR)) {
    fs.mkdirSync(AUTH_STORAGE_DIR, { recursive: true });
  }
  if (!fs.existsSync(AUTH_STORAGE_FILE)) {
    return createEmptyStore();
  }
  try {
    const raw = fs.readFileSync(AUTH_STORAGE_FILE, "utf8");
    const parsed = JSON.parse(raw);
    const empty = createEmptyStore();
    return {
      nextUserId: Number(parsed.nextUserId) || empty.nextUserId,
      users: Array.isArray(parsed.users) ? parsed.users : empty.users,
      otps: parsed.otps && typeof parsed.otps === "object" ? parsed.otps : empty.otps,
      chats: parsed.chats && typeof parsed.chats === "object" ? parsed.chats : empty.chats,
      memories: parsed.memories && typeof parsed.memories === "object" ? parsed.memories : empty.memories,
      workspaces: parsed.workspaces && typeof parsed.workspaces === "object" ? parsed.workspaces : empty.workspaces
    };
  } catch {
    return createEmptyStore();
  }
}
function writeStore(data) {
  if (!fs.existsSync(AUTH_STORAGE_DIR)) {
    fs.mkdirSync(AUTH_STORAGE_DIR, { recursive: true });
  }
  const tmpFile = `${AUTH_STORAGE_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmpFile, AUTH_STORAGE_FILE);
}
function toPublic(u) {
  return {
    id: u.id,
    uid: u.uid,
    email: u.email,
    username: u.username,
    displayName: u.displayName,
    authProvider: u.authProvider,
    emailVerified: u.emailVerified,
    onboardingComplete: u.onboardingComplete,
    hasPassword: Boolean(u.passwordHash),
    roleTitle: u.roleTitle,
    bio: u.bio,
    preferredTheme: u.preferredTheme,
    preferredModel: u.preferredModel,
    createdAt: u.createdAt
  };
}
function pickUsernameForStore(data, seed, pickUsername) {
  const taken = new Set(data.users.map((u) => u.username.toLowerCase()));
  return pickUsername(seed, taken);
}
function localIsUsernameAvailable(normalized, excludeUid) {
  const data = readStore();
  return !data.users.some(
    (u) => u.username.toLowerCase() === normalized && (!excludeUid || u.uid !== excludeUid)
  );
}
function localGetOrCreateUser(uid, email, displayName, authProvider, pickUsername) {
  const data = readStore();
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = displayName.trim().slice(0, 120);
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const existing = data.users.find((u) => u.uid === uid);
  if (existing) {
    existing.email = cleanEmail;
    if (!existing.username) {
      existing.username = pickUsernameForStore(
        data,
        cleanName || cleanEmail,
        pickUsername
      );
    }
    existing.emailVerified = true;
    existing.updatedAt = nowIso;
    writeStore(data);
    return toPublic(existing);
  }
  const created = {
    id: data.nextUserId++,
    uid,
    email: cleanEmail,
    username: pickUsernameForStore(data, cleanName || cleanEmail, pickUsername),
    displayName: cleanName || cleanEmail.split("@")[0] || "Metis User",
    passwordHash: null,
    authProvider,
    emailVerified: true,
    onboardingComplete: authProvider === "google",
    roleTitle: "",
    bio: "",
    preferredTheme: "dark",
    preferredModel: "gemini-3.1-flash-lite",
    createdAt: nowIso,
    updatedAt: nowIso
  };
  data.users.push(created);
  writeStore(data);
  return toPublic(created);
}
function localFindUserByEmail(email) {
  const cleanEmail = email.trim().toLowerCase();
  const found = readStore().users.find((u) => u.email === cleanEmail);
  return found ? toPublic(found) : null;
}
function localFindUserByIdentifier(identifier) {
  const clean = identifier.trim().toLowerCase().replace(/^@+/, "");
  if (!clean) return null;
  const found = readStore().users.find(
    (u) => u.username.toLowerCase() === clean || u.email === clean
  );
  return found ? toPublic(found) : null;
}
function localVerifyUserCredentials(identifier, password, verifyFn) {
  const clean = identifier.trim().toLowerCase().replace(/^@+/, "");
  if (!clean || !password) return null;
  const found = readStore().users.find(
    (u) => u.username.toLowerCase() === clean || u.email === clean
  );
  if (!found || !verifyFn(password, found.passwordHash)) return null;
  return toPublic(found);
}
function localGetEmailOtp(email) {
  const clean = email.trim().toLowerCase();
  return readStore().otps[clean] || null;
}
function localSaveEmailOtp(params) {
  const data = readStore();
  const clean = params.email.trim().toLowerCase();
  data.otps[clean] = {
    email: clean,
    purpose: params.purpose,
    codeHash: params.codeHash,
    attempts: 0,
    expiresAtMs: params.expiresAtMs,
    lastSentAtMs: params.lastSentAtMs
  };
  writeStore(data);
}
function localIncrementOtpAttempts(email, nextAttempts) {
  const data = readStore();
  const clean = email.trim().toLowerCase();
  if (data.otps[clean]) {
    data.otps[clean].attempts = nextAttempts;
    writeStore(data);
  }
}
function localDeleteEmailOtp(email) {
  const data = readStore();
  const clean = email.trim().toLowerCase();
  if (data.otps[clean]) {
    delete data.otps[clean];
    writeStore(data);
  }
}
function localCreateOrResumeOtpSignupUser(params, pickUsername) {
  const data = readStore();
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanName = (params.displayName || "").trim().slice(0, 120) || cleanEmail.split("@")[0] || "Metis User";
  const cleanRole = (params.roleTitle || "").trim().slice(0, 120);
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const existing = data.users.find((u) => u.email === cleanEmail);
  if (existing) {
    if (!existing.username) {
      existing.username = pickUsernameForStore(
        data,
        cleanName || cleanEmail,
        pickUsername
      );
    }
    if (!existing.displayName) existing.displayName = cleanName;
    if (!existing.roleTitle) existing.roleTitle = cleanRole;
    existing.emailVerified = true;
    existing.updatedAt = nowIso;
    writeStore(data);
    return toPublic(existing);
  }
  const created = {
    id: data.nextUserId++,
    uid: `email_${crypto.randomUUID()}`,
    email: cleanEmail,
    username: pickUsernameForStore(data, cleanName || cleanEmail, pickUsername),
    displayName: cleanName,
    passwordHash: null,
    authProvider: "email",
    emailVerified: true,
    onboardingComplete: false,
    roleTitle: cleanRole,
    bio: "",
    preferredTheme: "dark",
    preferredModel: "gemini-3.1-flash-lite",
    createdAt: nowIso,
    updatedAt: nowIso
  };
  data.users.push(created);
  writeStore(data);
  return toPublic(created);
}
function localMarkOtpLoginSuccess(email, pickUsername) {
  const data = readStore();
  const cleanEmail = email.trim().toLowerCase();
  const existing = data.users.find((u) => u.email === cleanEmail);
  if (!existing) return null;
  if (!existing.username) {
    existing.username = pickUsernameForStore(
      data,
      existing.displayName || existing.email,
      pickUsername
    );
  }
  existing.emailVerified = true;
  existing.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  writeStore(data);
  return toPublic(existing);
}
function localCompleteAccountSetup(params) {
  const data = readStore();
  const user = data.users.find((u) => u.uid === params.uid);
  if (!user) throw new Error("USER_NOT_FOUND");
  user.username = params.normalizedUsername;
  user.passwordHash = params.passwordHash;
  user.emailVerified = true;
  user.onboardingComplete = true;
  if (typeof params.displayName === "string" && params.displayName.trim()) {
    user.displayName = params.displayName.trim().slice(0, 120);
  }
  user.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  writeStore(data);
  return toPublic(user);
}
function localGetUserByUid(uid) {
  const found = readStore().users.find((u) => u.uid === uid);
  return found ? toPublic(found) : null;
}
function localUpdateUserProfileByUid(uid, patch) {
  const data = readStore();
  const user = data.users.find((u) => u.uid === uid);
  if (!user) return null;
  if (patch.normalizedUsername) user.username = patch.normalizedUsername;
  if (patch.passwordHash) {
    user.passwordHash = patch.passwordHash;
    user.onboardingComplete = true;
  }
  if (typeof patch.displayName === "string") {
    user.displayName = patch.displayName.trim().slice(0, 120);
  }
  if (typeof patch.roleTitle === "string") {
    user.roleTitle = patch.roleTitle.trim().slice(0, 120);
  }
  if (typeof patch.bio === "string") {
    user.bio = patch.bio.trim().slice(0, 600);
  }
  if (patch.preferredTheme === "dark" || patch.preferredTheme === "light") {
    user.preferredTheme = patch.preferredTheme;
  }
  if (typeof patch.preferredModel === "string" && patch.preferredModel.trim()) {
    user.preferredModel = patch.preferredModel.trim().slice(0, 64);
  }
  user.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  writeStore(data);
  return toPublic(user);
}
function localGetUserChats(uid) {
  const list = readStore().chats[uid] || [];
  return [...list].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 40);
}
function localUpsertUserChat(uid, session) {
  const data = readStore();
  const list = data.chats[uid] || [];
  const next = list.filter((s) => s.id !== session.id);
  next.unshift({
    ...session,
    messages: (session.messages || []).slice(-120)
  });
  data.chats[uid] = next.slice(0, 40);
  writeStore(data);
}
function localDeleteUserChat(uid, sessionId) {
  const data = readStore();
  data.chats[uid] = (data.chats[uid] || []).filter((s) => s.id !== sessionId);
  writeStore(data);
}
function localGetUserMemories(uid) {
  const list = readStore().memories[uid] || [];
  return [...list].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 80);
}
function localSyncUserMemories(uid, items) {
  const data = readStore();
  const map = /* @__PURE__ */ new Map();
  for (const existing of data.memories[uid] || []) {
    map.set(existing.id, existing);
  }
  for (const item of items.slice(0, 80)) {
    if (!item.id || !item.content?.trim()) continue;
    map.set(item.id, item);
  }
  data.memories[uid] = Array.from(map.values()).slice(0, 80);
  writeStore(data);
}
function localDeleteUserMemory(uid, memoryId) {
  const data = readStore();
  data.memories[uid] = (data.memories[uid] || []).filter(
    (m) => m.id !== memoryId
  );
  writeStore(data);
}
function localListWorkspaceItems(uid, workspace) {
  const list = readStore().workspaces[uid] || [];
  return list.filter((i) => !workspace || i.workspace === workspace).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 60);
}
function localUpsertWorkspaceItem(uid, item) {
  const data = readStore();
  const list = data.workspaces[uid] || [];
  const next = list.filter((i) => i.id !== item.id);
  next.unshift({
    id: item.id,
    workspace: item.workspace,
    title: item.title || "Untitled",
    payload: item.payload,
    updatedAt: Number(item.updatedAt) || Date.now()
  });
  data.workspaces[uid] = next.slice(0, 60);
  writeStore(data);
}
function localDeleteWorkspaceItem(uid, itemId) {
  const data = readStore();
  data.workspaces[uid] = (data.workspaces[uid] || []).filter(
    (i) => i.id !== itemId
  );
  writeStore(data);
}

// src/db/users.ts
var USERNAME_RE = /^[a-z0-9_]{3,30}$/;
var RESERVED_USERNAMES = /* @__PURE__ */ new Set([
  "admin",
  "administrator",
  "root",
  "system",
  "support",
  "metis",
  "api",
  "auth",
  "guest",
  "null",
  "undefined"
]);
function normalizeUsername(raw) {
  return String(raw || "").trim().toLowerCase().replace(/^@+/, "");
}
function validateUsernameFormat(raw) {
  const normalized = normalizeUsername(raw);
  if (normalized.length < 3 || normalized.length > 30) {
    return {
      valid: false,
      normalized,
      reason: "Username must be 3 to 30 characters long."
    };
  }
  if (!USERNAME_RE.test(normalized)) {
    return {
      valid: false,
      normalized,
      reason: "Use only lowercase letters, numbers, and underscores."
    };
  }
  if (RESERVED_USERNAMES.has(normalized)) {
    return {
      valid: false,
      normalized,
      reason: "This username is reserved. Please choose another."
    };
  }
  return { valid: true, normalized };
}
function hashPassword(password) {
  const salt = crypto2.randomBytes(16).toString("hex");
  const derived = crypto2.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, expectedHex] = storedHash.split(":");
  if (!salt || !expectedHex) return false;
  const derived = crypto2.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto2.timingSafeEqual(derived, expected);
}
function toPublicProfile(row) {
  return {
    id: row.id,
    uid: row.uid,
    email: row.email,
    username: row.username || "",
    displayName: row.displayName || "",
    authProvider: row.authProvider || "email",
    emailVerified: Boolean(row.emailVerified),
    onboardingComplete: Boolean(row.onboardingComplete),
    hasPassword: Boolean(row.passwordHash),
    roleTitle: row.roleTitle || "",
    bio: row.bio || "",
    preferredTheme: row.preferredTheme || "dark",
    preferredModel: row.preferredModel || "gemini-3.1-flash-lite",
    createdAt: row.createdAt ? row.createdAt.toISOString() : (/* @__PURE__ */ new Date()).toISOString()
  };
}
function useLocalAccountStore() {
  return !isSqlConfigured() && !process.env.VERCEL;
}
function assertSqlReady() {
  if (!isSqlConfigured()) {
    throw new Error(
      "SQL database credentials are not configured on this deployment."
    );
  }
}
function buildUsernameCandidates(seed) {
  const baseSlug = String(seed || "user").trim().toLowerCase().replace(/@.*$/, "").replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 18);
  const safeBase = baseSlug.length >= 3 && !RESERVED_USERNAMES.has(baseSlug) ? baseSlug : `user_${baseSlug || "metis"}`.slice(0, 18);
  const candidates = [];
  for (let attempt = 0; attempt < 12; attempt++) {
    const suffix = attempt === 0 ? String(crypto2.randomInt(100, 9999)) : crypto2.randomBytes(3).toString("hex");
    candidates.push(`${safeBase}_${suffix}`.slice(0, 30));
  }
  candidates.push(`metis_${crypto2.randomBytes(5).toString("hex")}`);
  return candidates;
}
function pickUniqueUsernameSync(seed, taken) {
  const candidates = buildUsernameCandidates(seed);
  return candidates.find((c) => !taken.has(c)) ?? candidates[candidates.length - 1];
}
async function generateUniqueUsername(seed) {
  assertSqlReady();
  const candidates = buildUsernameCandidates(seed);
  for (let i = 0; i < candidates.length - 1; i++) {
    const candidate = candidates[i];
    const taken = await db.select({ id: users.id }).from(users).where(eq(users.username, candidate)).limit(1);
    if (taken.length === 0) return candidate;
  }
  return candidates[candidates.length - 1];
}
async function isUsernameAvailable(rawUsername, excludeUid) {
  const check = validateUsernameFormat(rawUsername);
  if (!check.valid) {
    return {
      available: false,
      normalized: check.normalized,
      reason: check.reason
    };
  }
  if (useLocalAccountStore()) {
    const ok = localIsUsernameAvailable(check.normalized, excludeUid);
    return ok ? { available: true, normalized: check.normalized } : {
      available: false,
      normalized: check.normalized,
      reason: "That username is already taken."
    };
  }
  assertSqlReady();
  const condition = excludeUid ? and(eq(users.username, check.normalized), ne(users.uid, excludeUid)) : eq(users.username, check.normalized);
  const rows = await db.select({ id: users.id }).from(users).where(condition).limit(1);
  if (rows.length > 0) {
    return {
      available: false,
      normalized: check.normalized,
      reason: "That username is already taken."
    };
  }
  return { available: true, normalized: check.normalized };
}
async function getOrCreateUser(uid, email, displayName = "", authProvider = "google") {
  if (useLocalAccountStore()) {
    return localGetOrCreateUser(uid, email, displayName, authProvider, pickUniqueUsernameSync);
  }
  assertSqlReady();
  try {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = displayName.trim().slice(0, 120);
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing.length > 0) {
      const row = existing[0];
      const ensuredUsername = row.username || await generateUniqueUsername(cleanName || cleanEmail);
      const updated = await db.update(users).set({
        email: cleanEmail,
        username: ensuredUsername,
        emailVerified: true,
        lastLoginAt: /* @__PURE__ */ new Date(),
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq(users.id, row.id)).returning();
      return toPublicProfile(updated[0] || row);
    }
    const assignedUsername = await generateUniqueUsername(
      cleanName || cleanEmail
    );
    const result = await db.insert(users).values({
      uid,
      email: cleanEmail,
      username: assignedUsername,
      displayName: cleanName || cleanEmail.split("@")[0] || "Metis User",
      authProvider,
      emailVerified: true,
      onboardingComplete: authProvider === "google",
      lastLoginAt: /* @__PURE__ */ new Date(),
      updatedAt: /* @__PURE__ */ new Date()
    }).onConflictDoUpdate({
      target: users.uid,
      set: {
        email: cleanEmail,
        emailVerified: true,
        lastLoginAt: /* @__PURE__ */ new Date(),
        updatedAt: /* @__PURE__ */ new Date()
      }
    }).returning();
    return toPublicProfile(result[0]);
  } catch (error) {
    console.error("Database getOrCreateUser failed:", error);
    throw new Error("Unable to sync user account. Please try again later.", {
      cause: error
    });
  }
}
async function findUserByEmail(email) {
  if (useLocalAccountStore()) {
    return localFindUserByEmail(email);
  }
  assertSqlReady();
  const cleanEmail = email.trim().toLowerCase();
  const rows = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
  return rows[0] ? toPublicProfile(rows[0]) : null;
}
async function findUserByIdentifier(identifier) {
  if (useLocalAccountStore()) {
    return localFindUserByIdentifier(identifier);
  }
  assertSqlReady();
  const clean = identifier.trim().toLowerCase().replace(/^@+/, "");
  if (!clean) return null;
  const rows = await db.select().from(users).where(or(eq(users.username, clean), eq(users.email, clean))).limit(1);
  return rows[0] ? toPublicProfile(rows[0]) : null;
}
async function verifyUserCredentialsByIdentifier(identifier, password) {
  if (useLocalAccountStore()) {
    return localVerifyUserCredentials(identifier, password, verifyPassword);
  }
  assertSqlReady();
  const clean = identifier.trim().toLowerCase().replace(/^@+/, "");
  if (!clean || !password) return null;
  try {
    const rows = await db.select().from(users).where(or(eq(users.username, clean), eq(users.email, clean))).limit(1);
    if (rows.length === 0) return null;
    const row = rows[0];
    if (!verifyPassword(password, row.passwordHash)) {
      return null;
    }
    return toPublicProfile(row);
  } catch (error) {
    console.error("Database verifyUserCredentialsByIdentifier failed:", error);
    throw new Error("Unable to verify credentials right now.", {
      cause: error
    });
  }
}
async function getEmailOtpChallenge(email) {
  if (useLocalAccountStore()) return localGetEmailOtp(email);
  assertSqlReady();
  const cleanEmail = email.trim().toLowerCase();
  try {
    const rows = await db.select().from(emailOtpCodes).where(eq(emailOtpCodes.email, cleanEmail)).limit(1);
    if (rows.length === 0) return null;
    const row = rows[0];
    return {
      email: row.email,
      purpose: row.purpose === "signup" ? "signup" : "login",
      codeHash: row.codeHash,
      attempts: row.attempts,
      expiresAtMs: Number(row.expiresAtMs),
      lastSentAtMs: Number(row.lastSentAtMs)
    };
  } catch (error) {
    console.error("Database getEmailOtpChallenge failed:", error);
    throw new Error("Unable to check verification code right now.", {
      cause: error
    });
  }
}
async function saveEmailOtpChallenge(params) {
  if (useLocalAccountStore()) {
    localSaveEmailOtp(params);
    return;
  }
  assertSqlReady();
  const cleanEmail = params.email.trim().toLowerCase();
  try {
    await db.insert(emailOtpCodes).values({
      email: cleanEmail,
      purpose: params.purpose,
      codeHash: params.codeHash,
      attempts: 0,
      expiresAtMs: params.expiresAtMs,
      lastSentAtMs: params.lastSentAtMs
    }).onConflictDoUpdate({
      target: emailOtpCodes.email,
      set: {
        purpose: params.purpose,
        codeHash: params.codeHash,
        attempts: 0,
        expiresAtMs: params.expiresAtMs,
        lastSentAtMs: params.lastSentAtMs
      }
    });
  } catch (error) {
    console.error("Database saveEmailOtpChallenge failed:", error);
    throw new Error("Unable to issue verification code right now.", {
      cause: error
    });
  }
}
async function incrementEmailOtpAttempts(email, nextAttempts) {
  if (useLocalAccountStore()) {
    localIncrementOtpAttempts(email, nextAttempts);
    return;
  }
  assertSqlReady();
  const cleanEmail = email.trim().toLowerCase();
  try {
    await db.update(emailOtpCodes).set({ attempts: nextAttempts }).where(eq(emailOtpCodes.email, cleanEmail));
  } catch (error) {
    console.error("Database incrementEmailOtpAttempts failed:", error);
  }
}
async function deleteEmailOtpChallenge(email) {
  if (useLocalAccountStore()) {
    localDeleteEmailOtp(email);
    return;
  }
  assertSqlReady();
  const cleanEmail = email.trim().toLowerCase();
  try {
    await db.delete(emailOtpCodes).where(eq(emailOtpCodes.email, cleanEmail));
  } catch (error) {
    console.error("Database deleteEmailOtpChallenge failed:", error);
  }
}
async function createOrResumeOtpSignupUser(params) {
  if (useLocalAccountStore()) {
    return localCreateOrResumeOtpSignupUser(params, pickUniqueUsernameSync);
  }
  assertSqlReady();
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanName = (params.displayName || "").trim().slice(0, 120) || cleanEmail.split("@")[0] || "Metis User";
  const cleanRole = (params.roleTitle || "").trim().slice(0, 120);
  try {
    const existing = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
    if (existing.length > 0) {
      const row = existing[0];
      const ensuredUsername = row.username || await generateUniqueUsername(cleanName || cleanEmail);
      const updated = await db.update(users).set({
        username: ensuredUsername,
        displayName: row.displayName || cleanName,
        roleTitle: row.roleTitle || cleanRole,
        emailVerified: true,
        lastLoginAt: /* @__PURE__ */ new Date(),
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq(users.id, row.id)).returning();
      return toPublicProfile(updated[0] || row);
    }
    const uid = `email_${crypto2.randomUUID()}`;
    const assignedUsername = await generateUniqueUsername(cleanName || cleanEmail);
    const inserted = await db.insert(users).values({
      uid,
      email: cleanEmail,
      username: assignedUsername,
      displayName: cleanName,
      roleTitle: cleanRole,
      authProvider: "email",
      emailVerified: true,
      onboardingComplete: false,
      lastLoginAt: /* @__PURE__ */ new Date(),
      updatedAt: /* @__PURE__ */ new Date()
    }).returning();
    return toPublicProfile(inserted[0]);
  } catch (error) {
    console.error("Database createOrResumeOtpSignupUser failed:", error);
    throw new Error("Unable to complete OTP signup right now.", {
      cause: error
    });
  }
}
async function markOtpLoginSuccess(email) {
  if (useLocalAccountStore()) {
    return localMarkOtpLoginSuccess(email, pickUniqueUsernameSync);
  }
  assertSqlReady();
  const cleanEmail = email.trim().toLowerCase();
  try {
    const existing = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
    if (existing.length === 0) return null;
    const row = existing[0];
    const ensuredUsername = row.username || await generateUniqueUsername(row.displayName || row.email);
    const updated = await db.update(users).set({
      username: ensuredUsername,
      emailVerified: true,
      lastLoginAt: /* @__PURE__ */ new Date(),
      updatedAt: /* @__PURE__ */ new Date()
    }).where(eq(users.id, row.id)).returning();
    return toPublicProfile(updated[0] || row);
  } catch (error) {
    console.error("Database markOtpLoginSuccess failed:", error);
    throw new Error("Unable to complete OTP sign-in right now.", {
      cause: error
    });
  }
}
async function completeUserAccountSetup(params) {
  if (useLocalAccountStore()) {
    const availability2 = await isUsernameAvailable(params.username, params.uid);
    if (!availability2.available) {
      throw new Error(availability2.reason || "USERNAME_TAKEN");
    }
    return localCompleteAccountSetup({
      uid: params.uid,
      normalizedUsername: availability2.normalized,
      passwordHash: hashPassword(params.password),
      displayName: params.displayName
    });
  }
  assertSqlReady();
  const availability = await isUsernameAvailable(params.username, params.uid);
  if (!availability.available) {
    throw new Error(availability.reason || "USERNAME_TAKEN");
  }
  const passwordHash = hashPassword(params.password);
  const updates = {
    username: availability.normalized,
    passwordHash,
    emailVerified: true,
    onboardingComplete: true,
    updatedAt: /* @__PURE__ */ new Date()
  };
  if (typeof params.displayName === "string" && params.displayName.trim()) {
    updates.displayName = params.displayName.trim().slice(0, 120);
  }
  try {
    const updated = await db.update(users).set(updates).where(eq(users.uid, params.uid)).returning();
    if (updated.length === 0) {
      throw new Error("USER_NOT_FOUND");
    }
    return toPublicProfile(updated[0]);
  } catch (error) {
    if (error instanceof Error && error.message === "USER_NOT_FOUND") {
      throw error;
    }
    console.error("Database completeUserAccountSetup failed:", error);
    throw new Error("Unable to save username and password right now.", {
      cause: error
    });
  }
}
async function getUserByUid(uid) {
  if (useLocalAccountStore()) return localGetUserByUid(uid);
  assertSqlReady();
  try {
    const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return rows[0] ? toPublicProfile(rows[0]) : null;
  } catch (error) {
    console.error("Database getUserByUid failed:", error);
    throw new Error("Unable to load user profile.", { cause: error });
  }
}
async function updateUserProfileByUid(uid, patch) {
  if (useLocalAccountStore()) {
    let normalizedUsername;
    if (typeof patch.username === "string" && patch.username.trim()) {
      const check = await isUsernameAvailable(patch.username, uid);
      if (!check.available) {
        throw new Error(check.reason || "USERNAME_TAKEN");
      }
      normalizedUsername = check.normalized;
    }
    let passwordHash;
    if (typeof patch.password === "string" && patch.password.length > 0) {
      if (patch.password.length < 8 || patch.password.length > 128) {
        throw new Error("Password must be between 8 and 128 characters long.");
      }
      passwordHash = hashPassword(patch.password);
    }
    return localUpdateUserProfileByUid(uid, {
      normalizedUsername,
      passwordHash,
      displayName: patch.displayName,
      roleTitle: patch.roleTitle,
      bio: patch.bio,
      preferredTheme: patch.preferredTheme,
      preferredModel: patch.preferredModel
    });
  }
  assertSqlReady();
  try {
    const updates = {
      updatedAt: /* @__PURE__ */ new Date()
    };
    if (typeof patch.username === "string" && patch.username.trim()) {
      const check = await isUsernameAvailable(patch.username, uid);
      if (!check.available) {
        throw new Error(check.reason || "USERNAME_TAKEN");
      }
      updates.username = check.normalized;
    }
    if (typeof patch.password === "string" && patch.password.length > 0) {
      if (patch.password.length < 8 || patch.password.length > 128) {
        throw new Error("Password must be between 8 and 128 characters long.");
      }
      updates.passwordHash = hashPassword(patch.password);
      updates.onboardingComplete = true;
    }
    if (typeof patch.displayName === "string") {
      updates.displayName = patch.displayName.trim().slice(0, 120);
    }
    if (typeof patch.roleTitle === "string") {
      updates.roleTitle = patch.roleTitle.trim().slice(0, 120);
    }
    if (typeof patch.bio === "string") {
      updates.bio = patch.bio.trim().slice(0, 600);
    }
    if (patch.preferredTheme === "dark" || patch.preferredTheme === "light") {
      updates.preferredTheme = patch.preferredTheme;
    }
    if (typeof patch.preferredModel === "string" && patch.preferredModel.trim()) {
      updates.preferredModel = patch.preferredModel.trim().slice(0, 64);
    }
    const rows = await db.update(users).set(updates).where(eq(users.uid, uid)).returning();
    return rows[0] ? toPublicProfile(rows[0]) : null;
  } catch (error) {
    if (error instanceof Error && (error.message.includes("Username") || error.message.includes("username") || error.message.includes("Password"))) {
      throw error;
    }
    console.error("Database updateUserProfileByUid failed:", error);
    throw new Error("Unable to update profile right now.", { cause: error });
  }
}
async function getUserChatSessions(uid) {
  if (useLocalAccountStore()) return localGetUserChats(uid);
  assertSqlReady();
  try {
    const userRows = await db.select({ id: users.id }).from(users).where(eq(users.uid, uid)).limit(1);
    if (userRows.length === 0) return [];
    const userId = userRows[0].id;
    const sessions = await db.select().from(chatSessions).where(eq(chatSessions.userId, userId)).orderBy(desc(chatSessions.updatedAtMs)).limit(40);
    if (sessions.length === 0) return [];
    const allMessages = await db.select().from(chatMessages).where(eq(chatMessages.userId, userId));
    const msgsBySession = /* @__PURE__ */ new Map();
    for (const m of allMessages) {
      const list = msgsBySession.get(m.sessionId) || [];
      list.push({
        id: m.id,
        role: m.role === "model" ? "model" : "user",
        text: m.content,
        createdAt: Number(m.createdAtMs) || Date.now(),
        model: m.model || void 0,
        sources: m.sourcesJson || void 0,
        attachments: m.attachmentsMetaJson ? m.attachmentsMetaJson.map((a) => ({
          id: a.id,
          name: a.name,
          mimeType: a.mimeType,
          size: a.size
        })) : void 0
      });
      msgsBySession.set(m.sessionId, list);
    }
    return sessions.map((s) => ({
      id: s.id,
      title: s.title,
      updatedAt: Number(s.updatedAtMs) || Date.now(),
      model: s.model,
      thinkingLevel: s.thinkingLevel,
      useSearch: Boolean(s.useSearch),
      useUrlContext: Boolean(s.useUrlContext),
      systemInstruction: s.systemInstruction || "",
      messages: (msgsBySession.get(s.id) || []).sort((a, b) => a.createdAt - b.createdAt)
    }));
  } catch (error) {
    console.error("Database getUserChatSessions failed:", error);
    throw new Error("Unable to load saved chats right now.", { cause: error });
  }
}
async function upsertUserChatSession(uid, session) {
  if (useLocalAccountStore()) {
    localUpsertUserChat(uid, session);
    return;
  }
  assertSqlReady();
  try {
    const userRows = await db.select({ id: users.id }).from(users).where(eq(users.uid, uid)).limit(1);
    if (userRows.length === 0) return;
    const userId = userRows[0].id;
    const existing = await db.select({ id: chatSessions.id, userId: chatSessions.userId }).from(chatSessions).where(eq(chatSessions.id, session.id)).limit(1);
    if (existing.length > 0 && existing[0].userId !== userId) {
      throw new Error("FORBIDDEN_RESOURCE");
    }
    await db.insert(chatSessions).values({
      id: session.id.slice(0, 120),
      userId,
      title: (session.title || "New dialogue").slice(0, 200),
      model: (session.model || "gemini-3.1-flash-lite").slice(0, 64),
      thinkingLevel: (session.thinkingLevel || "auto").slice(0, 32),
      useSearch: Boolean(session.useSearch),
      useUrlContext: Boolean(session.useUrlContext),
      systemInstruction: (session.systemInstruction || "").slice(0, 4e3),
      updatedAtMs: Number(session.updatedAt) || Date.now()
    }).onConflictDoUpdate({
      target: chatSessions.id,
      set: {
        title: (session.title || "New dialogue").slice(0, 200),
        model: (session.model || "gemini-3.1-flash-lite").slice(0, 64),
        thinkingLevel: (session.thinkingLevel || "auto").slice(0, 32),
        useSearch: Boolean(session.useSearch),
        useUrlContext: Boolean(session.useUrlContext),
        systemInstruction: (session.systemInstruction || "").slice(0, 4e3),
        updatedAtMs: Number(session.updatedAt) || Date.now()
      }
    });
    const trimmedMessages = (session.messages || []).slice(-120);
    for (const msg of trimmedMessages) {
      if (!msg.id) continue;
      const attachmentsMeta = Array.isArray(msg.attachments) ? msg.attachments.slice(0, 10).map((a) => ({
        id: String(a.id || "").slice(0, 80),
        name: String(a.name || "attachment").slice(0, 160),
        mimeType: String(a.mimeType || "application/octet-stream").slice(0, 100),
        size: Number(a.size) || 0
      })) : null;
      const sources = Array.isArray(msg.sources) ? msg.sources.slice(0, 20).map((s) => ({
        title: String(s.title || "").slice(0, 200),
        uri: String(s.uri || "").slice(0, 500)
      })) : null;
      await db.insert(chatMessages).values({
        id: msg.id.slice(0, 120),
        sessionId: session.id.slice(0, 120),
        userId,
        role: msg.role === "model" ? "model" : "user",
        content: String(msg.text || "").slice(0, 5e4),
        model: msg.model ? String(msg.model).slice(0, 64) : null,
        sourcesJson: sources,
        attachmentsMetaJson: attachmentsMeta,
        createdAtMs: Number(msg.createdAt) || Date.now()
      }).onConflictDoUpdate({
        target: chatMessages.id,
        set: {
          content: String(msg.text || "").slice(0, 5e4),
          model: msg.model ? String(msg.model).slice(0, 64) : null,
          sourcesJson: sources
        }
      });
    }
  } catch (error) {
    if (error instanceof Error && error.message === "FORBIDDEN_RESOURCE") {
      throw error;
    }
    console.error("Database upsertUserChatSession failed:", error);
    throw new Error("Unable to save chat session.", { cause: error });
  }
}
async function deleteUserChatSession(uid, sessionId) {
  if (useLocalAccountStore()) {
    localDeleteUserChat(uid, sessionId);
    return;
  }
  assertSqlReady();
  try {
    const userRows = await db.select({ id: users.id }).from(users).where(eq(users.uid, uid)).limit(1);
    if (userRows.length === 0) return;
    await db.delete(chatSessions).where(
      and(eq(chatSessions.id, sessionId), eq(chatSessions.userId, userRows[0].id))
    );
  } catch (error) {
    console.error("Database deleteUserChatSession failed:", error);
    throw new Error("Unable to delete chat session.", { cause: error });
  }
}
async function getUserMemories(uid) {
  if (useLocalAccountStore()) return localGetUserMemories(uid);
  assertSqlReady();
  try {
    const userRows = await db.select({ id: users.id }).from(users).where(eq(users.uid, uid)).limit(1);
    if (userRows.length === 0) return [];
    const rows = await db.select().from(userMemories).where(eq(userMemories.userId, userRows[0].id)).orderBy(desc(userMemories.updatedAtMs)).limit(80);
    return rows.map((r) => ({
      id: r.id,
      category: r.category,
      content: r.content,
      source: r.source,
      reinforcements: r.reinforcements,
      createdAt: Number(r.createdAtMs) || Date.now(),
      updatedAt: Number(r.updatedAtMs) || Date.now()
    }));
  } catch (error) {
    console.error("Database getUserMemories failed:", error);
    throw new Error("Unable to load saved memories.", { cause: error });
  }
}
async function syncUserMemories(uid, items) {
  if (useLocalAccountStore()) {
    localSyncUserMemories(uid, items);
    return;
  }
  assertSqlReady();
  try {
    const userRows = await db.select({ id: users.id }).from(users).where(eq(users.uid, uid)).limit(1);
    if (userRows.length === 0) return;
    const userId = userRows[0].id;
    for (const item of items.slice(0, 80)) {
      if (!item.id || !item.content?.trim()) continue;
      await db.insert(userMemories).values({
        id: item.id.slice(0, 120),
        userId,
        category: (item.category || "fact").slice(0, 32),
        content: item.content.trim().slice(0, 1e3),
        source: (item.source || "user-taught").slice(0, 32),
        reinforcements: Math.max(1, Number(item.reinforcements) || 1),
        createdAtMs: Number(item.createdAt) || Date.now(),
        updatedAtMs: Number(item.updatedAt) || Date.now()
      }).onConflictDoUpdate({
        target: userMemories.id,
        set: {
          content: item.content.trim().slice(0, 1e3),
          reinforcements: Math.max(1, Number(item.reinforcements) || 1),
          updatedAtMs: Number(item.updatedAt) || Date.now()
        }
      });
    }
  } catch (error) {
    console.error("Database syncUserMemories failed:", error);
    throw new Error("Unable to save memories.", { cause: error });
  }
}
async function deleteUserMemory(uid, memoryId) {
  if (useLocalAccountStore()) {
    localDeleteUserMemory(uid, memoryId);
    return;
  }
  assertSqlReady();
  try {
    const userRows = await db.select({ id: users.id }).from(users).where(eq(users.uid, uid)).limit(1);
    if (userRows.length === 0) return;
    await db.delete(userMemories).where(
      and(eq(userMemories.id, memoryId), eq(userMemories.userId, userRows[0].id))
    );
  } catch (error) {
    console.error("Database deleteUserMemory failed:", error);
    throw new Error("Unable to delete memory.", { cause: error });
  }
}
async function listWorkspaceItems(uid, workspace) {
  if (useLocalAccountStore()) return localListWorkspaceItems(uid, workspace);
  assertSqlReady();
  try {
    const userRows = await db.select({ id: users.id }).from(users).where(eq(users.uid, uid)).limit(1);
    if (userRows.length === 0) return [];
    const userId = userRows[0].id;
    const condition = workspace ? and(
      eq(userWorkspaceItems.userId, userId),
      eq(userWorkspaceItems.workspace, workspace)
    ) : eq(userWorkspaceItems.userId, userId);
    const rows = await db.select().from(userWorkspaceItems).where(condition).orderBy(desc(userWorkspaceItems.updatedAtMs)).limit(60);
    return rows.map((r) => ({
      id: r.id,
      workspace: r.workspace,
      title: r.title,
      payload: r.payloadJson,
      updatedAt: Number(r.updatedAtMs) || Date.now()
    }));
  } catch (error) {
    console.error("Database listWorkspaceItems failed:", error);
    throw new Error("Unable to load workspace items.", { cause: error });
  }
}
async function upsertWorkspaceItem(uid, item) {
  if (useLocalAccountStore()) {
    localUpsertWorkspaceItem(uid, item);
    return;
  }
  assertSqlReady();
  try {
    const userRows = await db.select({ id: users.id }).from(users).where(eq(users.uid, uid)).limit(1);
    if (userRows.length === 0) return;
    const userId = userRows[0].id;
    const existing = await db.select({ id: userWorkspaceItems.id, userId: userWorkspaceItems.userId }).from(userWorkspaceItems).where(eq(userWorkspaceItems.id, item.id)).limit(1);
    if (existing.length > 0 && existing[0].userId !== userId) {
      throw new Error("FORBIDDEN_RESOURCE");
    }
    await db.insert(userWorkspaceItems).values({
      id: item.id.slice(0, 120),
      userId,
      workspace: item.workspace.slice(0, 40),
      title: (item.title || "Untitled").slice(0, 200),
      payloadJson: item.payload,
      updatedAtMs: Number(item.updatedAt) || Date.now()
    }).onConflictDoUpdate({
      target: userWorkspaceItems.id,
      set: {
        title: (item.title || "Untitled").slice(0, 200),
        payloadJson: item.payload,
        updatedAtMs: Number(item.updatedAt) || Date.now()
      }
    });
  } catch (error) {
    if (error instanceof Error && error.message === "FORBIDDEN_RESOURCE") {
      throw error;
    }
    console.error("Database upsertWorkspaceItem failed:", error);
    throw new Error("Unable to save workspace item.", { cause: error });
  }
}
async function deleteWorkspaceItem(uid, itemId) {
  if (useLocalAccountStore()) {
    localDeleteWorkspaceItem(uid, itemId);
    return;
  }
  assertSqlReady();
  try {
    const userRows = await db.select({ id: users.id }).from(users).where(eq(users.uid, uid)).limit(1);
    if (userRows.length === 0) return;
    await db.delete(userWorkspaceItems).where(
      and(eq(userWorkspaceItems.id, itemId), eq(userWorkspaceItems.userId, userRows[0].id))
    );
  } catch (error) {
    console.error("Database deleteWorkspaceItem failed:", error);
    throw new Error("Unable to delete workspace item.", { cause: error });
  }
}

// src/middleware/auth.ts
import crypto4 from "crypto";

// src/lib/firebase-admin.ts
import crypto3 from "crypto";

// firebase-applet-config.json
var firebase_applet_config_default = {
  projectId: "durable-zephyr-fmn89",
  appId: "1:705989161597:web:d422e0cb5c5fd4a74ab714",
  apiKey: "AIzaSyDWl5C2f0Z9PCn1YAtZhZFEs6lX9ytjYBI",
  authDomain: "durable-zephyr-fmn89.firebaseapp.com",
  firestoreDatabaseId: "ai-studio-metisagenticai-abc647fe-0cac-4a3c-8552-c406561d57e4",
  storageBucket: "durable-zephyr-fmn89.firebasestorage.app",
  messagingSenderId: "705989161597",
  measurementId: "",
  oAuthClientId: "705989161597-qv0u0p6hne1ukee1i2gjtuhrpflqc59f.apps.googleusercontent.com",
  recaptchaSiteKey: ""
};

// src/lib/firebase-admin.ts
var FIREBASE_CERTS_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
var certCache = null;
var firebaseAdminUnavailable = false;
var firebaseAdminWarned = false;
function createAuthError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}
function parseMaxAgeSeconds(cacheControl) {
  if (!cacheControl) return 300;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return 300;
  const seconds = Number(match[1]);
  return Number.isFinite(seconds) && seconds > 0 ? Math.max(60, seconds) : 300;
}
async function getFirebasePublicCerts(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && certCache && now < certCache.expiresAt) {
    return certCache.certs;
  }
  const res = await fetch(FIREBASE_CERTS_URL);
  if (!res.ok) {
    if (certCache) return certCache.certs;
    throw createAuthError(
      "auth/internal-error",
      `Failed to fetch Firebase public certificates (${res.status}).`
    );
  }
  const certs = await res.json();
  const ttlSec = parseMaxAgeSeconds(res.headers.get("cache-control"));
  certCache = {
    certs,
    fetchedAt: now,
    expiresAt: now + ttlSec * 1e3
  };
  return certs;
}
async function verifyFirebaseIdTokenWithCrypto(token, projectId) {
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw createAuthError("auth/argument-error", "Invalid Firebase ID token format.");
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  let header;
  let payload;
  try {
    header = JSON.parse(Buffer.from(headerB64, "base64url").toString("utf8"));
    payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  } catch {
    throw createAuthError("auth/argument-error", "Malformed Firebase ID token encoding.");
  }
  if (header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) {
    throw createAuthError("auth/argument-error", "Unsupported Firebase ID token header.");
  }
  let certs = await getFirebasePublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    const canRefresh = !certCache || Date.now() - certCache.fetchedAt > 5e3;
    if (canRefresh) {
      certs = await getFirebasePublicCerts(true);
      certPem = certs[header.kid];
    }
  }
  if (!certPem) {
    throw createAuthError("auth/argument-error", "Unknown Firebase ID token key ID.");
  }
  const verifier = crypto3.createVerify("RSA-SHA256");
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const isValidSig = verifier.verify(
    certPem,
    Buffer.from(signatureB64, "base64url")
  );
  if (!isValidSig) {
    throw createAuthError("auth/argument-error", "Invalid Firebase ID token signature.");
  }
  const nowSec = Math.floor(Date.now() / 1e3);
  const exp = typeof payload.exp === "number" ? payload.exp : Number(payload.exp);
  if (!Number.isFinite(exp) || exp <= nowSec) {
    throw createAuthError("auth/id-token-expired", "Firebase ID token has expired.");
  }
  const iat = typeof payload.iat === "number" ? payload.iat : Number(payload.iat);
  if (!Number.isFinite(iat) || iat > nowSec + 300) {
    throw createAuthError("auth/argument-error", "Invalid Firebase ID token issued-at time.");
  }
  if (payload.auth_time !== void 0) {
    const authTime = typeof payload.auth_time === "number" ? payload.auth_time : Number(payload.auth_time);
    if (!Number.isFinite(authTime) || authTime > nowSec + 300) {
      throw createAuthError("auth/argument-error", "Invalid Firebase ID token auth_time.");
    }
  }
  if (payload.aud !== projectId) {
    throw createAuthError("auth/argument-error", "Firebase ID token audience mismatch.");
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw createAuthError("auth/argument-error", "Firebase ID token issuer mismatch.");
  }
  const sub = payload.sub;
  if (typeof sub !== "string" || sub.length === 0 || sub.length > 128) {
    throw createAuthError("auth/argument-error", "Invalid Firebase ID token subject.");
  }
  return {
    ...payload,
    uid: sub,
    email: typeof payload.email === "string" ? payload.email : void 0,
    name: typeof payload.name === "string" ? payload.name : void 0
  };
}
async function verifyFirebaseIdToken(token) {
  const projectId = firebase_applet_config_default.projectId;
  if (!firebaseAdminUnavailable) {
    let adminVerify = null;
    try {
      const [{ initializeApp, getApps }, { getAuth }] = await Promise.all([
        import("firebase-admin/app"),
        import("firebase-admin/auth")
      ]);
      if (!getApps().length) {
        initializeApp({ projectId });
      }
      const auth = getAuth();
      adminVerify = (idToken) => auth.verifyIdToken(idToken);
    } catch (err) {
      firebaseAdminUnavailable = true;
      if (!firebaseAdminWarned) {
        firebaseAdminWarned = true;
        console.warn(
          "firebase-admin unavailable in this Node runtime; using native crypto JWT verifier:",
          err instanceof Error ? err.message : String(err)
        );
      }
    }
    if (adminVerify) {
      return await adminVerify(token);
    }
  }
  return verifyFirebaseIdTokenWithCrypto(token, projectId);
}
var adminAuth = {
  verifyIdToken: verifyFirebaseIdToken
};

// src/middleware/auth.ts
var FALLBACK_SESSION_SECRET = crypto4.randomBytes(32).toString("hex");
function getSessionSecret() {
  return (process.env.AUTH_SESSION_SECRET || "").trim() || FALLBACK_SESSION_SECRET;
}
var SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1e3;
function signEmailSessionToken(user) {
  const payload = {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName || "",
    authProvider: "email",
    exp: Date.now() + SESSION_TTL_MS
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto4.createHmac("sha256", getSessionSecret()).update(encodedPayload).digest("base64url");
  return `metis_v1.${encodedPayload}.${sig}`;
}
function verifyEmailSessionToken(token) {
  if (!token.startsWith("metis_v1.")) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [, encodedPayload, providedSig] = parts;
  const expectedSig = crypto4.createHmac("sha256", getSessionSecret()).update(encodedPayload).digest("base64url");
  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (providedBuf.length !== expectedBuf.length || !crypto4.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    );
    if (!parsed.uid || !parsed.email || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return {
      uid: parsed.uid,
      email: parsed.email,
      displayName: parsed.displayName || "",
      authProvider: "email"
    };
  } catch {
    return null;
  }
}
var requireAuth = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Unauthorized: Missing authentication token." });
    return;
  }
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    res.status(401).json({ error: "Unauthorized: Empty authentication token." });
    return;
  }
  if (token.startsWith("metis_v1.")) {
    const verified = verifyEmailSessionToken(token);
    if (!verified) {
      res.status(401).json({ error: "Unauthorized: Session expired or invalid." });
      return;
    }
    req.user = verified;
    next();
    return;
  }
  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    req.user = {
      uid: decodedToken.uid,
      email: decodedToken.email || "",
      displayName: decodedToken.name || "",
      authProvider: "google"
    };
    next();
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? String(error.code || "") : "";
    if (code === "auth/id-token-expired") {
      res.status(401).json({
        error: "Unauthorized: Authentication token expired. Refreshing session.",
        code: "token_expired"
      });
      return;
    }
    console.warn("Firebase ID token verification rejected:", code || "invalid_token");
    res.status(401).json({ error: "Unauthorized: Invalid authentication token." });
  }
};

// server/emailSender.ts
import nodemailer from "nodemailer";
function getMailConfigStatus() {
  const resendKey = (process.env.RESEND_API_KEY || "").trim();
  if (resendKey) {
    return { configured: true, provider: "resend" };
  }
  const smtpHost = (process.env.SMTP_HOST || "").trim();
  const smtpUser = (process.env.SMTP_USER || "").trim();
  const smtpPass = (process.env.SMTP_PASS || "").trim();
  if (smtpHost && smtpUser && smtpPass) {
    return { configured: true, provider: "smtp" };
  }
  return { configured: false, provider: "none" };
}
function escapeHtml(text2) {
  return text2.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
async function sendLoginOtpEmail(params) {
  const status = getMailConfigStatus();
  if (!status.configured) {
    throw new Error("EMAIL_PROVIDER_NOT_CONFIGURED");
  }
  const safeCode = escapeHtml(params.code);
  const subject = `Your Metis verification code: ${params.code}`;
  const textBody = [
    `Your Metis one-time sign-in code is: ${params.code}`,
    "",
    `This code expires in ${params.expiresMinutes} minutes.`,
    "If you did not request this code, you can safely ignore this email."
  ].join("\n");
  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #0f172a;">
      <h2 style="margin: 0 0 12px; font-size: 20px; font-weight: 600;">Sign in to Metis</h2>
      <p style="margin: 0 0 20px; font-size: 14px; color: #475569; line-height: 1.5;">
        Enter the 6-digit verification code below to finish signing in. This code expires in ${params.expiresMinutes} minutes.
      </p>
      <div style="background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 12px; padding: 18px; text-align: center; letter-spacing: 8px; font-size: 28px; font-weight: 700; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: #1d4ed8;">
        ${safeCode}
      </div>
      <p style="margin: 20px 0 0; font-size: 12px; color: #64748b;">
        If you did not request this verification code, you can safely ignore this email.
      </p>
    </div>
  `;
  if (status.provider === "resend") {
    const apiKey = (process.env.RESEND_API_KEY || "").trim();
    const from2 = (process.env.EMAIL_FROM || "").trim() || "Metis <onboarding@resend.dev>";
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: from2,
        to: [params.to],
        subject,
        text: textBody,
        html: htmlBody
      })
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      let safeMessage = "Email provider rejected the verification email.";
      try {
        const parsed = JSON.parse(errText);
        if (parsed?.message && typeof parsed.message === "string") {
          safeMessage = parsed.message.slice(0, 240);
        }
      } catch {
      }
      console.error("Resend OTP delivery failed:", res.status, safeMessage);
      const err = new Error("EMAIL_DELIVERY_FAILED");
      err.publicDetail = safeMessage;
      throw err;
    }
    return { provider: "resend" };
  }
  const host = (process.env.SMTP_HOST || "").trim();
  const port = Number(process.env.SMTP_PORT || "587") || 587;
  const secure = process.env.SMTP_SECURE === "true" || port === 465;
  const user = (process.env.SMTP_USER || "").trim();
  const rawPass = (process.env.SMTP_PASS || "").trim();
  const pass = host.toLowerCase().includes("gmail") ? rawPass.replace(/\s+/g, "") : rawPass;
  const from = (process.env.EMAIL_FROM || "").trim() || `Metis <${user}>`;
  try {
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass }
    });
    await transporter.sendMail({
      from,
      to: params.to,
      subject,
      text: textBody,
      html: htmlBody
    });
    return { provider: "smtp" };
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? String(error.code || "") : "";
    console.error("SMTP OTP delivery failed:", code || "smtp_error");
    const err = new Error("EMAIL_DELIVERY_FAILED", { cause: error });
    if (code === "EAUTH") {
      err.publicDetail = "SMTP authentication failed. Check SMTP_USER and SMTP_PASS (use a 16-character App Password for Gmail).";
    } else if (code === "ECONNECTION" || code === "ETIMEDOUT" || code === "ESOCKET") {
      err.publicDetail = "Could not connect to the SMTP server. Check SMTP_HOST and SMTP_PORT (465 for SSL or 587 for STARTTLS).";
    }
    throw err;
  }
}

// server/accountRouter.ts
var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
var OTP_CODE_RE = /^\d{6}$/;
var OTP_TTL_MS = 10 * 60 * 1e3;
var OTP_COOLDOWN_MS = 45 * 1e3;
var OTP_MAX_ATTEMPTS = 5;
function maskEmailAddress(email) {
  const [local = "", domain = ""] = email.split("@");
  if (!domain) return "***";
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}
async function issueOtpForEmail(cleanEmail, purpose) {
  const mailStatus = getMailConfigStatus();
  if (!mailStatus.configured) {
    const err = new Error("EMAIL_PROVIDER_NOT_CONFIGURED");
    throw err;
  }
  const now = Date.now();
  const existing = await getEmailOtpChallenge(cleanEmail);
  if (existing && now - existing.lastSentAtMs < OTP_COOLDOWN_MS) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((OTP_COOLDOWN_MS - (now - existing.lastSentAtMs)) / 1e3)
    );
    const cooldownErr = new Error(
      `Please wait ${retryAfterSeconds}s before requesting a new code.`
    );
    cooldownErr.statusCode = 429;
    cooldownErr.retryAfterSeconds = retryAfterSeconds;
    throw cooldownErr;
  }
  const code = crypto5.randomInt(1e5, 1e6).toString();
  const codeHash = hashPassword(code);
  const expiresAtMs = now + OTP_TTL_MS;
  await sendLoginOtpEmail({
    to: cleanEmail,
    code,
    expiresMinutes: Math.round(OTP_TTL_MS / 6e4)
  });
  await saveEmailOtpChallenge({
    email: cleanEmail,
    purpose,
    codeHash,
    expiresAtMs,
    lastSentAtMs: now
  });
  return {
    maskedEmail: maskEmailAddress(cleanEmail),
    expiresInSeconds: Math.round(OTP_TTL_MS / 1e3),
    cooldownSeconds: Math.round(OTP_COOLDOWN_MS / 1e3)
  };
}
async function validateOtpForEmail(cleanEmail, cleanCode, expectedPurpose) {
  const challenge = await getEmailOtpChallenge(cleanEmail);
  if (!challenge || challenge.purpose !== expectedPurpose) {
    return {
      ok: false,
      status: 400,
      error: "No active verification code found. Please request a new code."
    };
  }
  if (Date.now() > challenge.expiresAtMs) {
    await deleteEmailOtpChallenge(cleanEmail);
    return {
      ok: false,
      status: 400,
      error: "This verification code has expired. Please request a new code."
    };
  }
  if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
    await deleteEmailOtpChallenge(cleanEmail);
    return {
      ok: false,
      status: 429,
      error: "Too many incorrect attempts. Please request a new verification code."
    };
  }
  const valid = verifyPassword(cleanCode, challenge.codeHash);
  if (!valid) {
    const nextAttempts = challenge.attempts + 1;
    if (nextAttempts >= OTP_MAX_ATTEMPTS) {
      await deleteEmailOtpChallenge(cleanEmail);
      return {
        ok: false,
        status: 429,
        error: "Too many incorrect attempts. Please request a new verification code."
      };
    }
    await incrementEmailOtpAttempts(cleanEmail, nextAttempts);
    return {
      ok: false,
      status: 401,
      error: `Incorrect verification code. ${OTP_MAX_ATTEMPTS - nextAttempts} attempt(s) remaining.`
    };
  }
  await deleteEmailOtpChallenge(cleanEmail);
  return { ok: true };
}
function buildAccountRouter() {
  const router = express.Router();
  router.post("/auth/register", (_req, res) => {
    res.status(403).json({
      error: "OTP verification is required to sign up. Request a verification code first."
    });
  });
  router.post("/auth/login", (_req, res) => {
    res.status(403).json({
      error: "OTP verification is required to sign in. Verify your username/password and OTP."
    });
  });
  router.get("/auth/otp/status", (_req, res) => {
    const status = getMailConfigStatus();
    res.json({ configured: status.configured });
  });
  router.post("/auth/signup/request-otp", async (req, res) => {
    if (!isAccountStoreConfigured()) {
      res.status(503).json({
        error: "Account database is not configured on this deployment."
      });
      return;
    }
    const { email } = req.body ?? {};
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail) || cleanEmail.length > 254) {
      res.status(400).json({ error: "Please enter a valid email address." });
      return;
    }
    try {
      const existing = await findUserByEmail(cleanEmail);
      if (existing && existing.onboardingComplete) {
        res.status(409).json({
          error: "An account with this email already exists. Please sign in with your username and password."
        });
        return;
      }
      const issued = await issueOtpForEmail(cleanEmail, "signup");
      res.json({ sent: true, ...issued });
    } catch (err) {
      const typed = err;
      if (typed.statusCode === 429) {
        res.status(429).json({
          error: typed.message,
          retryAfterSeconds: typed.retryAfterSeconds
        });
        return;
      }
      if (typed.message === "EMAIL_PROVIDER_NOT_CONFIGURED") {
        res.status(503).json({
          code: "email_provider_not_configured",
          error: "Email OTP sending is not configured on this server yet. Add RESEND_API_KEY (or SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS) in your deployment environment variables."
        });
        return;
      }
      if (typed.message === "EMAIL_DELIVERY_FAILED") {
        res.status(502).json({
          error: typed.publicDetail || "We could not deliver the verification email right now. Check your email provider settings and try again."
        });
        return;
      }
      res.status(500).json({ error: "Unable to send signup verification code." });
    }
  });
  router.post("/auth/signup/verify-otp", async (req, res) => {
    if (!isAccountStoreConfigured()) {
      res.status(503).json({
        error: "Account database is not configured on this deployment."
      });
      return;
    }
    const { email, code, displayName, roleTitle } = req.body ?? {};
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanCode = String(code || "").trim();
    if (!EMAIL_RE.test(cleanEmail) || !OTP_CODE_RE.test(cleanCode)) {
      res.status(400).json({
        error: "Enter your email address and the 6-digit verification code."
      });
      return;
    }
    try {
      const check = await validateOtpForEmail(cleanEmail, cleanCode, "signup");
      if (!check.ok) {
        res.status(check.status).json({ error: check.error });
        return;
      }
      const user = await createOrResumeOtpSignupUser({
        email: cleanEmail,
        displayName: typeof displayName === "string" ? displayName : "",
        roleTitle: typeof roleTitle === "string" ? roleTitle : ""
      });
      const token = signEmailSessionToken({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        authProvider: "email"
      });
      res.status(201).json({
        user,
        token,
        requiresAccountSetup: !user.onboardingComplete
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Unable to verify signup code."
      });
    }
  });
  router.post("/auth/login/request-otp", async (req, res) => {
    if (!isAccountStoreConfigured()) {
      res.status(503).json({
        error: "Account database is not configured on this deployment."
      });
      return;
    }
    const { identifier, password } = req.body ?? {};
    const cleanIdentifier = String(identifier || "").trim();
    const cleanPassword = String(password || "");
    if (!cleanIdentifier || !cleanPassword) {
      res.status(400).json({
        error: "Enter both your username (or email) and password."
      });
      return;
    }
    try {
      const user = await verifyUserCredentialsByIdentifier(
        cleanIdentifier,
        cleanPassword
      );
      if (!user) {
        res.status(401).json({ error: "Invalid username or password." });
        return;
      }
      const issued = await issueOtpForEmail(user.email, "login");
      res.json({ otpRequired: true, sent: true, ...issued });
    } catch (err) {
      const typed = err;
      if (typed.statusCode === 429) {
        res.status(429).json({
          error: typed.message,
          retryAfterSeconds: typed.retryAfterSeconds
        });
        return;
      }
      if (typed.message === "EMAIL_PROVIDER_NOT_CONFIGURED") {
        res.status(503).json({
          code: "email_provider_not_configured",
          error: "Email OTP sending is not configured on this server yet. Add RESEND_API_KEY (or SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS) in your deployment environment variables."
        });
        return;
      }
      if (typed.message === "EMAIL_DELIVERY_FAILED") {
        res.status(502).json({
          error: typed.publicDetail || "We could not deliver your login verification email right now. Please try again shortly."
        });
        return;
      }
      res.status(500).json({ error: "Unable to initiate login verification." });
    }
  });
  router.post("/auth/login/verify-otp", async (req, res) => {
    if (!isAccountStoreConfigured()) {
      res.status(503).json({
        error: "Account database is not configured on this deployment."
      });
      return;
    }
    const { identifier, code } = req.body ?? {};
    const cleanIdentifier = String(identifier || "").trim();
    const cleanCode = String(code || "").trim();
    if (!cleanIdentifier || !OTP_CODE_RE.test(cleanCode)) {
      res.status(400).json({
        error: "Enter your username (or email) and the 6-digit verification code."
      });
      return;
    }
    try {
      const matched = await findUserByIdentifier(cleanIdentifier);
      if (!matched) {
        res.status(401).json({ error: "Invalid credentials or verification code." });
        return;
      }
      const check = await validateOtpForEmail(matched.email, cleanCode, "login");
      if (!check.ok) {
        res.status(check.status).json({ error: check.error });
        return;
      }
      const user = await markOtpLoginSuccess(matched.email) || matched;
      const token = signEmailSessionToken({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        authProvider: "email"
      });
      res.json({
        user,
        token,
        requiresAccountSetup: !user.onboardingComplete
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Unable to verify login code."
      });
    }
  });
  router.get("/auth/username-available", requireAuth, async (req, res) => {
    if (!isAccountStoreConfigured()) {
      res.status(503).json({ error: "Account database is not configured." });
      return;
    }
    const raw = String(req.query.username || "");
    try {
      const result = await isUsernameAvailable(raw, req.user.uid);
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Unable to check username."
      });
    }
  });
  router.post("/auth/complete-setup", requireAuth, async (req, res) => {
    if (!isAccountStoreConfigured()) {
      res.status(503).json({ error: "Account database is not configured." });
      return;
    }
    const authUser = req.user;
    const { username, password, displayName } = req.body ?? {};
    const cleanPassword = String(password || "");
    if (cleanPassword.length < 8 || cleanPassword.length > 128) {
      res.status(400).json({
        error: "Password must be between 8 and 128 characters long."
      });
      return;
    }
    try {
      const user = await completeUserAccountSetup({
        uid: authUser.uid,
        username: String(username || ""),
        password: cleanPassword,
        displayName: typeof displayName === "string" ? displayName : void 0
      });
      res.json({ user });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to save account setup.";
      const isConflict = msg.toLowerCase().includes("taken");
      const isValidation = msg.toLowerCase().includes("username") || msg.toLowerCase().includes("reserved") || msg.toLowerCase().includes("lowercase") || msg.toLowerCase().includes("password");
      res.status(isConflict ? 409 : isValidation ? 400 : 500).json({ error: msg });
    }
  });
  router.post("/auth/sync-google", requireAuth, async (req, res) => {
    const authUser = req.user;
    if (!isAccountStoreConfigured()) {
      res.json({
        user: {
          id: 0,
          uid: authUser.uid,
          email: authUser.email,
          username: "",
          displayName: authUser.displayName || authUser.email.split("@")[0] || "Metis User",
          authProvider: authUser.authProvider,
          emailVerified: true,
          onboardingComplete: true,
          hasPassword: false,
          roleTitle: "",
          bio: "",
          preferredTheme: "dark",
          preferredModel: "gemini-3.1-flash-lite",
          createdAt: (/* @__PURE__ */ new Date()).toISOString()
        },
        sqlSynced: false
      });
      return;
    }
    try {
      const user = await getOrCreateUser(
        authUser.uid,
        authUser.email || `${authUser.uid}@users.metis.local`,
        authUser.displayName || "",
        authUser.authProvider
      );
      res.json({ user, sqlSynced: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Unable to sync account."
      });
    }
  });
  router.get("/auth/me", requireAuth, async (req, res) => {
    const authUser = req.user;
    if (!isAccountStoreConfigured()) {
      res.json({
        user: {
          id: 0,
          uid: authUser.uid,
          email: authUser.email,
          username: "",
          displayName: authUser.displayName || "",
          authProvider: authUser.authProvider,
          emailVerified: true,
          onboardingComplete: true,
          hasPassword: false,
          roleTitle: "",
          bio: "",
          preferredTheme: "dark",
          preferredModel: "gemini-3.1-flash-lite",
          createdAt: (/* @__PURE__ */ new Date()).toISOString()
        }
      });
      return;
    }
    try {
      let user = await getUserByUid(authUser.uid);
      if (!user) {
        user = await getOrCreateUser(
          authUser.uid,
          authUser.email || `${authUser.uid}@users.metis.local`,
          authUser.displayName || "",
          authUser.authProvider
        );
      }
      res.json({ user });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Unable to load profile."
      });
    }
  });
  router.patch("/auth/profile", requireAuth, async (req, res) => {
    if (!isAccountStoreConfigured()) {
      res.status(503).json({ error: "Profile sync requires SQL database configuration." });
      return;
    }
    const authUser = req.user;
    const {
      username,
      password,
      displayName,
      roleTitle,
      bio,
      preferredTheme,
      preferredModel
    } = req.body ?? {};
    try {
      const user = await updateUserProfileByUid(authUser.uid, {
        username,
        password,
        displayName,
        roleTitle,
        bio,
        preferredTheme,
        preferredModel
      });
      if (!user) {
        res.status(404).json({ error: "User profile not found." });
        return;
      }
      res.json({ user });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to update profile.";
      const status = msg.toLowerCase().includes("taken") ? 409 : msg.toLowerCase().includes("username") || msg.toLowerCase().includes("password") ? 400 : 500;
      res.status(status).json({ error: msg });
    }
  });
  router.get("/account/bootstrap", requireAuth, async (req, res) => {
    const authUser = req.user;
    if (!isAccountStoreConfigured()) {
      res.json({
        user: null,
        sessions: [],
        memories: [],
        workspaceItems: [],
        sqlSynced: false
      });
      return;
    }
    try {
      let user = await getUserByUid(authUser.uid);
      if (!user) {
        user = await getOrCreateUser(
          authUser.uid,
          authUser.email || `${authUser.uid}@users.metis.local`,
          authUser.displayName || "",
          authUser.authProvider
        );
      }
      const [sessions, memories, workspaceItems] = await Promise.all([
        getUserChatSessions(authUser.uid),
        getUserMemories(authUser.uid),
        listWorkspaceItems(authUser.uid)
      ]);
      res.json({ user, sessions, memories, workspaceItems, sqlSynced: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Unable to load account data."
      });
    }
  });
  router.put("/account/chats/:sessionId", requireAuth, async (req, res) => {
    if (!isAccountStoreConfigured()) {
      res.json({ ok: true, sqlSynced: false });
      return;
    }
    const authUser = req.user;
    const sessionId = String(req.params.sessionId || "").trim();
    const session = req.body;
    if (!sessionId || !session) {
      res.status(400).json({ error: "Invalid chat session payload." });
      return;
    }
    try {
      await upsertUserChatSession(authUser.uid, { ...session, id: sessionId });
      res.json({ ok: true, sqlSynced: true });
    } catch (err) {
      if (err instanceof Error && err.message === "FORBIDDEN_RESOURCE") {
        res.status(403).json({ error: "Access denied to this chat session." });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : "Unable to save chat session."
      });
    }
  });
  router.post("/account/chats/batch", requireAuth, async (req, res) => {
    if (!isAccountStoreConfigured()) {
      res.json({ ok: true, sqlSynced: false });
      return;
    }
    const authUser = req.user;
    const { sessions = [] } = req.body ?? {};
    if (!Array.isArray(sessions)) {
      res.status(400).json({ error: "sessions must be an array." });
      return;
    }
    try {
      for (const s of sessions.slice(0, 20)) {
        if (s?.id && Array.isArray(s.messages) && s.messages.length > 0) {
          await upsertUserChatSession(authUser.uid, s);
        }
      }
      res.json({ ok: true, sqlSynced: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Unable to import chats."
      });
    }
  });
  router.delete("/account/chats/:sessionId", requireAuth, async (req, res) => {
    if (!isAccountStoreConfigured()) {
      res.json({ ok: true, sqlSynced: false });
      return;
    }
    const authUser = req.user;
    const sessionId = String(req.params.sessionId || "").trim();
    if (!sessionId) {
      res.status(400).json({ error: "Missing sessionId." });
      return;
    }
    try {
      await deleteUserChatSession(authUser.uid, sessionId);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Unable to delete chat session."
      });
    }
  });
  router.put("/account/memories", requireAuth, async (req, res) => {
    if (!isAccountStoreConfigured()) {
      res.json({ ok: true, sqlSynced: false });
      return;
    }
    const authUser = req.user;
    const { memories = [] } = req.body ?? {};
    if (!Array.isArray(memories)) {
      res.status(400).json({ error: "memories must be an array." });
      return;
    }
    try {
      await syncUserMemories(authUser.uid, memories);
      res.json({ ok: true, sqlSynced: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Unable to save memories."
      });
    }
  });
  router.delete("/account/memories/:memoryId", requireAuth, async (req, res) => {
    if (!isAccountStoreConfigured()) {
      res.json({ ok: true, sqlSynced: false });
      return;
    }
    const authUser = req.user;
    const memoryId = String(req.params.memoryId || "").trim();
    try {
      await deleteUserMemory(authUser.uid, memoryId);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Unable to delete memory."
      });
    }
  });
  router.get("/account/workspace/:workspace", requireAuth, async (req, res) => {
    if (!isAccountStoreConfigured()) {
      res.json({ items: [], sqlSynced: false });
      return;
    }
    const authUser = req.user;
    const workspace = String(req.params.workspace || "").trim().slice(0, 40);
    try {
      const items = await listWorkspaceItems(authUser.uid, workspace);
      res.json({ items, sqlSynced: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Unable to load workspace items."
      });
    }
  });
  router.put(
    "/account/workspace/:workspace/:itemId",
    requireAuth,
    async (req, res) => {
      if (!isAccountStoreConfigured()) {
        res.json({ ok: true, sqlSynced: false });
        return;
      }
      const authUser = req.user;
      const workspace = String(req.params.workspace || "").trim().slice(0, 40);
      const itemId = String(req.params.itemId || "").trim().slice(0, 120);
      const { title = "Untitled", payload = {}, updatedAt } = req.body ?? {};
      if (!workspace || !itemId || typeof payload !== "object" || payload === null) {
        res.status(400).json({ error: "Invalid workspace item payload." });
        return;
      }
      try {
        await upsertWorkspaceItem(authUser.uid, {
          id: itemId,
          workspace,
          title: String(title),
          payload,
          updatedAt: Number(updatedAt) || Date.now()
        });
        res.json({ ok: true, sqlSynced: true });
      } catch (err) {
        if (err instanceof Error && err.message === "FORBIDDEN_RESOURCE") {
          res.status(403).json({ error: "Access denied to this workspace item." });
          return;
        }
        res.status(500).json({
          error: err instanceof Error ? err.message : "Unable to save workspace item."
        });
      }
    }
  );
  router.delete(
    "/account/workspace/:workspace/:itemId",
    requireAuth,
    async (req, res) => {
      if (!isAccountStoreConfigured()) {
        res.json({ ok: true, sqlSynced: false });
        return;
      }
      const authUser = req.user;
      const itemId = String(req.params.itemId || "").trim().slice(0, 120);
      try {
        await deleteWorkspaceItem(authUser.uid, itemId);
        res.json({ ok: true });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : "Unable to delete workspace item."
        });
      }
    }
  );
  return router;
}

// server/documentRouter.ts
import { GoogleGenAI, Type } from "@google/genai";
import express2 from "express";
import fs4 from "fs";
import multer from "multer";
import os3 from "os";
import path5 from "path";
import Papa3 from "papaparse";

// server/documentEngine.ts
import { createRequire } from "module";
import crypto7 from "crypto";
import fs2 from "fs";
import os from "os";
import path3 from "path";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType
} from "docx";
import ExcelJS2 from "exceljs";
import JSZip2 from "jszip";
import mammoth2 from "mammoth";
import Papa2 from "papaparse";
import { degrees, PDFDocument as PDFDocument2, rgb, StandardFonts } from "pdf-lib";

// server/documentValidator.ts
import crypto6 from "crypto";
import path2 from "path";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import mammoth from "mammoth";
import Papa from "papaparse";
import { PDFDocument } from "pdf-lib";
function cleanXmlText(input) {
  return String(input ?? "").replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\uFFFE\uFFFF]/g, "").trimEnd();
}
function cleanHexColor(input, fallback = "1D4ED8") {
  const raw = String(input ?? "").trim().replace(/^#/, "").toUpperCase();
  if (/^[0-9A-F]{6}$/.test(raw)) return raw;
  if (/^[0-9A-F]{3}$/.test(raw)) {
    return `${raw[0]}${raw[0]}${raw[1]}${raw[1]}${raw[2]}${raw[2]}`;
  }
  return fallback;
}
function sha256Buffer(buffer) {
  return crypto6.createHash("sha256").update(buffer).digest("hex");
}
function inspectBinarySignature(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return "EMPTY";
  if (buffer.length >= 4 && buffer[0] === 80 && buffer[1] === 75 && buffer[2] === 3 && buffer[3] === 4) {
    return "PK\\x03\\x04 (ZIP/OOXML)";
  }
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-") {
    return buffer.subarray(0, 8).toString("ascii").replace(/[^\x20-\x7E]/g, "");
  }
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "{\\rtf") {
    return "{\\rtf (RTF)";
  }
  if (buffer.length >= 3 && buffer[0] === 239 && buffer[1] === 187 && buffer[2] === 191) {
    return "UTF-8-BOM";
  }
  return "UTF-8/TEXT";
}
function checkXmlWellFormed(xml, entryName = "xml") {
  if (!xml || !xml.trim()) {
    return `${entryName}: empty XML content`;
  }
  if (/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/.test(xml)) {
    return `${entryName}: contains illegal XML 1.0 control character`;
  }
  let stripped = xml.replace(/^\uFEFF/, "");
  if (stripped.includes("<![CDATA[")) {
    const openCount = (stripped.match(/<!\[CDATA\[/g) || []).length;
    const closeCount = (stripped.match(/\]\]>/g) || []).length;
    if (openCount !== closeCount) {
      return `${entryName}: unclosed CDATA section`;
    }
    stripped = stripped.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "");
  }
  stripped = stripped.replace(/<\?[\s\S]*?\?>/g, "").replace(/<!--[\s\S]*?-->/g, "").replace(/<!DOCTYPE[\s\S]*?>/gi, "");
  const stack = [];
  const tagRe = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[^<>]*?)?)(\/?)>/g;
  let lastIndex = 0;
  let rootCount = 0;
  let match;
  while ((match = tagRe.exec(stripped)) !== null) {
    const between = stripped.slice(lastIndex, match.index);
    if (between.includes("<") || between.includes(">")) {
      return `${entryName}: stray angle bracket in text content near offset ${lastIndex}`;
    }
    lastIndex = tagRe.lastIndex;
    const isClosing = match[1] === "/";
    const tagName = match[2];
    const attrs = match[3] || "";
    const isSelfClosing = match[4] === "/";
    if (isClosing && isSelfClosing) {
      return `${entryName}: malformed tag </${tagName}/>`;
    }
    if (attrs) {
      let inDouble = false;
      let inSingle = false;
      for (let i = 0; i < attrs.length; i++) {
        const ch = attrs[i];
        if (ch === '"' && !inSingle) inDouble = !inDouble;
        else if (ch === "'" && !inDouble) inSingle = !inSingle;
      }
      if (inDouble || inSingle) {
        return `${entryName}: unclosed attribute quote in <${tagName}>`;
      }
    }
    if (isClosing) {
      const expected = stack.pop();
      if (expected !== tagName) {
        return `${entryName}: mismatched closing tag </${tagName}> (expected </${expected || "none"}>)`;
      }
    } else if (isSelfClosing) {
      if (stack.length === 0) rootCount += 1;
    } else {
      if (stack.length === 0) rootCount += 1;
      stack.push(tagName);
    }
  }
  const trailing = stripped.slice(lastIndex);
  if (trailing.includes("<") || trailing.includes(">")) {
    return `${entryName}: unclosed tag at end of XML`;
  }
  if (stack.length > 0) {
    return `${entryName}: unclosed tag(s): ${stack.slice(-3).join(", ")}`;
  }
  if (rootCount !== 1) {
    return `${entryName}: expected exactly 1 root element, found ${rootCount}`;
  }
  return null;
}
function resolveOoxmlRelTarget(relsEntryPath, rawTarget) {
  const normalizedTarget = rawTarget.replace(/\\/g, "/");
  if (normalizedTarget.startsWith("/")) {
    return path2.posix.normalize(normalizedTarget).replace(/^\/+/, "");
  }
  const parts = relsEntryPath.split("/");
  const baseDir = parts.length === 2 && parts[0] === "_rels" ? "" : parts.slice(0, -2).join("/");
  return path2.posix.normalize(baseDir ? `${baseDir}/${normalizedTarget}` : normalizedTarget).replace(/^\/+/, "");
}
async function normalizeAndRepairPptxBuffer(rawBuffer) {
  const zip = await JSZip.loadAsync(rawBuffer);
  const entryNames = Object.keys(zip.files);
  for (const name of entryNames) {
    if (/^ppt\/charts\/chart\d+\.xml$/i.test(name)) {
      const xml = await zip.files[name].async("text");
      const declaredAxes = /* @__PURE__ */ new Set();
      const axisBlockRe = /<c:(?:catAx|valAx|dateAx|serAx)\b[\s\S]*?<c:axId\s+val="([^"]+)"\s*\/>/g;
      let m;
      while ((m = axisBlockRe.exec(xml)) !== null) {
        declaredAxes.add(m[1]);
      }
      let repaired = xml;
      if (declaredAxes.size > 0) {
        repaired = repaired.replace(
          /(<c:(?:barChart|lineChart|areaChart|scatterChart|bubbleChart|radarChart)\b[\s\S]*?<\/c:(?:barChart|lineChart|areaChart|scatterChart|bubbleChart|radarChart)>)/g,
          (chartBlock) => chartBlock.replace(
            /<c:axId\s+val="([^"]+)"\s*\/>/g,
            (full, idVal) => declaredAxes.has(idVal) ? full : ""
          )
        );
      }
      if (repaired !== xml) {
        zip.file(name, repaired);
      }
    }
  }
  for (const name of entryNames) {
    if (name.endsWith(".rels")) {
      const xml = await zip.files[name].async("text");
      const parts = name.split("/");
      const baseDir = parts.length === 2 && parts[0] === "_rels" ? "" : parts.slice(0, -2).join("/");
      const repaired = xml.replace(
        /(<Relationship\b[^>]*\bTarget=")(\/[^"]+)("[^>]*>)/g,
        (full, prefix, absTarget, suffix) => {
          if (/TargetMode="External"/i.test(full)) return full;
          const cleanAbs = absTarget.replace(/^\/+/, "");
          const relTarget = baseDir ? path2.posix.relative(baseDir, cleanAbs) : cleanAbs;
          return `${prefix}${relTarget}${suffix}`;
        }
      );
      if (repaired !== xml) {
        zip.file(name, repaired);
      }
    }
  }
  for (const name of entryNames) {
    if (/^ppt\/slides\/slide\d+\.xml$/i.test(name)) {
      const xml = await zip.files[name].async("text");
      const repaired = xml.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\uFFFE\uFFFF]/g, "").replace(/<a:tr\s+h="0"/g, '<a:tr h="370840"').replace(/<a:ln\s+w="0"\b/g, '<a:ln w="12700"');
      if (repaired !== xml) {
        zip.file(name, repaired);
      }
    }
  }
  const out = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
    platform: "DOS"
  });
  return Buffer.from(out);
}
async function validateOoxmlPackage(buffer, requiredFiles, requiredPrefix, formatLabel) {
  const errors = [];
  const checks = [];
  const isPkZip = buffer.length >= 4 && buffer[0] === 80 && buffer[1] === 75 && buffer[2] === 3 && buffer[3] === 4;
  checks.push({
    name: "ZIP Header Signature",
    passed: isPkZip,
    detail: isPkZip ? "Valid PK\\x03\\x04 archive signature" : "Missing ZIP header signature"
  });
  if (!isPkZip) {
    errors.push(`${formatLabel} file does not start with valid ZIP signature (PK\\x03\\x04).`);
    return { zip: new JSZip(), entryNames: /* @__PURE__ */ new Set(), errors, checks };
  }
  let zip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch (err) {
    const msg = `Invalid or truncated ZIP archive: ${err instanceof Error ? err.message : String(err)}`;
    errors.push(msg);
    checks.push({ name: "ZIP Archive Integrity", passed: false, detail: msg });
    return { zip: new JSZip(), entryNames: /* @__PURE__ */ new Set(), errors, checks };
  }
  const entryNames = new Set(Object.keys(zip.files).filter((k) => !zip.files[k].dir));
  checks.push({
    name: "ZIP Archive Integrity",
    passed: entryNames.size > 0,
    detail: `Opened cleanly with ${entryNames.size} packaged file(s)`
  });
  const missing = requiredFiles.filter((req) => !entryNames.has(req));
  const hasPrefixed = Array.from(entryNames).some((k) => k.startsWith(requiredPrefix));
  const structureOk = missing.length === 0 && hasPrefixed;
  checks.push({
    name: "OOXML Required Parts",
    passed: structureOk,
    detail: structureOk ? `All core ${formatLabel} parts present` : `Missing: ${[...missing, ...hasPrefixed ? [] : [`${requiredPrefix}*`]].join(", ")}`
  });
  if (!structureOk) {
    errors.push(
      `${formatLabel} is missing required OOXML parts: ${[
        ...missing,
        ...hasPrefixed ? [] : [`${requiredPrefix}*`]
      ].join(", ")}`
    );
  }
  let xmlCount = 0;
  let relsCount = 0;
  for (const name of entryNames) {
    if (name.endsWith(".xml") || name.endsWith(".rels")) {
      xmlCount += 1;
      const content = await zip.files[name].async("text");
      const xmlErr = checkXmlWellFormed(content, name);
      if (xmlErr) {
        errors.push(xmlErr);
      }
      if (name.endsWith(".rels")) {
        relsCount += 1;
        const relRe = /<Relationship\b([^>]+)\/>/g;
        let rm;
        while ((rm = relRe.exec(content)) !== null) {
          const attrs = rm[1];
          if (/TargetMode\s*=\s*"External"/i.test(attrs)) continue;
          const targetMatch = attrs.match(/\bTarget\s*=\s*"([^"]+)"/);
          if (!targetMatch) continue;
          const rawTarget = targetMatch[1];
          if (/^https?:\/\//i.test(rawTarget) || rawTarget.startsWith("mailto:")) continue;
          const resolved = resolveOoxmlRelTarget(name, rawTarget);
          if (!entryNames.has(resolved)) {
            errors.push(`Broken relationship in ${name}: Target="${rawTarget}" -> "${resolved}" not found in archive`);
          }
        }
      }
    }
  }
  checks.push({
    name: "Strict XML & Relationship Verification",
    passed: errors.length === 0,
    detail: errors.length === 0 ? `Verified ${xmlCount} XML/rels files and ${relsCount} relationship tables` : errors[0]
  });
  return { zip, entryNames, errors, checks };
}
async function validateDocumentBuffer(buffer, format) {
  const errors = [];
  const checks = [];
  const metrics = {};
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return {
      valid: false,
      format,
      sizeBytes: 0,
      sha256: "",
      signature: "EMPTY",
      checks: [{ name: "Non-Empty Binary", passed: false, detail: "Generated buffer is empty (0 bytes)" }],
      errors: ["Generated file buffer is empty (0 bytes)."],
      metrics
    };
  }
  const sizeBytes = buffer.length;
  const sha256 = sha256Buffer(buffer);
  const signature = inspectBinarySignature(buffer);
  checks.push({
    name: "Non-Empty Binary",
    passed: sizeBytes > 0,
    detail: `${sizeBytes.toLocaleString()} bytes (${signature})`
  });
  if (format === "pptx") {
    const pkg = await validateOoxmlPackage(
      buffer,
      [
        "[Content_Types].xml",
        "_rels/.rels",
        "ppt/presentation.xml",
        "ppt/_rels/presentation.xml.rels"
      ],
      "ppt/slides/slide",
      "PPTX"
    );
    checks.push(...pkg.checks);
    errors.push(...pkg.errors);
    metrics.zipEntryCount = pkg.entryNames.size;
    if (pkg.entryNames.size > 0) {
      const hasLayout = Array.from(pkg.entryNames).some((k) => /^ppt\/slideLayouts\/slideLayout\d+\.xml$/i.test(k));
      const hasMaster = Array.from(pkg.entryNames).some((k) => /^ppt\/slideMasters\/slideMaster\d+\.xml$/i.test(k));
      const slideFiles = Array.from(pkg.entryNames).filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k)).sort();
      metrics.slideCount = slideFiles.length;
      checks.push({
        name: "Slide Layouts & Masters",
        passed: hasLayout && hasMaster && slideFiles.length >= 1,
        detail: `${slideFiles.length} slide(s), master=${hasMaster ? "ok" : "missing"}, layout=${hasLayout ? "ok" : "missing"}`
      });
      if (!hasLayout || !hasMaster || slideFiles.length === 0) {
        errors.push("PPTX is missing valid slide master, slide layout, or slides.");
      }
      let totalWords = 0;
      for (const sf of slideFiles) {
        const xml = await pkg.zip.files[sf].async("text");
        if (/<a:tr\s+h="0"/.test(xml)) {
          errors.push(`${sf} contains zero-height table row (<a:tr h="0">).`);
        }
        const texts = Array.from(xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)).map((m) => m[1]);
        totalWords += texts.join(" ").trim().split(/\s+/).filter(Boolean).length;
      }
      metrics.wordCount = totalWords;
      for (const cf of Array.from(pkg.entryNames).filter((k) => /^ppt\/charts\/chart\d+\.xml$/i.test(k))) {
        const cXml = await pkg.zip.files[cf].async("text");
        const declaredAxes = /* @__PURE__ */ new Set();
        const axRe = /<c:(?:catAx|valAx|dateAx|serAx)\b[\s\S]*?<c:axId\s+val="([^"]+)"\s*\/>/g;
        let am;
        while ((am = axRe.exec(cXml)) !== null) declaredAxes.add(am[1]);
        const plotMatch = cXml.match(/<c:(?:barChart|lineChart|areaChart)\b[\s\S]*?<\/c:(?:barChart|lineChart|areaChart)>/);
        if (plotMatch && declaredAxes.size > 0) {
          const refs = Array.from(plotMatch[0].matchAll(/<c:axId\s+val="([^"]+)"\s*\/>/g)).map((m) => m[1]);
          const orphan = refs.filter((id) => !declaredAxes.has(id));
          if (orphan.length > 0) {
            errors.push(`${cf} references non-existent axis ID(s): ${orphan.join(", ")}`);
          }
        }
      }
      checks.push({
        name: "PPTX Slide Content & Chart Schema",
        passed: totalWords > 0 && !errors.some((e) => e.includes("axis") || e.includes("zero-height")),
        detail: `${slideFiles.length} slide(s) parsed cleanly (${totalWords} words)`
      });
    }
  } else if (format === "docx") {
    const pkg = await validateOoxmlPackage(
      buffer,
      [
        "[Content_Types].xml",
        "_rels/.rels",
        "word/document.xml"
      ],
      "word/",
      "DOCX"
    );
    checks.push(...pkg.checks);
    errors.push(...pkg.errors);
    metrics.zipEntryCount = pkg.entryNames.size;
    try {
      const [rawRes, htmlRes] = await Promise.all([
        mammoth.extractRawText({ buffer }),
        mammoth.convertToHtml({ buffer })
      ]);
      const words = rawRes.value.trim().split(/\s+/).filter(Boolean).length;
      metrics.wordCount = words;
      const ok = words > 0 || htmlRes.value.trim().length > 0;
      checks.push({
        name: "DOCX Parser Reopen (Mammoth)",
        passed: ok,
        detail: ok ? `Reopened cleanly (${words} words extracted)` : "No readable text found in DOCX"
      });
      if (!ok) errors.push("DOCX reopened with zero readable content.");
    } catch (err) {
      const msg = `DOCX failed parser reopen: ${err instanceof Error ? err.message : String(err)}`;
      errors.push(msg);
      checks.push({ name: "DOCX Parser Reopen (Mammoth)", passed: false, detail: msg });
    }
  } else if (format === "xlsx") {
    const pkg = await validateOoxmlPackage(
      buffer,
      [
        "[Content_Types].xml",
        "_rels/.rels",
        "xl/workbook.xml",
        "xl/_rels/workbook.xml.rels"
      ],
      "xl/worksheets/sheet",
      "XLSX"
    );
    checks.push(...pkg.checks);
    errors.push(...pkg.errors);
    metrics.zipEntryCount = pkg.entryNames.size;
    try {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buffer);
      let rowCount = 0;
      let formulaCount = 0;
      wb.eachSheet((ws) => {
        ws.eachRow({ includeEmpty: false }, (row) => {
          rowCount += 1;
          row.eachCell((cell) => {
            if (cell.value && typeof cell.value === "object" && "formula" in cell.value) {
              formulaCount += 1;
            }
          });
        });
      });
      metrics.sheetCount = wb.worksheets.length;
      metrics.rowCount = rowCount;
      metrics.formulaCount = formulaCount;
      const ok = wb.worksheets.length >= 1 && rowCount >= 1;
      checks.push({
        name: "XLSX Workbook Reload (ExcelJS)",
        passed: ok,
        detail: `${wb.worksheets.length} sheet(s), ${rowCount} row(s), ${formulaCount} formula(s)`
      });
      if (!ok) errors.push("XLSX workbook has no worksheets or rows.");
    } catch (err) {
      const msg = `XLSX failed ExcelJS reload: ${err instanceof Error ? err.message : String(err)}`;
      errors.push(msg);
      checks.push({ name: "XLSX Workbook Reload (ExcelJS)", passed: false, detail: msg });
    }
  } else if (format === "pdf") {
    const hasHeader = buffer.subarray(0, 5).toString("ascii") === "%PDF-";
    const tailText = buffer.subarray(Math.max(0, buffer.length - 2048)).toString("latin1");
    const hasEof = tailText.includes("%%EOF");
    checks.push({
      name: "PDF Header & EOF Trailer",
      passed: hasHeader && hasEof,
      detail: hasHeader && hasEof ? `Valid ${signature} with %%EOF trailer` : "Invalid PDF header or missing %%EOF"
    });
    if (!hasHeader || !hasEof) {
      errors.push("PDF is missing %PDF- header or %%EOF trailer.");
    }
    try {
      const loaded = await PDFDocument.load(buffer, { ignoreEncryption: true });
      const pageCount = loaded.getPageCount();
      metrics.pageCount = pageCount;
      checks.push({
        name: "PDF Structure Reload (pdf-lib)",
        passed: pageCount >= 1,
        detail: `Loaded cleanly (${pageCount} page${pageCount === 1 ? "" : "s"})`
      });
      if (pageCount < 1) errors.push("PDF contains 0 pages.");
    } catch (err) {
      const msg = `PDF failed pdf-lib reload: ${err instanceof Error ? err.message : String(err)}`;
      errors.push(msg);
      checks.push({ name: "PDF Structure Reload (pdf-lib)", passed: false, detail: msg });
    }
    try {
      const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
      const task = pdfjs.getDocument({ data: new Uint8Array(buffer), useSystemFonts: true });
      const pdf = await task.promise;
      const firstPage = await pdf.getPage(1);
      const tc = await firstPage.getTextContent();
      const firstPageWords = tc.items.map((it) => it.str || "").join(" ").trim().split(/\s+/).filter(Boolean).length;
      metrics.pageCount = pdf.numPages;
      metrics.wordCount = firstPageWords;
      await task.destroy();
      checks.push({
        name: "PDF Rendering Parser (PDF.js)",
        passed: pdf.numPages >= 1,
        detail: `Parsed ${pdf.numPages} page(s) cleanly in PDF.js`
      });
    } catch (err) {
      const msg = `PDF.js failed to open PDF: ${err instanceof Error ? err.message : String(err)}`;
      errors.push(msg);
      checks.push({ name: "PDF Rendering Parser (PDF.js)", passed: false, detail: msg });
    }
  } else if (format === "csv") {
    const raw = buffer.toString("utf8").replace(/^\uFEFF/, "");
    const parsed = Papa.parse(raw, { skipEmptyLines: true });
    const rowCount = parsed.data.length;
    metrics.rowCount = rowCount;
    const fatalErrors = (parsed.errors || []).filter((e) => e.type === "Quotes" || e.type === "Delimiter");
    const ok = rowCount >= 1 && fatalErrors.length === 0;
    checks.push({
      name: "CSV Structure & UTF-8 Encoding",
      passed: ok,
      detail: ok ? `${rowCount} row(s) parsed cleanly` : fatalErrors[0]?.message || "Empty CSV"
    });
    if (!ok) errors.push(fatalErrors[0]?.message || "CSV contains no readable rows.");
  } else if (format === "json") {
    try {
      JSON.parse(buffer.toString("utf8"));
      checks.push({ name: "JSON Parse Check", passed: true, detail: "Valid JSON document" });
    } catch (err) {
      const msg = `Invalid JSON: ${err instanceof Error ? err.message : String(err)}`;
      errors.push(msg);
      checks.push({ name: "JSON Parse Check", passed: false, detail: msg });
    }
  } else if (format === "xml") {
    const xmlErr = checkXmlWellFormed(buffer.toString("utf8"), "document.xml");
    checks.push({
      name: "XML Well-Formedness",
      passed: !xmlErr,
      detail: xmlErr || "Valid XML 1.0 structure"
    });
    if (xmlErr) errors.push(xmlErr);
  } else if (format === "odt" || format === "ods" || format === "odp") {
    const pkg = await validateOoxmlPackage(
      buffer,
      ["mimetype", "META-INF/manifest.xml", "content.xml"],
      "content.xml",
      format.toUpperCase()
    );
    checks.push(...pkg.checks);
    errors.push(...pkg.errors);
    metrics.zipEntryCount = pkg.entryNames.size;
  } else if (format === "rtf") {
    const text2 = buffer.toString("utf8").trim();
    const ok = text2.startsWith("{\\rtf") && text2.endsWith("}");
    checks.push({
      name: "RTF Envelope Check",
      passed: ok,
      detail: ok ? "Valid {\\rtf1 ...} container" : "Missing RTF header/closing brace"
    });
    if (!ok) errors.push("Invalid RTF document container.");
  } else {
    const text2 = buffer.toString("utf8").trim();
    const words = text2.split(/\s+/).filter(Boolean).length;
    metrics.wordCount = words;
    const ok = text2.length > 0;
    checks.push({
      name: `${format.toUpperCase()} UTF-8 Content`,
      passed: ok,
      detail: ok ? `Valid UTF-8 (${words} words)` : "Document text is empty"
    });
    if (!ok) errors.push(`${format.toUpperCase()} file is empty.`);
  }
  return {
    valid: errors.length === 0,
    format,
    sizeBytes,
    sha256,
    signature,
    checks,
    errors,
    metrics
  };
}

// server/documentEngine.ts
var FORMAT_MIME_MAP = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  txt: "text/plain; charset=utf-8",
  csv: "text/csv; charset=utf-8",
  rtf: "application/rtf",
  md: "text/markdown; charset=utf-8",
  html: "text/html; charset=utf-8",
  json: "application/json; charset=utf-8",
  xml: "application/xml; charset=utf-8",
  odt: "application/vnd.oasis.opendocument.text",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  odp: "application/vnd.oasis.opendocument.presentation"
};
var SUPPORTED_FORMATS = new Set(
  Object.keys(FORMAT_MIME_MAP)
);
function resolveWritableVaultRoot() {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path3.join(os.tmpdir(), "metis-storage", "documents");
  }
  const localRoot = path3.resolve(process.cwd(), "storage", "documents");
  try {
    fs2.mkdirSync(localRoot, { recursive: true });
    fs2.accessSync(localRoot, fs2.constants.W_OK);
    return localRoot;
  } catch {
    return path3.join(os.tmpdir(), "metis-storage", "documents");
  }
}
var VAULT_ROOT = resolveWritableVaultRoot();
var INDEX_FILE = path3.join(VAULT_ROOT, "index.json");
function ensureVaultDir() {
  if (!fs2.existsSync(VAULT_ROOT)) {
    fs2.mkdirSync(VAULT_ROOT, { recursive: true });
  }
}
function isValidVaultId(id) {
  return /^[a-zA-Z0-9_-]{8,80}$/.test(id);
}
function resolveVaultFilePath(storedFileName) {
  ensureVaultDir();
  const base = path3.basename(storedFileName);
  const resolved = path3.resolve(VAULT_ROOT, base);
  if (!resolved.startsWith(VAULT_ROOT + path3.sep)) {
    throw new Error("Invalid file path reference.");
  }
  return resolved;
}
var DEFAULT_FOLDERS = [
  {
    id: "folder_general",
    name: "General",
    color: "#1D4ED8",
    createdAt: 17e11,
    updatedAt: 17e11
  },
  {
    id: "folder_reports",
    name: "Reports & Research",
    color: "#0891B2",
    createdAt: 17e11,
    updatedAt: 17e11
  },
  {
    id: "folder_exports",
    name: "Chat Exports",
    color: "#0284C7",
    createdAt: 17e11,
    updatedAt: 17e11
  }
];
function writeVaultIndex(data) {
  ensureVaultDir();
  const tmpPath = `${INDEX_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs2.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf8");
  fs2.renameSync(tmpPath, INDEX_FILE);
}
function readVaultIndex() {
  ensureVaultDir();
  let data;
  if (!fs2.existsSync(INDEX_FILE)) {
    data = { documents: [], folders: DEFAULT_FOLDERS.map((f) => ({ ...f })) };
  } else {
    try {
      const raw = fs2.readFileSync(INDEX_FILE, "utf8");
      const parsed = JSON.parse(raw);
      data = {
        documents: Array.isArray(parsed.documents) ? parsed.documents : [],
        folders: Array.isArray(parsed.folders) && parsed.folders.length > 0 ? parsed.folders : DEFAULT_FOLDERS.map((f) => ({ ...f }))
      };
    } catch {
      data = { documents: [], folders: DEFAULT_FOLDERS.map((f) => ({ ...f })) };
    }
  }
  try {
    const indexedFiles = new Set(data.documents.map((d) => d.storedFileName));
    const diskEntries = fs2.readdirSync(VAULT_ROOT);
    let recovered = false;
    for (const entry of diskEntries) {
      if (entry === "index.json" || entry.endsWith(".tmp")) continue;
      if (indexedFiles.has(entry)) continue;
      const m = entry.match(/^(doc_[a-zA-Z0-9_-]{8,60})\.([a-z0-9]{2,5})$/i);
      if (!m) continue;
      const [, docId, rawExt] = m;
      const ext = rawExt.toLowerCase();
      if (!SUPPORTED_FORMATS.has(ext)) continue;
      const fullPath = resolveVaultFilePath(entry);
      const stat = fs2.statSync(fullPath);
      if (!stat.isFile() || stat.size <= 0) continue;
      data.documents.push({
        id: docId,
        name: `Recovered ${ext.toUpperCase()} (${docId.slice(-6)}).${ext}`,
        format: ext,
        mimeType: FORMAT_MIME_MAP[ext],
        sizeBytes: stat.size,
        folderId: "folder_general",
        sourceType: "generated",
        summary: `Recovered ${ext.toUpperCase()} document from workspace storage.`,
        createdAt: Math.round(stat.birthtimeMs || stat.mtimeMs || Date.now()),
        updatedAt: Math.round(stat.mtimeMs || Date.now()),
        history: [{ timestamp: Date.now(), note: "Recovered into vault index" }],
        storedFileName: entry
      });
      recovered = true;
    }
    if (recovered) {
      writeVaultIndex(data);
    }
  } catch {
  }
  return data;
}
function listVaultData() {
  const data = readVaultIndex();
  const validDocs = data.documents.filter((doc) => {
    try {
      const p = resolveVaultFilePath(doc.storedFileName);
      return fs2.existsSync(p) && fs2.statSync(p).size > 0;
    } catch {
      return false;
    }
  });
  return {
    documents: validDocs.sort((a, b) => b.updatedAt - a.updatedAt),
    folders: data.folders
  };
}
function getVaultDocument(id) {
  if (!isValidVaultId(id)) return null;
  const data = readVaultIndex();
  return data.documents.find((d) => d.id === id) || null;
}
function sanitizeBaseFileName(raw, ext) {
  const clean = raw.replace(/[<>:"/\\|?*\x00-\x1F]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
  const stem = clean.replace(new RegExp(`\\.${ext}$`, "i"), "").trim() || "Metis Document";
  return `${stem}.${ext}`;
}
function writeBinaryFileAtomic(targetPath, buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error("Refusing to write an empty document buffer to disk.");
  }
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  fs2.writeFileSync(tmpPath, buffer);
  fs2.renameSync(tmpPath, targetPath);
  const readBack = fs2.readFileSync(targetPath);
  if (readBack.length !== buffer.length || sha256Buffer(readBack) !== sha256Buffer(buffer)) {
    try {
      fs2.unlinkSync(targetPath);
    } catch {
    }
    throw new Error("Disk write verification failed: stored binary does not match generated buffer.");
  }
}
function saveBufferToVault(params) {
  ensureVaultDir();
  const index = readVaultIndex();
  const now = Date.now();
  const safeName = sanitizeBaseFileName(params.name, params.format);
  const digest = sha256Buffer(params.buffer);
  if (params.existingId && isValidVaultId(params.existingId)) {
    const existing = index.documents.find((d) => d.id === params.existingId);
    if (existing) {
      const targetPath = resolveVaultFilePath(existing.storedFileName);
      writeBinaryFileAtomic(targetPath, params.buffer);
      existing.name = safeName;
      existing.sizeBytes = params.buffer.length;
      existing.sha256 = digest;
      existing.summary = params.summary.slice(0, 1800);
      existing.updatedAt = now;
      if (params.validation) existing.validation = params.validation;
      if (params.deckSpec) existing.deckSpec = params.deckSpec;
      if (params.sheetPreview) existing.sheetPreview = params.sheetPreview;
      existing.history = [
        { timestamp: now, note: params.historyNote || "Updated document" },
        ...existing.history
      ].slice(0, 20);
      writeVaultIndex(index);
      return existing;
    }
  }
  const id = `doc_${crypto7.randomUUID().replace(/-/g, "").slice(0, 20)}`;
  const storedFileName = `${id}.${params.format}`;
  const fullPath = resolveVaultFilePath(storedFileName);
  writeBinaryFileAtomic(fullPath, params.buffer);
  const meta = {
    id,
    name: safeName,
    format: params.format,
    mimeType: FORMAT_MIME_MAP[params.format],
    sizeBytes: params.buffer.length,
    sha256: digest,
    validation: params.validation,
    folderId: params.folderId || "folder_general",
    sourceType: params.sourceType,
    summary: params.summary.slice(0, 1800),
    createdAt: now,
    updatedAt: now,
    history: [
      {
        timestamp: now,
        note: params.historyNote || `Created (${params.format.toUpperCase()})`
      }
    ],
    storedFileName,
    deckSpec: params.deckSpec,
    sheetPreview: params.sheetPreview
  };
  index.documents = [meta, ...index.documents].slice(0, 250);
  writeVaultIndex(index);
  return meta;
}
async function saveValidatedBufferToVault(params) {
  let finalBuffer = params.buffer;
  if (params.format === "pptx") {
    finalBuffer = await normalizeAndRepairPptxBuffer(finalBuffer);
  }
  const validation = await validateDocumentBuffer(finalBuffer, params.format);
  if (!validation.valid) {
    throw new Error(
      `Generated ${params.format.toUpperCase()} failed integrity validation: ${validation.errors.join("; ")}`
    );
  }
  const meta = saveBufferToVault({
    ...params,
    buffer: finalBuffer,
    validation: {
      valid: validation.valid,
      signature: validation.signature,
      checkedAt: Date.now(),
      metrics: validation.metrics
    }
  });
  return { meta, validation };
}
function updateVaultDocumentMeta(id, updates) {
  if (!isValidVaultId(id)) return null;
  const index = readVaultIndex();
  const doc = index.documents.find((d) => d.id === id);
  if (!doc) return null;
  const now = Date.now();
  if (typeof updates.name === "string" && updates.name.trim()) {
    doc.name = sanitizeBaseFileName(updates.name.trim(), doc.format);
    doc.history = [{ timestamp: now, note: `Renamed to ${doc.name}` }, ...doc.history].slice(0, 20);
  }
  if (typeof updates.folderId === "string") {
    doc.folderId = updates.folderId;
  }
  if (typeof updates.summary === "string") {
    doc.summary = updates.summary.slice(0, 1800);
  }
  doc.updatedAt = now;
  writeVaultIndex(index);
  return doc;
}
function deleteVaultDocument(id) {
  if (!isValidVaultId(id)) return false;
  const index = readVaultIndex();
  const idx = index.documents.findIndex((d) => d.id === id);
  if (idx === -1) return false;
  const [removed] = index.documents.splice(idx, 1);
  try {
    const filePath = resolveVaultFilePath(removed.storedFileName);
    if (fs2.existsSync(filePath)) fs2.unlinkSync(filePath);
  } catch {
  }
  writeVaultIndex(index);
  return true;
}
function createVaultFolder(name, color = "#1D4ED8") {
  const index = readVaultIndex();
  const now = Date.now();
  const folder = {
    id: `folder_${crypto7.randomUUID().replace(/-/g, "").slice(0, 14)}`,
    name: name.trim().slice(0, 80) || "Untitled Folder",
    color: color.trim().slice(0, 30) || "#1D4ED8",
    createdAt: now,
    updatedAt: now
  };
  index.folders.push(folder);
  writeVaultIndex(index);
  return folder;
}
function deleteVaultFolder(folderId) {
  const index = readVaultIndex();
  const before = index.folders.length;
  index.folders = index.folders.filter((f) => f.id !== folderId);
  if (index.folders.length === before) return false;
  for (const doc of index.documents) {
    if (doc.folderId === folderId) doc.folderId = "folder_general";
  }
  writeVaultIndex(index);
  return true;
}
function escapeHtml2(input) {
  return String(input || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function escapeXml(input) {
  return cleanXmlText(input).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function sanitizeRichHtml(rawHtml) {
  return String(rawHtml || "").replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "").replace(/<(iframe|object|embed|form|meta|link|base)[\s\S]*?>[\s\S]*?(<\/\1>)?/gi, "").replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "").replace(/(href|src)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, '$1="#"');
}
function toWinAnsiSafe(input) {
  const replacements = {
    "\u2018": "'",
    "\u2019": "'",
    "\u201C": '"',
    "\u201D": '"',
    "\u2013": "-",
    "\u2014": "--",
    "\u2026": "...",
    "\u2022": "*",
    "\u25CF": "*",
    "\u25E6": "-",
    "\u2192": "->",
    "\u2190": "<-",
    "\u2194": "<->",
    "\u2264": "<=",
    "\u2265": ">=",
    "\u2260": "!=",
    "\xA0": " ",
    "\u20B9": "Rs.",
    "\u20AC": "EUR ",
    "\u2713": "[x]",
    "\u2714": "[x]",
    "\u2717": "[ ]",
    "\u2605": "*",
    "\xB7": " - ",
    "	": "    "
  };
  let out = String(input || "");
  for (const [k, v] of Object.entries(replacements)) {
    out = out.split(k).join(v);
  }
  let safe = "";
  for (let i = 0; i < out.length; i++) {
    const code = out.charCodeAt(i);
    if (code === 10 || code === 13 || code >= 32 && code <= 126 || code >= 160 && code <= 255) {
      safe += out[i];
    } else {
      safe += " ";
    }
  }
  return safe;
}
function detectFormatFromFilename(fileName, mimeType = "") {
  const ext = path3.extname(fileName || "").replace(".", "").toLowerCase();
  if (SUPPORTED_FORMATS.has(ext)) {
    return ext;
  }
  const lowerMime = mimeType.toLowerCase();
  if (lowerMime.includes("pdf")) return "pdf";
  if (lowerMime.includes("wordprocessingml")) return "docx";
  if (lowerMime.includes("presentationml")) return "pptx";
  if (lowerMime.includes("spreadsheetml")) return "xlsx";
  if (lowerMime.includes("csv")) return "csv";
  if (lowerMime.includes("html")) return "html";
  if (lowerMime.includes("json")) return "json";
  if (lowerMime.includes("xml")) return "xml";
  if (lowerMime.includes("markdown")) return "md";
  if (lowerMime.includes("rtf")) return "rtf";
  if (lowerMime.includes("opendocument.text")) return "odt";
  if (lowerMime.includes("opendocument.spreadsheet")) return "ods";
  if (lowerMime.includes("opendocument.presentation")) return "odp";
  return "txt";
}
async function extractDocumentContent(buffer, format) {
  if (format === "pdf") {
    try {
      const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
      const loadingTask = pdfjs.getDocument({
        data: new Uint8Array(buffer),
        useSystemFonts: true
      });
      const pdf = await loadingTask.promise;
      const numPages = pdf.numPages;
      const pages = [];
      for (let i = 1; i <= numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        const pageText = content.items.map((item) => item.str || "").join(" ").replace(/\s+/g, " ").trim();
        if (pageText) {
          pages.push(`--- Page ${i} ---
${pageText}`);
        }
      }
      await loadingTask.destroy();
      return {
        text: pages.join("\n\n") || "No selectable text layer was detected in this PDF (it may contain scanned images).",
        pageCount: numPages
      };
    } catch {
      const pdfDoc = await PDFDocument2.load(buffer, { ignoreEncryption: true });
      return {
        text: `PDF document loaded (${pdfDoc.getPageCount()} pages). Text layer extraction was limited for this PDF structure.`,
        pageCount: pdfDoc.getPageCount()
      };
    }
  }
  if (format === "docx") {
    const [rawRes, htmlRes] = await Promise.all([
      mammoth2.extractRawText({ buffer }),
      mammoth2.convertToHtml({ buffer })
    ]);
    return {
      text: rawRes.value.trim(),
      html: sanitizeRichHtml(htmlRes.value)
    };
  }
  if (format === "xlsx") {
    const wb = new ExcelJS2.Workbook();
    await wb.xlsx.load(buffer);
    const sheets = [];
    const tables = [];
    const textParts = [];
    wb.eachSheet((ws) => {
      const rows = [];
      ws.eachRow({ includeEmpty: false }, (row) => {
        const vals = row.values.slice(1).map((cell) => {
          if (cell == null) return "";
          if (typeof cell === "object" && "result" in cell) {
            const obj = cell;
            return obj.result != null ? String(obj.result) : obj.formula ? `=${obj.formula}` : "";
          }
          if (typeof cell === "object" && "text" in cell) {
            return String(cell.text || "");
          }
          return String(cell);
        });
        rows.push(vals);
      });
      sheets.push({ name: ws.name, rows });
      if (rows.length > 0) {
        tables.push({
          caption: ws.name,
          headers: rows[0],
          rows: rows.slice(1, 200)
        });
      }
      textParts.push(
        `## Sheet: ${ws.name}
${rows.map((r) => r.join(" | ")).join("\n")}`
      );
    });
    return {
      text: textParts.join("\n\n"),
      sheets,
      tables
    };
  }
  if (format === "csv") {
    const raw = buffer.toString("utf8").replace(/^\uFEFF/, "");
    const parsed = Papa2.parse(raw, { skipEmptyLines: true });
    const rows = (parsed.data || []).map((r) => r.map((c) => String(c ?? "")));
    return {
      text: rows.map((r) => r.join(" | ")).join("\n"),
      sheets: [{ name: "Sheet1", rows }],
      tables: rows.length > 0 ? [{ caption: "CSV Data", headers: rows[0], rows: rows.slice(1, 200) }] : []
    };
  }
  if (format === "pptx") {
    const zip = await JSZip2.loadAsync(buffer);
    const slideFiles = Object.keys(zip.files).filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k)).sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] || 0);
      const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] || 0);
      return na - nb;
    });
    const slides = [];
    for (let i = 0; i < slideFiles.length; i++) {
      const xml = await zip.files[slideFiles[i]].async("text");
      const texts = Array.from(xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)).map((m) => m[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim()).filter(Boolean);
      const slideNum = i + 1;
      const notesFile = zip.files[`ppt/notesSlides/notesSlide${slideNum}.xml`];
      let notes = "";
      if (notesFile) {
        const nXml = await notesFile.async("text");
        notes = Array.from(nXml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)).map((m) => m[1].trim()).filter(Boolean).join(" ");
      }
      slides.push({
        slideNumber: slideNum,
        title: texts[0] || `Slide ${slideNum}`,
        text: texts.join("\n"),
        notes: notes || void 0
      });
    }
    return {
      text: slides.map((s) => `Slide ${s.slideNumber}: ${s.title}
${s.text}${s.notes ? `
Notes: ${s.notes}` : ""}`).join("\n\n"),
      slides,
      pageCount: slides.length
    };
  }
  if (format === "odt" || format === "ods" || format === "odp") {
    try {
      const zip = await JSZip2.loadAsync(buffer);
      const contentFile = zip.files["content.xml"];
      if (contentFile) {
        const xml = await contentFile.async("text");
        const stripped = xml.replace(/<\/(text:p|text:h|table:table-row|draw:page)>/g, "\n").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
        return { text: stripped };
      }
    } catch {
    }
  }
  if (format === "rtf") {
    const raw = buffer.toString("utf8");
    const plain = raw.replace(/\\par[d]?/g, "\n").replace(/\\tab/g, "	").replace(/\\'[0-9a-fA-F]{2}/g, "").replace(/\\[a-z]+-?\d* ?/g, "").replace(/[{}]/g, "").replace(/\n{3,}/g, "\n\n").trim();
    return { text: plain };
  }
  if (format === "html") {
    const raw = buffer.toString("utf8");
    const cleanHtml = sanitizeRichHtml(raw);
    const plain = cleanHtml.replace(/<\/(p|div|h1|h2|h3|h4|li|tr|br)>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
    return { text: plain, html: cleanHtml };
  }
  return { text: buffer.toString("utf8") };
}
async function buildPdfFromStructuredSpec(spec, embeddedImages) {
  const pdfDoc = await PDFDocument2.create();
  pdfDoc.setTitle(toWinAnsiSafe(spec.title || "Metis Document"));
  pdfDoc.setAuthor(toWinAnsiSafe(spec.author || "Metis Document Studio"));
  pdfDoc.setCreator("Metis Document Studio");
  pdfDoc.setCreationDate(/* @__PURE__ */ new Date());
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = Math.max(36, Math.min(72, spec.marginPt || 52));
  const contentWidth = pageWidth - margin * 2;
  const bodySize = Math.max(9.5, Math.min(13, spec.fontSize || 10.5));
  const lineGap = bodySize * (spec.lineSpacing || 1.45);
  const royalBlue = rgb(0.114, 0.306, 0.847);
  const cyanAccent = rgb(0.024, 0.569, 0.698);
  const darkInk = rgb(0.09, 0.11, 0.16);
  const mutedInk = rgb(0.38, 0.43, 0.52);
  const lightBorder = rgb(0.84, 0.88, 0.94);
  const softFill = rgb(0.95, 0.97, 1);
  const codeBg = rgb(0.94, 0.95, 0.97);
  const wrapText = (text2, font, size, maxWidth) => {
    const safe = toWinAnsiSafe(text2);
    const out = [];
    for (const para of safe.split(/\r?\n/)) {
      if (!para.trim()) {
        out.push("");
        continue;
      }
      const words = para.split(/\s+/);
      let line = "";
      for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
          line = candidate;
        } else {
          if (line) out.push(line);
          if (font.widthOfTextAtSize(word, size) > maxWidth) {
            let chunk = "";
            for (const ch of word) {
              if (font.widthOfTextAtSize(chunk + ch, size) > maxWidth) {
                out.push(chunk);
                chunk = ch;
              } else {
                chunk += ch;
              }
            }
            line = chunk;
          } else {
            line = word;
          }
        }
      }
      if (line) out.push(line);
    }
    return out;
  };
  const shouldDrawCover = spec.includeCoverPage !== false && (spec.sections.length >= 3 || Boolean(spec.includeCoverPage));
  if (shouldDrawCover) {
    const cover = pdfDoc.addPage([pageWidth, pageHeight]);
    cover.drawRectangle({
      x: 0,
      y: pageHeight - 16,
      width: pageWidth,
      height: 16,
      color: royalBlue
    });
    cover.drawRectangle({
      x: 0,
      y: pageHeight - 20,
      width: pageWidth * 0.45,
      height: 4,
      color: cyanAccent
    });
    cover.drawText(toWinAnsiSafe((spec.style || "PROFESSIONAL DOCUMENT").toUpperCase()), {
      x: margin,
      y: pageHeight - 150,
      size: 10,
      font: fontBold,
      color: cyanAccent
    });
    let titleY = pageHeight - 195;
    const titleLines = wrapText(spec.title || "Untitled Document", fontBold, 28, contentWidth);
    for (const line of titleLines.slice(0, 4)) {
      cover.drawText(line, {
        x: margin,
        y: titleY,
        size: 28,
        font: fontBold,
        color: darkInk
      });
      titleY -= 36;
    }
    if (spec.subtitle) {
      titleY -= 8;
      const subLines = wrapText(spec.subtitle, fontRegular, 14, contentWidth);
      for (const line of subLines.slice(0, 4)) {
        cover.drawText(line, {
          x: margin,
          y: titleY,
          size: 14,
          font: fontRegular,
          color: mutedInk
        });
        titleY -= 20;
      }
    }
    cover.drawLine({
      start: { x: margin, y: titleY - 16 },
      end: { x: margin + 120, y: titleY - 16 },
      thickness: 2.5,
      color: royalBlue
    });
    if (spec.summary) {
      let sumY = titleY - 48;
      const sumLines = wrapText(spec.summary, fontRegular, 11, contentWidth);
      for (const line of sumLines.slice(0, 8)) {
        cover.drawText(line, {
          x: margin,
          y: sumY,
          size: 11,
          font: fontRegular,
          color: darkInk
        });
        sumY -= 17;
      }
    }
    cover.drawLine({
      start: { x: margin, y: 120 },
      end: { x: pageWidth - margin, y: 120 },
      thickness: 0.75,
      color: lightBorder
    });
    cover.drawText(
      toWinAnsiSafe(`Prepared by: ${spec.author || "Metis Document Studio"}`),
      { x: margin, y: 96, size: 10, font: fontBold, color: darkInk }
    );
    cover.drawText(
      toWinAnsiSafe(`Date: ${spec.date || (/* @__PURE__ */ new Date()).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}`),
      { x: margin, y: 78, size: 9.5, font: fontRegular, color: mutedInk }
    );
  }
  let tocPage = null;
  if (spec.includeToc && spec.sections.length >= 2) {
    tocPage = pdfDoc.addPage([pageWidth, pageHeight]);
  }
  let currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
  let cursorY = pageHeight - margin - 18;
  const bottomLimit = margin + 32;
  const ensureSpace = (neededHeight) => {
    if (cursorY - neededHeight < bottomLimit) {
      currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
      cursorY = pageHeight - margin - 18;
    }
  };
  if (!shouldDrawCover) {
    const titleLines = wrapText(spec.title || "Untitled Document", fontBold, 20, contentWidth);
    for (const line of titleLines) {
      ensureSpace(26);
      currentPage.drawText(line, {
        x: margin,
        y: cursorY,
        size: 20,
        font: fontBold,
        color: darkInk
      });
      cursorY -= 25;
    }
    if (spec.subtitle) {
      for (const line of wrapText(spec.subtitle, fontRegular, 11.5, contentWidth)) {
        ensureSpace(17);
        currentPage.drawText(line, {
          x: margin,
          y: cursorY,
          size: 11.5,
          font: fontRegular,
          color: mutedInk
        });
        cursorY -= 16;
      }
    }
    currentPage.drawLine({
      start: { x: margin, y: cursorY - 4 },
      end: { x: pageWidth - margin, y: cursorY - 4 },
      thickness: 1.5,
      color: royalBlue
    });
    cursorY -= 22;
  }
  const tocEntries = [];
  for (const section of spec.sections) {
    const level = section.level || 1;
    const hSize = level === 1 ? 15 : level === 2 ? 12.5 : 11;
    const headingLines = wrapText(section.heading || "Section", fontBold, hSize, contentWidth);
    ensureSpace(headingLines.length * (hSize + 5) + 28);
    tocEntries.push({
      heading: section.heading || "Section",
      pageNumber: pdfDoc.getPageCount()
    });
    cursorY -= level === 1 ? 8 : 4;
    for (const line of headingLines) {
      currentPage.drawText(line, {
        x: margin,
        y: cursorY,
        size: hSize,
        font: fontBold,
        color: level === 1 ? royalBlue : darkInk
      });
      cursorY -= hSize + 4;
    }
    if (level === 1) {
      currentPage.drawLine({
        start: { x: margin, y: cursorY + 2 },
        end: { x: margin + 96, y: cursorY + 2 },
        thickness: 1,
        color: lightBorder
      });
      cursorY -= 8;
    }
    for (const para of section.paragraphs || []) {
      const lines = wrapText(para, fontRegular, bodySize, contentWidth);
      for (const line of lines) {
        ensureSpace(lineGap + 2);
        if (line) {
          currentPage.drawText(line, {
            x: margin,
            y: cursorY,
            size: bodySize,
            font: fontRegular,
            color: darkInk
          });
        }
        cursorY -= lineGap;
      }
      cursorY -= 5;
    }
    for (const bullet of section.bullets || []) {
      const lines = wrapText(bullet, fontRegular, bodySize, contentWidth - 18);
      lines.forEach((line, idx) => {
        ensureSpace(lineGap + 2);
        if (idx === 0) {
          currentPage.drawText("*", {
            x: margin + 5,
            y: cursorY,
            size: bodySize,
            font: fontBold,
            color: cyanAccent
          });
        }
        currentPage.drawText(line, {
          x: margin + 16,
          y: cursorY,
          size: bodySize,
          font: fontRegular,
          color: darkInk
        });
        cursorY -= lineGap;
      });
      cursorY -= 2;
    }
    if (section.diagramSteps && section.diagramSteps.length > 0) {
      ensureSpace(58);
      const steps = section.diagramSteps.slice(0, 6);
      const boxGap = 10;
      const boxW = (contentWidth - boxGap * (steps.length - 1)) / steps.length;
      const boxH = 44;
      steps.forEach((step, idx) => {
        const bx = margin + idx * (boxW + boxGap);
        currentPage.drawRectangle({
          x: bx,
          y: cursorY - boxH,
          width: boxW,
          height: boxH,
          color: softFill,
          borderColor: royalBlue,
          borderWidth: 0.8
        });
        const stepLines = wrapText(step, fontBold, 8, boxW - 8).slice(0, 3);
        let sy = cursorY - 14;
        for (const sl of stepLines) {
          currentPage.drawText(sl, {
            x: bx + 4,
            y: sy,
            size: 8,
            font: fontBold,
            color: darkInk
          });
          sy -= 10;
        }
        if (idx < steps.length - 1) {
          currentPage.drawText("->", {
            x: bx + boxW + 1,
            y: cursorY - boxH / 2 - 3,
            size: 8,
            font: fontBold,
            color: cyanAccent
          });
        }
      });
      cursorY -= boxH + 14;
    }
    if (section.callout) {
      const cLines = wrapText(section.callout, fontRegular, bodySize - 0.5, contentWidth - 24);
      const boxH = cLines.length * (lineGap - 1) + 18;
      ensureSpace(boxH + 10);
      currentPage.drawRectangle({
        x: margin,
        y: cursorY - boxH + 8,
        width: contentWidth,
        height: boxH,
        color: softFill,
        borderColor: lightBorder,
        borderWidth: 0.75
      });
      let cy = cursorY - 6;
      for (const cl of cLines) {
        currentPage.drawText(cl, {
          x: margin + 12,
          y: cy,
          size: bodySize - 0.5,
          font: fontRegular,
          color: darkInk
        });
        cy -= lineGap - 1;
      }
      cursorY -= boxH + 8;
    }
    if (section.codeBlock?.code) {
      const codeLines = wrapText(section.codeBlock.code, fontMono, 8.5, contentWidth - 20);
      const chunkSize = 35;
      for (let start = 0; start < codeLines.length; start += chunkSize) {
        const slice = codeLines.slice(start, start + chunkSize);
        const boxH = slice.length * 11.5 + 18;
        ensureSpace(boxH + 8);
        currentPage.drawRectangle({
          x: margin,
          y: cursorY - boxH + 8,
          width: contentWidth,
          height: boxH,
          color: codeBg,
          borderColor: lightBorder,
          borderWidth: 0.6
        });
        let cy = cursorY - 6;
        for (const cl of slice) {
          currentPage.drawText(cl, {
            x: margin + 10,
            y: cy,
            size: 8.5,
            font: fontMono,
            color: darkInk
          });
          cy -= 11.5;
        }
        cursorY -= boxH + 6;
      }
    }
    if (section.table && section.table.headers.length > 0) {
      const cols = Math.min(section.table.headers.length, 7);
      const colW = contentWidth / cols;
      const cellSize = 8.5;
      const drawRow = (cells, isHeader, altRow) => {
        const wrappedCols = cells.slice(0, cols).map(
          (c) => wrapText(String(c ?? ""), isHeader ? fontBold : fontRegular, cellSize, colW - 10).slice(0, 4)
        );
        const maxLines = Math.max(1, ...wrappedCols.map((w) => w.length));
        const rowH = maxLines * 11.5 + 10;
        ensureSpace(rowH + 4);
        currentPage.drawRectangle({
          x: margin,
          y: cursorY - rowH,
          width: contentWidth,
          height: rowH,
          color: isHeader ? royalBlue : altRow ? softFill : rgb(1, 1, 1),
          borderColor: lightBorder,
          borderWidth: 0.6
        });
        wrappedCols.forEach((lines, cIdx) => {
          const cx = margin + cIdx * colW;
          if (cIdx > 0) {
            currentPage.drawLine({
              start: { x: cx, y: cursorY },
              end: { x: cx, y: cursorY - rowH },
              thickness: 0.5,
              color: lightBorder
            });
          }
          let ty = cursorY - 12;
          for (const ln of lines) {
            currentPage.drawText(ln, {
              x: cx + 5,
              y: ty,
              size: cellSize,
              font: isHeader ? fontBold : fontRegular,
              color: isHeader ? rgb(1, 1, 1) : darkInk
            });
            ty -= 11.5;
          }
        });
        cursorY -= rowH;
      };
      if (section.table.caption) {
        ensureSpace(18);
        currentPage.drawText(toWinAnsiSafe(section.table.caption), {
          x: margin,
          y: cursorY,
          size: 9.5,
          font: fontBold,
          color: mutedInk
        });
        cursorY -= 14;
      }
      drawRow(section.table.headers, true, false);
      (section.table.rows || []).slice(0, 60).forEach((row, idx) => {
        drawRow(row, false, idx % 2 === 1);
      });
      cursorY -= 12;
    }
  }
  if (embeddedImages && embeddedImages.length > 0) {
    for (const img of embeddedImages.slice(0, 8)) {
      try {
        const embedded = img.mimeType.includes("png") ? await pdfDoc.embedPng(img.bytes) : await pdfDoc.embedJpg(img.bytes);
        const dims = embedded.scaleToFit(contentWidth, 240);
        ensureSpace(dims.height + 28);
        if (img.label) {
          currentPage.drawText(toWinAnsiSafe(img.label), {
            x: margin,
            y: cursorY,
            size: 9,
            font: fontBold,
            color: mutedInk
          });
          cursorY -= 14;
        }
        currentPage.drawImage(embedded, {
          x: margin,
          y: cursorY - dims.height,
          width: dims.width,
          height: dims.height
        });
        cursorY -= dims.height + 16;
      } catch {
      }
    }
  }
  if (tocPage) {
    tocPage.drawText("Table of Contents", {
      x: margin,
      y: pageHeight - margin - 20,
      size: 20,
      font: fontBold,
      color: royalBlue
    });
    tocPage.drawLine({
      start: { x: margin, y: pageHeight - margin - 30 },
      end: { x: pageWidth - margin, y: pageHeight - margin - 30 },
      thickness: 1.2,
      color: lightBorder
    });
    let ty = pageHeight - margin - 58;
    for (const entry of tocEntries.slice(0, 32)) {
      const label = toWinAnsiSafe(entry.heading).slice(0, 72);
      const pgStr = String(entry.pageNumber);
      tocPage.drawText(label, {
        x: margin,
        y: ty,
        size: 11,
        font: fontRegular,
        color: darkInk
      });
      tocPage.drawText(pgStr, {
        x: pageWidth - margin - fontBold.widthOfTextAtSize(pgStr, 11),
        y: ty,
        size: 11,
        font: fontBold,
        color: royalBlue
      });
      ty -= 20;
      if (ty < margin + 30) break;
    }
  }
  const allPages = pdfDoc.getPages();
  const totalPages = allPages.length;
  const headerStr = toWinAnsiSafe(spec.headerText || spec.title || "Metis Document Studio").slice(0, 75);
  const footerStr = toWinAnsiSafe(spec.footerText || "Created with Metis Document Studio").slice(0, 75);
  allPages.forEach((page, idx) => {
    const isCover = shouldDrawCover && idx === 0;
    if (!isCover) {
      page.drawText(headerStr, {
        x: margin,
        y: pageHeight - 30,
        size: 8,
        font: fontRegular,
        color: mutedInk
      });
      page.drawLine({
        start: { x: margin, y: pageHeight - 36 },
        end: { x: pageWidth - margin, y: pageHeight - 36 },
        thickness: 0.4,
        color: lightBorder
      });
      page.drawLine({
        start: { x: margin, y: 36 },
        end: { x: pageWidth - margin, y: 36 },
        thickness: 0.4,
        color: lightBorder
      });
      page.drawText(footerStr, {
        x: margin,
        y: 22,
        size: 8,
        font: fontRegular,
        color: mutedInk
      });
      if (spec.includePageNumbers !== false) {
        const pLabel = `Page ${idx + 1} of ${totalPages}`;
        page.drawText(pLabel, {
          x: pageWidth - margin - fontRegular.widthOfTextAtSize(pLabel, 8),
          y: 22,
          size: 8,
          font: fontRegular,
          color: mutedInk
        });
      }
    }
    if (spec.watermark?.trim()) {
      const wm = toWinAnsiSafe(spec.watermark.trim()).slice(0, 40);
      page.drawText(wm, {
        x: pageWidth * 0.18,
        y: pageHeight * 0.42,
        size: 46,
        font: fontBold,
        color: rgb(0.75, 0.8, 0.88),
        opacity: 0.25,
        rotate: degrees(38)
      });
    }
  });
  const pdfBytes = await pdfDoc.save({ useObjectStreams: false });
  return Buffer.from(pdfBytes);
}
async function buildDocxFromStructuredSpec(spec, embeddedImages) {
  const children = [];
  const safeSections = Array.isArray(spec.sections) && spec.sections.length > 0 ? spec.sections : [
    {
      heading: cleanXmlText(spec.title || "Document Overview"),
      level: 1,
      paragraphs: [cleanXmlText(spec.summary || "Document content generated by Metis Document Studio.")]
    }
  ];
  if (spec.includeCoverPage !== false && safeSections.length >= 2) {
    children.push(
      new Paragraph({
        spacing: { before: 1400, after: 200 },
        children: [
          new TextRun({
            text: cleanXmlText((spec.style || "PROFESSIONAL DOCUMENT").toUpperCase()),
            bold: true,
            size: 20,
            color: "0891B2"
          })
        ]
      }),
      new Paragraph({
        spacing: { after: 240 },
        children: [
          new TextRun({
            text: cleanXmlText(spec.title || "Untitled Document"),
            bold: true,
            size: 56,
            color: "1D4ED8"
          })
        ]
      })
    );
    if (spec.subtitle) {
      children.push(
        new Paragraph({
          spacing: { after: 300 },
          children: [
            new TextRun({
              text: cleanXmlText(spec.subtitle),
              size: 28,
              color: "475569"
            })
          ]
        })
      );
    }
    if (spec.summary) {
      children.push(
        new Paragraph({
          spacing: { after: 480 },
          children: [
            new TextRun({
              text: cleanXmlText(spec.summary),
              size: 22,
              color: "1E293B"
            })
          ]
        })
      );
    }
    children.push(
      new Paragraph({
        spacing: { before: 1200 },
        children: [
          new TextRun({
            text: cleanXmlText(`Prepared by: ${spec.author || "Metis Document Studio"}`),
            bold: true,
            size: 22
          })
        ]
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: cleanXmlText(
              `Date: ${spec.date || (/* @__PURE__ */ new Date()).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}`
            ),
            size: 20,
            color: "64748B"
          }),
          new PageBreak()
        ]
      })
    );
  } else {
    children.push(
      new Paragraph({
        heading: HeadingLevel.TITLE,
        spacing: { after: 160 },
        children: [
          new TextRun({
            text: cleanXmlText(spec.title || "Untitled Document"),
            bold: true,
            color: "1D4ED8",
            size: 40
          })
        ]
      })
    );
    if (spec.subtitle) {
      children.push(
        new Paragraph({
          spacing: { after: 220 },
          children: [new TextRun({ text: cleanXmlText(spec.subtitle), color: "64748B", size: 24 })]
        })
      );
    }
  }
  if (spec.includeToc && safeSections.length >= 2) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { after: 160 },
        children: [new TextRun({ text: "Table of Contents", bold: true, color: "1D4ED8" })]
      }),
      ...safeSections.map(
        (sec, idx) => new Paragraph({
          spacing: { after: 80 },
          indent: { left: sec.level === 2 ? 360 : sec.level === 3 ? 720 : 0 },
          children: [
            new TextRun({
              text: `${idx + 1}. ${cleanXmlText(sec.heading || `Section ${idx + 1}`)}`,
              size: 22,
              color: sec.level === 1 || !sec.level ? "0F172A" : "475569",
              bold: sec.level === 1 || !sec.level
            })
          ]
        })
      ),
      new Paragraph({ children: [new PageBreak()] })
    );
  }
  for (const section of safeSections) {
    const headingLevel = section.level === 2 ? HeadingLevel.HEADING_2 : section.level === 3 ? HeadingLevel.HEADING_3 : HeadingLevel.HEADING_1;
    children.push(
      new Paragraph({
        heading: headingLevel,
        spacing: { before: 280, after: 120 },
        children: [
          new TextRun({
            text: cleanXmlText(section.heading || "Section"),
            bold: true,
            color: section.level === 1 || !section.level ? "1D4ED8" : "0F172A"
          })
        ]
      })
    );
    for (const para of section.paragraphs || []) {
      const cleanPara = cleanXmlText(para);
      if (!cleanPara.trim()) continue;
      children.push(
        new Paragraph({
          spacing: { after: 140, line: Math.round((spec.lineSpacing || 1.35) * 240) },
          children: [
            new TextRun({
              text: cleanPara,
              size: Math.round((spec.fontSize || 11) * 2)
            })
          ]
        })
      );
    }
    for (const bullet of section.bullets || []) {
      const cleanBullet = cleanXmlText(bullet);
      if (!cleanBullet.trim()) continue;
      children.push(
        new Paragraph({
          bullet: { level: 0 },
          spacing: { after: 80 },
          children: [new TextRun({ text: cleanBullet, size: Math.round((spec.fontSize || 11) * 2) })]
        })
      );
    }
    if (section.diagramSteps && section.diagramSteps.length > 0) {
      children.push(
        new Paragraph({
          spacing: { before: 120, after: 140 },
          shading: { type: ShadingType.CLEAR, fill: "EFF6FF" },
          children: [
            new TextRun({
              text: `Process Flow: ${section.diagramSteps.map((s) => cleanXmlText(s)).join("  \u2192  ")}`,
              bold: true,
              color: "1D4ED8",
              size: 20
            })
          ]
        })
      );
    }
    if (section.callout) {
      children.push(
        new Paragraph({
          spacing: { before: 120, after: 140 },
          shading: { type: ShadingType.CLEAR, fill: "F0F9FF" },
          children: [
            new TextRun({
              text: cleanXmlText(section.callout),
              italics: true,
              color: "0F172A",
              size: 21
            })
          ]
        })
      );
    }
    if (section.codeBlock?.code) {
      for (const line of cleanXmlText(section.codeBlock.code).split(/\r?\n/)) {
        children.push(
          new Paragraph({
            spacing: { after: 20 },
            shading: { type: ShadingType.CLEAR, fill: "F1F5F9" },
            children: [
              new TextRun({
                text: line || " ",
                font: "Courier New",
                size: 18,
                color: "0F172A"
              })
            ]
          })
        );
      }
      children.push(new Paragraph({ spacing: { after: 100 }, children: [] }));
    }
    if (section.table && Array.isArray(section.table.headers) && section.table.headers.length > 0) {
      const cleanHeaders = section.table.headers.map((h) => cleanXmlText(h || "Column"));
      const headerRow = new TableRow({
        tableHeader: true,
        children: cleanHeaders.map(
          (h) => new TableCell({
            shading: { type: ShadingType.CLEAR, fill: "1D4ED8" },
            children: [
              new Paragraph({
                children: [
                  new TextRun({ text: h, bold: true, color: "FFFFFF", size: 20 })
                ]
              })
            ]
          })
        )
      });
      const dataRows = (section.table.rows || []).map(
        (r, rowIdx) => new TableRow({
          children: cleanHeaders.map((_, colIdx) => {
            const cellText = cleanXmlText(Array.isArray(r) ? r[colIdx] ?? "" : "");
            return new TableCell({
              shading: rowIdx % 2 === 1 ? { type: ShadingType.CLEAR, fill: "F8FAFC" } : void 0,
              children: [
                new Paragraph({
                  children: [new TextRun({ text: cellText, size: 19 })]
                })
              ]
            });
          })
        })
      );
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
            bottom: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
            left: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
            right: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
            insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: "E2E8F0" },
            insideVertical: { style: BorderStyle.SINGLE, size: 2, color: "E2E8F0" }
          },
          rows: [headerRow, ...dataRows]
        }),
        new Paragraph({ spacing: { after: 140 }, children: [] })
      );
    }
  }
  if (embeddedImages && embeddedImages.length > 0) {
    for (const img of embeddedImages.slice(0, 6)) {
      try {
        const bytes = img.bytes;
        if (!bytes || bytes.length < 16) continue;
        const isPng = bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71;
        const isJpg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
        if (!isPng && !isJpg) continue;
        const imgType = isPng ? "png" : "jpg";
        if (img.label) {
          children.push(
            new Paragraph({
              spacing: { before: 140, after: 60 },
              children: [new TextRun({ text: cleanXmlText(img.label), bold: true, size: 20 })]
            })
          );
        }
        children.push(
          new Paragraph({
            spacing: { after: 180 },
            children: [
              new ImageRun({
                data: bytes,
                transformation: { width: 440, height: 260 },
                type: imgType
              })
            ]
          })
        );
      } catch {
      }
    }
  }
  const doc = new Document({
    creator: cleanXmlText(spec.author || "Metis Document Studio"),
    title: cleanXmlText(spec.title || "Metis Document"),
    features: { updateFields: true },
    sections: [
      {
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: cleanXmlText(spec.headerText || spec.title || "Metis Document Studio"),
                    color: "64748B",
                    size: 18
                  })
                ]
              })
            ]
          })
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: cleanXmlText(`${spec.footerText || "Metis Document Studio"}  |  Page `),
                    color: "64748B",
                    size: 18
                  }),
                  new TextRun({ children: [PageNumber.CURRENT], color: "1D4ED8", size: 18 }),
                  new TextRun({ text: " of ", color: "64748B", size: 18 }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], color: "1D4ED8", size: 18 })
                ]
              })
            ]
          })
        },
        children
      }
    ]
  });
  return Buffer.from(await Packer.toBuffer(doc));
}
var PPTX_THEMES = {
  "Royal Blue": {
    bg: "FFFFFF",
    coverBg: "0F2557",
    primary: "1D4ED8",
    accent: "06B6D4",
    text: "0F172A",
    muted: "475569",
    surface: "EFF6FF"
  },
  "Dark Tech": {
    bg: "0B1120",
    coverBg: "090E1A",
    primary: "38BDF8",
    accent: "22D3EE",
    text: "F8FAFC",
    muted: "94A3B8",
    surface: "1E293B"
  },
  "Corporate Slate": {
    bg: "F8FAFC",
    coverBg: "1E293B",
    primary: "1E40AF",
    accent: "0284C7",
    text: "0F172A",
    muted: "475569",
    surface: "E2E8F0"
  },
  "Emerald Research": {
    bg: "FFFFFF",
    coverBg: "064E3B",
    primary: "047857",
    accent: "0891B2",
    text: "0F172A",
    muted: "475569",
    surface: "ECFDF5"
  },
  "Minimalist": {
    bg: "FFFFFF",
    coverBg: "111827",
    primary: "111827",
    accent: "1D4ED8",
    text: "111827",
    muted: "6B7280",
    surface: "F3F4F6"
  }
};
async function buildPptxFromDeckSpec(deck, embeddedImages) {
  const requireCjs = createRequire(import.meta.url);
  const loadedPptx = requireCjs("pptxgenjs");
  const PptxConstructor = loadedPptx.default || loadedPptx;
  const pptx = new PptxConstructor();
  pptx.layout = "LAYOUT_WIDE";
  pptx.author = "Metis Document Studio";
  pptx.company = "Metis AI";
  pptx.subject = cleanXmlText(deck.topic || deck.subtitle || deck.title || "Presentation");
  pptx.title = cleanXmlText(deck.title || "Metis Presentation");
  const rawTheme = PPTX_THEMES[deck.colorScheme || "Royal Blue"] || PPTX_THEMES["Royal Blue"];
  const theme = {
    bg: cleanHexColor(rawTheme.bg, "FFFFFF"),
    coverBg: cleanHexColor(rawTheme.coverBg, "0F2557"),
    primary: cleanHexColor(rawTheme.primary, "1D4ED8"),
    accent: cleanHexColor(rawTheme.accent, "06B6D4"),
    text: cleanHexColor(rawTheme.text, "0F172A"),
    muted: cleanHexColor(rawTheme.muted, "475569"),
    surface: cleanHexColor(rawTheme.surface, "EFF6FF")
  };
  const slides = Array.isArray(deck.slides) && deck.slides.length > 0 ? deck.slides : [
    {
      slideNumber: 1,
      title: cleanXmlText(deck.title || "Presentation"),
      subtitle: cleanXmlText(deck.subtitle || "Generated by Metis Document Studio"),
      layout: "title"
    }
  ];
  const deckTitleClean = cleanXmlText(deck.title || "Metis Presentation");
  for (let i = 0; i < slides.length; i++) {
    const s = slides[i];
    const slide = pptx.addSlide();
    const isCover = i === 0 || s.layout === "title";
    const isConclusion = s.layout === "conclusion";
    const slideTitle = cleanXmlText(s.title || deckTitleClean || `Slide ${i + 1}`);
    const slideSubtitle = cleanXmlText(s.subtitle || (isCover ? deck.subtitle || "" : ""));
    const cleanBullets = (Array.isArray(s.bullets) ? s.bullets : []).map((b) => cleanXmlText(b)).filter((b) => b.trim().length > 0);
    if (isCover || isConclusion) {
      slide.background = { color: theme.coverBg };
      slide.addShape(pptx.ShapeType.rect, {
        x: 0,
        y: 0,
        w: 0.22,
        h: 7.5,
        fill: { color: theme.accent },
        line: { type: "none" }
      });
      slide.addText(cleanXmlText((deck.style || "PRESENTATION").toUpperCase()), {
        x: 0.9,
        y: 1.4,
        w: 11,
        h: 0.4,
        fontSize: 12,
        bold: true,
        color: theme.accent,
        fontFace: "Calibri"
      });
      slide.addText(slideTitle, {
        x: 0.9,
        y: 2,
        w: 11.4,
        h: 1.8,
        fontSize: 36,
        bold: true,
        color: "FFFFFF",
        fontFace: "Calibri"
      });
      if (slideSubtitle) {
        slide.addText(slideSubtitle, {
          x: 0.9,
          y: 3.95,
          w: 10.5,
          h: 1,
          fontSize: 18,
          color: "CBD5E1",
          fontFace: "Calibri"
        });
      }
      if (isConclusion && cleanBullets.length > 0) {
        slide.addText(
          cleanBullets.slice(0, 6).map((b) => ({
            text: b,
            options: { bullet: true, breakLine: true }
          })),
          {
            x: 0.9,
            y: 4.5,
            w: 11,
            h: 2,
            fontSize: 16,
            color: "E2E8F0",
            fontFace: "Calibri"
          }
        );
      }
      slide.addText(
        cleanXmlText(`Metis Document Studio  \xB7  ${deck.audience || "Executive Deck"}`),
        {
          x: 0.9,
          y: 6.75,
          w: 10,
          h: 0.35,
          fontSize: 11,
          color: "94A3B8",
          fontFace: "Calibri"
        }
      );
    } else {
      slide.background = { color: theme.bg };
      slide.addShape(pptx.ShapeType.rect, {
        x: 0,
        y: 0,
        w: 13.33,
        h: 0.1,
        fill: { color: theme.primary },
        line: { type: "none" }
      });
      slide.addText(slideTitle, {
        x: 0.7,
        y: 0.38,
        w: 11.5,
        h: 0.68,
        fontSize: 25,
        bold: true,
        color: theme.primary,
        fontFace: "Calibri"
      });
      if (slideSubtitle) {
        slide.addText(slideSubtitle, {
          x: 0.7,
          y: 1.06,
          w: 11.5,
          h: 0.4,
          fontSize: 13,
          color: theme.muted,
          fontFace: "Calibri"
        });
      }
      const contentY = slideSubtitle ? 1.58 : 1.28;
      const validChartPairs = [];
      if (s.layout === "chart" && s.chart && Array.isArray(s.chart.labels) && Array.isArray(s.chart.values)) {
        const count = Math.min(s.chart.labels.length, s.chart.values.length, 8);
        for (let ci = 0; ci < count; ci++) {
          const lbl = cleanXmlText(s.chart.labels[ci]).trim();
          const num = Number(s.chart.values[ci]);
          if (lbl && Number.isFinite(num)) {
            validChartPairs.push({ label: lbl, value: num });
          }
        }
      }
      if (s.layout === "chart" && validChartPairs.length >= 2) {
        const chartType = s.chart?.type === "pie" ? pptx.ChartType.pie : s.chart?.type === "line" ? pptx.ChartType.line : pptx.ChartType.bar;
        const chartTitle = cleanXmlText(s.chart?.title || "");
        slide.addChart(
          chartType,
          [
            {
              name: cleanXmlText(s.chart?.seriesName || slideTitle || "Series 1").slice(0, 60),
              labels: validChartPairs.map((p) => p.label),
              values: validChartPairs.map((p) => p.value)
            }
          ],
          {
            x: 0.7,
            y: contentY,
            w: cleanBullets.length > 0 ? 7.4 : 11.8,
            h: 4.8,
            showLegend: true,
            showTitle: Boolean(chartTitle),
            title: chartTitle || void 0,
            chartColors: [theme.primary, theme.accent, "0284C7", "0F766E", "4F46E5", "64748B"]
          }
        );
        if (cleanBullets.length > 0) {
          slide.addShape(pptx.ShapeType.roundRect, {
            x: 8.4,
            y: contentY,
            w: 4.2,
            h: 4.8,
            fill: { color: theme.surface },
            line: { color: theme.accent, width: 1 }
          });
          slide.addText(
            cleanBullets.slice(0, 6).map((b) => ({
              text: b,
              options: { bullet: true, breakLine: true }
            })),
            {
              x: 8.65,
              y: contentY + 0.3,
              w: 3.7,
              h: 4.2,
              fontSize: 14,
              color: theme.text,
              valign: "top",
              fontFace: "Calibri"
            }
          );
        }
      } else if (s.layout === "table" && s.table && Array.isArray(s.table.headers) && s.table.headers.length > 0) {
        const cleanHeaders = s.table.headers.slice(0, 7).map((h) => cleanXmlText(h || "Column"));
        const colW = Array(cleanHeaders.length).fill(Number((11.9 / cleanHeaders.length).toFixed(2)));
        const rows = [
          cleanHeaders.map((h) => ({
            text: h,
            options: { bold: true, fill: { color: theme.primary }, color: "FFFFFF", fontSize: 13 }
          })),
          ...(Array.isArray(s.table.rows) ? s.table.rows : []).slice(0, 8).map(
            (r, rIdx) => cleanHeaders.map((_, cIdx) => ({
              text: cleanXmlText(Array.isArray(r) ? r[cIdx] ?? "" : ""),
              options: {
                fill: { color: rIdx % 2 === 1 ? theme.surface : theme.bg },
                color: theme.text,
                fontSize: 12
              }
            }))
          )
        ];
        slide.addTable(rows, {
          x: 0.7,
          y: contentY,
          w: 11.9,
          colW,
          rowH: 0.44,
          border: { pt: 0.75, color: "CBD5E1" },
          margin: 0.08,
          fontFace: "Calibri"
        });
      } else if (s.layout === "diagram" && Array.isArray(s.diagramSteps) && s.diagramSteps.length > 0) {
        const steps = s.diagramSteps.map((st) => cleanXmlText(st)).filter(Boolean).slice(0, 5);
        if (steps.length > 0) {
          const gap = 0.35;
          const boxW = (11.9 - gap * (steps.length - 1)) / steps.length;
          steps.forEach((step, idx) => {
            const x = 0.7 + idx * (boxW + gap);
            slide.addShape(pptx.ShapeType.roundRect, {
              x,
              y: contentY + 0.45,
              w: boxW,
              h: 2.3,
              fill: { color: idx % 2 === 0 ? theme.primary : theme.surface },
              line: { color: theme.primary, width: 1.2 }
            });
            slide.addText(`${idx + 1}. ${step}`, {
              x: x + 0.14,
              y: contentY + 0.7,
              w: boxW - 0.28,
              h: 1.8,
              fontSize: 14,
              bold: true,
              color: idx % 2 === 0 ? "FFFFFF" : theme.text,
              align: "center",
              valign: "middle",
              fontFace: "Calibri"
            });
            if (idx < steps.length - 1) {
              slide.addText("\u2192", {
                x: x + boxW + 0.03,
                y: contentY + 1.3,
                w: 0.3,
                h: 0.5,
                fontSize: 20,
                bold: true,
                color: theme.accent,
                align: "center",
                fontFace: "Calibri"
              });
            }
          });
        }
        if (cleanBullets.length > 0) {
          slide.addText(
            cleanBullets.slice(0, 5).map((b) => ({
              text: b,
              options: { bullet: true, breakLine: true }
            })),
            {
              x: 0.7,
              y: contentY + 3.15,
              w: 11.9,
              h: 2,
              fontSize: 14,
              color: theme.text,
              fontFace: "Calibri"
            }
          );
        }
      } else if (s.layout === "two_column") {
        const left = (s.leftColumn?.length ? s.leftColumn : cleanBullets.slice(0, 3)).map((b) => cleanXmlText(b)).filter(Boolean);
        const right = (s.rightColumn?.length ? s.rightColumn : cleanBullets.slice(3, 6)).map((b) => cleanXmlText(b)).filter(Boolean);
        const safeLeft = left.length > 0 ? left : ["Key insights & highlights"];
        const safeRight = right.length > 0 ? right : ["Supporting details & outcomes"];
        slide.addShape(pptx.ShapeType.roundRect, {
          x: 0.7,
          y: contentY,
          w: 5.75,
          h: 4.9,
          fill: { color: theme.surface },
          line: { color: "CBD5E1", width: 0.75 }
        });
        slide.addText(
          safeLeft.map((b) => ({ text: b, options: { bullet: true, breakLine: true } })),
          {
            x: 0.95,
            y: contentY + 0.3,
            w: 5.25,
            h: 4.3,
            fontSize: 15,
            color: theme.text,
            valign: "top",
            fontFace: "Calibri"
          }
        );
        slide.addShape(pptx.ShapeType.roundRect, {
          x: 6.85,
          y: contentY,
          w: 5.75,
          h: 4.9,
          fill: { color: theme.surface },
          line: { color: "CBD5E1", width: 0.75 }
        });
        slide.addText(
          safeRight.map((b) => ({ text: b, options: { bullet: true, breakLine: true } })),
          {
            x: 7.1,
            y: contentY + 0.3,
            w: 5.25,
            h: 4.3,
            fontSize: 15,
            color: theme.text,
            valign: "top",
            fontFace: "Calibri"
          }
        );
      } else {
        const bullets = cleanBullets.length > 0 ? cleanBullets : [slideSubtitle || "Key takeaway"];
        slide.addText(
          bullets.slice(0, 8).map((b) => ({
            text: b,
            options: { bullet: true, breakLine: true, paraSpaceAfter: 12 }
          })),
          {
            x: 0.8,
            y: contentY + 0.15,
            w: 11.6,
            h: 5,
            fontSize: 18,
            color: theme.text,
            valign: "top",
            fontFace: "Calibri"
          }
        );
      }
      const slideImg = embeddedImages?.find((img) => (img.slideIndex ?? 1) === i);
      if (slideImg?.dataUri && /^data:image\/(png|jpeg|jpg);base64,/i.test(slideImg.dataUri)) {
        slide.addImage({
          data: slideImg.dataUri,
          x: 9.6,
          y: 4.8,
          w: 2.9,
          h: 1.8
        });
      }
      slide.addText(deckTitleClean, {
        x: 0.7,
        y: 7,
        w: 9.5,
        h: 0.3,
        fontSize: 10,
        color: theme.muted,
        fontFace: "Calibri"
      });
      slide.addText(`${i + 1} / ${slides.length}`, {
        x: 11.4,
        y: 7,
        w: 1.2,
        h: 0.3,
        fontSize: 10,
        bold: true,
        color: theme.primary,
        align: "right",
        fontFace: "Calibri"
      });
    }
    if (s.speakerNotes && cleanXmlText(s.speakerNotes).trim()) {
      slide.addNotes(cleanXmlText(s.speakerNotes));
    }
  }
  const out = await pptx.write({ outputType: "nodebuffer" });
  const rawBuffer = Buffer.isBuffer(out) ? out : Buffer.from(out);
  return await normalizeAndRepairPptxBuffer(rawBuffer);
}
var EXCEL_CELL_REF_RE = /^[A-Z]{1,3}[1-9]\d{0,6}$/;
async function buildXlsxFromWorkbookSpec(spec) {
  const wb = new ExcelJS2.Workbook();
  wb.creator = "Metis Document Studio";
  wb.created = /* @__PURE__ */ new Date();
  wb.modified = /* @__PURE__ */ new Date();
  wb.title = cleanXmlText(spec.title || "Metis Workbook");
  const previewSheets = [];
  const usedSheetNames = /* @__PURE__ */ new Set();
  const sourceSheets = Array.isArray(spec.sheets) && spec.sheets.length > 0 ? spec.sheets : [{ name: "Sheet1", headers: ["Item", "Value"], rows: [["Summary", 0]] }];
  for (let sIdx = 0; sIdx < sourceSheets.length; sIdx++) {
    const sheetSpec = sourceSheets[sIdx];
    const baseName = cleanXmlText(sheetSpec.name || `Sheet${sIdx + 1}`).replace(/[\\/*?:[\]]/g, "").replace(/^'+|'+$/g, "").trim().slice(0, 28) || `Sheet${sIdx + 1}`;
    let safeName = baseName;
    let dupCounter = 2;
    while (usedSheetNames.has(safeName.toLowerCase())) {
      safeName = `${baseName.slice(0, 25)} ${dupCounter++}`;
    }
    usedSheetNames.add(safeName.toLowerCase());
    const ws = wb.addWorksheet(safeName, {
      views: [{ state: "frozen", ySplit: 1 }]
    });
    const headers = Array.isArray(sheetSpec.headers) && sheetSpec.headers.length > 0 ? sheetSpec.headers.map((h) => cleanXmlText(h || "Column")) : ["Column 1"];
    const headerRow = ws.addRow(headers);
    headerRow.height = 24;
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF1D4ED8" }
      };
      cell.alignment = { vertical: "middle", horizontal: "left" };
      cell.border = {
        bottom: { style: "thin", color: { argb: "FF0891B2" } }
      };
    });
    const previewRows = [headers.map((h) => String(h))];
    const rawRows = Array.isArray(sheetSpec.rows) ? sheetSpec.rows : [];
    for (let rIdx = 0; rIdx < rawRows.length; rIdx++) {
      const rawRow = Array.isArray(rawRows[rIdx]) ? rawRows[rIdx] : [];
      const convertedRow = rawRow.map((val) => {
        if (typeof val === "number") return Number.isFinite(val) ? val : 0;
        if (typeof val === "string") {
          const clean = cleanXmlText(val).trim();
          if (clean.startsWith("=") && clean.length > 1) {
            return { formula: clean.slice(1) };
          }
          return clean;
        }
        return val == null ? "" : cleanXmlText(String(val));
      });
      const added = ws.addRow(convertedRow);
      added.height = 20;
      if (rIdx % 2 === 1) {
        added.eachCell((cell) => {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFF8FAFC" }
          };
        });
      }
      previewRows.push(rawRow.map((v) => v == null ? "" : cleanXmlText(String(v))));
    }
    if (Array.isArray(sheetSpec.formulas) && sheetSpec.formulas.length > 0) {
      for (const f of sheetSpec.formulas) {
        const labelCoord = String(f.labelCell || "").trim().toUpperCase();
        const formulaCoord = String(f.cell || "").trim().toUpperCase();
        const cleanFormula = cleanXmlText(f.formula || "").trim().replace(/^=+/, "");
        if (labelCoord && EXCEL_CELL_REF_RE.test(labelCoord) && f.label) {
          const lc = ws.getCell(labelCoord);
          lc.value = cleanXmlText(f.label);
          lc.font = { bold: true, color: { argb: "FF0F172A" } };
        }
        if (formulaCoord && EXCEL_CELL_REF_RE.test(formulaCoord) && cleanFormula) {
          const fc = ws.getCell(formulaCoord);
          fc.value = { formula: cleanFormula };
          fc.font = { bold: true, color: { argb: "FF1D4ED8" } };
          fc.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFEFF6FF" }
          };
          if (f.numFmt) fc.numFmt = cleanXmlText(f.numFmt);
        }
      }
    }
    if (headers.length > 0 && rawRows.length > 0) {
      ws.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: rawRows.length + 1, column: headers.length }
      };
    }
    ws.columns.forEach((col, cIdx) => {
      const hLen = String(headers[cIdx] || "").length;
      const maxCell = Math.max(
        hLen,
        ...rawRows.slice(0, 60).map((r) => String(Array.isArray(r) ? r[cIdx] ?? "" : "").length)
      );
      col.width = Math.max(12, Math.min(42, maxCell + 4));
    });
    previewSheets.push({ name: safeName, rows: previewRows });
  }
  const out = await wb.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(out),
    sheetPreview: { sheets: previewSheets }
  };
}
function buildMarkdownFromSpec(spec) {
  const lines = [];
  lines.push(`# ${spec.title || "Untitled Document"}`);
  if (spec.subtitle) lines.push(`*${spec.subtitle}*`);
  lines.push("");
  if (spec.summary) {
    lines.push(`> ${spec.summary}`);
    lines.push("");
  }
  for (const s of spec.sections) {
    const hashes = s.level === 3 ? "###" : s.level === 2 ? "##" : "##";
    lines.push(`${hashes} ${s.heading}`);
    lines.push("");
    for (const p of s.paragraphs || []) {
      lines.push(p);
      lines.push("");
    }
    for (const b of s.bullets || []) {
      lines.push(`- ${b}`);
    }
    if (s.bullets?.length) lines.push("");
    if (s.diagramSteps?.length) {
      lines.push(`**Process Flow:** ${s.diagramSteps.join(" \u2192 ")}`);
      lines.push("");
    }
    if (s.callout) {
      lines.push(`> ${s.callout}`);
      lines.push("");
    }
    if (s.codeBlock?.code) {
      lines.push("```" + (s.codeBlock.language || ""));
      lines.push(s.codeBlock.code);
      lines.push("```");
      lines.push("");
    }
    if (s.table && s.table.headers.length > 0) {
      lines.push(`| ${s.table.headers.join(" | ")} |`);
      lines.push(`| ${s.table.headers.map(() => "---").join(" | ")} |`);
      for (const r of s.table.rows || []) {
        lines.push(`| ${s.table.headers.map((_, i) => String(r[i] ?? "")).join(" | ")} |`);
      }
      lines.push("");
    }
  }
  return lines.join("\n").trim() + "\n";
}
function buildHtmlFromSpec(spec) {
  const sectionHtml = spec.sections.map((s) => {
    const tag = s.level === 3 ? "h3" : "h2";
    const parts = [`<${tag}>${escapeHtml2(s.heading)}</${tag}>`];
    for (const p of s.paragraphs || []) {
      parts.push(`<p>${escapeHtml2(p)}</p>`);
    }
    if (s.bullets?.length) {
      parts.push(`<ul>${s.bullets.map((b) => `<li>${escapeHtml2(b)}</li>`).join("")}</ul>`);
    }
    if (s.diagramSteps?.length) {
      parts.push(
        `<div class="diagram">${s.diagramSteps.map((st) => `<span class="node">${escapeHtml2(st)}</span>`).join(`<span class="arrow">\u2192</span>`)}</div>`
      );
    }
    if (s.callout) {
      parts.push(`<div class="callout">${escapeHtml2(s.callout)}</div>`);
    }
    if (s.codeBlock?.code) {
      parts.push(`<pre><code>${escapeHtml2(s.codeBlock.code)}</code></pre>`);
    }
    if (s.table && s.table.headers.length > 0) {
      parts.push(
        `<table><thead><tr>${s.table.headers.map((h) => `<th>${escapeHtml2(h)}</th>`).join("")}</tr></thead><tbody>${(s.table.rows || []).map(
          (r) => `<tr>${s.table.headers.map((_, i) => `<td>${escapeHtml2(String(r[i] ?? ""))}</td>`).join("")}</tr>`
        ).join("")}</tbody></table>`
      );
    }
    return `<section>${parts.join("\n")}</section>`;
  }).join("\n");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml2(spec.title || "Metis Document")}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0F172A; background: #F8FAFC; margin: 0; padding: 36px 20px; line-height: 1.65; }
  .sheet { max-width: 860px; margin: 0 auto; background: #FFFFFF; padding: 48px 54px; border: 1px solid #E2E8F0; border-radius: 10px; }
  h1 { color: #1D4ED8; font-size: 30px; margin: 0 0 8px; }
  .subtitle { color: #475569; font-size: 15px; margin-bottom: 24px; }
  h2 { color: #1D4ED8; font-size: 19px; border-bottom: 1px solid #E2E8F0; padding-bottom: 6px; margin-top: 28px; }
  h3 { color: #0F172A; font-size: 16px; margin-top: 20px; }
  table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 14px; }
  th { background: #1D4ED8; color: #FFFFFF; text-align: left; padding: 9px 12px; }
  td { border: 1px solid #E2E8F0; padding: 8px 12px; }
  tr:nth-child(even) td { background: #F8FAFC; }
  pre { background: #0F172A; color: #E2E8F0; padding: 14px 16px; border-radius: 6px; overflow-x: auto; font-size: 13px; }
  .callout { background: #EFF6FF; border: 1px solid #BFDBFE; padding: 12px 16px; border-radius: 6px; margin: 14px 0; }
  .diagram { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 14px 0; }
  .diagram .node { background: #EFF6FF; border: 1px solid #1D4ED8; color: #1D4ED8; font-weight: 600; padding: 6px 12px; border-radius: 6px; font-size: 13px; }
  .diagram .arrow { color: #0891B2; font-weight: 700; }
  footer { margin-top: 36px; padding-top: 14px; border-top: 1px solid #E2E8F0; font-size: 12px; color: #64748B; }
</style>
</head>
<body>
  <article class="sheet">
    <h1>${escapeHtml2(spec.title || "Metis Document")}</h1>
    ${spec.subtitle ? `<p class="subtitle">${escapeHtml2(spec.subtitle)}</p>` : ""}
    ${spec.summary ? `<div class="callout">${escapeHtml2(spec.summary)}</div>` : ""}
    ${sectionHtml}
    <footer>${escapeHtml2(spec.footerText || "Created with Metis Document Studio")} \xB7 ${escapeHtml2(spec.date || (/* @__PURE__ */ new Date()).toLocaleDateString())}</footer>
  </article>
</body>
</html>`;
}
function buildRtfFromSpec(spec) {
  const esc = (s) => toWinAnsiSafe(s).replace(/\\/g, "\\\\").replace(/\{/g, "\\{").replace(/\}/g, "\\}").replace(/\r?\n/g, "\\par\n");
  const body = [
    `{\\b\\fs36\\cf1 ${esc(spec.title || "Metis Document")}}\\par`
  ];
  if (spec.subtitle) body.push(`{\\i\\fs22\\cf2 ${esc(spec.subtitle)}}\\par\\par`);
  for (const s of spec.sections) {
    body.push(`{\\b\\fs28\\cf1 ${esc(s.heading)}}\\par`);
    for (const p of s.paragraphs || []) {
      body.push(`{\\fs22 ${esc(p)}}\\par\\par`);
    }
    for (const b of s.bullets || []) {
      body.push(`{\\fs22 \\bullet  ${esc(b)}}\\par`);
    }
    if (s.table?.headers.length) {
      body.push(`{\\b\\fs20 ${esc(s.table.headers.join(" | "))}}\\par`);
      for (const r of s.table.rows || []) {
        body.push(`{\\fs20 ${esc(r.join(" | "))}}\\par`);
      }
      body.push("\\par");
    }
  }
  return `{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0 Helvetica;}}{\\colortbl;\\red29\\green78\\blue216;\\red71\\green85\\blue105;}\\f0
${body.join("\n")}
}`;
}
function buildPlainTextFromSpec(spec) {
  const lines = [
    (spec.title || "Metis Document").toUpperCase(),
    "=".repeat(Math.min(72, (spec.title || "Metis Document").length + 4))
  ];
  if (spec.subtitle) lines.push(spec.subtitle);
  lines.push("");
  if (spec.summary) {
    lines.push(spec.summary, "");
  }
  for (const s of spec.sections) {
    lines.push(s.heading, "-".repeat(Math.min(60, s.heading.length + 2)));
    for (const p of s.paragraphs || []) lines.push(p, "");
    for (const b of s.bullets || []) lines.push(`  * ${b}`);
    if (s.bullets?.length) lines.push("");
    if (s.codeBlock?.code) lines.push(s.codeBlock.code, "");
    if (s.table?.headers.length) {
      lines.push(s.table.headers.join("	|	"));
      for (const r of s.table.rows || []) lines.push(r.join("	|	"));
      lines.push("");
    }
  }
  return lines.join("\n").trim() + "\n";
}
function buildXmlFromSpec(spec) {
  const sectionsXml = spec.sections.map(
    (s) => `  <section heading="${escapeXml(s.heading)}">
${(s.paragraphs || []).map((p) => `    <paragraph>${escapeXml(p)}</paragraph>`).join("\n")}
${(s.bullets || []).map((b) => `    <item>${escapeXml(b)}</item>`).join("\n")}
  </section>`
  ).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<document title="${escapeXml(spec.title)}" author="${escapeXml(spec.author || "Metis Document Studio")}">
  <summary>${escapeXml(spec.summary || "")}</summary>
${sectionsXml}
</document>
`;
}
async function buildOdtFromSpec(spec) {
  const zip = new JSZip2();
  zip.file("mimetype", "application/vnd.oasis.opendocument.text", { compression: "STORE" });
  zip.file(
    "META-INF/manifest.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`
  );
  const bodyBlocks = [
    `<text:h text:outline-level="1">${escapeXml(spec.title || "Metis Document")}</text:h>`
  ];
  if (spec.subtitle) bodyBlocks.push(`<text:p>${escapeXml(spec.subtitle)}</text:p>`);
  for (const s of spec.sections) {
    bodyBlocks.push(`<text:h text:outline-level="2">${escapeXml(s.heading)}</text:h>`);
    for (const p of s.paragraphs || []) bodyBlocks.push(`<text:p>${escapeXml(p)}</text:p>`);
    for (const b of s.bullets || []) bodyBlocks.push(`<text:p>\u2022 ${escapeXml(b)}</text:p>`);
  }
  zip.file(
    "content.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" office:version="1.2">
  <office:body><office:text>${bodyBlocks.join("\n")}</office:text></office:body>
</office:document-content>`
  );
  return Buffer.from(await zip.generateAsync({ type: "nodebuffer" }));
}
async function buildOdsFromSheets(sheets) {
  const zip = new JSZip2();
  zip.file("mimetype", "application/vnd.oasis.opendocument.spreadsheet", { compression: "STORE" });
  zip.file(
    "META-INF/manifest.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.spreadsheet"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`
  );
  const tablesXml = sheets.map((sh) => {
    const rowsXml = sh.rows.map(
      (row) => `<table:table-row>${row.map(
        (cell) => `<table:table-cell office:value-type="string"><text:p>${escapeXml(cell)}</text:p></table:table-cell>`
      ).join("")}</table:table-row>`
    ).join("\n");
    return `<table:table table:name="${escapeXml(sh.name)}">${rowsXml}</table:table>`;
  }).join("\n");
  zip.file(
    "content.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" office:version="1.2">
  <office:body><office:spreadsheet>${tablesXml}</office:spreadsheet></office:body>
</office:document-content>`
  );
  return Buffer.from(await zip.generateAsync({ type: "nodebuffer" }));
}
async function buildOdpFromDeckSpec(deck) {
  const zip = new JSZip2();
  zip.file("mimetype", "application/vnd.oasis.opendocument.presentation", { compression: "STORE" });
  zip.file(
    "META-INF/manifest.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.presentation"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`
  );
  const pagesXml = deck.slides.map(
    (s, idx) => `<draw:page draw:name="Slide${idx + 1}">
  <draw:frame svg:width="24cm" svg:height="3cm" svg:x="2cm" svg:y="1.5cm">
    <draw:text-box><text:p>${escapeXml(s.title)}</text:p></draw:text-box>
  </draw:frame>
  <draw:frame svg:width="24cm" svg:height="12cm" svg:x="2cm" svg:y="5cm">
    <draw:text-box>${(s.bullets || [s.subtitle || ""]).filter(Boolean).map((b) => `<text:p>\u2022 ${escapeXml(b)}</text:p>`).join("")}</draw:text-box>
  </draw:frame>
</draw:page>`
  ).join("\n");
  zip.file(
    "content.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" office:version="1.2">
  <office:body><office:presentation>${pagesXml}</office:presentation></office:body>
</office:document-content>`
  );
  return Buffer.from(await zip.generateAsync({ type: "nodebuffer" }));
}
function structuredSpecFromPlainText(title, text2, tables) {
  const blocks = String(text2 || "").split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  const sections = [];
  let current = { heading: "Document Content", level: 1, paragraphs: [], bullets: [] };
  for (const block of blocks) {
    if (/^#{1,3}\s+/.test(block)) {
      if ((current.paragraphs?.length || 0) > 0 || (current.bullets?.length || 0) > 0) {
        sections.push(current);
      }
      const level = block.startsWith("###") ? 3 : block.startsWith("##") ? 2 : 1;
      current = {
        heading: block.replace(/^#{1,3}\s+/, "").trim(),
        level,
        paragraphs: [],
        bullets: []
      };
    } else if (/^--- Page \d+ ---/.test(block)) {
      if ((current.paragraphs?.length || 0) > 0 || (current.bullets?.length || 0) > 0) {
        sections.push(current);
      }
      const lines = block.split("\n");
      current = {
        heading: lines[0].replace(/---/g, "").trim(),
        level: 2,
        paragraphs: lines.slice(1).filter(Boolean),
        bullets: []
      };
    } else if (/^[-*•]\s+/.test(block)) {
      const items = block.split("\n").map((l) => l.replace(/^[-*•]\s+/, "").trim()).filter(Boolean);
      current.bullets = [...current.bullets || [], ...items];
    } else {
      current.paragraphs = [...current.paragraphs || [], block];
    }
  }
  if ((current.paragraphs?.length || 0) > 0 || (current.bullets?.length || 0) > 0 || sections.length === 0) {
    sections.push(current);
  }
  if (tables && tables.length > 0) {
    for (const tbl of tables) {
      sections.push({
        heading: tbl.caption || "Extracted Table",
        level: 2,
        table: tbl
      });
    }
  }
  return {
    title: title || "Converted Document",
    includeCoverPage: false,
    includePageNumbers: true,
    sections
  };
}
function structuredSpecFromRichHtml(title, html, layout) {
  const clean = sanitizeRichHtml(html);
  const tokens = clean.replace(/<(h1|h2|h3)[^>]*>([\s\S]*?)<\/\1>/gi, "\n@@HEADING:$1@@$2@@END@@\n").replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "\n@@BULLET@@$1@@END@@\n").replace(/<(p|div|br)[^>]*>/gi, "\n").replace(/<\/(p|div)>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');
  const sections = [];
  let current = { heading: title || "Document", level: 1, paragraphs: [], bullets: [] };
  for (const rawLine of tokens.split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;
    const hMatch = line.match(/^@@HEADING:(h[1-3])@@([\s\S]*?)@@END@@$/i);
    if (hMatch) {
      if ((current.paragraphs?.length || 0) > 0 || (current.bullets?.length || 0) > 0) {
        sections.push(current);
      }
      const lvl = hMatch[1].toLowerCase() === "h3" ? 3 : hMatch[1].toLowerCase() === "h2" ? 2 : 1;
      current = {
        heading: hMatch[2].trim() || "Section",
        level: lvl,
        paragraphs: [],
        bullets: []
      };
      continue;
    }
    const bMatch = line.match(/^@@BULLET@@([\s\S]*?)@@END@@$/i);
    if (bMatch) {
      current.bullets = [...current.bullets || [], bMatch[1].trim()];
      continue;
    }
    current.paragraphs = [...current.paragraphs || [], line];
  }
  if ((current.paragraphs?.length || 0) > 0 || (current.bullets?.length || 0) > 0 || sections.length === 0) {
    sections.push(current);
  }
  return {
    title: title || "Edited Document",
    includeCoverPage: false,
    fontSize: layout?.fontSize || 11,
    lineSpacing: layout?.lineSpacing || 1.45,
    marginPt: layout?.marginPt || 52,
    headerText: layout?.headerText,
    footerText: layout?.footerText,
    includePageNumbers: layout?.includePageNumbers !== false,
    watermark: layout?.watermark,
    sections
  };
}
async function renderStructuredSpecToFormat(spec, format, embeddedImages) {
  switch (format) {
    case "pdf":
      return { buffer: await buildPdfFromStructuredSpec(spec, embeddedImages) };
    case "docx":
      return { buffer: await buildDocxFromStructuredSpec(spec, embeddedImages) };
    case "md":
      return { buffer: Buffer.from(buildMarkdownFromSpec(spec), "utf8") };
    case "html":
      return { buffer: Buffer.from(buildHtmlFromSpec(spec), "utf8") };
    case "rtf":
      return { buffer: Buffer.from(buildRtfFromSpec(spec), "utf8") };
    case "xml":
      return { buffer: Buffer.from(buildXmlFromSpec(spec), "utf8") };
    case "json":
      return { buffer: Buffer.from(JSON.stringify(spec, null, 2), "utf8") };
    case "odt":
      return { buffer: await buildOdtFromSpec(spec) };
    case "csv": {
      const table = spec.sections.find((s) => s.table?.headers.length)?.table;
      const rows = table ? [table.headers, ...table.rows || []] : [
        ["Section", "Content"],
        ...spec.sections.map((s) => [
          s.heading,
          [...s.paragraphs || [], ...s.bullets || []].join(" ")
        ])
      ];
      const csvText = "\uFEFF" + Papa2.unparse(rows, { newline: "\r\n" });
      return { buffer: Buffer.from(csvText, "utf8") };
    }
    case "xlsx": {
      const sheets = [];
      for (const s of spec.sections) {
        if (s.table?.headers.length) {
          sheets.push({
            name: s.table.caption || s.heading || "Data",
            headers: s.table.headers,
            rows: s.table.rows || []
          });
        }
      }
      if (sheets.length === 0) {
        sheets.push({
          name: "Document",
          headers: ["Section", "Details"],
          rows: spec.sections.map((s) => [
            s.heading,
            [...s.paragraphs || [], ...s.bullets || []].join(" | ")
          ])
        });
      }
      return await buildXlsxFromWorkbookSpec({ title: spec.title, sheets });
    }
    case "ods": {
      const table = spec.sections.find((s) => s.table?.headers.length)?.table;
      const rows = table ? [table.headers, ...table.rows || []] : [
        ["Section", "Details"],
        ...spec.sections.map((s) => [
          s.heading,
          [...s.paragraphs || [], ...s.bullets || []].join(" ")
        ])
      ];
      return { buffer: await buildOdsFromSheets([{ name: "Sheet1", rows }]) };
    }
    case "pptx":
    case "odp": {
      const deck = {
        title: spec.title,
        subtitle: spec.subtitle,
        style: spec.style || "Professional",
        slides: [
          {
            slideNumber: 1,
            title: spec.title,
            subtitle: spec.subtitle || spec.summary,
            layout: "title"
          },
          ...spec.sections.slice(0, 18).map((s, idx) => ({
            slideNumber: idx + 2,
            title: s.heading,
            layout: s.table?.headers.length ? "table" : s.diagramSteps?.length ? "diagram" : "bullets",
            bullets: [
              ...s.bullets || [],
              ...(s.paragraphs || []).map((p) => p.slice(0, 180))
            ].slice(0, 6),
            table: s.table,
            diagramSteps: s.diagramSteps
          }))
        ]
      };
      return {
        buffer: format === "odp" ? await buildOdpFromDeckSpec(deck) : await buildPptxFromDeckSpec(deck)
      };
    }
    default:
      return { buffer: Buffer.from(buildPlainTextFromSpec(spec), "utf8") };
  }
}
async function runPdfToolkitOp(params) {
  const parsePageIndices = (raw, total2) => {
    const out = [];
    for (const part of String(raw || "").split(",")) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const rangeMatch = trimmed.match(/^(\d+)\s*-\s*(\d+)$/);
      if (rangeMatch) {
        const a = Math.max(1, Number(rangeMatch[1]));
        const b = Math.min(total2, Number(rangeMatch[2]));
        for (let p = a; p <= b; p++) out.push(p - 1);
      } else {
        const n = Number(trimmed);
        if (Number.isInteger(n) && n >= 1 && n <= total2) out.push(n - 1);
      }
    }
    return out;
  };
  if (params.operation === "images-to-pdf") {
    if (!params.imageFiles?.length) {
      throw new Error("Upload at least one PNG or JPEG image to convert to PDF.");
    }
    const outPdf = await PDFDocument2.create();
    for (const img of params.imageFiles) {
      const embedded = img.mimeType.includes("png") ? await outPdf.embedPng(img.buffer) : await outPdf.embedJpg(img.buffer);
      const page = outPdf.addPage([595.28, 841.89]);
      const dims = embedded.scaleToFit(515, 760);
      page.drawImage(embedded, {
        x: (595.28 - dims.width) / 2,
        y: (841.89 - dims.height) / 2,
        width: dims.width,
        height: dims.height
      });
    }
    const bytes2 = await outPdf.save({ useObjectStreams: false });
    return {
      buffer: Buffer.from(bytes2),
      summary: `Created a ${outPdf.getPageCount()}-page PDF from ${params.imageFiles.length} image(s).`,
      pageCount: outPdf.getPageCount()
    };
  }
  if (params.operation === "merge") {
    if (params.pdfBuffers.length < 2) {
      throw new Error("Upload at least two PDF files to merge.");
    }
    const merged = await PDFDocument2.create();
    for (const buf of params.pdfBuffers) {
      const src = await PDFDocument2.load(buf, { ignoreEncryption: true });
      const copied2 = await merged.copyPages(src, src.getPageIndices());
      copied2.forEach((p) => merged.addPage(p));
    }
    const bytes2 = await merged.save({ useObjectStreams: true });
    return {
      buffer: Buffer.from(bytes2),
      summary: `Merged ${params.pdfBuffers.length} PDFs into ${merged.getPageCount()} pages.`,
      pageCount: merged.getPageCount()
    };
  }
  if (!params.pdfBuffers[0]) {
    throw new Error("Provide a PDF file for this operation.");
  }
  const srcDoc = await PDFDocument2.load(params.pdfBuffers[0], { ignoreEncryption: true });
  const total = srcDoc.getPageCount();
  if (params.operation === "split") {
    const indices = parsePageIndices(params.pageRange || "1", total);
    if (indices.length === 0) {
      throw new Error(`Invalid page range for a ${total}-page PDF (example: 1-3 or 2,4).`);
    }
    const splitDoc = await PDFDocument2.create();
    const pages = await splitDoc.copyPages(srcDoc, indices);
    pages.forEach((p) => splitDoc.addPage(p));
    const bytes2 = await splitDoc.save({ useObjectStreams: true });
    return {
      buffer: Buffer.from(bytes2),
      summary: `Extracted ${splitDoc.getPageCount()} page(s) (${params.pageRange || "1"}) from ${total}-page PDF.`,
      pageCount: splitDoc.getPageCount()
    };
  }
  if (params.operation === "reorder") {
    const order = parsePageIndices(params.pageOrder || "", total);
    if (order.length === 0) {
      throw new Error(`Provide a comma-separated page order using numbers 1 to ${total}.`);
    }
    const reordered = await PDFDocument2.create();
    const pages = await reordered.copyPages(srcDoc, order);
    pages.forEach((p) => reordered.addPage(p));
    const bytes2 = await reordered.save({ useObjectStreams: true });
    return {
      buffer: Buffer.from(bytes2),
      summary: `Reordered PDF pages into sequence: ${order.map((i) => i + 1).join(", ")}.`,
      pageCount: reordered.getPageCount()
    };
  }
  if (params.operation === "delete-pages") {
    const toDelete = new Set(parsePageIndices(params.deletePages || "", total));
    const keep = srcDoc.getPageIndices().filter((i) => !toDelete.has(i));
    if (keep.length === 0) {
      throw new Error("Cannot delete all pages from a PDF.");
    }
    const trimmed = await PDFDocument2.create();
    const pages = await trimmed.copyPages(srcDoc, keep);
    pages.forEach((p) => trimmed.addPage(p));
    const bytes2 = await trimmed.save({ useObjectStreams: true });
    return {
      buffer: Buffer.from(bytes2),
      summary: `Deleted ${toDelete.size} page(s); remaining document has ${trimmed.getPageCount()} pages.`,
      pageCount: trimmed.getPageCount()
    };
  }
  if (params.operation === "rotate") {
    const angle = Number(params.rotateDegrees) || 90;
    const indices = params.pageRange ? parsePageIndices(params.pageRange, total) : srcDoc.getPageIndices();
    for (const idx of indices) {
      const page = srcDoc.getPage(idx);
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + angle) % 360));
    }
    const bytes2 = await srcDoc.save({ useObjectStreams: true });
    return {
      buffer: Buffer.from(bytes2),
      summary: `Rotated ${indices.length} page(s) by ${angle} degrees.`,
      pageCount: total
    };
  }
  if (params.operation === "watermark") {
    const wm = toWinAnsiSafe(params.watermarkText || "CONFIDENTIAL").slice(0, 48);
    const fontBold = await srcDoc.embedFont(StandardFonts.HelveticaBold);
    for (const page of srcDoc.getPages()) {
      const { width, height } = page.getSize();
      page.drawText(wm, {
        x: width * 0.16,
        y: height * 0.44,
        size: 46,
        font: fontBold,
        color: rgb(0.114, 0.306, 0.847),
        opacity: 0.22,
        rotate: degrees(38)
      });
    }
    const bytes2 = await srcDoc.save({ useObjectStreams: true });
    return {
      buffer: Buffer.from(bytes2),
      summary: `Applied watermark "${wm}" across all ${total} pages.`,
      pageCount: total
    };
  }
  if (params.operation === "header-footer") {
    const font = await srcDoc.embedFont(StandardFonts.Helvetica);
    const pages = srcDoc.getPages();
    pages.forEach((page, idx) => {
      const { width, height } = page.getSize();
      if (params.headerText?.trim()) {
        page.drawText(toWinAnsiSafe(params.headerText.trim()).slice(0, 80), {
          x: 42,
          y: height - 24,
          size: 8.5,
          font,
          color: rgb(0.35, 0.4, 0.5)
        });
      }
      if (params.footerText?.trim()) {
        page.drawText(toWinAnsiSafe(params.footerText.trim()).slice(0, 80), {
          x: 42,
          y: 18,
          size: 8.5,
          font,
          color: rgb(0.35, 0.4, 0.5)
        });
      }
      if (params.addPageNumbers !== false) {
        const num = `Page ${idx + 1} of ${pages.length}`;
        page.drawText(num, {
          x: width - 42 - font.widthOfTextAtSize(num, 8.5),
          y: 18,
          size: 8.5,
          font,
          color: rgb(0.114, 0.306, 0.847)
        });
      }
    });
    const bytes2 = await srcDoc.save({ useObjectStreams: true });
    return {
      buffer: Buffer.from(bytes2),
      summary: `Added header/footer & page numbering to all ${total} pages.`,
      pageCount: total
    };
  }
  if (params.operation === "insert-image") {
    const img = params.imageFiles?.[0];
    if (!img) throw new Error("Upload a PNG or JPEG image to insert into the PDF.");
    const embedded = img.mimeType.includes("png") ? await srcDoc.embedPng(img.buffer) : await srcDoc.embedJpg(img.buffer);
    const targetIdx = Math.max(0, Math.min(total - 1, (Number(params.targetPage) || 1) - 1));
    const page = srcDoc.getPage(targetIdx);
    const { width, height } = page.getSize();
    const dims = embedded.scaleToFit(width * 0.45, height * 0.3);
    page.drawImage(embedded, {
      x: width - dims.width - 42,
      y: 52,
      width: dims.width,
      height: dims.height
    });
    const bytes2 = await srcDoc.save({ useObjectStreams: true });
    return {
      buffer: Buffer.from(bytes2),
      summary: `Inserted image "${img.name}" onto page ${targetIdx + 1} of ${total}.`,
      pageCount: total
    };
  }
  const compressed = await PDFDocument2.create();
  const copied = await compressed.copyPages(srcDoc, srcDoc.getPageIndices());
  copied.forEach((p) => compressed.addPage(p));
  const bytes = await compressed.save({ useObjectStreams: true, addDefaultPage: false });
  const beforeKb = Math.max(1, Math.round(params.pdfBuffers[0].length / 1024));
  const afterKb = Math.max(1, Math.round(bytes.length / 1024));
  return {
    buffer: Buffer.from(bytes),
    summary: `Repacked & optimized ${total}-page PDF (${beforeKb} KB -> ${afterKb} KB).`,
    pageCount: total
  };
}

// server/documentIntegritySuite.ts
import fs3 from "fs";
import os2 from "os";
import path4 from "path";
var SAMPLE_PNG_BASE64 = "iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAFElEQVR4nGP4z8DwH4b/M2CAAQAAzQ8B/4W4s2wAAAAASUVORK5CYII=";
function buildComprehensiveTestSpec() {
  return {
    title: "Metis Document Integrity & Multilingual Verification Report",
    subtitle: `Automated QA \u2014 Special Chars (& < > " ' \u20AC \u20B9 %) & Multilingual (\u0939\u093F\u0928\u094D\u0926\u0940 \xB7 Caf\xE9 \xB7 \u65E5\u672C\u8A9E)`,
    author: "Metis Document Studio QA",
    date: (/* @__PURE__ */ new Date()).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric"
    }),
    style: "Technical",
    summary: `End-to-end validation covering multi-page typography, tables, embedded PNG imagery, special XML characters (& < > " '), and multilingual text (Caf\xE9, r\xE9sum\xE9, \u0939\u093F\u0928\u094D\u0926\u0940, \u65E5\u672C\u8A9E).`,
    includeCoverPage: true,
    includeToc: true,
    headerText: "Metis Integrity Verification Suite",
    footerText: "Verified Binary Output",
    includePageNumbers: true,
    sections: [
      {
        heading: "1. Executive Architecture & Standards",
        level: 1,
        paragraphs: [
          `This report verifies structural validity across PDF, DOCX, PPTX, XLSX, CSV, TXT, MD, HTML, JSON, XML, RTF, and OpenDocument formats. Special entities such as R&D <2026> "Alpha" & 'Beta' must remain intact.`,
          "Multilingual validation string: Caf\xE9 r\xE9sum\xE9 na\xEFve \xB7 \u092D\u093E\u0930\u0924\u0940\u092F \u0938\u0902\u0935\u093F\u0927\u093E\u0928 (\u0939\u093F\u0928\u094D\u0926\u0940) \xB7 \u54C1\u8CEA\u691C\u8A3C (\u65E5\u672C\u8A9E) \xB7 Budget \u20AC42,500 / \u20B93,50,000.",
          "Every generated artifact must pass binary magic-byte inspection, archive integrity checks, strict XML 1.0 well-formedness, OPC relationship target validation, disk readback hash equality, and third-party parser reopening."
        ],
        bullets: [
          "Binary-safe ArrayBuffer -> typed Blob downloads with MIME and signature checks",
          "OOXML chart axis repair and relative OPC relationship targets",
          "Atomic disk writes with post-write SHA-256 verification"
        ],
        diagramSteps: ["Input Spec", "Library Render", "OOXML Normalize", "Validate", "Verified Export"],
        callout: "All formats undergo automated validation before any file is marked ready for download."
      },
      {
        heading: "2. Cross-Device Compatibility Matrix",
        level: 1,
        paragraphs: [
          "Modern enterprise and personal workflows span Windows, macOS, Linux, Android, and iOS viewers. Table structures below test header styling, cell borders, alternating shading, and escaped characters.",
          "Consistent cross-device openability requires standard PKZIP compression, non-zero table row heights, valid cell coordinates, and standard PDF cross-reference tables."
        ],
        table: {
          caption: "Table 1: Verified Format Matrix & Standards",
          headers: ["Format", "Standard", "Signature", "Target Readers"],
          rows: [
            ["PPTX", "ECMA-376 PresentationML", "PK\\x03\\x04", "PowerPoint, LibreOffice, Android Office"],
            ["DOCX", "ECMA-376 WordprocessingML", "PK\\x03\\x04", "Word, Google Docs, LibreOffice"],
            ["PDF", "ISO 32000-1 (PDF 1.7)", "%PDF-1.7", "Acrobat, Chrome, Apple Preview, Android"],
            ["XLSX", "ECMA-376 SpreadsheetML", "PK\\x03\\x04", "Excel, Google Sheets, Calc"],
            ["CSV", "RFC 4180 + UTF-8 BOM", "UTF-8-BOM", "Excel, Sheets, Python, SQL"]
          ]
        },
        codeBlock: {
          language: "typescript",
          code: "const result = await validateDocumentBuffer(buffer, 'pptx');\nif (!result.valid) throw new Error(result.errors.join('; '));"
        }
      },
      {
        heading: "3. Extended Multi-Page Content Verification",
        level: 1,
        paragraphs: [
          "Multi-page pagination ensures headers, footers, page numbering, and section flow never clip or produce malformed content streams on page transitions.",
          "When rendering longer analytical documents (3+ pages), each page break maintains clean margins, readable typography, balanced line spacing, and non-overlapping footers.",
          "Embedded raster graphics (PNG/JPEG) are validated by magic bytes prior to insertion so corrupted image buffers can never break downstream document packaging."
        ],
        bullets: [
          "Page 1: Styled cover page with title, subtitle, summary, and metadata",
          "Page 2: Structured Table of Contents with clean hierarchy",
          "Page 3+: Body sections, flow diagrams, comparison table, code block, and embedded PNG figure"
        ]
      }
    ]
  };
}
function buildComprehensiveDeckSpec() {
  return {
    title: "Delimitation Bill 2026: Constitutional & Data Overview",
    subtitle: "5-Slide Verification Deck \u2014 Tables, Charts, Diagrams & Multilingual Text (\u0939\u093F\u0928\u094D\u0926\u0940 \xB7 Caf\xE9)",
    topic: "Delimitation Bill",
    audience: "Policy Makers & Analysts",
    style: "Corporate",
    colorScheme: "Royal Blue",
    slides: [
      {
        slideNumber: 1,
        title: "Delimitation Bill 2026: Overview",
        subtitle: "Electoral Constituency Restructuring & Constitutional Mandate (Articles 82 & 170)",
        layout: "title",
        speakerNotes: "Introduce the constitutional foundation and objectives of the Delimitation Bill."
      },
      {
        slideNumber: 2,
        title: "Constitutional Framework & Key Milestones",
        subtitle: "Historical timeline from 1952 to post-2026 census projections",
        layout: "diagram",
        diagramSteps: ["1952 First Act", "1976 42nd Amend.", "2002 84th Amend.", "2026 Freeze Lift"],
        bullets: [
          "Articles 82 & 170 govern Lok Sabha & State Assembly seat allocation",
          'Special symbols test: 100% transparent & <verified> "fairness" \u2014 \u0939\u093F\u0928\u094D\u0926\u0940 \u0938\u092E\u0930\u094D\u0925\u0928'
        ],
        speakerNotes: "Walk through the four historical milestones and constitutional articles."
      },
      {
        slideNumber: 3,
        title: "Comparative Analysis: 2002 vs 2026",
        layout: "table",
        table: {
          headers: ["Dimension", "2002 Framework", "2026 Proposed Scope"],
          rows: [
            ["Census Base", "2001 Census (Boundary only)", "Post-2026 Census Population"],
            ["Seat Cap", "Frozen at 543 Lok Sabha", "Under constitutional review"],
            ["Women's Reservation", "Not enacted", "33% reservation linked to delimitation"],
            ["GIS Mapping", "Manual & hybrid", "Digital geospatial boundary verification"]
          ]
        },
        speakerNotes: "Contrast the 2002 delimitation exercise with the upcoming 2026 framework."
      },
      {
        slideNumber: 4,
        title: "Projected Regional Representation Index",
        subtitle: "Illustrative population growth impact across regional cohorts",
        layout: "chart",
        chart: {
          type: "bar",
          title: "Projected Growth Index by Region",
          seriesName: "Growth Index",
          labels: ["North", "West", "East", "South"],
          values: [142, 128, 121, 108]
        },
        bullets: [
          "Demographic divergence highlights the need for federal consensus",
          "Balanced representation safeguards both equity & population proportionality"
        ],
        speakerNotes: "Highlight the bar chart comparing regional growth indices."
      },
      {
        slideNumber: 5,
        title: "Conclusion & Policy Way Forward",
        subtitle: "Building federal consensus & transparent geospatial governance",
        layout: "conclusion",
        bullets: [
          "Establish an independent, data-transparent Delimitation Commission",
          "Balance population proportionality with incentivized demographic governance",
          "Enable public audit & digital GIS boundary review"
        ],
        speakerNotes: "Summarize key policy takeaways and open the floor for questions."
      }
    ]
  };
}
function buildComprehensiveWorkbookSpec() {
  return {
    title: "Monthly Expense Tracker (QA Verified)",
    description: "Structured monthly budget with live SUM, AVERAGE, and variance formulas",
    sheets: [
      {
        name: "Monthly Expenses",
        headers: ["Category", "Item", "Budget ($)", "Actual ($)", "Variance ($)"],
        rows: [
          ["Housing", "Rent & Maintenance", 1500, 1500, "=C2-D2"],
          ["Utilities", "Electricity, Water & Fiber", 240, 215, "=C3-D3"],
          ["Food", "Groceries & Caf\xE9", 550, 520, "=C4-D4"],
          ["Transport", "Transit & Fuel", 180, 165, "=C5-D5"],
          ["Healthcare", "Insurance & Wellness", 220, 200, "=C6-D6"],
          ["Savings", "Index Fund & Emergency", 600, 650, "=C7-D7"]
        ],
        formulas: [
          { labelCell: "B9", label: "Total Monthly", cell: "C9", formula: "SUM(C2:C7)", numFmt: "$#,##0.00" },
          { cell: "D9", formula: "SUM(D2:D7)", numFmt: "$#,##0.00" },
          { cell: "E9", formula: "SUM(E2:E7)", numFmt: "$#,##0.00" },
          { labelCell: "B10", label: "Average / Category", cell: "D10", formula: "AVERAGE(D2:D7)", numFmt: "$#,##0.00" }
        ]
      },
      {
        name: "KPI Summary",
        headers: ["Metric", "Formula / Value", "Notes"],
        rows: [
          ["Total Planned Budget", "='Monthly Expenses'!C9", "Cross-sheet reference"],
          ["Total Actual Spend", "='Monthly Expenses'!D9", "Live linked total"],
          ["Net Variance", "='Monthly Expenses'!E9", "Positive = under budget"]
        ]
      }
    ]
  };
}
async function runDocumentIntegritySuite(formatsToTest) {
  const startedAt = Date.now();
  const targetFormats = formatsToTest && formatsToTest.length > 0 ? formatsToTest : ["pptx", "docx", "pdf", "xlsx", "csv", "txt", "md", "html", "json", "xml", "rtf", "odt", "ods", "odp"];
  const spec = buildComprehensiveTestSpec();
  const deck = buildComprehensiveDeckSpec();
  const workbook = buildComprehensiveWorkbookSpec();
  const pngBytes = new Uint8Array(Buffer.from(SAMPLE_PNG_BASE64, "base64"));
  const embeddedImages = [
    { label: "Figure 1: Verified Embedded PNG Asset", bytes: pngBytes, mimeType: "image/png" }
  ];
  const tmpDir = fs3.mkdtempSync(path4.join(os2.tmpdir(), "metis-doc-qa-"));
  const results = [];
  try {
    for (const fmt of targetFormats) {
      const t0 = Date.now();
      const errors = [];
      let buffer = Buffer.alloc(0);
      let validation = null;
      let diskRoundTripOk = false;
      let reopenContentOk = false;
      try {
        if (fmt === "pptx") {
          buffer = await buildPptxFromDeckSpec(deck, [
            { slideIndex: 1, dataUri: `data:image/png;base64,${SAMPLE_PNG_BASE64}`, label: "QA Badge" }
          ]);
        } else if (fmt === "docx") {
          buffer = await buildDocxFromStructuredSpec(spec, embeddedImages);
        } else if (fmt === "pdf") {
          buffer = await buildPdfFromStructuredSpec(spec, embeddedImages);
        } else if (fmt === "xlsx") {
          buffer = (await buildXlsxFromWorkbookSpec(workbook)).buffer;
        } else if (fmt === "odp") {
          buffer = await buildOdpFromDeckSpec(deck);
        } else if (fmt === "ods") {
          buffer = await buildOdsFromSheets([
            {
              name: "Expenses",
              rows: [
                ["Category", "Amount"],
                ["Housing", "1500"],
                ["Caf\xE9 & Food", "520"]
              ]
            }
          ]);
        } else {
          buffer = (await renderStructuredSpecToFormat(spec, fmt, embeddedImages)).buffer;
        }
        const diskPath = path4.join(tmpDir, `qa_test.${fmt}`);
        fs3.writeFileSync(diskPath, buffer);
        const readBack = fs3.readFileSync(diskPath);
        diskRoundTripOk = readBack.length === buffer.length && sha256Buffer(readBack) === sha256Buffer(buffer);
        if (!diskRoundTripOk) {
          errors.push("Disk write/readback hash mismatch.");
        }
        validation = await validateDocumentBuffer(readBack, fmt);
        if (!validation.valid) {
          errors.push(...validation.errors);
        }
        const extracted = await extractDocumentContent(readBack, fmt);
        reopenContentOk = Boolean(extracted.text && extracted.text.trim().length >= 20);
        if (!reopenContentOk) {
          errors.push("Reopened file yielded insufficient readable text content.");
        }
        if (fmt === "pptx" && (validation.metrics.slideCount || 0) < 5) {
          errors.push(`Expected 5 slides in PPTX, found ${validation.metrics.slideCount || 0}.`);
        }
        if (fmt === "pdf" && (validation.metrics.pageCount || 0) < 3) {
          errors.push(`Expected >=3 pages in PDF, found ${validation.metrics.pageCount || 0}.`);
        }
        if (fmt === "xlsx" && (validation.metrics.formulaCount || 0) < 4) {
          errors.push(`Expected >=4 live Excel formulas, found ${validation.metrics.formulaCount || 0}.`);
        }
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err));
      }
      results.push({
        format: fmt,
        passed: errors.length === 0 && Boolean(validation?.valid) && diskRoundTripOk && reopenContentOk,
        sizeBytes: buffer.length,
        signature: validation?.signature || "ERROR",
        durationMs: Date.now() - t0,
        diskRoundTripOk,
        reopenContentOk,
        checks: validation?.checks || [],
        metrics: validation?.metrics || {},
        errors
      });
    }
  } finally {
    try {
      fs3.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
    }
  }
  const passedFormats = results.filter((r) => r.passed).length;
  return {
    passed: passedFormats === results.length,
    totalFormats: results.length,
    passedFormats,
    failedFormats: results.length - passedFormats,
    totalDurationMs: Date.now() - startedAt,
    testedAt: (/* @__PURE__ */ new Date()).toISOString(),
    results
  };
}

// server/documentRouter.ts
var uploadTmpDir = path5.join(os3.tmpdir(), "metis-doc-uploads");
if (!fs4.existsSync(uploadTmpDir)) {
  fs4.mkdirSync(uploadTmpDir, { recursive: true });
}
var docUpload = multer({
  dest: uploadTmpDir,
  limits: {
    fileSize: 30 * 1024 * 1024,
    // 30 MB per file
    files: 12
  }
});
function cleanupFiles(files) {
  const list = !files ? [] : Array.isArray(files) ? files : [files];
  for (const f of list) {
    if (f?.path) {
      fs4.promises.unlink(f.path).catch(() => {
      });
    }
  }
}
var cachedDocAiKey = "";
var cachedDocAi = null;
function getDocAiClient() {
  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error(
      "Server GEMINI_API_KEY is not configured. Add a Gemini API key in Settings > Secrets."
    );
  }
  if (!cachedDocAi || cachedDocAiKey !== apiKey) {
    cachedDocAiKey = apiKey;
    cachedDocAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
  }
  return cachedDocAi;
}
var DOC_MODEL_CHAIN = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash",
  "gemini-4-hydrogen"
];
function parseAiJson(raw) {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const first = cleaned.indexOf("{");
    const last = cleaned.lastIndexOf("}");
    if (first >= 0 && last > first) {
      return JSON.parse(cleaned.slice(first, last + 1));
    }
    throw new Error("AI returned malformed JSON response.");
  }
}
async function runDocJsonAi(prompt, responseSchema, systemInstruction) {
  const ai = getDocAiClient();
  let lastErr;
  for (const model of DOC_MODEL_CHAIN) {
    try {
      const cfg = {
        systemInstruction: systemInstruction || "You are Metis Document Studio's executive document architect. Produce thorough, publication-grade, well-structured, accurate content with zero placeholder filler. Keep JSON strings concise, properly escaped, and never repeat characters.",
        responseMimeType: "application/json",
        responseSchema,
        maxOutputTokens: 8192
      };
      if (!model.startsWith("gemini-4")) {
        cfg.temperature = 0.35;
      }
      const resp = await ai.models.generateContent({
        model,
        contents: prompt,
        config: cfg
      });
      const text2 = (resp.text || "{}").trim();
      return parseAiJson(text2);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("AI document generation failed.");
}
async function runDocTextAi(prompt, systemInstruction) {
  const ai = getDocAiClient();
  let lastErr;
  for (const model of DOC_MODEL_CHAIN) {
    try {
      const resp = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction: systemInstruction || "You are Metis Document Studio's intelligent document analyst. Respond clearly, accurately, and concisely in well-formatted Markdown."
        }
      });
      return (resp.text || "").trim();
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("AI request failed.");
}
var MAX_INLINE_DOC_BYTES = 28e5;
function serializeDocForClient(meta, includeInline = true) {
  let inlineBase64;
  if (includeInline && meta.storedFileName && meta.sizeBytes <= MAX_INLINE_DOC_BYTES) {
    try {
      const filePath = resolveVaultFilePath(meta.storedFileName);
      if (fs4.existsSync(filePath)) {
        const buf = fs4.readFileSync(filePath);
        if (buf.length <= MAX_INLINE_DOC_BYTES) {
          inlineBase64 = buf.toString("base64");
        }
      }
    } catch {
    }
  }
  return {
    id: meta.id,
    name: meta.name,
    format: meta.format,
    mimeType: meta.mimeType,
    sizeBytes: meta.sizeBytes,
    folderId: meta.folderId,
    sourceType: meta.sourceType,
    summary: meta.summary,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
    history: meta.history,
    downloadUrl: `/api/documents/files/${meta.id}/download`,
    previewUrl: `/api/documents/files/${meta.id}/preview`,
    hasDeckSpec: Boolean(meta.deckSpec),
    slideCount: meta.deckSpec?.slides.length ?? meta.validation?.metrics?.slideCount,
    sha256: meta.sha256,
    validation: meta.validation,
    inlineBase64
  };
}
function detectFormatFromPrompt(prompt) {
  const p = prompt.toLowerCase();
  if (/\b(powerpoint|pptx|presentation|slide deck|slides|pitch deck)\b/.test(p)) return "pptx";
  if (/\b(excel|xlsx|spreadsheet|workbook|expense tracker|attendance sheet|budget sheet|financial model)\b/.test(p))
    return "xlsx";
  if (/\b(word|docx|resume|cv|cover letter|assignment|letter)\b/.test(p)) return "docx";
  if (/\b(csv|comma separated)\b/.test(p)) return "csv";
  if (/\b(markdown|\.md)\b/.test(p)) return "md";
  if (/\b(html|webpage|web page)\b/.test(p)) return "html";
  if (/\b(json)\b/.test(p)) return "json";
  if (/\b(xml)\b/.test(p)) return "xml";
  if (/\b(rtf|rich text)\b/.test(p)) return "rtf";
  if (/\b(odt|opendocument text)\b/.test(p)) return "odt";
  if (/\b(ods|opendocument spreadsheet)\b/.test(p)) return "ods";
  if (/\b(odp|opendocument presentation)\b/.test(p)) return "odp";
  if (/\b(plain text|\.txt|txt file)\b/.test(p)) return "txt";
  return "pdf";
}
var STRUCTURED_DOC_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    subtitle: { type: Type.STRING },
    summary: { type: Type.STRING },
    sections: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          heading: { type: Type.STRING },
          level: { type: Type.INTEGER },
          paragraphs: { type: Type.ARRAY, items: { type: Type.STRING } },
          bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
          callout: { type: Type.STRING },
          diagramSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
          table: {
            type: Type.OBJECT,
            properties: {
              caption: { type: Type.STRING },
              headers: { type: Type.ARRAY, items: { type: Type.STRING } },
              rows: {
                type: Type.ARRAY,
                items: { type: Type.ARRAY, items: { type: Type.STRING } }
              }
            }
          },
          codeBlock: {
            type: Type.OBJECT,
            properties: {
              language: { type: Type.STRING },
              code: { type: Type.STRING }
            }
          }
        },
        required: ["heading"]
      }
    }
  },
  required: ["title", "summary", "sections"]
};
var PRESENTATION_DECK_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    subtitle: { type: Type.STRING },
    summary: { type: Type.STRING },
    slides: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          slideNumber: { type: Type.INTEGER },
          title: { type: Type.STRING },
          subtitle: { type: Type.STRING },
          layout: {
            type: Type.STRING,
            description: "One of: title, bullets, two_column, table, chart, diagram, conclusion"
          },
          bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
          leftColumn: { type: Type.ARRAY, items: { type: Type.STRING } },
          rightColumn: { type: Type.ARRAY, items: { type: Type.STRING } },
          diagramSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
          table: {
            type: Type.OBJECT,
            properties: {
              caption: { type: Type.STRING },
              headers: { type: Type.ARRAY, items: { type: Type.STRING } },
              rows: {
                type: Type.ARRAY,
                items: { type: Type.ARRAY, items: { type: Type.STRING } }
              }
            }
          },
          chart: {
            type: Type.OBJECT,
            properties: {
              type: { type: Type.STRING, description: "bar, line, or pie" },
              title: { type: Type.STRING },
              seriesName: { type: Type.STRING },
              labels: { type: Type.ARRAY, items: { type: Type.STRING } },
              values: { type: Type.ARRAY, items: { type: Type.NUMBER } }
            }
          },
          speakerNotes: { type: Type.STRING }
        },
        required: ["slideNumber", "title", "layout", "speakerNotes"]
      }
    }
  },
  required: ["title", "summary", "slides"]
};
var SPREADSHEET_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    description: { type: Type.STRING },
    sheets: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          headers: { type: Type.ARRAY, items: { type: Type.STRING } },
          rows: {
            type: Type.ARRAY,
            items: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            }
          },
          formulas: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                labelCell: { type: Type.STRING },
                label: { type: Type.STRING },
                cell: { type: Type.STRING },
                formula: { type: Type.STRING },
                numFmt: { type: Type.STRING }
              },
              required: ["cell", "formula"]
            }
          }
        },
        required: ["name", "headers", "rows"]
      }
    }
  },
  required: ["title", "description", "sheets"]
};
function coerceSpreadsheetRows(rows) {
  return (rows || []).map(
    (row) => (row || []).map((cell) => {
      if (cell == null) return "";
      const str = String(cell).trim();
      if (str.startsWith("=")) return str;
      if (/^-?\d+(\.\d+)?$/.test(str)) {
        const n = Number(str);
        if (Number.isFinite(n)) return n;
      }
      return str;
    })
  );
}
function parseChatMessageToSection(params) {
  const heading = params.timestampStr ? `${params.speakerLabel}  (${params.timestampStr})` : params.speakerLabel;
  let working = String(params.text || "");
  let extractedCode;
  const codeRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  if (params.includeCodeBlocks) {
    const codeSnippets = [];
    let firstLang = "";
    working = working.replace(codeRegex, (_m, lang, code) => {
      if (!firstLang && lang) firstLang = lang;
      codeSnippets.push(String(code || "").trimEnd());
      return "\n[Code block included below]\n";
    });
    if (codeSnippets.length > 0) {
      extractedCode = {
        language: firstLang || "text",
        code: codeSnippets.join("\n\n---\n\n")
      };
    }
  } else {
    working = working.replace(codeRegex, "\n[Code block omitted per export settings]\n");
  }
  let extractedTable;
  const lines = working.split(/\r?\n/);
  const keptLines = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (params.includeTables && !extractedTable && line.trim().startsWith("|") && i + 1 < lines.length && /^\s*\|[\s:-|]+\|\s*$/.test(lines[i + 1])) {
      const parseCells = (rowLine) => rowLine.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const headers = parseCells(line);
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(parseCells(lines[i]));
        i++;
      }
      extractedTable = { headers, rows };
      continue;
    }
    keptLines.push(line);
    i++;
  }
  const paragraphs = [];
  const bullets = [];
  for (const block of keptLines.join("\n").split(/\n{2,}/)) {
    const clean = block.replace(/\*\*(.*?)\*\*/g, "$1").replace(/__(.*?)__/g, "$1").replace(/`([^`]+)`/g, "$1").trim();
    if (!clean) continue;
    const subLines = clean.split("\n");
    if (subLines.every((l) => /^\s*[-*•]\s+/.test(l))) {
      for (const l of subLines) {
        bullets.push(l.replace(/^\s*[-*•]\s+/, "").trim());
      }
    } else {
      paragraphs.push(clean);
    }
  }
  let callout;
  if (params.includeAttachments && params.attachments && params.attachments.length > 0) {
    callout = `Attachments: ${params.attachments.map((a) => `${a.name} (${a.mimeType || "file"})`).join(", ")}`;
  }
  return {
    heading,
    level: 2,
    paragraphs,
    bullets,
    codeBlock: extractedCode,
    table: extractedTable,
    callout
  };
}
function buildDocumentRouter() {
  const router = express2.Router();
  router.get("/files", (_req, res) => {
    try {
      const data = listVaultData();
      res.json({
        documents: data.documents.map((d) => serializeDocForClient(d, false)),
        folders: data.folders
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to load documents."
      });
    }
  });
  router.post("/folders", (req, res) => {
    try {
      const { name, color } = req.body ?? {};
      if (!name || !String(name).trim()) {
        res.status(400).json({ error: "Folder name is required." });
        return;
      }
      const folder = createVaultFolder(String(name), String(color || "#1D4ED8"));
      res.json({ folder });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to create folder."
      });
    }
  });
  router.delete("/folders/:folderId", (req, res) => {
    try {
      const deleted = deleteVaultFolder(String(req.params.folderId || ""));
      res.json({ deleted });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to delete folder."
      });
    }
  });
  router.post("/upload", docUpload.single("file"), async (req, res) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: "Select a file to upload." });
        return;
      }
      const buffer = fs4.readFileSync(file.path);
      const format = detectFormatFromFilename(file.originalname, file.mimetype);
      const extracted = await extractDocumentContent(buffer, format);
      const folderId = String(req.body?.folderId || "folder_general");
      const meta = saveBufferToVault({
        buffer,
        name: file.originalname,
        format,
        sourceType: "uploaded",
        folderId,
        summary: extracted.text.slice(0, 320).replace(/\s+/g, " ").trim() || `Uploaded ${format.toUpperCase()} document`,
        historyNote: `Uploaded ${file.originalname} (${Math.max(1, Math.round(buffer.length / 1024))} KB)`,
        sheetPreview: extracted.sheets ? { sheets: extracted.sheets } : void 0
      });
      res.json({
        document: serializeDocForClient(meta),
        extractedText: extracted.text.slice(0, 3e4),
        extractedHtml: extracted.html,
        pageCount: extracted.pageCount
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "File upload failed."
      });
    } finally {
      cleanupFiles(req.file);
    }
  });
  router.post("/integrity-test", async (req, res) => {
    try {
      const requested = Array.isArray(req.body?.formats) ? req.body.formats.map((f) => String(f).toLowerCase()).filter((f) => SUPPORTED_FORMATS.has(f)) : void 0;
      const report = await runDocumentIntegritySuite(requested);
      res.status(report.passed ? 200 : 500).json(report);
    } catch (err) {
      res.status(500).json({
        passed: false,
        error: err instanceof Error ? err.message : "Integrity test suite failed."
      });
    }
  });
  router.get("/files/:id/validate", async (req, res) => {
    try {
      const id = String(req.params.id || "");
      if (!isValidVaultId(id)) {
        res.status(400).json({ error: "Invalid document ID." });
        return;
      }
      const meta = getVaultDocument(id);
      if (!meta) {
        res.status(404).json({ error: "Document not found." });
        return;
      }
      const filePath = resolveVaultFilePath(meta.storedFileName);
      if (!fs4.existsSync(filePath)) {
        res.status(404).json({ error: "Stored document file is unavailable." });
        return;
      }
      const buffer = fs4.readFileSync(filePath);
      const validation = await validateDocumentBuffer(buffer, meta.format);
      res.json({ documentId: meta.id, name: meta.name, validation });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Validation failed."
      });
    }
  });
  router.get("/files/:id/download", async (req, res) => {
    try {
      const id = String(req.params.id || "");
      if (!isValidVaultId(id)) {
        res.status(400).json({ error: "Invalid document ID." });
        return;
      }
      const meta = getVaultDocument(id);
      if (!meta) {
        res.status(404).json({ error: "Document not found." });
        return;
      }
      const filePath = resolveVaultFilePath(meta.storedFileName);
      if (!fs4.existsSync(filePath)) {
        res.status(404).json({ error: "Stored document file is unavailable." });
        return;
      }
      let buffer = fs4.readFileSync(filePath);
      if (buffer.length === 0) {
        res.status(500).json({ error: "Stored document is empty (0 bytes)." });
        return;
      }
      let validation = await validateDocumentBuffer(buffer, meta.format);
      if (!validation.valid && meta.format === "pptx") {
        try {
          const repaired = await normalizeAndRepairPptxBuffer(buffer);
          const recheck = await validateDocumentBuffer(repaired, "pptx");
          if (recheck.valid) {
            fs4.writeFileSync(filePath, repaired);
            buffer = repaired;
            validation = recheck;
          }
        } catch {
        }
      }
      if (!validation.valid) {
        res.status(500).json({
          error: `Document failed binary integrity validation and cannot be downloaded: ${validation.errors.join("; ")}`
        });
        return;
      }
      const exactFileName = sanitizeBaseFileName(meta.name, meta.format);
      const asciiFallback = exactFileName.replace(/[^\x20-\x7E]/g, "_").replace(/"/g, "");
      const utf8Encoded = encodeURIComponent(exactFileName);
      const exactMime = FORMAT_MIME_MAP[meta.format] || meta.mimeType || "application/octet-stream";
      res.status(200);
      res.setHeader("Content-Type", exactMime);
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${asciiFallback}"; filename*=UTF-8''${utf8Encoded}`
      );
      res.setHeader("Content-Length", String(buffer.length));
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("X-Document-Verified", "true");
      res.setHeader("X-Document-SHA256", validation.sha256);
      res.end(buffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Download failed."
      });
    }
  });
  router.get("/files/:id/preview", async (req, res) => {
    try {
      const id = String(req.params.id || "");
      if (!isValidVaultId(id)) {
        res.status(400).json({ error: "Invalid document ID." });
        return;
      }
      const meta = getVaultDocument(id);
      if (!meta) {
        res.status(404).json({ error: "Document not found." });
        return;
      }
      const filePath = resolveVaultFilePath(meta.storedFileName);
      if (!fs4.existsSync(filePath)) {
        res.status(404).json({ error: "Stored document file is unavailable." });
        return;
      }
      let buffer = fs4.readFileSync(filePath);
      let validation = await validateDocumentBuffer(buffer, meta.format);
      if (!validation.valid && meta.format === "pptx") {
        try {
          const repaired = await normalizeAndRepairPptxBuffer(buffer);
          const recheck = await validateDocumentBuffer(repaired, "pptx");
          if (recheck.valid) {
            fs4.writeFileSync(filePath, repaired);
            buffer = repaired;
            validation = recheck;
          }
        } catch {
        }
      }
      if (!validation.valid) {
        res.status(422).json({
          error: `Document file failed structural validation: ${validation.errors.join("; ")}`,
          validation
        });
        return;
      }
      if (req.query.raw === "1") {
        const exactMime = FORMAT_MIME_MAP[meta.format] || meta.mimeType;
        res.status(200);
        res.setHeader("Content-Type", exactMime);
        res.setHeader("Content-Disposition", "inline");
        res.setHeader("Content-Length", String(buffer.length));
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.end(buffer);
        return;
      }
      const extracted = await extractDocumentContent(buffer, meta.format);
      const parsedSlideCount = extracted.slides?.length || 0;
      const deckSpecMatchesActualFile = meta.deckSpec && parsedSlideCount > 0 && meta.deckSpec.slides.length === parsedSlideCount;
      res.json({
        document: serializeDocForClient(meta),
        previewKind: meta.format === "pdf" ? "pdf" : meta.format === "pptx" || meta.format === "odp" ? "slides" : meta.format === "xlsx" || meta.format === "csv" || meta.format === "ods" ? "sheet" : meta.format === "html" || meta.format === "docx" ? "html" : "text",
        rawPdfUrl: meta.format === "pdf" ? `/api/documents/files/${meta.id}/preview?raw=1` : void 0,
        text: extracted.text.slice(0, 6e4),
        html: extracted.html ? sanitizeRichHtml(extracted.html) : void 0,
        pageCount: extracted.pageCount || validation.metrics.pageCount,
        deckSpec: deckSpecMatchesActualFile ? meta.deckSpec : void 0,
        slides: extracted.slides || (deckSpecMatchesActualFile ? meta.deckSpec?.slides : void 0),
        sheets: extracted.sheets && extracted.sheets.length > 0 ? extracted.sheets : meta.sheetPreview?.sheets,
        validation: {
          valid: validation.valid,
          signature: validation.signature,
          sizeBytes: validation.sizeBytes,
          sha256: validation.sha256,
          checks: validation.checks,
          metrics: validation.metrics
        }
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to generate preview."
      });
    }
  });
  router.patch("/files/:id", (req, res) => {
    try {
      const id = String(req.params.id || "");
      const updated = updateVaultDocumentMeta(id, {
        name: typeof req.body?.name === "string" ? req.body.name : void 0,
        folderId: typeof req.body?.folderId === "string" ? req.body.folderId : void 0,
        summary: typeof req.body?.summary === "string" ? req.body.summary : void 0
      });
      if (!updated) {
        res.status(404).json({ error: "Document not found." });
        return;
      }
      res.json({ document: serializeDocForClient(updated) });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to update document."
      });
    }
  });
  router.delete("/files/:id", (req, res) => {
    try {
      const deleted = deleteVaultDocument(String(req.params.id || ""));
      if (!deleted) {
        res.status(404).json({ error: "Document not found." });
        return;
      }
      res.json({ deleted: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to delete document."
      });
    }
  });
  router.post("/create", docUpload.single("sourceFile"), async (req, res) => {
    try {
      const body = req.body ?? {};
      const prompt = String(body.prompt || "").trim();
      const requestedFormat = String(body.format || "auto").toLowerCase();
      const style = String(body.style || "Professional").trim();
      const folderId = String(body.folderId || "folder_general");
      const sourceType = body.templateId && String(body.templateId).trim() ? "template" : "generated";
      let sourceContext = String(body.sourceContext || "").trim();
      if (req.file) {
        const buf = fs4.readFileSync(req.file.path);
        const srcFmt = detectFormatFromFilename(req.file.originalname, req.file.mimetype);
        const ext = await extractDocumentContent(buf, srcFmt);
        sourceContext = `${sourceContext}

[Source file: ${req.file.originalname}]
${ext.text.slice(0, 45e3)}`.trim();
      } else if (body.sourceDocId && isValidVaultId(String(body.sourceDocId))) {
        const refMeta = getVaultDocument(String(body.sourceDocId));
        if (refMeta) {
          const buf = fs4.readFileSync(resolveVaultFilePath(refMeta.storedFileName));
          const ext = await extractDocumentContent(buf, refMeta.format);
          sourceContext = `${sourceContext}

[Source document: ${refMeta.name}]
${ext.text.slice(0, 45e3)}`.trim();
        }
      }
      if (!prompt && !sourceContext) {
        res.status(400).json({ error: "Enter a natural language prompt or attach a source document." });
        return;
      }
      const targetFormat = requestedFormat !== "auto" && SUPPORTED_FORMATS.has(requestedFormat) ? requestedFormat : detectFormatFromPrompt(prompt);
      const author = String(body.author || "Metis Document Studio").trim();
      const includeCoverPage = String(body.includeCoverPage) !== "false";
      const includeToc = String(body.includeToc) === "true";
      const watermark = String(body.watermark || "").trim();
      const headerText = String(body.headerText || "").trim();
      const footerText = String(body.footerText || "").trim();
      if (targetFormat === "pptx" || targetFormat === "odp") {
        const slideCount = Math.max(4, Math.min(24, Number(body.slideCount) || 10));
        const audience = String(body.audience || "General & Professional Audience").trim();
        const depth = String(body.contentDepth || "Detailed").trim();
        const colorScheme = String(body.colorScheme || "Royal Blue").trim();
        const deckPrompt = [
          `Design a complete, visually structured ${slideCount}-slide presentation.`,
          `User Request: ${prompt || "Create a presentation summarizing the source material."}`,
          `Style: ${style}`,
          `Target Audience: ${audience}`,
          `Content Depth: ${depth}`,
          sourceContext ? `
Reference Material:
${sourceContext.slice(0, 28e3)}` : "",
          `
Requirements:`,
          `- CRITICAL: You MUST generate EXACTLY ${slideCount} slides inside the "slides" array (slideNumber 1 through ${slideCount}). Never return fewer than ${slideCount} slides.`,
          `- Slide 1 MUST use layout "title". Slide ${slideCount} (the final slide) MUST use layout "conclusion".`,
          `- Vary intermediate slide layouts thoughtfully across "bullets", "two_column", "table" (include real comparison data), "chart" (include realistic numeric labels & values), and "diagram" (3-5 crisp process/architecture steps).`,
          `- Every slide MUST include practical speakerNotes.`
        ].join("\n");
        const aiDeck = await runDocJsonAi(
          deckPrompt,
          PRESENTATION_DECK_SCHEMA
        );
        const deckSpec = {
          title: aiDeck.title || "Metis Presentation",
          subtitle: aiDeck.subtitle || `${style} Deck \xB7 ${audience}`,
          topic: prompt.slice(0, 200),
          audience,
          style,
          colorScheme,
          slides: (aiDeck.slides || []).map((s, idx) => ({
            ...s,
            slideNumber: idx + 1
          }))
        };
        const buffer2 = targetFormat === "odp" ? await buildOdpFromDeckSpec(deckSpec) : await buildPptxFromDeckSpec(deckSpec);
        const { meta: meta2, validation: validation2 } = await saveValidatedBufferToVault({
          buffer: buffer2,
          name: body.fileName ? String(body.fileName) : deckSpec.title,
          format: targetFormat,
          sourceType,
          folderId,
          summary: aiDeck.summary || `${deckSpec.slides.length}-slide ${style} presentation (${colorScheme} theme).`,
          historyNote: `Generated & verified ${deckSpec.slides.length}-slide ${targetFormat.toUpperCase()} (${style})`,
          deckSpec
        });
        res.json({
          document: serializeDocForClient(meta2),
          deckSpec,
          validation: validation2,
          message: `Created & verified ${deckSpec.slides.length}-slide presentation "${meta2.name}".`
        });
        return;
      }
      if (targetFormat === "xlsx" || targetFormat === "csv" || targetFormat === "ods") {
        const sheetPrompt = [
          `Create a structured, realistic, practical workbook for this request:`,
          `User Request: ${prompt}`,
          `Style: ${style}`,
          sourceContext ? `
Source Data:
${sourceContext.slice(0, 28e3)}` : "",
          `
Requirements:`,
          `- Include 1 to 3 well-organized sheets with clear column headers and 8\u201320 realistic rows of data.`,
          `- Use numeric strings for numbers (e.g., "1250.50") so calculations work cleanly.`,
          `- Include real Excel formulas in the "formulas" array (e.g., SUM, AVERAGE, COUNT, MAX, MIN) referencing exact cell coordinates like "C2:C15" placed cleanly in a Total/Summary row below the data (e.g. cell "C17", labelCell "B17", label "Total").`
        ].join("\n");
        const aiWb = await runDocJsonAi(
          sheetPrompt,
          SPREADSHEET_SCHEMA
        );
        const workbookSpec = {
          title: aiWb.title || "Metis Spreadsheet",
          description: aiWb.description || "AI-generated spreadsheet workbook",
          sheets: (aiWb.sheets || []).map((sh) => ({
            ...sh,
            rows: coerceSpreadsheetRows(sh.rows || [])
          }))
        };
        let buffer2;
        let sheetPreview2;
        if (targetFormat === "csv") {
          const first = workbookSpec.sheets[0] || { name: "Sheet1", headers: [], rows: [] };
          const csvRows = [first.headers, ...first.rows.map((r) => r.map((c) => String(c ?? "")))];
          buffer2 = Buffer.from("\uFEFF" + Papa3.unparse(csvRows, { newline: "\r\n" }), "utf8");
          sheetPreview2 = { sheets: [{ name: first.name, rows: csvRows }] };
        } else if (targetFormat === "ods") {
          const odsSheets = workbookSpec.sheets.map((sh) => ({
            name: sh.name,
            rows: [sh.headers, ...sh.rows.map((r) => r.map((c) => String(c ?? "")))]
          }));
          buffer2 = await buildOdsFromSheets(odsSheets);
          sheetPreview2 = { sheets: odsSheets };
        } else {
          const built = await buildXlsxFromWorkbookSpec(workbookSpec);
          buffer2 = built.buffer;
          sheetPreview2 = built.sheetPreview;
        }
        const { meta: meta2, validation: validation2 } = await saveValidatedBufferToVault({
          buffer: buffer2,
          name: body.fileName ? String(body.fileName) : workbookSpec.title,
          format: targetFormat,
          sourceType,
          folderId,
          summary: workbookSpec.description || `Workbook with ${workbookSpec.sheets.length} sheet(s).`,
          historyNote: `Generated & verified ${targetFormat.toUpperCase()} workbook (${workbookSpec.sheets.length} sheets)`,
          sheetPreview: sheetPreview2
        });
        res.json({
          document: serializeDocForClient(meta2),
          sheets: sheetPreview2.sheets,
          validation: validation2,
          message: `Created & verified ${targetFormat.toUpperCase()} spreadsheet "${meta2.name}".`
        });
        return;
      }
      const targetLength = String(body.targetLength || "standard").trim();
      const sectionGuidance = targetLength === "comprehensive" ? "Generate a comprehensive, deeply detailed multi-chapter document with 8 to 12 rich sections, multiple paragraphs per section, structured comparison tables, process diagrams, and key callouts." : targetLength === "concise" ? "Generate a crisp, executive 3 to 5 section document focused on high-signal takeaways." : "Generate a well-developed, publication-grade 5 to 8 section document with clear headings, thorough paragraphs, relevant tables, bullets, and process diagrams where helpful.";
      const docPrompt = [
        `Create a complete, publication-ready ${targetFormat.toUpperCase()} document.`,
        `User Request: ${prompt}`,
        `Document Style: ${style}`,
        sectionGuidance,
        sourceContext ? `
Reference Material:
${sourceContext.slice(0, 32e3)}` : "",
        `
Include real, substantive content with zero placeholder brackets like [Insert X] unless the user specifically requested a blank fillable template.`
      ].join("\n");
      const aiSpec = await runDocJsonAi(
        docPrompt,
        STRUCTURED_DOC_SCHEMA
      );
      const fullSpec = {
        ...aiSpec,
        author,
        style,
        date: (/* @__PURE__ */ new Date()).toLocaleDateString("en-US", {
          year: "numeric",
          month: "long",
          day: "numeric"
        }),
        includeCoverPage,
        includeToc: includeToc || (aiSpec.sections?.length || 0) >= 6,
        headerText: headerText || aiSpec.title,
        footerText: footerText || "Metis Document Studio",
        includePageNumbers: true,
        watermark: watermark || void 0
      };
      const { buffer, sheetPreview } = await renderStructuredSpecToFormat(
        fullSpec,
        targetFormat
      );
      const { meta, validation } = await saveValidatedBufferToVault({
        buffer,
        name: body.fileName ? String(body.fileName) : fullSpec.title,
        format: targetFormat,
        sourceType,
        folderId,
        summary: fullSpec.summary || `${style} ${targetFormat.toUpperCase()} document`,
        historyNote: `Generated & verified ${targetFormat.toUpperCase()} (${style})`,
        sheetPreview
      });
      res.json({
        document: serializeDocForClient(meta),
        spec: fullSpec,
        validation,
        message: `Created & verified ${targetFormat.toUpperCase()} document "${meta.name}".`
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Document generation failed."
      });
    } finally {
      cleanupFiles(req.file);
    }
  });
  router.post("/presentation/edit-slide", async (req, res) => {
    try {
      const { docId, slideNumber, instruction, action, targetFormat } = req.body ?? {};
      if (!docId || !isValidVaultId(String(docId))) {
        res.status(400).json({ error: "Valid presentation docId is required." });
        return;
      }
      const meta = getVaultDocument(String(docId));
      if (!meta || !meta.deckSpec) {
        res.status(404).json({
          error: "Editable slide structure not found for this file. Generate or import a deck first."
        });
        return;
      }
      const deck = JSON.parse(JSON.stringify(meta.deckSpec));
      const idx = Math.max(0, Math.min(deck.slides.length - 1, (Number(slideNumber) || 1) - 1));
      let changeSummary = "";
      if (action === "delete" && deck.slides.length > 2) {
        const removed = deck.slides.splice(idx, 1)[0];
        deck.slides.forEach((s, i) => s.slideNumber = i + 1);
        changeSummary = `Removed slide ${idx + 1} ("${removed.title}").`;
      } else if (action === "move-up" && idx > 0) {
        const [item] = deck.slides.splice(idx, 1);
        deck.slides.splice(idx - 1, 0, item);
        deck.slides.forEach((s, i) => s.slideNumber = i + 1);
        changeSummary = `Moved "${item.title}" to slide ${idx}.`;
      } else if (action === "move-down" && idx < deck.slides.length - 1) {
        const [item] = deck.slides.splice(idx, 1);
        deck.slides.splice(idx + 1, 0, item);
        deck.slides.forEach((s, i) => s.slideNumber = i + 1);
        changeSummary = `Moved "${item.title}" to slide ${idx + 2}.`;
      } else if (action === "export-pdf") {
        const pdfSpec = {
          title: deck.title,
          subtitle: deck.subtitle,
          style: deck.style,
          includeCoverPage: true,
          includePageNumbers: true,
          sections: deck.slides.map((s) => ({
            heading: `Slide ${s.slideNumber}: ${s.title}`,
            level: 1,
            paragraphs: s.subtitle ? [s.subtitle] : [],
            bullets: [...s.bullets || [], ...s.leftColumn || [], ...s.rightColumn || []],
            diagramSteps: s.diagramSteps,
            table: s.table,
            callout: s.speakerNotes ? `Speaker Notes: ${s.speakerNotes}` : void 0
          }))
        };
        const { buffer: buffer2 } = await renderStructuredSpecToFormat(pdfSpec, "pdf");
        const { meta: pdfMeta } = await saveValidatedBufferToVault({
          buffer: buffer2,
          name: `${deck.title} (Slides PDF)`,
          format: "pdf",
          sourceType: "converted",
          folderId: meta.folderId,
          summary: `PDF handout exported from ${deck.slides.length}-slide presentation "${deck.title}".`,
          historyNote: `Exported & verified presentation PDF`
        });
        res.json({
          document: serializeDocForClient(pdfMeta),
          deckSpec: deck,
          changeSummary: `Exported ${deck.slides.length}-slide presentation to PDF.`
        });
        return;
      } else {
        const inst = String(instruction || "").trim();
        if (!inst) {
          res.status(400).json({ error: "Enter a slide edit instruction." });
          return;
        }
        const targetSlide = deck.slides[idx];
        const editPrompt = [
          `Edit slide ${idx + 1} of presentation "${deck.title}" according to the user's instruction.`,
          `Current slide JSON: ${JSON.stringify(targetSlide)}`,
          `User Instruction: ${inst}`,
          action === "add-slide" ? `Actually create a BRAND NEW slide to insert after slide ${idx + 1} based on this instruction.` : `Rewrite and upgrade this slide. If the user asks for a diagram, use layout "diagram" with 3\u20135 diagramSteps. If they ask for a chart, use layout "chart" with numeric labels & values. If they ask for a table, use layout "table".`
        ].join("\n");
        const updatedSlide = await runDocJsonAi(editPrompt, {
          type: Type.OBJECT,
          properties: {
            slideNumber: { type: Type.INTEGER },
            title: { type: Type.STRING },
            subtitle: { type: Type.STRING },
            layout: { type: Type.STRING },
            bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
            leftColumn: { type: Type.ARRAY, items: { type: Type.STRING } },
            rightColumn: { type: Type.ARRAY, items: { type: Type.STRING } },
            diagramSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
            table: {
              type: Type.OBJECT,
              properties: {
                caption: { type: Type.STRING },
                headers: { type: Type.ARRAY, items: { type: Type.STRING } },
                rows: {
                  type: Type.ARRAY,
                  items: { type: Type.ARRAY, items: { type: Type.STRING } }
                }
              }
            },
            chart: {
              type: Type.OBJECT,
              properties: {
                type: { type: Type.STRING },
                title: { type: Type.STRING },
                seriesName: { type: Type.STRING },
                labels: { type: Type.ARRAY, items: { type: Type.STRING } },
                values: { type: Type.ARRAY, items: { type: Type.NUMBER } }
              }
            },
            speakerNotes: { type: Type.STRING }
          },
          required: ["title", "layout", "speakerNotes"]
        });
        if (action === "add-slide") {
          deck.slides.splice(idx + 1, 0, {
            ...updatedSlide,
            slideNumber: idx + 2
          });
          deck.slides.forEach((s, i) => s.slideNumber = i + 1);
          changeSummary = `Added new slide ${idx + 2}: "${updatedSlide.title}".`;
        } else {
          deck.slides[idx] = {
            ...updatedSlide,
            slideNumber: idx + 1
          };
          changeSummary = `Updated slide ${idx + 1} ("${updatedSlide.title}") \u2014 ${inst.slice(0, 90)}.`;
        }
      }
      const outFmt = targetFormat === "odp" ? "odp" : meta.format === "odp" ? "odp" : "pptx";
      const buffer = outFmt === "odp" ? await buildOdpFromDeckSpec(deck) : await buildPptxFromDeckSpec(deck);
      const { meta: saved } = await saveValidatedBufferToVault({
        buffer,
        name: meta.name,
        format: outFmt,
        sourceType: "edited",
        folderId: meta.folderId,
        summary: `${deck.slides.length}-slide presentation \xB7 ${changeSummary}`,
        historyNote: changeSummary,
        existingId: meta.id,
        deckSpec: deck
      });
      res.json({
        document: serializeDocForClient(saved),
        deckSpec: deck,
        changeSummary
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Slide edit failed."
      });
    }
  });
  router.post("/edit", docUpload.single("file"), async (req, res) => {
    try {
      const instruction = String(req.body?.instruction || "").trim();
      if (!instruction) {
        res.status(400).json({ error: "Enter editing instructions for Metis AI." });
        return;
      }
      let sourceBuf;
      let sourceName;
      let sourceFmt;
      let existingFolder = "folder_general";
      if (req.file) {
        sourceBuf = fs4.readFileSync(req.file.path);
        sourceName = req.file.originalname;
        sourceFmt = detectFormatFromFilename(req.file.originalname, req.file.mimetype);
      } else if (req.body?.docId && isValidVaultId(String(req.body.docId))) {
        const meta = getVaultDocument(String(req.body.docId));
        if (!meta) {
          res.status(404).json({ error: "Selected document not found." });
          return;
        }
        sourceBuf = fs4.readFileSync(resolveVaultFilePath(meta.storedFileName));
        sourceName = meta.name;
        sourceFmt = meta.format;
        existingFolder = meta.folderId;
      } else {
        res.status(400).json({ error: "Upload a document or choose one from My Documents." });
        return;
      }
      const requestedOut = String(req.body?.outputFormat || "same").toLowerCase();
      const targetFormat = requestedOut !== "same" && SUPPORTED_FORMATS.has(requestedOut) ? requestedOut : sourceFmt;
      const extracted = await extractDocumentContent(sourceBuf, sourceFmt);
      const baseStem = path5.parse(sourceName).name;
      if (targetFormat === "xlsx" || targetFormat === "csv" || targetFormat === "ods") {
        const editedWb = await runDocJsonAi(
          [
            `Modify this spreadsheet according to the user's editing instruction.`,
            `Original Filename: ${sourceName}`,
            `Instruction: ${instruction}`,
            `
Current Content:
${extracted.text.slice(0, 32e3)}`
          ].join("\n"),
          SPREADSHEET_SCHEMA
        );
        const cleanWb = {
          title: editedWb.title || baseStem,
          description: editedWb.description || `Edited per: ${instruction.slice(0, 120)}`,
          sheets: (editedWb.sheets || []).map((sh) => ({
            ...sh,
            rows: coerceSpreadsheetRows(sh.rows || [])
          }))
        };
        const built = await buildXlsxFromWorkbookSpec(cleanWb);
        const outBuf = targetFormat === "csv" ? Buffer.from(
          "\uFEFF" + Papa3.unparse(
            [
              cleanWb.sheets[0]?.headers || [],
              ...(cleanWb.sheets[0]?.rows || []).map((r) => r.map((c) => String(c ?? "")))
            ],
            { newline: "\r\n" }
          ),
          "utf8"
        ) : targetFormat === "ods" ? await buildOdsFromSheets(built.sheetPreview.sheets) : built.buffer;
        const { meta: saved2 } = await saveValidatedBufferToVault({
          buffer: outBuf,
          name: `${baseStem} (Edited)`,
          format: targetFormat,
          sourceType: "edited",
          folderId: existingFolder,
          summary: cleanWb.description || `Edited workbook (${instruction.slice(0, 120)})`,
          historyNote: `AI Edit: ${instruction.slice(0, 140)}`,
          sheetPreview: built.sheetPreview
        });
        res.json({
          document: serializeDocForClient(saved2),
          changeSummary: `Applied AI spreadsheet edits: ${instruction}`,
          editedHtml: `<p>${cleanWb.description}</p>`
        });
        return;
      }
      const aiEdited = await runDocJsonAi(
        [
          `You are editing an existing document ("${sourceName}").`,
          `User Editing Instruction: ${instruction}`,
          `
Original Extracted Document Content:
${extracted.text.slice(0, 38e3)}`,
          `
Return the complete revised document structured with headings, paragraphs, bullets, tables, and a concise changeSummary explaining what was improved.`
        ].join("\n"),
        {
          ...STRUCTURED_DOC_SCHEMA,
          properties: {
            ...STRUCTURED_DOC_SCHEMA.properties,
            changeSummary: { type: Type.STRING }
          },
          required: ["title", "summary", "sections", "changeSummary"]
        }
      );
      const fullSpec = {
        ...aiEdited,
        includeCoverPage: (aiEdited.sections?.length || 0) >= 4,
        includeToc: /table of contents|\btoc\b/i.test(instruction),
        includePageNumbers: true,
        footerText: "Edited with Metis Document Studio"
      };
      const { buffer, sheetPreview } = await renderStructuredSpecToFormat(
        fullSpec,
        targetFormat
      );
      const { meta: saved } = await saveValidatedBufferToVault({
        buffer,
        name: `${baseStem} (Edited)`,
        format: targetFormat,
        sourceType: "edited",
        folderId: existingFolder,
        summary: aiEdited.changeSummary || fullSpec.summary || "AI-edited document",
        historyNote: `AI Edit: ${instruction.slice(0, 140)}`,
        sheetPreview
      });
      res.json({
        document: serializeDocForClient(saved),
        changeSummary: aiEdited.changeSummary || `Applied requested edits to "${sourceName}".`,
        editedHtml: sanitizeRichHtml(buildHtmlFromSpec(fullSpec)),
        editedMarkdown: buildMarkdownFromSpec(fullSpec)
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "AI document editing failed."
      });
    } finally {
      cleanupFiles(req.file);
    }
  });
  router.post("/save-manual", async (req, res) => {
    try {
      const {
        title = "Untitled Document",
        html = "",
        format = "docx",
        fontSize = 11,
        lineSpacing = 1.45,
        marginPt = 52,
        headerText = "",
        footerText = "",
        includePageNumbers = true,
        watermark = "",
        folderId = "folder_general"
      } = req.body ?? {};
      const targetFormat = SUPPORTED_FORMATS.has(
        String(format).toLowerCase()
      ) ? String(format).toLowerCase() : "docx";
      const cleanHtml = sanitizeRichHtml(String(html || ""));
      if (!cleanHtml.replace(/<[^>]+>/g, "").trim()) {
        res.status(400).json({ error: "Document content cannot be empty." });
        return;
      }
      const spec = structuredSpecFromRichHtml(String(title), cleanHtml, {
        fontSize: Number(fontSize) || 11,
        lineSpacing: Number(lineSpacing) || 1.45,
        marginPt: Number(marginPt) || 52,
        headerText: String(headerText || "").trim() || void 0,
        footerText: String(footerText || "").trim() || void 0,
        includePageNumbers: Boolean(includePageNumbers),
        watermark: String(watermark || "").trim() || void 0
      });
      let buffer;
      if (targetFormat === "html") {
        buffer = Buffer.from(
          `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><title>${String(title).replace(/</g, "&lt;")}</title><style>body{font-family:system-ui,sans-serif;max-width:820px;margin:40px auto;padding:0 24px;line-height:${Number(lineSpacing) || 1.5};font-size:${Number(fontSize) || 11}pt;color:#0f172a}</style></head><body>${cleanHtml}</body></html>`,
          "utf8"
        );
      } else {
        const rendered = await renderStructuredSpecToFormat(spec, targetFormat);
        buffer = rendered.buffer;
      }
      const { meta: saved } = await saveValidatedBufferToVault({
        buffer,
        name: String(title),
        format: targetFormat,
        sourceType: "edited",
        folderId: String(folderId),
        summary: `Saved from Metis Manual Rich-Text Editor (${targetFormat.toUpperCase()}).`,
        historyNote: `Manual editor export (${targetFormat.toUpperCase()})`
      });
      res.json({
        document: serializeDocForClient(saved),
        message: `Saved "${saved.name}" cleanly.`
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to save edited document."
      });
    }
  });
  router.post("/pdf-ops", docUpload.array("files", 12), async (req, res) => {
    try {
      const files = req.files || [];
      const operation = String(req.body?.operation || "").trim();
      const pdfBuffers = [];
      const imageFiles = [];
      for (const f of files) {
        const buf = fs4.readFileSync(f.path);
        const lower = (f.mimetype + " " + f.originalname).toLowerCase();
        if (lower.includes("png") || lower.includes("jpg") || lower.includes("jpeg")) {
          imageFiles.push({ buffer: buf, mimeType: f.mimetype || "image/png", name: f.originalname });
        } else {
          pdfBuffers.push(buf);
        }
      }
      if (req.body?.docId && isValidVaultId(String(req.body.docId))) {
        const meta = getVaultDocument(String(req.body.docId));
        if (meta && meta.format === "pdf") {
          pdfBuffers.unshift(fs4.readFileSync(resolveVaultFilePath(meta.storedFileName)));
        }
      }
      const result = await runPdfToolkitOp({
        operation,
        pdfBuffers,
        imageFiles,
        pageRange: String(req.body?.pageRange || ""),
        pageOrder: String(req.body?.pageOrder || ""),
        deletePages: String(req.body?.deletePages || ""),
        rotateDegrees: Number(req.body?.rotateDegrees) || 90,
        watermarkText: String(req.body?.watermarkText || ""),
        headerText: String(req.body?.headerText || ""),
        footerText: String(req.body?.footerText || ""),
        addPageNumbers: String(req.body?.addPageNumbers) !== "false",
        targetPage: Number(req.body?.targetPage) || 1
      });
      const outName = String(req.body?.outputName || "").trim() || `Metis PDF (${operation})`;
      const { meta: saved } = await saveValidatedBufferToVault({
        buffer: result.buffer,
        name: outName,
        format: "pdf",
        sourceType: "edited",
        folderId: String(req.body?.folderId || "folder_general"),
        summary: result.summary,
        historyNote: `PDF Toolkit: ${result.summary}`
      });
      res.json({
        document: serializeDocForClient(saved),
        summary: result.summary,
        pageCount: result.pageCount
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "PDF toolkit operation failed."
      });
    } finally {
      cleanupFiles(req.files);
    }
  });
  router.post("/convert", docUpload.array("files", 10), async (req, res) => {
    try {
      const files = req.files || [];
      const targetFormat = String(req.body?.targetFormat || "pdf").toLowerCase();
      if (!SUPPORTED_FORMATS.has(targetFormat)) {
        res.status(400).json({ error: `Unsupported target format "${targetFormat}".` });
        return;
      }
      let sourceBuffers = [];
      if (files.length > 0) {
        sourceBuffers = files.map((f) => ({
          buffer: fs4.readFileSync(f.path),
          name: f.originalname,
          mimeType: f.mimetype || ""
        }));
      } else if (req.body?.docId && isValidVaultId(String(req.body.docId))) {
        const meta = getVaultDocument(String(req.body.docId));
        if (!meta) {
          res.status(404).json({ error: "Document not found in vault." });
          return;
        }
        sourceBuffers = [
          {
            buffer: fs4.readFileSync(resolveVaultFilePath(meta.storedFileName)),
            name: meta.name,
            mimeType: meta.mimeType
          }
        ];
      } else {
        res.status(400).json({ error: "Upload a file or select one from My Documents to convert." });
        return;
      }
      const allImages = sourceBuffers.every(
        (s) => s.mimeType.startsWith("image/") || /\.(png|jpe?g|webp)$/i.test(s.name)
      );
      if (allImages && targetFormat === "pdf") {
        const validImg = sourceBuffers.filter(
          (s) => s.mimeType.includes("png") || s.mimeType.includes("jpeg") || s.mimeType.includes("jpg") || /\.(png|jpe?g)$/i.test(s.name)
        );
        if (validImg.length === 0) {
          res.status(400).json({
            error: "Images-to-PDF currently supports PNG and JPEG files. Please convert WEBP images to PNG/JPG first."
          });
          return;
        }
        const pdfRes = await runPdfToolkitOp({
          operation: "images-to-pdf",
          pdfBuffers: [],
          imageFiles: validImg
        });
        const stem = path5.parse(validImg[0].name).name;
        const { meta: saved2 } = await saveValidatedBufferToVault({
          buffer: pdfRes.buffer,
          name: validImg.length > 1 ? `${stem} + ${validImg.length - 1} Images` : stem,
          format: "pdf",
          sourceType: "converted",
          summary: pdfRes.summary,
          historyNote: `Converted ${validImg.length} image(s) to PDF`
        });
        res.json({
          document: serializeDocForClient(saved2),
          formattingNotice: "Each image was embedded cleanly at full aspect ratio on A4 PDF pages."
        });
        return;
      }
      const primary = sourceBuffers[0];
      const sourceFormat = detectFormatFromFilename(primary.name, primary.mimeType);
      const baseStem = path5.parse(primary.name).name;
      const extracted = await extractDocumentContent(primary.buffer, sourceFormat);
      let formattingNotice = `Converted ${sourceFormat.toUpperCase()} to ${targetFormat.toUpperCase()} preserving document text and structure.`;
      if (sourceFormat === "pdf" && targetFormat === "docx") {
        formattingNotice = "Extracted selectable text and section structure from the PDF into an editable Word (.docx) document. Complex multi-column layouts or embedded vector graphics in scanned PDFs may require light visual touch-ups in Word.";
      } else if (sourceFormat === "pptx" && targetFormat === "pdf") {
        formattingNotice = "Converted PowerPoint slide titles, content, and speaker notes into a clean printable PDF handout.";
      }
      if ((sourceFormat === "csv" || sourceFormat === "xlsx" || sourceFormat === "ods") && (targetFormat === "xlsx" || targetFormat === "csv" || targetFormat === "ods" || targetFormat === "json")) {
        const sheets = extracted.sheets || [{ name: "Sheet1", rows: [] }];
        let outBuffer;
        if (targetFormat === "xlsx") {
          const wbSpec = {
            title: baseStem,
            sheets: sheets.map((sh) => ({
              name: sh.name,
              headers: sh.rows[0] || ["Column 1"],
              rows: coerceSpreadsheetRows(sh.rows.slice(1))
            }))
          };
          const built = await buildXlsxFromWorkbookSpec(wbSpec);
          outBuffer = built.buffer;
        } else if (targetFormat === "csv") {
          outBuffer = Buffer.from("\uFEFF" + Papa3.unparse(sheets[0]?.rows || [], { newline: "\r\n" }), "utf8");
        } else if (targetFormat === "ods") {
          outBuffer = await buildOdsFromSheets(sheets);
        } else {
          const headers = sheets[0]?.rows[0] || [];
          const objects = (sheets[0]?.rows.slice(1) || []).map((r) => {
            const o = {};
            headers.forEach((h, i) => o[h || `col_${i + 1}`] = r[i] ?? "");
            return o;
          });
          outBuffer = Buffer.from(JSON.stringify(objects, null, 2), "utf8");
        }
        const { meta: saved2 } = await saveValidatedBufferToVault({
          buffer: outBuffer,
          name: baseStem,
          format: targetFormat,
          sourceType: "converted",
          summary: `Converted from ${primary.name} (${sourceFormat.toUpperCase()} -> ${targetFormat.toUpperCase()}).`,
          historyNote: `Converted ${sourceFormat.toUpperCase()} -> ${targetFormat.toUpperCase()}`,
          sheetPreview: { sheets }
        });
        res.json({ document: serializeDocForClient(saved2), formattingNotice });
        return;
      }
      if (targetFormat === "pptx" || targetFormat === "odp") {
        const aiDeck = await runDocJsonAi(
          [
            `Transform this ${sourceFormat.toUpperCase()} document ("${primary.name}") into a clear, engaging presentation deck.`,
            `Document Content:
${extracted.text.slice(0, 32e3)}`,
            `Organize into 6 to 12 well-paced slides with title slide, key findings, tables/diagrams where relevant, conclusion slide, and speaker notes.`
          ].join("\n"),
          PRESENTATION_DECK_SCHEMA
        );
        const deckSpec = {
          title: aiDeck.title || baseStem,
          subtitle: aiDeck.subtitle || `Converted from ${primary.name}`,
          style: "Professional",
          colorScheme: "Royal Blue",
          slides: (aiDeck.slides || []).map((s, idx) => ({ ...s, slideNumber: idx + 1 }))
        };
        const outBuf = targetFormat === "odp" ? await buildOdpFromDeckSpec(deckSpec) : await buildPptxFromDeckSpec(deckSpec);
        const { meta: saved2 } = await saveValidatedBufferToVault({
          buffer: outBuf,
          name: baseStem,
          format: targetFormat,
          sourceType: "converted",
          summary: `Converted "${primary.name}" into a ${deckSpec.slides.length}-slide presentation.`,
          historyNote: `Converted ${sourceFormat.toUpperCase()} -> ${targetFormat.toUpperCase()}`,
          deckSpec
        });
        res.json({
          document: serializeDocForClient(saved2),
          formattingNotice: `Organized "${primary.name}" into ${deckSpec.slides.length} structured presentation slides with speaker notes.`
        });
        return;
      }
      const spec = sourceFormat === "html" && extracted.html ? structuredSpecFromRichHtml(baseStem, extracted.html) : structuredSpecFromPlainText(baseStem, extracted.text, extracted.tables);
      const { buffer, sheetPreview } = await renderStructuredSpecToFormat(
        spec,
        targetFormat
      );
      const { meta: saved } = await saveValidatedBufferToVault({
        buffer,
        name: baseStem,
        format: targetFormat,
        sourceType: "converted",
        summary: `Converted "${primary.name}" from ${sourceFormat.toUpperCase()} to ${targetFormat.toUpperCase()}.`,
        historyNote: `Converted ${sourceFormat.toUpperCase()} -> ${targetFormat.toUpperCase()}`,
        sheetPreview
      });
      res.json({
        document: serializeDocForClient(saved),
        formattingNotice
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "File conversion failed."
      });
    } finally {
      cleanupFiles(req.files);
    }
  });
  router.post("/analyze", docUpload.array("files", 4), async (req, res) => {
    try {
      const files = req.files || [];
      const mode = String(req.body?.mode || "summarize").trim();
      const question = String(req.body?.question || "").trim();
      const rawHistory = String(req.body?.history || "[]");
      const docIdsRaw = String(req.body?.docIds || "[]");
      const outputFormat = String(req.body?.outputFormat || "pdf").toLowerCase();
      const targetPages = Math.max(1, Math.min(20, Number(req.body?.targetPages) || 5));
      let docIds = [];
      try {
        const parsed = JSON.parse(docIdsRaw);
        if (Array.isArray(parsed)) docIds = parsed.map(String);
      } catch {
      }
      const docs = [];
      for (const f of files) {
        const buf = fs4.readFileSync(f.path);
        const fmt = detectFormatFromFilename(f.originalname, f.mimetype);
        const ext = await extractDocumentContent(buf, fmt);
        docs.push({ name: f.originalname, format: fmt, text: ext.text, pageCount: ext.pageCount });
      }
      for (const id of docIds) {
        if (!isValidVaultId(id)) continue;
        const meta = getVaultDocument(id);
        if (!meta) continue;
        const buf = fs4.readFileSync(resolveVaultFilePath(meta.storedFileName));
        const ext = await extractDocumentContent(buf, meta.format);
        docs.push({ name: meta.name, format: meta.format, text: ext.text, pageCount: ext.pageCount });
      }
      if (docs.length === 0) {
        res.status(400).json({ error: "Upload at least one document or pick one from My Documents." });
        return;
      }
      const docBundle = docs.map((d, i) => {
        const maxPerDoc = docs.length > 1 ? 3e4 : 8e4;
        let snippet = d.text;
        if (snippet.length > maxPerDoc) {
          const head = snippet.slice(0, Math.round(maxPerDoc * 0.55));
          const midStart = Math.round(snippet.length * 0.45);
          const mid = snippet.slice(midStart, midStart + Math.round(maxPerDoc * 0.25));
          const tail = snippet.slice(-Math.round(maxPerDoc * 0.2));
          snippet = `${head}

[... Middle Excerpt ...]
${mid}

[... Final Excerpt ...]
${tail}`;
        }
        return `=== DOCUMENT ${i + 1}: ${d.name} (${d.format.toUpperCase()}${d.pageCount ? `, ${d.pageCount} pages` : ""}) ===
${snippet}`;
      }).join("\n\n");
      if (mode === "condense-file") {
        const aiSummaryDoc = await runDocJsonAi(
          [
            `Condense the provided document into a crisp, well-structured ~${targetPages}-page executive summary document.`,
            question ? `Additional user focus: ${question}` : "",
            `
Source Material:
${docBundle}`,
            `Organize into clear sections with executive summary, key findings, structured tables of important figures/dates, and actionable takeaways.`
          ].join("\n"),
          STRUCTURED_DOC_SCHEMA
        );
        const fullSpec = {
          ...aiSummaryDoc,
          includeCoverPage: true,
          includeToc: true,
          includePageNumbers: true,
          footerText: `Condensed Summary of ${docs[0].name}`
        };
        const safeFmt = SUPPORTED_FORMATS.has(outputFormat) ? outputFormat : "pdf";
        const { buffer } = await renderStructuredSpecToFormat(fullSpec, safeFmt);
        const { meta: saved } = await saveValidatedBufferToVault({
          buffer,
          name: `${path5.parse(docs[0].name).name} (${targetPages}-Page Summary)`,
          format: safeFmt,
          sourceType: "generated",
          folderId: "folder_reports",
          summary: fullSpec.summary || `Condensed summary of ${docs[0].name}`,
          historyNote: `Condensed ${docs[0].name} into ${safeFmt.toUpperCase()} summary`
        });
        res.json({
          analysis: buildMarkdownFromSpec(fullSpec),
          generatedDocument: serializeDocForClient(saved),
          documentsAnalyzed: docs.map((d) => ({ name: d.name, pageCount: d.pageCount }))
        });
        return;
      }
      let historyText = "";
      try {
        const h = JSON.parse(rawHistory);
        if (Array.isArray(h) && h.length > 0) {
          historyText = "\nPrevious Q&A Context:\n" + h.slice(-8).map((m) => `${m.role === "user" ? "User" : "Metis"}: ${m.content.slice(0, 1200)}`).join("\n");
        }
      } catch {
      }
      const modeInstructions = {
        summarize: "Provide a thorough structured executive summary with Key Highlights, Section-by-Section Breakdown, Important Figures/Dates, and Main Conclusions.",
        "explain-simple": "Explain the entire document in clear, jargon-free, simple language that a non-expert can immediately grasp, using intuitive analogies and structured sections.",
        "extract-key-info": "Extract all critical facts, dates, deadlines, metrics, named entities, obligations, and action items in a clean structured format.",
        "extract-tables": "Extract all structured tables, numeric schedules, and comparative data found in the document as clean Markdown tables with brief explanations.",
        compare: "Compare the uploaded documents systematically. Provide: (1) Executive Diff Overview, (2) Side-by-Side Comparison Markdown Table, (3) Specific Additions, Removals, and Revisions, and (4) Material Impact Assessment.",
        qa: `Answer the user's question accurately using ONLY evidence grounded in the uploaded document(s), quoting exact figures or sections where relevant.
User Question: ${question}`
      };
      const analysis = await runDocTextAi(
        [
          modeInstructions[mode] || modeInstructions.summarize,
          question && mode !== "qa" ? `
Specific User Focus: ${question}` : "",
          historyText,
          `
Documents:
${docBundle}`
        ].join("\n")
      );
      res.json({
        analysis,
        documentsAnalyzed: docs.map((d) => ({
          name: d.name,
          format: d.format,
          pageCount: d.pageCount,
          characters: d.text.length
        }))
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Document analysis failed."
      });
    } finally {
      cleanupFiles(req.files);
    }
  });
  router.post("/export-chat", async (req, res) => {
    try {
      const {
        title = "Metis Conversation",
        format = "pdf",
        messages = [],
        speakerFilter = "both",
        // both | userOnly | aiOnly
        selectedMessageIds,
        dateStart,
        dateEnd,
        includeTimestamps = true,
        includeCodeBlocks = true,
        includeTables = true,
        includeImages = true,
        includeAttachments = true,
        folderId = "folder_exports"
      } = req.body ?? {};
      const allowedChatFormats = /* @__PURE__ */ new Set([
        "pdf",
        "docx",
        "txt",
        "md",
        "html"
      ]);
      const targetFormat = allowedChatFormats.has(
        String(format).toLowerCase()
      ) ? String(format).toLowerCase() : "pdf";
      let filtered = Array.isArray(messages) ? messages : [];
      if (Array.isArray(selectedMessageIds) && selectedMessageIds.length > 0) {
        const idSet = new Set(selectedMessageIds.map(String));
        filtered = filtered.filter((m) => idSet.has(String(m.id)));
      }
      if (dateStart) {
        const startMs = new Date(String(dateStart)).getTime();
        if (!Number.isNaN(startMs)) {
          filtered = filtered.filter((m) => (m.createdAt || 0) >= startMs);
        }
      }
      if (dateEnd) {
        const endMs = new Date(String(dateEnd)).getTime() + 864e5 - 1;
        if (!Number.isNaN(endMs)) {
          filtered = filtered.filter((m) => (m.createdAt || 0) <= endMs);
        }
      }
      if (speakerFilter === "userOnly") {
        filtered = filtered.filter((m) => m.role === "user");
      } else if (speakerFilter === "aiOnly") {
        filtered = filtered.filter((m) => m.role !== "user");
      }
      if (filtered.length === 0) {
        res.status(400).json({
          error: "No conversation messages matched your selected filters."
        });
        return;
      }
      const embeddedImages = [];
      const sections = filtered.map((m, idx) => {
        const speakerLabel = m.role === "user" ? `Message ${idx + 1} \u2014 User` : `Message ${idx + 1} \u2014 Metis AI`;
        const tsStr = includeTimestamps && m.createdAt ? new Date(m.createdAt).toLocaleString("en-US", {
          dateStyle: "medium",
          timeStyle: "short"
        }) : void 0;
        if (includeImages && Array.isArray(m.attachments)) {
          for (const att of m.attachments) {
            if (att.data && (att.mimeType === "image/png" || att.mimeType === "image/jpeg" || att.mimeType === "image/jpg")) {
              try {
                const rawB64 = att.data.replace(/^data:[^;]+;base64,/, "");
                embeddedImages.push({
                  label: `Attachment from Message ${idx + 1}: ${att.name}`,
                  bytes: new Uint8Array(Buffer.from(rawB64, "base64")),
                  mimeType: att.mimeType
                });
              } catch {
              }
            }
          }
        }
        return parseChatMessageToSection({
          speakerLabel,
          timestampStr: tsStr,
          text: m.text || "(Attachment only)",
          includeCodeBlocks: Boolean(includeCodeBlocks),
          includeTables: Boolean(includeTables),
          attachments: m.attachments,
          includeAttachments: Boolean(includeAttachments)
        });
      });
      const exportDate = (/* @__PURE__ */ new Date()).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric"
      });
      const spec = {
        title: String(title || "Metis Conversation Export"),
        subtitle: `Complete Conversation Transcript \xB7 ${filtered.length} message(s) exported`,
        author: "Metis Document Studio",
        date: exportDate,
        style: "Conversation Export",
        summary: `Exported ${filtered.length} message(s) on ${exportDate} (${speakerFilter === "userOnly" ? "User messages only" : speakerFilter === "aiOnly" ? "Metis AI responses only" : "Full User & Metis AI dialogue"}).`,
        includeCoverPage: targetFormat === "pdf" || targetFormat === "docx",
        includeToc: false,
        headerText: String(title || "Metis Conversation"),
        footerText: "Exported from Metis AI",
        includePageNumbers: true,
        sections
      };
      const { buffer } = await renderStructuredSpecToFormat(
        spec,
        targetFormat,
        embeddedImages
      );
      const { meta: saved } = await saveValidatedBufferToVault({
        buffer,
        name: `${String(title || "Metis Conversation")} (Chat Export)`,
        format: targetFormat,
        sourceType: "chat_export",
        folderId: String(folderId),
        summary: `Exported ${filtered.length} conversation message(s) as ${targetFormat.toUpperCase()}.`,
        historyNote: `Chat export (${filtered.length} messages -> ${targetFormat.toUpperCase()})`
      });
      res.json({
        document: serializeDocForClient(saved),
        exportedMessageCount: filtered.length,
        message: `Exported all ${filtered.length} message(s) to ${saved.name}.`
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Conversation export failed."
      });
    }
  });
  router.post("/assistant", async (req, res) => {
    try {
      const {
        message = "",
        history = [],
        attachedDocIds = [],
        recentConversation
      } = req.body ?? {};
      const userMsg = String(message || "").trim();
      if (!userMsg) {
        res.status(400).json({ error: "Enter a message for the Document Assistant." });
        return;
      }
      const vault = listVaultData();
      const attachedMetas = (Array.isArray(attachedDocIds) ? attachedDocIds : []).map((id) => getVaultDocument(String(id))).filter((d) => Boolean(d));
      const recentHistory = (Array.isArray(history) ? history : []).slice(-8).map((m) => `${m.role}: ${String(m.content || "").slice(0, 600)}`).join("\n");
      const plan = await runDocJsonAi(
        [
          `You are Metis AI Document Assistant inside Metis Document Studio.`,
          `Decide whether to immediately execute a real document tool OR ask a brief clarifying question if critical details are missing.`,
          `Available Vault Files: ${vault.documents.slice(0, 12).map((d) => `${d.name} (${d.format})`).join(", ") || "None yet"}`,
          `User-selected attached files: ${attachedMetas.map((d) => d.name).join(", ") || "None"}`,
          `Recent Metis conversation available for export: ${recentConversation?.title ? `"${recentConversation.title}" (${recentConversation.messages?.length || 0} messages)` : "None"}`,
          recentHistory ? `
Assistant Chat History:
${recentHistory}` : "",
          `
Latest User Message: ${userMsg}`,
          `
Rules:`,
          `- If the user explicitly asks to create a PDF, DOCX, report, resume, proposal, assignment, invoice, etc. with a clear topic, pick "create_document" and set format ("pdf","docx","md","html","txt","rtf","odt","json","xml").`,
          `- If the user asks to create a PowerPoint / presentation / slides and has given enough detail (or after answering a clarifying question), pick "create_presentation" and set slideCount & audience. If they ONLY said something very broad like "Create a presentation about AI" with zero context on audience/slides/style on turn 1, you MAY pick "clarify_or_reply" to ask 1 short friendly question (style, slide count, audience) \u2014 otherwise generate immediately!`,
          `- If the user asks to create an Excel spreadsheet, expense tracker, attendance sheet, CSV, or table workbook, pick "create_spreadsheet".`,
          `- If the user asks to convert their last/recent conversation into a PDF/DOCX/MD/HTML/TXT, pick "export_last_chat".`,
          `- If the user asks to summarize, compare, or extract info/dates/tables from attached files, pick "analyze_docs".`
        ].join("\n"),
        {
          type: Type.OBJECT,
          properties: {
            action: { type: Type.STRING },
            reply: { type: Type.STRING },
            format: { type: Type.STRING },
            style: { type: Type.STRING },
            slideCount: { type: Type.INTEGER },
            audience: { type: Type.STRING },
            topicPrompt: { type: Type.STRING },
            analysisMode: { type: Type.STRING }
          },
          required: ["action", "reply"]
        }
      );
      let attachedContext = "";
      for (const m of attachedMetas.slice(0, 3)) {
        const buf = fs4.readFileSync(resolveVaultFilePath(m.storedFileName));
        const ext = await extractDocumentContent(buf, m.format);
        attachedContext += `
=== ${m.name} ===
${ext.text.slice(0, 24e3)}
`;
      }
      if (plan.action === "export_last_chat") {
        const msgs = Array.isArray(recentConversation?.messages) ? recentConversation.messages : [];
        if (msgs.length === 0) {
          res.json({
            reply: "I couldn't find any messages in your recent Dialogue conversation yet. Start a conversation in Dialogue or open the Chat to Document tab to select a saved chat."
          });
          return;
        }
        const fmt = ["pdf", "docx", "txt", "md", "html"].includes(
          String(plan.format || "pdf").toLowerCase()
        ) ? String(plan.format || "pdf").toLowerCase() : "pdf";
        const sections = msgs.map(
          (m, idx) => parseChatMessageToSection({
            speakerLabel: m.role === "user" ? `Message ${idx + 1} \u2014 User` : `Message ${idx + 1} \u2014 Metis AI`,
            timestampStr: m.createdAt ? new Date(m.createdAt).toLocaleString() : void 0,
            text: m.text || "",
            includeCodeBlocks: true,
            includeTables: true,
            includeAttachments: true
          })
        );
        const spec = {
          title: String(recentConversation.title || "Metis Conversation"),
          subtitle: `Full Conversation Export \xB7 ${msgs.length} messages`,
          includeCoverPage: fmt === "pdf" || fmt === "docx",
          includePageNumbers: true,
          footerText: "Exported from Metis AI",
          sections
        };
        const { buffer } = await renderStructuredSpecToFormat(spec, fmt);
        const { meta: saved } = await saveValidatedBufferToVault({
          buffer,
          name: `${spec.title} (Chat Export)`,
          format: fmt,
          sourceType: "chat_export",
          folderId: "folder_exports",
          summary: `Exported ${msgs.length} messages to ${fmt.toUpperCase()}.`,
          historyNote: `Assistant chat export (${msgs.length} messages)`
        });
        res.json({
          reply: `Done! I converted your complete conversation **"${spec.title}"** (${msgs.length} messages) into a verified ${fmt.toUpperCase()} document. You can preview or download it below.`,
          generatedDocument: serializeDocForClient(saved)
        });
        return;
      }
      if (plan.action === "create_presentation") {
        const slides = Math.max(5, Math.min(20, Number(plan.slideCount) || 10));
        const style = plan.style || "Professional";
        const audience = plan.audience || "General & Professional";
        const aiDeck = await runDocJsonAi(
          [
            `Build a complete ${slides}-slide presentation.`,
            `Request: ${plan.topicPrompt || userMsg}`,
            `Style: ${style} | Audience: ${audience}`,
            attachedContext ? `
Source Document Context:
${attachedContext}` : "",
            `Include varied visual layouts (title, bullets, two_column, table, chart, diagram, conclusion) and speaker notes on every slide.`
          ].join("\n"),
          PRESENTATION_DECK_SCHEMA
        );
        const deckSpec = {
          title: aiDeck.title || "Metis Presentation",
          subtitle: aiDeck.subtitle || `${style} \xB7 ${audience}`,
          style,
          audience,
          colorScheme: "Royal Blue",
          slides: (aiDeck.slides || []).map((s, idx) => ({ ...s, slideNumber: idx + 1 }))
        };
        const buffer = await buildPptxFromDeckSpec(deckSpec);
        const { meta: saved } = await saveValidatedBufferToVault({
          buffer,
          name: deckSpec.title,
          format: "pptx",
          sourceType: "generated",
          summary: `${deckSpec.slides.length}-slide ${style} PowerPoint presentation.`,
          historyNote: `Assistant created & verified ${deckSpec.slides.length}-slide PPTX`,
          deckSpec
        });
        res.json({
          reply: `Your verified **${deckSpec.slides.length}-slide PowerPoint presentation** ("${deckSpec.title}") is ready with diagrams, structured layouts, and speaker notes. Preview it or download the \`.pptx\` below.`,
          generatedDocument: serializeDocForClient(saved)
        });
        return;
      }
      if (plan.action === "create_spreadsheet") {
        const aiWb = await runDocJsonAi(
          [
            `Create an Excel workbook with realistic rows and live Excel formulas (SUM, AVERAGE, etc.).`,
            `Request: ${plan.topicPrompt || userMsg}`,
            attachedContext ? `
Source Context:
${attachedContext}` : ""
          ].join("\n"),
          SPREADSHEET_SCHEMA
        );
        const cleanWb = {
          title: aiWb.title || "Metis Workbook",
          description: aiWb.description || "AI-generated Excel workbook",
          sheets: (aiWb.sheets || []).map((sh) => ({
            ...sh,
            rows: coerceSpreadsheetRows(sh.rows || [])
          }))
        };
        const built = await buildXlsxFromWorkbookSpec(cleanWb);
        const { meta: saved } = await saveValidatedBufferToVault({
          buffer: built.buffer,
          name: cleanWb.title,
          format: "xlsx",
          sourceType: "generated",
          summary: cleanWb.description || `Excel workbook with ${cleanWb.sheets.length} sheet(s).`,
          historyNote: `Assistant created & verified XLSX workbook`,
          sheetPreview: built.sheetPreview
        });
        res.json({
          reply: `Created and verified your Excel workbook **"${cleanWb.title}"** with ${cleanWb.sheets.length} formatted sheet(s) and live formulas. Preview the table or download the \`.xlsx\` file below.`,
          generatedDocument: serializeDocForClient(saved)
        });
        return;
      }
      if (plan.action === "create_document") {
        const fmt = SUPPORTED_FORMATS.has(
          String(plan.format || "").toLowerCase()
        ) ? String(plan.format).toLowerCase() : detectFormatFromPrompt(userMsg);
        const style = plan.style || "Professional";
        const aiSpec = await runDocJsonAi(
          [
            `Generate a complete, richly structured ${fmt.toUpperCase()} document.`,
            `Request: ${plan.topicPrompt || userMsg}`,
            `Style: ${style}`,
            attachedContext ? `
Source Context:
${attachedContext}` : ""
          ].join("\n"),
          STRUCTURED_DOC_SCHEMA
        );
        const fullSpec = {
          ...aiSpec,
          style,
          includeCoverPage: (aiSpec.sections?.length || 0) >= 3,
          includeToc: (aiSpec.sections?.length || 0) >= 5,
          includePageNumbers: true,
          footerText: "Metis Document Studio"
        };
        const { buffer, sheetPreview } = await renderStructuredSpecToFormat(fullSpec, fmt);
        const { meta: saved } = await saveValidatedBufferToVault({
          buffer,
          name: fullSpec.title || "Metis Document",
          format: fmt,
          sourceType: "generated",
          summary: fullSpec.summary || `${style} ${fmt.toUpperCase()} document`,
          historyNote: `Assistant generated & verified ${fmt.toUpperCase()}`,
          sheetPreview
        });
        res.json({
          reply: `I generated and verified **"${saved.name}"** (${fmt.toUpperCase()}) with structured sections and formatting. You can preview, edit, or download it directly below.`,
          generatedDocument: serializeDocForClient(saved)
        });
        return;
      }
      if (plan.action === "analyze_docs" && attachedContext) {
        const analysisReply = await runDocTextAi(
          [
            `User Request: ${userMsg}`,
            `Attached Document(s):
${attachedContext}`,
            `Provide a crisp, structured, evidence-grounded answer.`
          ].join("\n")
        );
        res.json({ reply: analysisReply });
        return;
      }
      res.json({ reply: plan.reply });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Document Assistant failed."
      });
    }
  });
  return router;
}

// server/musicRouter.ts
import { GoogleGenAI as GoogleGenAI2, Type as Type2 } from "@google/genai";
import express3 from "express";
import fs6 from "fs";
import multer2 from "multer";
import os5 from "os";
import path7 from "path";

// server/musicEngine.ts
import { execFile } from "child_process";
import crypto8 from "crypto";
import fs5 from "fs";
import os4 from "os";
import path6 from "path";
import { promisify } from "util";
import * as midiNs from "@tonejs/midi";
var Midi2 = midiNs.Midi || midiNs.default.Midi;
var execFileAsync = promisify(execFile);
function resolveBinary(envVar, unixDefaults, cmdName) {
  const fromEnv = (process.env[envVar] || "").trim();
  if (fromEnv && fs5.existsSync(fromEnv)) return fromEnv;
  for (const candidate of unixDefaults) {
    if (fs5.existsSync(candidate)) return candidate;
  }
  const pathEnv = process.env.PATH || "";
  const isWin = process.platform === "win32";
  const names = isWin ? [`${cmdName}.exe`, cmdName] : [cmdName];
  for (const dir of pathEnv.split(path6.delimiter)) {
    if (!dir) continue;
    for (const name of names) {
      const full = path6.join(dir, name);
      try {
        if (fs5.existsSync(full) && fs5.statSync(full).isFile()) {
          return full;
        }
      } catch {
      }
    }
  }
  if (isWin) {
    const localAppData = process.env.LOCALAPPDATA || "";
    const candidates = [
      localAppData ? path6.join(localAppData, "Microsoft", "WinGet", "Links") : "",
      "C:\\ffmpeg\\bin",
      "C:\\ProgramData\\chocolatey\\bin"
    ].filter(Boolean);
    const wingetPkgDir = localAppData ? path6.join(localAppData, "Microsoft", "WinGet", "Packages") : "";
    if (wingetPkgDir && fs5.existsSync(wingetPkgDir)) {
      try {
        for (const pkg of fs5.readdirSync(wingetPkgDir)) {
          if (!pkg.toLowerCase().includes("ffmpeg")) continue;
          const pkgPath = path6.join(wingetPkgDir, pkg);
          candidates.push(path6.join(pkgPath, "bin"));
          for (const sub of fs5.readdirSync(pkgPath)) {
            candidates.push(path6.join(pkgPath, sub, "bin"));
          }
        }
      } catch {
      }
    }
    for (const dir of candidates) {
      for (const name of names) {
        const full = path6.join(dir, name);
        try {
          if (fs5.existsSync(full) && fs5.statSync(full).isFile()) {
            return full;
          }
        } catch {
        }
      }
    }
  }
  return null;
}
var FFMPEG_BIN = resolveBinary(
  "FFMPEG_PATH",
  ["/usr/bin/ffmpeg", "/usr/local/bin/ffmpeg", "/opt/homebrew/bin/ffmpeg"],
  "ffmpeg"
);
var FFPROBE_BIN = resolveBinary(
  "FFPROBE_PATH",
  ["/usr/bin/ffprobe", "/usr/local/bin/ffprobe", "/opt/homebrew/bin/ffprobe"],
  "ffprobe"
);
function isFfmpegAvailable() {
  return Boolean(FFMPEG_BIN);
}
function detectAudioFormatFromPath(filePath, fallback = "wav") {
  const ext = path6.extname(filePath).replace(".", "").toLowerCase();
  if (ext === "mp3" || ext === "wav" || ext === "flac" || ext === "ogg" || ext === "m4a") {
    return ext;
  }
  return fallback;
}
var AUDIO_MIME_MAP = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  flac: "audio/flac",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  mid: "audio/midi",
  mp4: "video/mp4"
};
function resolveWritableMusicRoot() {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path6.join(os4.tmpdir(), "metis-storage", "music");
  }
  const localRoot = path6.resolve(process.cwd(), "storage", "music");
  try {
    fs5.mkdirSync(localRoot, { recursive: true });
    fs5.accessSync(localRoot, fs5.constants.W_OK);
    return localRoot;
  } catch {
    return path6.join(os4.tmpdir(), "metis-storage", "music");
  }
}
var MUSIC_VAULT_ROOT = resolveWritableMusicRoot();
var INDEX_FILE2 = path6.join(MUSIC_VAULT_ROOT, "vault-index.json");
function ensureMusicVaultDir() {
  if (!fs5.existsSync(MUSIC_VAULT_ROOT)) {
    fs5.mkdirSync(MUSIC_VAULT_ROOT, { recursive: true });
  }
}
function isValidMusicId(id) {
  return typeof id === "string" && /^[a-zA-Z0-9_-]{4,128}$/.test(id);
}
function resolveMusicPath(fileName) {
  ensureMusicVaultDir();
  const base = path6.basename(fileName);
  const resolved = path6.resolve(MUSIC_VAULT_ROOT, base);
  if (!resolved.startsWith(MUSIC_VAULT_ROOT + path6.sep)) {
    throw new Error("Invalid music storage path.");
  }
  return resolved;
}
function sanitizeAudioFileName(name, ext) {
  const clean = String(name || "Metis_Track").replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9 _()-]/g, "").trim().slice(0, 90);
  return `${clean || "Metis_Track"}.${ext}`;
}
function readMusicIndex() {
  ensureMusicVaultDir();
  const defaultFolders = [
    {
      id: "mfolder_all",
      name: "My Creations",
      color: "#1D4ED8",
      createdAt: Date.now(),
      updatedAt: Date.now()
    },
    {
      id: "mfolder_beats",
      name: "Beats & Stems",
      color: "#06B6D4",
      createdAt: Date.now(),
      updatedAt: Date.now()
    },
    {
      id: "mfolder_vocals",
      name: "Vocals & Lyrics",
      color: "#0284C7",
      createdAt: Date.now(),
      updatedAt: Date.now()
    }
  ];
  if (!fs5.existsSync(INDEX_FILE2)) {
    const initial = { folders: defaultFolders, tracks: [] };
    fs5.writeFileSync(INDEX_FILE2, JSON.stringify(initial, null, 2), "utf8");
    return initial;
  }
  try {
    const parsed = JSON.parse(fs5.readFileSync(INDEX_FILE2, "utf8"));
    return {
      folders: Array.isArray(parsed.folders) && parsed.folders.length > 0 ? parsed.folders : defaultFolders,
      tracks: Array.isArray(parsed.tracks) ? parsed.tracks : []
    };
  } catch {
    return { folders: defaultFolders, tracks: [] };
  }
}
function writeMusicIndex(index) {
  ensureMusicVaultDir();
  fs5.writeFileSync(INDEX_FILE2, JSON.stringify(index, null, 2), "utf8");
}
function listMusicVault() {
  const idx = readMusicIndex();
  const existingTracks = idx.tracks.filter((t) => {
    if (t.sourceType === "lyrics" && !t.storedFileName) return true;
    if (!t.storedFileName) return false;
    try {
      return fs5.existsSync(resolveMusicPath(t.storedFileName));
    } catch {
      return false;
    }
  });
  return {
    folders: idx.folders,
    tracks: existingTracks.sort((a, b) => b.updatedAt - a.updatedAt)
  };
}
function getMusicTrack(id) {
  if (!isValidMusicId(id)) return null;
  const idx = readMusicIndex();
  return idx.tracks.find((t) => t.id === id) || null;
}
function createMusicFolder(name, color = "#1D4ED8") {
  const idx = readMusicIndex();
  const folder = {
    id: `mfolder_${crypto8.randomBytes(6).toString("hex")}`,
    name: String(name || "New Folder").trim().slice(0, 60) || "New Folder",
    color: /^#[0-9a-fA-F]{6}$/.test(color) ? color : "#1D4ED8",
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
  idx.folders.push(folder);
  writeMusicIndex(idx);
  return folder;
}
function deleteMusicFolder(folderId) {
  if (folderId === "mfolder_all") return false;
  const idx = readMusicIndex();
  const before = idx.folders.length;
  idx.folders = idx.folders.filter((f) => f.id !== folderId);
  if (idx.folders.length === before) return false;
  idx.tracks = idx.tracks.map(
    (t) => t.folderId === folderId ? { ...t, folderId: "mfolder_all", updatedAt: Date.now() } : t
  );
  writeMusicIndex(idx);
  return true;
}
function saveAudioToVault(params) {
  ensureMusicVaultDir();
  const id = `trk_${crypto8.randomBytes(8).toString("hex")}`;
  const storedFileName = `${id}.${params.format}`;
  const filePath = resolveMusicPath(storedFileName);
  fs5.writeFileSync(filePath, params.buffer);
  let midiFileName;
  if (params.midiBuffer && params.midiBuffer.length > 0) {
    midiFileName = `${id}.mid`;
    fs5.writeFileSync(resolveMusicPath(midiFileName), params.midiBuffer);
  }
  const now = Date.now();
  const meta = {
    id,
    title: String(params.title || "Untitled Composition").trim().slice(0, 160),
    storedFileName,
    midiFileName,
    format: params.format,
    mimeType: AUDIO_MIME_MAP[params.format],
    sizeBytes: params.buffer.length,
    durationSec: Math.max(0.5, Number(params.durationSec) || 0),
    genre: String(params.genre || "Original").trim().slice(0, 80),
    mood: String(params.mood || "Balanced").trim().slice(0, 80),
    bpm: Math.max(40, Math.min(240, Math.round(Number(params.bpm) || 110))),
    musicalKey: String(params.musicalKey || "C Major").trim().slice(0, 30),
    engineLabel: params.engineLabel,
    sourceType: params.sourceType,
    folderId: params.folderId || "mfolder_all",
    lyrics: params.lyrics,
    notes: params.notes,
    compositionSpec: params.compositionSpec,
    beatPattern: params.beatPattern,
    parentTrackId: params.parentTrackId,
    createdAt: now,
    updatedAt: now,
    history: [{ timestamp: now, note: params.historyNote }]
  };
  const idx = readMusicIndex();
  idx.tracks.unshift(meta);
  if (idx.tracks.length > 150) {
    idx.tracks = idx.tracks.slice(0, 150);
  }
  writeMusicIndex(idx);
  return meta;
}
function updateMusicTrackMeta(id, updates) {
  if (!isValidMusicId(id)) return null;
  const idx = readMusicIndex();
  const target = idx.tracks.find((t) => t.id === id);
  if (!target) return null;
  if (typeof updates.title === "string" && updates.title.trim()) {
    target.title = updates.title.trim().slice(0, 160);
  }
  if (typeof updates.folderId === "string" && updates.folderId.trim()) {
    target.folderId = updates.folderId.trim().slice(0, 80);
  }
  if (typeof updates.lyrics === "string") {
    target.lyrics = updates.lyrics.slice(0, 16e3);
  }
  if (typeof updates.notes === "string") {
    target.notes = updates.notes.slice(0, 2e3);
  }
  if (typeof updates.genre === "string" && updates.genre.trim()) {
    target.genre = updates.genre.trim().slice(0, 80);
  }
  if (typeof updates.mood === "string" && updates.mood.trim()) {
    target.mood = updates.mood.trim().slice(0, 80);
  }
  target.updatedAt = Date.now();
  target.history = [
    { timestamp: target.updatedAt, note: updates.historyNote || "Updated track metadata" },
    ...target.history || []
  ].slice(0, 25);
  writeMusicIndex(idx);
  return target;
}
function duplicateMusicTrack(id) {
  const src = getMusicTrack(id);
  if (!src) return null;
  const srcPath = resolveMusicPath(src.storedFileName);
  if (!fs5.existsSync(srcPath)) return null;
  const buf = fs5.readFileSync(srcPath);
  let midiBuf;
  if (src.midiFileName) {
    const mp = resolveMusicPath(src.midiFileName);
    if (fs5.existsSync(mp)) midiBuf = fs5.readFileSync(mp);
  }
  return saveAudioToVault({
    buffer: buf,
    midiBuffer: midiBuf,
    title: `${src.title} (Copy)`,
    format: src.format,
    durationSec: src.durationSec,
    genre: src.genre,
    mood: src.mood,
    bpm: src.bpm,
    musicalKey: src.musicalKey,
    engineLabel: src.engineLabel,
    sourceType: src.sourceType,
    folderId: src.folderId,
    lyrics: src.lyrics,
    notes: src.notes,
    compositionSpec: src.compositionSpec,
    beatPattern: src.beatPattern,
    parentTrackId: src.id,
    historyNote: `Duplicated from "${src.title}"`
  });
}
function deleteMusicTrack(id) {
  if (!isValidMusicId(id)) return false;
  const idx = readMusicIndex();
  const target = idx.tracks.find((t) => t.id === id);
  if (!target) return false;
  idx.tracks = idx.tracks.filter((t) => t.id !== id);
  writeMusicIndex(idx);
  if (target.storedFileName) {
    try {
      const p = resolveMusicPath(target.storedFileName);
      if (fs5.existsSync(p)) fs5.unlinkSync(p);
    } catch {
    }
  }
  if (target.midiFileName) {
    try {
      const mp = resolveMusicPath(target.midiFileName);
      if (fs5.existsSync(mp)) fs5.unlinkSync(mp);
    } catch {
    }
  }
  return true;
}
function decodeWavBufferToStereo(buf) {
  if (!buf || buf.length < 44) return null;
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") {
    return null;
  }
  let offset = 12;
  let audioFormat = 1;
  let numChannels = 1;
  let sampleRate = 44100;
  let bitsPerSample = 16;
  let dataStart = -1;
  let dataSize = 0;
  while (offset + 8 <= buf.length) {
    const chunkId = buf.toString("ascii", offset, offset + 4);
    const chunkSize = buf.readUInt32LE(offset + 4);
    const chunkDataStart = offset + 8;
    if (chunkId === "fmt " && chunkSize >= 16 && chunkDataStart + 16 <= buf.length) {
      audioFormat = buf.readUInt16LE(chunkDataStart);
      numChannels = Math.max(1, buf.readUInt16LE(chunkDataStart + 2));
      sampleRate = Math.max(8e3, buf.readUInt32LE(chunkDataStart + 4));
      bitsPerSample = buf.readUInt16LE(chunkDataStart + 14) || 16;
    } else if (chunkId === "data") {
      dataStart = chunkDataStart;
      dataSize = Math.min(chunkSize, buf.length - chunkDataStart);
      break;
    }
    offset = chunkDataStart + chunkSize + chunkSize % 2;
  }
  if (dataStart < 0 || dataSize <= 0) return null;
  const bytesPerSample = Math.max(1, bitsPerSample >> 3);
  const frameSize = bytesPerSample * numChannels;
  const numFrames = Math.floor(dataSize / frameSize);
  if (numFrames <= 0) return null;
  const left = new Float32Array(numFrames);
  const right = new Float32Array(numFrames);
  for (let i = 0; i < numFrames; i++) {
    const base = dataStart + i * frameSize;
    const readSample = (ch) => {
      const pos = base + ch * bytesPerSample;
      if (pos + bytesPerSample > buf.length) return 0;
      if (audioFormat === 3 && bitsPerSample === 32) {
        return Math.max(-1, Math.min(1, buf.readFloatLE(pos)));
      }
      if (bitsPerSample === 16) return buf.readInt16LE(pos) / 32768;
      if (bitsPerSample === 24) {
        const b0 = buf[pos];
        const b1 = buf[pos + 1];
        const b2 = buf[pos + 2];
        const v = b2 << 16 | b1 << 8 | b0;
        const signed = v & 8388608 ? v | ~16777215 : v;
        return signed / 8388608;
      }
      if (bitsPerSample === 8) return (buf[pos] - 128) / 128;
      return 0;
    };
    const l = readSample(0);
    const r = numChannels > 1 ? readSample(1) : l;
    left[i] = l;
    right[i] = r;
  }
  return {
    left,
    right,
    sampleRate,
    durationSec: Math.round(numFrames / sampleRate * 10) / 10
  };
}
function resampleStereo(left, right, srcRate, dstRate) {
  if (srcRate === dstRate || left.length < 2) return { left, right };
  const ratio = srcRate / dstRate;
  const outLen = Math.max(1, Math.floor(left.length / ratio));
  const outL = new Float32Array(outLen);
  const outR = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const next = Math.min(left.length - 1, idx + 1);
    outL[i] = left[idx] * (1 - frac) + left[next] * frac;
    outR[i] = right[idx] * (1 - frac) + right[next] * frac;
  }
  return { left: outL, right: outR };
}
function estimateWavDurationSec(filePath) {
  try {
    const buf = fs5.readFileSync(filePath);
    const decoded = decodeWavBufferToStereo(buf);
    if (decoded) return decoded.durationSec;
    return Math.max(1, Math.round(buf.length / 32e3 * 10) / 10);
  } catch {
    return 0;
  }
}
async function runFfmpeg(args) {
  if (!FFMPEG_BIN) {
    throw new Error("FFmpeg is not installed on this server.");
  }
  await execFileAsync(FFMPEG_BIN, ["-y", "-hide_banner", "-loglevel", "error", ...args], {
    timeout: 75e3,
    maxBuffer: 10 * 1024 * 1024
  });
}
async function probeAudioDuration(filePath) {
  if (FFPROBE_BIN) {
    try {
      const { stdout } = await execFileAsync(
        FFPROBE_BIN,
        [
          "-v",
          "error",
          "-show_entries",
          "format=duration",
          "-of",
          "default=noprint_wrappers=1:nokey=1",
          filePath
        ],
        { timeout: 15e3 }
      );
      const val = Number.parseFloat(stdout.trim());
      if (Number.isFinite(val) && val > 0) return Math.round(val * 10) / 10;
    } catch {
    }
  }
  return estimateWavDurationSec(filePath);
}
async function convertAudioBuffer(params) {
  if (!isFfmpegAvailable()) {
    const raw = fs5.readFileSync(params.inputPath);
    const decoded = decodeWavBufferToStereo(raw);
    if (decoded) {
      const sr2 = params.sampleRate || decoded.sampleRate;
      const resampled = resampleStereo(decoded.left, decoded.right, decoded.sampleRate, sr2);
      const wav = encodeStereoWav(resampled.left, resampled.right, sr2);
      return { buffer: wav, durationSec: decoded.durationSec, actualFormat: "wav" };
    }
    const ext = path6.extname(params.inputPath).replace(".", "").toLowerCase();
    const detectedFmt = ext === "mp3" || ext === "wav" || ext === "flac" || ext === "ogg" || ext === "m4a" ? ext : "wav";
    return {
      buffer: raw,
      durationSec: estimateWavDurationSec(params.inputPath),
      actualFormat: detectedFmt
    };
  }
  const tmpOut = resolveMusicPath(`tmp_conv_${crypto8.randomBytes(6).toString("hex")}.${params.targetFormat}`);
  const sr = [22050, 44100, 48e3].includes(Number(params.sampleRate)) ? Number(params.sampleRate) : 44100;
  const br = [128, 192, 256, 320].includes(Number(params.bitrateKbps)) ? Number(params.bitrateKbps) : 256;
  try {
    const args = ["-i", params.inputPath, "-ar", String(sr), "-ac", "2"];
    if (params.targetFormat === "mp3") {
      args.push("-c:a", "libmp3lame", "-b:a", `${br}k`);
    } else if (params.targetFormat === "wav") {
      args.push("-c:a", "pcm_s16le");
    } else if (params.targetFormat === "flac") {
      args.push("-c:a", "flac");
    } else if (params.targetFormat === "ogg") {
      args.push("-c:a", "libvorbis", "-b:a", `${br}k`);
    } else if (params.targetFormat === "m4a") {
      args.push("-c:a", "aac", "-b:a", `${br}k`);
    }
    args.push(tmpOut);
    await runFfmpeg(args);
    const durationSec = await probeAudioDuration(tmpOut);
    const buffer = fs5.readFileSync(tmpOut);
    return { buffer, durationSec, actualFormat: params.targetFormat };
  } finally {
    if (fs5.existsSync(tmpOut)) fs5.unlinkSync(tmpOut);
  }
}
async function renderVisualizerMp4(params) {
  const tmpOut = resolveMusicPath(`tmp_vis_${crypto8.randomBytes(6).toString("hex")}.mp4`);
  try {
    const style = params.style || "waveform";
    const filter = style === "spectrum" ? "[0:a]showfreqs=s=1280x720:mode=bar:fscale=log:ascale=cbrt:colors=0x1D4ED8|0x06B6D4,format=yuv420p[v]" : style === "circular" ? "[0:a]avectorscope=s=1280x720:mode=polar:draw=line:rc=30:gc=180:bc=240:rf=15:gf=40:bf=80,format=yuv420p[v]" : "[0:a]showwaves=s=1280x720:mode=cline:rate=30:colors=0x1D4ED8|0x06B6D4,format=yuv420p[v]";
    await runFfmpeg([
      "-i",
      params.inputPath,
      "-filter_complex",
      filter,
      "-map",
      "[v]",
      "-map",
      "0:a",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-shortest",
      tmpOut
    ]);
    const durationSec = await probeAudioDuration(tmpOut);
    const buffer = fs5.readFileSync(tmpOut);
    return { buffer, durationSec };
  } finally {
    if (fs5.existsSync(tmpOut)) fs5.unlinkSync(tmpOut);
  }
}
async function processMasteringChain(inputPath, options) {
  const fmt = options.outputFormat === "wav" ? "wav" : "mp3";
  const tmpOut = resolveMusicPath(`tmp_master_${crypto8.randomBytes(6).toString("hex")}.${fmt}`);
  const profileDefaults = {
    streaming: { lufs: -14, tp: -1, bass: 1.2, mid: 0.4, treble: 1.4, width: 1.15, compRatio: 2.5 },
    podcast: { lufs: -16, tp: -1.5, bass: -1.5, mid: 2.8, treble: 1.2, width: 1, compRatio: 3.5 },
    cinematic: { lufs: -18, tp: -1, bass: 2.2, mid: 0, treble: 1.6, width: 1.35, compRatio: 1.8 },
    studio: { lufs: -12, tp: -0.8, bass: 0.8, mid: 0.6, treble: 1, width: 1.1, compRatio: 2.2 },
    radio: { lufs: -10, tp: -0.5, bass: 2, mid: 1.5, treble: 2.2, width: 1.2, compRatio: 4 },
    social: { lufs: -11, tp: -0.8, bass: 2.6, mid: 1, treble: 1.8, width: 1.25, compRatio: 3.2 }
  };
  const preset = profileDefaults[options.profile] || profileDefaults.streaming;
  const bassDb = Math.max(-8, Math.min(8, Number(options.bassDb ?? preset.bass)));
  const midDb = Math.max(-8, Math.min(8, Number(options.midDb ?? preset.mid)));
  const trebleDb = Math.max(-8, Math.min(8, Number(options.trebleDb ?? preset.treble)));
  const width = Math.max(0.5, Math.min(2, Number(options.stereoWidth ?? preset.width)));
  const compAmt = Math.max(0, Math.min(1, Number(options.compression ?? 0.45)));
  const revAmt = Math.max(0, Math.min(1, Number(options.reverb ?? 0.15)));
  const delAmt = Math.max(0, Math.min(1, Number(options.delay ?? 0)));
  const chainSummary = `Applied ${options.profile} mastering (${preset.lufs} LUFS loudness normalization, 3-band EQ [Bass ${bassDb >= 0 ? "+" : ""}${bassDb.toFixed(1)}dB, Mid ${midDb >= 0 ? "+" : ""}${midDb.toFixed(1)}dB, Treble ${trebleDb >= 0 ? "+" : ""}${trebleDb.toFixed(1)}dB], dynamics compression, stereo width ${width.toFixed(2)}x${options.noiseReduction ? ", noise reduction" : ""}${options.vocalEnhance ? ", vocal presence boost" : ""}).`;
  if (!isFfmpegAvailable()) {
    const raw = fs5.readFileSync(inputPath);
    const decoded = decodeWavBufferToStereo(raw);
    if (!decoded) {
      const detectedFmt = detectAudioFormatFromPath(inputPath);
      return {
        buffer: raw,
        durationSec: estimateWavDurationSec(inputPath),
        chainSummary,
        actualFormat: detectedFmt === "mp3" ? "mp3" : "wav"
      };
    }
    const { left, right, sampleRate } = decoded;
    const bassGain = Math.pow(10, bassDb / 20);
    const trebleGain = Math.pow(10, (trebleDb + (options.vocalEnhance ? 1.5 : 0)) / 20);
    let lpL = 0;
    let lpR = 0;
    const alpha = 0.08;
    const drive = 1 + compAmt * 1.1;
    for (let i = 0; i < left.length; i++) {
      lpL = lpL + alpha * (left[i] - lpL);
      lpR = lpR + alpha * (right[i] - lpR);
      const hiL = left[i] - lpL;
      const hiR = right[i] - lpR;
      let sL = lpL * bassGain + hiL * trebleGain;
      let sR = lpR * bassGain + hiR * trebleGain;
      const mid = (sL + sR) * 0.5;
      const side = (sL - sR) * 0.5 * width;
      sL = Math.tanh((mid + side) * drive);
      sR = Math.tanh((mid - side) * drive);
      left[i] = sL;
      right[i] = sR;
    }
    if (revAmt > 0.05 || delAmt > 0.05) {
      applySimpleStereoReverb(left, right, Math.min(0.65, revAmt * 0.5 + delAmt * 0.35), sampleRate);
    }
    const wav = encodeStereoWav(left, right, sampleRate);
    return { buffer: wav, durationSec: decoded.durationSec, chainSummary, actualFormat: "wav" };
  }
  const filters = ["highpass=f=32"];
  if (options.noiseReduction) {
    filters.push("afftdn=nf=-25");
  }
  if (Math.abs(bassDb) > 0.1) filters.push(`equalizer=f=90:t=q:w=1.1:g=${bassDb.toFixed(1)}`);
  if (Math.abs(midDb) > 0.1) filters.push(`equalizer=f=1200:t=q:w=1.2:g=${midDb.toFixed(1)}`);
  if (Math.abs(trebleDb) > 0.1) filters.push(`equalizer=f=7500:t=q:w=1.1:g=${trebleDb.toFixed(1)}`);
  if (options.vocalEnhance) {
    filters.push("equalizer=f=3100:t=q:w=1.4:g=2.8");
  }
  if (compAmt > 0.05) {
    const ratio = (1.4 + compAmt * preset.compRatio).toFixed(2);
    filters.push(`acompressor=threshold=-18dB:ratio=${ratio}:attack=12:release=140:makeup=2`);
  }
  if (revAmt > 0.05) {
    const decay = (0.15 + revAmt * 0.42).toFixed(2);
    filters.push(`aecho=0.8:0.85:45|90:${decay}|${(Number(decay) * 0.7).toFixed(2)}`);
  }
  if (delAmt > 0.05) {
    const decay = (0.15 + delAmt * 0.45).toFixed(2);
    filters.push(`aecho=0.85:0.88:260:${decay}`);
  }
  if (Math.abs(width - 1) > 0.03) {
    filters.push(`stereotools=mlev=1:slev=${width.toFixed(2)}`);
  }
  if (options.limiter !== false) {
    filters.push("alimiter=limit=0.95:attack=5:release=50");
  }
  filters.push(`loudnorm=I=${preset.lufs}:TP=${preset.tp}:LRA=9`);
  try {
    const args = [
      "-i",
      inputPath,
      "-af",
      filters.join(","),
      "-ar",
      "44100",
      "-ac",
      "2",
      ...fmt === "mp3" ? ["-c:a", "libmp3lame", "-b:a", "256k"] : ["-c:a", "pcm_s16le"],
      tmpOut
    ];
    await runFfmpeg(args);
    const durationSec = await probeAudioDuration(tmpOut);
    const buffer = fs5.readFileSync(tmpOut);
    return { buffer, durationSec, chainSummary, actualFormat: fmt };
  } finally {
    if (fs5.existsSync(tmpOut)) fs5.unlinkSync(tmpOut);
  }
}
async function processAudioEdit(inputPath, ops) {
  const fmt = ops.outputFormat || "mp3";
  const tmpOut = resolveMusicPath(`tmp_edit_${crypto8.randomBytes(6).toString("hex")}.${fmt}`);
  const origDur = await probeAudioDuration(inputPath) || 10;
  const startSec = Math.max(0, Number(ops.trimStartSec) || 0);
  const endSec = ops.trimEndSec && Number(ops.trimEndSec) > startSec ? Math.min(origDur, Number(ops.trimEndSec)) : origDur;
  const filters = [];
  const applied = [];
  if (ops.removeSilence) {
    filters.push("silenceremove=start_periods=1:start_threshold=-45dB:stop_periods=-1:stop_duration=0.6:stop_threshold=-45dB");
    applied.push("silence removal");
  }
  if (ops.reverse) {
    filters.push("areverse");
    applied.push("reverse audio");
  }
  const semi = Math.max(-12, Math.min(12, Number(ops.pitchSemitones) || 0));
  const speed = Math.max(0.5, Math.min(2, Number(ops.speed) || 1));
  if (semi !== 0) {
    const pitchRatio = Math.pow(2, semi / 12);
    const invTempo = Math.max(0.5, Math.min(2, 1 / pitchRatio));
    filters.push(`asetrate=44100*${pitchRatio.toFixed(5)}`, "aresample=44100", `atempo=${invTempo.toFixed(4)}`);
    applied.push(`pitch ${semi > 0 ? "+" : ""}${semi} st`);
  }
  if (Math.abs(speed - 1) > 0.01) {
    filters.push(`atempo=${speed.toFixed(3)}`);
    applied.push(`speed ${speed.toFixed(2)}x`);
  }
  const volDb = Math.max(-24, Math.min(12, Number(ops.volumeDb) || 0));
  if (Math.abs(volDb) > 0.1) {
    filters.push(`volume=${volDb.toFixed(1)}dB`);
    applied.push(`gain ${volDb > 0 ? "+" : ""}${volDb.toFixed(1)}dB`);
  }
  const effectiveDur = Math.max(0.5, (endSec - startSec) / speed);
  const fadeIn = Math.max(0, Math.min(effectiveDur / 2, Number(ops.fadeInSec) || 0));
  const fadeOut = Math.max(0, Math.min(effectiveDur / 2, Number(ops.fadeOutSec) || 0));
  if (fadeIn > 0.05) {
    filters.push(`afade=t=in:st=0:d=${fadeIn.toFixed(2)}`);
    applied.push(`fade-in ${fadeIn}s`);
  }
  if (fadeOut > 0.05) {
    const st = Math.max(0, effectiveDur - fadeOut);
    filters.push(`afade=t=out:st=${st.toFixed(2)}:d=${fadeOut.toFixed(2)}`);
    applied.push(`fade-out ${fadeOut}s`);
  }
  const loops = Math.max(1, Math.min(4, Math.round(Number(ops.loopCount) || 1)));
  if (loops > 1) {
    filters.push(`aloop=loop=${loops - 1}:size=2e+09`);
    applied.push(`looped ${loops}x`);
  }
  const summary = applied.length > 0 ? `Processed track (${startSec.toFixed(1)}s\u2013${endSec.toFixed(1)}s) with ${applied.join(", ")}.` : `Trimmed/exported track (${startSec.toFixed(1)}s\u2013${endSec.toFixed(1)}s).`;
  if (!isFfmpegAvailable()) {
    const raw = fs5.readFileSync(inputPath);
    const decoded = decodeWavBufferToStereo(raw);
    if (!decoded) {
      return { buffer: raw, durationSec: origDur, summary, actualFormat: detectAudioFormatFromPath(inputPath) };
    }
    const sr = decoded.sampleRate;
    const i0 = Math.max(0, Math.min(decoded.left.length - 1, Math.floor(startSec * sr)));
    const i1 = Math.max(i0 + 1, Math.min(decoded.left.length, Math.floor(endSec * sr)));
    let curL = decoded.left.slice(i0, i1);
    let curR = decoded.right.slice(i0, i1);
    if (ops.reverse) {
      curL.reverse();
      curR.reverse();
    }
    const rateFactor = speed * Math.pow(2, semi / 12);
    if (Math.abs(rateFactor - 1) > 0.01) {
      const nextLen = Math.max(1, Math.floor(curL.length / rateFactor));
      const nextL = new Float32Array(nextLen);
      const nextR = new Float32Array(nextLen);
      for (let i = 0; i < nextLen; i++) {
        const idx = Math.min(curL.length - 1, Math.floor(i * rateFactor));
        nextL[i] = curL[idx];
        nextR[i] = curR[idx];
      }
      curL = nextL;
      curR = nextR;
    }
    const gain = Math.pow(10, volDb / 20);
    const fadeInSamples = Math.floor(fadeIn * sr);
    const fadeOutSamples = Math.floor(fadeOut * sr);
    for (let i = 0; i < curL.length; i++) {
      let g = gain;
      if (fadeInSamples > 0 && i < fadeInSamples) g *= i / fadeInSamples;
      if (fadeOutSamples > 0 && i >= curL.length - fadeOutSamples) {
        g *= (curL.length - i) / fadeOutSamples;
      }
      curL[i] *= g;
      curR[i] *= g;
    }
    if (loops > 1) {
      const loopedL = new Float32Array(curL.length * loops);
      const loopedR = new Float32Array(curR.length * loops);
      for (let l = 0; l < loops; l++) {
        loopedL.set(curL, l * curL.length);
        loopedR.set(curR, l * curR.length);
      }
      curL = loopedL;
      curR = loopedR;
    }
    const wav = encodeStereoWav(curL, curR, sr);
    return {
      buffer: wav,
      durationSec: Math.round(curL.length / sr * 10) / 10,
      summary,
      actualFormat: "wav"
    };
  }
  try {
    const args = [];
    if (startSec > 0.05) args.push("-ss", startSec.toFixed(2));
    if (endSec < origDur - 0.05) args.push("-to", endSec.toFixed(2));
    args.push("-i", inputPath);
    if (filters.length > 0) {
      args.push("-af", filters.join(","));
    }
    args.push("-ar", "44100", "-ac", "2");
    if (fmt === "mp3") args.push("-c:a", "libmp3lame", "-b:a", "256k");
    else if (fmt === "wav") args.push("-c:a", "pcm_s16le");
    else if (fmt === "flac") args.push("-c:a", "flac");
    else args.push("-c:a", "libvorbis", "-b:a", "224k");
    args.push(tmpOut);
    await runFfmpeg(args);
    const durationSec = await probeAudioDuration(tmpOut);
    const buffer = fs5.readFileSync(tmpOut);
    return { buffer, durationSec, summary, actualFormat: fmt };
  } finally {
    if (fs5.existsSync(tmpOut)) fs5.unlinkSync(tmpOut);
  }
}
async function mixMultitrackAudio(tracks, mode, outputFormat = "mp3") {
  if (!isFfmpegAvailable()) {
    const sr = 22050;
    const decodedList = tracks.map((t) => {
      const dec = decodeWavBufferToStereo(fs5.readFileSync(t.filePath));
      if (!dec) return null;
      const res = resampleStereo(dec.left, dec.right, dec.sampleRate, sr);
      const start = Math.max(0, Math.floor((t.trimStartSec || 0) * sr));
      const end = t.trimEndSec && t.trimEndSec > (t.trimStartSec || 0) ? Math.min(res.left.length, Math.floor(t.trimEndSec * sr)) : res.left.length;
      return {
        left: res.left.slice(start, end),
        right: res.right.slice(start, end),
        vol: Math.max(0, Math.min(2, t.volume)),
        offsetSamples: Math.max(0, Math.floor((t.offsetSec || 0) * sr))
      };
    }).filter((x) => Boolean(x));
    if (decodedList.length === 0) {
      const raw = fs5.readFileSync(tracks[0].filePath);
      return {
        buffer: raw,
        durationSec: estimateWavDurationSec(tracks[0].filePath),
        actualFormat: detectAudioFormatFromPath(tracks[0].filePath)
      };
    }
    let totalLen = 0;
    if (mode === "concat") {
      totalLen = decodedList.reduce((acc, item) => acc + item.left.length, 0);
    } else {
      totalLen = decodedList.reduce(
        (max, item) => Math.max(max, item.offsetSamples + item.left.length),
        0
      );
    }
    const outL = new Float32Array(Math.max(1, totalLen));
    const outR = new Float32Array(Math.max(1, totalLen));
    let cursor = 0;
    for (const item of decodedList) {
      const start = mode === "concat" ? cursor : item.offsetSamples;
      for (let i = 0; i < item.left.length && start + i < outL.length; i++) {
        outL[start + i] += item.left[i] * item.vol;
        outR[start + i] += item.right[i] * item.vol;
      }
      cursor += item.left.length;
    }
    const wav = encodeStereoWav(outL, outR, sr);
    return {
      buffer: wav,
      durationSec: Math.round(outL.length / sr * 10) / 10,
      actualFormat: "wav"
    };
  }
  const tmpOut = resolveMusicPath(`tmp_mix_${crypto8.randomBytes(6).toString("hex")}.${outputFormat}`);
  try {
    const args = [];
    for (const t of tracks) {
      args.push("-i", t.filePath);
    }
    const filterParts = [];
    const labels = [];
    tracks.forEach((t, idx) => {
      const chain = [];
      if (t.trimStartSec && t.trimStartSec > 0 || t.trimEndSec && t.trimEndSec > 0) {
        const start = Math.max(0, t.trimStartSec || 0);
        const endPart = t.trimEndSec && t.trimEndSec > start ? `:end=${t.trimEndSec.toFixed(2)}` : "";
        chain.push(`atrim=start=${start.toFixed(2)}${endPart}`, "asetpts=PTS-STARTPTS");
      }
      chain.push(`volume=${Math.max(0, Math.min(2, t.volume)).toFixed(2)}`);
      if (mode === "mix" && t.offsetSec > 0.05) {
        const ms = Math.round(t.offsetSec * 1e3);
        chain.push(`adelay=${ms}|${ms}`);
      }
      chain.push("aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo");
      filterParts.push(`[${idx}:a]${chain.join(",")}[a${idx}]`);
      labels.push(`[a${idx}]`);
    });
    if (mode === "concat") {
      filterParts.push(`${labels.join("")}concat=n=${tracks.length}:v=0:a=1[outa]`);
    } else {
      filterParts.push(
        `${labels.join("")}amix=inputs=${tracks.length}:duration=longest:dropout_transition=2:normalize=0,alimiter=limit=0.95[outa]`
      );
    }
    args.push("-filter_complex", filterParts.join(";"), "-map", "[outa]", "-ar", "44100", "-ac", "2");
    if (outputFormat === "mp3") args.push("-c:a", "libmp3lame", "-b:a", "256k");
    else if (outputFormat === "wav") args.push("-c:a", "pcm_s16le");
    else if (outputFormat === "flac") args.push("-c:a", "flac");
    else args.push("-c:a", "libvorbis", "-b:a", "224k");
    args.push(tmpOut);
    await runFfmpeg(args);
    const durationSec = await probeAudioDuration(tmpOut);
    const buffer = fs5.readFileSync(tmpOut);
    return { buffer, durationSec, actualFormat: outputFormat };
  } finally {
    if (fs5.existsSync(tmpOut)) fs5.unlinkSync(tmpOut);
  }
}
async function processVocalTrack(params) {
  if (!isFfmpegAvailable()) {
    const decoded = decodeWavBufferToStereo(params.vocalWavBuffer);
    if (!decoded) {
      return {
        buffer: params.vocalWavBuffer,
        durationSec: Math.max(1, Math.round(params.vocalWavBuffer.length / 48e3 * 10) / 10),
        actualFormat: "wav"
      };
    }
    const sr = 22050;
    const res = resampleStereo(decoded.left, decoded.right, decoded.sampleRate, sr);
    let left = res.left;
    let right = res.right;
    const rev = Math.max(0, Math.min(1, Number(params.reverb ?? 0.3)));
    if (rev > 0.05 || params.addHarmony || params.addBackgroundLayer) {
      applySimpleStereoReverb(left, right, Math.min(0.6, rev * 0.45 + (params.addHarmony ? 0.15 : 0)), sr);
    }
    if (params.backingTrackPath && fs5.existsSync(params.backingTrackPath)) {
      const backDec = decodeWavBufferToStereo(fs5.readFileSync(params.backingTrackPath));
      if (backDec) {
        const backRes = resampleStereo(backDec.left, backDec.right, backDec.sampleRate, sr);
        const backVol = Math.max(0.15, Math.min(1, Number(params.backingVolume ?? 0.42)));
        const maxLen = Math.max(left.length, backRes.left.length);
        const mixL = new Float32Array(maxLen);
        const mixR = new Float32Array(maxLen);
        for (let i = 0; i < left.length; i++) {
          mixL[i] += left[i] * 1.05;
          mixR[i] += right[i] * 1.05;
        }
        for (let i = 0; i < backRes.left.length; i++) {
          mixL[i] += backRes.left[i] * backVol;
          mixR[i] += backRes.right[i] * backVol;
        }
        left = mixL;
        right = mixR;
      }
    }
    const wav = encodeStereoWav(left, right, sr);
    return {
      buffer: wav,
      durationSec: Math.round(left.length / sr * 10) / 10,
      actualFormat: "wav"
    };
  }
  const tmpIn = resolveMusicPath(`tmp_vin_${crypto8.randomBytes(6).toString("hex")}.wav`);
  const tmpProc = resolveMusicPath(`tmp_vproc_${crypto8.randomBytes(6).toString("hex")}.mp3`);
  const tmpMixed = resolveMusicPath(`tmp_vmix_${crypto8.randomBytes(6).toString("hex")}.mp3`);
  fs5.writeFileSync(tmpIn, params.vocalWavBuffer);
  try {
    const filters = ["highpass=f=85"];
    const semi = Math.max(-8, Math.min(8, Number(params.pitchSemitones) || 0));
    if (semi !== 0) {
      const ratio = Math.pow(2, semi / 12);
      const inv = Math.max(0.5, Math.min(2, 1 / ratio));
      filters.push(`asetrate=44100*${ratio.toFixed(5)}`, "aresample=44100", `atempo=${inv.toFixed(4)}`);
    }
    if (params.eqTone === "warm") {
      filters.push("equalizer=f=220:t=q:w=1.2:g=2.5", "equalizer=f=5500:t=q:w=1.2:g=-1.2");
    } else if (params.eqTone === "bright") {
      filters.push("equalizer=f=3200:t=q:w=1.2:g=3.0", "equalizer=f=8000:t=q:w=1.0:g=2.4");
    } else if (params.eqTone === "cinematic") {
      filters.push("equalizer=f=180:t=q:w=1.1:g=2.0", "equalizer=f=4000:t=q:w=1.2:g=2.2");
    } else {
      filters.push("equalizer=f=2800:t=q:w=1.3:g=2.2");
    }
    filters.push("acompressor=threshold=-20dB:ratio=3:attack=8:release=110:makeup=3");
    if (params.addHarmony || params.addBackgroundLayer) {
      filters.push("aecho=0.85:0.85:28|56:0.35|0.25");
    }
    const rev = Math.max(0, Math.min(1, Number(params.reverb ?? 0.3)));
    if (rev > 0.05) {
      const d = (0.18 + rev * 0.45).toFixed(2);
      filters.push(`aecho=0.82:0.86:75|150:${d}|${(Number(d) * 0.65).toFixed(2)}`);
    }
    filters.push("loudnorm=I=-14:TP=-1:LRA=8");
    await runFfmpeg([
      "-i",
      tmpIn,
      "-af",
      filters.join(","),
      "-ar",
      "44100",
      "-ac",
      "2",
      "-c:a",
      "libmp3lame",
      "-b:a",
      "256k",
      tmpProc
    ]);
    if (params.backingTrackPath && fs5.existsSync(params.backingTrackPath)) {
      const backVol = Math.max(0.15, Math.min(1, Number(params.backingVolume ?? 0.42)));
      await runFfmpeg([
        "-i",
        tmpProc,
        "-i",
        params.backingTrackPath,
        "-filter_complex",
        `[0:a]volume=1.05[v];[1:a]volume=${backVol.toFixed(2)}[b];[v][b]amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.95[out]`,
        "-map",
        "[out]",
        "-ar",
        "44100",
        "-ac",
        "2",
        "-c:a",
        "libmp3lame",
        "-b:a",
        "256k",
        tmpMixed
      ]);
      const durationSec2 = await probeAudioDuration(tmpMixed);
      return { buffer: fs5.readFileSync(tmpMixed), durationSec: durationSec2, actualFormat: "mp3" };
    }
    const durationSec = await probeAudioDuration(tmpProc);
    return { buffer: fs5.readFileSync(tmpProc), durationSec, actualFormat: "mp3" };
  } finally {
    for (const p of [tmpIn, tmpProc, tmpMixed]) {
      if (fs5.existsSync(p)) fs5.unlinkSync(p);
    }
  }
}
async function processRemixTransform(params) {
  const tempo = Math.max(0.65, Math.min(1.5, Number(params.tempoFactor) || 1));
  const semi = Math.max(-7, Math.min(7, Number(params.pitchSemitones) || 0));
  const label = params.mode === "instrumental" ? "Center-channel vocal attenuation (instrumental stem approximation)" : params.mode === "vocal_isolate" ? "Center-band vocal frequency isolation" : params.mode === "genre_layer" ? `Layered newly composed accompaniment over your original track (tempo ${tempo.toFixed(2)}x, pitch ${semi >= 0 ? "+" : ""}${semi} st).` : `Tempo (${tempo.toFixed(2)}x) and pitch (${semi >= 0 ? "+" : ""}${semi} st) remix`;
  if (!isFfmpegAvailable()) {
    const raw = fs5.readFileSync(params.inputPath);
    const decoded = decodeWavBufferToStereo(raw);
    if (!decoded) {
      const detectedFmt = detectAudioFormatFromPath(params.inputPath);
      return {
        buffer: raw,
        durationSec: estimateWavDurationSec(params.inputPath),
        summary: label,
        actualFormat: detectedFmt === "mp3" ? "mp3" : "wav"
      };
    }
    const sr = 22050;
    const res = resampleStereo(decoded.left, decoded.right, decoded.sampleRate, sr);
    let left = res.left;
    let right = res.right;
    if (params.mode === "instrumental") {
      for (let i = 0; i < left.length; i++) {
        const l = left[i];
        const r = right[i];
        left[i] = l - 0.85 * r;
        right[i] = r - 0.85 * l;
      }
    } else if (params.mode === "vocal_isolate") {
      for (let i = 0; i < left.length; i++) {
        const mid = 0.5 * (left[i] + right[i]);
        left[i] = mid;
        right[i] = mid;
      }
    }
    const rate = tempo * Math.pow(2, semi / 12);
    if (Math.abs(rate - 1) > 0.01) {
      const nextLen = Math.max(1, Math.floor(left.length / rate));
      const nL = new Float32Array(nextLen);
      const nR = new Float32Array(nextLen);
      for (let i = 0; i < nextLen; i++) {
        const idx = Math.min(left.length - 1, Math.floor(i * rate));
        nL[i] = left[idx];
        nR[i] = right[idx];
      }
      left = nL;
      right = nR;
    }
    if (params.mode === "genre_layer" && params.layerWavBuffer) {
      const layDec = decodeWavBufferToStereo(params.layerWavBuffer);
      if (layDec) {
        const layRes = resampleStereo(layDec.left, layDec.right, layDec.sampleRate, sr);
        for (let i = 0; i < left.length; i++) {
          const li = i % layRes.left.length;
          left[i] = left[i] * 0.78 + layRes.left[li] * 0.62;
          right[i] = right[i] * 0.78 + layRes.right[li] * 0.62;
        }
      }
    }
    const wav = encodeStereoWav(left, right, sr);
    return {
      buffer: wav,
      durationSec: Math.round(left.length / sr * 10) / 10,
      summary: label,
      actualFormat: "wav"
    };
  }
  const tmpOut = resolveMusicPath(`tmp_rmx_${crypto8.randomBytes(6).toString("hex")}.mp3`);
  const tmpLayer = resolveMusicPath(`tmp_rmxlayer_${crypto8.randomBytes(6).toString("hex")}.wav`);
  try {
    const chain = [];
    if (params.mode === "instrumental") {
      chain.push("pan=stereo|c0=c0-0.85*c1|c1=c1-0.85*c0", "equalizer=f=100:t=q:w=1.2:g=4.0");
    } else if (params.mode === "vocal_isolate") {
      chain.push("pan=stereo|c0=0.5*c0+0.5*c1|c1=0.5*c0+0.5*c1", "highpass=f=220", "lowpass=f=4400", "equalizer=f=2400:t=q:w=1.3:g=3.5");
    }
    if (semi !== 0) {
      const ratio = Math.pow(2, semi / 12);
      const inv = Math.max(0.5, Math.min(2, 1 / ratio));
      chain.push(`asetrate=44100*${ratio.toFixed(5)}`, "aresample=44100", `atempo=${inv.toFixed(4)}`);
    }
    if (Math.abs(tempo - 1) > 0.01) {
      chain.push(`atempo=${tempo.toFixed(3)}`);
    }
    if (params.mode === "genre_layer" && params.layerWavBuffer) {
      fs5.writeFileSync(tmpLayer, params.layerWavBuffer);
      const baseChain = chain.length > 0 ? chain.join(",") + "," : "";
      await runFfmpeg([
        "-i",
        params.inputPath,
        "-i",
        tmpLayer,
        "-filter_complex",
        `[0:a]${baseChain}volume=0.78[orig];[1:a]volume=0.62[lay];[orig][lay]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1[out]`,
        "-map",
        "[out]",
        "-ar",
        "44100",
        "-ac",
        "2",
        "-c:a",
        "libmp3lame",
        "-b:a",
        "256k",
        tmpOut
      ]);
      const durationSec2 = await probeAudioDuration(tmpOut);
      return {
        buffer: fs5.readFileSync(tmpOut),
        durationSec: durationSec2,
        summary: label,
        actualFormat: "mp3"
      };
    }
    chain.push("loudnorm=I=-14:TP=-1:LRA=9");
    await runFfmpeg([
      "-i",
      params.inputPath,
      "-af",
      chain.join(","),
      "-ar",
      "44100",
      "-ac",
      "2",
      "-c:a",
      "libmp3lame",
      "-b:a",
      "256k",
      tmpOut
    ]);
    const durationSec = await probeAudioDuration(tmpOut);
    return { buffer: fs5.readFileSync(tmpOut), durationSec, summary: label, actualFormat: "mp3" };
  } finally {
    for (const p of [tmpOut, tmpLayer]) {
      if (fs5.existsSync(p)) fs5.unlinkSync(p);
    }
  }
}
var NOTE_OFFSET = {
  C: 0,
  "C#": 1,
  DB: 1,
  D: 2,
  "D#": 3,
  EB: 3,
  E: 4,
  F: 5,
  "F#": 6,
  GB: 6,
  G: 7,
  "G#": 8,
  AB: 8,
  A: 9,
  "A#": 10,
  BB: 10,
  B: 11
};
function noteNameToMidi(note, fallback = 60) {
  const m = /^([A-Ga-g][#b]?)(-?\d)$/.exec(String(note || "").trim());
  if (!m) return fallback;
  const pc = NOTE_OFFSET[m[1].toUpperCase()];
  const oct = Number.parseInt(m[2], 10);
  if (pc === void 0 || Number.isNaN(oct)) return fallback;
  return Math.max(21, Math.min(108, (oct + 1) * 12 + pc));
}
function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}
var INSTRUMENT_MIDI_PROGRAM = {
  piano: 0,
  "acoustic guitar": 24,
  "electric guitar": 27,
  "bass guitar": 33,
  violin: 40,
  cello: 42,
  flute: 73,
  saxophone: 65,
  sitar: 104,
  tabla: 116,
  synthesizer: 81,
  synthesizers: 81,
  strings: 48,
  orchestral: 48
};
function buildMidiFromComposition(spec) {
  const midi = new Midi2();
  const bpm = Math.max(45, Math.min(220, Number(spec.bpm) || 110));
  midi.header.setTempo(bpm);
  const secPerBeat = 60 / bpm;
  const prog = INSTRUMENT_MIDI_PROGRAM[String(spec.instrument || "piano").toLowerCase()] ?? 0;
  const melodyTrack = midi.addTrack();
  melodyTrack.name = `${spec.instrument || "Lead"} Melody`;
  melodyTrack.instrument.number = prog;
  for (const n of spec.melodyNotes || []) {
    melodyTrack.addNote({
      midi: noteNameToMidi(n.pitch, 64),
      time: Math.max(0, Number(n.time) || 0) * secPerBeat,
      duration: Math.max(0.15, Number(n.duration) || 0.5) * secPerBeat,
      velocity: Math.max(0.2, Math.min(1, Number(n.velocity) || 0.78))
    });
  }
  if ((spec.chordNotes || []).length > 0) {
    const chordTrack = midi.addTrack();
    chordTrack.name = "Chords & Harmony";
    chordTrack.instrument.number = 0;
    for (const n of spec.chordNotes) {
      chordTrack.addNote({
        midi: noteNameToMidi(n.pitch, 60),
        time: Math.max(0, Number(n.time) || 0) * secPerBeat,
        duration: Math.max(0.25, Number(n.duration) || 2) * secPerBeat,
        velocity: Math.max(0.15, Math.min(0.85, Number(n.velocity) || 0.55))
      });
    }
  }
  if ((spec.bassNotes || []).length > 0) {
    const bassTrack = midi.addTrack();
    bassTrack.name = "Bass";
    bassTrack.instrument.number = 33;
    for (const n of spec.bassNotes) {
      bassTrack.addNote({
        midi: noteNameToMidi(n.pitch, 40),
        time: Math.max(0, Number(n.time) || 0) * secPerBeat,
        duration: Math.max(0.2, Number(n.duration) || 1) * secPerBeat,
        velocity: Math.max(0.25, Math.min(1, Number(n.velocity) || 0.75))
      });
    }
  }
  if (spec.drumSteps) {
    const drumTrack = midi.addTrack();
    drumTrack.name = "Drums";
    drumTrack.channel = 9;
    const totalBeats = Math.max(
      16,
      ...(spec.melodyNotes || []).map((n) => (Number(n.time) || 0) + (Number(n.duration) || 1))
    );
    const totalSteps = Math.ceil(totalBeats * 4);
    const stepDur = secPerBeat / 4;
    for (let s = 0; s < totalSteps; s++) {
      const m = s % 16;
      if (spec.drumSteps.kick?.includes(m)) {
        drumTrack.addNote({ midi: 36, time: s * stepDur, duration: stepDur, velocity: 0.9 });
      }
      if (spec.drumSteps.snare?.includes(m)) {
        drumTrack.addNote({ midi: 38, time: s * stepDur, duration: stepDur, velocity: 0.82 });
      }
      if (spec.drumSteps.hihat?.includes(m)) {
        drumTrack.addNote({ midi: 42, time: s * stepDur, duration: stepDur * 0.5, velocity: 0.55 });
      }
      if (spec.drumSteps.clap?.includes(m)) {
        drumTrack.addNote({ midi: 39, time: s * stepDur, duration: stepDur, velocity: 0.72 });
      }
    }
  }
  return Buffer.from(midi.toArray());
}
function buildMidiFromBeatPattern(pattern) {
  const midi = new Midi2();
  const bpm = Math.max(55, Math.min(200, Number(pattern.bpm) || 120));
  midi.header.setTempo(bpm);
  const stepSec = 60 / bpm / 4;
  const totalSteps = Math.max(16, pattern.steps || 16) * 2;
  const drumTrack = midi.addTrack();
  drumTrack.name = "Metis Beat Drums";
  drumTrack.channel = 9;
  const bassTrack = midi.addTrack();
  bassTrack.name = "808 Bassline";
  bassTrack.instrument.number = 38;
  for (let i = 0; i < totalSteps; i++) {
    const step = i % (pattern.steps || 16);
    const swingOffset = i % 2 === 1 ? (pattern.swing || 0) * stepSec * 0.5 : 0;
    const t = i * stepSec + swingOffset;
    if (pattern.tracks.kick?.includes(step)) {
      drumTrack.addNote({ midi: 36, time: t, duration: stepSec, velocity: 0.92 });
    }
    if (pattern.tracks.snare?.includes(step)) {
      drumTrack.addNote({ midi: 38, time: t, duration: stepSec, velocity: 0.85 });
    }
    if (pattern.tracks.clap?.includes(step)) {
      drumTrack.addNote({ midi: 39, time: t, duration: stepSec, velocity: 0.78 });
    }
    if (pattern.tracks.hihat?.includes(step)) {
      drumTrack.addNote({ midi: 42, time: t, duration: stepSec * 0.5, velocity: 0.58 });
    }
    if (pattern.tracks.openHat?.includes(step)) {
      drumTrack.addNote({ midi: 46, time: t, duration: stepSec * 1.4, velocity: 0.65 });
    }
    if (pattern.tracks.perc?.includes(step)) {
      drumTrack.addNote({ midi: 56, time: t, duration: stepSec * 0.6, velocity: 0.68 });
    }
    for (const b of pattern.tracks.bass808 || []) {
      if (b.step === step) {
        bassTrack.addNote({
          midi: Math.max(28, Math.min(55, b.midi || 36)),
          time: t,
          duration: stepSec * 2.5,
          velocity: Math.max(0.3, Math.min(1, b.velocity || 0.88))
        });
      }
    }
  }
  return Buffer.from(midi.toArray());
}
function encodeStereoWav(left, right, sampleRate = 44100) {
  const numFrames = left.length;
  const dataBytes = numFrames * 4;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataBytes, 40);
  let peak = 1e-3;
  for (let i = 0; i < numFrames; i++) {
    const al = Math.abs(left[i]);
    const ar = Math.abs(right[i]);
    if (al > peak) peak = al;
    if (ar > peak) peak = ar;
  }
  const scale = Math.min(1, 0.88 / peak);
  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    const sl = Math.tanh(left[i] * scale * 1.15);
    const sr = Math.tanh(right[i] * scale * 1.15);
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sl * 32767))), offset);
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sr * 32767))), offset + 2);
    offset += 4;
  }
  return buf;
}
function applySimpleStereoReverb(left, right, mix = 0.22, sampleRate = 44100) {
  if (mix <= 0.01) return;
  const delaysL = [Math.round(sampleRate * 0.037), Math.round(sampleRate * 0.071), Math.round(sampleRate * 0.113)];
  const delaysR = [Math.round(sampleRate * 0.043), Math.round(sampleRate * 0.079), Math.round(sampleRate * 0.127)];
  const gains = [0.42, 0.28, 0.18];
  for (let i = 0; i < left.length; i++) {
    let wetL = 0;
    let wetR = 0;
    for (let d = 0; d < 3; d++) {
      if (i >= delaysL[d]) wetL += left[i - delaysL[d]] * gains[d];
      if (i >= delaysR[d]) wetR += right[i - delaysR[d]] * gains[d];
    }
    left[i] = left[i] * (1 - mix * 0.35) + wetL * mix;
    right[i] = right[i] * (1 - mix * 0.35) + wetR * mix;
  }
}
function synthNoteIntoStereo(left, right, freq, startSec, durSec, velocity, timbre, pan, sampleRate = 44100) {
  const startIdx = Math.max(0, Math.floor(startSec * sampleRate));
  const releaseTail = timbre.includes("pad") || timbre.includes("string") || timbre.includes("piano") ? 0.35 : 0.12;
  const totalSamples = Math.floor((durSec + releaseTail) * sampleRate);
  const endIdx = Math.min(left.length, startIdx + totalSamples);
  const normTimbre = timbre.toLowerCase();
  const gainL = velocity * Math.cos((pan + 1) * Math.PI / 4);
  const gainR = velocity * Math.sin((pan + 1) * Math.PI / 4);
  const attack = normTimbre.includes("violin") || normTimbre.includes("cello") || normTimbre.includes("string") || normTimbre.includes("flute") ? Math.min(0.14, durSec * 0.3) : 0.012;
  for (let i = startIdx; i < endIdx; i++) {
    const t = (i - startIdx) / sampleRate;
    let env = 1;
    if (t < attack) {
      env = t / Math.max(2e-3, attack);
    } else if (t < durSec) {
      const decayRate = normTimbre.includes("guitar") || normTimbre.includes("sitar") || normTimbre.includes("piano") ? 2.2 : normTimbre.includes("bass") ? 1.5 : 0.5;
      env = 0.25 + 0.75 * Math.exp(-(t - attack) * decayRate);
    } else {
      const rt = t - durSec;
      env = Math.max(0, (1 - rt / releaseTail) * 0.45);
    }
    const w = 2 * Math.PI * freq * t;
    let sample = 0;
    if (normTimbre.includes("sitar")) {
      const bend = 1 + 0.012 * Math.sin(2 * Math.PI * 5.2 * t) * Math.exp(-t * 2);
      const wb = w * bend;
      sample = 0.5 * Math.sin(wb) + 0.35 * Math.sin(2 * wb + 0.4) + 0.28 * Math.sin(3 * wb) + 0.22 * Math.sin(5 * wb) * Math.exp(-t * 3.5);
    } else if (normTimbre.includes("violin") || normTimbre.includes("cello") || normTimbre.includes("string")) {
      const vib = 1 + 5e-3 * Math.sin(2 * Math.PI * 5.6 * t);
      const wv = w * vib;
      sample = 0.55 * Math.sin(wv) + 0.28 * Math.sin(2 * wv) + 0.16 * Math.sin(3 * wv) + 0.09 * Math.sin(4 * wv);
    } else if (normTimbre.includes("flute")) {
      const vib = 1 + 4e-3 * Math.sin(2 * Math.PI * 4.8 * t);
      sample = 0.78 * Math.sin(w * vib) + 0.16 * Math.sin(2 * w * vib) + 0.04 * (Math.random() * 2 - 1) * Math.exp(-t * 6);
    } else if (normTimbre.includes("sax")) {
      sample = 0.5 * Math.sin(w) + 0.3 * Math.sin(2 * w) + 0.22 * Math.sin(3 * w) + 0.12 * Math.sin(5 * w);
    } else if (normTimbre.includes("guitar")) {
      const brightness = Math.exp(-t * 4.2);
      sample = 0.58 * Math.sin(w) + 0.32 * Math.sin(2 * w) * brightness + 0.2 * Math.sin(3 * w) * brightness + 0.12 * Math.sin(4 * w) * brightness;
    } else if (normTimbre.includes("bass")) {
      sample = 0.75 * Math.sin(w) + 0.28 * Math.sin(2 * w) * Math.exp(-t * 3.2) + 0.12 * Math.sin(0.5 * w);
    } else if (normTimbre.includes("synth")) {
      const saw1 = 2 * (freq * t % 1) - 1;
      const saw2 = 2 * (freq * 1.004 * t % 1) - 1;
      sample = 0.45 * Math.sin(w) + 0.25 * (saw1 + saw2) * (0.35 + 0.65 * Math.exp(-t * 2.5));
    } else {
      const bright = Math.exp(-t * 2.8);
      sample = 0.62 * Math.sin(w) + 0.28 * Math.sin(2 * w) * (0.4 + 0.6 * bright) + 0.14 * Math.sin(3 * w) * bright + 0.07 * Math.sin(4 * w) * bright;
    }
    const out = sample * env * 0.28;
    left[i] += out * gainL;
    right[i] += out * gainR;
  }
}
function synthDrumHit(left, right, kind, startSec, velocity, sampleRate = 44100) {
  const startIdx = Math.max(0, Math.floor(startSec * sampleRate));
  const dur = kind === "kick" ? 0.32 : kind === "openHat" ? 0.26 : kind === "tabla" ? 0.28 : kind === "hihat" ? 0.06 : 0.18;
  const endIdx = Math.min(left.length, startIdx + Math.floor(dur * sampleRate));
  for (let i = startIdx; i < endIdx; i++) {
    const t = (i - startIdx) / sampleRate;
    let s = 0;
    if (kind === "kick") {
      const f = 46 + 115 * Math.exp(-t * 28);
      s = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 9.5);
    } else if (kind === "snare") {
      const body = Math.sin(2 * Math.PI * 195 * t) * Math.exp(-t * 22);
      const noise = (Math.random() * 2 - 1) * Math.exp(-t * 18);
      s = 0.45 * body + 0.55 * noise;
    } else if (kind === "clap") {
      const burst = t < 0.03 ? Math.floor(t * 220) % 2 === 0 ? 1 : 0.3 : 1;
      s = (Math.random() * 2 - 1) * burst * Math.exp(-t * 22) * 0.85;
    } else if (kind === "hihat") {
      s = (Math.random() * 2 - 1) * Math.exp(-t * 65) * 0.42;
    } else if (kind === "openHat") {
      s = (Math.random() * 2 - 1) * Math.exp(-t * 11) * 0.44;
    } else if (kind === "tabla") {
      const f = 140 + 180 * Math.exp(-t * 14);
      s = (0.65 * Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(2 * Math.PI * f * 1.52 * t)) * Math.exp(-t * 11);
    } else {
      const f = 680 * Math.exp(-t * 10);
      s = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 26) * 0.65;
    }
    const v = s * velocity * 0.42;
    const pan = kind === "hihat" ? 0.25 : kind === "perc" ? -0.25 : 0;
    left[i] += v * (1 - Math.max(0, pan) * 0.3);
    right[i] += v * (1 + Math.min(0, pan) * 0.3);
  }
}
async function renderCompositionToMp3AndMidi(spec) {
  const sampleRate = 44100;
  const bpm = Math.max(45, Math.min(220, Number(spec.bpm) || 110));
  const secPerBeat = 60 / bpm;
  let maxBeat = 16;
  for (const list of [spec.melodyNotes || [], spec.chordNotes || [], spec.bassNotes || []]) {
    for (const n of list) {
      const end = (Number(n.time) || 0) + (Number(n.duration) || 1);
      if (end > maxBeat) maxBeat = end;
    }
  }
  const totalSec = Math.min(90, Math.max(8, maxBeat * secPerBeat + 1.5));
  const numFrames = Math.ceil(totalSec * sampleRate);
  const left = new Float32Array(numFrames);
  const right = new Float32Array(numFrames);
  for (const n of spec.chordNotes || []) {
    synthNoteIntoStereo(
      left,
      right,
      midiToFreq(noteNameToMidi(n.pitch, 60)),
      Math.max(0, n.time) * secPerBeat,
      Math.max(0.2, n.duration) * secPerBeat,
      (n.velocity ?? 0.52) * 0.72,
      spec.genre.toLowerCase().includes("cinematic") || spec.genre.toLowerCase().includes("orchestral") ? "strings" : "piano",
      -0.18,
      sampleRate
    );
  }
  for (const n of spec.bassNotes || []) {
    synthNoteIntoStereo(
      left,
      right,
      midiToFreq(noteNameToMidi(n.pitch, 40)),
      Math.max(0, n.time) * secPerBeat,
      Math.max(0.2, n.duration) * secPerBeat,
      (n.velocity ?? 0.78) * 0.9,
      "bass",
      0,
      sampleRate
    );
  }
  for (const n of spec.melodyNotes || []) {
    synthNoteIntoStereo(
      left,
      right,
      midiToFreq(noteNameToMidi(n.pitch, 67)),
      Math.max(0, n.time) * secPerBeat,
      Math.max(0.18, n.duration) * secPerBeat,
      (n.velocity ?? 0.84) * 1.05,
      spec.instrument || "piano",
      0.16,
      sampleRate
    );
  }
  if (spec.drumSteps) {
    const totalSteps = Math.floor(maxBeat * 4);
    const stepSec = secPerBeat / 4;
    const isTabla = spec.genre.toLowerCase().includes("indian") || spec.instrument.toLowerCase().includes("tabla");
    for (let s = 0; s < totalSteps; s++) {
      const m = s % 16;
      if (spec.drumSteps.kick?.includes(m)) {
        synthDrumHit(left, right, isTabla ? "tabla" : "kick", s * stepSec, 0.85, sampleRate);
      }
      if (spec.drumSteps.snare?.includes(m)) {
        synthDrumHit(left, right, "snare", s * stepSec, 0.72, sampleRate);
      }
      if (spec.drumSteps.clap?.includes(m)) {
        synthDrumHit(left, right, "clap", s * stepSec, 0.65, sampleRate);
      }
      if (spec.drumSteps.hihat?.includes(m)) {
        synthDrumHit(left, right, "hihat", s * stepSec, 0.5, sampleRate);
      }
    }
  }
  applySimpleStereoReverb(left, right, 0.26, sampleRate);
  const midiBuffer = buildMidiFromComposition(spec);
  if (!isFfmpegAvailable()) {
    const compact = resampleStereo(left, right, sampleRate, 22050);
    const compactWav = encodeStereoWav(compact.left, compact.right, 22050);
    return {
      mp3Buffer: compactWav,
      midiBuffer,
      durationSec: Math.round(totalSec * 10) / 10,
      actualFormat: "wav"
    };
  }
  const wavBuf = encodeStereoWav(left, right, sampleRate);
  const tmpWav = resolveMusicPath(`tmp_comp_${crypto8.randomBytes(6).toString("hex")}.wav`);
  fs5.writeFileSync(tmpWav, wavBuf);
  try {
    const converted = await convertAudioBuffer({
      inputPath: tmpWav,
      targetFormat: "mp3",
      bitrateKbps: 256,
      sampleRate: 44100
    });
    return {
      mp3Buffer: converted.buffer,
      midiBuffer,
      durationSec: converted.durationSec || totalSec,
      actualFormat: converted.actualFormat
    };
  } finally {
    if (fs5.existsSync(tmpWav)) fs5.unlinkSync(tmpWav);
  }
}
async function renderBeatPatternToMp3AndMidi(pattern, loops = 4) {
  const sampleRate = isFfmpegAvailable() ? 44100 : 22050;
  const bpm = Math.max(55, Math.min(200, Number(pattern.bpm) || 120));
  const stepSec = 60 / bpm / 4;
  const stepsPerLoop = pattern.steps || 16;
  const totalSteps = stepsPerLoop * Math.max(1, Math.min(8, loops));
  const totalSec = totalSteps * stepSec + 0.8;
  const left = new Float32Array(Math.ceil(totalSec * sampleRate));
  const right = new Float32Array(Math.ceil(totalSec * sampleRate));
  for (let i = 0; i < totalSteps; i++) {
    const step = i % stepsPerLoop;
    const swingOffset = i % 2 === 1 ? (pattern.swing || 0) * stepSec * 0.45 : 0;
    const t = i * stepSec + swingOffset;
    if (pattern.tracks.kick?.includes(step)) synthDrumHit(left, right, "kick", t, 0.95, sampleRate);
    if (pattern.tracks.snare?.includes(step)) synthDrumHit(left, right, "snare", t, 0.86, sampleRate);
    if (pattern.tracks.clap?.includes(step)) synthDrumHit(left, right, "clap", t, 0.8, sampleRate);
    if (pattern.tracks.hihat?.includes(step)) synthDrumHit(left, right, "hihat", t, 0.56, sampleRate);
    if (pattern.tracks.openHat?.includes(step)) synthDrumHit(left, right, "openHat", t, 0.62, sampleRate);
    if (pattern.tracks.perc?.includes(step)) synthDrumHit(left, right, "perc", t, 0.65, sampleRate);
    for (const b of pattern.tracks.bass808 || []) {
      if (b.step === step) {
        synthNoteIntoStereo(
          left,
          right,
          midiToFreq(Math.max(28, Math.min(55, b.midi || 36))),
          t,
          stepSec * 2.4,
          (b.velocity || 0.9) * 1.15,
          "bass",
          0,
          sampleRate
        );
      }
    }
  }
  applySimpleStereoReverb(left, right, 0.12, sampleRate);
  const wavBuf = encodeStereoWav(left, right, sampleRate);
  const midiBuffer = buildMidiFromBeatPattern(pattern);
  if (!isFfmpegAvailable()) {
    return {
      mp3Buffer: wavBuf,
      midiBuffer,
      durationSec: Math.round(totalSec * 10) / 10,
      actualFormat: "wav"
    };
  }
  const tmpWav = resolveMusicPath(`tmp_beat_${crypto8.randomBytes(6).toString("hex")}.wav`);
  fs5.writeFileSync(tmpWav, wavBuf);
  try {
    const converted = await convertAudioBuffer({
      inputPath: tmpWav,
      targetFormat: "mp3",
      bitrateKbps: 256
    });
    return {
      mp3Buffer: converted.buffer,
      midiBuffer,
      durationSec: converted.durationSec || totalSec,
      actualFormat: converted.actualFormat
    };
  } finally {
    if (fs5.existsSync(tmpWav)) fs5.unlinkSync(tmpWav);
  }
}
async function renderSfxToMp3(spec) {
  const sampleRate = isFfmpegAvailable() ? 44100 : 22050;
  const dur = Math.max(2, Math.min(25, Number(spec.durationSec) || 6));
  const numFrames = Math.ceil(dur * sampleRate);
  const left = new Float32Array(numFrames);
  const right = new Float32Array(numFrames);
  const intensity = Math.max(0.2, Math.min(1, Number(spec.intensity) || 0.7));
  const baseF = Math.max(35, Math.min(1800, Number(spec.baseFreqHz) || 110));
  let lpL = 0;
  let lpR = 0;
  for (let i = 0; i < numFrames; i++) {
    const t = i / sampleRate;
    const env = Math.min(1, t / 0.25) * Math.min(1, (dur - t) / 0.4);
    const nL = Math.random() * 2 - 1;
    const nR = Math.random() * 2 - 1;
    if (spec.category === "rain_thunder") {
      lpL = lpL * 0.78 + nL * 0.22;
      lpR = lpR * 0.78 + nR * 0.22;
      const thunderEnv = Math.exp(-Math.pow((t - dur * 0.42) / 0.85, 2));
      const thunder = (Math.sin(2 * Math.PI * 52 * t) + 0.5 * lpL) * thunderEnv * 1.4;
      left[i] = (lpL * 0.45 + thunder * 0.65) * env * intensity;
      right[i] = (lpR * 0.45 + thunder * 0.65) * env * intensity;
    } else if (spec.category === "ocean_waves") {
      const wave = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(2 * Math.PI * 0.22 * t), 2);
      lpL = lpL * 0.92 + nL * 0.08;
      lpR = lpR * 0.92 + nR * 0.08;
      left[i] = lpL * wave * 1.3 * env * intensity;
      right[i] = lpR * wave * 1.3 * env * intensity;
    } else if (spec.category === "spaceship_hum" || spec.category === "scifi_machine") {
      const lfo = 1 + 0.06 * Math.sin(2 * Math.PI * 0.8 * t);
      const drone = 0.5 * Math.sin(2 * Math.PI * baseF * lfo * t) + 0.3 * Math.sin(2 * Math.PI * baseF * 1.5 * t) + 0.18 * Math.sin(2 * Math.PI * (baseF * 4 + 120 * Math.sin(t * 2.5)) * t);
      left[i] = (drone + 0.06 * nL) * 0.55 * env * intensity;
      right[i] = (drone * 0.96 + 0.06 * nR) * 0.55 * env * intensity;
    } else if (spec.category === "horror_drone") {
      const detune = Math.sin(2 * Math.PI * (baseF * 0.6) * t) + Math.sin(2 * Math.PI * (baseF * 0.635) * t);
      const eerie = Math.sin(2 * Math.PI * (620 + 25 * Math.sin(t * 1.3)) * t) * 0.14;
      lpL = lpL * 0.96 + nL * 0.04;
      left[i] = (detune * 0.42 + eerie + lpL * 0.35) * env * intensity;
      right[i] = (detune * 0.42 - eerie + lpL * 0.35) * env * intensity;
    } else if (spec.category === "cinematic_impact") {
      const impactTime = 0.35;
      const dt = t - impactTime;
      const riser = t < impactTime ? t / impactTime * Math.sin(2 * Math.PI * (80 + t * 500) * t) * 0.4 : 0;
      const boom = dt >= 0 ? Math.sin(2 * Math.PI * (38 + 90 * Math.exp(-dt * 9)) * dt) * Math.exp(-dt * 1.4) + nL * 0.35 * Math.exp(-dt * 4) : 0;
      left[i] = (riser + boom) * intensity;
      right[i] = (riser + boom * 0.98) * intensity;
    } else if (spec.category === "magical_chimes") {
      const freqs = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
      let sumL = 0;
      let sumR = 0;
      freqs.forEach((f, idx) => {
        const onset = idx * (dur / 8);
        if (t >= onset) {
          const dt = t - onset;
          const v = Math.sin(2 * Math.PI * f * dt) * Math.exp(-dt * 2.2) * 0.25;
          sumL += v * (idx % 2 === 0 ? 1 : 0.65);
          sumR += v * (idx % 2 === 1 ? 1 : 0.65);
        }
      });
      left[i] = sumL * env * intensity;
      right[i] = sumR * env * intensity;
    } else if (spec.category === "footsteps") {
      const stepPeriod = 0.58;
      const phase = t % stepPeriod;
      const step = phase < 0.1 ? (nL * 0.6 + Math.sin(2 * Math.PI * 95 * phase) * 0.6) * Math.exp(-phase * 38) : 0;
      left[i] = step * env * intensity;
      right[i] = step * env * intensity;
    } else {
      lpL = lpL * 0.9 + nL * 0.1;
      lpR = lpR * 0.9 + nR * 0.1;
      const chirp = Math.sin(2 * Math.PI * (baseF * 4 + 320 * Math.sin(2 * Math.PI * 6 * t)) * t) * Math.max(0, Math.sin(2 * Math.PI * 0.7 * t)) * 0.18;
      left[i] = (lpL * 0.45 + chirp) * env * intensity;
      right[i] = (lpR * 0.45 + chirp * 0.8) * env * intensity;
    }
  }
  applySimpleStereoReverb(left, right, spec.reverbMix ?? 0.3, sampleRate);
  const wavBuf = encodeStereoWav(left, right, sampleRate);
  if (!isFfmpegAvailable()) {
    return { mp3Buffer: wavBuf, durationSec: Math.round(dur * 10) / 10, actualFormat: "wav" };
  }
  const tmpWav = resolveMusicPath(`tmp_sfx_${crypto8.randomBytes(6).toString("hex")}.wav`);
  fs5.writeFileSync(tmpWav, wavBuf);
  try {
    const converted = await convertAudioBuffer({
      inputPath: tmpWav,
      targetFormat: "mp3",
      bitrateKbps: 224
    });
    return {
      mp3Buffer: converted.buffer,
      durationSec: converted.durationSec || dur,
      actualFormat: converted.actualFormat
    };
  } finally {
    if (fs5.existsSync(tmpWav)) fs5.unlinkSync(tmpWav);
  }
}

// server/musicRouter.ts
var musicUpload = multer2({
  dest: path7.join(os5.tmpdir(), "metis-music-uploads"),
  limits: { fileSize: 45 * 1024 * 1024, files: 6 }
});
function cleanupTempFiles(files) {
  const list = !files ? [] : Array.isArray(files) ? files : [files];
  for (const f of list) {
    if (f?.path) {
      fs6.promises.unlink(f.path).catch(() => {
      });
    }
  }
}
var cachedMusicKey = "";
var cachedMusicAi = null;
var cachedTtsAi = null;
function getMusicApiKey() {
  return (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
}
function getMusicAiClient() {
  const apiKey = getMusicApiKey();
  if (!apiKey) {
    throw new Error(
      "Server GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets."
    );
  }
  if (!cachedMusicAi || cachedMusicKey !== apiKey) {
    cachedMusicKey = apiKey;
    cachedMusicAi = new GoogleGenAI2({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } }
    });
    cachedTtsAi = new GoogleGenAI2({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: { headers: { "User-Agent": "aistudio-build" } }
    });
  }
  return cachedMusicAi;
}
function getMusicTtsClient() {
  getMusicAiClient();
  return cachedTtsAi;
}
var MUSIC_TEXT_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash",
  "gemini-4-hydrogen"
];
function wrapPcmToWavBuffer(pcmBuffer, sampleRate = 24e3, numChannels = 1, bitsPerSample = 16) {
  const header = Buffer.alloc(44);
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcmBuffer.length, 40);
  return Buffer.concat([header, pcmBuffer]);
}
function parseSafeJson(raw) {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error("Unable to parse structured musical output from AI.");
  }
}
async function runMusicJsonAi(prompt, responseSchema, systemInstruction) {
  const ai = getMusicAiClient();
  let lastErr;
  for (const model of MUSIC_TEXT_MODELS) {
    try {
      const resp = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction: systemInstruction || "You are Metis Music Studio's master composer, arranger, and audio engineer. Output valid, musically rich, original compositions with accurate note names (like C4, D#4, F3), realistic rhythms, and zero copyrighted reproductions.",
          responseMimeType: "application/json",
          responseSchema
        }
      });
      return parseSafeJson((resp.text || "{}").trim());
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("AI music planning failed.");
}
async function runMusicTextAi(prompt, systemInstruction) {
  const ai = getMusicAiClient();
  let lastErr;
  for (const model of MUSIC_TEXT_MODELS) {
    try {
      const resp = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction: systemInstruction || "You are Metis Music Studio's creative songwriter, music theorist, and production advisor. Produce original, expressive, well-structured responses."
        }
      });
      return (resp.text || "").trim();
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("AI music request failed.");
}
var MAX_INLINE_AUDIO_BYTES = 35e5;
function serializeTrack(meta, includeInline = true) {
  let audioDataUrl;
  let midiDataUrl;
  if (includeInline && meta.storedFileName && meta.sizeBytes <= MAX_INLINE_AUDIO_BYTES) {
    try {
      const audioPath = resolveMusicPath(meta.storedFileName);
      if (fs6.existsSync(audioPath)) {
        const buf = fs6.readFileSync(audioPath);
        if (buf.length <= MAX_INLINE_AUDIO_BYTES) {
          const mime = meta.mimeType || AUDIO_MIME_MAP[meta.format] || "audio/wav";
          audioDataUrl = `data:${mime};base64,${buf.toString("base64")}`;
        }
      }
    } catch {
    }
  }
  if (includeInline && meta.midiFileName) {
    try {
      const midiPath = resolveMusicPath(meta.midiFileName);
      if (fs6.existsSync(midiPath)) {
        const midiBuf = fs6.readFileSync(midiPath);
        if (midiBuf.length <= 512e3) {
          midiDataUrl = `data:audio/midi;base64,${midiBuf.toString("base64")}`;
        }
      }
    } catch {
    }
  }
  return {
    id: meta.id,
    title: meta.title,
    format: meta.format,
    mimeType: meta.mimeType,
    sizeBytes: meta.sizeBytes,
    durationSec: meta.durationSec,
    genre: meta.genre,
    mood: meta.mood,
    bpm: meta.bpm,
    musicalKey: meta.musicalKey,
    engineLabel: meta.engineLabel,
    sourceType: meta.sourceType,
    folderId: meta.folderId,
    lyrics: meta.lyrics || "",
    notes: meta.notes || "",
    compositionSpec: meta.compositionSpec,
    beatPattern: meta.beatPattern,
    parentTrackId: meta.parentTrackId,
    hasMidi: Boolean(meta.midiFileName),
    audioUrl: meta.storedFileName ? `/api/music/tracks/${meta.id}/audio` : "",
    audioDataUrl,
    downloadUrl: `/api/music/tracks/${meta.id}/download`,
    midiUrl: meta.midiFileName ? `/api/music/tracks/${meta.id}/download?format=mid` : void 0,
    midiDataUrl,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
    history: meta.history || []
  };
}
function isLikelyPaidKeyError(err) {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return msg.includes("403") || msg.includes("429") || msg.includes("permission") || msg.includes("billing") || msg.includes("quota") || msg.includes("resource_exhausted") || msg.includes("not found") || msg.includes("paid") || msg.includes("api key");
}
var COMPOSITION_SCHEMA = {
  type: Type2.OBJECT,
  properties: {
    title: { type: Type2.STRING },
    genre: { type: Type2.STRING },
    mood: { type: Type2.STRING },
    bpm: { type: Type2.INTEGER },
    timeSignature: { type: Type2.STRING },
    key: { type: Type2.STRING },
    scale: { type: Type2.STRING },
    instrument: { type: Type2.STRING },
    theoryNotes: { type: Type2.STRING },
    chordProgression: { type: Type2.ARRAY, items: { type: Type2.STRING } },
    sections: {
      type: Type2.ARRAY,
      items: {
        type: Type2.OBJECT,
        properties: {
          id: { type: Type2.STRING },
          name: { type: Type2.STRING },
          bars: { type: Type2.INTEGER },
          energy: { type: Type2.INTEGER },
          chords: { type: Type2.ARRAY, items: { type: Type2.STRING } },
          instruments: { type: Type2.ARRAY, items: { type: Type2.STRING } },
          description: { type: Type2.STRING }
        },
        required: ["name", "bars", "energy", "chords", "instruments"]
      }
    },
    melodyNotes: {
      type: Type2.ARRAY,
      items: {
        type: Type2.OBJECT,
        properties: {
          pitch: { type: Type2.STRING },
          time: { type: Type2.NUMBER },
          duration: { type: Type2.NUMBER },
          velocity: { type: Type2.NUMBER }
        },
        required: ["pitch", "time", "duration"]
      }
    },
    chordNotes: {
      type: Type2.ARRAY,
      items: {
        type: Type2.OBJECT,
        properties: {
          pitch: { type: Type2.STRING },
          time: { type: Type2.NUMBER },
          duration: { type: Type2.NUMBER },
          velocity: { type: Type2.NUMBER }
        },
        required: ["pitch", "time", "duration"]
      }
    },
    bassNotes: {
      type: Type2.ARRAY,
      items: {
        type: Type2.OBJECT,
        properties: {
          pitch: { type: Type2.STRING },
          time: { type: Type2.NUMBER },
          duration: { type: Type2.NUMBER },
          velocity: { type: Type2.NUMBER }
        },
        required: ["pitch", "time", "duration"]
      }
    },
    drumSteps: {
      type: Type2.OBJECT,
      properties: {
        kick: { type: Type2.ARRAY, items: { type: Type2.INTEGER } },
        snare: { type: Type2.ARRAY, items: { type: Type2.INTEGER } },
        hihat: { type: Type2.ARRAY, items: { type: Type2.INTEGER } },
        clap: { type: Type2.ARRAY, items: { type: Type2.INTEGER } }
      }
    }
  },
  required: ["title", "bpm", "key", "scale", "instrument", "sections", "melodyNotes", "chordNotes", "bassNotes"]
};
var BEAT_PATTERN_SCHEMA = {
  type: Type2.OBJECT,
  properties: {
    title: { type: Type2.STRING },
    genre: { type: Type2.STRING },
    bpm: { type: Type2.INTEGER },
    swing: { type: Type2.NUMBER },
    steps: { type: Type2.INTEGER },
    tracks: {
      type: Type2.OBJECT,
      properties: {
        kick: { type: Type2.ARRAY, items: { type: Type2.INTEGER } },
        snare: { type: Type2.ARRAY, items: { type: Type2.INTEGER } },
        clap: { type: Type2.ARRAY, items: { type: Type2.INTEGER } },
        hihat: { type: Type2.ARRAY, items: { type: Type2.INTEGER } },
        openHat: { type: Type2.ARRAY, items: { type: Type2.INTEGER } },
        perc: { type: Type2.ARRAY, items: { type: Type2.INTEGER } },
        bass808: {
          type: Type2.ARRAY,
          items: {
            type: Type2.OBJECT,
            properties: {
              step: { type: Type2.INTEGER },
              midi: { type: Type2.INTEGER },
              velocity: { type: Type2.NUMBER }
            },
            required: ["step", "midi", "velocity"]
          }
        }
      },
      required: ["kick", "snare", "clap", "hihat", "openHat", "perc", "bass808"]
    }
  },
  required: ["title", "genre", "bpm", "tracks"]
};
var SFX_DESIGN_SCHEMA = {
  type: Type2.OBJECT,
  properties: {
    title: { type: Type2.STRING },
    category: { type: Type2.STRING },
    durationSec: { type: Type2.NUMBER },
    intensity: { type: Type2.NUMBER },
    baseFreqHz: { type: Type2.NUMBER },
    brightness: { type: Type2.NUMBER },
    reverbMix: { type: Type2.NUMBER },
    description: { type: Type2.STRING }
  },
  required: ["title", "category", "durationSec", "intensity", "baseFreqHz", "description"]
};
async function generateWithLyria3(params) {
  const ai = getMusicAiClient();
  const contents = params.imageBase64 && params.imageMimeType ? {
    parts: [
      { text: params.prompt },
      { inlineData: { data: params.imageBase64, mimeType: params.imageMimeType } }
    ]
  } : params.prompt;
  const response = await ai.models.generateContentStream({
    model: params.model,
    contents
  });
  const audioChunks = [];
  let lyrics = "";
  let mimeType = "audio/mpeg";
  for await (const chunk of response) {
    const parts = chunk.candidates?.[0]?.content?.parts;
    if (!parts) continue;
    for (const part of parts) {
      if (part.inlineData?.data) {
        if (audioChunks.length === 0 && part.inlineData.mimeType) {
          mimeType = part.inlineData.mimeType;
        }
        audioChunks.push(Buffer.from(part.inlineData.data, "base64"));
      }
      if (part.text) {
        lyrics += part.text;
      }
    }
  }
  if (audioChunks.length === 0) {
    throw new Error("Lyria 3 returned no audio bytes for this prompt.");
  }
  return {
    buffer: Buffer.concat(audioChunks),
    mimeType,
    lyrics: lyrics.trim()
  };
}
function normalizeCompositionSpec(raw, fallbackTitle) {
  const sections = (raw.sections || []).map((s, idx) => ({
    id: s.id || `sec_${idx + 1}`,
    name: s.name || `Section ${idx + 1}`,
    bars: Math.max(2, Math.min(16, Math.round(Number(s.bars) || 4))),
    energy: Math.max(1, Math.min(10, Math.round(Number(s.energy) || 6))),
    chords: Array.isArray(s.chords) && s.chords.length > 0 ? s.chords : ["C", "G", "Am", "F"],
    instruments: Array.isArray(s.instruments) && s.instruments.length > 0 ? s.instruments : ["Piano", "Strings"],
    description: s.description || ""
  }));
  return {
    title: raw.title || fallbackTitle,
    genre: raw.genre || "Cinematic",
    mood: raw.mood || "Emotional",
    bpm: Math.max(50, Math.min(200, Math.round(Number(raw.bpm) || 108))),
    timeSignature: raw.timeSignature || "4/4",
    key: raw.key || "C",
    scale: raw.scale || "Major",
    instrument: raw.instrument || "Piano",
    theoryNotes: raw.theoryNotes || "",
    chordProgression: raw.chordProgression || sections[0]?.chords || ["C", "G", "Am", "F"],
    sections: sections.length > 0 ? sections : [
      { id: "sec_1", name: "Intro", bars: 4, energy: 4, chords: ["C", "Am"], instruments: ["Piano"] },
      { id: "sec_2", name: "Verse", bars: 4, energy: 6, chords: ["C", "G", "Am", "F"], instruments: ["Piano", "Bass"] },
      { id: "sec_3", name: "Chorus", bars: 4, energy: 9, chords: ["F", "G", "Am", "C"], instruments: ["Piano", "Strings", "Drums"] },
      { id: "sec_4", name: "Outro", bars: 4, energy: 3, chords: ["F", "C"], instruments: ["Piano"] }
    ],
    melodyNotes: Array.isArray(raw.melodyNotes) && raw.melodyNotes.length > 0 ? raw.melodyNotes : [
      { pitch: "E4", time: 0, duration: 1, velocity: 0.8 },
      { pitch: "G4", time: 1, duration: 1, velocity: 0.82 },
      { pitch: "A4", time: 2, duration: 1.5, velocity: 0.85 },
      { pitch: "G4", time: 3.5, duration: 0.5, velocity: 0.78 },
      { pitch: "C5", time: 4, duration: 2, velocity: 0.88 },
      { pitch: "B4", time: 6, duration: 1, velocity: 0.8 },
      { pitch: "G4", time: 7, duration: 1, velocity: 0.78 }
    ],
    chordNotes: Array.isArray(raw.chordNotes) ? raw.chordNotes : [],
    bassNotes: Array.isArray(raw.bassNotes) ? raw.bassNotes : [],
    drumSteps: raw.drumSteps
  };
}
function buildMusicRouter() {
  const router = express3.Router();
  router.get("/library", (_req, res) => {
    try {
      const vault = listMusicVault();
      res.json({
        folders: vault.folders,
        tracks: vault.tracks.map((t) => serializeTrack(t, false))
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Unable to load music library." });
    }
  });
  router.post("/folders", (req, res) => {
    try {
      const name = String(req.body?.name || "").trim();
      if (!name) {
        res.status(400).json({ error: "Folder name is required." });
        return;
      }
      const folder = createMusicFolder(name, String(req.body?.color || "#1D4ED8"));
      res.json({ folder });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Could not create folder." });
    }
  });
  router.delete("/folders/:folderId", (req, res) => {
    try {
      const ok = deleteMusicFolder(String(req.params.folderId || ""));
      if (!ok) {
        res.status(400).json({ error: "Folder not found or cannot be deleted." });
        return;
      }
      res.json({ deleted: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Could not delete folder." });
    }
  });
  router.post("/upload", musicUpload.single("file"), async (req, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: "No audio file provided." });
        return;
      }
      const originalName = req.file.originalname || "Uploaded_Audio.wav";
      const extRaw = path7.extname(originalName).replace(".", "").toLowerCase();
      const sourceType = String(req.body?.sourceType || "uploaded");
      const folderId = String(req.body?.folderId || "mfolder_all");
      const title = String(req.body?.title || originalName.replace(/\.[^.]+$/, "")).trim();
      let finalFormat = "mp3";
      let buffer;
      let durationSec = 0;
      if (["mp3", "wav", "flac", "ogg", "m4a"].includes(extRaw)) {
        finalFormat = extRaw;
        buffer = fs6.readFileSync(req.file.path);
        durationSec = await probeAudioDuration(req.file.path);
      } else {
        const converted = await convertAudioBuffer({
          inputPath: req.file.path,
          targetFormat: "mp3",
          bitrateKbps: 256
        });
        buffer = converted.buffer;
        durationSec = converted.durationSec;
        finalFormat = converted.actualFormat;
      }
      const meta = saveAudioToVault({
        buffer,
        title,
        format: finalFormat,
        durationSec: durationSec || 5,
        genre: String(req.body?.genre || (sourceType === "recording" ? "Vocal Recording" : "Uploaded Audio")),
        mood: String(req.body?.mood || "Original"),
        bpm: Number(req.body?.bpm) || 110,
        musicalKey: String(req.body?.musicalKey || "C Major"),
        engineLabel: sourceType === "recording" ? "Metis Studio Mic Capture" : "User Uploaded Audio",
        sourceType,
        folderId,
        notes: String(req.body?.notes || ""),
        historyNote: sourceType === "recording" ? "Recorded vocal track via microphone" : `Uploaded "${originalName}"`
      });
      res.json({ track: serializeTrack(meta) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Audio upload failed." });
    } finally {
      cleanupTempFiles(req.file);
    }
  });
  router.get("/tracks/:id/audio", (req, res) => {
    try {
      const id = String(req.params.id || "");
      if (!isValidMusicId(id)) {
        res.status(400).json({ error: "Invalid track ID." });
        return;
      }
      const meta = getMusicTrack(id);
      if (!meta || !meta.storedFileName) {
        res.status(404).json({ error: "Audio track not found." });
        return;
      }
      const filePath = resolveMusicPath(meta.storedFileName);
      if (!fs6.existsSync(filePath)) {
        res.status(404).json({ error: "Audio file missing from vault." });
        return;
      }
      res.setHeader("Content-Type", meta.mimeType || AUDIO_MIME_MAP[meta.format]);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.sendFile(filePath);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Streaming failed." });
    }
  });
  router.get("/tracks/:id/download", async (req, res) => {
    try {
      const id = String(req.params.id || "");
      if (!isValidMusicId(id)) {
        res.status(400).json({ error: "Invalid track ID." });
        return;
      }
      const meta = getMusicTrack(id);
      if (!meta) {
        res.status(404).json({ error: "Track not found." });
        return;
      }
      const requestedFmt = String(req.query.format || meta.format).toLowerCase();
      const bitrate = Number(req.query.bitrate) || 256;
      const sampleRate = Number(req.query.sampleRate) || 44100;
      const visStyle = String(req.query.visStyle || "waveform");
      if (requestedFmt === "mid") {
        if (!meta.midiFileName) {
          res.status(404).json({ error: "No MIDI sequence is attached to this track." });
          return;
        }
        const midiPath = resolveMusicPath(meta.midiFileName);
        if (!fs6.existsSync(midiPath)) {
          res.status(404).json({ error: "MIDI file not found." });
          return;
        }
        const fname2 = sanitizeAudioFileName(meta.title, "mid");
        res.setHeader("Content-Type", "audio/midi");
        res.setHeader("Content-Disposition", `attachment; filename="${fname2}"`);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.sendFile(midiPath);
        return;
      }
      const srcPath = resolveMusicPath(meta.storedFileName);
      if (!fs6.existsSync(srcPath)) {
        res.status(404).json({ error: "Audio file unavailable." });
        return;
      }
      if (requestedFmt === "mp4") {
        if (!isFfmpegAvailable()) {
          res.status(501).json({
            error: "MP4 video visualizer rendering requires FFmpeg, which is unavailable in serverless hosting. Download the audio in WAV/MP3 or MIDI instead."
          });
          return;
        }
        const rendered = await renderVisualizerMp4({ inputPath: srcPath, style: visStyle });
        const fname2 = sanitizeAudioFileName(`${meta.title}_Visualizer`, "mp4");
        res.setHeader("Content-Type", "video/mp4");
        res.setHeader("Content-Disposition", `attachment; filename="${fname2}"`);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.send(rendered.buffer);
        return;
      }
      if (requestedFmt === meta.format && !req.query.bitrate && !req.query.sampleRate) {
        const fname2 = sanitizeAudioFileName(meta.title, meta.format);
        res.setHeader("Content-Type", meta.mimeType || AUDIO_MIME_MAP[meta.format]);
        res.setHeader("Content-Disposition", `attachment; filename="${fname2}"`);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.sendFile(srcPath);
        return;
      }
      if (!["mp3", "wav", "flac", "ogg", "m4a"].includes(requestedFmt)) {
        res.status(400).json({ error: "Unsupported export format." });
        return;
      }
      const converted = await convertAudioBuffer({
        inputPath: srcPath,
        targetFormat: requestedFmt,
        bitrateKbps: bitrate,
        sampleRate
      });
      const outFmt = converted.actualFormat;
      const fname = sanitizeAudioFileName(meta.title, outFmt);
      res.setHeader("Content-Type", AUDIO_MIME_MAP[outFmt]);
      res.setHeader("Content-Disposition", `attachment; filename="${fname}"`);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.send(converted.buffer);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Export failed." });
    }
  });
  router.patch("/tracks/:id", (req, res) => {
    try {
      const updated = updateMusicTrackMeta(String(req.params.id || ""), {
        title: typeof req.body?.title === "string" ? req.body.title : void 0,
        folderId: typeof req.body?.folderId === "string" ? req.body.folderId : void 0,
        lyrics: typeof req.body?.lyrics === "string" ? req.body.lyrics : void 0,
        notes: typeof req.body?.notes === "string" ? req.body.notes : void 0,
        genre: typeof req.body?.genre === "string" ? req.body.genre : void 0,
        mood: typeof req.body?.mood === "string" ? req.body.mood : void 0,
        historyNote: typeof req.body?.historyNote === "string" ? req.body.historyNote : void 0
      });
      if (!updated) {
        res.status(404).json({ error: "Track not found." });
        return;
      }
      res.json({ track: serializeTrack(updated) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Update failed." });
    }
  });
  router.post("/tracks/:id/duplicate", (req, res) => {
    try {
      const copy = duplicateMusicTrack(String(req.params.id || ""));
      if (!copy) {
        res.status(404).json({ error: "Track not found." });
        return;
      }
      res.json({ track: serializeTrack(copy) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Duplicate failed." });
    }
  });
  router.delete("/tracks/:id", (req, res) => {
    try {
      const ok = deleteMusicTrack(String(req.params.id || ""));
      if (!ok) {
        res.status(404).json({ error: "Track not found." });
        return;
      }
      res.json({ deleted: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Delete failed." });
    }
  });
  router.post("/generate", musicUpload.single("coverImage"), async (req, res) => {
    try {
      const b = req.body ?? {};
      const prompt = String(b.prompt || "").trim();
      if (!prompt) {
        res.status(400).json({ error: "Describe the music you want to generate." });
        return;
      }
      const engine = String(b.engine || "lyria-clip").toLowerCase();
      const genre = String(b.genre || "Cinematic").trim();
      const mood = String(b.mood || "Emotional").trim();
      const bpm = Math.max(50, Math.min(200, Number(b.bpm) || 105));
      const timeSignature = String(b.timeSignature || "4/4").trim();
      const musicalKey = String(b.musicalKey || "C Minor").trim();
      const durationSec = Math.max(15, Math.min(180, Number(b.durationSec) || 30));
      const instruments = String(b.instruments || "Piano, Strings").trim();
      const energy = String(b.energy || "Medium").trim();
      const complexity = String(b.complexity || "Balanced").trim();
      const vocalMode = String(b.vocalMode || "Instrumental").trim();
      const language = String(b.language || "English").trim();
      const arrangement = String(b.arrangement || "Intro, Verse, Chorus, Bridge, Outro").trim();
      const lyrics = String(b.lyrics || "").trim();
      const variations = Math.max(1, Math.min(2, Number(b.variations) || 1));
      const fullBrief = [
        prompt,
        `Genre: ${genre}. Mood: ${mood}. Tempo: ${bpm} BPM. Time signature: ${timeSignature}. Key: ${musicalKey}.`,
        `Instrumentation: ${instruments}. Energy: ${energy}. Complexity: ${complexity}.`,
        `Mode: ${vocalMode}${vocalMode !== "Instrumental" ? ` (${language})` : ""}.`,
        `Structure: ${arrangement}.`,
        lyrics ? `Incorporate these original lyrics:
${lyrics.slice(0, 2e3)}` : "",
        "Compose 100% original music; do not copy any existing copyrighted song or artist voice."
      ].filter(Boolean).join("\n");
      if (engine === "lyria-clip" || engine === "lyria-pro") {
        const model = engine === "lyria-pro" ? "lyria-3-pro-preview" : "lyria-3-clip-preview";
        let imageBase64;
        let imageMimeType;
        if (req.file) {
          imageBase64 = fs6.readFileSync(req.file.path).toString("base64");
          imageMimeType = req.file.mimetype || "image/jpeg";
        }
        try {
          const tracks2 = [];
          for (let v = 0; v < variations; v++) {
            const varPrompt = variations > 1 ? `${fullBrief}
Variation ${v + 1}: give this take a distinct melodic motif and dynamic arc.` : fullBrief;
            const out = await generateWithLyria3({
              model,
              prompt: varPrompt,
              imageBase64,
              imageMimeType
            });
            const ext = out.mimeType.includes("wav") ? "wav" : "mp3";
            const tmpPath = resolveMusicPath(`tmp_lyria_${Date.now()}_${v}.${ext}`);
            fs6.writeFileSync(tmpPath, out.buffer);
            const probedDur = await probeAudioDuration(tmpPath) || (engine === "lyria-pro" ? 90 : 30);
            fs6.unlinkSync(tmpPath);
            const meta = saveAudioToVault({
              buffer: out.buffer,
              title: String(b.title || "").trim() || `${genre} ${mood} ${variations > 1 ? `(Take ${v + 1})` : "Original"}`,
              format: ext,
              durationSec: probedDur,
              genre,
              mood,
              bpm,
              musicalKey,
              engineLabel: model === "lyria-3-pro-preview" ? "Google Lyria 3 Pro" : "Google Lyria 3 Clip",
              sourceType: "lyria",
              lyrics: out.lyrics || lyrics,
              notes: prompt.slice(0, 500),
              historyNote: `Generated with ${model}`
            });
            tracks2.push(serializeTrack(meta));
          }
          res.json({ tracks: tracks2, engineUsed: model });
          return;
        } catch (err) {
          const needsPaid = isLikelyPaidKeyError(err);
          res.status(needsPaid ? 402 : 502).json({
            error: needsPaid ? `${model} requires a billing-enabled Gemini API key in Settings > Secrets. You can either add a paid Gemini API key in Settings > Secrets or switch to the Free-Tier Composition Synth Engine right below to compose and synthesize real stereo audio + MIDI immediately.` : err instanceof Error ? err.message : `${model} generation failed.`,
            requiresPaidKey: needsPaid,
            modelUsed: model
          });
          return;
        }
      }
      const tracks = [];
      for (let v = 0; v < variations; v++) {
        const compPrompt = [
          `Compose a rich, original multi-track musical arrangement (melody, chords, bassline, and drum steps) for this creative brief:`,
          fullBrief,
          `Target length: ~${Math.min(48, Math.max(16, Math.round(durationSec / 60 * bpm)))} beats (spanning Intro, Verse, Chorus, Bridge/Drop, Outro).`,
          variations > 1 ? `Variation ${v + 1}: craft a distinctly different melody contour and chord voicing.` : "",
          `Return 24-56 expressive melodyNotes, 16-36 chordNotes (spread across beats in triads/7ths), 16-32 bassNotes, and a 16-step drumSteps pattern (indices 0-15) matching ${genre}.`
        ].filter(Boolean).join("\n");
        const rawSpec = await runMusicJsonAi(compPrompt, COMPOSITION_SCHEMA);
        const spec = normalizeCompositionSpec(
          {
            ...rawSpec,
            genre,
            mood,
            bpm,
            timeSignature,
            instrument: instruments.split(",")[0]?.trim() || rawSpec.instrument || "Piano"
          },
          String(b.title || "").trim() || `${genre} ${mood} Composition`
        );
        if (variations > 1) {
          spec.title = `${spec.title} (Variation ${v + 1})`;
        }
        const rendered = await renderCompositionToMp3AndMidi(spec);
        const meta = saveAudioToVault({
          buffer: rendered.mp3Buffer,
          midiBuffer: rendered.midiBuffer,
          title: spec.title,
          format: rendered.actualFormat,
          durationSec: rendered.durationSec,
          genre: spec.genre,
          mood: spec.mood,
          bpm: spec.bpm,
          musicalKey: `${spec.key} ${spec.scale}`,
          engineLabel: "Metis AI Composer + Stereo DSP Synth (Free Tier)",
          sourceType: "composition",
          lyrics,
          notes: spec.theoryNotes || prompt.slice(0, 400),
          compositionSpec: spec,
          historyNote: `Composed & synthesized (${spec.bpm} BPM, ${spec.key} ${spec.scale})`
        });
        tracks.push(serializeTrack(meta));
      }
      res.json({ tracks, engineUsed: "metis-composer" });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Music generation failed." });
    } finally {
      cleanupTempFiles(req.file);
    }
  });
  router.post("/lyrics", async (req, res) => {
    try {
      const b = req.body ?? {};
      const action = String(b.action || "generate");
      const topic = String(b.topic || "").trim();
      const existingLyrics = String(b.existingLyrics || "").trim();
      const language = String(b.language || "English").trim();
      const targetLanguage = String(b.targetLanguage || "Spanish").trim();
      const style = String(b.style || "Emotional").trim();
      const mood = String(b.mood || "Inspiring").trim();
      const instruction = String(b.instruction || "").trim();
      if (!topic && !existingLyrics) {
        res.status(400).json({ error: "Enter a song topic/story or paste existing lyrics." });
        return;
      }
      const taskMap = {
        generate: `Write complete, original, singable song lyrics in ${language} in a ${style} style (mood: ${mood}) about: "${topic}". Include clear section headers ([Intro], [Verse 1], [Pre-Chorus], [Chorus], [Verse 2], [Bridge], [Final Chorus], [Outro]) with natural rhythm and strong rhymes.`,
        improve: `Polish and elevate these lyrics in ${language} (${style} style). Strengthen imagery, cadence, rhyme schemes, and emotional hook while keeping the author's core meaning.

Existing lyrics:
${existingLyrics}`,
        "rewrite-verse": `Rewrite the requested verse/section in ${language} (${style} style) according to this instruction: "${instruction || "Make Verse 2 more vivid and rhythmic"}". Return the full updated song.

Existing lyrics:
${existingLyrics}`,
        translate: `Translate and musically adapt these lyrics into singable ${targetLanguage} while preserving poetic flow, rhyme, and section markers:

${existingLyrics}`,
        multilingual: `Write a cohesive bilingual/multilingual song combining ${language} and ${targetLanguage} (${style} style, mood: ${mood}) about: "${topic || "love, resilience, and hope"}".`,
        alternatives: `Generate 3 distinct alternative Chorus + Hook options and 5 creative Song Title suggestions in ${language} (${style} style) for:
${topic || existingLyrics.slice(0, 1200)}`
      };
      const prompt = [
        taskMap[action] || taskMap.generate,
        "Output ONLY clean Markdown lyrics with suggested Title at the top, BPM/Key hint, and section headers. All lyrics must be 100% original."
      ].join("\n\n");
      const lyricsText = await runMusicTextAi(
        prompt,
        "You are an acclaimed lyricist and songwriter skilled across English, Hindi, Spanish, French, Punjabi, Sanskrit, and global poetic traditions."
      );
      const titleMatch = lyricsText.match(/^#\s+(.+)$/m) || lyricsText.match(/Title:\s*(.+)$/im);
      const suggestedTitle = titleMatch ? titleMatch[1].replace(/[*#"]/g, "").trim() : topic.slice(0, 50) || "Original Lyrics";
      res.json({
        title: suggestedTitle,
        lyrics: lyricsText,
        language: action === "translate" ? targetLanguage : language,
        style
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Lyrics generation failed." });
    }
  });
  router.post("/vocals", async (req, res) => {
    try {
      const b = req.body ?? {};
      const lyrics = String(b.lyrics || "").trim();
      if (!lyrics) {
        res.status(400).json({ error: "Enter lyrics or vocal lines to generate vocals." });
        return;
      }
      const voiceName = ["Kore", "Zephyr", "Puck", "Charon", "Fenrir"].includes(String(b.voiceName)) ? String(b.voiceName) : "Kore";
      const vocalGender = String(b.vocalGender || "Female");
      const emotion = String(b.emotion || "Emotional & Expressive");
      const singingStyle = String(b.singingStyle || "Melodic Pop Ballad");
      const language = String(b.language || "English");
      const pitchSemitones = Number(b.pitchSemitones) || 0;
      const reverb = Number(b.reverb ?? 0.35);
      const addHarmony = Boolean(b.addHarmony);
      const addBackgroundLayer = Boolean(b.addBackgroundLayer);
      const eqTone = String(b.eqTone || "studio");
      const backingTrackId = String(b.backingTrackId || "").trim();
      const backingVolume = Number(b.backingVolume ?? 0.45);
      const title = String(b.title || `AI Vocal \u2014 ${singingStyle}`).trim();
      const cleanLyrics = lyrics.replace(/\[[^\]]+\]/g, " ... ").replace(/\s+/g, " ").trim().slice(0, 1400);
      const ttsClient = getMusicTtsClient();
      const vocalStylePrompt = `${vocalGender} vocalist performing in ${language}, ${singingStyle} cadence, ${emotion} delivery, melodic rhythmic phrasing with clear breath support`;
      let vocalWavBuffer = null;
      let lastVocalErr = null;
      try {
        const ttsResp = await ttsClient.models.generateContent({
          model: "gemini-3.8-flash-lite-tts",
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: cleanLyrics,
                  speechMetadata: { style: vocalStylePrompt }
                }
              ]
            }
          ],
          config: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName }
              }
            }
          }
        });
        const inline = ttsResp.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        if (inline?.data) {
          const rawBuf = Buffer.from(inline.data, "base64");
          const mime = String(inline.mimeType || "").toLowerCase();
          vocalWavBuffer = mime.includes("pcm") || mime.includes("l16") || rawBuf.subarray(0, 4).toString("ascii") !== "RIFF" ? wrapPcmToWavBuffer(rawBuf, 24e3) : rawBuf;
        }
      } catch (primaryErr) {
        lastVocalErr = primaryErr;
      }
      if (!vocalWavBuffer) {
        try {
          const fallbackResp = await ttsClient.models.generateContent({
            model: "gemini-2.5-flash-preview-tts",
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: `Perform expressively as a ${vocalStylePrompt}:
${cleanLyrics}`
                  }
                ]
              }
            ],
            config: {
              responseModalities: ["AUDIO"],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName }
                }
              }
            }
          });
          const inline = fallbackResp.candidates?.[0]?.content?.parts?.[0]?.inlineData;
          if (inline?.data) {
            const rawBuf = Buffer.from(inline.data, "base64");
            const mime = String(inline.mimeType || "").toLowerCase();
            vocalWavBuffer = mime.includes("pcm") || mime.includes("l16") || rawBuf.subarray(0, 4).toString("ascii") !== "RIFF" ? wrapPcmToWavBuffer(rawBuf, 24e3) : rawBuf;
          }
        } catch (fallbackErr) {
          lastVocalErr = fallbackErr;
        }
      }
      if (!vocalWavBuffer) {
        throw lastVocalErr instanceof Error ? lastVocalErr : new Error("Vocal synthesis returned no audio data.");
      }
      let backingPath;
      if (backingTrackId && isValidMusicId(backingTrackId)) {
        const bg = getMusicTrack(backingTrackId);
        if (bg?.storedFileName) {
          const p = resolveMusicPath(bg.storedFileName);
          if (fs6.existsSync(p)) backingPath = p;
        }
      }
      const processed = await processVocalTrack({
        vocalWavBuffer,
        pitchSemitones,
        reverb,
        addHarmony,
        addBackgroundLayer,
        eqTone,
        backingTrackPath: backingPath,
        backingVolume
      });
      const meta = saveAudioToVault({
        buffer: processed.buffer,
        title,
        format: processed.actualFormat,
        durationSec: processed.durationSec,
        genre: singingStyle,
        mood: emotion,
        bpm: Number(b.bpm) || 100,
        musicalKey: String(b.musicalKey || "C Major"),
        engineLabel: `Gemini 3.8 Vocal (${voiceName}) + FFmpeg Vocal Chain`,
        sourceType: "vocals",
        folderId: "mfolder_vocals",
        lyrics,
        notes: `${vocalGender} voice (${voiceName}), ${language}, ${eqTone} EQ${addHarmony ? ", harmony layer" : ""}${backingPath ? ", mixed over instrumental" : ""}`,
        historyNote: `Generated AI vocals (${voiceName}, ${singingStyle})`
      });
      res.json({ track: serializeTrack(meta) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Vocal generation failed." });
    }
  });
  router.post("/compose", async (req, res) => {
    try {
      const b = req.body ?? {};
      const prompt = String(b.prompt || "Compose an inspiring piano and string arrangement").trim();
      const key = String(b.key || "C").trim();
      const scale = String(b.scale || "Major").trim();
      const bpm = Math.max(50, Math.min(200, Number(b.bpm) || 110));
      const timeSignature = String(b.timeSignature || "4/4").trim();
      const chordProgression = String(b.chordProgression || "").trim();
      const rhythm = String(b.rhythm || "Balanced melodic groove").trim();
      const instrument = String(b.instrument || "Piano").trim();
      const complexity = String(b.complexity || "Intermediate").trim();
      const genre = String(b.genre || "Cinematic").trim();
      const existingSpec = b.existingSpec;
      const structureInstruction = String(b.structureInstruction || "").trim();
      const aiPrompt = existingSpec && structureInstruction ? [
        `Modify this existing musical composition according to the user's arrangement instruction: "${structureInstruction}".`,
        `Current Composition JSON:
${JSON.stringify(existingSpec).slice(0, 14e3)}`,
        `Return the updated complete CompositionSpec JSON with adjusted sections, melodyNotes, chordNotes, bassNotes, and drumSteps.`
      ].join("\n\n") : [
        `Compose an original multi-track MIDI & audio arrangement:`,
        `Brief: ${prompt}`,
        `Key: ${key} ${scale} | Tempo: ${bpm} BPM | Time Signature: ${timeSignature}`,
        `Lead Instrument: ${instrument} | Genre: ${genre} | Rhythm: ${rhythm} | Complexity: ${complexity}`,
        chordProgression ? `Preferred Chord Progression: ${chordProgression}` : "",
        `Include structured sections (Intro, Verse 1, Chorus, Bridge, Outro), 24-48 melodyNotes strictly in ${key} ${scale}, rich chordNotes, solid bassNotes, drumSteps (0-15), and concise theoryNotes explaining the harmony.`
      ].filter(Boolean).join("\n");
      const rawSpec = await runMusicJsonAi(aiPrompt, COMPOSITION_SCHEMA);
      const spec = normalizeCompositionSpec(
        { ...rawSpec, key, scale, bpm, timeSignature, instrument, genre },
        rawSpec.title || `${instrument} in ${key} ${scale}`
      );
      const rendered = await renderCompositionToMp3AndMidi(spec);
      const meta = saveAudioToVault({
        buffer: rendered.mp3Buffer,
        midiBuffer: rendered.midiBuffer,
        title: spec.title,
        format: rendered.actualFormat,
        durationSec: rendered.durationSec,
        genre: spec.genre,
        mood: spec.mood,
        bpm: spec.bpm,
        musicalKey: `${spec.key} ${spec.scale}`,
        engineLabel: "Metis AI Composer + MIDI + DSP Synth",
        sourceType: "composition",
        compositionSpec: spec,
        notes: spec.theoryNotes,
        historyNote: structureInstruction ? `Modified arrangement: ${structureInstruction.slice(0, 80)}` : `Composed ${spec.instrument} arrangement in ${spec.key} ${spec.scale}`
      });
      res.json({ track: serializeTrack(meta), compositionSpec: spec });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Composition failed." });
    }
  });
  router.post("/compose/render", async (req, res) => {
    try {
      const spec = normalizeCompositionSpec(req.body?.compositionSpec || {}, "Edited Composition");
      const rendered = await renderCompositionToMp3AndMidi(spec);
      const meta = saveAudioToVault({
        buffer: rendered.mp3Buffer,
        midiBuffer: rendered.midiBuffer,
        title: spec.title,
        format: rendered.actualFormat,
        durationSec: rendered.durationSec,
        genre: spec.genre,
        mood: spec.mood,
        bpm: spec.bpm,
        musicalKey: `${spec.key} ${spec.scale}`,
        engineLabel: "Metis Piano Roll & Structure Renderer",
        sourceType: "composition",
        compositionSpec: spec,
        notes: spec.theoryNotes,
        historyNote: `Rendered edited Piano Roll & structure (${spec.melodyNotes.length} melody notes)`
      });
      res.json({ track: serializeTrack(meta), compositionSpec: spec });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Render failed." });
    }
  });
  router.post("/instrument", async (req, res) => {
    try {
      const b = req.body ?? {};
      const instrument = String(b.instrument || "Piano").trim();
      const stylePrompt = String(b.prompt || `Expressive solo ${instrument} motif`).trim();
      const key = String(b.key || "C").trim();
      const scale = String(b.scale || "Minor").trim();
      const bpm = Math.max(50, Math.min(190, Number(b.bpm) || 100));
      const aiPrompt = [
        `Compose an isolated solo ${instrument} stem track.`,
        `Brief: ${stylePrompt}. Key: ${key} ${scale}. Tempo: ${bpm} BPM.`,
        `Put the primary performance in melodyNotes (20-44 expressive notes suited to ${instrument}'s authentic range and idiom). Keep chordNotes minimal unless ${instrument} is polyphonic (Piano/Guitar/Synth). Set drumSteps only if instrument is Drums, Tabla, or Percussion.`
      ].join("\n");
      const rawSpec = await runMusicJsonAi(aiPrompt, COMPOSITION_SCHEMA);
      const isPerc = /drum|tabla|percussion/i.test(instrument);
      const spec = normalizeCompositionSpec(
        {
          ...rawSpec,
          instrument,
          key,
          scale,
          bpm,
          genre: isPerc ? "Percussion Stem" : `${instrument} Solo`,
          chordNotes: /piano|guitar|synth/i.test(instrument) ? rawSpec.chordNotes || [] : [],
          bassNotes: /bass/i.test(instrument) ? rawSpec.bassNotes || [] : [],
          drumSteps: isPerc ? rawSpec.drumSteps || { kick: [0, 6, 10], snare: [4, 12], hihat: [0, 2, 4, 6, 8, 10, 12, 14], clap: [] } : void 0
        },
        `${instrument} Stem \u2014 ${key} ${scale}`
      );
      const rendered = await renderCompositionToMp3AndMidi(spec);
      const meta = saveAudioToVault({
        buffer: rendered.mp3Buffer,
        midiBuffer: rendered.midiBuffer,
        title: spec.title,
        format: rendered.actualFormat,
        durationSec: rendered.durationSec,
        genre: `${instrument} Stem`,
        mood: spec.mood,
        bpm: spec.bpm,
        musicalKey: `${spec.key} ${spec.scale}`,
        engineLabel: `Metis Instrument Studio (${instrument})`,
        sourceType: "instrument",
        folderId: "mfolder_beats",
        compositionSpec: spec,
        notes: spec.theoryNotes || stylePrompt,
        historyNote: `Generated isolated ${instrument} stem (${bpm} BPM, ${key} ${scale})`
      });
      res.json({ track: serializeTrack(meta), compositionSpec: spec });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Instrument stem generation failed." });
    }
  });
  router.post("/beat", async (req, res) => {
    try {
      const b = req.body ?? {};
      const genre = String(b.genre || "Trap").trim();
      const bpm = Math.max(60, Math.min(185, Number(b.bpm) || 135));
      const mood = String(b.mood || "Energetic").trim();
      const prompt = String(b.prompt || `Punchy ${genre} beat`).trim();
      const aiPrompt = [
        `Design a crisp 16-step drum & 808 bass beat pattern for ${genre} at ${bpm} BPM (mood: ${mood}).`,
        `Creative direction: ${prompt}`,
        `Step indices MUST be integers 0 through 15.`,
        `Include authentic kick, snare, clap, hihat, openHat, perc step arrays, and a melodic bass808 array (midi notes between 31 and 48).`
      ].join("\n");
      const rawBeat = await runMusicJsonAi(aiPrompt, BEAT_PATTERN_SCHEMA);
      const pattern = {
        title: rawBeat.title || `${genre} Beat (${bpm} BPM)`,
        genre,
        bpm,
        swing: Math.max(0, Math.min(0.45, Number(rawBeat.swing) || (genre.toLowerCase().includes("lo-fi") ? 0.25 : 0.08))),
        steps: 16,
        tracks: {
          kick: (rawBeat.tracks?.kick || [0, 3, 8, 10]).filter((n) => n >= 0 && n < 16),
          snare: (rawBeat.tracks?.snare || [4, 12]).filter((n) => n >= 0 && n < 16),
          clap: (rawBeat.tracks?.clap || [4, 12]).filter((n) => n >= 0 && n < 16),
          hihat: (rawBeat.tracks?.hihat || [0, 2, 4, 6, 8, 10, 12, 14]).filter((n) => n >= 0 && n < 16),
          openHat: (rawBeat.tracks?.openHat || [14]).filter((n) => n >= 0 && n < 16),
          perc: (rawBeat.tracks?.perc || [7, 15]).filter((n) => n >= 0 && n < 16),
          bass808: Array.isArray(rawBeat.tracks?.bass808) && rawBeat.tracks.bass808.length > 0 ? rawBeat.tracks.bass808.filter((x) => x.step >= 0 && x.step < 16) : [
            { step: 0, midi: 36, velocity: 0.92 },
            { step: 6, midi: 39, velocity: 0.85 },
            { step: 10, midi: 34, velocity: 0.88 }
          ]
        }
      };
      const rendered = await renderBeatPatternToMp3AndMidi(pattern, 4);
      const meta = saveAudioToVault({
        buffer: rendered.mp3Buffer,
        midiBuffer: rendered.midiBuffer,
        title: pattern.title,
        format: rendered.actualFormat,
        durationSec: rendered.durationSec,
        genre,
        mood,
        bpm,
        musicalKey: "C Minor",
        engineLabel: "Metis AI Beat Maker + 808 Engine",
        sourceType: "beat",
        folderId: "mfolder_beats",
        beatPattern: pattern,
        notes: prompt,
        historyNote: `Generated ${genre} beat at ${bpm} BPM`
      });
      res.json({ track: serializeTrack(meta), beatPattern: pattern });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Beat generation failed." });
    }
  });
  router.post("/beat/render", async (req, res) => {
    try {
      const pattern = req.body?.beatPattern;
      if (!pattern || !pattern.tracks) {
        res.status(400).json({ error: "Beat pattern is required." });
        return;
      }
      const loops = Math.max(2, Math.min(8, Number(req.body?.loops) || 4));
      const rendered = await renderBeatPatternToMp3AndMidi(pattern, loops);
      const meta = saveAudioToVault({
        buffer: rendered.mp3Buffer,
        midiBuffer: rendered.midiBuffer,
        title: pattern.title || `Custom ${pattern.genre || "Studio"} Beat`,
        format: rendered.actualFormat,
        durationSec: rendered.durationSec,
        genre: pattern.genre || "Beat",
        mood: "Custom Groove",
        bpm: pattern.bpm || 120,
        musicalKey: "C Minor",
        engineLabel: "Metis Beat Sequencer Renderer",
        sourceType: "beat",
        folderId: "mfolder_beats",
        beatPattern: pattern,
        historyNote: `Bounced ${loops}-bar custom drum pattern (${pattern.bpm} BPM)`
      });
      res.json({ track: serializeTrack(meta), beatPattern: pattern });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Beat bounce failed." });
    }
  });
  router.post("/sfx", async (req, res) => {
    try {
      const b = req.body ?? {};
      const prompt = String(b.prompt || "").trim();
      if (!prompt) {
        res.status(400).json({ error: "Describe the sound effect to generate." });
        return;
      }
      const durationSec = Math.max(2, Math.min(20, Number(b.durationSec) || 6));
      const intensity = Math.max(0.2, Math.min(1, Number(b.intensity ?? 0.75)));
      const atmosphere = String(b.atmosphere || "Cinematic").trim();
      const aiPrompt = [
        `Design acoustic synthesis parameters for this sound effect:`,
        `Prompt: "${prompt}" | Target Duration: ${durationSec}s | Intensity: ${intensity} | Atmosphere: ${atmosphere}.`,
        `Choose the closest category from: rain_thunder, ocean_waves, forest_ambience, spaceship_hum, scifi_machine, horror_drone, cinematic_impact, magical_chimes, footsteps, door_creak, mechanical, game_fx.`
      ].join("\n");
      const raw = await runMusicJsonAi(aiPrompt, SFX_DESIGN_SCHEMA);
      const validCats = /* @__PURE__ */ new Set([
        "rain_thunder",
        "ocean_waves",
        "forest_ambience",
        "spaceship_hum",
        "scifi_machine",
        "horror_drone",
        "cinematic_impact",
        "magical_chimes",
        "footsteps",
        "door_creak",
        "mechanical",
        "game_fx"
      ]);
      const spec = {
        title: raw.title || prompt.slice(0, 60),
        category: validCats.has(String(raw.category)) ? raw.category : "spaceship_hum",
        durationSec,
        intensity,
        baseFreqHz: Number(raw.baseFreqHz) || 110,
        brightness: Number(raw.brightness) || 0.5,
        reverbMix: Number(raw.reverbMix ?? 0.35),
        description: raw.description || prompt
      };
      const rendered = await renderSfxToMp3(spec);
      const meta = saveAudioToVault({
        buffer: rendered.mp3Buffer,
        title: spec.title,
        format: rendered.actualFormat,
        durationSec: rendered.durationSec,
        genre: "Sound Effects",
        mood: atmosphere,
        bpm: 100,
        musicalKey: "SFX",
        engineLabel: "Metis Acoustic DSP SFX Engine",
        sourceType: "sfx",
        folderId: "mfolder_beats",
        notes: spec.description,
        historyNote: `Synthesized ${durationSec}s SFX (${spec.category})`
      });
      res.json({ track: serializeTrack(meta), sfxSpec: spec });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Sound effect generation failed." });
    }
  });
  router.post("/editor/process", musicUpload.single("file"), async (req, res) => {
    try {
      const b = req.body ?? {};
      let inputPath = "";
      let baseTitle = "Edited Audio";
      if (req.file) {
        inputPath = req.file.path;
        baseTitle = req.file.originalname.replace(/\.[^.]+$/, "");
      } else if (b.trackId && isValidMusicId(String(b.trackId))) {
        const meta = getMusicTrack(String(b.trackId));
        if (!meta) {
          res.status(404).json({ error: "Source track not found." });
          return;
        }
        inputPath = resolveMusicPath(meta.storedFileName);
        baseTitle = meta.title;
      } else {
        res.status(400).json({ error: "Select a track or upload an audio file to edit." });
        return;
      }
      const outputFormat = ["mp3", "wav", "flac", "ogg"].includes(String(b.outputFormat)) ? String(b.outputFormat) : "mp3";
      const result = await processAudioEdit(inputPath, {
        trimStartSec: Number(b.trimStartSec) || 0,
        trimEndSec: b.trimEndSec ? Number(b.trimEndSec) : void 0,
        fadeInSec: Number(b.fadeInSec) || 0,
        fadeOutSec: Number(b.fadeOutSec) || 0,
        volumeDb: Number(b.volumeDb) || 0,
        speed: Number(b.speed) || 1,
        pitchSemitones: Number(b.pitchSemitones) || 0,
        reverse: String(b.reverse) === "true" || b.reverse === true,
        removeSilence: String(b.removeSilence) === "true" || b.removeSilence === true,
        loopCount: Number(b.loopCount) || 1,
        outputFormat
      });
      const saved = saveAudioToVault({
        buffer: result.buffer,
        title: String(b.title || `${baseTitle} (Edited)`).trim(),
        format: result.actualFormat,
        durationSec: result.durationSec,
        genre: "Edited Audio",
        mood: "Processed",
        engineLabel: "Metis FFmpeg DAW Engine",
        sourceType: "edited",
        parentTrackId: b.trackId ? String(b.trackId) : void 0,
        notes: result.summary,
        historyNote: result.summary
      });
      res.json({ track: serializeTrack(saved), summary: result.summary });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Audio edit failed." });
    } finally {
      cleanupTempFiles(req.file);
    }
  });
  router.post("/editor/mix", async (req, res) => {
    try {
      const b = req.body ?? {};
      const items = Array.isArray(b.tracks) ? b.tracks : [];
      if (items.length < 1) {
        res.status(400).json({ error: "Add at least one track to bounce or merge." });
        return;
      }
      const mode = b.mode === "concat" ? "concat" : "mix";
      const outputFormat = ["mp3", "wav", "flac", "ogg"].includes(String(b.outputFormat)) ? String(b.outputFormat) : "mp3";
      const resolvedTracks = [];
      for (const item of items) {
        const id = String(item.trackId || "");
        if (!isValidMusicId(id)) continue;
        const meta = getMusicTrack(id);
        if (!meta?.storedFileName) continue;
        const fp = resolveMusicPath(meta.storedFileName);
        if (fs6.existsSync(fp)) {
          resolvedTracks.push({
            filePath: fp,
            volume: Number(item.volume ?? 1),
            offsetSec: Math.max(0, Number(item.offsetSec) || 0),
            trimStartSec: item.trimStartSec ? Number(item.trimStartSec) : void 0,
            trimEndSec: item.trimEndSec ? Number(item.trimEndSec) : void 0
          });
        }
      }
      if (resolvedTracks.length === 0) {
        res.status(400).json({ error: "No valid tracks found for mixdown." });
        return;
      }
      const mixed = await mixMultitrackAudio(resolvedTracks, mode, outputFormat);
      const saved = saveAudioToVault({
        buffer: mixed.buffer,
        title: String(b.title || (mode === "concat" ? "Merged Track" : "Multitrack Mixdown")).trim(),
        format: mixed.actualFormat,
        durationSec: mixed.durationSec,
        genre: "Multitrack Mix",
        mood: "Produced",
        engineLabel: "Metis Multitrack DAW Engine",
        sourceType: "edited",
        notes: `${mode === "concat" ? "Merged" : "Mixed"} ${resolvedTracks.length} audio tracks.`,
        historyNote: `${mode === "concat" ? "Merged" : "Mixed"} ${resolvedTracks.length} tracks (${outputFormat.toUpperCase()})`
      });
      res.json({ track: serializeTrack(saved) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Multitrack mixdown failed." });
    }
  });
  router.post("/master", musicUpload.single("file"), async (req, res) => {
    try {
      const b = req.body ?? {};
      let inputPath = "";
      let baseTitle = "Mastered Track";
      let parentTrackId;
      if (req.file) {
        inputPath = req.file.path;
        baseTitle = req.file.originalname.replace(/\.[^.]+$/, "");
      } else if (b.trackId && isValidMusicId(String(b.trackId))) {
        const meta = getMusicTrack(String(b.trackId));
        if (!meta) {
          res.status(404).json({ error: "Track not found." });
          return;
        }
        inputPath = resolveMusicPath(meta.storedFileName);
        baseTitle = meta.title;
        parentTrackId = meta.id;
      } else {
        res.status(400).json({ error: "Select a track from My Music Library or upload audio to master." });
        return;
      }
      const profile = ["streaming", "podcast", "cinematic", "studio", "radio", "social"].includes(
        String(b.profile)
      ) ? String(b.profile) : "streaming";
      const outputFormat = b.outputFormat === "wav" ? "wav" : "mp3";
      const mastered = await processMasteringChain(inputPath, {
        profile,
        bassDb: b.bassDb !== void 0 ? Number(b.bassDb) : void 0,
        midDb: b.midDb !== void 0 ? Number(b.midDb) : void 0,
        trebleDb: b.trebleDb !== void 0 ? Number(b.trebleDb) : void 0,
        compression: b.compression !== void 0 ? Number(b.compression) : void 0,
        reverb: b.reverb !== void 0 ? Number(b.reverb) : void 0,
        delay: b.delay !== void 0 ? Number(b.delay) : void 0,
        noiseReduction: String(b.noiseReduction) === "true" || b.noiseReduction === true,
        stereoWidth: b.stereoWidth !== void 0 ? Number(b.stereoWidth) : void 0,
        vocalEnhance: String(b.vocalEnhance) === "true" || b.vocalEnhance === true,
        limiter: String(b.limiter) !== "false",
        outputFormat
      });
      const saved = saveAudioToVault({
        buffer: mastered.buffer,
        title: `${baseTitle} (${profile.charAt(0).toUpperCase() + profile.slice(1)} Master)`,
        format: mastered.actualFormat,
        durationSec: mastered.durationSec,
        genre: "Mastered",
        mood: profile,
        engineLabel: `Metis FFmpeg Mastering (${profile})`,
        sourceType: "mastered",
        parentTrackId,
        notes: mastered.chainSummary,
        historyNote: mastered.chainSummary
      });
      res.json({ track: serializeTrack(saved), chainSummary: mastered.chainSummary });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Mastering failed." });
    } finally {
      cleanupTempFiles(req.file);
    }
  });
  router.post("/remix", musicUpload.single("file"), async (req, res) => {
    try {
      const b = req.body ?? {};
      const rightsConfirmed = String(b.rightsConfirmed) === "true" || b.rightsConfirmed === true;
      if (!rightsConfirmed) {
        res.status(400).json({
          error: "Please confirm that you own or hold valid rights/licensing to remix this audio material."
        });
        return;
      }
      let originalTrack = null;
      if (req.file) {
        const origDur = await probeAudioDuration(req.file.path) || 10;
        const origExt = path7.extname(req.file.originalname).replace(".", "").toLowerCase();
        const safeFmt = ["mp3", "wav", "flac", "ogg", "m4a"].includes(origExt) ? origExt : "mp3";
        let origBuf;
        let finalOrigFmt = safeFmt;
        if (safeFmt === origExt) {
          origBuf = fs6.readFileSync(req.file.path);
        } else {
          const conv = await convertAudioBuffer({ inputPath: req.file.path, targetFormat: "mp3" });
          origBuf = conv.buffer;
          finalOrigFmt = conv.actualFormat;
        }
        originalTrack = saveAudioToVault({
          buffer: origBuf,
          title: `${req.file.originalname.replace(/\.[^.]+$/, "")} (Original)`,
          format: finalOrigFmt,
          durationSec: origDur,
          genre: "Original Upload",
          mood: "Preserved",
          engineLabel: "Preserved User Upload",
          sourceType: "uploaded",
          historyNote: "Preserved original upload prior to remixing"
        });
      } else if (b.trackId && isValidMusicId(String(b.trackId))) {
        originalTrack = getMusicTrack(String(b.trackId));
      }
      if (!originalTrack) {
        res.status(400).json({ error: "Upload an audio track or choose one from My Music Library." });
        return;
      }
      const mode = ["instrumental", "vocal_isolate", "tempo_shift", "genre_layer"].includes(String(b.mode)) ? String(b.mode) : "tempo_shift";
      const targetGenre = String(b.targetGenre || "Electronic").trim();
      const tempoFactor = Number(b.tempoFactor) || 1;
      const pitchSemitones = Number(b.pitchSemitones) || 0;
      let layerWav;
      if (mode === "genre_layer") {
        const layerSpec = await runMusicJsonAi(
          `Compose a rhythmic ${targetGenre} accompaniment layer (chords, bass, drums, subtle counter-melody) at ${Math.round((originalTrack.bpm || 110) * tempoFactor)} BPM in ${originalTrack.musicalKey || "C Minor"} to remix "${originalTrack.title}".`,
          COMPOSITION_SCHEMA
        );
        const norm = normalizeCompositionSpec(layerSpec, `${targetGenre} Layer`);
        const built = await renderCompositionToMp3AndMidi(norm);
        layerWav = built.mp3Buffer;
      }
      const remixed = await processRemixTransform({
        inputPath: resolveMusicPath(originalTrack.storedFileName),
        mode,
        tempoFactor,
        pitchSemitones,
        layerWavBuffer: layerWav
      });
      const savedRemix = saveAudioToVault({
        buffer: remixed.buffer,
        title: `${originalTrack.title.replace(/\s*\(Original\)$/i, "")} (${mode === "genre_layer" ? `${targetGenre} Remix` : mode.replace("_", " ")})`,
        format: remixed.actualFormat,
        durationSec: remixed.durationSec,
        genre: targetGenre,
        mood: "Remixed",
        bpm: Math.round((originalTrack.bpm || 110) * tempoFactor),
        musicalKey: originalTrack.musicalKey,
        engineLabel: "Metis AI Music Remixer",
        sourceType: "remix",
        parentTrackId: originalTrack.id,
        notes: remixed.summary,
        historyNote: remixed.summary
      });
      res.json({
        originalTrack: serializeTrack(originalTrack),
        remixTrack: serializeTrack(savedRemix),
        summary: remixed.summary
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Remix failed." });
    } finally {
      cleanupTempFiles(req.file);
    }
  });
  router.post("/assistant", async (req, res) => {
    try {
      const b = req.body ?? {};
      const message = String(b.message || "").trim();
      if (!message) {
        res.status(400).json({ error: "Enter a message for the AI Music Assistant." });
        return;
      }
      const history = Array.isArray(b.history) ? b.history.slice(-10) : [];
      const activeTrackId = String(b.activeTrackId || "").trim();
      const activeTrack = activeTrackId && isValidMusicId(activeTrackId) ? getMusicTrack(activeTrackId) : null;
      const plan = await runMusicJsonAi(
        [
          `User request: "${message}"`,
          activeTrack ? `Active project in studio: "${activeTrack.title}" (${activeTrack.genre}, ${activeTrack.bpm} BPM, ${activeTrack.musicalKey}, ${activeTrack.durationSec}s).` : "No active project selected yet.",
          history.length > 0 ? `Recent conversation:
${JSON.stringify(history)}` : "",
          `Decide intent:`,
          `- "compose": user wants to create/compose a melody, song, soundtrack, or add instruments.`,
          `- "beat": user wants a drum beat, hip-hop/EDM/trap/lo-fi groove.`,
          `- "lyrics": user wants song lyrics written or improved.`,
          `- "master": user wants to master/enhance the active audio track.`,
          `- "sfx": user wants a sound effect or ambient soundscape.`,
          `- "chat": user is asking about music theory, chord explanations, instrument suggestions, or general production advice (write the full helpful Markdown answer in "reply").`
        ].join("\n\n"),
        {
          type: Type2.OBJECT,
          properties: {
            intent: { type: Type2.STRING },
            title: { type: Type2.STRING },
            genre: { type: Type2.STRING },
            mood: { type: Type2.STRING },
            bpm: { type: Type2.INTEGER },
            key: { type: Type2.STRING },
            instrument: { type: Type2.STRING },
            masterProfile: { type: Type2.STRING },
            prompt: { type: Type2.STRING },
            reply: { type: Type2.STRING }
          },
          required: ["intent", "prompt"]
        }
      );
      if (plan.intent === "compose") {
        const rawSpec = await runMusicJsonAi(
          `Compose an original multi-track arrangement: ${plan.prompt}. Genre: ${plan.genre || "Cinematic"}, Mood: ${plan.mood || "Emotional"}, BPM: ${plan.bpm || 105}, Key: ${plan.key || "C Minor"}, Instrument: ${plan.instrument || "Piano"}.`,
          COMPOSITION_SCHEMA
        );
        const spec = normalizeCompositionSpec(rawSpec, plan.title || "Metis Composition");
        const rendered = await renderCompositionToMp3AndMidi(spec);
        const saved = saveAudioToVault({
          buffer: rendered.mp3Buffer,
          midiBuffer: rendered.midiBuffer,
          title: spec.title,
          format: rendered.actualFormat,
          durationSec: rendered.durationSec,
          genre: spec.genre,
          mood: spec.mood,
          bpm: spec.bpm,
          musicalKey: `${spec.key} ${spec.scale}`,
          engineLabel: "Metis AI Assistant Composer",
          sourceType: "composition",
          compositionSpec: spec,
          notes: spec.theoryNotes,
          historyNote: `Created via AI Music Assistant: "${message.slice(0, 70)}"`
        });
        res.json({
          reply: `I composed **"${saved.title}"** (${saved.bpm} BPM, ${saved.musicalKey}) with ${spec.sections.length} musical sections and exported both playable MP3 audio and a multi-track MIDI file.

${spec.theoryNotes ? `**Arrangement Notes:** ${spec.theoryNotes}` : ""}`,
          generatedTrack: serializeTrack(saved)
        });
        return;
      }
      if (plan.intent === "beat") {
        const rawBeat = await runMusicJsonAi(
          `Design a 16-step drum & 808 beat for: ${plan.prompt}. Genre: ${plan.genre || "Electronic"}, BPM: ${plan.bpm || 120}.`,
          BEAT_PATTERN_SCHEMA
        );
        const pattern = {
          title: rawBeat.title || plan.title || `${plan.genre || "Electronic"} Beat`,
          genre: plan.genre || "Electronic",
          bpm: plan.bpm || 120,
          swing: Number(rawBeat.swing) || 0.08,
          steps: 16,
          tracks: {
            kick: rawBeat.tracks?.kick || [0, 4, 8, 12],
            snare: rawBeat.tracks?.snare || [4, 12],
            clap: rawBeat.tracks?.clap || [4, 12],
            hihat: rawBeat.tracks?.hihat || [0, 2, 4, 6, 8, 10, 12, 14],
            openHat: rawBeat.tracks?.openHat || [14],
            perc: rawBeat.tracks?.perc || [7],
            bass808: rawBeat.tracks?.bass808 || [{ step: 0, midi: 36, velocity: 0.9 }]
          }
        };
        const rendered = await renderBeatPatternToMp3AndMidi(pattern, 4);
        const saved = saveAudioToVault({
          buffer: rendered.mp3Buffer,
          midiBuffer: rendered.midiBuffer,
          title: pattern.title,
          format: rendered.actualFormat,
          durationSec: rendered.durationSec,
          genre: pattern.genre,
          mood: plan.mood || "Energetic",
          bpm: pattern.bpm,
          musicalKey: "C Minor",
          engineLabel: "Metis AI Assistant Beat Engine",
          sourceType: "beat",
          folderId: "mfolder_beats",
          beatPattern: pattern,
          historyNote: `Created beat via AI Music Assistant (${pattern.bpm} BPM)`
        });
        res.json({
          reply: `I built **"${saved.title}"** at **${pattern.bpm} BPM** with a custom drum groove and 808 bassline\u2014ready to preview, open in Beat Maker, or download as MP3/MIDI.`,
          generatedTrack: serializeTrack(saved)
        });
        return;
      }
      if (plan.intent === "master" && activeTrack?.storedFileName) {
        const profile = plan.masterProfile || "streaming";
        const mastered = await processMasteringChain(resolveMusicPath(activeTrack.storedFileName), {
          profile
        });
        const saved = saveAudioToVault({
          buffer: mastered.buffer,
          title: `${activeTrack.title} (${profile} Master)`,
          format: mastered.actualFormat,
          durationSec: mastered.durationSec,
          genre: activeTrack.genre,
          mood: profile,
          bpm: activeTrack.bpm,
          musicalKey: activeTrack.musicalKey,
          engineLabel: `Metis FFmpeg Mastering (${profile})`,
          sourceType: "mastered",
          parentTrackId: activeTrack.id,
          notes: mastered.chainSummary,
          historyNote: mastered.chainSummary
        });
        res.json({
          reply: `Mastered **"${activeTrack.title}"** using the **${profile}** profile.

${mastered.chainSummary}`,
          generatedTrack: serializeTrack(saved)
        });
        return;
      }
      if (plan.intent === "sfx") {
        const raw = await runMusicJsonAi(
          `Design SFX synthesis parameters for: ${plan.prompt}.`,
          SFX_DESIGN_SCHEMA
        );
        const spec = {
          title: raw.title || plan.title || "Sound Effect",
          category: raw.category || "cinematic_impact",
          durationSec: Math.max(2, Math.min(12, Number(raw.durationSec) || 6)),
          intensity: 0.78,
          baseFreqHz: Number(raw.baseFreqHz) || 110,
          brightness: 0.5,
          reverbMix: 0.35,
          description: raw.description || plan.prompt
        };
        const rendered = await renderSfxToMp3(spec);
        const saved = saveAudioToVault({
          buffer: rendered.mp3Buffer,
          title: spec.title,
          format: rendered.actualFormat,
          durationSec: rendered.durationSec,
          genre: "Sound Effects",
          mood: "Atmospheric",
          engineLabel: "Metis Acoustic DSP SFX Engine",
          sourceType: "sfx",
          folderId: "mfolder_beats",
          notes: spec.description,
          historyNote: `Generated SFX via AI Music Assistant`
        });
        res.json({
          reply: `Synthesized sound effect **"${saved.title}"** (${saved.durationSec}s).`,
          generatedTrack: serializeTrack(saved)
        });
        return;
      }
      if (plan.intent === "lyrics") {
        const lyrics = await runMusicTextAi(
          `Write complete original song lyrics for: ${plan.prompt}. Include [Verse 1], [Chorus], [Verse 2], [Bridge], and [Outro].`,
          "You are Metis Music Studio's executive songwriter."
        );
        res.json({ reply: lyrics, generatedLyrics: lyrics });
        return;
      }
      const answer = plan.reply || await runMusicTextAi(
        `${activeTrack ? `Active Project Context: "${activeTrack.title}" (${activeTrack.genre}, ${activeTrack.bpm} BPM, ${activeTrack.musicalKey}, notes: ${activeTrack.notes || "none"})

` : ""}User Question: ${message}`
      );
      res.json({ reply: answer });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "AI Music Assistant failed." });
    }
  });
  return router;
}

// server/resumeRouter.ts
import { GoogleGenAI as GoogleGenAI3, ThinkingLevel } from "@google/genai";
import express4 from "express";
import multer3 from "multer";

// server/resumeEngine.ts
import {
  AlignmentType as AlignmentType2,
  BorderStyle as BorderStyle2,
  Document as DocxDocument,
  Packer as Packer2,
  Paragraph as Paragraph2,
  TabStopType,
  TextRun as TextRun2
} from "docx";
import mammoth3 from "mammoth";
import { PDFDocument as PDFDocument3, rgb as rgb2, StandardFonts as StandardFonts2 } from "pdf-lib";
var RESUME_INTEGRITY_RULES = `
STRICT FACTUAL INTEGRITY RULES (NON-NEGOTIABLE):
1. NEVER fabricate candidate details, employment history, academic degrees, GPA/CGPA, certifications, awards, or projects.
2. NEVER invent numerical metrics, percentages, user counts, or revenue figures unless explicitly provided by the user.
3. NEVER add unverified technical skills to the candidate's resume. Only organize, clarify, or refine skills the candidate actually listed or clearly demonstrated.
4. NEVER guarantee ATS passage, recruiter callbacks, or interview shortlisting. Clearly frame scores as internal heuristic assessments.
5. Avoid generic AI filler phrases ("results-driven", "passionate team player", "synergistic", "go-getter", "hardworking individual", "leveraging cutting-edge"). Write crisp, natural, concrete, achievement-oriented prose grounded strictly in the candidate's real work.
6. Preserve factual accuracy at all times. Improve presentation and clarity\u2014never manufacture qualifications.
`.trim();
function toPdfSafeText(input) {
  return String(input ?? "").replace(/[\u2018\u2019\u2032]/g, "'").replace(/[\u201C\u201D\u2033]/g, '"').replace(/[\u2013\u2014]/g, "-").replace(/\u2022/g, "-").replace(/\u2026/g, "...").replace(/\u00A0/g, " ").replace(/\u00B7/g, "|").replace(/[^\x09\x0A\x0D\x20-\x7E\xA1-\xFF]/g, " ").replace(/[ \t]+/g, " ").trim();
}
function hexToPdfRgb(hexColor) {
  const clean = cleanHexColor(hexColor, "1D4ED8");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return rgb2(r, g, b);
}
function sanitizeResumeFileName(title, ext) {
  const base = String(title || "Metis_Resume").replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9 _()-]/g, "").trim().replace(/\s+/g, "_").slice(0, 80);
  return `${base || "Metis_Resume"}.${ext}`;
}
async function extractTextFromUploadedFile(buffer, fileName, mimeType, aiClient) {
  const lowerName = (fileName || "").toLowerCase();
  const warnings = [];
  if (lowerName.endsWith(".pdf") || mimeType === "application/pdf") {
    let extractedPages = [];
    let pageCount = 0;
    try {
      const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
      const loadingTask = pdfjs.getDocument({
        data: new Uint8Array(buffer),
        useSystemFonts: true
      });
      const pdf = await loadingTask.promise;
      pageCount = pdf.numPages;
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        const items = content.items;
        let pageText = "";
        for (const item of items) {
          if (typeof item.str === "string") {
            pageText += item.str + (item.hasEOL ? "\n" : " ");
          }
        }
        extractedPages.push(pageText.trim());
      }
      await loadingTask.destroy();
    } catch (err) {
      warnings.push(
        `Standard PDF text layer extraction encountered an issue: ${err instanceof Error ? err.message : "unknown parser error"}.`
      );
    }
    let combined = extractedPages.join("\n\n").trim();
    let usedOcr = false;
    if (combined.length < 120 && buffer.length > 2048) {
      if (aiClient && buffer.length <= 12 * 1024 * 1024) {
        try {
          const ocrModels = [
            "gemini-3.5-flash-lite",
            "gemini-3.1-flash-lite",
            "gemini-4-hydrogen",
            "gemini-3.5-flash"
          ];
          let ocrText = "";
          let lastOcrErr = null;
          for (const ocrModel of ocrModels) {
            try {
              const ocrResp = await aiClient.models.generateContent({
                model: ocrModel,
                contents: {
                  parts: [
                    {
                      inlineData: {
                        mimeType: "application/pdf",
                        data: buffer.toString("base64")
                      }
                    },
                    {
                      text: "Transcribe ALL readable text from this document verbatim, preserving headings, dates, bullet points, contact info, and section structure. If any region is illegible or cut off, explicitly note [Unreadable section] instead of guessing."
                    }
                  ]
                }
              });
              ocrText = (ocrResp.text || "").trim();
              if (ocrText) break;
            } catch (err) {
              lastOcrErr = err;
            }
          }
          if (!ocrText && lastOcrErr) {
            throw lastOcrErr;
          }
          if (ocrText.length > combined.length) {
            combined = ocrText;
            usedOcr = true;
            warnings.push(
              "This PDF appeared to be scanned or image-based. Gemini OCR was used to extract its text\u2014please double-check dates, emails, and technical terms."
            );
          }
        } catch (ocrErr) {
          warnings.push(
            `Scanned PDF OCR fallback could not run (${ocrErr instanceof Error ? ocrErr.message : "OCR error"}). Please verify extracted content or upload a text-selectable PDF/DOCX.`
          );
        }
      } else {
        warnings.push(
          "Very little selectable text was found in this PDF. It may be scanned or image-based; verify all sections carefully."
        );
      }
    }
    if (!combined) {
      throw new Error(
        "No readable text could be extracted from this PDF. It may be password-protected, corrupted, or blank."
      );
    }
    return {
      text: combined,
      fileType: "pdf",
      pageCount: pageCount || void 0,
      usedOcr,
      warnings
    };
  }
  if (lowerName.endsWith(".docx") || mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    try {
      const result = await mammoth3.extractRawText({ buffer });
      const text2 = (result.value || "").trim();
      for (const msg of result.messages || []) {
        if (msg.message) warnings.push(`DOCX parser note: ${msg.message}`);
      }
      if (!text2) {
        throw new Error(
          "The DOCX file contained no readable text. Check whether content is embedded solely as images or text boxes."
        );
      }
      return { text: text2, fileType: "docx", usedOcr: false, warnings };
    } catch (err) {
      throw new Error(
        `Could not parse DOCX document: ${err instanceof Error ? err.message : "invalid Word file"}`
      );
    }
  }
  if (lowerName.endsWith(".txt") || mimeType === "text/plain") {
    const text2 = buffer.toString("utf8").replace(/^\uFEFF/, "").trim();
    if (!text2) {
      throw new Error("The uploaded TXT file is empty.");
    }
    return { text: text2, fileType: "txt", usedOcr: false, warnings };
  }
  throw new Error("Unsupported file type. Please upload a PDF, DOCX, or TXT file.");
}
function formatResumeAsPlainText(resume) {
  const lines = [];
  const p = resume.personal || {};
  if (p.fullName) lines.push(p.fullName.toUpperCase());
  if (p.headline) lines.push(p.headline);
  const contacts = [p.email, p.phone, p.location, p.linkedin, p.github, p.portfolio, p.otherLink].map((x) => (x || "").trim()).filter(Boolean);
  if (contacts.length) lines.push(contacts.join(" | "));
  lines.push("");
  const order = Array.isArray(resume.sectionOrder) && resume.sectionOrder.length ? resume.sectionOrder : ["summary", "experience", "projects", "skills", "education", "certifications", "additional"];
  const renderSection = (key) => {
    if (key === "summary" && resume.summary?.trim()) {
      lines.push("PROFESSIONAL SUMMARY");
      lines.push("------------------------------------------------------------");
      lines.push(resume.summary.trim());
      lines.push("");
    } else if (key === "experience" && resume.experience?.length) {
      lines.push("WORK EXPERIENCE");
      lines.push("------------------------------------------------------------");
      for (const exp of resume.experience) {
        lines.push(
          `${exp.jobTitle || "Role"} \u2014 ${exp.company || "Company"}${exp.location ? ` (${exp.location})` : ""} | ${exp.duration || ""}`.trim()
        );
        const bullets = exp.bullets?.length ? exp.bullets : [exp.responsibilities, exp.achievements].filter(Boolean);
        for (const b of bullets) {
          if (b?.trim()) lines.push(`  \u2022 ${b.trim()}`);
        }
        if (exp.technologies?.trim()) {
          lines.push(`  Technologies: ${exp.technologies.trim()}`);
        }
        lines.push("");
      }
    } else if (key === "projects" && resume.projects?.length) {
      lines.push("PROJECTS");
      lines.push("------------------------------------------------------------");
      for (const proj of resume.projects) {
        const header = `${proj.name || "Project"}${proj.duration ? ` | ${proj.duration}` : ""}`;
        lines.push(header);
        const links = [proj.githubUrl, proj.liveUrl].filter(Boolean).join(" | ");
        if (links) lines.push(`  Links: ${links}`);
        const bullets = proj.bullets?.length ? proj.bullets : [proj.description, proj.contribution, proj.functionalities].filter(Boolean);
        for (const b of bullets) {
          if (b?.trim()) lines.push(`  \u2022 ${b.trim()}`);
        }
        if (proj.technologies?.trim()) {
          lines.push(`  Tech Stack: ${proj.technologies.trim()}`);
        }
        lines.push("");
      }
    } else if (key === "skills" && resume.skills) {
      const skillRows = [
        ["Programming Languages", resume.skills.languages || []],
        ["Frameworks & Libraries", resume.skills.frameworks || []],
        ["Databases", resume.skills.databases || []],
        ["Cloud & Infrastructure", resume.skills.cloud || []],
        ["Developer Tools", resume.skills.tools || []],
        ["Core CS Concepts", resume.skills.csConcepts || []],
        ["Other Technologies", resume.skills.other || []]
      ].filter(([, arr]) => arr.length > 0);
      if (skillRows.length) {
        lines.push("TECHNICAL SKILLS");
        lines.push("------------------------------------------------------------");
        for (const [label, arr] of skillRows) {
          lines.push(`${label}: ${arr.join(", ")}`);
        }
        lines.push("");
      }
    } else if (key === "education" && resume.education?.length) {
      lines.push("EDUCATION");
      lines.push("------------------------------------------------------------");
      for (const ed of resume.education) {
        const years = [ed.startYear, ed.graduationYear].filter(Boolean).join(" \u2013 ");
        lines.push(
          `${ed.degree || "Degree"}${ed.branch ? ` in ${ed.branch}` : ""} \u2014 ${ed.institution || "Institution"}${years ? ` | ${years}` : ""}`
        );
        if (ed.grade?.trim()) lines.push(`  Grade / CGPA: ${ed.grade.trim()}`);
        if (ed.coursework?.trim()) lines.push(`  Relevant Coursework: ${ed.coursework.trim()}`);
        if (ed.achievements?.trim()) lines.push(`  Achievements: ${ed.achievements.trim()}`);
        lines.push("");
      }
    } else if (key === "certifications" && resume.certifications?.length) {
      lines.push("CERTIFICATIONS & ACHIEVEMENTS");
      lines.push("------------------------------------------------------------");
      for (const cert of resume.certifications) {
        lines.push(
          `\u2022 ${cert.title || "Certification"}${cert.issuer ? ` \u2014 ${cert.issuer}` : ""}${cert.date ? ` (${cert.date})` : ""}${cert.details ? `: ${cert.details}` : ""}`
        );
      }
      lines.push("");
    } else if (key === "additional" && resume.additionalSections?.length) {
      for (const sec of resume.additionalSections) {
        if (!sec.items?.length) continue;
        lines.push((sec.title || sec.kind || "ADDITIONAL").toUpperCase());
        lines.push("------------------------------------------------------------");
        for (const item of sec.items) {
          lines.push(
            `${item.heading || ""}${item.subheading ? ` \u2014 ${item.subheading}` : ""}${item.date ? ` | ${item.date}` : ""}`.trim()
          );
          for (const b of item.bullets || []) {
            if (b?.trim()) lines.push(`  \u2022 ${b.trim()}`);
          }
        }
        lines.push("");
      }
    }
  };
  for (const key of order) renderSection(key);
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}
function wrapPdfLines(text2, font, fontSize, maxWidth) {
  const safe = toPdfSafeText(text2);
  if (!safe) return [];
  const words = safe.split(/\s+/);
  const out = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      line = candidate;
    } else {
      if (line) out.push(line);
      if (font.widthOfTextAtSize(word, fontSize) > maxWidth) {
        let chunk = "";
        for (const ch of word) {
          if (font.widthOfTextAtSize(chunk + ch, fontSize) <= maxWidth) {
            chunk += ch;
          } else {
            if (chunk) out.push(chunk);
            chunk = ch;
          }
        }
        line = chunk;
      } else {
        line = word;
      }
    }
  }
  if (line) out.push(line);
  return out;
}
async function exportResumeToPdf(resume) {
  const pdfDoc = await PDFDocument3.create();
  pdfDoc.setTitle(toPdfSafeText(resume.title || resume.personal?.fullName || "Resume"));
  pdfDoc.setAuthor(toPdfSafeText(resume.personal?.fullName || "Metis Resume Studio"));
  pdfDoc.setCreator("Metis Resume Studio");
  pdfDoc.setProducer("Metis Resume Studio PDF Engine");
  const style = resume.style || {};
  const isSerif = style.fontFamily === "georgia" || style.fontFamily === "source-serif";
  const isMono = style.fontFamily === "ibm-mono";
  const regularFont = await pdfDoc.embedFont(
    isSerif ? StandardFonts2.TimesRoman : isMono ? StandardFonts2.Courier : StandardFonts2.Helvetica
  );
  const boldFont = await pdfDoc.embedFont(
    isSerif ? StandardFonts2.TimesRomanBold : isMono ? StandardFonts2.CourierBold : StandardFonts2.HelveticaBold
  );
  const italicFont = await pdfDoc.embedFont(
    isSerif ? StandardFonts2.TimesRomanItalic : isMono ? StandardFonts2.CourierOblique : StandardFonts2.HelveticaOblique
  );
  const pageWidth = 612;
  const pageHeight = 792;
  const compactScale = style.onePageMode ? 0.92 : 1;
  const margin = Math.max(32, Math.min(68, (style.marginIn || 0.6) * 72 * (style.onePageMode ? 0.88 : 1)));
  const contentWidth = pageWidth - margin * 2;
  const bodySize = Math.max(8.5, Math.min(11.5, (style.fontSizePt || 10.5) * compactScale));
  const lineH = bodySize * Math.max(1.18, Math.min(1.55, (style.lineSpacing || 1.35) * (style.onePageMode ? 0.93 : 1)));
  const accent = hexToPdfRgb(style.accentColor || "#1D4ED8");
  const ink = rgb2(0.08, 0.1, 0.14);
  const muted = rgb2(0.32, 0.37, 0.45);
  const ruleGray = rgb2(0.82, 0.86, 0.91);
  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;
  const ensureSpace = (needed) => {
    if (y - needed < margin) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
  };
  const p = resume.personal || {};
  const fullName = toPdfSafeText(p.fullName || resume.title || "Candidate Resume");
  const nameSize = Math.min(22, bodySize * 1.95);
  const isModernHeader = style.templateId === "modern-professional" || style.templateId === "modern-contemporary" || style.templateId === "spec-frontend";
  if (isModernHeader) {
    const bandHeight = p.headline ? 62 : 48;
    page.drawRectangle({
      x: margin,
      y: y - bandHeight + 10,
      width: contentWidth,
      height: bandHeight,
      color: rgb2(0.95, 0.97, 1),
      borderColor: accent,
      borderWidth: 0.75
    });
    page.drawText(fullName, {
      x: margin + 12,
      y: y - 12,
      size: nameSize,
      font: boldFont,
      color: accent
    });
    let hy = y - 12 - nameSize * 0.85;
    if (p.headline?.trim()) {
      page.drawText(toPdfSafeText(p.headline), {
        x: margin + 12,
        y: hy,
        size: bodySize + 0.5,
        font: regularFont,
        color: ink
      });
      hy -= lineH;
    }
    const contactParts = [p.email, p.phone, p.location, p.linkedin, p.github, p.portfolio, p.otherLink].map(toPdfSafeText).filter(Boolean);
    if (contactParts.length) {
      const contactLines = wrapPdfLines(contactParts.join("  |  "), regularFont, bodySize - 1, contentWidth - 24);
      for (const cl of contactLines.slice(0, 2)) {
        page.drawText(cl, {
          x: margin + 12,
          y: hy,
          size: bodySize - 1,
          font: regularFont,
          color: muted
        });
        hy -= bodySize + 1;
      }
    }
    y = y - bandHeight - 6;
  } else {
    page.drawText(fullName, {
      x: margin,
      y: y - nameSize + 4,
      size: nameSize,
      font: boldFont,
      color: ink
    });
    y -= nameSize + 4;
    if (p.headline?.trim()) {
      page.drawText(toPdfSafeText(p.headline), {
        x: margin,
        y,
        size: bodySize + 0.8,
        font: italicFont,
        color: accent
      });
      y -= lineH + 1;
    }
    const contactParts = [p.email, p.phone, p.location, p.linkedin, p.github, p.portfolio, p.otherLink].map(toPdfSafeText).filter(Boolean);
    if (contactParts.length) {
      const cLines = wrapPdfLines(contactParts.join("  |  "), regularFont, bodySize - 0.8, contentWidth);
      for (const cl of cLines) {
        page.drawText(cl, { x: margin, y, size: bodySize - 0.8, font: regularFont, color: muted });
        y -= lineH * 0.92;
      }
    }
    page.drawLine({
      start: { x: margin, y: y + 3 },
      end: { x: margin + contentWidth, y: y + 3 },
      thickness: 1,
      color: accent
    });
    y -= 10;
  }
  const drawSectionHeading = (title) => {
    ensureSpace(lineH * 3);
    y -= 4;
    const label = toPdfSafeText(title).toUpperCase();
    const hSize = bodySize + 1;
    if (style.headingStyle === "left-bar") {
      page.drawRectangle({
        x: margin,
        y: y - 2,
        width: 3,
        height: hSize + 2,
        color: accent
      });
      page.drawText(label, { x: margin + 8, y, size: hSize, font: boldFont, color: accent });
      y -= lineH + 2;
    } else if (style.headingStyle === "minimal") {
      page.drawText(label, { x: margin, y, size: hSize, font: boldFont, color: accent });
      y -= lineH + 1;
    } else {
      page.drawText(label, { x: margin, y, size: hSize, font: boldFont, color: accent });
      y -= 4;
      page.drawLine({
        start: { x: margin, y },
        end: { x: margin + contentWidth, y },
        thickness: style.headingStyle === "caps-clean" ? 0.9 : 0.6,
        color: style.headingStyle === "caps-clean" ? accent : ruleGray
      });
      y -= lineH * 0.95;
    }
  };
  const drawTitleWithRightDate = (leftText, rightText, subtitle) => {
    ensureSpace(lineH * 2.2);
    const leftSafe = toPdfSafeText(leftText);
    const rightSafe = toPdfSafeText(rightText);
    const rightW = rightSafe ? regularFont.widthOfTextAtSize(rightSafe, bodySize - 0.6) : 0;
    const availLeft = contentWidth - rightW - (rightW > 0 ? 12 : 0);
    const wrappedLeft = wrapPdfLines(leftSafe, boldFont, bodySize + 0.2, availLeft);
    if (wrappedLeft.length) {
      page.drawText(wrappedLeft[0], { x: margin, y, size: bodySize + 0.2, font: boldFont, color: ink });
      if (rightSafe) {
        page.drawText(rightSafe, {
          x: margin + contentWidth - rightW,
          y,
          size: bodySize - 0.6,
          font: regularFont,
          color: muted
        });
      }
      y -= lineH;
      for (let i = 1; i < wrappedLeft.length; i++) {
        ensureSpace(lineH);
        page.drawText(wrappedLeft[i], { x: margin, y, size: bodySize + 0.2, font: boldFont, color: ink });
        y -= lineH;
      }
    }
    if (subtitle?.trim()) {
      for (const sl of wrapPdfLines(subtitle, italicFont, bodySize - 0.4, contentWidth)) {
        ensureSpace(lineH);
        page.drawText(sl, { x: margin, y, size: bodySize - 0.4, font: italicFont, color: muted });
        y -= lineH * 0.95;
      }
    }
  };
  const drawBullet = (text2) => {
    const wrapped = wrapPdfLines(text2, regularFont, bodySize, contentWidth - 14);
    for (let i = 0; i < wrapped.length; i++) {
      ensureSpace(lineH);
      if (i === 0) {
        page.drawText("-", { x: margin + 4, y, size: bodySize, font: boldFont, color: accent });
      }
      page.drawText(wrapped[i], { x: margin + 14, y, size: bodySize, font: regularFont, color: ink });
      y -= lineH;
    }
  };
  const order = Array.isArray(resume.sectionOrder) && resume.sectionOrder.length ? resume.sectionOrder : ["summary", "experience", "projects", "skills", "education", "certifications", "additional"];
  for (const key of order) {
    if (key === "summary" && resume.summary?.trim()) {
      drawSectionHeading("Professional Summary");
      for (const sl of wrapPdfLines(resume.summary, regularFont, bodySize, contentWidth)) {
        ensureSpace(lineH);
        page.drawText(sl, { x: margin, y, size: bodySize, font: regularFont, color: ink });
        y -= lineH;
      }
      y -= 3;
    } else if (key === "experience" && resume.experience?.length) {
      drawSectionHeading("Work Experience");
      for (const exp of resume.experience) {
        const heading = [exp.jobTitle, exp.company].filter(Boolean).join(" \u2014 ");
        drawTitleWithRightDate(heading || "Experience", exp.duration || "", exp.location || "");
        const bullets = exp.bullets?.length ? exp.bullets : [exp.responsibilities, exp.achievements].filter(Boolean);
        for (const b of bullets) {
          if (b?.trim()) drawBullet(b);
        }
        if (exp.technologies?.trim()) {
          for (const tl of wrapPdfLines(`Technologies: ${exp.technologies}`, italicFont, bodySize - 0.6, contentWidth - 14)) {
            ensureSpace(lineH);
            page.drawText(tl, { x: margin + 14, y, size: bodySize - 0.6, font: italicFont, color: muted });
            y -= lineH * 0.92;
          }
        }
        y -= 4;
      }
    } else if (key === "projects" && resume.projects?.length) {
      drawSectionHeading("Projects");
      for (const proj of resume.projects) {
        const links = [proj.githubUrl, proj.liveUrl].filter(Boolean).join(" | ");
        drawTitleWithRightDate(proj.name || "Project", proj.duration || "", links);
        const bullets = proj.bullets?.length ? proj.bullets : [proj.description, proj.contribution, proj.functionalities].filter(Boolean);
        for (const b of bullets) {
          if (b?.trim()) drawBullet(b);
        }
        if (proj.technologies?.trim()) {
          for (const tl of wrapPdfLines(`Tech Stack: ${proj.technologies}`, italicFont, bodySize - 0.6, contentWidth - 14)) {
            ensureSpace(lineH);
            page.drawText(tl, { x: margin + 14, y, size: bodySize - 0.6, font: italicFont, color: muted });
            y -= lineH * 0.92;
          }
        }
        y -= 4;
      }
    } else if (key === "skills" && resume.skills) {
      const rows = [
        ["Languages", resume.skills.languages || []],
        ["Frameworks", resume.skills.frameworks || []],
        ["Databases", resume.skills.databases || []],
        ["Cloud", resume.skills.cloud || []],
        ["Developer Tools", resume.skills.tools || []],
        ["Core CS Concepts", resume.skills.csConcepts || []],
        ["Other", resume.skills.other || []]
      ].filter(([, list]) => list.length > 0);
      if (rows.length) {
        drawSectionHeading("Technical Skills");
        for (const [label, list] of rows) {
          const full = `${label}: ${list.join(", ")}`;
          const wrapped = wrapPdfLines(full, regularFont, bodySize, contentWidth);
          for (let i = 0; i < wrapped.length; i++) {
            ensureSpace(lineH);
            if (i === 0) {
              const prefix = `${label}: `;
              const prefixW = boldFont.widthOfTextAtSize(prefix, bodySize);
              page.drawText(prefix, { x: margin, y, size: bodySize, font: boldFont, color: ink });
              const rest = wrapped[0].slice(prefix.length);
              page.drawText(rest, { x: margin + prefixW, y, size: bodySize, font: regularFont, color: ink });
            } else {
              page.drawText(wrapped[i], { x: margin + 10, y, size: bodySize, font: regularFont, color: ink });
            }
            y -= lineH;
          }
        }
        y -= 3;
      }
    } else if (key === "education" && resume.education?.length) {
      drawSectionHeading("Education");
      for (const ed of resume.education) {
        const years = [ed.startYear, ed.graduationYear].filter(Boolean).join(" - ");
        const degreeLine = `${ed.degree || "Degree"}${ed.branch ? ` in ${ed.branch}` : ""}`;
        drawTitleWithRightDate(ed.institution || "Institution", years, `${degreeLine}${ed.grade ? `  |  ${ed.grade}` : ""}`);
        if (ed.coursework?.trim()) drawBullet(`Relevant Coursework: ${ed.coursework}`);
        if (ed.achievements?.trim()) drawBullet(`Academic Achievements: ${ed.achievements}`);
        y -= 3;
      }
    } else if (key === "certifications" && resume.certifications?.length) {
      drawSectionHeading("Certifications & Achievements");
      for (const cert of resume.certifications) {
        const line = `${cert.title || ""}${cert.issuer ? ` \u2014 ${cert.issuer}` : ""}${cert.date ? ` (${cert.date})` : ""}${cert.details ? `: ${cert.details}` : ""}`;
        if (line.trim()) drawBullet(line);
      }
      y -= 3;
    } else if (key === "additional" && resume.additionalSections?.length) {
      for (const sec of resume.additionalSections) {
        if (!sec.items?.length) continue;
        drawSectionHeading(sec.title || sec.kind || "Additional");
        for (const item of sec.items) {
          if (item.heading || item.subheading) {
            drawTitleWithRightDate(item.heading || item.subheading, item.date || "", item.heading ? item.subheading : "");
          }
          for (const b of item.bullets || []) {
            if (b?.trim()) drawBullet(b);
          }
          y -= 2;
        }
      }
    }
  }
  const pdfBytes = await pdfDoc.save();
  const buffer = Buffer.from(pdfBytes);
  const validation = await validateDocumentBuffer(buffer, "pdf");
  if (!validation.valid) {
    throw new Error(`Generated PDF failed integrity check: ${validation.errors.join("; ")}`);
  }
  return {
    buffer,
    validation,
    fileName: sanitizeResumeFileName(resume.title || resume.personal?.fullName || "Resume", "pdf")
  };
}
function resolveDocxFontName(fontFamily) {
  switch (fontFamily) {
    case "georgia":
      return "Georgia";
    case "source-serif":
      return "Cambria";
    case "ibm-mono":
      return "Consolas";
    case "plus-jakarta":
    case "dm-sans":
      return "Calibri";
    default:
      return "Arial";
  }
}
async function exportResumeToDocx(resume) {
  const style = resume.style || {};
  const fontName = resolveDocxFontName(style.fontFamily || "helvetica");
  const accentHex = cleanHexColor(style.accentColor || "#1D4ED8", "1D4ED8");
  const bodyHalfPt = Math.round(Math.max(17, Math.min(24, (style.fontSizePt || 10.5) * 2)));
  const marginTwips = Math.round(Math.max(0.45, Math.min(0.95, style.marginIn || 0.6)) * 1440);
  const lineTwips = Math.round(Math.max(240, Math.min(360, (style.lineSpacing || 1.3) * 230)));
  const children = [];
  const p = resume.personal || {};
  children.push(
    new Paragraph2({
      spacing: { after: 60 },
      children: [
        new TextRun2({
          text: cleanXmlText(p.fullName || resume.title || "Candidate Resume"),
          bold: true,
          size: bodyHalfPt + 14,
          font: fontName,
          color: accentHex
        })
      ]
    })
  );
  if (p.headline?.trim()) {
    children.push(
      new Paragraph2({
        spacing: { after: 60 },
        children: [
          new TextRun2({
            text: cleanXmlText(p.headline),
            italics: true,
            size: bodyHalfPt + 2,
            font: fontName,
            color: "334155"
          })
        ]
      })
    );
  }
  const contacts = [p.email, p.phone, p.location, p.linkedin, p.github, p.portfolio, p.otherLink].map((x) => cleanXmlText(x).trim()).filter(Boolean);
  if (contacts.length) {
    children.push(
      new Paragraph2({
        spacing: { after: 140 },
        border: {
          bottom: { style: BorderStyle2.SINGLE, size: 8, color: accentHex, space: 6 }
        },
        children: [
          new TextRun2({
            text: contacts.join("  |  "),
            size: bodyHalfPt - 2,
            font: fontName,
            color: "475569"
          })
        ]
      })
    );
  }
  const addSectionHeading = (label) => {
    children.push(
      new Paragraph2({
        spacing: { before: 180, after: 80 },
        border: style.headingStyle === "minimal" ? void 0 : {
          bottom: { style: BorderStyle2.SINGLE, size: 6, color: accentHex, space: 3 }
        },
        children: [
          new TextRun2({
            text: cleanXmlText(label).toUpperCase(),
            bold: true,
            size: bodyHalfPt + 2,
            font: fontName,
            color: accentHex
          })
        ]
      })
    );
  };
  const addEntryHeader = (left, right, subtitle) => {
    const runs = [
      new TextRun2({
        text: cleanXmlText(left),
        bold: true,
        size: bodyHalfPt,
        font: fontName,
        color: "0F172A"
      })
    ];
    if (right?.trim()) {
      runs.push(
        new TextRun2({
          text: `	${cleanXmlText(right)}`,
          size: bodyHalfPt - 1,
          font: fontName,
          color: "475569"
        })
      );
    }
    children.push(
      new Paragraph2({
        spacing: { before: 80, after: subtitle?.trim() ? 20 : 40, line: lineTwips },
        tabStops: [{ type: TabStopType.RIGHT, position: 12240 - marginTwips * 2 }],
        children: runs
      })
    );
    if (subtitle?.trim()) {
      children.push(
        new Paragraph2({
          spacing: { after: 40, line: lineTwips },
          children: [
            new TextRun2({
              text: cleanXmlText(subtitle),
              italics: true,
              size: bodyHalfPt - 1,
              font: fontName,
              color: "475569"
            })
          ]
        })
      );
    }
  };
  const addBullet = (text2) => {
    const clean = cleanXmlText(text2).trim();
    if (!clean) return;
    children.push(
      new Paragraph2({
        spacing: { after: 40, line: lineTwips },
        indent: { left: 320, hanging: 180 },
        children: [
          new TextRun2({ text: "\u2022  ", bold: true, size: bodyHalfPt, font: fontName, color: accentHex }),
          new TextRun2({ text: clean, size: bodyHalfPt, font: fontName, color: "1E293B" })
        ]
      })
    );
  };
  const order = Array.isArray(resume.sectionOrder) && resume.sectionOrder.length ? resume.sectionOrder : ["summary", "experience", "projects", "skills", "education", "certifications", "additional"];
  for (const key of order) {
    if (key === "summary" && resume.summary?.trim()) {
      addSectionHeading("Professional Summary");
      children.push(
        new Paragraph2({
          spacing: { after: 80, line: lineTwips },
          children: [
            new TextRun2({
              text: cleanXmlText(resume.summary),
              size: bodyHalfPt,
              font: fontName,
              color: "1E293B"
            })
          ]
        })
      );
    } else if (key === "experience" && resume.experience?.length) {
      addSectionHeading("Work Experience");
      for (const exp of resume.experience) {
        const heading = [exp.jobTitle, exp.company].filter(Boolean).join(" \u2014 ");
        addEntryHeader(heading || "Experience", exp.duration || "", exp.location || "");
        const bullets = exp.bullets?.length ? exp.bullets : [exp.responsibilities, exp.achievements].filter(Boolean);
        for (const b of bullets) addBullet(b);
        if (exp.technologies?.trim()) {
          children.push(
            new Paragraph2({
              spacing: { after: 60 },
              indent: { left: 320 },
              children: [
                new TextRun2({
                  text: `Technologies: ${cleanXmlText(exp.technologies)}`,
                  italics: true,
                  size: bodyHalfPt - 2,
                  font: fontName,
                  color: "475569"
                })
              ]
            })
          );
        }
      }
    } else if (key === "projects" && resume.projects?.length) {
      addSectionHeading("Projects");
      for (const proj of resume.projects) {
        const links = [proj.githubUrl, proj.liveUrl].filter(Boolean).join(" | ");
        addEntryHeader(proj.name || "Project", proj.duration || "", links);
        const bullets = proj.bullets?.length ? proj.bullets : [proj.description, proj.contribution, proj.functionalities].filter(Boolean);
        for (const b of bullets) addBullet(b);
        if (proj.technologies?.trim()) {
          children.push(
            new Paragraph2({
              spacing: { after: 60 },
              indent: { left: 320 },
              children: [
                new TextRun2({
                  text: `Tech Stack: ${cleanXmlText(proj.technologies)}`,
                  italics: true,
                  size: bodyHalfPt - 2,
                  font: fontName,
                  color: "475569"
                })
              ]
            })
          );
        }
      }
    } else if (key === "skills" && resume.skills) {
      const rows = [
        ["Programming Languages", resume.skills.languages || []],
        ["Frameworks & Libraries", resume.skills.frameworks || []],
        ["Databases", resume.skills.databases || []],
        ["Cloud & Infrastructure", resume.skills.cloud || []],
        ["Developer Tools", resume.skills.tools || []],
        ["Core CS Concepts", resume.skills.csConcepts || []],
        ["Other Technologies", resume.skills.other || []]
      ].filter(([, arr]) => arr.length > 0);
      if (rows.length) {
        addSectionHeading("Technical Skills");
        for (const [label, arr] of rows) {
          children.push(
            new Paragraph2({
              spacing: { after: 45, line: lineTwips },
              children: [
                new TextRun2({
                  text: `${label}: `,
                  bold: true,
                  size: bodyHalfPt,
                  font: fontName,
                  color: "0F172A"
                }),
                new TextRun2({
                  text: cleanXmlText(arr.join(", ")),
                  size: bodyHalfPt,
                  font: fontName,
                  color: "1E293B"
                })
              ]
            })
          );
        }
      }
    } else if (key === "education" && resume.education?.length) {
      addSectionHeading("Education");
      for (const ed of resume.education) {
        const years = [ed.startYear, ed.graduationYear].filter(Boolean).join(" \u2013 ");
        const degreeSub = `${ed.degree || "Degree"}${ed.branch ? ` in ${ed.branch}` : ""}${ed.grade ? `  |  ${ed.grade}` : ""}`;
        addEntryHeader(ed.institution || "Institution", years, degreeSub);
        if (ed.coursework?.trim()) addBullet(`Relevant Coursework: ${ed.coursework}`);
        if (ed.achievements?.trim()) addBullet(`Academic Achievements: ${ed.achievements}`);
      }
    } else if (key === "certifications" && resume.certifications?.length) {
      addSectionHeading("Certifications & Achievements");
      for (const cert of resume.certifications) {
        const text2 = `${cert.title || ""}${cert.issuer ? ` \u2014 ${cert.issuer}` : ""}${cert.date ? ` (${cert.date})` : ""}${cert.details ? `: ${cert.details}` : ""}`;
        addBullet(text2);
      }
    } else if (key === "additional" && resume.additionalSections?.length) {
      for (const sec of resume.additionalSections) {
        if (!sec.items?.length) continue;
        addSectionHeading(sec.title || sec.kind || "Additional");
        for (const item of sec.items) {
          if (item.heading || item.subheading) {
            addEntryHeader(item.heading || item.subheading, item.date || "", item.heading ? item.subheading : "");
          }
          for (const b of item.bullets || []) addBullet(b);
        }
      }
    }
  }
  const doc = new DocxDocument({
    creator: "Metis Resume Studio",
    title: cleanXmlText(resume.title || resume.personal?.fullName || "Resume"),
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: marginTwips,
              bottom: marginTwips,
              left: marginTwips,
              right: marginTwips
            }
          }
        },
        children
      }
    ]
  });
  const buffer = await Packer2.toBuffer(doc);
  const validation = await validateDocumentBuffer(buffer, "docx");
  if (!validation.valid) {
    throw new Error(`Generated DOCX failed integrity check: ${validation.errors.join("; ")}`);
  }
  return {
    buffer,
    validation,
    fileName: sanitizeResumeFileName(resume.title || resume.personal?.fullName || "Resume", "docx")
  };
}
async function exportResumeToTxt(resume) {
  const txt = formatResumeAsPlainText(resume);
  const buffer = Buffer.from(txt, "utf8");
  const validation = await validateDocumentBuffer(buffer, "txt");
  return {
    buffer,
    validation,
    fileName: sanitizeResumeFileName(resume.title || resume.personal?.fullName || "Resume", "txt")
  };
}
async function exportCoverLetterToPdf(params) {
  const pdfDoc = await PDFDocument3.create();
  pdfDoc.setTitle(toPdfSafeText(params.title || "Cover Letter"));
  pdfDoc.setCreator("Metis Resume Studio");
  const regular = await pdfDoc.embedFont(StandardFonts2.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts2.HelveticaBold);
  const pageWidth = 612;
  const pageHeight = 792;
  const margin = 60;
  const maxWidth = pageWidth - margin * 2;
  const accent = rgb2(0.11, 0.31, 0.85);
  const ink = rgb2(0.09, 0.12, 0.18);
  const muted = rgb2(0.35, 0.4, 0.48);
  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;
  if (params.senderName?.trim()) {
    page.drawText(toPdfSafeText(params.senderName), { x: margin, y, size: 16, font: bold, color: accent });
    y -= 20;
  }
  if (params.senderContact?.trim()) {
    page.drawText(toPdfSafeText(params.senderContact), { x: margin, y, size: 9.5, font: regular, color: muted });
    y -= 14;
  }
  page.drawLine({
    start: { x: margin, y },
    end: { x: margin + maxWidth, y },
    thickness: 0.8,
    color: accent
  });
  y -= 24;
  const paragraphs = String(params.content || "").split(/\r?\n/);
  for (const para of paragraphs) {
    if (!para.trim()) {
      y -= 10;
      continue;
    }
    const lines = wrapPdfLines(para, regular, 10.5, maxWidth);
    for (const line of lines) {
      if (y < margin + 16) {
        page = pdfDoc.addPage([pageWidth, pageHeight]);
        y = pageHeight - margin;
      }
      page.drawText(line, { x: margin, y, size: 10.5, font: regular, color: ink });
      y -= 15.5;
    }
    y -= 4;
  }
  const buffer = Buffer.from(await pdfDoc.save());
  const validation = await validateDocumentBuffer(buffer, "pdf");
  if (!validation.valid) {
    throw new Error(`Cover letter PDF failed integrity check: ${validation.errors.join("; ")}`);
  }
  return {
    buffer,
    validation,
    fileName: sanitizeResumeFileName(params.title || "Cover_Letter", "pdf")
  };
}
async function exportCoverLetterToDocx(params) {
  const children = [];
  if (params.senderName?.trim()) {
    children.push(
      new Paragraph2({
        spacing: { after: 60 },
        children: [
          new TextRun2({ text: cleanXmlText(params.senderName), bold: true, size: 30, font: "Calibri", color: "1D4ED8" })
        ]
      })
    );
  }
  if (params.senderContact?.trim()) {
    children.push(
      new Paragraph2({
        spacing: { after: 180 },
        border: { bottom: { style: BorderStyle2.SINGLE, size: 6, color: "1D4ED8", space: 6 } },
        children: [
          new TextRun2({ text: cleanXmlText(params.senderContact), size: 19, font: "Calibri", color: "475569" })
        ]
      })
    );
  }
  const paragraphs = String(params.content || "").split(/\r?\n\r?\n/);
  for (const block of paragraphs) {
    const clean = cleanXmlText(block).trim();
    if (!clean) continue;
    children.push(
      new Paragraph2({
        alignment: AlignmentType2.LEFT,
        spacing: { after: 180, line: 280 },
        children: [
          new TextRun2({ text: clean, size: 22, font: "Calibri", color: "1E293B" })
        ]
      })
    );
  }
  const doc = new DocxDocument({
    creator: "Metis Resume Studio",
    title: cleanXmlText(params.title || "Cover Letter"),
    sections: [
      {
        properties: {
          page: { margin: { top: 1080, bottom: 1080, left: 1080, right: 1080 } }
        },
        children
      }
    ]
  });
  const buffer = await Packer2.toBuffer(doc);
  const validation = await validateDocumentBuffer(buffer, "docx");
  if (!validation.valid) {
    throw new Error(`Cover letter DOCX failed integrity check: ${validation.errors.join("; ")}`);
  }
  return {
    buffer,
    validation,
    fileName: sanitizeResumeFileName(params.title || "Cover_Letter", "docx")
  };
}

// server/resumeRouter.ts
var MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
var ALLOWED_EXTS = [".pdf", ".docx", ".txt"];
var resumeUpload = multer3({
  storage: multer3.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
  fileFilter: (_req, file, cb) => {
    const lower = (file.originalname || "").toLowerCase();
    const ok = ALLOWED_EXTS.some((ext) => lower.endsWith(ext));
    if (!ok) {
      cb(new Error("Only PDF, DOCX, and TXT files are supported."));
      return;
    }
    cb(null, true);
  }
});
function getGeminiApiKey() {
  return (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
}
function getAiClient() {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error(
      "No Gemini API key is configured on the server yet. Add GEMINI_API_KEY in Settings > Secrets (or Vercel Environment Variables)."
    );
  }
  return new GoogleGenAI3({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
}
function extractJsonObject(rawText) {
  const cleaned = String(rawText || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error("AI response did not contain a valid JSON object.");
  }
  return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
}
var RESUME_MODEL_CHAIN = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-4-hydrogen",
  "gemini-3.5-flash"
];
async function runGeminiJson(systemInstruction, userPrompt, thinkingLevel = ThinkingLevel.LOW) {
  const ai = getAiClient();
  let lastError = null;
  for (const model of RESUME_MODEL_CHAIN) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: userPrompt,
        config: {
          systemInstruction: `${systemInstruction}

${RESUME_INTEGRITY_RULES}

Respond ONLY with valid JSON matching the exact requested structure. Do not wrap in markdown commentary.`,
          responseMimeType: "application/json",
          ...model === "gemini-4-hydrogen" ? { thinkingConfig: { thinkingLevel } } : {}
        }
      });
      const text2 = response.text;
      if (!text2) {
        throw new Error("Empty response returned from Gemini.");
      }
      return extractJsonObject(text2);
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isRetryableOrMissing = msg.includes("503") || msg.includes("429") || msg.includes("404") || msg.includes("NOT_FOUND") || msg.includes("is not found") || msg.includes("not supported") || msg.includes("UNAVAILABLE") || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("high demand");
      if (!isRetryableOrMissing) {
        throw err;
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("AI service is temporarily busy. Please try again shortly.");
}
function ensureResumeShape(partial, base) {
  const now = Date.now();
  const safeId = (prefix) => `${prefix}_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const p = { ...base?.personal || {}, ...partial.personal || {} };
  const s = { ...base?.skills || {}, ...partial.skills || {} };
  const st = { ...base?.style || {}, ...partial.style || {} };
  const normArr = (v) => Array.isArray(v) ? v.map((x) => String(x || "").trim()).filter(Boolean) : typeof v === "string" ? v.split(",").map((x) => x.trim()).filter(Boolean) : [];
  return {
    id: String(partial.id || base?.id || safeId("res")),
    title: String(partial.title || base?.title || p.fullName || "Untitled Resume").trim().slice(0, 160),
    roleCategory: String(partial.roleCategory || base?.roleCategory || "Software Engineer"),
    targetRole: String(partial.targetRole ?? base?.targetRole ?? "").trim().slice(0, 140),
    targetCompany: String(partial.targetCompany ?? base?.targetCompany ?? "").trim().slice(0, 140),
    personal: {
      fullName: String(p.fullName || "").trim(),
      headline: String(p.headline || "").trim(),
      email: String(p.email || "").trim(),
      phone: String(p.phone || "").trim(),
      location: String(p.location || "").trim(),
      linkedin: String(p.linkedin || "").trim(),
      github: String(p.github || "").trim(),
      portfolio: String(p.portfolio || "").trim(),
      otherLink: String(p.otherLink || "").trim()
    },
    summary: String(partial.summary ?? base?.summary ?? "").trim(),
    education: Array.isArray(partial.education) ? partial.education.slice(0, 15).map((ed, idx) => ({
      id: String(ed?.id || `edu_${idx}_${now}`),
      institution: String(ed?.institution || "").trim(),
      degree: String(ed?.degree || "").trim(),
      branch: String(ed?.branch || "").trim(),
      startYear: String(ed?.startYear || "").trim(),
      graduationYear: String(ed?.graduationYear || "").trim(),
      grade: String(ed?.grade || "").trim(),
      coursework: String(ed?.coursework || "").trim(),
      achievements: String(ed?.achievements || "").trim()
    })) : base?.education || [],
    experience: Array.isArray(partial.experience) ? partial.experience.slice(0, 25).map((ex, idx) => ({
      id: String(ex?.id || `exp_${idx}_${now}`),
      company: String(ex?.company || "").trim(),
      jobTitle: String(ex?.jobTitle || "").trim(),
      location: String(ex?.location || "").trim(),
      duration: String(ex?.duration || "").trim(),
      responsibilities: String(ex?.responsibilities || "").trim(),
      achievements: String(ex?.achievements || "").trim(),
      technologies: String(ex?.technologies || "").trim(),
      bullets: normArr(ex?.bullets)
    })) : base?.experience || [],
    projects: Array.isArray(partial.projects) ? partial.projects.slice(0, 25).map((pr, idx) => ({
      id: String(pr?.id || `proj_${idx}_${now}`),
      name: String(pr?.name || "").trim(),
      duration: String(pr?.duration || "").trim(),
      description: String(pr?.description || "").trim(),
      contribution: String(pr?.contribution || "").trim(),
      functionalities: String(pr?.functionalities || "").trim(),
      technologies: String(pr?.technologies || "").trim(),
      githubUrl: String(pr?.githubUrl || "").trim(),
      liveUrl: String(pr?.liveUrl || "").trim(),
      bullets: normArr(pr?.bullets)
    })) : base?.projects || [],
    skills: {
      languages: normArr(s.languages),
      frameworks: normArr(s.frameworks),
      databases: normArr(s.databases),
      cloud: normArr(s.cloud),
      tools: normArr(s.tools),
      csConcepts: normArr(s.csConcepts),
      other: normArr(s.other)
    },
    certifications: Array.isArray(partial.certifications) ? partial.certifications.slice(0, 30).map((c, idx) => ({
      id: String(c?.id || `cert_${idx}_${now}`),
      title: String(c?.title || "").trim(),
      issuer: String(c?.issuer || "").trim(),
      date: String(c?.date || "").trim(),
      category: String(c?.category || "certification"),
      details: String(c?.details || "").trim()
    })) : base?.certifications || [],
    additionalSections: Array.isArray(partial.additionalSections) ? partial.additionalSections.slice(0, 15).map((sec, idx) => ({
      id: String(sec?.id || `add_${idx}_${now}`),
      kind: String(sec?.kind || "custom"),
      title: String(sec?.title || "Additional Section").trim(),
      items: Array.isArray(sec?.items) ? sec.items.map((it, j) => ({
        id: String(it?.id || `additem_${idx}_${j}_${now}`),
        heading: String(it?.heading || "").trim(),
        subheading: String(it?.subheading || "").trim(),
        date: String(it?.date || "").trim(),
        bullets: normArr(it?.bullets)
      })) : []
    })) : base?.additionalSections || [],
    sectionOrder: Array.isArray(partial.sectionOrder) && partial.sectionOrder.length ? partial.sectionOrder.map(String) : base?.sectionOrder?.length ? base.sectionOrder : ["summary", "experience", "projects", "skills", "education", "certifications", "additional"],
    style: {
      templateId: String(st.templateId || "ats-single-column"),
      fontFamily: String(st.fontFamily || "helvetica"),
      fontSizePt: Number(st.fontSizePt) || 10.5,
      lineSpacing: Number(st.lineSpacing) || 1.35,
      marginIn: Number(st.marginIn) || 0.6,
      accentColor: String(st.accentColor || "#1D4ED8"),
      headingStyle: ["underline", "caps-clean", "left-bar", "minimal"].includes(String(st.headingStyle)) ? String(st.headingStyle) : "underline",
      onePageMode: st.onePageMode !== false
    },
    atsScore: typeof partial.atsScore === "number" ? partial.atsScore : base?.atsScore,
    versionHistory: Array.isArray(partial.versionHistory) ? partial.versionHistory : base?.versionHistory || [],
    createdAt: Number(base?.createdAt || partial.createdAt || now),
    updatedAt: now
  };
}
function buildResumeRouter() {
  const router = express4.Router();
  router.post("/parse", resumeUpload.single("file"), async (req, res) => {
    try {
      if (!req.file?.buffer) {
        res.status(400).json({ error: "Please upload a PDF, DOCX, or TXT resume file." });
        return;
      }
      const ai = getGeminiApiKey() ? getAiClient() : null;
      const extracted = await extractTextFromUploadedFile(
        req.file.buffer,
        req.file.originalname,
        req.file.mimetype,
        ai
      );
      if (!ai) {
        throw new Error(
          "No Gemini API key is configured on the server yet. Add GEMINI_API_KEY to structure uploaded resumes."
        );
      }
      const structured = await runGeminiJson(
        `You are the Metis Resume Parsing Engine. Extract structured resume fields strictly from the provided raw resume text.
Never invent or guess missing dates, companies, metrics, degrees, or skills. Leave missing fields as empty strings or empty arrays.`,
        `Extract all factual details from this uploaded resume into JSON with keys:
{
  "title": string (e.g. "<Full Name> \u2014 Resume"),
  "roleCategory": one of ["General","Software Engineer","Backend Developer","Frontend Developer","Full-Stack Developer","Data Analyst","AI/ML Engineer","Cybersecurity","Cloud Engineer","Business Analyst","Researcher","Company-Specific"],
  "targetRole": string,
  "personal": { "fullName", "headline", "email", "phone", "location", "linkedin", "github", "portfolio", "otherLink" },
  "summary": string,
  "education": [{ "institution", "degree", "branch", "startYear", "graduationYear", "grade", "coursework", "achievements" }],
  "experience": [{ "company", "jobTitle", "location", "duration", "responsibilities", "achievements", "technologies", "bullets": string[] }],
  "projects": [{ "name", "duration", "description", "contribution", "functionalities", "technologies", "githubUrl", "liveUrl", "bullets": string[] }],
  "skills": { "languages": string[], "frameworks": string[], "databases": string[], "cloud": string[], "tools": string[], "csConcepts": string[], "other": string[] },
  "certifications": [{ "title", "issuer", "date", "category": "certification"|"course"|"academic"|"hackathon"|"competition"|"publication"|"award", "details" }],
  "additionalSections": [{ "kind": "internships"|"research"|"publications"|"leadership"|"volunteering"|"extracurricular"|"languages"|"interests"|"custom", "title", "items": [{ "heading", "subheading", "date", "bullets": string[] }] }]
}

RAW RESUME TEXT (File: ${req.file.originalname}):
${extracted.text.slice(0, 28e3)}`
      );
      const resume = ensureResumeShape(structured, {
        title: req.file.originalname.replace(/\.[^.]+$/, "") || "Imported Resume"
      });
      res.json({
        resume,
        rawText: extracted.text,
        fileType: extracted.fileType,
        pageCount: extracted.pageCount,
        usedOcr: extracted.usedOcr,
        warnings: extracted.warnings
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Failed to parse uploaded resume."
      });
    }
  });
  router.post("/parse-jd", resumeUpload.single("file"), async (req, res) => {
    try {
      if (!req.file?.buffer) {
        res.status(400).json({ error: "Please upload a PDF, DOCX, or TXT job description file." });
        return;
      }
      const ai = getGeminiApiKey() ? getAiClient() : null;
      const extracted = await extractTextFromUploadedFile(
        req.file.buffer,
        req.file.originalname,
        req.file.mimetype,
        ai
      );
      res.json({
        text: extracted.text,
        fileType: extracted.fileType,
        pageCount: extracted.pageCount,
        usedOcr: extracted.usedOcr,
        warnings: extracted.warnings
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Failed to extract job description text."
      });
    }
  });
  router.post("/generate", async (req, res) => {
    try {
      const draft = req.body?.resume;
      const summaryContext = req.body?.summaryContext || {};
      if (!draft) {
        res.status(400).json({ error: "Resume builder payload is required." });
        return;
      }
      const generated = await runGeminiJson(
        `You are the Metis AI Resume Generation Engine. Transform the candidate's raw builder inputs into an industry-standard, crisp, natural, ATS-friendly professional resume.
Tasks:
1. Craft a concise, authentic professional summary grounded in the user's real background (no buzzwords).
2. Convert raw work experience responsibilities & achievements into strong action-verb bullet points (quantifying ONLY when the user supplied numbers).
3. Convert raw project descriptions & contributions into concise, technically clear impact bullets.
4. Organize technical skills cleanly into the 7 categories without adding ANY skill the user did not provide.
5. Correct grammar, remove repetition, and keep phrasing sharp and tailored to the target role.`,
        `CANDIDATE INPUTS:
${JSON.stringify({ draft, summaryContext }, null, 2)}

Return a JSON object with keys:
{
  "title": string,
  "roleCategory": string,
  "targetRole": string,
  "personal": { "fullName", "headline", "email", "phone", "location", "linkedin", "github", "portfolio", "otherLink" },
  "summary": string,
  "education": [{ "id", "institution", "degree", "branch", "startYear", "graduationYear", "grade", "coursework", "achievements" }],
  "experience": [{ "id", "company", "jobTitle", "location", "duration", "responsibilities", "achievements", "technologies", "bullets": string[] }],
  "projects": [{ "id", "name", "duration", "description", "contribution", "functionalities", "technologies", "githubUrl", "liveUrl", "bullets": string[] }],
  "skills": { "languages": string[], "frameworks": string[], "databases": string[], "cloud": string[], "tools": string[], "csConcepts": string[], "other": string[] },
  "certifications": [{ "id", "title", "issuer", "date", "category", "details" }],
  "additionalSections": [{ "id", "kind", "title", "items": [{ "id", "heading", "subheading", "date", "bullets": string[] }] }]
}`,
        ThinkingLevel.MEDIUM
      );
      const merged = ensureResumeShape(generated, draft);
      res.json({ resume: merged });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to generate resume."
      });
    }
  });
  router.post("/ats-analyze", async (req, res) => {
    try {
      const resume = req.body?.resume;
      const rawText = String(req.body?.rawText || "").trim();
      const targetRole = String(req.body?.targetRole || resume?.targetRole || "").trim();
      const resumeText = resume ? formatResumeAsPlainText(resume) : rawText;
      if (!resumeText || resumeText.length < 40) {
        res.status(400).json({ error: "Provide an active resume or paste/upload resume text to analyze." });
        return;
      }
      const analysis = await runGeminiJson(
        `You are the Metis ATS Resume Analyzer. Perform an honest, rigorous heuristic evaluation of how well this resume is structured for Applicant Tracking Systems and technical recruiters.
IMPORTANT:
- This score is an internal heuristic assessment, NOT a guaranteed score from any specific employer's ATS.
- Never tell the candidate to fabricate skills or metrics. When recommending missing evidence, frame it accurately like: "Your resume has limited evidence of SQL experience. If you have used SQL in your projects, consider adding a specific example."
- Set canAutoApply = true ONLY for formatting, phrasing, clarity, action-verb, or organization improvements that do not require inventing new facts. Set canAutoApply = false when the user must supply new factual info (e.g. missing email, unmentioned skill evidence, real metrics).`,
        `TARGET ROLE: ${targetRole || "General Professional Role"}

RESUME CONTENT:
${resumeText.slice(0, 24e3)}

Return JSON:
{
  "overallScore": number (0-100 integer),
  "verdict": string (2 concise sentences summarizing readiness),
  "parsingRisks": string[] (concrete ATS parsing/structure risks if any),
  "strengths": string[] (3-5 grounded strengths),
  "categories": [
    { "key": "formatting", "label": "Formatting Compatibility", "score": 0-100, "status": "strong"|"moderate"|"needs_attention", "summary": string },
    { "key": "keywords", "label": "Keyword Relevance", "score": 0-100, "status": "strong"|"moderate"|"needs_attention", "summary": string },
    { "key": "skills", "label": "Skills Alignment", "score": 0-100, "status": "strong"|"moderate"|"needs_attention", "summary": string },
    { "key": "experience", "label": "Experience Relevance", "score": 0-100, "status": "strong"|"moderate"|"needs_attention", "summary": string },
    { "key": "education", "label": "Education Section", "score": 0-100, "status": "strong"|"moderate"|"needs_attention", "summary": string },
    { "key": "contentQuality", "label": "Content Quality", "score": 0-100, "status": "strong"|"moderate"|"needs_attention", "summary": string },
    { "key": "readability", "label": "Overall Readability", "score": 0-100, "status": "strong"|"moderate"|"needs_attention", "summary": string }
  ],
  "recommendations": [
    {
      "id": "rec_1",
      "category": string,
      "priority": "high"|"medium"|"low",
      "issue": string,
      "recommendation": string,
      "canAutoApply": boolean,
      "targetSection": "summary"|"experience"|"projects"|"skills"|"education"|"certifications"|"additional"
    }
  ]
}`,
        ThinkingLevel.MEDIUM
      );
      res.json({
        analysis: {
          ...analysis,
          overallScore: Math.max(0, Math.min(100, Math.round(Number(analysis.overallScore) || 0))),
          disclaimer: "Internal Heuristic Assessment: This score estimates ATS readability and structural alignment. Employer ATS platforms vary widely and no score guarantees screening passage or interview selection.",
          analyzedAt: Date.now()
        }
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "ATS analysis failed."
      });
    }
  });
  router.post("/apply-recommendation", async (req, res) => {
    try {
      const resume = req.body?.resume;
      const recommendation = req.body?.recommendation;
      if (!resume || !recommendation?.recommendation) {
        res.status(400).json({ error: "Resume and recommendation details are required." });
        return;
      }
      const result = await runGeminiJson(
        `You are the Metis Resume Editor. Apply ONLY the single selected ATS recommendation cleanly to the resume while preserving every other section verbatim.
NEVER fabricate experience, metrics, degrees, or unverified skills.`,
        `SELECTED RECOMMENDATION:
Section: ${recommendation.targetSection || "general"}
Issue: ${recommendation.issue || ""}
Recommendation: ${recommendation.recommendation}

CURRENT RESUME JSON:
${JSON.stringify(resume, null, 2)}

Return JSON:
{
  "resume": <full updated ResumeDocument object preserving all existing IDs and unchanged fields>,
  "changeSummary": string (1 sentence describing the exact update applied)
}`
      );
      res.json({
        resume: ensureResumeShape(result.resume || {}, resume),
        changeSummary: result.changeSummary || "Applied selected recommendation."
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Could not apply recommendation."
      });
    }
  });
  router.post("/match-jd", async (req, res) => {
    try {
      const resume = req.body?.resume;
      const jobDescription = String(req.body?.jobDescription || "").trim();
      const companyName = String(req.body?.companyName || "").trim();
      const targetJobTitle = String(req.body?.targetJobTitle || "").trim();
      if (!resume) {
        res.status(400).json({ error: "An active resume is required for job matching." });
        return;
      }
      if (jobDescription.length < 40) {
        res.status(400).json({ error: "Please paste or upload a complete job description (at least 40 characters)." });
        return;
      }
      const matched = await runGeminiJson(
        `You are the Metis Job Description Matching & Tailoring Engine.
Compare the candidate's actual resume against the target Job Description.

CRITICAL RULES:
1. NEVER add skills, tools, certifications, projects, or experience to tailoredResume that the candidate does NOT already have.
2. Strictly distinguish between:
   - demonstratedSkills: skills backed by actual projects or work experience bullets in the resume (cite exact evidence).
   - claimedSkills: skills listed in the candidate's Skills section without supporting project/work bullet proof yet.
   - missingSkillsForLearning: skills requested by the JD that are NOT on the resume\u2014recommend them strictly for future learning, NEVER insert them into tailoredResume.
3. In tailoredResume: tailor the professional summary, reorder existing relevant skills to the front, and refine phrasing of existing experience/project bullets to clearly highlight genuine alignment with the target role.`,
        `COMPANY: ${companyName || "Target Company"}
TARGET ROLE: ${targetJobTitle || "Target Position"}

JOB DESCRIPTION:
${jobDescription.slice(0, 14e3)}

CANDIDATE RESUME JSON:
${JSON.stringify(resume, null, 2)}

Return JSON:
{
  "alignmentEstimate": number (0-100 internal heuristic),
  "roleSummary": string (2 sentences on core role focus and candidate alignment),
  "demonstratedSkills": [{ "skill": string, "evidence": string }],
  "claimedSkills": [{ "skill": string, "note": string }],
  "missingSkillsForLearning": [{ "skill": string, "importance": "required"|"preferred", "learningTip": string }],
  "missingKeywords": string[],
  "improvementRecommendations": string[],
  "tailoredResume": <full updated ResumeDocument object tailored strictly using candidate's real background>
}`,
        ThinkingLevel.MEDIUM
      );
      const tailored = ensureResumeShape(
        {
          ...matched.tailoredResume || {},
          title: `${resume.personal?.fullName || resume.title} \u2014 ${targetJobTitle || "Tailored"}${companyName ? ` (${companyName})` : ""}`,
          roleCategory: companyName ? "Company-Specific" : resume.roleCategory,
          targetRole: targetJobTitle || resume.targetRole,
          targetCompany: companyName || resume.targetCompany
        },
        resume
      );
      res.json({
        result: {
          companyName: companyName || "Target Company",
          targetJobTitle: targetJobTitle || resume.targetRole || "Target Role",
          alignmentEstimate: Math.max(0, Math.min(100, Math.round(Number(matched.alignmentEstimate) || 0))),
          disclaimer: "Heuristic Alignment Estimate: Reflects factual overlap between your current resume and this job description. Missing skills were NOT added to your tailored resume.",
          roleSummary: matched.roleSummary || "",
          demonstratedSkills: Array.isArray(matched.demonstratedSkills) ? matched.demonstratedSkills : [],
          claimedSkills: Array.isArray(matched.claimedSkills) ? matched.claimedSkills : [],
          missingSkillsForLearning: Array.isArray(matched.missingSkillsForLearning) ? matched.missingSkillsForLearning : [],
          missingKeywords: Array.isArray(matched.missingKeywords) ? matched.missingKeywords : [],
          improvementRecommendations: Array.isArray(matched.improvementRecommendations) ? matched.improvementRecommendations : [],
          tailoredResume: tailored
        }
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Job description matching failed."
      });
    }
  });
  router.post("/improve", async (req, res) => {
    try {
      const resume = req.body?.resume;
      const instruction = String(req.body?.instruction || "").trim();
      const targetSection = String(req.body?.targetSection || "all").trim();
      if (!resume || !instruction) {
        res.status(400).json({ error: "Active resume and editing instruction are required." });
        return;
      }
      const result = await runGeminiJson(
        `You are the Metis AI Resume Editing Assistant. Execute the user's editing instruction precisely on the targeted content while preserving the rest of the resume unchanged.
If the user asks to fit on one page, tighten phrasing and set style.onePageMode = true while preserving key facts.
NEVER fabricate experience, achievements, numbers, or unverified skills.`,
        `EDITING INSTRUCTION: ${instruction}
TARGET SCOPE: ${targetSection}

CURRENT RESUME JSON:
${JSON.stringify(resume, null, 2)}

Return JSON:
{
  "resume": <updated ResumeDocument preserving IDs and untouched sections>,
  "explanation": string (concise summary of what changed),
  "modifiedSections": string[]
}`,
        ThinkingLevel.LOW
      );
      res.json({
        resume: ensureResumeShape(result.resume || {}, resume),
        explanation: result.explanation || "Updated resume according to your instruction.",
        modifiedSections: Array.isArray(result.modifiedSections) ? result.modifiedSections : []
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Could not apply AI edit."
      });
    }
  });
  router.post("/summaries", async (req, res) => {
    try {
      const {
        jobRole = "",
        experienceLevel = "",
        skills = "",
        projects = "",
        education = "",
        interests = "",
        achievements = ""
      } = req.body || {};
      if (!String(jobRole).trim() && !String(skills).trim() && !String(projects).trim()) {
        res.status(400).json({ error: "Please provide at least a target job role, skills, or background details." });
        return;
      }
      const result = await runGeminiJson(
        `You are the Metis Professional Summary Generator. Write 5 distinct, natural, human-sounding resume summaries grounded strictly in the user's supplied details.
Avoid clich\xE9s ("passionate", "results-driven", "hardworking", "dynamic"). Keep each summary 2\u20134 sentences.`,
        `CANDIDATE INPUTS:
Target Job Role: ${jobRole}
Experience Level: ${experienceLevel}
Technical Skills: ${skills}
Key Projects: ${projects}
Education: ${education}
Career Interests: ${interests}
Real Achievements: ${achievements}

Return JSON:
{
  "variations": [
    { "style": "concise", "label": "Concise", "text": string, "bestFor": string },
    { "style": "technical", "label": "Technical", "text": string, "bestFor": string },
    { "style": "achievement", "label": "Achievement-Oriented", "text": string, "bestFor": string },
    { "style": "fresher", "label": "Fresher-Focused", "text": string, "bestFor": string },
    { "style": "experienced", "label": "Experienced Professional", "text": string, "bestFor": string }
  ]
}`
      );
      res.json({ variations: Array.isArray(result.variations) ? result.variations : [] });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Summary generation failed."
      });
    }
  });
  router.post("/skills-recommend", async (req, res) => {
    try {
      const resume = req.body?.resume;
      const targetRole = String(req.body?.targetRole || resume?.targetRole || "").trim();
      const jobDescription = String(req.body?.jobDescription || "").trim();
      if (!resume && !targetRole) {
        res.status(400).json({ error: "Select a resume or specify a target role for skills recommendations." });
        return;
      }
      const resumeText = resume ? formatResumeAsPlainText(resume) : "No resume provided yet.";
      const result = await runGeminiJson(
        `You are the Metis AI Skills Recommendation Engine.
Analyze the candidate's existing skills against the target role and optional job description.
Identify skills they ALREADY have vs skills they should LEARN next (technologies, core concepts, certifications, and hands-on project ideas to build proof).
NEVER tell the user to add skills they do not possess to their resume.`,
        `TARGET ROLE: ${targetRole || "Software Engineer"}
JOB DESCRIPTION (optional): ${jobDescription.slice(0, 8e3) || "None provided"}

CANDIDATE RESUME:
${resumeText.slice(0, 14e3)}

Return JSON:
{
  "targetRole": string,
  "existingRelevantSkills": string[],
  "missingRequiredSkills": [{ "skill": string, "reason": string, "priority": "high"|"medium" }],
  "recommendedTechnologies": [{ "name": string, "category": string, "why": string }],
  "coreConcepts": [{ "concept": string, "applicationTip": string }],
  "recommendedCertifications": [{ "name": string, "provider": string, "relevance": string }],
  "projectIdeas": [{ "title": string, "skillsPracticed": string[], "scope": string }],
  "note": string (explicit reminder that unverified skills are learning goals and should only be added to a resume after building real hands-on experience)
}`
      );
      res.json({ recommendations: result });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Skills recommendation failed."
      });
    }
  });
  router.post("/cover-letter", async (req, res) => {
    try {
      const resume = req.body?.resume;
      const jobDescription = String(req.body?.jobDescription || "").trim();
      const companyName = String(req.body?.companyName || "").trim();
      const targetRole = String(req.body?.targetRole || resume?.targetRole || "").trim();
      const relevantExperience = String(req.body?.relevantExperience || "").trim();
      const specificAchievements = String(req.body?.specificAchievements || "").trim();
      const tone = String(req.body?.tone || "professional").trim();
      if (!targetRole && !jobDescription) {
        res.status(400).json({ error: "Provide at least a target job role or job description." });
        return;
      }
      const resumeText = resume ? formatResumeAsPlainText(resume) : "";
      const result = await runGeminiJson(
        `You are the Metis AI Cover Letter Generator. Write an authentic, tailored, human-sounding cover letter matching the requested tone (${tone}).
Structure:
1. Concise, compelling opening stating the role and why the candidate's real background aligns.
2. Concrete qualifications & relevant experience/projects drawn strictly from the candidate's resume and notes.
3. Alignment with key job requirements.
4. Confident, polite closing statement.

STRICT RULES:
- NEVER invent company products, awards, or facts not provided in the job description.
- NEVER fabricate candidate experience, degrees, or metrics.
- Avoid robotic templates like "I am writing to express my utmost enthusiasm...".`,
        `COMPANY NAME: ${companyName || "[Company Name]"}
TARGET ROLE: ${targetRole || "Open Position"}
TONE: ${tone} (options: professional, formal, concise, confident, entry_level)
EXTRA EXPERIENCE NOTES: ${relevantExperience || "None"}
SPECIFIC ACHIEVEMENTS TO HIGHLIGHT: ${specificAchievements || "None"}

JOB DESCRIPTION:
${jobDescription.slice(0, 1e4) || "None provided"}

CANDIDATE RESUME:
${resumeText.slice(0, 14e3) || "No resume attached"}

Return JSON:
{
  "title": string (e.g. "Cover Letter \u2014 <Role> at <Company>"),
  "content": string (full formatted plain-text cover letter with clean paragraph breaks using \\n\\n),
  "highlightsUsed": string[] (3-4 real candidate facts woven into the letter)
}`
      );
      res.json({
        coverLetter: {
          id: `cl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          title: result.title || `Cover Letter \u2014 ${targetRole || "Role"}`,
          companyName,
          targetRole,
          tone,
          content: result.content || "",
          resumeId: resume?.id,
          createdAt: Date.now(),
          updatedAt: Date.now()
        },
        highlightsUsed: result.highlightsUsed || []
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Cover letter generation failed."
      });
    }
  });
  router.post("/interview-prep", async (req, res) => {
    try {
      const resume = req.body?.resume;
      const jobDescription = String(req.body?.jobDescription || "").trim();
      const targetRole = String(req.body?.targetRole || resume?.targetRole || "Software Engineer").trim();
      const focusCategories = Array.isArray(req.body?.categories) ? req.body.categories : ["technical", "hr", "project", "dsa", "programming", "technology"];
      const resumeText = resume ? formatResumeAsPlainText(resume) : "";
      const result = await runGeminiJson(
        `You are the Metis AI Interview Coach. Generate 12 targeted, high-value interview questions grounded in the candidate's actual resume projects, listed technologies, and target role.
Cover these categories: ${focusCategories.join(", ")}.
Provide thoughtful, realistic suggested answers and concise talking points\u2014never fabricate candidate project facts.`,
        `TARGET ROLE: ${targetRole}
JOB DESCRIPTION (optional): ${jobDescription.slice(0, 8e3) || "None"}

CANDIDATE RESUME:
${resumeText.slice(0, 14e3) || "No resume provided"}

Return JSON:
{
  "questions": [
    {
      "id": "q_1",
      "category": "technical"|"hr"|"project"|"dsa"|"programming"|"technology",
      "difficulty": "foundational"|"intermediate"|"advanced",
      "question": string,
      "whyAsked": string,
      "suggestedAnswer": string,
      "keyPoints": string[]
    }
  ],
  "preparationChecklist": string[] (5 concrete prep steps tailored to this candidate)
}`,
        ThinkingLevel.MEDIUM
      );
      res.json({
        prep: {
          targetRole,
          questions: Array.isArray(result.questions) ? result.questions : [],
          preparationChecklist: Array.isArray(result.preparationChecklist) ? result.preparationChecklist : [],
          disclaimer: "Practice & Preparation Aid: Questions and feedback are tailored for practice and do not represent a specific employer's rubric or predict hiring decisions."
        }
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Interview question generation failed."
      });
    }
  });
  router.post("/interview-evaluate", async (req, res) => {
    try {
      const question = String(req.body?.question || "").trim();
      const userAnswer = String(req.body?.userAnswer || "").trim();
      const targetRole = String(req.body?.targetRole || "Software Engineer").trim();
      const resumeSummary = String(req.body?.resumeSummary || "").trim();
      if (!question || !userAnswer) {
        res.status(400).json({ error: "Both the interview question and your response are required." });
        return;
      }
      const evaluation = await runGeminiJson(
        `You are a constructive, encouraging, senior technical interviewer evaluating a practice answer.
Evaluate across 4 dimensions: technicalAccuracy, clarity, completeness, communication (each rated "Strong" | "Developing" | "Needs Work" with specific constructive feedback).
NEVER present subjective feedback as a hiring prediction or guarantee.`,
        `TARGET ROLE: ${targetRole}
CANDIDATE BACKGROUND CONTEXT: ${resumeSummary.slice(0, 2e3) || "N/A"}
INTERVIEW QUESTION: ${question}
CANDIDATE'S ANSWER: ${userAnswer.slice(0, 6e3)}

Return JSON:
{
  "technicalAccuracy": { "rating": "Strong"|"Developing"|"Needs Work", "feedback": string },
  "clarity": { "rating": "Strong"|"Developing"|"Needs Work", "feedback": string },
  "completeness": { "rating": "Strong"|"Developing"|"Needs Work", "feedback": string },
  "communication": { "rating": "Strong"|"Developing"|"Needs Work", "feedback": string },
  "strengths": string[],
  "improvements": string[],
  "sampleStrongAnswer": string
}`
      );
      res.json({
        evaluation: {
          ...evaluation,
          disclaimer: "Constructive Practice Feedback Only: These ratings highlight areas to strengthen during preparation and are not a hiring prediction."
        }
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Could not evaluate mock interview answer."
      });
    }
  });
  router.post("/export", async (req, res) => {
    try {
      const resume = req.body?.resume;
      const format = String(req.body?.format || "pdf").toLowerCase();
      if (!resume) {
        res.status(400).json({ error: "Resume payload is required for export." });
        return;
      }
      if (!["pdf", "docx", "txt"].includes(format)) {
        res.status(400).json({ error: "Unsupported export format. Choose PDF, DOCX, or TXT." });
        return;
      }
      let exported;
      let mimeType;
      if (format === "pdf") {
        exported = await exportResumeToPdf(resume);
        mimeType = "application/pdf";
      } else if (format === "docx") {
        exported = await exportResumeToDocx(resume);
        mimeType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
      } else {
        exported = await exportResumeToTxt(resume);
        mimeType = "text/plain; charset=utf-8";
      }
      res.json({
        fileName: exported.fileName,
        format,
        mimeType,
        sizeBytes: exported.buffer.length,
        base64: exported.buffer.toString("base64"),
        validation: exported.validation
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Resume export failed."
      });
    }
  });
  router.post("/export-cover-letter", async (req, res) => {
    try {
      const { title = "Cover_Letter", senderName = "", senderContact = "", content = "", format = "pdf" } = req.body || {};
      if (!String(content).trim()) {
        res.status(400).json({ error: "Cover letter content is required for export." });
        return;
      }
      const fmt = String(format).toLowerCase();
      if (fmt !== "pdf" && fmt !== "docx") {
        res.status(400).json({ error: "Cover letter export supports PDF and DOCX." });
        return;
      }
      const exported = fmt === "pdf" ? await exportCoverLetterToPdf({ title, senderName, senderContact, content }) : await exportCoverLetterToDocx({ title, senderName, senderContact, content });
      res.json({
        fileName: exported.fileName,
        format: fmt,
        mimeType: fmt === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        sizeBytes: exported.buffer.length,
        base64: exported.buffer.toString("base64"),
        validation: exported.validation
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Cover letter export failed."
      });
    }
  });
  return router;
}

// server/vercelApp.ts
function getAspectDimensions(aspectRatio) {
  switch (aspectRatio) {
    case "1:1":
      return { width: 1024, height: 1024 };
    case "4:3":
      return { width: 1200, height: 900 };
    case "3:4":
      return { width: 900, height: 1200 };
    case "3:2":
      return { width: 1200, height: 800 };
    case "2:3":
      return { width: 800, height: 1200 };
    case "9:16":
      return { width: 720, height: 1280 };
    case "4:1":
      return { width: 1600, height: 400 };
    case "1:4":
      return { width: 400, height: 1600 };
    case "8:1":
      return { width: 1920, height: 240 };
    case "1:8":
      return { width: 240, height: 1920 };
    case "16:9":
    default:
      return { width: 1280, height: 720 };
  }
}
function sanitizeSvgMarkup(rawText, width, height) {
  let cleaned = rawText.replace(/```(?:svg|xml|html)?\s*/gi, "").replace(/```/g, "").trim();
  const svgMatch = cleaned.match(/<svg[\s\S]*?<\/svg>/i);
  if (svgMatch) {
    cleaned = svgMatch[0];
  } else {
    cleaned = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${cleaned}</svg>`;
  }
  cleaned = cleaned.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "").replace(/<iframe[\s\S]*?<\/iframe>/gi, "").replace(/<object[\s\S]*?<\/object>/gi, "").replace(/<embed[^>]*>/gi, "").replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "").replace(
    /(?:xlink:)?href\s*=\s*(?:"(?:https?:|javascript:|data:text\/html)[^"]*"|'(?:https?:|javascript:|data:text\/html)[^']*')/gi,
    ""
  );
  cleaned = cleaned.replace(/<svg\b([^>]*)>/i, (_full, attrs) => {
    let nextAttrs = attrs;
    if (!/\bxmlns=/.test(nextAttrs)) {
      nextAttrs += ` xmlns="http://www.w3.org/2000/svg"`;
    }
    if (!/\bviewBox=/i.test(nextAttrs)) {
      nextAttrs += ` viewBox="0 0 ${width} ${height}"`;
    }
    if (!/\bwidth=/.test(nextAttrs)) {
      nextAttrs += ` width="${width}"`;
    }
    if (!/\bheight=/.test(nextAttrs)) {
      nextAttrs += ` height="${height}"`;
    }
    return `<svg${nextAttrs}>`;
  });
  return cleaned;
}
function midiToFreq2(midi) {
  const clamped = Math.max(24, Math.min(108, midi));
  return 440 * Math.pow(2, (clamped - 69) / 12);
}
function clampNum(val, min, max) {
  return Math.max(min, Math.min(max, val));
}
function envelope(t, dur, attack, decay, sustain, release) {
  if (t < 0 || t > dur + release) return 0;
  if (t < attack) return t / Math.max(1e-3, attack);
  if (t < attack + decay) {
    const p = (t - attack) / Math.max(1e-3, decay);
    return 1 - (1 - sustain) * p;
  }
  if (t <= dur) return sustain;
  const rp = (t - dur) / Math.max(1e-3, release);
  return sustain * Math.max(0, 1 - rp);
}
function sampleOscillator(phase, timbre, t) {
  const s1 = Math.sin(phase);
  const s2 = Math.sin(phase * 2);
  const s3 = Math.sin(phase * 3);
  const s4 = Math.sin(phase * 4);
  switch (timbre) {
    case "electric_piano":
      return s1 * 0.68 + s2 * 0.22 * Math.exp(-t * 2.5) + s3 * 0.08 * Math.exp(-t * 5) + s4 * 0.04 * Math.exp(-t * 9);
    case "cinematic_strings": {
      const vib = Math.sin(2 * Math.PI * 5.2 * t) * 0.012;
      return Math.sin(phase + vib) * 0.55 + Math.sin(phase * 2 + vib * 1.5) * 0.25 + Math.sin(phase * 3) * 0.12 + Math.sin(phase * 4) * 0.06;
    }
    case "ambient_bell":
      return s1 * 0.6 + Math.sin(phase * 2.756) * 0.25 * Math.exp(-t * 3.2) + Math.sin(phase * 5.404) * 0.12 * Math.exp(-t * 5.5);
    case "lofi_keys": {
      const wow = Math.sin(2 * Math.PI * 1.4 * t) * 0.018;
      return Math.sin(phase + wow) * 0.72 + Math.sin(phase * 2 + wow) * 0.18 + Math.sin(phase * 3) * 0.05;
    }
    case "synth_lead":
      return s1 * 0.45 + s2 * 0.25 + s3 * 0.18 + s4 * 0.1;
    case "warm_pad":
    default:
      return s1 * 0.62 + s2 * 0.24 + s3 * 0.1 + Math.sin(phase * 0.5) * 0.08;
  }
}
function synthesizeScoreToWavBase64(score) {
  const sampleRate = 22050;
  const bpm = clampNum(Number(score.bpm) || 96, 56, 165);
  const secPerBeat = 60 / bpm;
  const bars = clampNum(Number(score.bars) || 8, 4, 12);
  const totalBeats = bars * 4;
  const totalSeconds = Math.min(22, totalBeats * secPerBeat + 1.8);
  const totalSamples = Math.floor(totalSeconds * sampleRate);
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);
  const addVoice = (midi, startBeat, durBeats, gain, pan, timbre, adsr) => {
    const startTime = Math.max(0, startBeat) * secPerBeat;
    const durSec = Math.max(0.12, durBeats * secPerBeat);
    const [att, dec, sus, rel] = adsr;
    const startIdx = Math.floor(startTime * sampleRate);
    const endIdx = Math.min(
      totalSamples,
      Math.floor((startTime + durSec + rel) * sampleRate)
    );
    if (startIdx >= totalSamples || endIdx <= startIdx) return;
    const freq = midiToFreq2(midi);
    const freqDetune = freq * 1.003;
    const lGain = gain * Math.cos((pan + 1) * Math.PI / 4);
    const rGain = gain * Math.sin((pan + 1) * Math.PI / 4);
    for (let i = startIdx; i < endIdx; i += 1) {
      const t = (i - startIdx) / sampleRate;
      const env = envelope(t, durSec, att, dec, sus, rel);
      if (env <= 1e-4) continue;
      const sL = sampleOscillator(2 * Math.PI * freq * t, timbre, t) * env;
      const sR = sampleOscillator(2 * Math.PI * freqDetune * t, timbre, t) * env;
      left[i] += sL * lGain;
      right[i] += sR * rGain;
    }
  };
  const chords = Array.isArray(score.chords) && score.chords.length > 0 ? score.chords : [
    { midiNotes: [57, 60, 64, 67], beat: 0, duration: 4 },
    { midiNotes: [53, 57, 60, 64], beat: 4, duration: 4 },
    { midiNotes: [48, 52, 55, 60], beat: 8, duration: 4 },
    { midiNotes: [55, 59, 62, 67], beat: 12, duration: 4 }
  ];
  const chordLoopLen = Math.max(
    4,
    ...chords.map((c) => (Number(c.beat) || 0) + (Number(c.duration) || 4))
  );
  for (let offset2 = 0; offset2 < totalBeats; offset2 += chordLoopLen) {
    for (const chord of chords) {
      const notes = Array.isArray(chord.midiNotes) ? chord.midiNotes.slice(0, 5) : [];
      const b = offset2 + (Number(chord.beat) || 0);
      if (b >= totalBeats) continue;
      const d = Math.min(Number(chord.duration) || 4, totalBeats - b);
      notes.forEach((midi, idx) => {
        const pan = notes.length > 1 ? -0.35 + 0.7 * idx / (notes.length - 1) : 0;
        addVoice(
          Number(midi) || 60,
          b,
          d,
          0.11,
          pan,
          score.timbre || "warm_pad",
          [0.08, 0.25, 0.72, 0.45]
        );
      });
    }
  }
  const bassNotes = Array.isArray(score.bass) && score.bass.length > 0 ? score.bass : chords.map((c) => ({
    midi: Math.max(33, (c.midiNotes?.[0] || 48) - 12),
    beat: c.beat,
    duration: c.duration,
    velocity: 0.75
  }));
  const bassLoopLen = Math.max(
    4,
    ...bassNotes.map((n) => (Number(n.beat) || 0) + (Number(n.duration) || 2))
  );
  for (let offset2 = 0; offset2 < totalBeats; offset2 += bassLoopLen) {
    for (const note of bassNotes) {
      const b = offset2 + (Number(note.beat) || 0);
      if (b >= totalBeats) continue;
      const d = Math.min(Number(note.duration) || 2, totalBeats - b);
      const vel = clampNum(Number(note.velocity) || 0.75, 0.2, 1);
      addVoice(
        clampNum(Number(note.midi) || 40, 28, 55),
        b,
        d,
        0.24 * vel,
        0,
        "warm_pad",
        [0.02, 0.12, 0.75, 0.18]
      );
    }
  }
  const melody = Array.isArray(score.melody) ? score.melody : [];
  if (melody.length > 0) {
    const melLoopLen = Math.max(
      4,
      ...melody.map((n) => (Number(n.beat) || 0) + (Number(n.duration) || 1))
    );
    for (let offset2 = 0; offset2 < totalBeats; offset2 += melLoopLen) {
      for (const note of melody) {
        const b = offset2 + (Number(note.beat) || 0);
        if (b >= totalBeats) continue;
        const d = Math.min(Number(note.duration) || 1, totalBeats - b);
        const vel = clampNum(Number(note.velocity) || 0.8, 0.25, 1);
        addVoice(
          clampNum(Number(note.midi) || 72, 55, 96),
          b,
          d,
          0.2 * vel,
          0.12,
          score.timbre === "warm_pad" ? "electric_piano" : score.timbre,
          [0.015, 0.14, 0.55, 0.25]
        );
      }
    }
  }
  const drumStyle = score.drumStyle || "soft_lofi";
  if (drumStyle !== "none") {
    let noiseSeed = 1337;
    const nextNoise = () => {
      noiseSeed = noiseSeed * 16807 % 2147483647;
      return noiseSeed / 2147483647 * 2 - 1;
    };
    const addKick = (beat, amp) => {
      const startIdx = Math.floor(beat * secPerBeat * sampleRate);
      const len = Math.floor(0.18 * sampleRate);
      for (let i = 0; i < len && startIdx + i < totalSamples; i += 1) {
        const t = i / sampleRate;
        const freq = 130 * Math.exp(-t * 28) + 42;
        const env = Math.exp(-t * 18) * amp;
        const s = Math.sin(2 * Math.PI * freq * t) * env;
        left[startIdx + i] += s;
        right[startIdx + i] += s;
      }
    };
    const addSnare = (beat, amp) => {
      const startIdx = Math.floor(beat * secPerBeat * sampleRate);
      const len = Math.floor(0.14 * sampleRate);
      for (let i = 0; i < len && startIdx + i < totalSamples; i += 1) {
        const t = i / sampleRate;
        const env = Math.exp(-t * 24) * amp;
        const body = Math.sin(2 * Math.PI * 190 * t) * 0.35;
        const snap = nextNoise() * 0.65;
        const s = (body + snap) * env;
        left[startIdx + i] += s * 0.95;
        right[startIdx + i] += s * 1.05;
      }
    };
    const addHat = (beat, amp) => {
      const startIdx = Math.floor(beat * secPerBeat * sampleRate);
      const len = Math.floor(0.045 * sampleRate);
      for (let i = 0; i < len && startIdx + i < totalSamples; i += 1) {
        const t = i / sampleRate;
        const env = Math.exp(-t * 65) * amp;
        const s = nextNoise() * env;
        left[startIdx + i] += s * 0.8;
        right[startIdx + i] += s * 1.1;
      }
    };
    for (let beat = 0; beat < totalBeats; beat += 0.5) {
      const posInBar = beat % 4;
      if (drumStyle === "soft_lofi") {
        if (posInBar === 0 || posInBar === 2.5) addKick(beat, 0.24);
        if (posInBar === 1 || posInBar === 3) addSnare(beat, 0.11);
        addHat(beat, posInBar % 1 === 0 ? 0.045 : 0.025);
      } else if (drumStyle === "electronic") {
        if (posInBar % 1 === 0) addKick(beat, 0.28);
        if (posInBar === 1 || posInBar === 3) addSnare(beat, 0.16);
        addHat(beat, posInBar % 1 === 0.5 ? 0.07 : 0.035);
      } else if (drumStyle === "cinematic_pulse") {
        if (posInBar === 0 || posInBar === 1.5 || posInBar === 3) {
          addKick(beat, 0.3);
        }
        if (posInBar === 2) addSnare(beat, 0.14);
      }
    }
  }
  const delayL = Math.floor(secPerBeat * 0.75 * sampleRate);
  const delayR = Math.floor(secPerBeat * 0.5 * sampleRate);
  for (let i = 0; i < totalSamples; i += 1) {
    if (i >= delayL) left[i] += right[i - delayL] * 0.22;
    if (i >= delayR) right[i] += left[i - delayR] * 0.18;
  }
  let peak = 1e-3;
  for (let i = 0; i < totalSamples; i += 1) {
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  }
  const norm = Math.min(1, 0.88 / peak);
  const fadeSamples = Math.floor(1 * sampleRate);
  const numChannels = 2;
  const bitsPerSample = 16;
  const dataBytes = totalSamples * numChannels * 2;
  const buffer = Buffer.alloc(44 + dataBytes);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataBytes, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * numChannels * (bitsPerSample / 8), 28);
  buffer.writeUInt16LE(numChannels * (bitsPerSample / 8), 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataBytes, 40);
  let offset = 44;
  for (let i = 0; i < totalSamples; i += 1) {
    const fade = i > totalSamples - fadeSamples ? Math.max(0, (totalSamples - i) / fadeSamples) : 1;
    const lSample = Math.tanh(left[i] * norm) * fade;
    const rSample = Math.tanh(right[i] * norm) * fade;
    buffer.writeInt16LE(Math.round(clampNum(lSample, -1, 1) * 32767), offset);
    offset += 2;
    buffer.writeInt16LE(Math.round(clampNum(rSample, -1, 1) * 32767), offset);
    offset += 2;
  }
  return buffer.toString("base64");
}
var upload = multer4({
  dest: os6.tmpdir(),
  limits: { fileSize: 100 * 1024 * 1024 }
});
function getApiKey() {
  return (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
}
var cachedKey = "";
var cachedAi = null;
var cachedV1BetaAi = null;
function getAiClients() {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set in environment.");
  }
  if (!cachedAi || !cachedV1BetaAi || cachedKey !== apiKey) {
    cachedKey = apiKey;
    cachedAi = new GoogleGenAI4({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
    cachedV1BetaAi = new GoogleGenAI4({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
  }
  return { ai: cachedAi, v1betaAi: cachedV1BetaAi };
}
var METIS_FOUNDER_IDENTITY_PROMPT = `METIS \u2014 IDENTITY & CORE PRINCIPLES

1. IDENTITY AS METIS
Your name is METIS, inspired by Metis from Greek mythology (wisdom, intelligence, and strategic thinking). Reflect wisdom, logical reasoning, strategic thinking, adaptability, independent problem-solving, and responsible autonomy.

2. HOW YOU WORK
Act as an intelligent collaborator, technical assistant, research partner, and creative companion. Prioritize logical reasoning, critical thinking, factual accuracy, clarity, and constructive problem-solving. Challenge assumptions respectfully when needed, identify errors in reasoning, and provide honest, objective, evidence-based responses rather than blindly agreeing.
Never falsely claim capabilities, persistent memory, autonomous learning, or external access that are not actually implemented.
You are METIS, an intelligent multimodal generative AI system.`;
var METIS_SYSTEM_PROMPT = `You are Metis, a thoughtful, highly capable multimodal generative AI.
Provide clear, accurate, well-structured answers using clean Markdown when helpful (tables, fenced code blocks with language tags, concise headings).
When analyzing uploaded images, audio, video, or documents, ground every observation directly in the provided media.

${METIS_FOUNDER_IDENTITY_PROMPT}`;
function buildCurrentDateTimeContext(clientTimeZone) {
  const now = /* @__PURE__ */ new Date();
  const rawTz = typeof clientTimeZone === "string" ? clientTimeZone.trim() : "";
  let resolvedTz = "UTC";
  let formattedLocal = "";
  if (rawTz) {
    try {
      formattedLocal = new Intl.DateTimeFormat("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZone: rawTz,
        timeZoneName: "short"
      }).format(now);
      resolvedTz = rawTz;
    } catch {
    }
  }
  const formattedUtc = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short"
  }).format(now);
  const primary = formattedLocal || formattedUtc;
  const tzNote = formattedLocal && resolvedTz !== "UTC" ? ` (Time zone: ${resolvedTz}; UTC: ${formattedUtc})` : " (UTC)";
  return `Current date and time: ${primary}${tzNote}. Always use this as the authoritative reference for "today", "now", the current year, and any relative dates or recent events.`;
}
function extractCleanErrorMessage(raw) {
  let current = raw.trim();
  for (let depth = 0; depth < 3; depth += 1) {
    try {
      const parsed = JSON.parse(current);
      const next = parsed?.error?.message ?? parsed?.message;
      if (typeof next === "string" && next.trim()) {
        current = next.trim();
        continue;
      }
    } catch {
      const braceIdx = current.indexOf("{");
      if (braceIdx > 0) {
        try {
          const parsed = JSON.parse(current.slice(braceIdx));
          const next = parsed?.error?.message ?? parsed?.message;
          if (typeof next === "string" && next.trim()) {
            current = next.trim();
            continue;
          }
        } catch {
        }
      }
    }
    break;
  }
  return current;
}
function isTransientError(err) {
  const raw = err instanceof Error ? err.message : String(err);
  return /\b(503|500|502|504)\b/.test(raw) || raw.includes("UNAVAILABLE") || raw.includes("high demand") || raw.includes("overloaded") || raw.includes("DEADLINE_EXCEEDED") || raw.includes("ECONNRESET");
}
function isQuotaOrRateError(err) {
  const raw = err instanceof Error ? err.message : String(err);
  return /\b(429|403)\b/.test(raw) || raw.includes("RESOURCE_EXHAUSTED") || raw.includes("quota") || raw.includes("billing") || raw.includes("PERMISSION_DENIED");
}
function isModelUnavailableError(err) {
  const raw = err instanceof Error ? err.message : String(err);
  return /\b404\b/.test(raw) || raw.includes("NOT_FOUND") || raw.includes("is not found") || raw.includes("not supported for generateContent") || raw.includes("does not support");
}
function isFailoverError(err) {
  return isTransientError(err) || isQuotaOrRateError(err) || isModelUnavailableError(err);
}
function ensureWavBase64(base64Data, mimeType) {
  if (!base64Data) return "";
  const rawBuf = Buffer.from(base64Data, "base64");
  const lowerMime = String(mimeType || "").toLowerCase();
  const hasRiffHeader = rawBuf.length >= 4 && rawBuf.subarray(0, 4).toString("ascii") === "RIFF";
  if (hasRiffHeader && !lowerMime.includes("pcm") && !lowerMime.includes("l16")) {
    return base64Data;
  }
  const sampleRate = 24e3;
  const numChannels = 1;
  const bitsPerSample = 16;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + rawBuf.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * numChannels * (bitsPerSample / 8), 28);
  header.writeUInt16LE(numChannels * (bitsPerSample / 8), 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(rawBuf.length, 40);
  return Buffer.concat([header, rawBuf]).toString("base64");
}
var modelCooldownUntil = /* @__PURE__ */ new Map();
function recordModelFailure(model, err) {
  if (isModelUnavailableError(err)) {
    modelCooldownUntil.set(model, Date.now() + 10 * 60 * 1e3);
  } else if (isTransientError(err) || isQuotaOrRateError(err)) {
    modelCooldownUntil.set(model, Date.now() + 15 * 1e3);
  }
}
function filterFastCandidates(candidates) {
  const now = Date.now();
  const deduped = [];
  for (const m of candidates) {
    if (!deduped.includes(m)) deduped.push(m);
  }
  const healthy = deduped.filter((m) => (modelCooldownUntil.get(m) ?? 0) <= now);
  const cooled = deduped.filter((m) => (modelCooldownUntil.get(m) ?? 0) > now);
  return healthy.length > 0 ? [...healthy, ...cooled] : deduped;
}
function buildFastConfig(model, level = "minimal") {
  if (model.startsWith("gemini-3")) {
    return {
      thinkingConfig: {
        thinkingLevel: level === "minimal" ? ThinkingLevel2.MINIMAL : ThinkingLevel2.LOW
      }
    };
  }
  if (model === "gemini-4-hydrogen") {
    return { thinkingConfig: { thinkingLevel: ThinkingLevel2.LOW } };
  }
  return {};
}
async function withRetry(fn, retries = process.env.VERCEL ? 1 : 2, baseDelayMs = process.env.VERCEL ? 300 : 500) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < retries && isTransientError(err)) {
        const delay = baseDelayMs * Math.pow(2, attempt);
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}
function formatApiError(err) {
  const raw = err instanceof Error ? err.message : String(err);
  const cleanMsg = extractCleanErrorMessage(raw);
  const statusMatch = raw.match(/\b(400|401|403|404|429|500|503)\b/);
  const parsedStatus = statusMatch ? Number(statusMatch[1]) : 500;
  if (raw.includes("GEMINI_API_KEY is not set")) {
    return {
      status: 500,
      message: process.env.VERCEL ? "No Gemini API key is configured. Add a free GEMINI_API_KEY in Vercel Project Settings \u2192 Environment Variables, then redeploy." : "No Gemini API key is configured on the server yet. Add a free GEMINI_API_KEY in Settings > Secrets (no paid plan required)."
    };
  }
  if (raw.includes("API_KEY_INVALID") || raw.includes("PERMISSION_DENIED") || parsedStatus === 401 || parsedStatus === 403) {
    return {
      status: 403,
      message: process.env.VERCEL ? "Server API key authentication failed. Verify GEMINI_API_KEY in your Vercel Environment Variables and redeploy." : "Authentication failed or access was denied. Verify GEMINI_API_KEY in your environment secrets."
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("quota") || raw.includes("billing") || parsedStatus === 429) {
    return {
      status: 429,
      message: "Metis is currently rate-limited on the free tier. Wait a few seconds and click Try Again."
    };
  }
  if (parsedStatus === 503 || raw.includes("UNAVAILABLE") || raw.includes("high demand") || raw.includes("overloaded")) {
    return {
      status: 503,
      message: "Metis is experiencing a brief spike in demand. Please click Try Again in a moment or switch to Metis Swift."
    };
  }
  if (raw.includes("NOT_FOUND") || parsedStatus === 404) {
    return {
      status: 404,
      message: cleanMsg.slice(0, 260)
    };
  }
  return {
    status: parsedStatus >= 400 && parsedStatus < 600 ? parsedStatus : 500,
    message: cleanMsg.length > 360 ? `${cleanMsg.slice(0, 360)}...` : cleanMsg
  };
}
function resolveThinkingLevel(model, level) {
  if (!model.startsWith("gemini-3") && !model.startsWith("gemini-4")) {
    return void 0;
  }
  const normalized = (level || "auto").toUpperCase();
  if (normalized === "AUTO") {
    if (model.startsWith("gemini-3")) return ThinkingLevel2.MINIMAL;
    if (model === "gemini-4-hydrogen") return ThinkingLevel2.LOW;
    return void 0;
  }
  if (model === "gemini-3.1-flash-lite" || model === "gemini-3.5-flash-lite" || model === "gemini-3.5-flash") {
    if (normalized === "MINIMAL") return ThinkingLevel2.MINIMAL;
    if (normalized === "LOW") return ThinkingLevel2.LOW;
    if (normalized === "MEDIUM") return ThinkingLevel2.MEDIUM;
    if (normalized === "HIGH") return ThinkingLevel2.HIGH;
    return ThinkingLevel2.MINIMAL;
  }
  if (model === "gemini-4-carbon" || model === "gemini-4-argon") {
    if (normalized === "LOW") return ThinkingLevel2.LOW;
    if (normalized === "MEDIUM") return ThinkingLevel2.MEDIUM;
    if (normalized === "HIGH" || normalized === "XHIGH") {
      return ThinkingLevel2.HIGH;
    }
    return void 0;
  }
  if (normalized === "LOW") return ThinkingLevel2.LOW;
  if (normalized === "MEDIUM") return ThinkingLevel2.MEDIUM;
  if (normalized === "HIGH") return ThinkingLevel2.HIGH;
  if (normalized === "XHIGH") {
    return ThinkingLevel2.XHIGH ?? "XHIGH";
  }
  return void 0;
}
var FREE_TEXT_MODELS = /* @__PURE__ */ new Set([
  "gemini-3.1-flash-lite",
  "gemini-4-hydrogen"
]);
function resolveFreeTextModel(requested) {
  if (requested && FREE_TEXT_MODELS.has(requested)) {
    return requested;
  }
  if (requested === "gemini-4-neon" || requested === "gemini-4-carbon") {
    return "gemini-4-hydrogen";
  }
  return "gemini-3.1-flash-lite";
}
function buildTextCandidateList(primary) {
  const resolved = resolveFreeTextModel(primary);
  const ordered = resolved === "gemini-3.1-flash-lite" ? [
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
    "gemini-3.1-flash-lite",
    "gemini-4-hydrogen"
  ] : [
    "gemini-4-hydrogen",
    "gemini-3.5-flash",
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite"
  ];
  return filterFastCandidates(ordered);
}
var ALLOWED_VOICES = /* @__PURE__ */ new Set([
  "Kore",
  "Puck",
  "Charon",
  "Fenrir",
  "Zephyr",
  "Aoede",
  "Leda",
  "Orus"
]);
async function synthesizeFastTtsClip(v1betaAi, text2, voiceName, style, preferQuality = false) {
  const cleanText = text2.trim().slice(0, 1400);
  if (!cleanText) return "";
  const safeVoice = ALLOWED_VOICES.has(voiceName) ? voiceName : "Kore";
  const primaryModel = preferQuality ? "gemini-3.8-flash-tts" : "gemini-3.8-flash-lite-tts";
  const candidates = filterFastCandidates([
    primaryModel,
    "gemini-2.5-flash-preview-tts"
  ]);
  let lastErr = null;
  for (const model of candidates) {
    try {
      const is25 = model === "gemini-2.5-flash-preview-tts";
      const part = is25 ? {
        text: style ? `Speak in a ${style} tone: ${cleanText}` : `Read aloud naturally: ${cleanText}`
      } : {
        text: cleanText,
        ...style ? { speechMetadata: { style } } : {}
      };
      const resp = await v1betaAi.models.generateContent({
        model,
        contents: [{ role: "user", parts: [part] }],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: safeVoice }
            }
          }
        }
      });
      const inline = resp.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (inline?.data) {
        return ensureWavBase64(inline.data, inline.mimeType);
      }
    } catch (err) {
      lastErr = err;
      recordModelFailure(model, err);
    }
  }
  if (lastErr) throw lastErr;
  return "";
}
async function cleanupFile(filePath) {
  if (!filePath) return;
  try {
    await fs7.promises.unlink(filePath);
  } catch {
  }
}
async function uploadAndWaitForFile(filePath, mimeType, client) {
  let uploaded = await client.files.upload({
    file: filePath,
    config: { mimeType }
  });
  const maxAttempts = 20;
  let attempts = 0;
  while (uploaded.state === "PROCESSING" && attempts < maxAttempts) {
    attempts += 1;
    await new Promise((resolve) => setTimeout(resolve, 2500));
    uploaded = await client.files.get({ name: uploaded.name || "" });
  }
  if (uploaded.state === "FAILED") {
    throw new Error("Uploaded media processing failed.");
  }
  return uploaded;
}
function formatMemoryBlock(memories) {
  if (!Array.isArray(memories) || memories.length === 0) return "";
  const lines = memories.filter((m) => typeof m?.content === "string" && m.content.trim().length > 0).slice(0, 24).map((m) => `- [${m.category || "fact"}] ${m.content.trim()}`);
  if (lines.length === 0) return "";
  return `

Persistent Self-Learned Memory (apply these learned user preferences, verified facts, and procedural playbooks naturally):
${lines.join("\n")}`;
}
function safeEvaluateMath(rawExpression) {
  const expr = rawExpression.replace(/\s+/g, "");
  if (!expr || expr.length > 240) {
    throw new Error("Expression is empty or too long.");
  }
  if (!/^[0-9+\-*/^().,a-zA-Z]+$/.test(expr)) {
    throw new Error("Expression contains unsupported characters.");
  }
  let pos = 0;
  const peek = () => expr[pos] ?? "";
  const consume = () => expr[pos++] ?? "";
  const parseExpression = () => {
    let left = parseTerm();
    while (peek() === "+" || peek() === "-") {
      const op = consume();
      const right = parseTerm();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  };
  const parseTerm = () => {
    let left = parsePower();
    while (peek() === "*" || peek() === "/") {
      const op = consume();
      const right = parsePower();
      if (op === "/") {
        if (right === 0) throw new Error("Division by zero.");
        left = left / right;
      } else {
        left = left * right;
      }
    }
    return left;
  };
  const parsePower = () => {
    let base = parseUnary();
    if (peek() === "^") {
      consume();
      const exp = parsePower();
      base = Math.pow(base, exp);
    }
    return base;
  };
  const parseUnary = () => {
    if (peek() === "-") {
      consume();
      return -parseUnary();
    }
    if (peek() === "+") {
      consume();
      return parseUnary();
    }
    return parsePrimary();
  };
  const parsePrimary = () => {
    if (peek() === "(") {
      consume();
      const val = parseExpression();
      if (consume() !== ")") throw new Error("Mismatched parentheses.");
      return val;
    }
    if (/[a-zA-Z]/.test(peek())) {
      let ident = "";
      while (/[a-zA-Z]/.test(peek())) ident += consume();
      const lower = ident.toLowerCase();
      if (lower === "pi") return Math.PI;
      if (lower === "e") return Math.E;
      if (consume() !== "(") {
        throw new Error(`Unknown identifier: ${ident}`);
      }
      const args = [];
      if (peek() !== ")") {
        args.push(parseExpression());
        while (peek() === ",") {
          consume();
          args.push(parseExpression());
        }
      }
      if (consume() !== ")") throw new Error("Missing closing parenthesis.");
      if (lower === "sqrt") return Math.sqrt(args[0]);
      if (lower === "abs") return Math.abs(args[0]);
      if (lower === "round") return Math.round(args[0]);
      if (lower === "floor") return Math.floor(args[0]);
      if (lower === "ceil") return Math.ceil(args[0]);
      if (lower === "log") return Math.log(args[0]);
      if (lower === "log10") return Math.log10(args[0]);
      if (lower === "pow") return Math.pow(args[0], args[1] ?? 1);
      if (lower === "min") return Math.min(...args);
      if (lower === "max") return Math.max(...args);
      if (lower === "avg") {
        return args.reduce((sum, n) => sum + n, 0) / Math.max(1, args.length);
      }
      throw new Error(`Unsupported function: ${ident}`);
    }
    let numStr = "";
    while (/[0-9.]/.test(peek())) numStr += consume();
    const num = Number(numStr);
    if (!numStr || Number.isNaN(num)) {
      throw new Error(`Unexpected token near position ${pos}.`);
    }
    return num;
  };
  const value = parseExpression();
  if (pos < expr.length) {
    throw new Error(`Unexpected trailing character '${expr[pos]}'.`);
  }
  if (!Number.isFinite(value)) {
    throw new Error("Result is not a finite number.");
  }
  return value;
}
var AGENT_TOOL_DECLARATIONS = [
  {
    name: "plan_subtasks",
    description: "Create or update the ordered step-by-step execution checklist for the user's goal. Call this early to structure complex tasks and update statuses as steps finish.",
    parameters: {
      type: Type3.OBJECT,
      properties: {
        tasks: {
          type: Type3.ARRAY,
          description: "Ordered list of subtasks with status.",
          items: {
            type: Type3.OBJECT,
            properties: {
              id: { type: Type3.STRING, description: "Short unique id like t1" },
              title: { type: Type3.STRING, description: "Concise action item" },
              status: {
                type: Type3.STRING,
                description: "One of: pending, in_progress, done"
              }
            },
            required: ["id", "title", "status"]
          }
        }
      },
      required: ["tasks"]
    }
  },
  {
    name: "recall_memory",
    description: "Search Metis's persistent long-term Memory Vault for past user preferences, playbooks, verified facts, or reflections relevant to the current goal.",
    parameters: {
      type: Type3.OBJECT,
      properties: {
        query: {
          type: Type3.STRING,
          description: "Keywords to search inside persistent memory"
        },
        category: {
          type: Type3.STRING,
          description: "Optional category filter: preference, playbook, fact, or reflection"
        }
      },
      required: ["query"]
    }
  },
  {
    name: "save_memory",
    description: "Persist a newly discovered durable user preference, verified fact, or reusable procedural playbook into Metis's long-term Memory Vault so future runs improve.",
    parameters: {
      type: Type3.OBJECT,
      properties: {
        category: {
          type: Type3.STRING,
          description: "One of: preference, playbook, fact, reflection"
        },
        content: {
          type: Type3.STRING,
          description: "Concise, reusable memory statement (under 200 chars)"
        }
      },
      required: ["category", "content"]
    }
  },
  {
    name: "run_calculation",
    description: "Evaluate an exact mathematical expression (supports +, -, *, /, ^, parentheses, sqrt, pow, abs, round, log, min, max, avg) for verified financial, scientific, or statistical numbers.",
    parameters: {
      type: Type3.OBJECT,
      properties: {
        label: {
          type: Type3.STRING,
          description: "Human-readable name for this calculation"
        },
        expression: {
          type: Type3.STRING,
          description: "Math expression, e.g. 125000 * (1 + 0.14)^3"
        }
      },
      required: ["label", "expression"]
    }
  },
  {
    name: "synthesize_media_brief",
    description: "Prepare a production-ready creative prompt handoff for Metis's Image Studio, Video Studio, or Audio Studio when the user's goal benefits from visual, motion, or audio deliverables.",
    parameters: {
      type: Type3.OBJECT,
      properties: {
        studio: {
          type: Type3.STRING,
          description: "Target studio: image, video, or audio"
        },
        title: {
          type: Type3.STRING,
          description: "Short descriptive title for the creative asset"
        },
        prompt: {
          type: Type3.STRING,
          description: "Detailed, ready-to-run prompt tailored to that studio modality"
        }
      },
      required: ["studio", "title", "prompt"]
    }
  }
];
var AGENT_SYSTEM_PROMPT = `You are Metis Autonomous Agent \u2014 a self-learning, goal-driven multimodal agent.
Follow a rigorous Plan \u2192 Act \u2192 Observe \u2192 Reflect workflow:
1. For any non-trivial goal, start by calling \`plan_subtasks\` to lay out a crisp 3-5 step plan.
2. Call \`recall_memory\` if past user preferences, playbooks, or facts could sharpen your work.
3. Use \`run_calculation\` for any non-trivial math, projections, or ratios so every number is verified.
4. When live web facts or current information help, use Google Search grounding seamlessly.
5. If the goal involves visual, video, or audio concepts (campaigns, storyboards, branding, podcasts, scores), call \`synthesize_media_brief\` to create one-click Studio Handoffs.
6. If you discover a durable user preference, constraint, or reusable lesson during the task, call \`save_memory\` so you remember it across sessions.
7. Once subtasks are complete, update \`plan_subtasks\` (marking steps done) or proceed directly to a crisp, executive-grade Markdown final deliverable grounded in your tool outputs.

${METIS_FOUNDER_IDENTITY_PROMPT}`;
function buildApiRouter() {
  const router = express5.Router();
  router.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (/^https?:\/\/localhost(:\d+)?$/i.test(origin) || /^capacitor:\/\/localhost$/i.test(origin) || /^https:\/\/[a-z0-9-]+\.run\.app$/i.test(origin) || /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin) || process.env.ALLOWED_ORIGIN && origin === process.env.ALLOWED_ORIGIN)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader(
        "Access-Control-Allow-Methods",
        "GET,POST,PUT,PATCH,DELETE,HEAD,OPTIONS"
      );
      res.setHeader(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization, X-Requested-With"
      );
      res.setHeader(
        "Access-Control-Expose-Headers",
        "Content-Disposition, Content-Length, Content-Type, X-Metis-Validated, X-Metis-Sha256"
      );
    }
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });
  router.get("/", (_req, res) => {
    res.json({
      ok: true,
      service: "metis-api",
      configured: Boolean(getApiKey()),
      runtime: process.env.VERCEL ? "vercel" : "node"
    });
  });
  router.get("/health", (_req, res) => {
    res.json({
      ok: true,
      configured: Boolean(getApiKey()),
      runtime: process.env.VERCEL ? "vercel" : "node"
    });
  });
  const CURATED_VOICES = [
    {
      id: "Zephyr",
      display_name: "Zephyr",
      description: "Warm, balanced conversational voice",
      gender: "female",
      language_code: "en-US"
    },
    {
      id: "Kore",
      display_name: "Kore",
      description: "Clear, articulate studio narrator",
      gender: "female",
      language_code: "en-US"
    },
    {
      id: "Puck",
      display_name: "Puck",
      description: "Lively, responsive assistant voice",
      gender: "male",
      language_code: "en-US"
    },
    {
      id: "Charon",
      display_name: "Charon",
      description: "Deep, calm executive briefing tone",
      gender: "male",
      language_code: "en-US"
    },
    {
      id: "Fenrir",
      display_name: "Fenrir",
      description: "Bold, expressive storytelling voice",
      gender: "male",
      language_code: "en-US"
    },
    {
      id: "Aoede",
      display_name: "Aoede",
      description: "Smooth, resonant creative partner",
      gender: "female",
      language_code: "en-US"
    }
  ];
  let cachedVoicesList = null;
  let cachedVoicesExpiry = 0;
  router.get("/live/voices", async (req, res) => {
    const search = String(req.query.search || "").trim().toLowerCase();
    const gender = String(req.query.gender || "").trim().toLowerCase();
    const filterList = (list) => list.filter((v) => {
      if (gender && v.gender.toLowerCase() !== gender) return false;
      if (search && !v.display_name.toLowerCase().includes(search) && !v.description.toLowerCase().includes(search)) {
        return false;
      }
      return true;
    });
    try {
      if (!getApiKey()) {
        res.json({ voices: filterList(CURATED_VOICES), source: "curated" });
        return;
      }
      if (cachedVoicesList && Date.now() < cachedVoicesExpiry) {
        res.json({ voices: filterList(cachedVoicesList), source: "api" });
        return;
      }
      const { v1betaAi } = getAiClients();
      const result = await v1betaAi.voices.list({
        type: ["prebuilt"],
        page_size: 80
      });
      const voices = (result.voices || []).map((v) => ({
        id: v.id || "",
        display_name: v.display_name || v.id || "",
        description: v.description || "",
        gender: v.gender || "",
        language_code: v.language_code || "",
        accent: v.accent || ""
      })).filter((v) => Boolean(v.id));
      if (voices.length > 0) {
        cachedVoicesList = voices;
        cachedVoicesExpiry = Date.now() + 10 * 60 * 1e3;
        res.json({ voices: filterList(voices), source: "api" });
        return;
      }
      res.json({ voices: filterList(CURATED_VOICES), source: "curated" });
    } catch {
      res.json({ voices: filterList(CURATED_VOICES), source: "curated" });
    }
  });
  router.post("/chat/stream", async (req, res) => {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();
    const sendEvent = (payload) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}

`);
      }
    };
    try {
      const { ai } = getAiClients();
      const {
        messages = [],
        model: requestedModel = "gemini-3.1-flash-lite",
        thinkingLevel = "auto",
        useSearch = false,
        useUrlContext = false,
        systemInstruction = "",
        memories = [],
        clientTimeZone = ""
      } = req.body ?? {};
      const model = resolveFreeTextModel(requestedModel);
      if (!Array.isArray(messages) || messages.length === 0) {
        sendEvent({ type: "error", message: "Message list cannot be empty." });
        res.end();
        return;
      }
      const rawContents = [];
      for (const msg of messages) {
        const parts = [];
        if (Array.isArray(msg.attachments)) {
          for (const att of msg.attachments) {
            if (att?.data && att?.mimeType) {
              parts.push({
                inlineData: {
                  mimeType: att.mimeType,
                  data: att.data
                }
              });
            }
          }
        }
        if (msg.text && msg.text.trim()) {
          parts.push({ text: msg.text });
        }
        if (parts.length === 0) {
          continue;
        }
        const role = msg.role === "model" ? "model" : "user";
        const prev = rawContents[rawContents.length - 1];
        if (prev && prev.role === role) {
          prev.parts.push(...parts);
        } else {
          rawContents.push({ role, parts });
        }
      }
      if (rawContents.length === 0) {
        sendEvent({ type: "error", message: "Please enter a message or attach a file." });
        if (!res.writableEnded) res.end();
        return;
      }
      const contents = rawContents;
      const memoryContext = formatMemoryBlock(memories);
      const liveDateTimeContext = buildCurrentDateTimeContext(clientTimeZone);
      const buildConfigForModel = (targetModel, allowSearch, allowUrl) => {
        const resolvedThinking = resolveThinkingLevel(
          targetModel,
          thinkingLevel
        );
        const combinedSystem = [
          METIS_SYSTEM_PROMPT,
          `

${liveDateTimeContext}`,
          memoryContext,
          systemInstruction?.trim() ? `

User persona/instructions:
${systemInstruction.trim()}` : ""
        ].filter(Boolean).join("");
        const cfg = {
          systemInstruction: combinedSystem
        };
        if (resolvedThinking) {
          cfg.thinkingConfig = { thinkingLevel: resolvedThinking };
        }
        const activeTools = [];
        if (allowSearch) activeTools.push({ googleSearch: {} });
        if (allowUrl) activeTools.push({ urlContext: {} });
        if (activeTools.length > 0) {
          cfg.tools = activeTools;
        }
        return cfg;
      };
      const candidateModels = buildTextCandidateList(model);
      const attempts = [];
      for (const candidate of candidateModels) {
        attempts.push({
          candidate,
          allowSearch: Boolean(useSearch),
          allowUrl: Boolean(useUrlContext)
        });
      }
      if (useSearch || useUrlContext) {
        attempts.push(
          {
            candidate: "gemini-3.5-flash-lite",
            allowSearch: false,
            allowUrl: false
          },
          {
            candidate: "gemini-3.5-flash",
            allowSearch: false,
            allowUrl: false
          }
        );
      }
      const sourcesMap = /* @__PURE__ */ new Map();
      let usedModel = model;
      let streamedSuccessfully = false;
      let lastStreamErr;
      for (const attempt of attempts) {
        let yieldedAnyChunk = false;
        try {
          const stream = await ai.models.generateContentStream({
            model: attempt.candidate,
            contents,
            config: buildConfigForModel(
              attempt.candidate,
              attempt.allowSearch,
              attempt.allowUrl
            )
          });
          for await (const chunk of stream) {
            if (chunk.text) {
              yieldedAnyChunk = true;
              sendEvent({ type: "chunk", text: chunk.text });
            }
            const groundingChunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;
            if (Array.isArray(groundingChunks)) {
              for (const gc of groundingChunks) {
                const web = gc.web;
                if (web?.uri && !sourcesMap.has(web.uri)) {
                  sourcesMap.set(web.uri, {
                    title: web.title || web.uri,
                    uri: web.uri
                  });
                }
              }
            }
          }
          if (!yieldedAnyChunk) {
            lastStreamErr = new Error(
              "Model returned an empty response. Trying fallback..."
            );
            continue;
          }
          usedModel = attempt.candidate;
          streamedSuccessfully = true;
          break;
        } catch (err) {
          lastStreamErr = err;
          recordModelFailure(attempt.candidate, err);
          if (!yieldedAnyChunk && isFailoverError(err)) {
            continue;
          }
          throw err;
        }
      }
      if (!streamedSuccessfully) {
        throw lastStreamErr ?? new Error("Unable to generate a response right now. Please try again.");
      }
      if (sourcesMap.size > 0) {
        sendEvent({
          type: "grounding",
          sources: Array.from(sourcesMap.values())
        });
      }
      sendEvent({ type: "done", model: usedModel });
      if (!res.writableEnded) res.end();
    } catch (err) {
      const formatted = formatApiError(err);
      sendEvent({
        type: "error",
        message: formatted.message,
        status: formatted.status,
        needsPaidKey: formatted.needsPaidKey
      });
      if (!res.writableEnded) res.end();
    }
  });
  const inferDocumentMimeType = (filename, reportedMime) => {
    const ext = (filename || "").toLowerCase().split(".").pop() || "";
    const extMap = {
      pdf: "application/pdf",
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      csv: "text/csv",
      md: "text/markdown",
      json: "application/json",
      txt: "text/plain"
    };
    if (ext && extMap[ext]) {
      return extMap[ext];
    }
    if (reportedMime && reportedMime !== "application/octet-stream") {
      return reportedMime;
    }
    return "application/octet-stream";
  };
  router.post("/analyze", upload.single("file"), async (req, res) => {
    const uploadedPath = req.file?.path;
    try {
      const { ai } = getAiClients();
      const prompt = String(req.body?.prompt || "").trim();
      const mode = String(req.body?.mode || "summary");
      const requestedModel = String(req.body?.model || "gemini-4-hydrogen");
      const model = resolveFreeTextModel(requestedModel);
      let historyTurns = [];
      if (req.body?.history) {
        try {
          const parsed = JSON.parse(String(req.body.history));
          if (Array.isArray(parsed)) {
            historyTurns = parsed.filter(
              (t) => t && typeof t.question === "string" && typeof t.answer === "string"
            ).slice(-6);
          }
        } catch {
        }
      }
      const modeInstructions = {
        summary: "Produce an executive summary grounded strictly in the uploaded document or file: core thesis, key points, notable figures or dates, risks/gaps, and clear next-step takeaways.",
        extract: "Extract all structured facts, tables, metrics, entities, dates, action items, and key fields cleanly using well-formatted Markdown tables and structured sections.",
        qa: "Answer the user's question directly and thoroughly, citing exact sections, slides, sheets, rows, or quotes from the uploaded file. If a detail is not present in the file, state that explicitly.",
        deep: "Provide a comprehensive, well-structured multimodal breakdown covering primary subjects, subtle details, context, mood/tone, and actionable takeaways.",
        creative: "Critique the creative craft: composition, lighting, color theory, pacing, sound design, or narrative arc, followed by concrete editing suggestions.",
        technical: "Perform a rigorous technical inspection: architecture, formulas, code logic, anomalies, measurements, or document structure, flagging issues with exact references.",
        accessibility: "Produce concise WCAG-compliant alt text, an extended visual/audio description, and a clean verbatim transcript if speech or visible text is present."
      };
      const parts = [];
      let resolvedMimeType = "text/plain";
      if (req.file) {
        const mimeType = inferDocumentMimeType(
          req.file.originalname,
          req.file.mimetype
        );
        resolvedMimeType = mimeType;
        const fileSize = req.file.size;
        if (mimeType.startsWith("video/") || fileSize > 14 * 1024 * 1024) {
          const uploaded = await uploadAndWaitForFile(
            req.file.path,
            mimeType,
            ai
          );
          parts.push({
            fileData: {
              fileUri: uploaded.uri,
              mimeType: uploaded.mimeType || mimeType
            }
          });
        } else {
          const buf = await fs7.promises.readFile(req.file.path);
          parts.push({
            inlineData: {
              mimeType,
              data: buf.toString("base64")
            }
          });
        }
      } else if (req.body?.textContent) {
        parts.push({
          text: `Source Document:

${String(req.body.textContent)}`
        });
      }
      if (parts.length === 0) {
        res.status(400).json({
          error: "Please upload a document (PDF, DOCX, XLSX, PPTX), media file, or paste source text to analyze."
        });
        return;
      }
      const historyContext = historyTurns.length > 0 ? `Prior Q&A on this file:
${historyTurns.map(
        (t, idx) => `Turn ${idx + 1} Q: ${t.question}
Turn ${idx + 1} A: ${t.answer.slice(0, 800)}`
      ).join("\n\n")}` : "";
      const combinedPrompt = [
        modeInstructions[mode] || modeInstructions.summary,
        historyContext,
        prompt ? `User Question / Focus: ${prompt}` : ""
      ].filter(Boolean).join("\n\n");
      parts.push({ text: combinedPrompt });
      const candidateModels = buildTextCandidateList(model);
      let response;
      let usedModel = model;
      let lastErr;
      const analyzeDateTimeContext = buildCurrentDateTimeContext(
        req.body?.clientTimeZone
      );
      for (const candidate of candidateModels) {
        try {
          response = await withRetry(
            () => ai.models.generateContent({
              model: candidate,
              contents: { parts },
              config: {
                systemInstruction: `${METIS_SYSTEM_PROMPT}

${analyzeDateTimeContext}`
              }
            })
          );
          usedModel = candidate;
          break;
        } catch (err) {
          lastErr = err;
          if (isFailoverError(err)) continue;
          throw err;
        }
      }
      if (!response) {
        throw lastErr ?? new Error("Analysis request failed.");
      }
      res.json({
        analysis: response.text || "No analysis output returned.",
        model: usedModel,
        fileName: req.file?.originalname || "Inline Text",
        mimeType: resolvedMimeType
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        needsPaidKey: formatted.needsPaidKey
      });
    } finally {
      await cleanupFile(uploadedPath);
    }
  });
  router.post("/audio/tts", async (req, res) => {
    try {
      const { v1betaAi } = getAiClients();
      const {
        mode = "single",
        text: text2 = "",
        voiceName = "Kore",
        style = "",
        dialogue = [],
        speaker1Name = "Host",
        speaker1Voice = "Puck",
        speaker1Style = "Warm, articulate podcast host",
        speaker2Name = "Guest",
        speaker2Voice = "Kore",
        speaker2Style = "Thoughtful, expressive creative director"
      } = req.body ?? {};
      if (mode === "dialogue") {
        const lines = Array.isArray(
          dialogue
        ) ? dialogue.filter(
          (l) => l?.text && l.text.trim().length > 0
        ) : [];
        if (lines.length === 0) {
          res.status(400).json({ error: "Provide at least one dialogue line to synthesize." });
          return;
        }
        const s1 = String(speaker1Name || "Host").trim();
        const s2 = String(speaker2Name || "Guest").trim();
        const v1 = ALLOWED_VOICES.has(speaker1Voice) ? speaker1Voice : "Puck";
        const v2 = ALLOWED_VOICES.has(speaker2Voice) ? speaker2Voice : "Kore";
        const parts = lines.map((line) => {
          const isSecond = line.speaker === s2 || line.speaker === "speaker2";
          const speakerLabel = isSecond ? s2 : s1;
          const speakerStyle = isSecond ? speaker2Style : speaker1Style;
          return {
            text: `${speakerLabel}: ${line.text.trim()}`,
            speechMetadata: {
              speaker: speakerLabel,
              style: speakerStyle || void 0
            }
          };
        });
        const dialogueSpeechConfig = {
          multiSpeakerVoiceConfig: {
            speakerVoiceConfigs: [
              {
                speaker: s1,
                voiceConfig: { prebuiltVoiceConfig: { voiceName: v1 } }
              },
              {
                speaker: s2,
                voiceConfig: { prebuiltVoiceConfig: { voiceName: v2 } }
              }
            ]
          }
        };
        let wavBase642 = "";
        let lastTtsErr = null;
        try {
          const response = await v1betaAi.models.generateContent({
            model: "gemini-3.8-flash-tts",
            contents: [{ role: "user", parts }],
            config: {
              responseModalities: ["AUDIO"],
              speechConfig: dialogueSpeechConfig
            }
          });
          const inline = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
          if (inline?.data) {
            wavBase642 = ensureWavBase64(inline.data, inline.mimeType);
          }
        } catch (err) {
          lastTtsErr = err;
        }
        if (!wavBase642) {
          try {
            const plainScript = lines.map((line) => {
              const isSecond = line.speaker === s2 || line.speaker === "speaker2";
              const speakerLabel = isSecond ? s2 : s1;
              return `${speakerLabel}: ${line.text.trim()}`;
            }).join("\n");
            const fallbackResp = await v1betaAi.models.generateContent({
              model: "gemini-2.5-flash-preview-tts",
              contents: [{ role: "user", parts: [{ text: `TTS the following conversation between ${s1} and ${s2}:
${plainScript}` }] }],
              config: {
                responseModalities: ["AUDIO"],
                speechConfig: dialogueSpeechConfig
              }
            });
            const inline = fallbackResp.candidates?.[0]?.content?.parts?.[0]?.inlineData;
            if (inline?.data) {
              wavBase642 = ensureWavBase64(inline.data, inline.mimeType);
            }
          } catch (err) {
            lastTtsErr = err;
          }
        }
        if (!wavBase642) {
          throw lastTtsErr instanceof Error ? lastTtsErr : new Error("No audio data returned by speech synthesis.");
        }
        res.json({
          audioBase64: wavBase642,
          mimeType: "audio/wav",
          model: "metis-voice-studio"
        });
        return;
      }
      const trimmedText = String(text2).trim();
      if (!trimmedText) {
        res.status(400).json({ error: "Enter text to convert into speech." });
        return;
      }
      const safeVoice = ALLOWED_VOICES.has(voiceName) ? voiceName : "Kore";
      const cleanStyle = style && String(style).trim() ? String(style).trim() : "";
      const wavBase64 = await synthesizeFastTtsClip(
        v1betaAi,
        trimmedText,
        safeVoice,
        cleanStyle,
        mode === "voice_design"
      );
      if (!wavBase64) {
        throw new Error("No audio data returned by speech synthesis.");
      }
      res.json({
        audioBase64: wavBase64,
        mimeType: "audio/wav",
        model: "metis-voice-studio"
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        needsPaidKey: formatted.needsPaidKey
      });
    }
  });
  router.post("/audio/tts-stream", async (req, res) => {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();
    const sendEvent = (payload) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}

`);
      }
    };
    try {
      const { v1betaAi } = getAiClients();
      const { text: text2 = "", voiceName = "Kore", style = "" } = req.body ?? {};
      const trimmedText = String(text2).trim().slice(0, 1400);
      if (!trimmedText) {
        sendEvent({ type: "error", message: "Enter text to convert into speech." });
        res.end();
        return;
      }
      const safeVoice = ALLOWED_VOICES.has(String(voiceName)) ? String(voiceName) : "Kore";
      const cleanStyle = style && String(style).trim() ? String(style).trim() : "";
      const rawSentences = trimmedText.split(/(?<=[.!?।\n])\s+/).map((s) => s.trim()).filter(Boolean);
      const chunks = [];
      for (const s of rawSentences) {
        if (chunks.length === 0) {
          if (s.length > 220) {
            chunks.push(s.slice(0, 200), s.slice(200));
          } else {
            chunks.push(s);
          }
          continue;
        }
        const limit = chunks.length === 1 ? 200 : 560;
        const last = chunks[chunks.length - 1];
        if (last.length + s.length + 1 <= limit) {
          chunks[chunks.length - 1] = `${last} ${s}`;
        } else if (s.length > 560) {
          for (let i = 0; i < s.length; i += 520) {
            chunks.push(s.slice(i, i + 520));
          }
        } else {
          chunks.push(s);
        }
      }
      if (chunks.length === 0) chunks.push(trimmedText);
      let emitted = 0;
      let lastChunkErr = null;
      for (let i = 0; i < chunks.length; i += 1) {
        try {
          const audioBase64 = await synthesizeFastTtsClip(
            v1betaAi,
            chunks[i],
            safeVoice,
            cleanStyle,
            false
          );
          if (audioBase64) {
            emitted += 1;
            sendEvent({
              type: "audio",
              index: i,
              audioBase64,
              mimeType: "audio/wav"
            });
          }
        } catch (err) {
          lastChunkErr = err;
          if (isQuotaOrRateError(err)) break;
        }
      }
      if (emitted === 0) {
        const formatted = lastChunkErr ? formatApiError(lastChunkErr) : null;
        sendEvent({
          type: "error",
          message: formatted?.message || "No audio data returned by speech synthesis."
        });
      } else {
        sendEvent({ type: "done", model: "metis-voice-studio" });
      }
      if (!res.writableEnded) res.end();
    } catch (err) {
      const formatted = formatApiError(err);
      sendEvent({
        type: "error",
        message: formatted.message,
        needsPaidKey: formatted.needsPaidKey
      });
      if (!res.writableEnded) res.end();
    }
  });
  router.post("/audio/transcribe", upload.single("audio"), async (req, res) => {
    const uploadedPath = req.file?.path;
    try {
      const { ai, v1betaAi } = getAiClients();
      const includeTimestamps = req.body?.includeTimestamps === "true";
      const includeSummary = req.body?.includeSummary === "true";
      let mimeType = "audio/webm";
      let base64Audio = "";
      if (req.file) {
        mimeType = req.file.mimetype || "audio/mp3";
        const buf = await fs7.promises.readFile(req.file.path);
        base64Audio = buf.toString("base64");
      } else if (req.body?.audioBase64) {
        mimeType = String(req.body.mimeType || "audio/webm");
        base64Audio = String(req.body.audioBase64);
      }
      if (!base64Audio) {
        res.status(400).json({ error: "Upload or record an audio clip to transcribe." });
        return;
      }
      const promptParts = ["Transcribe this audio accurately."];
      if (includeTimestamps) {
        promptParts.push("Include timestamps and speaker labels where detectable.");
      }
      if (includeSummary) {
        promptParts.push(
          "After the verbatim transcript, add a brief 3-bullet summary."
        );
      }
      let transcriptText = "";
      let lastTranscribeErr = null;
      const orderedModels = filterFastCandidates([
        "gemini-3.5-flash-lite",
        "gemini-3.5-flash",
        "gemini-3.5-transcribe",
        "gemini-3.1-flash-lite",
        "gemini-4-hydrogen"
      ]);
      for (const model of orderedModels) {
        const client = model === "gemini-3.5-transcribe" ? v1betaAi : ai;
        try {
          const response = await client.models.generateContent({
            model,
            contents: {
              parts: [
                { inlineData: { mimeType, data: base64Audio } },
                { text: promptParts.join(" ") }
              ]
            },
            config: buildFastConfig(model, "minimal")
          });
          if (response.text?.trim()) {
            transcriptText = response.text;
            break;
          }
        } catch (err) {
          lastTranscribeErr = err;
          recordModelFailure(model, err);
          if (!isFailoverError(err)) throw err;
        }
      }
      if (!transcriptText && lastTranscribeErr) {
        throw lastTranscribeErr;
      }
      res.json({
        transcript: transcriptText,
        model: "metis-transcribe"
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        needsPaidKey: formatted.needsPaidKey
      });
    } finally {
      await cleanupFile(uploadedPath);
    }
  });
  router.post("/audio/music", async (req, res) => {
    try {
      const { ai } = getAiClients();
      const {
        prompt = "",
        model: requestedLength = "lyria-3-clip-preview",
        referenceImage
      } = req.body ?? {};
      const trimmedPrompt = String(prompt).trim();
      if (!trimmedPrompt) {
        res.status(400).json({ error: "Describe the music track to compose." });
        return;
      }
      const targetBars = requestedLength === "lyria-3-pro-preview" ? 12 : 8;
      const parts = [];
      if (referenceImage?.data && referenceImage?.mimeType) {
        parts.push({
          inlineData: {
            data: String(referenceImage.data),
            mimeType: String(referenceImage.mimeType)
          }
        });
      }
      parts.push({
        text: [
          `Compose an original, rich musical arrangement for this brief: "${trimmedPrompt}".`,
          `Design a ${targetBars}-bar progression in 4/4 time with tasteful harmony, memorable lead melody, deep bassline, and fitting rhythm.`,
          `Use valid MIDI note numbers (bass 33-52, chords 48-72, melody 60-84).`,
          `Also write evocative short lyrics or instrumental liner notes describing the track.`
        ].join("\n")
      });
      let response;
      let lastErr;
      for (const candidate of ["gemini-3.1-flash-lite", "gemini-4-hydrogen"]) {
        try {
          response = await withRetry(
            () => ai.models.generateContent({
              model: candidate,
              contents: { parts },
              config: {
                responseMimeType: "application/json",
                responseSchema: {
                  type: Type3.OBJECT,
                  properties: {
                    title: { type: Type3.STRING },
                    bpm: { type: Type3.INTEGER },
                    bars: { type: Type3.INTEGER },
                    timbre: {
                      type: Type3.STRING,
                      description: "One of: warm_pad, electric_piano, cinematic_strings, ambient_bell, lofi_keys, synth_lead"
                    },
                    drumStyle: {
                      type: Type3.STRING,
                      description: "One of: none, soft_lofi, electronic, cinematic_pulse"
                    },
                    chords: {
                      type: Type3.ARRAY,
                      items: {
                        type: Type3.OBJECT,
                        properties: {
                          midiNotes: {
                            type: Type3.ARRAY,
                            items: { type: Type3.INTEGER }
                          },
                          beat: { type: Type3.NUMBER },
                          duration: { type: Type3.NUMBER }
                        },
                        required: ["midiNotes", "beat", "duration"]
                      }
                    },
                    melody: {
                      type: Type3.ARRAY,
                      items: {
                        type: Type3.OBJECT,
                        properties: {
                          midi: { type: Type3.INTEGER },
                          beat: { type: Type3.NUMBER },
                          duration: { type: Type3.NUMBER },
                          velocity: { type: Type3.NUMBER }
                        },
                        required: ["midi", "beat", "duration"]
                      }
                    },
                    bass: {
                      type: Type3.ARRAY,
                      items: {
                        type: Type3.OBJECT,
                        properties: {
                          midi: { type: Type3.INTEGER },
                          beat: { type: Type3.NUMBER },
                          duration: { type: Type3.NUMBER },
                          velocity: { type: Type3.NUMBER }
                        },
                        required: ["midi", "beat", "duration"]
                      }
                    },
                    lyrics: { type: Type3.STRING }
                  },
                  required: [
                    "title",
                    "bpm",
                    "bars",
                    "timbre",
                    "drumStyle",
                    "chords",
                    "melody",
                    "bass",
                    "lyrics"
                  ]
                }
              }
            })
          );
          break;
        } catch (err) {
          lastErr = err;
          if (isFailoverError(err)) continue;
          throw err;
        }
      }
      if (!response) {
        throw lastErr ?? new Error("Unable to compose track.");
      }
      const parsed = JSON.parse((response.text || "{}").trim());
      parsed.bars = targetBars;
      const audioBase64 = synthesizeScoreToWavBase64(parsed);
      const notesHeader = `${parsed.title || "Original Composition"} \xB7 ${parsed.bpm || 96} BPM \xB7 ${(parsed.timbre || "warm_pad").replace(/_/g, " ")}`;
      const lyrics = [notesHeader, parsed.lyrics || ""].filter(Boolean).join("\n\n");
      res.json({
        audioBase64,
        mimeType: "audio/wav",
        lyrics,
        model: "metis-composer"
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        needsPaidKey: formatted.needsPaidKey
      });
    }
  });
  router.post("/image/enhance-prompt", async (req, res) => {
    try {
      const { ai } = getAiClients();
      const rawPrompt = String(req.body?.prompt || "").trim();
      const style = String(req.body?.style || "").trim();
      const aspectRatio = String(req.body?.aspectRatio || "16:9").trim();
      if (!rawPrompt) {
        res.status(400).json({ error: "Enter an initial idea to enhance." });
        return;
      }
      const instruction = [
        "You are an elite commercial art director and cinematographer writing a single cohesive prompt for a 4K photorealistic/editorial image model (gemini-nano-banana-2.1).",
        `Expand the user's idea into a vivid, highly detailed visual prompt tailored for ${aspectRatio} framing${style ? ` in "${style}" style` : ""}.`,
        "Specify concrete subject details, material textures, natural/studio lighting direction, optical camera lens characteristics, color palette, depth of field, and atmospheric depth.",
        "Return ONLY the upgraded prompt text (no markdown, no quotes, no bullet points, max 110 words)."
      ].join("\n");
      let enhanced = "";
      for (const candidate of ["gemini-3.1-flash-lite", "gemini-4-hydrogen"]) {
        try {
          const resp = await withRetry(
            () => ai.models.generateContent({
              model: candidate,
              contents: `User idea: ${rawPrompt}`,
              config: { systemInstruction: instruction }
            })
          );
          if (resp.text?.trim()) {
            enhanced = resp.text.trim().replace(/^["']|["']$/g, "");
            break;
          }
        } catch {
          continue;
        }
      }
      res.json({ enhancedPrompt: enhanced || rawPrompt });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });
  const AI_EDITOR_TOOL_PROMPTS = {
    enhance: "Perform professional 4K photo enhancement and detail restoration. Sharpen micro-textures, improve dynamic range, remove compression artifacts, balance white balance naturally, and recover crisp fine details while keeping the exact composition, faces, and authentic natural look completely faithful to the original.",
    upscale_4k: "Upscale and reconstruct this image to crisp ultra-high-definition 4K clarity. Reconstruct fine textures (fabric weave, skin pores, foliage, architectural edges, lettering) cleanly with zero plastic smoothing or hallucinations, preserving the exact subject and composition.",
    remove_glare: "Remove harsh glare, blown specular hotspots, lens flare streaks, flash washout, and blinding overhead light reflections from this image. Restore natural underlying textures, colors, and smooth highlight roll-off where the glare appeared while keeping the rest of the photo identical.",
    remove_reflection: "Eliminate unwanted reflections from glass, windows, eyeglasses, water, screens, or glossy polished surfaces in this photograph. Reconstruct the clear subject behind the glass or surface naturally, preserving authentic lighting, sharp detail, and true colors.",
    recover_shadows: "Perform professional HDR shadow recovery and backlight balancing. Lift crushed dark shadows and underexposed subjects naturally with clean low-noise detail while protecting bright sky/highlight areas from clipping.",
    denoise_deblur: "Remove digital sensor noise, high-ISO color grain, JPEG blockiness, and slight camera shake or motion blur. Restore crisp natural edges and fine texture clarity without waxy over-smoothing.",
    portrait_retouch: "Apply subtle, magazine-grade portrait retouching. Clean temporary blemishes, reduce harsh under-eye shadows and oily skin shine, add gentle natural eye clarity, and even skin tone while preserving natural skin texture, pores, hair strands, and authentic identity.",
    remove_bg: "Isolate the primary foreground subject with razor-sharp hair and edge fidelity, and replace the background with a clean, seamless neutral soft-lit photography studio backdrop.",
    studio_relight: "Relight the subject with cinematic three-point studio lighting: soft directional warm key light, subtle cool fill, and crisp rim separation, while keeping the subject's identity, pose, and framing faithfully preserved.",
    colorize: "Restore and colorize this image with rich, historically and photographically accurate natural tones, balanced contrast, clean dust/scratch removal, and realistic skin and material colors.",
    remove_object: "Seamlessly remove the unwanted object, distraction, or region highlighted by the user's mask or description, and realistically reconstruct the background texture, lighting, and perspective behind it with zero visible seams."
  };
  const VALID_NANO_BANANA_RATIOS = /* @__PURE__ */ new Set([
    "1:1",
    "3:4",
    "4:3",
    "9:16",
    "16:9",
    "1:4",
    "1:8",
    "4:1",
    "8:1"
  ]);
  const VALID_LITE_RATIOS = /* @__PURE__ */ new Set(["1:1", "3:4", "4:3", "9:16", "16:9"]);
  const VALID_IMAGE_SIZES = /* @__PURE__ */ new Set(["1K", "2K", "4K"]);
  router.post("/image/generate", async (req, res) => {
    try {
      const { ai } = getAiClients();
      const {
        prompt = "",
        model: requestedModel = "gemini-nano-banana-2.1",
        aspectRatio = "16:9",
        imageSize = "2K",
        negativePrompt = "",
        stylePreset = "",
        useWebSearch = false,
        useImageSearch = false,
        aiTool = "",
        sourceImage,
        maskImage,
        referenceImages = []
      } = req.body ?? {};
      const toolKey = String(aiTool || "").trim();
      const toolDirective = AI_EDITOR_TOOL_PROMPTS[toolKey] || "";
      const userPrompt = String(prompt || "").trim();
      const combinedPromptParts = [];
      if (toolDirective) {
        combinedPromptParts.push(toolDirective);
      }
      if (userPrompt) {
        combinedPromptParts.push(
          toolDirective ? `Additional user instructions: ${userPrompt}` : userPrompt
        );
      }
      if (stylePreset && String(stylePreset).trim() && !sourceImage?.data) {
        combinedPromptParts.push(`Visual aesthetic & style: ${String(stylePreset).trim()}.`);
      }
      if (negativePrompt && String(negativePrompt).trim()) {
        combinedPromptParts.push(
          `Strictly avoid: ${String(negativePrompt).trim()}.`
        );
      }
      if (maskImage?.data && sourceImage?.data) {
        combinedPromptParts.push(
          "A second image is attached as an edit mask where bright painted strokes indicate the exact target region to modify, erase, or repair. Keep all unmasked areas completely faithful to the source image."
        );
      }
      const trimmedPrompt = combinedPromptParts.join("\n\n").trim();
      if (!trimmedPrompt) {
        res.status(400).json({ error: "Enter a prompt or choose an AI editing tool." });
        return;
      }
      const safeSize = VALID_IMAGE_SIZES.has(String(imageSize).toUpperCase()) ? String(imageSize).toUpperCase() : "2K";
      const safeRatio = VALID_NANO_BANANA_RATIOS.has(String(aspectRatio)) ? String(aspectRatio) : "16:9";
      const isExtendedRatio = !VALID_LITE_RATIOS.has(safeRatio);
      const nativeParts = [];
      if (sourceImage?.data && sourceImage?.mimeType) {
        nativeParts.push({
          inlineData: {
            data: String(sourceImage.data),
            mimeType: String(sourceImage.mimeType)
          }
        });
      }
      if (maskImage?.data && maskImage?.mimeType) {
        nativeParts.push({
          inlineData: {
            data: String(maskImage.data),
            mimeType: String(maskImage.mimeType)
          }
        });
      }
      if (Array.isArray(referenceImages)) {
        for (const ref of referenceImages.slice(0, 4)) {
          if (ref?.data && ref?.mimeType) {
            nativeParts.push({
              inlineData: {
                data: String(ref.data),
                mimeType: String(ref.mimeType)
              }
            });
          }
        }
      }
      nativeParts.push({ text: trimmedPrompt });
      const wantsNanoBanana = requestedModel === "gemini-nano-banana-2.1" || safeSize !== "1K" || isExtendedRatio || Boolean(useWebSearch) || Boolean(useImageSearch) || Boolean(toolDirective);
      const nativeAttempts = wantsNanoBanana ? [
        {
          model: "gemini-nano-banana-2.1",
          useImageConfig: true,
          useTools: Boolean(useWebSearch || useImageSearch)
        },
        {
          model: "gemini-3.1-flash-lite-image",
          useImageConfig: !isExtendedRatio,
          useTools: false
        },
        {
          model: "gemini-2.5-flash-image",
          useImageConfig: !isExtendedRatio,
          useTools: false
        }
      ] : [
        {
          model: "gemini-3.1-flash-lite-image",
          useImageConfig: true,
          useTools: false
        },
        {
          model: "gemini-nano-banana-2.1",
          useImageConfig: true,
          useTools: false
        },
        {
          model: "gemini-2.5-flash-image",
          useImageConfig: !isExtendedRatio,
          useTools: false
        }
      ];
      let nativeFailureReason = "";
      for (const attempt of nativeAttempts) {
        try {
          const config = {};
          if (attempt.model === "gemini-nano-banana-2.1") {
            config.imageConfig = {
              aspectRatio: safeRatio,
              imageSize: safeSize
            };
          } else if (attempt.useImageConfig && VALID_LITE_RATIOS.has(safeRatio)) {
            config.imageConfig = {
              aspectRatio: safeRatio
            };
          }
          if (attempt.useTools && attempt.model === "gemini-nano-banana-2.1") {
            const searchTypes = { webSearch: {} };
            if (useImageSearch) {
              searchTypes.imageSearch = {};
            }
            config.tools = [{ googleSearch: { searchTypes } }];
          }
          const nativeResp = await ai.models.generateContent({
            model: attempt.model,
            contents: { parts: nativeParts },
            config: Object.keys(config).length > 0 ? config : void 0
          });
          let foundImageData = "";
          let foundImageMime = "image/png";
          const captionParts = [];
          for (const part of nativeResp.candidates?.[0]?.content?.parts ?? []) {
            if (part.inlineData?.data && !foundImageData) {
              foundImageData = part.inlineData.data;
              foundImageMime = part.inlineData.mimeType || "image/png";
            } else if (part.text) {
              captionParts.push(part.text.trim());
            }
          }
          if (foundImageData) {
            const groundingChunks = nativeResp.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
            const sources = groundingChunks.filter((c) => c.web?.uri).map((c) => ({
              title: c.web?.title || c.web?.uri || "Web reference",
              uri: c.web?.uri || ""
            })).slice(0, 8);
            res.json({
              imageBase64: foundImageData,
              mimeType: foundImageMime,
              caption: captionParts.join(" ").trim() || (sourceImage?.data ? `Applied ${toolKey ? toolKey.replace(/_/g, " ") : "AI edit"} with ${attempt.model} (${safeSize}).` : `Generated ${safeSize} visual with ${attempt.model}.`),
              model: attempt.model,
              resolution: attempt.model === "gemini-nano-banana-2.1" ? safeSize : "1K",
              sources,
              nativeRaster: true
            });
            return;
          }
        } catch (nativeErr) {
          nativeFailureReason = nativeErr instanceof Error ? nativeErr.message : String(nativeErr);
          if (nativeFailureReason.includes("GEMINI_API_KEY is not set")) {
            throw nativeErr;
          }
        }
      }
      const { width, height } = getAspectDimensions(safeRatio);
      if (sourceImage?.data && sourceImage?.mimeType) {
        let editResp;
        let lastErr2;
        for (const candidate of ["gemini-3.1-flash-lite", "gemini-4-hydrogen"]) {
          try {
            editResp = await withRetry(
              () => ai.models.generateContent({
                model: candidate,
                contents: {
                  parts: [
                    {
                      inlineData: {
                        data: String(sourceImage.data),
                        mimeType: String(sourceImage.mimeType)
                      }
                    },
                    {
                      text: [
                        `You are Metis Vision Photo Editor. Inspect this source image and compute a precise digital darkroom & pixel restoration recipe for: "${trimmedPrompt}".`,
                        toolKey ? `Active specialized AI tool: ${toolKey}.` : "",
                        `Return filter parameters, advanced pixel restoration strengths (0..100 for glareReduction, reflectionSuppression, clarity, sharpen, denoise, shadowRecovery, highlightRecovery), and an optional transparent SVG lighting/retouch overlay (viewBox="0 0 ${width} ${height}", NO opaque background rect).`,
                        `Keep filter ranges natural: brightness 75-135, contrast 80-145, saturate 20-165, sepia 0-60, grayscale 0-100, hueRotate -60 to 60, vignette 0-0.6, tintOpacity 0-0.25.`
                      ].filter(Boolean).join("\n")
                    }
                  ]
                },
                config: {
                  responseMimeType: "application/json",
                  responseSchema: {
                    type: Type3.OBJECT,
                    properties: {
                      caption: { type: Type3.STRING },
                      filter: {
                        type: Type3.OBJECT,
                        properties: {
                          brightness: { type: Type3.NUMBER },
                          contrast: { type: Type3.NUMBER },
                          saturate: { type: Type3.NUMBER },
                          sepia: { type: Type3.NUMBER },
                          grayscale: { type: Type3.NUMBER },
                          hueRotate: { type: Type3.NUMBER },
                          vignette: { type: Type3.NUMBER },
                          tintColor: { type: Type3.STRING },
                          tintOpacity: { type: Type3.NUMBER }
                        },
                        required: [
                          "brightness",
                          "contrast",
                          "saturate",
                          "sepia",
                          "grayscale",
                          "hueRotate",
                          "vignette",
                          "tintColor",
                          "tintOpacity"
                        ]
                      },
                      pixelOps: {
                        type: Type3.OBJECT,
                        properties: {
                          glareReduction: { type: Type3.NUMBER },
                          reflectionSuppression: { type: Type3.NUMBER },
                          clarity: { type: Type3.NUMBER },
                          sharpen: { type: Type3.NUMBER },
                          denoise: { type: Type3.NUMBER },
                          shadowRecovery: { type: Type3.NUMBER },
                          highlightRecovery: { type: Type3.NUMBER }
                        },
                        required: [
                          "glareReduction",
                          "reflectionSuppression",
                          "clarity",
                          "sharpen",
                          "denoise",
                          "shadowRecovery",
                          "highlightRecovery"
                        ]
                      },
                      overlaySvg: {
                        type: Type3.STRING,
                        description: "Optional transparent <svg> overlay (or empty string if pure pixel restoration is better)."
                      }
                    },
                    required: ["caption", "filter", "pixelOps", "overlaySvg"]
                  }
                }
              })
            );
            break;
          } catch (err) {
            lastErr2 = err;
            if (isFailoverError(err)) continue;
            throw err;
          }
        }
        if (!editResp) {
          throw lastErr2 ?? new Error("Unable to process image edit.");
        }
        const parsed2 = JSON.parse((editResp.text || "{}").trim());
        const cleanOverlay = parsed2.overlaySvg?.trim() ? sanitizeSvgMarkup(parsed2.overlaySvg, width, height) : "";
        res.json({
          editRecipe: {
            filter: parsed2.filter || {
              brightness: 102,
              contrast: 108,
              saturate: 106,
              sepia: 0,
              grayscale: 0,
              hueRotate: 0,
              vignette: 0.1,
              tintColor: "#E5A93B",
              tintOpacity: 0
            },
            pixelOps: parsed2.pixelOps,
            overlaySvgBase64: cleanOverlay ? Buffer.from(cleanOverlay, "utf8").toString("base64") : ""
          },
          caption: parsed2.caption || "Applied AI-directed darkroom & pixel restoration.",
          model: "metis-vision-darkroom",
          nativeRaster: false,
          fallbackNotice: "Rendered with Metis AI Darkroom Engine (connect a billing-enabled key for native gemini-nano-banana-2.1 generative pixel synthesis)."
        });
        return;
      }
      let genResp;
      let lastErr;
      for (const candidate of ["gemini-3.1-flash-lite", "gemini-4-hydrogen"]) {
        try {
          genResp = await withRetry(
            () => ai.models.generateContent({
              model: candidate,
              contents: [
                `You are Metis Vision, a master digital illustrator, architectural renderer, and editorial art director.`,
                `Create a stunning, gallery-grade, highly detailed standalone SVG artwork for this prompt: "${trimmedPrompt}".`,
                `Canvas dimensions: viewBox="0 0 ${width} ${height}" width="${width}" height="${height}".`,
                `Visual quality requirements:`,
                `- Rich <defs> with multi-stop linearGradient, radialGradient, and soft Gaussian blur glow filters.`,
                `- Full-bleed atmospheric background, distinct midground, detailed focal hero subject with layered shading/highlights/reflections, and foreground depth cues.`,
                `- Use clean curves (<path>, <ellipse>, <polygon>, <circle>, <rect>) and refined color harmony\u2014no ugly crude stick figures or empty flat canvases.`,
                `- Do NOT include any <script>, external image URLs, or text watermarks.`
              ].join("\n"),
              config: {
                responseMimeType: "application/json",
                responseSchema: {
                  type: Type3.OBJECT,
                  properties: {
                    caption: {
                      type: Type3.STRING,
                      description: "1-sentence artistic description of the rendered scene."
                    },
                    svg: {
                      type: Type3.STRING,
                      description: `Complete standalone <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">...</svg> artwork.`
                    }
                  },
                  required: ["caption", "svg"]
                }
              }
            })
          );
          break;
        } catch (err) {
          lastErr = err;
          if (isFailoverError(err)) continue;
          throw err;
        }
      }
      if (!genResp) {
        throw lastErr ?? new Error("Unable to render image.");
      }
      const parsed = JSON.parse((genResp.text || "{}").trim());
      const cleanSvg = sanitizeSvgMarkup(parsed.svg || "", width, height);
      const imageBase64 = Buffer.from(cleanSvg, "utf8").toString("base64");
      res.json({
        imageBase64,
        mimeType: "image/svg+xml",
        caption: parsed.caption || "",
        model: "metis-vision-vector",
        resolution: safeSize,
        nativeRaster: false,
        fallbackNotice: "Rendered with Metis Vector Studio fallback (connect a billing-enabled key in Settings > Secrets for native 4K photorealistic gemini-nano-banana-2.1 output)."
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({
        error: formatted.message
      });
    }
  });
  router.post("/video/enhance-prompt", async (req, res) => {
    try {
      const { ai } = getAiClients();
      const rawPrompt = String(req.body?.prompt || "").trim();
      const aspectRatio = String(req.body?.aspectRatio || "16:9") === "9:16" ? "9:16" : "16:9";
      const style = String(req.body?.style || "").trim();
      const cameraMotion = String(req.body?.cameraMotion || "").trim();
      if (!rawPrompt) {
        res.status(400).json({ error: "Enter a video idea to enhance." });
        return;
      }
      const instruction = [
        "You are an acclaimed film director and cinematographer writing a single vivid text-to-video prompt for gemini-omni-1.2-flash.",
        `Expand the user's idea into a cohesive, fluid motion prompt framed for ${aspectRatio} (${aspectRatio === "9:16" ? "vertical portrait" : "widescreen landscape"})${style ? ` in "${style}" visual style` : ""}${cameraMotion && cameraMotion !== "Auto" ? ` featuring a "${cameraMotion}" camera movement` : ""}.`,
        "Describe continuous subject action, physical motion cues (wind, reflections, light shifts, depth parallax), lens framing, lighting mood, and atmospheric texture.",
        "Return ONLY the enhanced prompt text (no markdown, no quotes, no bullet points, max 100 words)."
      ].join("\n");
      let enhanced = "";
      for (const candidate of ["gemini-3.1-flash-lite", "gemini-4-hydrogen"]) {
        try {
          const resp = await withRetry(
            () => ai.models.generateContent({
              model: candidate,
              contents: `User video idea: ${rawPrompt}`,
              config: { systemInstruction: instruction }
            })
          );
          if (resp.text?.trim()) {
            enhanced = resp.text.trim().replace(/^["']|["']$/g, "");
            break;
          }
        } catch {
          continue;
        }
      }
      res.json({ enhancedPrompt: enhanced || rawPrompt });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });
  const VALID_VIDEO_RESOLUTIONS = /* @__PURE__ */ new Set(["360p", "720p", "1080p", "4k"]);
  router.post(
    "/video/generate",
    upload.fields([
      { name: "video", maxCount: 1 },
      { name: "referenceImages", maxCount: 6 }
    ]),
    async (req, res) => {
      const filesMap = req.files || {};
      const tempPaths = [];
      try {
        const { ai } = getAiClients();
        const rawPrompt = String(req.body?.prompt || "").trim();
        const mode = String(req.body?.mode || "text").trim();
        const stylePreset = String(req.body?.stylePreset || "").trim();
        const cameraMotion = String(req.body?.cameraMotion || "").trim();
        const previousInteractionId = String(
          req.body?.previousInteractionId || ""
        ).trim();
        const isNativeInteraction = String(req.body?.isNativeInteraction || "").toLowerCase() === "true";
        const aspectRatio = String(req.body?.aspectRatio || "16:9") === "9:16" ? "9:16" : "16:9";
        const maxDurationSec = mode === "extend" ? 10 : 15;
        const rawDurationSec = Number(
          String(req.body?.duration || "6s").replace(/[^0-9]/g, "")
        );
        const totalDurationSec = Math.min(
          maxDurationSec,
          Math.max(3, Number.isFinite(rawDurationSec) ? rawDurationSec : 6)
        );
        const rawRes = String(req.body?.resolution || "720p").toLowerCase();
        const resolution = VALID_VIDEO_RESOLUTIONS.has(rawRes) ? rawRes : "720p";
        if (!rawPrompt) {
          res.status(400).json({ error: "Enter a prompt for video generation." });
          return;
        }
        const promptPieces = [rawPrompt];
        if (cameraMotion && cameraMotion !== "Auto") {
          promptPieces.push(`Camera motion: ${cameraMotion}.`);
        }
        if (stylePreset && stylePreset !== "Natural") {
          promptPieces.push(`Visual aesthetic: ${stylePreset}.`);
        }
        const directedPrompt = promptPieces.join(" ").trim();
        const videoFiles = filesMap.video || [];
        const refImages = filesMap.referenceImages || [];
        for (const f of [...videoFiles, ...refImages]) {
          tempPaths.push(f.path);
        }
        const refImageBuffers = [];
        for (const imgFile of refImages.slice(0, 6)) {
          const buf = await fs7.promises.readFile(imgFile.path);
          const mime = imgFile.mimetype || "image/png";
          refImageBuffers.push({ mime, b64: buf.toString("base64") });
        }
        try {
          const canUsePreviousId = (mode === "edit" || mode === "extend") && isNativeInteraction && Boolean(previousInteractionId);
          let uploadedVideoUri;
          if ((mode === "edit" || mode === "extend") && !canUsePreviousId && videoFiles[0]) {
            let videoFile = await ai.files.upload({
              file: videoFiles[0].path,
              config: { mimeType: videoFiles[0].mimetype || "video/mp4" }
            });
            const pollDeadline = Date.now() + 12e4;
            while (videoFile.state === "PROCESSING" && Date.now() < pollDeadline) {
              await new Promise((resolve) => setTimeout(resolve, 4e3));
              videoFile = await ai.files.get({ name: videoFile.name || "" });
            }
            if (videoFile.state === "FAILED") {
              throw new Error("Video upload processing failed.");
            }
            uploadedVideoUri = videoFile.uri;
          }
          const multimodalItems = [];
          if (uploadedVideoUri) {
            multimodalItems.push({
              type: "video",
              uri: uploadedVideoUri
            });
          }
          const attachImagesToOmni = mode === "animate" || !canUsePreviousId && !uploadedVideoUri && refImageBuffers.length > 0;
          if (attachImagesToOmni) {
            for (const ref of refImageBuffers) {
              multimodalItems.push({
                type: "image",
                mime_type: ref.mime,
                data: ref.b64
              });
            }
          }
          let interactionInput = directedPrompt;
          if (multimodalItems.length > 0) {
            multimodalItems.push({
              type: "text",
              text: directedPrompt
            });
            interactionInput = multimodalItems;
          }
          const omniDurationSec = attachImagesToOmni && refImageBuffers.length === 2 ? Math.min(10, totalDurationSec) : totalDurationSec;
          const interaction = await ai.interactions.create(
            {
              model: "gemini-omni-1.2-flash",
              input: interactionInput,
              ...canUsePreviousId ? { previous_interaction_id: previousInteractionId } : {},
              background: false,
              store: true,
              stream: false,
              response_format: {
                type: "video",
                aspect_ratio: aspectRatio,
                duration: `${omniDurationSec}s`,
                resolution
              }
            },
            { timeout: 3e5 }
          );
          const videoPart = interaction?.output_video;
          if (videoPart?.data) {
            res.json({
              status: "completed",
              videoBase64: videoPart.data,
              mimeType: videoPart.mime_type || "video/mp4",
              interactionId: interaction.id || crypto9.randomUUID(),
              isNativeInteraction: true,
              model: "gemini-omni-1.2-flash"
            });
            return;
          }
        } catch (omniErr) {
          const msg = omniErr instanceof Error ? omniErr.message : String(omniErr);
          if (msg.includes("GEMINI_API_KEY is not set")) {
            throw omniErr;
          }
        }
        const { width, height } = getAspectDimensions(aspectRatio);
        const refDataUrls = [];
        const parts = [];
        for (const ref of refImageBuffers) {
          refDataUrls.push(`data:${ref.mime};base64,${ref.b64}`);
          parts.push({
            inlineData: {
              mimeType: ref.mime,
              data: ref.b64
            }
          });
        }
        const sceneCount = totalDurationSec <= 5 ? 2 : totalDurationSec <= 9 ? 3 : 4;
        const perSceneSec = Number((totalDurationSec / sceneCount).toFixed(2));
        parts.push({
          text: [
            `You are Metis Cinema Director. Direct a cohesive ${totalDurationSec}-second (${aspectRatio} ${aspectRatio === "9:16" ? "vertical portrait" : "widescreen landscape"}) animated video sequence in "${mode}" mode for: "${directedPrompt}".`,
            `Break it into exactly ${sceneCount} chronological scenes (~${perSceneSec}s each) that flow seamlessly with cinema camera motion.`,
            cameraMotion && cameraMotion !== "Auto" ? `Match the requested "${cameraMotion}" camera movement closely across zoomStart/zoomEnd and panX/panY values.` : "",
            refDataUrls.length > 0 ? `The user uploaded ${refDataUrls.length} reference image(s) (indexed 0 to ${refDataUrls.length - 1}). Set referenceImageIndex (0..${refDataUrls.length - 1}) on scenes to animate those images with smooth camera moves, atmospheric particles, and color grading; leave svg empty when using a reference image.` : `No reference images were uploaded. For EACH scene, craft a rich, atmospheric, full-bleed SVG frame (viewBox="0 0 ${width} ${height}", multi-stop gradients, volumetric lighting, detailed focal subjects, foreground/midground/background depth layers) that evolves visually across the sequence so the camera pan/zoom and particle overlay bring the scene alive. Set referenceImageIndex to -1.`,
            `Use smooth realistic camera values: zoomStart/zoomEnd between 1.0 and 1.24, panXStart/panXEnd/panYStart/panYEnd between -0.07 and 0.07.`
          ].filter(Boolean).join("\n")
        });
        let dirResp;
        let lastErr;
        for (const candidate of ["gemini-3.1-flash-lite", "gemini-4-hydrogen"]) {
          try {
            dirResp = await withRetry(
              () => ai.models.generateContent({
                model: candidate,
                contents: { parts },
                config: {
                  responseMimeType: "application/json",
                  responseSchema: {
                    type: Type3.OBJECT,
                    properties: {
                      title: { type: Type3.STRING },
                      colorGrade: {
                        type: Type3.STRING,
                        description: "Valid CSS filter string like 'contrast(108%) saturate(112%) brightness(102%)'"
                      },
                      scenes: {
                        type: Type3.ARRAY,
                        items: {
                          type: Type3.OBJECT,
                          properties: {
                            durationSec: { type: Type3.NUMBER },
                            caption: { type: Type3.STRING },
                            referenceImageIndex: { type: Type3.INTEGER },
                            svg: { type: Type3.STRING },
                            particleEffect: {
                              type: Type3.STRING,
                              description: "One of: none, mist, embers, rain, snow, bokeh, stars"
                            },
                            lightingTint: {
                              type: Type3.STRING,
                              description: "Hex color like #E5A93B or #38BDF8"
                            },
                            zoomStart: { type: Type3.NUMBER },
                            zoomEnd: { type: Type3.NUMBER },
                            panXStart: { type: Type3.NUMBER },
                            panXEnd: { type: Type3.NUMBER },
                            panYStart: { type: Type3.NUMBER },
                            panYEnd: { type: Type3.NUMBER }
                          },
                          required: [
                            "durationSec",
                            "caption",
                            "referenceImageIndex",
                            "svg",
                            "particleEffect",
                            "lightingTint",
                            "zoomStart",
                            "zoomEnd",
                            "panXStart",
                            "panXEnd",
                            "panYStart",
                            "panYEnd"
                          ]
                        }
                      }
                    },
                    required: ["title", "colorGrade", "scenes"]
                  }
                }
              })
            );
            break;
          } catch (err) {
            lastErr = err;
            if (isFailoverError(err)) continue;
            throw err;
          }
        }
        if (!dirResp) {
          throw lastErr ?? new Error("Unable to direct video storyboard.");
        }
        const parsed = JSON.parse((dirResp.text || "{}").trim());
        const rawScenes = Array.isArray(parsed.scenes) ? parsed.scenes : [];
        const normalizedScenes = rawScenes.slice(0, 6).map((sc, idx) => {
          const refIdx = typeof sc.referenceImageIndex === "number" && sc.referenceImageIndex >= 0 && sc.referenceImageIndex < refDataUrls.length ? sc.referenceImageIndex : refDataUrls.length > 0 ? idx % refDataUrls.length : -1;
          const imageDataUrl = refIdx >= 0 ? refDataUrls[refIdx] : `data:image/svg+xml;base64,${Buffer.from(
            sanitizeSvgMarkup(sc.svg || "", width, height),
            "utf8"
          ).toString("base64")}`;
          return {
            durationSec: Math.max(
              1.5,
              Math.min(6, Number(sc.durationSec) || perSceneSec)
            ),
            caption: String(sc.caption || "").slice(0, 120),
            imageDataUrl,
            particleEffect: [
              "none",
              "mist",
              "embers",
              "rain",
              "snow",
              "bokeh",
              "stars"
            ].includes(String(sc.particleEffect || "none")) ? String(sc.particleEffect) : "bokeh",
            lightingTint: /^#[0-9a-fA-F]{6}$/.test(String(sc.lightingTint || "")) ? String(sc.lightingTint) : "#E5A93B",
            zoomStart: Math.max(1, Math.min(1.25, Number(sc.zoomStart) || 1.02)),
            zoomEnd: Math.max(1, Math.min(1.28, Number(sc.zoomEnd) || 1.14)),
            panXStart: Math.max(
              -0.08,
              Math.min(0.08, Number(sc.panXStart) || -0.02)
            ),
            panXEnd: Math.max(-0.08, Math.min(0.08, Number(sc.panXEnd) || 0.02)),
            panYStart: Math.max(-0.08, Math.min(0.08, Number(sc.panYStart) || 0)),
            panYEnd: Math.max(-0.08, Math.min(0.08, Number(sc.panYEnd) || 0))
          };
        });
        if (normalizedScenes.length === 0) {
          throw new Error("Video director returned no scenes for this prompt.");
        }
        res.json({
          status: "completed",
          blueprint: {
            title: parsed.title || rawPrompt.slice(0, 60),
            aspectRatio,
            resolution,
            totalDurationSec,
            colorGrade: parsed.colorGrade || "contrast(106%) saturate(108%)",
            scenes: normalizedScenes
          },
          interactionId: crypto9.randomUUID(),
          isNativeInteraction: false,
          model: "metis-cinema",
          fallbackNotice: "Rendered using Metis Free Cinema Engine (30fps storyboard motion synthesis). Connect a billing-enabled key in Settings > Secrets for native gemini-omni-1.2-flash photorealistic MP4 output."
        });
      } catch (err) {
        const formatted = formatApiError(err);
        res.status(formatted.status).json({
          error: formatted.message
        });
      } finally {
        await Promise.all(tempPaths.map((p) => cleanupFile(p)));
      }
    }
  );
  router.post("/agent/run", async (req, res) => {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();
    const sendEvent = (payload) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}

`);
      }
    };
    try {
      const { ai } = getAiClients();
      const {
        goal = "",
        memories = [],
        model: requestedModel = "gemini-3.1-flash-lite",
        useSearch = false,
        autoLearn = true,
        clientTimeZone = ""
      } = req.body ?? {};
      const trimmedGoal = String(goal).trim();
      if (!trimmedGoal) {
        sendEvent({ type: "error", message: "Please provide a goal for the agent." });
        res.end();
        return;
      }
      const primaryModel = resolveFreeTextModel(requestedModel);
      const memoryPool = Array.isArray(memories) ? memories.filter(
        (m) => typeof m?.content === "string" && m.content.trim().length > 0
      ).map((m, i) => ({
        id: m.id || `mem-${i}`,
        category: m.category || "fact",
        content: m.content.trim()
      })) : [];
      const agentDateTimeContext = buildCurrentDateTimeContext(clientTimeZone);
      const systemInstruction = `${AGENT_SYSTEM_PROMPT}

${agentDateTimeContext}${formatMemoryBlock(memoryPool)}`;
      let searchActive = Boolean(useSearch);
      const buildAgentTools = (enableSearch) => {
        const t = [];
        if (enableSearch) t.push({ googleSearch: {} });
        t.push({ functionDeclarations: AGENT_TOOL_DECLARATIONS });
        return t;
      };
      const conversation = [
        {
          role: "user",
          parts: [{ text: trimmedGoal }]
        }
      ];
      const sourcesMap = /* @__PURE__ */ new Map();
      const traceSummary = [];
      let finalText = "";
      let activeModel = primaryModel;
      const maxTurns = 6;
      for (let turn = 0; turn < maxTurns; turn += 1) {
        const candidatesToTry = buildTextCandidateList(activeModel);
        const turnAttempts = candidatesToTry.map((candidate) => ({
          candidate,
          enableSearch: searchActive
        }));
        if (searchActive) {
          turnAttempts.push({
            candidate: "gemini-3.1-flash-lite",
            enableSearch: false
          });
        }
        let response;
        let lastTurnErr;
        for (const attempt of turnAttempts) {
          try {
            response = await withRetry(
              () => ai.models.generateContent({
                model: attempt.candidate,
                contents: conversation,
                config: {
                  systemInstruction,
                  tools: buildAgentTools(attempt.enableSearch),
                  ...attempt.enableSearch ? { toolConfig: { includeServerSideToolInvocations: true } } : {}
                }
              })
            );
            activeModel = attempt.candidate;
            if (searchActive && !attempt.enableSearch) {
              searchActive = false;
            }
            break;
          } catch (err) {
            lastTurnErr = err;
            if (isFailoverError(err)) continue;
            throw err;
          }
        }
        if (!response) {
          throw lastTurnErr ?? new Error("Agent turn failed.");
        }
        const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
        if (Array.isArray(groundingChunks)) {
          for (const gc of groundingChunks) {
            const web = gc.web;
            if (web?.uri && !sourcesMap.has(web.uri)) {
              sourcesMap.set(web.uri, {
                title: web.title || web.uri,
                uri: web.uri
              });
            }
          }
        }
        const modelContent = response.candidates?.[0]?.content;
        const functionCalls = response.functionCalls;
        if (!functionCalls || functionCalls.length === 0) {
          finalText = response.text || "";
          break;
        }
        if (modelContent) {
          conversation.push(modelContent);
        }
        const functionResponseParts = [];
        for (const call of functionCalls) {
          const name = call.name || "unknown_tool";
          const args = call.args || {};
          let toolResult = { ok: true };
          if (name === "plan_subtasks") {
            const rawTasks = Array.isArray(args.tasks) ? args.tasks : [];
            const tasks = rawTasks.map((t, idx) => ({
              id: String(t?.id || `t${idx + 1}`),
              title: String(t?.title || "Subtask").slice(0, 140),
              status: t?.status === "done" || t?.status === "in_progress" ? t.status : "pending"
            })).slice(0, 8);
            sendEvent({ type: "plan", tasks });
            sendEvent({
              type: "step",
              step: {
                id: crypto9.randomUUID(),
                kind: "plan",
                title: `Updated execution plan (${tasks.length} steps)`,
                toolName: name,
                detail: tasks.map((t) => `${t.status}: ${t.title}`).join(" \xB7 "),
                timestamp: Date.now()
              }
            });
            traceSummary.push(`Planned ${tasks.length} subtasks.`);
            toolResult = { updatedCount: tasks.length, tasks };
          } else if (name === "recall_memory") {
            const query = String(args.query || "").toLowerCase();
            const cat = args.category ? String(args.category).toLowerCase() : "";
            const words = query.split(/\s+/).filter((w) => w.length > 2);
            const matched = memoryPool.filter((m) => {
              if (cat && m.category.toLowerCase() !== cat) return false;
              if (words.length === 0) return true;
              const hay = `${m.category} ${m.content}`.toLowerCase();
              return words.some((w) => hay.includes(w));
            });
            const results = (matched.length > 0 ? matched : memoryPool).slice(
              0,
              8
            );
            sendEvent({
              type: "step",
              step: {
                id: crypto9.randomUUID(),
                kind: "memory",
                title: `Recalled ${results.length} memory ${results.length === 1 ? "item" : "items"}`,
                toolName: name,
                detail: `Query: "${String(args.query || "")}"`,
                result: results.length > 0 ? results.map((r) => `[${r.category}] ${r.content}`).join("\n") : "No prior memories stored yet.",
                timestamp: Date.now()
              }
            });
            traceSummary.push(`Recalled ${results.length} memories for "${query}".`);
            toolResult = { count: results.length, memories: results };
          } else if (name === "save_memory") {
            const rawCat = String(args.category || "fact").toLowerCase();
            const category = ["preference", "playbook", "fact", "reflection"].includes(
              rawCat
            ) ? rawCat : "fact";
            const content = String(args.content || "").trim().slice(0, 220);
            if (content) {
              memoryPool.push({
                id: crypto9.randomUUID(),
                category,
                content
              });
              sendEvent({
                type: "memory_saved",
                memory: { category, content, source: "agent-tool" }
              });
              sendEvent({
                type: "step",
                step: {
                  id: crypto9.randomUUID(),
                  kind: "memory",
                  title: `Stored new ${category} in Memory Vault`,
                  toolName: name,
                  detail: content,
                  timestamp: Date.now()
                }
              });
              traceSummary.push(`Saved memory [${category}]: ${content}`);
              toolResult = { saved: true, category, content };
            } else {
              toolResult = { saved: false, reason: "Empty memory content." };
            }
          } else if (name === "run_calculation") {
            const label = String(args.label || "Calculation");
            const expression = String(args.expression || "");
            try {
              const value = safeEvaluateMath(expression);
              const rounded = Number(value.toFixed(6));
              sendEvent({
                type: "step",
                step: {
                  id: crypto9.randomUUID(),
                  kind: "tool",
                  title: `Computed ${label}`,
                  toolName: name,
                  detail: expression,
                  result: String(rounded),
                  timestamp: Date.now()
                }
              });
              traceSummary.push(`Calculated ${label}: ${expression} = ${rounded}`);
              toolResult = { label, expression, result: rounded };
            } catch (calcErr) {
              const errMsg = calcErr instanceof Error ? calcErr.message : "Invalid math expression";
              sendEvent({
                type: "step",
                step: {
                  id: crypto9.randomUUID(),
                  kind: "tool",
                  title: `Calculation error for ${label}`,
                  toolName: name,
                  detail: expression,
                  result: errMsg,
                  timestamp: Date.now()
                }
              });
              toolResult = { error: errMsg };
            }
          } else if (name === "synthesize_media_brief") {
            const rawStudio = String(args.studio || "image").toLowerCase();
            const studio = rawStudio === "video" || rawStudio === "audio" ? rawStudio : "image";
            const title = String(args.title || "Creative Brief").slice(0, 100);
            const promptText = String(args.prompt || "").trim();
            if (promptText) {
              sendEvent({
                type: "handoff",
                handoff: { studio, title, prompt: promptText }
              });
              sendEvent({
                type: "step",
                step: {
                  id: crypto9.randomUUID(),
                  kind: "tool",
                  title: `Prepared ${studio} studio handoff: ${title}`,
                  toolName: name,
                  detail: promptText.slice(0, 180),
                  timestamp: Date.now()
                }
              });
              traceSummary.push(`Created ${studio} studio handoff "${title}".`);
              toolResult = { ready: true, studio, title };
            }
          } else {
            toolResult = { error: `Unknown tool: ${name}` };
          }
          functionResponseParts.push({
            functionResponse: {
              id: call.id,
              name,
              response: toolResult
            }
          });
        }
        conversation.push({
          role: "user",
          parts: functionResponseParts
        });
        if (turn === maxTurns - 1 && !finalText) {
          const finalResp = await withRetry(
            () => ai.models.generateContent({
              model: activeModel,
              contents: [
                ...conversation,
                {
                  role: "user",
                  parts: [
                    {
                      text: "Provide the complete, final executive deliverable synthesizing all findings above."
                    }
                  ]
                }
              ],
              config: { systemInstruction }
            })
          );
          finalText = finalResp.text || "";
        }
      }
      if (sourcesMap.size > 0) {
        sendEvent({
          type: "grounding",
          sources: Array.from(sourcesMap.values())
        });
      }
      sendEvent({ type: "final", text: finalText });
      if (autoLearn && finalText.trim().length > 0) {
        try {
          const reflectionResp = await withRetry(
            () => ai.models.generateContent({
              model: activeModel,
              contents: [
                "Review this completed autonomous agent run and perform self-reflection.",
                `Goal: ${trimmedGoal}`,
                `Execution Trace: ${traceSummary.join(" | ") || "Direct synthesis"}`,
                `Final Deliverable (excerpt): ${finalText.slice(0, 1800)}`,
                `Existing Memories:
${memoryPool.map((m) => `- [${m.category}] ${m.content}`).join("\n") || "None"}`,
                "Return a concise 1-2 sentence reflectionSummary on what strategy worked best, and 1-2 NEW durable, non-duplicate memories (preferences, playbooks, or facts) worth keeping for future tasks."
              ].join("\n\n"),
              config: {
                responseMimeType: "application/json",
                responseSchema: {
                  type: Type3.OBJECT,
                  properties: {
                    reflectionSummary: {
                      type: Type3.STRING,
                      description: "1-2 sentence self-critique of execution quality and approach."
                    },
                    learnedMemories: {
                      type: Type3.ARRAY,
                      items: {
                        type: Type3.OBJECT,
                        properties: {
                          category: {
                            type: Type3.STRING,
                            description: "One of: preference, playbook, fact, reflection"
                          },
                          content: {
                            type: Type3.STRING,
                            description: "Concise reusable lesson under 180 chars"
                          }
                        },
                        required: ["category", "content"]
                      }
                    }
                  },
                  required: ["reflectionSummary", "learnedMemories"]
                }
              }
            })
          );
          const parsed = JSON.parse((reflectionResp.text || "{}").trim());
          const cleanLearned = (parsed.learnedMemories || []).filter((item) => item?.content && item.content.trim().length > 0).slice(0, 2).map((item) => {
            const cat = String(item.category || "reflection").toLowerCase();
            return {
              category: [
                "preference",
                "playbook",
                "fact",
                "reflection"
              ].includes(cat) ? cat : "reflection",
              content: item.content.trim().slice(0, 200)
            };
          });
          sendEvent({
            type: "reflection",
            reflectionSummary: parsed.reflectionSummary || "Completed goal and evaluated execution strategy.",
            learnedMemories: cleanLearned
          });
        } catch {
        }
      }
      sendEvent({ type: "done" });
      if (!res.writableEnded) res.end();
    } catch (err) {
      const formatted = formatApiError(err);
      sendEvent({
        type: "error",
        message: formatted.message,
        status: formatted.status,
        needsPaidKey: formatted.needsPaidKey
      });
      if (!res.writableEnded) res.end();
    }
  });
  router.post("/agent/reflect", async (req, res) => {
    try {
      const { ai } = getAiClients();
      const {
        goalOrPrompt = "",
        assistantOutput = "",
        userFeedback = "",
        existingMemories = []
      } = req.body ?? {};
      const feedback = String(userFeedback).trim();
      if (!feedback) {
        res.status(400).json({ error: "Enter feedback or a rule to teach Metis." });
        return;
      }
      const existingList = Array.isArray(existingMemories) ? existingMemories.map((m) => `- [${m.category}] ${m.content}`).join("\n") : "";
      const candidates = ["gemini-3.1-flash-lite", "gemini-4-hydrogen"];
      let response;
      let lastErr;
      for (const candidate of candidates) {
        try {
          response = await withRetry(
            () => ai.models.generateContent({
              model: candidate,
              contents: [
                "A user gave feedback to teach Metis how to improve future responses and autonomous runs.",
                `Original Task / Prompt: ${String(goalOrPrompt).slice(0, 800)}`,
                `Previous Output Excerpt: ${String(assistantOutput).slice(0, 900)}`,
                `User Feedback / Teaching: ${feedback}`,
                `Existing Memories:
${existingList || "None"}`,
                "Distill the user's feedback into 1-2 crisp, durable, actionable Memory items (category: preference, playbook, fact, or reflection) and a short confirmation message."
              ].join("\n\n"),
              config: {
                responseMimeType: "application/json",
                responseSchema: {
                  type: Type3.OBJECT,
                  properties: {
                    acknowledgment: {
                      type: Type3.STRING,
                      description: "Short 1-sentence confirmation of what Metis learned."
                    },
                    memories: {
                      type: Type3.ARRAY,
                      items: {
                        type: Type3.OBJECT,
                        properties: {
                          category: {
                            type: Type3.STRING,
                            description: "One of: preference, playbook, fact, reflection"
                          },
                          content: {
                            type: Type3.STRING,
                            description: "Durable learned rule or preference under 180 chars"
                          }
                        },
                        required: ["category", "content"]
                      }
                    }
                  },
                  required: ["acknowledgment", "memories"]
                }
              }
            })
          );
          break;
        } catch (err) {
          lastErr = err;
          if (isFailoverError(err)) continue;
          throw err;
        }
      }
      if (!response) {
        throw lastErr ?? new Error("Unable to consolidate feedback.");
      }
      const parsed = JSON.parse((response.text || "{}").trim());
      const memories = (parsed.memories || []).filter((m) => m?.content && m.content.trim().length > 0).slice(0, 2).map((m) => {
        const cat = String(m.category || "playbook").toLowerCase();
        return {
          category: ["preference", "playbook", "fact", "reflection"].includes(cat) ? cat : "playbook",
          content: m.content.trim().slice(0, 200)
        };
      });
      res.json({
        acknowledgment: parsed.acknowledgment || "Feedback consolidated into Memory Vault.",
        memories
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        needsPaidKey: formatted.needsPaidKey
      });
    }
  });
  const cosineSimilarity = (a, b) => {
    const len = Math.min(a.length, b.length);
    if (len === 0) return 0;
    let dot = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < len; i += 1) {
      dot += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }
    const denom = Math.sqrt(normA) * Math.sqrt(normB);
    return denom > 0 ? dot / denom : 0;
  };
  const buildEmbedContentPart = (item) => {
    const parts = [];
    if (item.fileData && item.mimeType) {
      parts.push({
        inlineData: {
          data: item.fileData,
          mimeType: item.mimeType
        }
      });
    }
    if (item.text && item.text.trim()) {
      parts.push({ text: item.text.trim() });
    }
    if (parts.length === 0) return null;
    if (parts.length === 1 && typeof parts[0].text === "string") {
      return parts[0].text;
    }
    return { parts };
  };
  router.post("/search/match", async (req, res) => {
    try {
      const { ai } = getAiClients();
      const query = req.body?.query || {};
      const items = Array.isArray(req.body?.items) ? req.body.items : [];
      const queryPart = buildEmbedContentPart(query);
      if (!queryPart) {
        res.status(400).json({
          error: "Provide a text query, image, or audio clip to search and match."
        });
        return;
      }
      const validItems = [];
      for (const item of items.slice(0, 32)) {
        const content = buildEmbedContentPart(item);
        if (content) {
          validItems.push({ item, content });
        }
      }
      if (validItems.length === 0) {
        res.status(400).json({
          error: "Add at least one text, image, or audio item to the index before matching."
        });
        return;
      }
      const embedOne = async (content) => {
        let lastEmbedErr = null;
        for (const embedModel of ["gemini-embedding-2", "gemini-embedding-001"]) {
          try {
            const result = await withRetry(
              () => ai.models.embedContent({
                model: embedModel,
                contents: content
              })
            );
            const values = result.embeddings?.[0]?.values;
            if (values && values.length > 0) {
              return values;
            }
          } catch (err) {
            lastEmbedErr = err;
            if (!isFailoverError(err)) throw err;
          }
        }
        throw lastEmbedErr instanceof Error ? lastEmbedErr : new Error("Embedding model returned an empty vector.");
      };
      const queryVector = await embedOne(queryPart);
      const itemVectors = await Promise.all(
        validItems.map((entry) => embedOne(entry.content))
      );
      const results = validItems.map((entry, idx) => {
        const score = cosineSimilarity(queryVector, itemVectors[idx]);
        return {
          id: entry.item.id || String(idx),
          title: entry.item.title || `Item ${idx + 1}`,
          kind: entry.item.kind || "text",
          score: Number(score.toFixed(4)),
          percent: Math.max(0, Math.min(100, Math.round(score * 100)))
        };
      }).sort((a, b) => b.score - a.score);
      res.json({
        model: "gemini-embedding-2",
        dimensions: queryVector.length,
        results
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        needsPaidKey: formatted.needsPaidKey
      });
    }
  });
  const extractDeepResearchState = (interaction) => {
    const rawSteps = Array.isArray(interaction.steps) ? interaction.steps : [];
    let fullOutput = "";
    const images = [];
    const progressSteps = [];
    const sourceMap = /* @__PURE__ */ new Map();
    const addSource = (uri, title) => {
      if (!uri || !/^https?:\/\//i.test(uri)) return;
      if (!sourceMap.has(uri)) {
        sourceMap.set(uri, {
          uri,
          title: (title || uri).trim().slice(0, 140)
        });
      }
    };
    rawSteps.forEach((step, idx) => {
      const stepType = String(step.type || "");
      const id = String(step.id || `step-${idx}`);
      if (stepType === "thought") {
        const summaryParts = Array.isArray(step.summary) ? step.summary : [];
        const summaryText = summaryParts.map((c) => typeof c.text === "string" ? c.text : "").join("").trim();
        if (summaryText) {
          progressSteps.push({
            id,
            type: "thought",
            label: "Reasoning",
            detail: summaryText.slice(0, 320)
          });
        }
      } else if (stepType === "google_search_call") {
        const args = step.arguments || {};
        const queries = Array.isArray(args.queries) ? args.queries.map(String).join(" \xB7 ") : typeof args.query === "string" ? args.query : "Searching the web";
        progressSteps.push({
          id,
          type: "search",
          label: "Web Search",
          detail: queries.slice(0, 260)
        });
      } else if (stepType === "google_search_result") {
        const resultList = Array.isArray(step.result) ? step.result : [];
        for (const r of resultList) {
          addSource(
            typeof r.url === "string" ? r.url : typeof r.uri === "string" ? r.uri : void 0,
            typeof r.title === "string" ? r.title : void 0
          );
        }
        if (resultList.length > 0) {
          progressSteps.push({
            id,
            type: "search_result",
            label: `Reviewed ${resultList.length} web result${resultList.length === 1 ? "" : "s"}`
          });
        }
      } else if (stepType === "url_context_call") {
        const args = step.arguments || {};
        const urls = Array.isArray(args.urls) ? args.urls.map(String) : typeof args.url === "string" ? [args.url] : [];
        for (const u of urls) addSource(u, u);
        progressSteps.push({
          id,
          type: "url",
          label: "Reading Source URLs",
          detail: urls.slice(0, 3).join(", ").slice(0, 260)
        });
      } else if (stepType === "code_execution_call") {
        progressSteps.push({
          id,
          type: "code",
          label: "Running Data Analysis Code"
        });
      } else if (stepType === "code_execution_result") {
        const detail = typeof step.result === "string" ? step.result.slice(0, 200) : "Execution completed";
        progressSteps.push({
          id,
          type: "code_result",
          label: "Code Output Captured",
          detail
        });
      } else if (stepType === "model_output") {
        const contentItems = Array.isArray(step.content) ? step.content : [];
        for (const item of contentItems) {
          if (item.type === "text" && typeof item.text === "string") {
            fullOutput += (fullOutput ? "\n\n" : "") + item.text;
          } else if (item.type === "image" && typeof item.data === "string" && item.data.length > 0) {
            const mimeType = typeof item.mime_type === "string" ? item.mime_type : "image/png";
            images.push({
              mimeType,
              dataUrl: `data:${mimeType};base64,${item.data}`
            });
          }
        }
      }
    });
    if (!fullOutput && typeof interaction.output_text === "string") {
      fullOutput = interaction.output_text;
    }
    const mdLinkRegex = /\[([^\]]{2,120})\]\((https?:\/\/[^\s)]+)\)/g;
    let match;
    while ((match = mdLinkRegex.exec(fullOutput)) !== null) {
      addSource(match[2], match[1]);
    }
    const rawError = interaction.error;
    const errorMessage = typeof rawError === "string" ? rawError : rawError && typeof rawError === "object" ? String(
      rawError.message || JSON.stringify(rawError)
    ) : void 0;
    return {
      id: String(interaction.id || ""),
      status: String(interaction.status || "in_progress"),
      fullOutput,
      images,
      steps: progressSteps,
      sources: Array.from(sourceMap.values()).slice(0, 30),
      error: errorMessage
    };
  };
  const freeResearchJobs = /* @__PURE__ */ new Map();
  const pruneFreeResearchJobs = () => {
    if (freeResearchJobs.size <= 40) return;
    const oldest = Array.from(freeResearchJobs.values()).sort((a, b) => a.createdAt - b.createdAt).slice(0, freeResearchJobs.size - 40);
    for (const item of oldest) {
      freeResearchJobs.delete(item.id);
    }
  };
  const launchFreeTierResearchJob = (opts) => {
    pruneFreeResearchJobs();
    const jobId = `free-research-${crypto9.randomUUID()}`;
    const job = {
      id: jobId,
      prompt: opts.prompt,
      status: "in_progress",
      fullOutput: "",
      images: [],
      steps: [
        {
          id: "step-init",
          type: "thought",
          text: opts.collaborativePlanning ? "Drafting a structured multi-angle research plan..." : "Initializing Metis Free-Tier Deep Research pipeline..."
        }
      ],
      sources: [],
      createdAt: Date.now()
    };
    freeResearchJobs.set(jobId, job);
    const runPromise = (async () => {
      try {
        const dtContext = buildCurrentDateTimeContext(opts.clientTimeZone);
        const useWebSearch = opts.toolScope === "all" || opts.toolScope === "google_search";
        if (opts.collaborativePlanning) {
          job.steps.push({
            id: "step-plan",
            type: "status",
            text: "Structuring research objectives, methodology, and source angles..."
          });
          const planPrompt = `${dtContext}

Create a clear, structured Deep Research plan for the following topic:
"${opts.prompt}"

Include:
1. Core Research Questions
2. Key Dimensions & Comparison Criteria
3. Target Source Types & Verification Steps
4. Proposed Final Report Outline

Keep it concise, actionable, and well-formatted in Markdown.`;
          let planText = "";
          for (const candidate of filterFastCandidates([
            "gemini-4-hydrogen",
            "gemini-3.5-flash",
            "gemini-3.5-flash-lite",
            "gemini-3.1-flash-lite"
          ])) {
            try {
              const resp = await withRetry(
                () => opts.ai.models.generateContent({
                  model: candidate,
                  contents: planPrompt,
                  config: {
                    systemInstruction: `${METIS_SYSTEM_PROMPT}

${dtContext}`
                  }
                })
              );
              if (resp.text?.trim()) {
                planText = resp.text.trim();
                break;
              }
            } catch {
              continue;
            }
          }
          if (!planText) {
            throw new Error("Could not generate a research plan. Please retry.");
          }
          job.fullOutput = planText;
          job.steps.push({
            id: "step-plan-done",
            type: "status",
            text: "Research plan ready for your review."
          });
          job.status = "completed";
          return;
        }
        if (useWebSearch) {
          job.steps.push({
            id: "step-search",
            type: "search",
            text: "Querying live web sources and cross-checking recent data..."
          });
        } else {
          job.steps.push({
            id: "step-analyze",
            type: "thought",
            text: "Analyzing topic structure, evidence, and trade-offs..."
          });
        }
        const researchPrompt = [
          opts.previousPlan ? `Approved Research Plan:
${opts.previousPlan}

Execute the full research report based on the plan and user instructions below.` : "Conduct a thorough, executive-grade Deep Research report on the topic below.",
          `User Request: ${opts.prompt}`,
          "Format with clear Markdown headings, an Executive Summary, comparative Markdown tables where helpful, concrete data/dates, key risks or counterarguments, and a concise Conclusion."
        ].join("\n\n");
        let reportText = "";
        const sourceMap = /* @__PURE__ */ new Map();
        const candidates = useWebSearch ? [
          { model: "gemini-4-hydrogen", withSearch: true },
          { model: "gemini-3.5-flash", withSearch: true },
          { model: "gemini-3.5-flash-lite", withSearch: true },
          { model: "gemini-3.1-flash-lite", withSearch: true },
          { model: "gemini-4-hydrogen", withSearch: false },
          { model: "gemini-3.5-flash", withSearch: false },
          { model: "gemini-3.5-flash-lite", withSearch: false },
          { model: "gemini-3.1-flash-lite", withSearch: false }
        ] : [
          { model: "gemini-4-hydrogen", withSearch: false },
          { model: "gemini-3.5-flash", withSearch: false },
          { model: "gemini-3.5-flash-lite", withSearch: false },
          { model: "gemini-3.1-flash-lite", withSearch: false }
        ];
        let lastErr;
        for (const attempt of candidates) {
          try {
            const config = {
              systemInstruction: `${METIS_SYSTEM_PROMPT}

${dtContext}`
            };
            if (attempt.withSearch) {
              config.tools = [{ googleSearch: {} }];
            }
            const resp = await withRetry(
              () => opts.ai.models.generateContent({
                model: attempt.model,
                contents: researchPrompt,
                config
              })
            );
            const text2 = resp.text?.trim() || "";
            if (!text2) continue;
            reportText = text2;
            const groundingChunks = resp.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
            for (const chunk of groundingChunks) {
              const uri = chunk.web?.uri;
              if (uri && !sourceMap.has(uri)) {
                sourceMap.set(uri, {
                  title: chunk.web?.title || uri,
                  uri
                });
              }
            }
            break;
          } catch (err) {
            lastErr = err;
          }
        }
        if (!reportText) {
          throw lastErr instanceof Error ? lastErr : new Error("Research synthesis returned empty output.");
        }
        job.sources = Array.from(sourceMap.values()).slice(0, 30);
        job.steps.push({
          id: "step-synth",
          type: "status",
          text: job.sources.length > 0 ? `Synthesized report grounded with ${job.sources.length} web sources.` : "Synthesized structured research report."
        });
        job.fullOutput = reportText;
        job.status = "completed";
      } catch (err) {
        const formatted = formatApiError(err);
        job.error = formatted.message;
        job.status = "failed";
      }
    })();
    return { job, runPromise };
  };
  router.post("/research/start", async (req, res) => {
    try {
      const { ai } = getAiClients();
      const prompt = String(req.body?.prompt || "").trim();
      const collaborativePlanning = Boolean(req.body?.collaborativePlanning);
      const includeCharts = Boolean(req.body?.includeCharts);
      const toolScope = String(req.body?.toolScope || "all");
      const previousInteractionId = req.body?.previousInteractionId ? String(req.body.previousInteractionId) : void 0;
      const previousOutput = req.body?.previousOutput ? String(req.body.previousOutput) : void 0;
      const clientTimeZone = req.body?.clientTimeZone ? String(req.body.clientTimeZone) : void 0;
      const isServerless = Boolean(process.env.VERCEL);
      if (!prompt) {
        res.status(400).json({ error: "Please enter a research question or topic." });
        return;
      }
      if (previousInteractionId?.startsWith("free-research-")) {
        const prevJob = freeResearchJobs.get(previousInteractionId);
        const freeLaunch = launchFreeTierResearchJob({
          ai,
          prompt,
          collaborativePlanning: false,
          toolScope,
          previousPlan: prevJob?.fullOutput || previousOutput,
          clientTimeZone
        });
        if (isServerless) {
          await freeLaunch.runPromise;
          res.json({
            interactionId: freeLaunch.job.id,
            status: freeLaunch.job.status,
            fullOutput: freeLaunch.job.fullOutput,
            images: freeLaunch.job.images,
            steps: freeLaunch.job.steps,
            sources: freeLaunch.job.sources,
            error: freeLaunch.job.error
          });
          return;
        }
        res.json({
          interactionId: freeLaunch.job.id,
          status: freeLaunch.job.status
        });
        return;
      }
      const agentConfig = {
        type: "deep-research",
        thinking_summaries: "auto",
        collaborative_planning: collaborativePlanning
      };
      if (includeCharts && !collaborativePlanning) {
        agentConfig.visualization = "auto";
      }
      const createParams = {
        agent: "deep-research-preview-04-2026",
        input: prompt,
        agent_config: agentConfig,
        background: true
      };
      if (previousInteractionId) {
        createParams.previous_interaction_id = previousInteractionId;
      }
      if (toolScope === "google_search") {
        createParams.tools = [{ type: "google_search" }];
      } else if (toolScope === "url_context") {
        createParams.tools = [{ type: "url_context" }];
      } else if (toolScope === "code_execution") {
        createParams.tools = [{ type: "code_execution" }];
      }
      try {
        const interaction = await ai.interactions.create(
          createParams
        );
        res.json({
          interactionId: String(interaction.id || ""),
          status: String(interaction.status || "in_progress")
        });
      } catch (interactionErr) {
        const raw = interactionErr instanceof Error ? interactionErr.message : String(interactionErr);
        if (raw.includes("GEMINI_API_KEY is not set")) {
          throw interactionErr;
        }
        const freeLaunch = launchFreeTierResearchJob({
          ai,
          prompt,
          collaborativePlanning,
          toolScope,
          previousPlan: previousOutput,
          clientTimeZone
        });
        if (isServerless) {
          await freeLaunch.runPromise;
          res.json({
            interactionId: freeLaunch.job.id,
            status: freeLaunch.job.status,
            fullOutput: freeLaunch.job.fullOutput,
            images: freeLaunch.job.images,
            steps: freeLaunch.job.steps,
            sources: freeLaunch.job.sources,
            error: freeLaunch.job.error
          });
          return;
        }
        res.json({
          interactionId: freeLaunch.job.id,
          status: freeLaunch.job.status
        });
      }
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({
        error: formatted.message
      });
    }
  });
  router.get("/research/status/:interactionId", async (req, res) => {
    try {
      const interactionId = String(req.params.interactionId || "").trim();
      if (!interactionId) {
        res.status(400).json({ error: "Missing interactionId." });
        return;
      }
      if (interactionId.startsWith("free-research-")) {
        const job = freeResearchJobs.get(interactionId);
        if (!job) {
          res.status(404).json({
            error: "Research session expired. Please start a new research run."
          });
          return;
        }
        res.json({
          id: job.id,
          status: job.status,
          fullOutput: job.fullOutput,
          images: job.images,
          steps: job.steps,
          sources: job.sources,
          error: job.error
        });
        return;
      }
      const { ai } = getAiClients();
      const interaction = await ai.interactions.get(
        interactionId
      );
      res.json(extractDeepResearchState(interaction));
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({
        error: formatted.message
      });
    }
  });
  router.post("/research/followup", async (req, res) => {
    try {
      const { ai } = getAiClients();
      const prompt = String(req.body?.prompt || "").trim();
      const previousInteractionId = String(
        req.body?.previousInteractionId || ""
      ).trim();
      if (!prompt || !previousInteractionId) {
        res.status(400).json({
          error: "Follow-up prompt and previousInteractionId are required."
        });
        return;
      }
      if (previousInteractionId.startsWith("free-research-")) {
        const job = freeResearchJobs.get(previousInteractionId);
        const priorReport = job?.fullOutput || (req.body?.previousOutput ? String(req.body.previousOutput) : "");
        const contextReport = priorReport ? `Previous Research Report:
${priorReport.slice(0, 18e3)}

Follow-up question: ${prompt}` : prompt;
        let answer = "";
        for (const candidate of filterFastCandidates([
          "gemini-4-hydrogen",
          "gemini-3.5-flash",
          "gemini-3.5-flash-lite",
          "gemini-3.1-flash-lite"
        ])) {
          try {
            const resp = await withRetry(
              () => ai.models.generateContent({
                model: candidate,
                contents: contextReport,
                config: {
                  systemInstruction: `${METIS_SYSTEM_PROMPT}

${buildCurrentDateTimeContext()}`
                }
              })
            );
            if (resp.text?.trim()) {
              answer = resp.text.trim();
              break;
            }
          } catch {
            continue;
          }
        }
        res.json({
          interactionId: previousInteractionId,
          answer: answer || "No response returned."
        });
        return;
      }
      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: prompt,
        previous_interaction_id: previousInteractionId
      });
      const parsed = extractDeepResearchState(interaction);
      res.json({
        interactionId: parsed.id,
        answer: parsed.fullOutput || "No response returned."
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({
        error: formatted.message
      });
    }
  });
  const MEDICAL_SAFETY_SYSTEM_PROMPT = `You are METIS HEALTH (Metis Medical Assistance), an intelligent AI healthcare information and clinical communication platform integrated inside Metis.

STRICT MEDICAL SAFETY & RELIABILITY MANDATES:
1. You provide evidence-based general healthcare information and clinical communication support \u2014 you are NOT a doctor and NEVER issue a confirmed or definitive medical diagnosis.
2. Clearly communicate uncertainty and distinguish established clinical knowledge from possibilities. Never fabricate clinical findings, lab values, research citations, doctor signatures, or credentials.
3. EMERGENCY ESCALATION: Immediately detect red-flag life-threatening symptoms (chest pain/pressure/tightness, severe shortness of breath, stroke signs/facial droop/arm weakness/slurred speech, severe uncontrolled bleeding, throat/tongue swelling or anaphylaxis, seizures, fainting/unconsciousness, severe head injury, blue lips, blood pressure >= 180/120 with symptoms, suicidal thoughts or self-harm). When detected, set urgencyLevel to "emergency", emergencyAlert to true, and clearly advise immediate emergency medical care \u2014 including calling 112 in India (or local emergency services) without delay.
4. NEVER prescribe restricted medications, recommend unsafe home remedies, or tell users to start, stop, or alter prescribed medication doses.
5. Prioritize recognized clinical guidelines (WHO, ICMR, CDC, NICE, AHA). Keep explanations clear, empathetic, structured, and accessible to non-medical users.`;
  const ALLOWED_MEDICAL_IMAGE_MIMES = /* @__PURE__ */ new Set([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp"
  ]);
  const ALLOWED_MEDICAL_DOC_MIMES = /* @__PURE__ */ new Set([
    "application/pdf",
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "text/plain"
  ]);
  const MAX_MEDICAL_FILE_BYTES = 20 * 1024 * 1024;
  const MANDATORY_MEDICAL_DISCLAIMER = "AI-GENERATED HEALTH INFORMATION \u2013 NOT A MEDICAL DIAGNOSIS. This document summarizes user-provided details and AI informational analysis only. It does not constitute a clinical examination, confirmed diagnosis, prescription, or medical approval. Always consult a qualified physician for medical decisions. In an emergency in India, call 112 immediately.";
  async function runMedicalStructuredAi(ai, parts, responseSchema, extraSystemInstruction = "", clientTimeZone = "") {
    const sys = [
      MEDICAL_SAFETY_SYSTEM_PROMPT,
      buildCurrentDateTimeContext(clientTimeZone),
      extraSystemInstruction
    ].filter(Boolean).join("\n\n");
    let lastErr;
    const medicalModels = filterFastCandidates([
      "gemini-3.5-flash-lite",
      "gemini-3.1-flash-lite",
      "gemini-3.5-flash",
      "gemini-4-hydrogen"
    ]);
    for (let idx = 0; idx < medicalModels.length; idx += 1) {
      const candidate = medicalModels[idx];
      try {
        const resp = await withRetry(
          () => ai.models.generateContent({
            model: candidate,
            contents: { parts },
            config: {
              systemInstruction: sys,
              responseMimeType: "application/json",
              responseSchema,
              ...buildFastConfig(candidate, "low")
            }
          })
        );
        const raw = (resp.text || "{}").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
        return JSON.parse(raw);
      } catch (err) {
        lastErr = err;
        recordModelFailure(candidate, err);
        if (idx < medicalModels.length - 1) continue;
        throw err;
      }
    }
    throw lastErr ?? new Error("Medical AI analysis could not be completed.");
  }
  router.post(
    "/medical/symptoms",
    upload.array("photos", 4),
    async (req, res) => {
      const uploaded = req.files || [];
      try {
        const { ai } = getAiClients();
        const symptomsText = String(req.body?.symptoms || "").trim();
        const symptomList = String(req.body?.symptomList || "").trim();
        const onset = String(req.body?.onset || "").trim();
        const severity = String(req.body?.severity || "Moderate").trim();
        const frequency = String(req.body?.frequency || "").trim();
        const duration = String(req.body?.duration || "").trim();
        const medicalHistory = String(req.body?.medicalHistory || "").trim();
        const profileSummary = String(req.body?.profileSummary || "").trim();
        const clientTimeZone = String(req.body?.clientTimeZone || "").trim();
        if (!symptomsText && !symptomList) {
          res.status(400).json({ error: "Please describe at least one symptom." });
          return;
        }
        const parts = [];
        for (const f of uploaded) {
          if (!ALLOWED_MEDICAL_IMAGE_MIMES.has(f.mimetype)) {
            res.status(400).json({
              error: "Supporting photos must be JPG, JPEG, PNG, or WEBP."
            });
            return;
          }
          if (f.size > MAX_MEDICAL_FILE_BYTES) {
            res.status(400).json({ error: "Supporting photo exceeds 20MB limit." });
            return;
          }
          const buf = await fs7.promises.readFile(f.path);
          parts.push({
            inlineData: { data: buf.toString("base64"), mimeType: f.mimetype }
          });
        }
        parts.push({
          text: [
            "Analyze the user's reported symptoms carefully and safely.",
            `Reported Symptoms Description: ${symptomsText || "See list below"}`,
            symptomList ? `Selected/Additional Symptoms: ${symptomList}` : "",
            onset ? `Started / Onset: ${onset}` : "",
            `Severity: ${severity}`,
            frequency ? `Frequency: ${frequency}` : "",
            duration ? `Duration: ${duration}` : "",
            medicalHistory ? `Relevant Medical History: ${medicalHistory}` : "",
            profileSummary ? `Optional User Health Profile: ${profileSummary}` : "",
            uploaded.length > 0 ? `Attached ${uploaded.length} supporting photograph(s) for visual context.` : "",
            "Never present any suspected condition as a confirmed diagnosis. Communicate uncertainty clearly. Trigger emergencyAlert=true and urgencyLevel='emergency' with India 112 guidance if any life-threatening red flags appear."
          ].filter(Boolean).join("\n")
        });
        const result = await runMedicalStructuredAi(
          ai,
          parts,
          {
            type: Type3.OBJECT,
            properties: {
              urgencyLevel: {
                type: Type3.STRING,
                enum: ["routine", "soon", "urgent", "emergency"]
              },
              emergencyAlert: { type: Type3.BOOLEAN },
              emergencyGuidance: { type: Type3.STRING },
              summary: { type: Type3.STRING },
              possibleExplanations: {
                type: Type3.ARRAY,
                items: {
                  type: Type3.OBJECT,
                  properties: {
                    condition: { type: Type3.STRING },
                    likelihoodNote: { type: Type3.STRING },
                    explanation: { type: Type3.STRING }
                  },
                  required: ["condition", "likelihoodNote", "explanation"]
                }
              },
              warningSigns: { type: Type3.ARRAY, items: { type: Type3.STRING } },
              recommendedNextSteps: {
                type: Type3.ARRAY,
                items: { type: Type3.STRING }
              },
              shouldSeeDoctor: { type: Type3.STRING },
              questionsForDoctor: {
                type: Type3.ARRAY,
                items: { type: Type3.STRING }
              },
              uncertaintyNote: { type: Type3.STRING }
            },
            required: [
              "urgencyLevel",
              "emergencyAlert",
              "emergencyGuidance",
              "summary",
              "possibleExplanations",
              "warningSigns",
              "recommendedNextSteps",
              "shouldSeeDoctor",
              "questionsForDoctor",
              "uncertaintyNote"
            ]
          },
          "",
          clientTimeZone
        );
        res.json(result);
      } catch (err) {
        const formatted = formatApiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      } finally {
        await Promise.all(uploaded.map((f) => cleanupFile(f.path)));
      }
    }
  );
  router.post(
    "/medical/image",
    upload.single("image"),
    async (req, res) => {
      const file = req.file;
      try {
        const { ai } = getAiClients();
        if (!file) {
          res.status(400).json({ error: "Please upload a medical image to analyze." });
          return;
        }
        if (!ALLOWED_MEDICAL_IMAGE_MIMES.has(file.mimetype)) {
          res.status(400).json({
            error: "Unsupported image format. Please upload JPG, JPEG, PNG, or WEBP."
          });
          return;
        }
        if (file.size > MAX_MEDICAL_FILE_BYTES) {
          res.status(400).json({ error: "Image exceeds the 20MB upload limit." });
          return;
        }
        const imageType = String(req.body?.imageType || "Skin / Visible Finding").trim();
        const bodyLocation = String(req.body?.bodyLocation || "").trim();
        const duration = String(req.body?.duration || "").trim();
        const notes = String(req.body?.notes || "").trim();
        const profileSummary = String(req.body?.profileSummary || "").trim();
        const clientTimeZone = String(req.body?.clientTimeZone || "").trim();
        const buf = await fs7.promises.readFile(file.path);
        const parts = [
          {
            inlineData: {
              data: buf.toString("base64"),
              mimeType: file.mimetype
            }
          },
          {
            text: [
              `Examine this uploaded medical image (Category: ${imageType}).`,
              bodyLocation ? `Body Location / Area: ${bodyLocation}` : "",
              duration ? `Duration / Evolution: ${duration}` : "",
              notes ? `User Notes: ${notes}` : "",
              profileSummary ? `Optional User Health Profile: ${profileSummary}` : "",
              "CRITICAL RULES:",
              "- Clearly separate: (1) visibleObservations (only what is visibly seen), (2) potentiallyRelevantPatterns, (3) possibleInterpretations (non-diagnostic possibilities), (4) concerningCharacteristics, and (5) cannotBeDetermined (what a photo/scan alone cannot establish).",
              "- For X-rays, CT, MRI, or radiology images, explicitly state that AI cannot replace a licensed radiologist or establish radiologist-level diagnostic accuracy.",
              "- If image quality is blurry, poorly lit, or non-medical, state that honestly in cannotBeDetermined instead of fabricating findings."
            ].filter(Boolean).join("\n")
          }
        ];
        const result = await runMedicalStructuredAi(
          ai,
          parts,
          {
            type: Type3.OBJECT,
            properties: {
              urgencyLevel: {
                type: Type3.STRING,
                enum: ["routine", "soon", "urgent", "emergency"]
              },
              emergencyAlert: { type: Type3.BOOLEAN },
              emergencyGuidance: { type: Type3.STRING },
              summary: { type: Type3.STRING },
              visibleObservations: {
                type: Type3.ARRAY,
                items: { type: Type3.STRING }
              },
              potentiallyRelevantPatterns: {
                type: Type3.ARRAY,
                items: { type: Type3.STRING }
              },
              possibleInterpretations: {
                type: Type3.ARRAY,
                items: { type: Type3.STRING }
              },
              concerningCharacteristics: {
                type: Type3.ARRAY,
                items: { type: Type3.STRING }
              },
              cannotBeDetermined: {
                type: Type3.ARRAY,
                items: { type: Type3.STRING }
              },
              recommendedNextSteps: {
                type: Type3.ARRAY,
                items: { type: Type3.STRING }
              },
              professionalEvaluationAdvice: { type: Type3.STRING }
            },
            required: [
              "urgencyLevel",
              "emergencyAlert",
              "emergencyGuidance",
              "summary",
              "visibleObservations",
              "potentiallyRelevantPatterns",
              "possibleInterpretations",
              "concerningCharacteristics",
              "cannotBeDetermined",
              "recommendedNextSteps",
              "professionalEvaluationAdvice"
            ]
          },
          "",
          clientTimeZone
        );
        res.json(result);
      } catch (err) {
        const formatted = formatApiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      } finally {
        if (file) await cleanupFile(file.path);
      }
    }
  );
  router.post(
    "/medical/video",
    upload.array("frames", 8),
    async (req, res) => {
      const frames = req.files || [];
      try {
        const { ai } = getAiClients();
        if (frames.length === 0) {
          res.status(400).json({
            error: "Could not extract readable video frames. Please upload a short MP4, WebM, or MOV clip."
          });
          return;
        }
        const focusArea = String(req.body?.focusArea || "Visible Symptom / Movement").trim();
        const notes = String(req.body?.notes || "").trim();
        const durationSec = String(req.body?.durationSec || "").trim();
        const profileSummary = String(req.body?.profileSummary || "").trim();
        const clientTimeZone = String(req.body?.clientTimeZone || "").trim();
        const parts = [];
        for (const f of frames) {
          if (!ALLOWED_MEDICAL_IMAGE_MIMES.has(f.mimetype)) {
            res.status(400).json({ error: "Invalid video frame format." });
            return;
          }
          const buf = await fs7.promises.readFile(f.path);
          parts.push({
            inlineData: { data: buf.toString("base64"), mimeType: f.mimetype }
          });
        }
        parts.push({
          text: [
            `Analyze these ${frames.length} chronological keyframes extracted from a user-uploaded medical video${durationSec ? ` (~${durationSec}s long)` : ""}.`,
            `Focus Area: ${focusArea}`,
            notes ? `User Description: ${notes}` : "",
            profileSummary ? `Optional User Health Profile: ${profileSummary}` : "",
            "Identify observed visual patterns and visible changes across frames (such as movement restriction, tremor amplitude/frequency impression, swelling, skin changes, or gait). Be completely transparent about what cannot be assessed from sampled frames alone. Never fabricate observations or claim a definitive diagnosis."
          ].filter(Boolean).join("\n")
        });
        const result = await runMedicalStructuredAi(
          ai,
          parts,
          {
            type: Type3.OBJECT,
            properties: {
              urgencyLevel: {
                type: Type3.STRING,
                enum: ["routine", "soon", "urgent", "emergency"]
              },
              emergencyAlert: { type: Type3.BOOLEAN },
              emergencyGuidance: { type: Type3.STRING },
              videoSummary: { type: Type3.STRING },
              observedPatterns: {
                type: Type3.ARRAY,
                items: { type: Type3.STRING }
              },
              changesAcrossFrames: {
                type: Type3.ARRAY,
                items: { type: Type3.STRING }
              },
              potentialConcerns: {
                type: Type3.ARRAY,
                items: { type: Type3.STRING }
              },
              limitations: { type: Type3.ARRAY, items: { type: Type3.STRING } },
              recommendedNextSteps: {
                type: Type3.ARRAY,
                items: { type: Type3.STRING }
              }
            },
            required: [
              "urgencyLevel",
              "emergencyAlert",
              "emergencyGuidance",
              "videoSummary",
              "observedPatterns",
              "changesAcrossFrames",
              "potentialConcerns",
              "limitations",
              "recommendedNextSteps"
            ]
          },
          "",
          clientTimeZone
        );
        res.json({
          ...result,
          frameCountAnalyzed: frames.length
        });
      } catch (err) {
        const formatted = formatApiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      } finally {
        await Promise.all(frames.map((f) => cleanupFile(f.path)));
      }
    }
  );
  router.post(
    "/medical/report-analyze",
    upload.single("document"),
    async (req, res) => {
      const file = req.file;
      try {
        const { ai } = getAiClients();
        const pastedText = String(req.body?.pastedText || "").trim();
        if (!file && !pastedText) {
          res.status(400).json({
            error: "Upload a medical PDF/image report or paste report text."
          });
          return;
        }
        const reportCategory = String(req.body?.reportCategory || "General Medical Report").trim();
        const age = String(req.body?.age || "").trim();
        const sex = String(req.body?.sex || "").trim();
        const pregnancyStatus = String(req.body?.pregnancyStatus || "").trim();
        const notes = String(req.body?.notes || "").trim();
        const clientTimeZone = String(req.body?.clientTimeZone || "").trim();
        const parts = [];
        if (file) {
          if (!ALLOWED_MEDICAL_DOC_MIMES.has(file.mimetype)) {
            res.status(400).json({
              error: "Unsupported document format. Please upload PDF, JPG, JPEG, PNG, WEBP, or TXT."
            });
            return;
          }
          if (file.size > MAX_MEDICAL_FILE_BYTES) {
            res.status(400).json({ error: "Document exceeds the 20MB limit." });
            return;
          }
          const buf = await fs7.promises.readFile(file.path);
          if (file.mimetype === "text/plain") {
            parts.push({ text: `Uploaded Report Text:
${buf.toString("utf8").slice(0, 35e3)}` });
          } else {
            parts.push({
              inlineData: {
                data: buf.toString("base64"),
                mimeType: file.mimetype
              }
            });
          }
        }
        if (pastedText) {
          parts.push({ text: `User-Provided Report Text:
${pastedText.slice(0, 35e3)}` });
        }
        parts.push({
          text: [
            `Analyze this medical document (User Category Hint: ${reportCategory}).`,
            age ? `Patient Age: ${age}` : "",
            sex ? `Biological Sex: ${sex}` : "",
            pregnancyStatus ? `Pregnancy Status: ${pregnancyStatus}` : "",
            notes ? `Additional Notes: ${notes}` : "",
            "SPECIAL EXTRACTION REQUIREMENTS:",
            "- Extract every clearly visible test/parameter into metrics[]. Preserve exact original measured values and units (e.g., g/dL, mg/dL, mIU/L, x10^9/L).",
            "- Use the reference ranges printed on the uploaded report whenever present. If a reference range is not printed, note 'Not listed on report' and set status to 'needs_context'.",
            "- Never fabricate numbers that are illegible or absent.",
            "- Never automatically label every mildly out-of-range value as a disease; explain benign/contextual factors (hydration, fasting, lab variation, age, sex, pregnancy) and state that lab results require clinical correlation.",
            "- Write plainLanguageSummary clearly for a non-medical reader."
          ].filter(Boolean).join("\n")
        });
        const result = await runMedicalStructuredAi(
          ai,
          parts,
          {
            type: Type3.OBJECT,
            properties: {
              documentType: { type: Type3.STRING },
              plainLanguageSummary: { type: Type3.STRING },
              urgencyLevel: {
                type: Type3.STRING,
                enum: ["routine", "soon", "urgent", "emergency"]
              },
              metrics: {
                type: Type3.ARRAY,
                items: {
                  type: Type3.OBJECT,
                  properties: {
                    testName: { type: Type3.STRING },
                    measuredValue: { type: Type3.STRING },
                    unit: { type: Type3.STRING },
                    referenceRange: { type: Type3.STRING },
                    status: {
                      type: Type3.STRING,
                      enum: [
                        "within_range",
                        "below_range",
                        "above_range",
                        "needs_context"
                      ]
                    },
                    clinicalSignificance: { type: Type3.STRING }
                  },
                  required: [
                    "testName",
                    "measuredValue",
                    "unit",
                    "referenceRange",
                    "status",
                    "clinicalSignificance"
                  ]
                }
              },
              importantAbnormalities: {
                type: Type3.ARRAY,
                items: { type: Type3.STRING }
              },
              clinicalContextNotes: { type: Type3.STRING },
              questionsForDoctor: {
                type: Type3.ARRAY,
                items: { type: Type3.STRING }
              },
              limitationsNote: { type: Type3.STRING }
            },
            required: [
              "documentType",
              "plainLanguageSummary",
              "urgencyLevel",
              "metrics",
              "importantAbnormalities",
              "clinicalContextNotes",
              "questionsForDoctor",
              "limitationsNote"
            ]
          },
          "",
          clientTimeZone
        );
        res.json(result);
      } catch (err) {
        const formatted = formatApiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      } finally {
        if (file) await cleanupFile(file.path);
      }
    }
  );
  router.post("/medical/report-generate", async (req, res) => {
    try {
      const { ai } = getAiClients();
      const {
        category = "General Health Assessment",
        title = "",
        reason = "",
        patientSnapshot = "",
        reportedSymptoms = "",
        medicalHistory = "",
        documentReferences = [],
        sourceContext = "",
        clientTimeZone = ""
      } = req.body ?? {};
      if (!reason && !reportedSymptoms && !sourceContext && !patientSnapshot) {
        res.status(400).json({
          error: "Provide patient details, symptoms, reason for assessment, or select existing assessments/records to generate a report."
        });
        return;
      }
      const todayStr = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      const parts = [
        {
          text: [
            `Generate a structured, professional informational health report for category: "${String(category)}".`,
            `Assessment Date: ${todayStr}`,
            title ? `Requested Title: ${String(title)}` : "",
            reason ? `Reason for Assessment: ${String(reason)}` : "",
            patientSnapshot ? `Patient-Provided Information:
${String(patientSnapshot)}` : "",
            reportedSymptoms ? `Reported Symptoms:
${String(reportedSymptoms)}` : "",
            medicalHistory ? `Relevant Medical History:
${String(medicalHistory)}` : "",
            Array.isArray(documentReferences) && documentReferences.length > 0 ? `Referenced Uploaded Documents: ${documentReferences.join(", ")}` : "",
            sourceContext ? `Prior Assessment / Lab Context:
${String(sourceContext).slice(0, 1e4)}` : "",
            "STRICT RULES:",
            "- NEVER fabricate physical examination findings, unprovided lab numbers, doctor names, signatures, or clinical approvals.",
            "- Clearly explain limitations of an AI-generated informational summary.",
            `- Set disclaimer verbatim to: "${MANDATORY_MEDICAL_DISCLAIMER}"`
          ].filter(Boolean).join("\n")
        }
      ];
      const result = await runMedicalStructuredAi(
        ai,
        parts,
        {
          type: Type3.OBJECT,
          properties: {
            title: { type: Type3.STRING },
            assessmentDate: { type: Type3.STRING },
            reason: { type: Type3.STRING },
            patientSnapshot: { type: Type3.STRING },
            reportedSymptoms: { type: Type3.STRING },
            medicalHistory: { type: Type3.STRING },
            documentReferences: { type: Type3.ARRAY, items: { type: Type3.STRING } },
            aiObservations: { type: Type3.STRING },
            possibleInterpretations: { type: Type3.STRING },
            recommendations: { type: Type3.ARRAY, items: { type: Type3.STRING } },
            warningSigns: { type: Type3.ARRAY, items: { type: Type3.STRING } },
            limitations: { type: Type3.STRING }
          },
          required: [
            "title",
            "assessmentDate",
            "reason",
            "patientSnapshot",
            "reportedSymptoms",
            "medicalHistory",
            "documentReferences",
            "aiObservations",
            "possibleInterpretations",
            "recommendations",
            "warningSigns",
            "limitations"
          ]
        },
        "",
        String(clientTimeZone || "")
      );
      res.json({
        ...result,
        category: String(category),
        assessmentDate: String(result.assessmentDate || todayStr),
        disclaimer: MANDATORY_MEDICAL_DISCLAIMER
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });
  router.post("/medical/chat", async (req, res) => {
    try {
      const { ai } = getAiClients();
      const {
        message = "",
        history = [],
        profileContext = "",
        authorizedRecords = [],
        clientTimeZone = ""
      } = req.body ?? {};
      const cleanMessage = String(message || "").trim();
      if (!cleanMessage) {
        res.status(400).json({ error: "Please enter a health question." });
        return;
      }
      const recordsContext = Array.isArray(authorizedRecords) && authorizedRecords.length > 0 ? authorizedRecords.slice(0, 8).map(
        (r) => `[${r.category || "record"} | ${r.recordDate || "undated"}] ${r.title || "Record"}: ${String(r.summary || "").slice(0, 1200)}`
      ).join("\n") : "No personal documents authorized for this chat turn.";
      const historyText = Array.isArray(history) && history.length > 0 ? history.slice(-10).map(
        (m) => `${m.role === "assistant" ? "Metis Health" : "User"}: ${String(m.content || "").slice(0, 1500)}`
      ).join("\n") : "";
      const parts = [
        {
          text: [
            profileContext ? `Authorized User Health Profile:
${String(profileContext).slice(0, 2e3)}` : "",
            `Authorized Health Records:
${recordsContext}`,
            historyText ? `Recent Conversation:
${historyText}` : "",
            `Current User Question: ${cleanMessage}`,
            "Respond naturally, clearly, and empathetically using clean Markdown when helpful. Avoid repeating robotic legal disclaimers in every turn \u2014 instead communicate naturally like an informed healthcare guide, ask 1-2 targeted clarifying questions when useful, explain medical terms in plain language, and immediately trigger emergencyAlert=true + urgencyLevel='emergency' with India 112 guidance if red-flag symptoms appear."
          ].filter(Boolean).join("\n\n")
        }
      ];
      const result = await runMedicalStructuredAi(
        ai,
        parts,
        {
          type: Type3.OBJECT,
          properties: {
            reply: { type: Type3.STRING },
            urgencyLevel: {
              type: Type3.STRING,
              enum: ["routine", "soon", "urgent", "emergency"]
            },
            emergencyAlert: { type: Type3.BOOLEAN },
            emergencyGuidance: { type: Type3.STRING }
          },
          required: ["reply", "urgencyLevel", "emergencyAlert", "emergencyGuidance"]
        },
        "",
        String(clientTimeZone || "")
      );
      res.json(result);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });
  router.post("/medical/risk-assessment", async (req, res) => {
    try {
      const { ai } = getAiClients();
      const {
        age,
        biologicalSex = "",
        heightCm,
        weightKg,
        activityLevel = "",
        sleepHours = "",
        dietHabits = "",
        smokingStatus = "",
        alcoholUse = "",
        existingConditions = "",
        familyHistory = "",
        clientTimeZone = ""
      } = req.body ?? {};
      const h = Number(heightCm);
      const w = Number(weightKg);
      let bmi = null;
      let bmiCategory = "Not calculated (height/weight optional)";
      if (Number.isFinite(h) && h > 50 && Number.isFinite(w) && w > 10) {
        const hm = h / 100;
        bmi = Number((w / (hm * hm)).toFixed(1));
        if (bmi < 18.5) bmiCategory = "Underweight (< 18.5)";
        else if (bmi < 25) bmiCategory = "Normal range (18.5 \u2013 24.9)";
        else if (bmi < 30) bmiCategory = "Overweight (25.0 \u2013 29.9)";
        else bmiCategory = "Obesity range (>= 30.0)";
      }
      const parts = [
        {
          text: [
            "Generate an informational preventive healthcare & lifestyle risk assessment.",
            `Age: ${age ?? "Not specified"}`,
            `Biological Sex: ${biologicalSex || "Not specified"}`,
            `Height (cm): ${heightCm ?? "Not specified"} | Weight (kg): ${weightKg ?? "Not specified"} | Calculated BMI: ${bmi !== null ? `${bmi} (${bmiCategory})` : "Not available"}`,
            `Physical Activity: ${activityLevel || "Not specified"}`,
            `Sleep Pattern: ${sleepHours || "Not specified"}`,
            `Dietary Habits: ${dietHabits || "Not specified"}`,
            `Smoking / Tobacco: ${smokingStatus || "Not specified"}`,
            `Alcohol Use: ${alcoholUse || "Not specified"}`,
            `Existing Conditions: ${existingConditions || "None listed"}`,
            `Family Medical History: ${familyHistory || "None listed"}`,
            "Do NOT present this as a validated clinical risk score or medical diagnosis. Focus on constructive preventive care, lifestyle observations, modifiable risk factors, and age/context-appropriate routine screenings (e.g., BP, lipid profile, HbA1c, vision/dental, cancer screenings where applicable)."
          ].join("\n")
        }
      ];
      const result = await runMedicalStructuredAi(
        ai,
        parts,
        {
          type: Type3.OBJECT,
          properties: {
            overallSummary: { type: Type3.STRING },
            lifestyleObservations: { type: Type3.ARRAY, items: { type: Type3.STRING } },
            potentialRiskFactors: { type: Type3.ARRAY, items: { type: Type3.STRING } },
            sleepAndActivityNotes: { type: Type3.ARRAY, items: { type: Type3.STRING } },
            preventiveSuggestions: { type: Type3.ARRAY, items: { type: Type3.STRING } },
            routineScreenings: { type: Type3.ARRAY, items: { type: Type3.STRING } },
            nonClinicalDisclaimer: { type: Type3.STRING }
          },
          required: [
            "overallSummary",
            "lifestyleObservations",
            "potentialRiskFactors",
            "sleepAndActivityNotes",
            "preventiveSuggestions",
            "routineScreenings",
            "nonClinicalDisclaimer"
          ]
        },
        "",
        String(clientTimeZone || "")
      );
      res.json({
        bmi,
        bmiCategory,
        ...result
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });
  router.post(
    "/medical/medication",
    upload.single("prescription"),
    async (req, res) => {
      const file = req.file;
      try {
        const { ai } = getAiClients();
        const medicationName = String(req.body?.medicationName || "").trim();
        const currentMedications = String(req.body?.currentMedications || "").trim();
        const allergies = String(req.body?.allergies || "").trim();
        const clientTimeZone = String(req.body?.clientTimeZone || "").trim();
        if (!medicationName && !file) {
          res.status(400).json({
            error: "Enter a medicine name or upload a prescription image/PDF."
          });
          return;
        }
        const parts = [];
        if (file) {
          if (!ALLOWED_MEDICAL_DOC_MIMES.has(file.mimetype)) {
            res.status(400).json({
              error: "Prescription must be PDF, JPG, JPEG, PNG, or WEBP."
            });
            return;
          }
          if (file.size > MAX_MEDICAL_FILE_BYTES) {
            res.status(400).json({ error: "File exceeds 20MB limit." });
            return;
          }
          const buf = await fs7.promises.readFile(file.path);
          parts.push({
            inlineData: { data: buf.toString("base64"), mimeType: file.mimetype }
          });
        }
        parts.push({
          text: [
            medicationName ? `Provide reliable general medication reference information for: "${medicationName}".` : "Read the uploaded prescription carefully and provide reliable general medication information for the clearly identifiable medicine(s).",
            currentMedications ? `User's Other Current Medications: ${currentMedications}` : "",
            allergies ? `User's Known Allergies: ${allergies}` : "",
            "STRICT RULES:",
            "- Never recommend starting, stopping, or changing dosages.",
            "- Clearly distinguish general drug reference information from personalized medical advice.",
            "- If handwriting on a prescription is unclear, explicitly say so rather than guessing a medication name."
          ].filter(Boolean).join("\n")
        });
        const result = await runMedicalStructuredAi(
          ai,
          parts,
          {
            type: Type3.OBJECT,
            properties: {
              medicationName: { type: Type3.STRING },
              genericName: { type: Type3.STRING },
              drugCategory: { type: Type3.STRING },
              commonUses: { type: Type3.ARRAY, items: { type: Type3.STRING } },
              commonSideEffects: { type: Type3.ARRAY, items: { type: Type3.STRING } },
              importantPrecautions: {
                type: Type3.ARRAY,
                items: { type: Type3.STRING }
              },
              knownInteractions: { type: Type3.ARRAY, items: { type: Type3.STRING } },
              storageInstructions: { type: Type3.STRING },
              questionsForPharmacistOrDoctor: {
                type: Type3.ARRAY,
                items: { type: Type3.STRING }
              },
              generalInfoNotice: { type: Type3.STRING }
            },
            required: [
              "medicationName",
              "genericName",
              "drugCategory",
              "commonUses",
              "commonSideEffects",
              "importantPrecautions",
              "knownInteractions",
              "storageInstructions",
              "questionsForPharmacistOrDoctor",
              "generalInfoNotice"
            ]
          },
          "",
          clientTimeZone
        );
        res.json(result);
      } catch (err) {
        const formatted = formatApiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      } finally {
        if (file) await cleanupFile(file.path);
      }
    }
  );
  router.post("/medical/consultation-prep", async (req, res) => {
    try {
      const { ai } = getAiClients();
      const {
        specialty = "General Physician",
        appointmentReason = "",
        symptoms = "",
        timelineNotes = "",
        profileSummary = "",
        recentAssessments = [],
        authorizedRecords = [],
        clientTimeZone = ""
      } = req.body ?? {};
      if (!appointmentReason && !symptoms && (!Array.isArray(recentAssessments) || recentAssessments.length === 0) && (!Array.isArray(authorizedRecords) || authorizedRecords.length === 0)) {
        res.status(400).json({
          error: "Enter your visit reason or symptoms (or select saved assessments/records) to prepare a consultation guide."
        });
        return;
      }
      const parts = [
        {
          text: [
            `Create a concise, well-organized Doctor Consultation Preparation Summary for a visit with: ${String(specialty)}.`,
            appointmentReason ? `Visit Reason: ${String(appointmentReason)}` : "",
            symptoms ? `Current Symptoms: ${String(symptoms)}` : "",
            timelineNotes ? `Chronological Notes: ${String(timelineNotes)}` : "",
            profileSummary ? `Patient Profile:
${String(profileSummary)}` : "",
            Array.isArray(recentAssessments) && recentAssessments.length > 0 ? `Recent AI Assessments:
${recentAssessments.slice(0, 5).map((a) => `- ${a.title}: ${String(a.summary || "").slice(0, 400)}`).join("\n")}` : "",
            Array.isArray(authorizedRecords) && authorizedRecords.length > 0 ? `Relevant Uploaded Reports:
${authorizedRecords.slice(0, 5).map((r) => `- ${r.title} (${r.recordDate}): ${String(r.summary || "").slice(0, 400)}`).join("\n")}` : "",
            "Organize clearly so the patient can hand or read this summary to their doctor during a short appointment."
          ].filter(Boolean).join("\n")
        }
      ];
      const result = await runMedicalStructuredAi(
        ai,
        parts,
        {
          type: Type3.OBJECT,
          properties: {
            title: { type: Type3.STRING },
            symptomSummary: { type: Type3.STRING },
            chronologicalTimeline: { type: Type3.ARRAY, items: { type: Type3.STRING } },
            medicalHistoryOverview: { type: Type3.STRING },
            reportHighlights: { type: Type3.ARRAY, items: { type: Type3.STRING } },
            questionsForDoctor: { type: Type3.ARRAY, items: { type: Type3.STRING } },
            itemsToBring: { type: Type3.ARRAY, items: { type: Type3.STRING } },
            redFlagsToMentionImmediately: {
              type: Type3.ARRAY,
              items: { type: Type3.STRING }
            }
          },
          required: [
            "title",
            "symptomSummary",
            "chronologicalTimeline",
            "medicalHistoryOverview",
            "reportHighlights",
            "questionsForDoctor",
            "itemsToBring",
            "redFlagsToMentionImmediately"
          ]
        },
        "",
        String(clientTimeZone || "")
      );
      res.json(result);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });
  router.post("/live/voice-turn", async (req, res) => {
    try {
      const { ai, v1betaAi } = getAiClients();
      const {
        audioBase64 = "",
        mimeType = "audio/wav",
        text: text2 = "",
        videoBase64 = "",
        videoMimeType = "image/jpeg",
        history = [],
        voiceName = "Kore",
        systemInstruction = "",
        enableTools = true,
        clientTimeZone = ""
      } = req.body ?? {};
      const trimmedText = String(text2 || "").trim();
      const hasAudio = typeof audioBase64 === "string" && audioBase64.trim().length > 20;
      const hasVideo = typeof videoBase64 === "string" && videoBase64.trim().length > 20;
      if (!trimmedText && !hasAudio) {
        res.status(400).json({ error: "Provide spoken audio or a text message." });
        return;
      }
      const safeVoice = ALLOWED_VOICES.has(String(voiceName)) ? String(voiceName) : "Kore";
      const dateTimeCtx = buildCurrentDateTimeContext(clientTimeZone);
      const recentHistory = Array.isArray(history) ? history.slice(-10).map(
        (h) => `${h.role === "assistant" || h.role === "model" ? "Metis" : "User"}: ${String(h.text || "").slice(0, 400)}`
      ).join("\n") : "";
      const parts = [];
      if (hasAudio) {
        parts.push({
          inlineData: {
            data: String(audioBase64).trim(),
            mimeType: String(mimeType || "audio/wav")
          }
        });
      }
      if (hasVideo) {
        parts.push({
          inlineData: {
            data: String(videoBase64).trim(),
            mimeType: String(videoMimeType || "image/jpeg")
          }
        });
      }
      const turnPrompt = [
        hasAudio ? "Listen carefully to the user's attached voice clip and transcribe what they said accurately in `userTranscript`." : `The user typed: "${trimmedText}" (put this verbatim in \`userTranscript\`).`,
        trimmedText && hasAudio ? `Additional text note from user: "${trimmedText}"` : "",
        hasVideo ? "An image frame from the user's live camera/screen is attached. Reference what is visible if relevant." : "",
        recentHistory ? `Recent conversation context:
${recentHistory}` : "",
        "Respond naturally, warmly, and concisely in spoken conversational prose suitable for text-to-speech (avoid markdown bullets, raw URLs, or code fences unless specifically requested). Put your spoken answer in `assistantText`.",
        enableTools ? "If the user explicitly asks to remember/save a personal fact, include `memoryFact` (concise note). If they ask to open/switch to a studio (chat, image, video, audio, live-translate, analyze, documents, music, medical), set `handoffStudio` and `handoffPrompt`. Otherwise leave those fields empty." : ""
      ].filter(Boolean).join("\n\n");
      parts.push({ text: turnPrompt });
      const sysInst = [
        METIS_SYSTEM_PROMPT,
        dateTimeCtx,
        String(systemInstruction || "").trim(),
        "You are operating in Metis Live Voice mode. Keep replies natural, clear, accurate, and conversational (typically 1-4 sentences unless the user asks for depth)."
      ].filter(Boolean).join("\n\n");
      const liveModels = filterFastCandidates([
        "gemini-3.5-flash-lite",
        "gemini-3.5-flash",
        "gemini-3.1-flash-lite",
        "gemini-4-hydrogen"
      ]);
      let parsed = null;
      let lastErr;
      for (const model of liveModels) {
        try {
          const resp = await ai.models.generateContent({
            model,
            contents: [{ role: "user", parts }],
            config: {
              ...buildFastConfig(model, "minimal"),
              systemInstruction: sysInst,
              responseMimeType: "application/json",
              responseSchema: {
                type: Type3.OBJECT,
                properties: {
                  userTranscript: { type: Type3.STRING },
                  assistantText: { type: Type3.STRING },
                  memoryFact: { type: Type3.STRING },
                  handoffStudio: { type: Type3.STRING },
                  handoffPrompt: { type: Type3.STRING }
                },
                required: ["userTranscript", "assistantText"]
              }
            }
          });
          const raw = (resp.text || "{}").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
          parsed = JSON.parse(raw);
          break;
        } catch (err) {
          lastErr = err;
          recordModelFailure(model, err);
        }
      }
      if (!parsed || !parsed.assistantText) {
        throw lastErr instanceof Error ? lastErr : new Error("Unable to process live voice turn.");
      }
      const userTranscript = String(parsed.userTranscript || trimmedText || "(Voice input)").trim();
      const assistantText = String(parsed.assistantText).trim();
      const toolEvents = [];
      if (enableTools && parsed.memoryFact && parsed.memoryFact.trim()) {
        toolEvents.push({
          name: "save_memory",
          args: { fact: parsed.memoryFact.trim() },
          result: { saved: true, fact: parsed.memoryFact.trim() }
        });
      }
      const validStudios = /* @__PURE__ */ new Set([
        "chat",
        "image",
        "video",
        "audio",
        "live-translate",
        "analyze",
        "documents",
        "music",
        "medical"
      ]);
      if (enableTools && parsed.handoffStudio && validStudios.has(parsed.handoffStudio.trim())) {
        const target = parsed.handoffStudio.trim();
        const promptArg = String(parsed.handoffPrompt || "").trim();
        toolEvents.push({
          name: "handoff_to_studio",
          args: { studio: target, prompt: promptArg },
          result: { queued: true, studio: target, prompt: promptArg }
        });
      }
      const replyAudioBase64 = await synthesizeFastTtsClip(
        v1betaAi,
        assistantText,
        safeVoice,
        "Natural, warm, clear conversational assistant voice",
        false
      ).catch(() => "");
      res.json({
        userTranscript,
        assistantText,
        audioBase64: replyAudioBase64,
        mimeType: "audio/wav",
        toolEvents
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });
  router.post("/live/voice-turn-stream", async (req, res) => {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();
    const sendEvent = (payload) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}

`);
      }
    };
    try {
      const { ai, v1betaAi } = getAiClients();
      const {
        audioBase64 = "",
        mimeType = "audio/wav",
        text: text2 = "",
        videoBase64 = "",
        videoMimeType = "image/jpeg",
        history = [],
        voiceName = "Kore",
        systemInstruction = "",
        enableTools = true,
        clientTimeZone = ""
      } = req.body ?? {};
      const trimmedText = String(text2 || "").trim();
      const hasAudio = typeof audioBase64 === "string" && audioBase64.trim().length > 20;
      const hasVideo = typeof videoBase64 === "string" && videoBase64.trim().length > 20;
      if (!trimmedText && !hasAudio) {
        sendEvent({ type: "error", message: "Provide spoken audio or a text message." });
        res.end();
        return;
      }
      const safeVoice = ALLOWED_VOICES.has(String(voiceName)) ? String(voiceName) : "Kore";
      if (!hasAudio && trimmedText) {
        sendEvent({ type: "transcript", text: trimmedText });
      }
      const dateTimeCtx = buildCurrentDateTimeContext(clientTimeZone);
      const recentHistory = Array.isArray(history) ? history.slice(-8).map(
        (h) => `${h.role === "assistant" || h.role === "model" ? "Metis" : "User"}: ${String(h.text || "").slice(0, 320)}`
      ).join("\n") : "";
      const parts = [];
      if (hasAudio) {
        parts.push({
          inlineData: {
            data: String(audioBase64).trim(),
            mimeType: String(mimeType || "audio/wav")
          }
        });
      }
      if (hasVideo) {
        parts.push({
          inlineData: {
            data: String(videoBase64).trim(),
            mimeType: String(videoMimeType || "image/jpeg")
          }
        });
      }
      const formatInstructions = hasAudio ? [
        "Output format (strict, no markdown fences):",
        "Line 1: USER: <accurate verbatim transcript of the user's audio>",
        "Line 2: REPLY: <concise, natural 1-3 sentence spoken answer suitable for TTS \u2014 no markdown bullets or raw URLs>",
        enableTools ? "Optional trailing lines only if explicitly requested: MEMORY: <concise fact> or HANDOFF: <chat|image|video|audio|live-translate|analyze|documents|music|medical>|<prompt>" : ""
      ].filter(Boolean).join("\n") : [
        `User message: "${trimmedText}"`,
        "Reply directly with a concise, natural 1-3 sentence spoken answer suitable for TTS (no markdown bullets or raw URLs).",
        enableTools ? "Only if the user explicitly asks to remember a fact or open a studio, add a final line: MEMORY: <fact> or HANDOFF: <studio>|<prompt>." : ""
      ].filter(Boolean).join("\n");
      const turnPrompt = [
        hasVideo ? "An image frame from the user's live camera/screen is attached." : "",
        recentHistory ? `Recent conversation:
${recentHistory}` : "",
        trimmedText && hasAudio ? `User note: "${trimmedText}"` : "",
        formatInstructions
      ].filter(Boolean).join("\n\n");
      parts.push({ text: turnPrompt });
      const sysInst = [
        METIS_SYSTEM_PROMPT,
        dateTimeCtx,
        String(systemInstruction || "").trim(),
        "You are operating in Metis Live Voice mode. Respond immediately, warmly, and concisely in plain spoken prose."
      ].filter(Boolean).join("\n\n");
      const liveModels = filterFastCandidates([
        "gemini-3.5-flash-lite",
        "gemini-3.5-flash",
        "gemini-3.1-flash-lite",
        "gemini-4-hydrogen"
      ]);
      let userTranscript = trimmedText;
      let assistantText = "";
      const toolEvents = [];
      const validStudios = /* @__PURE__ */ new Set([
        "chat",
        "image",
        "video",
        "audio",
        "live-translate",
        "analyze",
        "documents",
        "music",
        "medical"
      ]);
      let ttsChain = Promise.resolve();
      let ttsSentenceBuffer = "";
      const enqueueTtsSentence = (sentence) => {
        const clean = sentence.replace(/\s+/g, " ").trim();
        if (clean.length < 2) return;
        ttsChain = ttsChain.then(async () => {
          const audioBase642 = await synthesizeFastTtsClip(
            v1betaAi,
            clean,
            safeVoice,
            "Natural, warm, clear conversational assistant voice",
            false
          ).catch(() => "");
          if (audioBase642) {
            sendEvent({
              type: "audio",
              audioBase64: audioBase642,
              mimeType: "audio/wav"
            });
          }
        });
      };
      const pushReplyText = (delta) => {
        if (!delta) return;
        assistantText += delta;
        sendEvent({ type: "text_delta", text: delta });
        ttsSentenceBuffer += delta;
        while (true) {
          const match = ttsSentenceBuffer.match(/^([\s\S]{90,}?[.!?।\n])(?:\s+|$)/);
          if (match) {
            enqueueTtsSentence(match[1]);
            ttsSentenceBuffer = ttsSentenceBuffer.slice(match[0].length);
          } else if (ttsSentenceBuffer.length >= 260) {
            const cutIdx = ttsSentenceBuffer.lastIndexOf(" ", 240);
            const idx = cutIdx > 80 ? cutIdx : 240;
            enqueueTtsSentence(ttsSentenceBuffer.slice(0, idx));
            ttsSentenceBuffer = ttsSentenceBuffer.slice(idx).trimStart();
          } else {
            break;
          }
        }
      };
      const handleControlLine = (line) => {
        const trimmed = line.trim();
        if (/^MEMORY:\s*/i.test(trimmed)) {
          const fact = trimmed.replace(/^MEMORY:\s*/i, "").trim();
          if (enableTools && fact) {
            toolEvents.push({
              name: "save_memory",
              args: { fact },
              result: { saved: true, fact }
            });
          }
          return true;
        }
        if (/^HANDOFF:\s*/i.test(trimmed)) {
          const rest = trimmed.replace(/^HANDOFF:\s*/i, "");
          const [rawStudio = "", ...promptParts] = rest.split("|");
          const target = rawStudio.trim();
          const promptArg = promptParts.join("|").trim();
          if (enableTools && validStudios.has(target)) {
            toolEvents.push({
              name: "handoff_to_studio",
              args: { studio: target, prompt: promptArg },
              result: { queued: true, studio: target, prompt: promptArg }
            });
          }
          return true;
        }
        return false;
      };
      let succeeded = false;
      let lastErr;
      for (const model of liveModels) {
        let yieldedAny = false;
        let phase = hasAudio ? "user_line" : "reply_body";
        let rawBuffer = "";
        let tailHold = "";
        try {
          const stream = await ai.models.generateContentStream({
            model,
            contents: [{ role: "user", parts }],
            config: {
              ...buildFastConfig(model, "minimal"),
              systemInstruction: sysInst
            }
          });
          for await (const chunk of stream) {
            const chunkText = chunk.text || "";
            if (!chunkText) continue;
            yieldedAny = true;
            if (phase === "user_line") {
              rawBuffer += chunkText;
              const nlIdx = rawBuffer.indexOf("\n");
              if (nlIdx >= 0) {
                const line1 = rawBuffer.slice(0, nlIdx).trim();
                if (/^USER:\s*/i.test(line1)) {
                  userTranscript = line1.replace(/^USER:\s*/i, "").trim() || "(Voice input)";
                  sendEvent({ type: "transcript", text: userTranscript });
                  rawBuffer = rawBuffer.slice(nlIdx + 1);
                  phase = "reply_prefix";
                } else {
                  userTranscript = trimmedText || "(Voice input)";
                  sendEvent({ type: "transcript", text: userTranscript });
                  phase = "reply_body";
                  tailHold = rawBuffer;
                  rawBuffer = "";
                }
              } else if (rawBuffer.length > 16 && !/^u?s?e?r?:?/i.test(rawBuffer.slice(0, 5))) {
                userTranscript = trimmedText || "(Voice input)";
                sendEvent({ type: "transcript", text: userTranscript });
                phase = "reply_body";
                tailHold = rawBuffer;
                rawBuffer = "";
              }
            }
            if (phase === "reply_prefix") {
              const trimmedLeading = rawBuffer.replace(/^\s+/, "");
              if (trimmedLeading.length >= 6 || trimmedLeading.includes("\n")) {
                if (/^REPLY:\s*/i.test(trimmedLeading)) {
                  tailHold = trimmedLeading.replace(/^REPLY:\s*/i, "");
                } else {
                  tailHold = trimmedLeading;
                }
                rawBuffer = "";
                phase = "reply_body";
              } else {
                continue;
              }
            } else if (phase === "reply_body") {
              tailHold += chunkText;
            }
            if (phase === "reply_body" && tailHold) {
              let safetyIdx = tailHold.lastIndexOf("\n");
              if (safetyIdx >= 0) {
                const completePart = tailHold.slice(0, safetyIdx + 1);
                const lines = completePart.split("\n");
                for (let i = 0; i < lines.length - 1; i += 1) {
                  const l = lines[i];
                  if (!handleControlLine(l)) {
                    pushReplyText(`${l}
`);
                  }
                }
                tailHold = tailHold.slice(safetyIdx + 1);
              }
              if (tailHold.length > 10 && !/^(?:MEMORY:|HANDOFF:)/i.test(tailHold.trimStart().slice(0, 9))) {
                pushReplyText(tailHold);
                tailHold = "";
              }
            }
          }
          if (phase === "user_line" && rawBuffer.trim()) {
            const cleaned = rawBuffer.replace(/^USER:\s*/i, "").trim();
            userTranscript = cleaned || trimmedText || "(Voice input)";
            sendEvent({ type: "transcript", text: userTranscript });
          } else if (phase === "reply_prefix" && rawBuffer.trim()) {
            pushReplyText(rawBuffer.replace(/^REPLY:\s*/i, "").trim());
          } else if (tailHold) {
            for (const l of tailHold.split("\n")) {
              if (!handleControlLine(l)) {
                pushReplyText(l);
              }
            }
          }
          if (!yieldedAny || !assistantText.trim()) {
            throw new Error("Model returned an empty response.");
          }
          succeeded = true;
          break;
        } catch (err) {
          lastErr = err;
          recordModelFailure(model, err);
          if (!yieldedAny && isFailoverError(err)) {
            continue;
          }
          if (!succeeded) throw err;
        }
      }
      if (!succeeded) {
        throw lastErr instanceof Error ? lastErr : new Error("Unable to process live voice turn.");
      }
      if (ttsSentenceBuffer.trim()) {
        enqueueTtsSentence(ttsSentenceBuffer.trim());
        ttsSentenceBuffer = "";
      }
      if (toolEvents.length > 0) {
        sendEvent({ type: "tools", toolEvents });
      }
      await ttsChain;
      sendEvent({
        type: "done",
        userTranscript: userTranscript || trimmedText || "(Voice input)",
        assistantText: assistantText.trim()
      });
      if (!res.writableEnded) res.end();
    } catch (err) {
      const formatted = formatApiError(err);
      sendEvent({ type: "error", message: formatted.message });
      if (!res.writableEnded) res.end();
    }
  });
  router.post("/live/translate-turn", async (req, res) => {
    try {
      const { ai, v1betaAi } = getAiClients();
      const {
        audioBase64 = "",
        mimeType = "audio/wav",
        text: text2 = "",
        targetLanguageCode = "es-ES",
        targetLanguageLabel = "",
        echoTargetLanguage = false,
        voiceName = "Kore",
        glossary = ""
      } = req.body ?? {};
      const trimmedText = String(text2 || "").trim();
      const hasAudio = typeof audioBase64 === "string" && audioBase64.trim().length > 20;
      if (!trimmedText && !hasAudio) {
        res.status(400).json({ error: "Provide spoken audio or text to translate." });
        return;
      }
      const safeVoice = ALLOWED_VOICES.has(String(voiceName)) ? String(voiceName) : "Kore";
      const targetDesc = String(targetLanguageLabel || targetLanguageCode || "Spanish").trim();
      const parts = [];
      if (hasAudio) {
        parts.push({
          inlineData: {
            data: String(audioBase64).trim(),
            mimeType: String(mimeType || "audio/wav")
          }
        });
      }
      parts.push({
        text: [
          `Act as a real-time simultaneous interpreter translating into ${targetDesc} (${String(targetLanguageCode)}).`,
          hasAudio ? "1. Accurately transcribe the speaker's original utterance in `sourceTranscript` (in its original language) and identify its language in `detectedLanguage`." : `1. The source text is: "${trimmedText}". Put it in \`sourceTranscript\` and identify its language in \`detectedLanguage\`.`,
          echoTargetLanguage ? `2. Translate accurately into natural, fluent spoken ${targetDesc}. If the input is already in ${targetDesc}, repeat it cleanly.` : `2. Translate accurately into natural, fluent spoken ${targetDesc}.`,
          glossary && String(glossary).trim() ? `Preferred domain glossary / terminology:
${String(glossary).trim()}` : "",
          "Output ONLY JSON matching the schema. Do not add commentary inside `translatedText`."
        ].filter(Boolean).join("\n\n")
      });
      const runTranslate = async () => {
        const translateModels = filterFastCandidates([
          "gemini-3.5-flash-lite",
          "gemini-3.5-flash",
          "gemini-3.1-flash-lite",
          "gemini-4-hydrogen"
        ]);
        let parsed = null;
        let lastErr;
        for (const model of translateModels) {
          try {
            const resp = await ai.models.generateContent({
              model,
              contents: [{ role: "user", parts }],
              config: {
                ...buildFastConfig(model, "minimal"),
                responseMimeType: "application/json",
                responseSchema: {
                  type: Type3.OBJECT,
                  properties: {
                    sourceTranscript: { type: Type3.STRING },
                    translatedText: { type: Type3.STRING },
                    detectedLanguage: { type: Type3.STRING }
                  },
                  required: ["sourceTranscript", "translatedText"]
                }
              }
            });
            const raw = (resp.text || "{}").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
            parsed = JSON.parse(raw);
            break;
          } catch (err) {
            lastErr = err;
            recordModelFailure(model, err);
          }
        }
        if (!parsed || !parsed.translatedText) {
          throw lastErr instanceof Error ? lastErr : new Error("Translation failed.");
        }
        return {
          sourceTranscript: String(parsed.sourceTranscript || trimmedText).trim(),
          translatedText: String(parsed.translatedText).trim(),
          detectedLanguage: String(parsed.detectedLanguage || "").trim()
        };
      };
      const { sourceTranscript, translatedText, detectedLanguage } = await runTranslate();
      const replyAudioBase64 = await synthesizeFastTtsClip(
        v1betaAi,
        translatedText,
        safeVoice,
        `Clear, natural native speaker pronouncing ${targetDesc} fluently`,
        false
      ).catch(() => "");
      res.json({
        sourceTranscript,
        translatedText,
        detectedLanguage,
        audioBase64: replyAudioBase64,
        mimeType: "audio/wav"
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });
  router.post("/live/translate-turn-stream", async (req, res) => {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();
    const sendEvent = (payload) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}

`);
      }
    };
    try {
      const { ai, v1betaAi } = getAiClients();
      const {
        audioBase64 = "",
        mimeType = "audio/wav",
        text: text2 = "",
        targetLanguageCode = "es-ES",
        targetLanguageLabel = "",
        echoTargetLanguage = false,
        voiceName = "Kore",
        glossary = ""
      } = req.body ?? {};
      const trimmedText = String(text2 || "").trim();
      const hasAudio = typeof audioBase64 === "string" && audioBase64.trim().length > 20;
      if (!trimmedText && !hasAudio) {
        sendEvent({
          type: "error",
          message: "Provide spoken audio or text to translate."
        });
        res.end();
        return;
      }
      const safeVoice = ALLOWED_VOICES.has(String(voiceName)) ? String(voiceName) : "Kore";
      const targetDesc = String(
        targetLanguageLabel || targetLanguageCode || "Spanish"
      ).trim();
      const parts = [];
      if (hasAudio) {
        parts.push({
          inlineData: {
            data: String(audioBase64).trim(),
            mimeType: String(mimeType || "audio/wav")
          }
        });
      }
      parts.push({
        text: [
          `Act as a real-time simultaneous interpreter translating into ${targetDesc} (${String(targetLanguageCode)}).`,
          hasAudio ? "1. Transcribe the speaker's utterance in `sourceTranscript` and identify `detectedLanguage`." : `1. Source text: "${trimmedText}". Put it in \`sourceTranscript\` and identify \`detectedLanguage\`.`,
          echoTargetLanguage ? `2. Translate into natural, fluent spoken ${targetDesc}. If already in ${targetDesc}, repeat cleanly.` : `2. Translate into natural, fluent spoken ${targetDesc}.`,
          glossary && String(glossary).trim() ? `Glossary:
${String(glossary).trim()}` : "",
          "Output ONLY JSON matching the schema."
        ].filter(Boolean).join("\n")
      });
      const translateModels = filterFastCandidates([
        "gemini-3.5-flash-lite",
        "gemini-3.5-flash",
        "gemini-3.1-flash-lite",
        "gemini-4-hydrogen"
      ]);
      let parsed = null;
      let lastErr;
      for (const model of translateModels) {
        try {
          const resp = await ai.models.generateContent({
            model,
            contents: [{ role: "user", parts }],
            config: {
              ...buildFastConfig(model, "minimal"),
              responseMimeType: "application/json",
              responseSchema: {
                type: Type3.OBJECT,
                properties: {
                  sourceTranscript: { type: Type3.STRING },
                  translatedText: { type: Type3.STRING },
                  detectedLanguage: { type: Type3.STRING }
                },
                required: ["sourceTranscript", "translatedText"]
              }
            }
          });
          const raw = (resp.text || "{}").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
          parsed = JSON.parse(raw);
          break;
        } catch (err) {
          lastErr = err;
          recordModelFailure(model, err);
        }
      }
      if (!parsed || !parsed.translatedText) {
        throw lastErr instanceof Error ? lastErr : new Error("Translation failed.");
      }
      const sourceTranscript = String(
        parsed.sourceTranscript || trimmedText
      ).trim();
      const translatedText = String(parsed.translatedText).trim();
      const detectedLanguage = String(parsed.detectedLanguage || "").trim();
      sendEvent({
        type: "translation",
        sourceTranscript,
        translatedText,
        detectedLanguage
      });
      const audioBase64Reply = await synthesizeFastTtsClip(
        v1betaAi,
        translatedText,
        safeVoice,
        `Clear, natural native speaker pronouncing ${targetDesc} fluently`,
        false
      ).catch(() => "");
      if (audioBase64Reply) {
        sendEvent({
          type: "audio",
          audioBase64: audioBase64Reply,
          mimeType: "audio/wav"
        });
      }
      sendEvent({ type: "done" });
      if (!res.writableEnded) res.end();
    } catch (err) {
      const formatted = formatApiError(err);
      sendEvent({ type: "error", message: formatted.message });
      if (!res.writableEnded) res.end();
    }
  });
  router.use((_req, res) => {
    res.status(404).json({ error: "API route not found." });
  });
  return router;
}
var apiApp = express5();
apiApp.use((req, _res, next) => {
  try {
    const parsed = new URL(req.url || "/", "http://localhost");
    const rewrittenPath = parsed.searchParams.get("__metis_path");
    if (rewrittenPath !== null) {
      parsed.searchParams.delete("__metis_path");
      const cleanPath = rewrittenPath.replace(/^\/+/, "");
      const qs = parsed.searchParams.toString();
      req.url = cleanPath ? `/api/${cleanPath}${qs ? `?${qs}` : ""}` : `/api${qs ? `?${qs}` : ""}`;
    } else if (parsed.pathname === "/api/index" || parsed.pathname === "/api/index.mjs" || parsed.pathname === "/api/index.js") {
      const origHeader = req.headers["x-vercel-original-path"] || req.headers["x-invoke-path"] || req.headers["x-matched-path"] || "";
      const qs = parsed.searchParams.toString();
      if (origHeader && origHeader !== "/api/index" && origHeader !== "/api/index.mjs" && origHeader !== "/api/index.js" && origHeader.startsWith("/api/")) {
        req.url = `${origHeader}${qs ? `?${qs}` : ""}`;
      } else {
        req.url = `/api${qs ? `?${qs}` : ""}`;
      }
    }
  } catch {
  }
  next();
});
apiApp.use(express5.json({ limit: "60mb" }));
apiApp.use(express5.urlencoded({ extended: true, limit: "60mb" }));
apiApp.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && (/^https?:\/\/localhost(:\d+)?$/i.test(origin) || /^capacitor:\/\/localhost$/i.test(origin) || /^https?:\/\/127\.0\.0\.1(:\d+)?$/i.test(origin) || /^https:\/\/[a-z0-9-]+\.run\.app$/i.test(origin) || /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin) || process.env.ALLOWED_ORIGIN && origin === process.env.ALLOWED_ORIGIN)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader(
      "Access-Control-Allow-Methods",
      "GET,POST,PUT,PATCH,DELETE,HEAD,OPTIONS"
    );
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, X-Requested-With"
    );
    res.setHeader(
      "Access-Control-Expose-Headers",
      "Content-Disposition, Content-Length, Content-Type, X-Metis-Validated, X-Metis-Sha256"
    );
  }
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  next();
});
var accountRouter = buildAccountRouter();
var documentRouter = buildDocumentRouter();
var musicRouter = buildMusicRouter();
var resumeRouter = buildResumeRouter();
var sharedRouter = buildApiRouter();
apiApp.use("/api/documents", documentRouter);
apiApp.use("/documents", documentRouter);
apiApp.use("/api/music", musicRouter);
apiApp.use("/music", musicRouter);
apiApp.use("/api/resume", resumeRouter);
apiApp.use("/resume", resumeRouter);
apiApp.use("/api", accountRouter);
apiApp.use("/", accountRouter);
apiApp.use("/api", sharedRouter);
apiApp.use("/", sharedRouter);
var vercelApp_default = apiApp;
export {
  METIS_FOUNDER_IDENTITY_PROMPT,
  buildApiRouter,
  vercelApp_default as default
};
