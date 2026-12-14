import crypto from "crypto";
import { and, desc, eq, ne, or } from "drizzle-orm";
import { db, isSqlConfigured } from "./index.ts";
import {
  localCompleteAccountSetup,
  localCreateOrResumeOtpSignupUser,
  localDeleteEmailOtp,
  localDeleteUserChat,
  localDeleteUserMemory,
  localDeleteWorkspaceItem,
  localFindUserByEmail,
  localFindUserByIdentifier,
  localGetEmailOtp,
  localGetOrCreateUser,
  localGetUserByUid,
  localGetUserChats,
  localGetUserMemories,
  localIncrementOtpAttempts,
  localIsUsernameAvailable,
  localListWorkspaceItems,
  localMarkOtpLoginSuccess,
  localSaveEmailOtp,
  localSyncUserMemories,
  localUpdateUserProfileByUid,
  localUpsertUserChat,
  localUpsertWorkspaceItem,
  localVerifyUserCredentials,
} from "./localAuthStore.ts";
import {
  chatMessages,
  chatSessions,
  emailOtpCodes,
  userMemories,
  users,
  userWorkspaceItems,
} from "./schema.ts";

export interface PublicUserProfile {
  id: number;
  uid: string;
  email: string;
  username: string;
  displayName: string;
  authProvider: string;
  emailVerified: boolean;
  onboardingComplete: boolean;
  hasPassword: boolean;
  roleTitle: string;
  bio: string;
  preferredTheme: string;
  preferredModel: string;
  createdAt: string;
}

const USERNAME_RE = /^[a-z0-9_]{3,30}$/;
const RESERVED_USERNAMES = new Set([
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
  "undefined",
]);

export function normalizeUsername(raw: string): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/^@+/, "");
}

export function validateUsernameFormat(raw: string): {
  valid: boolean;
  normalized: string;
  reason?: string;
} {
  const normalized = normalizeUsername(raw);
  if (normalized.length < 3 || normalized.length > 30) {
    return {
      valid: false,
      normalized,
      reason: "Username must be 3 to 30 characters long.",
    };
  }
  if (!USERNAME_RE.test(normalized)) {
    return {
      valid: false,
      normalized,
      reason: "Use only lowercase letters, numbers, and underscores.",
    };
  }
  if (RESERVED_USERNAMES.has(normalized)) {
    return {
      valid: false,
      normalized,
      reason: "This username is reserved. Please choose another.",
    };
  }
  return { valid: true, normalized };
}

export interface SqlChatMessageInput {
  id: string;
  role: "user" | "model";
  text: string;
  createdAt: number;
  model?: string;
  sources?: Array<{ title: string; uri: string }>;
  attachments?: Array<{ id: string; name: string; mimeType: string; size: number }>;
}

export interface SqlChatSessionInput {
  id: string;
  title: string;
  updatedAt: number;
  model: string;
  thinkingLevel: string;
  useSearch: boolean;
  useUrlContext: boolean;
  systemInstruction: string;
  messages: SqlChatMessageInput[];
}

export interface SqlMemoryInput {
  id: string;
  category: string;
  content: string;
  source: string;
  reinforcements: number;
  createdAt: number;
  updatedAt: number;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, expectedHex] = storedHash.split(":");
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function toPublicProfile(row: typeof users.$inferSelect): PublicUserProfile {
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
    createdAt: row.createdAt ? row.createdAt.toISOString() : new Date().toISOString(),
  };
}

function useLocalAccountStore(): boolean {
  return !isSqlConfigured() && !process.env.VERCEL;
}

function assertSqlReady(): void {
  if (!isSqlConfigured()) {
    throw new Error(
      "SQL database credentials are not configured on this deployment."
    );
  }
}

function buildUsernameCandidates(seed: string): string[] {
  const baseSlug = String(seed || "user")
    .trim()
    .toLowerCase()
    .replace(/@.*$/, "")
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 18);

  const safeBase =
    baseSlug.length >= 3 && !RESERVED_USERNAMES.has(baseSlug)
      ? baseSlug
      : `user_${baseSlug || "metis"}`.slice(0, 18);

  const candidates: string[] = [];
  for (let attempt = 0; attempt < 12; attempt++) {
    const suffix =
      attempt === 0
        ? String(crypto.randomInt(100, 9999))
        : crypto.randomBytes(3).toString("hex");
    candidates.push(`${safeBase}_${suffix}`.slice(0, 30));
  }
  candidates.push(`metis_${crypto.randomBytes(5).toString("hex")}`);
  return candidates;
}

function pickUniqueUsernameSync(seed: string, taken: Set<string>): string {
  const candidates = buildUsernameCandidates(seed);
  return candidates.find((c) => !taken.has(c)) ?? candidates[candidates.length - 1];
}

export async function generateUniqueUsername(seed: string): Promise<string> {
  assertSqlReady();
  const candidates = buildUsernameCandidates(seed);
  for (let i = 0; i < candidates.length - 1; i++) {
    const candidate = candidates[i];
    const taken = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, candidate))
      .limit(1);
    if (taken.length === 0) return candidate;
  }
  return candidates[candidates.length - 1];
}

export async function isUsernameAvailable(
  rawUsername: string,
  excludeUid?: string
): Promise<{ available: boolean; normalized: string; reason?: string }> {
  const check = validateUsernameFormat(rawUsername);
  if (!check.valid) {
    return {
      available: false,
      normalized: check.normalized,
      reason: check.reason,
    };
  }
  if (useLocalAccountStore()) {
    const ok = localIsUsernameAvailable(check.normalized, excludeUid);
    return ok
      ? { available: true, normalized: check.normalized }
      : {
          available: false,
          normalized: check.normalized,
          reason: "That username is already taken.",
        };
  }
  assertSqlReady();
  const condition = excludeUid
    ? and(eq(users.username, check.normalized), ne(users.uid, excludeUid))
    : eq(users.username, check.normalized);

  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(condition)
    .limit(1);

  if (rows.length > 0) {
    return {
      available: false,
      normalized: check.normalized,
      reason: "That username is already taken.",
    };
  }
  return { available: true, normalized: check.normalized };
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName = "",
  authProvider = "google"
): Promise<PublicUserProfile> {
  if (useLocalAccountStore()) {
    return localGetOrCreateUser(uid, email, displayName, authProvider, pickUniqueUsernameSync);
  }
  assertSqlReady();
  try {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = displayName.trim().slice(0, 120);

    const existing = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    if (existing.length > 0) {
      const row = existing[0];
      const ensuredUsername =
        row.username || (await generateUniqueUsername(cleanName || cleanEmail));
      const updated = await db
        .update(users)
        .set({
          email: cleanEmail,
          username: ensuredUsername,
          emailVerified: true,
          lastLoginAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(users.id, row.id))
        .returning();
      return toPublicProfile(updated[0] || row);
    }

    const assignedUsername = await generateUniqueUsername(
      cleanName || cleanEmail
    );
    const result = await db
      .insert(users)
      .values({
        uid,
        email: cleanEmail,
        username: assignedUsername,
        displayName: cleanName || cleanEmail.split("@")[0] || "Metis User",
        authProvider,
        emailVerified: true,
        onboardingComplete: authProvider === "google",
        lastLoginAt: new Date(),
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: cleanEmail,
          emailVerified: true,
          lastLoginAt: new Date(),
          updatedAt: new Date(),
        },
      })
      .returning();

    return toPublicProfile(result[0]);
  } catch (error) {
    console.error("Database getOrCreateUser failed:", error);
    throw new Error("Unable to sync user account. Please try again later.", {
      cause: error,
    });
  }
}

export async function findUserByEmail(
  email: string
): Promise<PublicUserProfile | null> {
  if (useLocalAccountStore()) {
    return localFindUserByEmail(email);
  }
  assertSqlReady();
  const cleanEmail = email.trim().toLowerCase();
  const rows = await db
    .select()
    .from(users)
    .where(eq(users.email, cleanEmail))
    .limit(1);
  return rows[0] ? toPublicProfile(rows[0]) : null;
}

export async function findUserByIdentifier(
  identifier: string
): Promise<PublicUserProfile | null> {
  if (useLocalAccountStore()) {
    return localFindUserByIdentifier(identifier);
  }
  assertSqlReady();
  const clean = identifier.trim().toLowerCase().replace(/^@+/, "");
  if (!clean) return null;
  const rows = await db
    .select()
    .from(users)
    .where(or(eq(users.username, clean), eq(users.email, clean)))
    .limit(1);
  return rows[0] ? toPublicProfile(rows[0]) : null;
}

export async function verifyUserCredentialsByIdentifier(
  identifier: string,
  password: string
): Promise<PublicUserProfile | null> {
  if (useLocalAccountStore()) {
    return localVerifyUserCredentials(identifier, password, verifyPassword);
  }
  assertSqlReady();
  const clean = identifier.trim().toLowerCase().replace(/^@+/, "");
  if (!clean || !password) return null;
  try {
    const rows = await db
      .select()
      .from(users)
      .where(or(eq(users.username, clean), eq(users.email, clean)))
      .limit(1);
    if (rows.length === 0) return null;
    const row = rows[0];
    if (!verifyPassword(password, row.passwordHash)) {
      return null;
    }
    return toPublicProfile(row);
  } catch (error) {
    console.error("Database verifyUserCredentialsByIdentifier failed:", error);
    throw new Error("Unable to verify credentials right now.", {
      cause: error,
    });
  }
}

export async function registerEmailUser(params: {
  email: string;
  password: string;
  displayName: string;
  roleTitle?: string;
}): Promise<PublicUserProfile> {
  assertSqlReady();
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanName = params.displayName.trim().slice(0, 120) || cleanEmail.split("@")[0];
  const cleanRole = (params.roleTitle || "").trim().slice(0, 120);

  try {
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.email, cleanEmail))
      .limit(1);

    if (existing.length > 0) {
      throw new Error("EMAIL_ALREADY_EXISTS");
    }

    const uid = `email_${crypto.randomUUID()}`;
    const username = await generateUniqueUsername(cleanName || cleanEmail);
    const passwordHash = hashPassword(params.password);

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email: cleanEmail,
        username,
        displayName: cleanName,
        passwordHash,
        authProvider: "email",
        emailVerified: true,
        onboardingComplete: true,
        roleTitle: cleanRole,
        lastLoginAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    return toPublicProfile(inserted[0]);
  } catch (error) {
    if (error instanceof Error && error.message === "EMAIL_ALREADY_EXISTS") {
      throw error;
    }
    console.error("Database registerEmailUser failed:", error);
    throw new Error("Unable to create account right now. Please try again later.", {
      cause: error,
    });
  }
}

export async function authenticateEmailUser(
  email: string,
  password: string
): Promise<PublicUserProfile | null> {
  return verifyUserCredentialsByIdentifier(email, password);
}

export interface EmailOtpRecord {
  email: string;
  purpose: "signup" | "login";
  codeHash: string;
  attempts: number;
  expiresAtMs: number;
  lastSentAtMs: number;
}

export async function getEmailOtpChallenge(
  email: string
): Promise<EmailOtpRecord | null> {
  if (useLocalAccountStore()) return localGetEmailOtp(email);
  assertSqlReady();
  const cleanEmail = email.trim().toLowerCase();
  try {
    const rows = await db
      .select()
      .from(emailOtpCodes)
      .where(eq(emailOtpCodes.email, cleanEmail))
      .limit(1);
    if (rows.length === 0) return null;
    const row = rows[0];
    return {
      email: row.email,
      purpose: row.purpose === "signup" ? "signup" : "login",
      codeHash: row.codeHash,
      attempts: row.attempts,
      expiresAtMs: Number(row.expiresAtMs),
      lastSentAtMs: Number(row.lastSentAtMs),
    };
  } catch (error) {
    console.error("Database getEmailOtpChallenge failed:", error);
    throw new Error("Unable to check verification code right now.", {
      cause: error,
    });
  }
}

export async function saveEmailOtpChallenge(params: {
  email: string;
  purpose: "signup" | "login";
  codeHash: string;
  expiresAtMs: number;
  lastSentAtMs: number;
}): Promise<void> {
  if (useLocalAccountStore()) {
    localSaveEmailOtp(params);
    return;
  }
  assertSqlReady();
  const cleanEmail = params.email.trim().toLowerCase();
  try {
    await db
      .insert(emailOtpCodes)
      .values({
        email: cleanEmail,
        purpose: params.purpose,
        codeHash: params.codeHash,
        attempts: 0,
        expiresAtMs: params.expiresAtMs,
        lastSentAtMs: params.lastSentAtMs,
      })
      .onConflictDoUpdate({
        target: emailOtpCodes.email,
        set: {
          purpose: params.purpose,
          codeHash: params.codeHash,
          attempts: 0,
          expiresAtMs: params.expiresAtMs,
          lastSentAtMs: params.lastSentAtMs,
        },
      });
  } catch (error) {
    console.error("Database saveEmailOtpChallenge failed:", error);
    throw new Error("Unable to issue verification code right now.", {
      cause: error,
    });
  }
}

export async function incrementEmailOtpAttempts(
  email: string,
  nextAttempts: number
): Promise<void> {
  if (useLocalAccountStore()) {
    localIncrementOtpAttempts(email, nextAttempts);
    return;
  }
  assertSqlReady();
  const cleanEmail = email.trim().toLowerCase();
  try {
    await db
      .update(emailOtpCodes)
      .set({ attempts: nextAttempts })
      .where(eq(emailOtpCodes.email, cleanEmail));
  } catch (error) {
    console.error("Database incrementEmailOtpAttempts failed:", error);
  }
}

export async function deleteEmailOtpChallenge(email: string): Promise<void> {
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

export async function createOrResumeOtpSignupUser(params: {
  email: string;
  displayName?: string;
  roleTitle?: string;
}): Promise<PublicUserProfile> {
  if (useLocalAccountStore()) {
    return localCreateOrResumeOtpSignupUser(params, pickUniqueUsernameSync);
  }
  assertSqlReady();
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanName =
    (params.displayName || "").trim().slice(0, 120) ||
    cleanEmail.split("@")[0] ||
    "Metis User";
  const cleanRole = (params.roleTitle || "").trim().slice(0, 120);

  try {
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.email, cleanEmail))
      .limit(1);

    if (existing.length > 0) {
      const row = existing[0];
      const ensuredUsername =
        row.username || (await generateUniqueUsername(cleanName || cleanEmail));
      const updated = await db
        .update(users)
        .set({
          username: ensuredUsername,
          displayName: row.displayName || cleanName,
          roleTitle: row.roleTitle || cleanRole,
          emailVerified: true,
          lastLoginAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(users.id, row.id))
        .returning();
      return toPublicProfile(updated[0] || row);
    }

    const uid = `email_${crypto.randomUUID()}`;
    const assignedUsername = await generateUniqueUsername(cleanName || cleanEmail);
    const inserted = await db
      .insert(users)
      .values({
        uid,
        email: cleanEmail,
        username: assignedUsername,
        displayName: cleanName,
        roleTitle: cleanRole,
        authProvider: "email",
        emailVerified: true,
        onboardingComplete: false,
        lastLoginAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    return toPublicProfile(inserted[0]);
  } catch (error) {
    console.error("Database createOrResumeOtpSignupUser failed:", error);
    throw new Error("Unable to complete OTP signup right now.", {
      cause: error,
    });
  }
}

export async function markOtpLoginSuccess(
  email: string
): Promise<PublicUserProfile | null> {
  if (useLocalAccountStore()) {
    return localMarkOtpLoginSuccess(email, pickUniqueUsernameSync);
  }
  assertSqlReady();
  const cleanEmail = email.trim().toLowerCase();
  try {
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.email, cleanEmail))
      .limit(1);
    if (existing.length === 0) return null;
    const row = existing[0];
    const ensuredUsername =
      row.username || (await generateUniqueUsername(row.displayName || row.email));
    const updated = await db
      .update(users)
      .set({
        username: ensuredUsername,
        emailVerified: true,
        lastLoginAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(users.id, row.id))
      .returning();
    return toPublicProfile(updated[0] || row);
  } catch (error) {
    console.error("Database markOtpLoginSuccess failed:", error);
    throw new Error("Unable to complete OTP sign-in right now.", {
      cause: error,
    });
  }
}

export async function completeUserAccountSetup(params: {
  uid: string;
  username: string;
  password: string;
  displayName?: string;
}): Promise<PublicUserProfile> {
  if (useLocalAccountStore()) {
    const availability = await isUsernameAvailable(params.username, params.uid);
    if (!availability.available) {
      throw new Error(availability.reason || "USERNAME_TAKEN");
    }
    return localCompleteAccountSetup({
      uid: params.uid,
      normalizedUsername: availability.normalized,
      passwordHash: hashPassword(params.password),
      displayName: params.displayName,
    });
  }
  assertSqlReady();
  const availability = await isUsernameAvailable(params.username, params.uid);
  if (!availability.available) {
    throw new Error(availability.reason || "USERNAME_TAKEN");
  }

  const passwordHash = hashPassword(params.password);
  const updates: Partial<typeof users.$inferInsert> = {
    username: availability.normalized,
    passwordHash,
    emailVerified: true,
    onboardingComplete: true,
    updatedAt: new Date(),
  };
  if (typeof params.displayName === "string" && params.displayName.trim()) {
    updates.displayName = params.displayName.trim().slice(0, 120);
  }

  try {
    const updated = await db
      .update(users)
      .set(updates)
      .where(eq(users.uid, params.uid))
      .returning();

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
      cause: error,
    });
  }
}

export async function getOrCreateEmailOtpUser(
  email: string,
  displayName = ""
): Promise<PublicUserProfile> {
  return createOrResumeOtpSignupUser({ email, displayName });
}

export async function getUserByUid(uid: string): Promise<PublicUserProfile | null> {
  if (useLocalAccountStore()) return localGetUserByUid(uid);
  assertSqlReady();
  try {
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    return rows[0] ? toPublicProfile(rows[0]) : null;
  } catch (error) {
    console.error("Database getUserByUid failed:", error);
    throw new Error("Unable to load user profile.", { cause: error });
  }
}

export async function updateUserProfileByUid(
  uid: string,
  patch: {
    username?: string;
    password?: string;
    displayName?: string;
    roleTitle?: string;
    bio?: string;
    preferredTheme?: string;
    preferredModel?: string;
  }
): Promise<PublicUserProfile | null> {
  if (useLocalAccountStore()) {
    let normalizedUsername: string | undefined;
    if (typeof patch.username === "string" && patch.username.trim()) {
      const check = await isUsernameAvailable(patch.username, uid);
      if (!check.available) {
        throw new Error(check.reason || "USERNAME_TAKEN");
      }
      normalizedUsername = check.normalized;
    }
    let passwordHash: string | undefined;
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
      preferredModel: patch.preferredModel,
    });
  }
  assertSqlReady();
  try {
    const updates: Partial<typeof users.$inferInsert> = {
      updatedAt: new Date(),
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

    const rows = await db
      .update(users)
      .set(updates)
      .where(eq(users.uid, uid))
      .returning();

    return rows[0] ? toPublicProfile(rows[0]) : null;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes("Username") ||
        error.message.includes("username") ||
        error.message.includes("Password"))
    ) {
      throw error;
    }
    console.error("Database updateUserProfileByUid failed:", error);
    throw new Error("Unable to update profile right now.", { cause: error });
  }
}

export async function getUserChatSessions(uid: string): Promise<SqlChatSessionInput[]> {
  if (useLocalAccountStore()) return localGetUserChats(uid);
  assertSqlReady();
  try {
    const userRows = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    if (userRows.length === 0) return [];
    const userId = userRows[0].id;

    const sessions = await db
      .select()
      .from(chatSessions)
      .where(eq(chatSessions.userId, userId))
      .orderBy(desc(chatSessions.updatedAtMs))
      .limit(40);

    if (sessions.length === 0) return [];

    const allMessages = await db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.userId, userId));

    const msgsBySession = new Map<string, SqlChatMessageInput[]>();
    for (const m of allMessages) {
      const list = msgsBySession.get(m.sessionId) || [];
      list.push({
        id: m.id,
        role: m.role === "model" ? "model" : "user",
        text: m.content,
        createdAt: Number(m.createdAtMs) || Date.now(),
        model: m.model || undefined,
        sources: m.sourcesJson || undefined,
        attachments: m.attachmentsMetaJson
          ? m.attachmentsMetaJson.map((a) => ({
              id: a.id,
              name: a.name,
              mimeType: a.mimeType,
              size: a.size,
            }))
          : undefined,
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
      messages: (msgsBySession.get(s.id) || []).sort((a, b) => a.createdAt - b.createdAt),
    }));
  } catch (error) {
    console.error("Database getUserChatSessions failed:", error);
    throw new Error("Unable to load saved chats right now.", { cause: error });
  }
}

export async function upsertUserChatSession(
  uid: string,
  session: SqlChatSessionInput
): Promise<void> {
  if (useLocalAccountStore()) {
    localUpsertUserChat(uid, session);
    return;
  }
  assertSqlReady();
  try {
    const userRows = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    if (userRows.length === 0) return;
    const userId = userRows[0].id;

    // Verify ownership if session ID already exists
    const existing = await db
      .select({ id: chatSessions.id, userId: chatSessions.userId })
      .from(chatSessions)
      .where(eq(chatSessions.id, session.id))
      .limit(1);

    if (existing.length > 0 && existing[0].userId !== userId) {
      throw new Error("FORBIDDEN_RESOURCE");
    }

    await db
      .insert(chatSessions)
      .values({
        id: session.id.slice(0, 120),
        userId,
        title: (session.title || "New dialogue").slice(0, 200),
        model: (session.model || "gemini-3.1-flash-lite").slice(0, 64),
        thinkingLevel: (session.thinkingLevel || "auto").slice(0, 32),
        useSearch: Boolean(session.useSearch),
        useUrlContext: Boolean(session.useUrlContext),
        systemInstruction: (session.systemInstruction || "").slice(0, 4000),
        updatedAtMs: Number(session.updatedAt) || Date.now(),
      })
      .onConflictDoUpdate({
        target: chatSessions.id,
        set: {
          title: (session.title || "New dialogue").slice(0, 200),
          model: (session.model || "gemini-3.1-flash-lite").slice(0, 64),
          thinkingLevel: (session.thinkingLevel || "auto").slice(0, 32),
          useSearch: Boolean(session.useSearch),
          useUrlContext: Boolean(session.useUrlContext),
          systemInstruction: (session.systemInstruction || "").slice(0, 4000),
          updatedAtMs: Number(session.updatedAt) || Date.now(),
        },
      });

    const trimmedMessages = (session.messages || []).slice(-120);
    for (const msg of trimmedMessages) {
      if (!msg.id) continue;
      const attachmentsMeta = Array.isArray(msg.attachments)
        ? msg.attachments.slice(0, 10).map((a) => ({
            id: String(a.id || "").slice(0, 80),
            name: String(a.name || "attachment").slice(0, 160),
            mimeType: String(a.mimeType || "application/octet-stream").slice(0, 100),
            size: Number(a.size) || 0,
          }))
        : null;

      const sources = Array.isArray(msg.sources)
        ? msg.sources.slice(0, 20).map((s) => ({
            title: String(s.title || "").slice(0, 200),
            uri: String(s.uri || "").slice(0, 500),
          }))
        : null;

      await db
        .insert(chatMessages)
        .values({
          id: msg.id.slice(0, 120),
          sessionId: session.id.slice(0, 120),
          userId,
          role: msg.role === "model" ? "model" : "user",
          content: String(msg.text || "").slice(0, 50000),
          model: msg.model ? String(msg.model).slice(0, 64) : null,
          sourcesJson: sources,
          attachmentsMetaJson: attachmentsMeta,
          createdAtMs: Number(msg.createdAt) || Date.now(),
        })
        .onConflictDoUpdate({
          target: chatMessages.id,
          set: {
            content: String(msg.text || "").slice(0, 50000),
            model: msg.model ? String(msg.model).slice(0, 64) : null,
            sourcesJson: sources,
          },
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

export async function deleteUserChatSession(uid: string, sessionId: string): Promise<void> {
  if (useLocalAccountStore()) {
    localDeleteUserChat(uid, sessionId);
    return;
  }
  assertSqlReady();
  try {
    const userRows = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    if (userRows.length === 0) return;

    await db
      .delete(chatSessions)
      .where(
        and(eq(chatSessions.id, sessionId), eq(chatSessions.userId, userRows[0].id))
      );
  } catch (error) {
    console.error("Database deleteUserChatSession failed:", error);
    throw new Error("Unable to delete chat session.", { cause: error });
  }
}

export async function getUserMemories(uid: string): Promise<SqlMemoryInput[]> {
  if (useLocalAccountStore()) return localGetUserMemories(uid);
  assertSqlReady();
  try {
    const userRows = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    if (userRows.length === 0) return [];

    const rows = await db
      .select()
      .from(userMemories)
      .where(eq(userMemories.userId, userRows[0].id))
      .orderBy(desc(userMemories.updatedAtMs))
      .limit(80);

    return rows.map((r) => ({
      id: r.id,
      category: r.category,
      content: r.content,
      source: r.source,
      reinforcements: r.reinforcements,
      createdAt: Number(r.createdAtMs) || Date.now(),
      updatedAt: Number(r.updatedAtMs) || Date.now(),
    }));
  } catch (error) {
    console.error("Database getUserMemories failed:", error);
    throw new Error("Unable to load saved memories.", { cause: error });
  }
}

export async function syncUserMemories(uid: string, items: SqlMemoryInput[]): Promise<void> {
  if (useLocalAccountStore()) {
    localSyncUserMemories(uid, items);
    return;
  }
  assertSqlReady();
  try {
    const userRows = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    if (userRows.length === 0) return;
    const userId = userRows[0].id;

    for (const item of items.slice(0, 80)) {
      if (!item.id || !item.content?.trim()) continue;
      await db
        .insert(userMemories)
        .values({
          id: item.id.slice(0, 120),
          userId,
          category: (item.category || "fact").slice(0, 32),
          content: item.content.trim().slice(0, 1000),
          source: (item.source || "user-taught").slice(0, 32),
          reinforcements: Math.max(1, Number(item.reinforcements) || 1),
          createdAtMs: Number(item.createdAt) || Date.now(),
          updatedAtMs: Number(item.updatedAt) || Date.now(),
        })
        .onConflictDoUpdate({
          target: userMemories.id,
          set: {
            content: item.content.trim().slice(0, 1000),
            reinforcements: Math.max(1, Number(item.reinforcements) || 1),
            updatedAtMs: Number(item.updatedAt) || Date.now(),
          },
        });
    }
  } catch (error) {
    console.error("Database syncUserMemories failed:", error);
    throw new Error("Unable to save memories.", { cause: error });
  }
}

export async function deleteUserMemory(uid: string, memoryId: string): Promise<void> {
  if (useLocalAccountStore()) {
    localDeleteUserMemory(uid, memoryId);
    return;
  }
  assertSqlReady();
  try {
    const userRows = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    if (userRows.length === 0) return;

    await db
      .delete(userMemories)
      .where(
        and(eq(userMemories.id, memoryId), eq(userMemories.userId, userRows[0].id))
      );
  } catch (error) {
    console.error("Database deleteUserMemory failed:", error);
    throw new Error("Unable to delete memory.", { cause: error });
  }
}

export async function listWorkspaceItems(uid: string, workspace?: string) {
  if (useLocalAccountStore()) return localListWorkspaceItems(uid, workspace);
  assertSqlReady();
  try {
    const userRows = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    if (userRows.length === 0) return [];
    const userId = userRows[0].id;

    const condition = workspace
      ? and(
          eq(userWorkspaceItems.userId, userId),
          eq(userWorkspaceItems.workspace, workspace)
        )
      : eq(userWorkspaceItems.userId, userId);

    const rows = await db
      .select()
      .from(userWorkspaceItems)
      .where(condition)
      .orderBy(desc(userWorkspaceItems.updatedAtMs))
      .limit(60);

    return rows.map((r) => ({
      id: r.id,
      workspace: r.workspace,
      title: r.title,
      payload: r.payloadJson,
      updatedAt: Number(r.updatedAtMs) || Date.now(),
    }));
  } catch (error) {
    console.error("Database listWorkspaceItems failed:", error);
    throw new Error("Unable to load workspace items.", { cause: error });
  }
}

export async function upsertWorkspaceItem(
  uid: string,
  item: {
    id: string;
    workspace: string;
    title: string;
    payload: Record<string, unknown>;
    updatedAt?: number;
  }
): Promise<void> {
  if (useLocalAccountStore()) {
    localUpsertWorkspaceItem(uid, item);
    return;
  }
  assertSqlReady();
  try {
    const userRows = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    if (userRows.length === 0) return;
    const userId = userRows[0].id;

    const existing = await db
      .select({ id: userWorkspaceItems.id, userId: userWorkspaceItems.userId })
      .from(userWorkspaceItems)
      .where(eq(userWorkspaceItems.id, item.id))
      .limit(1);

    if (existing.length > 0 && existing[0].userId !== userId) {
      throw new Error("FORBIDDEN_RESOURCE");
    }

    await db
      .insert(userWorkspaceItems)
      .values({
        id: item.id.slice(0, 120),
        userId,
        workspace: item.workspace.slice(0, 40),
        title: (item.title || "Untitled").slice(0, 200),
        payloadJson: item.payload,
        updatedAtMs: Number(item.updatedAt) || Date.now(),
      })
      .onConflictDoUpdate({
        target: userWorkspaceItems.id,
        set: {
          title: (item.title || "Untitled").slice(0, 200),
          payloadJson: item.payload,
          updatedAtMs: Number(item.updatedAt) || Date.now(),
        },
      });
  } catch (error) {
    if (error instanceof Error && error.message === "FORBIDDEN_RESOURCE") {
      throw error;
    }
    console.error("Database upsertWorkspaceItem failed:", error);
    throw new Error("Unable to save workspace item.", { cause: error });
  }
}

export async function deleteWorkspaceItem(uid: string, itemId: string): Promise<void> {
  if (useLocalAccountStore()) {
    localDeleteWorkspaceItem(uid, itemId);
    return;
  }
  assertSqlReady();
  try {
    const userRows = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    if (userRows.length === 0) return;

    await db
      .delete(userWorkspaceItems)
      .where(
        and(eq(userWorkspaceItems.id, itemId), eq(userWorkspaceItems.userId, userRows[0].id))
      );
  } catch (error) {
    console.error("Database deleteWorkspaceItem failed:", error);
    throw new Error("Unable to delete workspace item.", { cause: error });
  }
}
