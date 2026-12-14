import crypto from "crypto";
import fs from "fs";
import path from "path";
import type {
  EmailOtpRecord,
  PublicUserProfile,
  SqlChatSessionInput,
  SqlMemoryInput,
} from "./users.ts";

interface LocalStoredUser {
  id: number;
  uid: string;
  email: string;
  username: string;
  displayName: string;
  passwordHash: string | null;
  authProvider: string;
  emailVerified: boolean;
  onboardingComplete: boolean;
  roleTitle: string;
  bio: string;
  preferredTheme: string;
  preferredModel: string;
  createdAt: string;
  updatedAt: string;
}

interface LocalStoredWorkspaceItem {
  id: string;
  workspace: string;
  title: string;
  payload: Record<string, unknown>;
  updatedAt: number;
}

interface LocalAuthDbData {
  nextUserId: number;
  users: LocalStoredUser[];
  otps: Record<string, EmailOtpRecord>;
  chats: Record<string, SqlChatSessionInput[]>;
  memories: Record<string, SqlMemoryInput[]>;
  workspaces: Record<string, LocalStoredWorkspaceItem[]>;
}

const AUTH_STORAGE_DIR = path.resolve(process.cwd(), "storage", "auth");
const AUTH_STORAGE_FILE = path.join(AUTH_STORAGE_DIR, "accounts.json");

function readStore(): LocalAuthDbData {
  if (!fs.existsSync(AUTH_STORAGE_DIR)) {
    fs.mkdirSync(AUTH_STORAGE_DIR, { recursive: true });
  }
  if (!fs.existsSync(AUTH_STORAGE_FILE)) {
    return {
      nextUserId: 1,
      users: [],
      otps: {},
      chats: {},
      memories: {},
      workspaces: {},
    };
  }
  try {
    const raw = fs.readFileSync(AUTH_STORAGE_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<LocalAuthDbData>;
    return {
      nextUserId: Number(parsed.nextUserId) || 1,
      users: Array.isArray(parsed.users) ? parsed.users : [],
      otps: parsed.otps && typeof parsed.otps === "object" ? parsed.otps : {},
      chats: parsed.chats && typeof parsed.chats === "object" ? parsed.chats : {},
      memories:
        parsed.memories && typeof parsed.memories === "object"
          ? parsed.memories
          : {},
      workspaces:
        parsed.workspaces && typeof parsed.workspaces === "object"
          ? parsed.workspaces
          : {},
    };
  } catch {
    return {
      nextUserId: 1,
      users: [],
      otps: {},
      chats: {},
      memories: {},
      workspaces: {},
    };
  }
}

function writeStore(data: LocalAuthDbData): void {
  if (!fs.existsSync(AUTH_STORAGE_DIR)) {
    fs.mkdirSync(AUTH_STORAGE_DIR, { recursive: true });
  }
  const tmpFile = `${AUTH_STORAGE_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmpFile, AUTH_STORAGE_FILE);
}

function toPublic(u: LocalStoredUser): PublicUserProfile {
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
    createdAt: u.createdAt,
  };
}

function makeUniqueUsername(
  data: LocalAuthDbData,
  seed: string,
  reservedSet: Set<string>
): string {
  const baseSlug = String(seed || "user")
    .trim()
    .toLowerCase()
    .replace(/@.*$/, "")
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 18);
  const safeBase =
    baseSlug.length >= 3 && !reservedSet.has(baseSlug)
      ? baseSlug
      : `user_${baseSlug || "metis"}`.slice(0, 18);

  const taken = new Set(data.users.map((u) => u.username.toLowerCase()));
  for (let i = 0; i < 12; i++) {
    const suffix =
      i === 0
        ? String(crypto.randomInt(100, 9999))
        : crypto.randomBytes(3).toString("hex");
    const candidate = `${safeBase}_${suffix}`.slice(0, 30);
    if (!taken.has(candidate)) return candidate;
  }
  return `metis_${crypto.randomBytes(5).toString("hex")}`;
}

export function localIsUsernameAvailable(
  normalized: string,
  excludeUid?: string
): boolean {
  const data = readStore();
  return !data.users.some(
    (u) =>
      u.username.toLowerCase() === normalized &&
      (!excludeUid || u.uid !== excludeUid)
  );
}

export function localGetOrCreateUser(
  uid: string,
  email: string,
  displayName: string,
  authProvider: string,
  reservedSet: Set<string>
): PublicUserProfile {
  const data = readStore();
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = displayName.trim().slice(0, 120);
  const nowIso = new Date().toISOString();

  const existing = data.users.find((u) => u.uid === uid);
  if (existing) {
    existing.email = cleanEmail;
    if (!existing.username) {
      existing.username = makeUniqueUsername(
        data,
        cleanName || cleanEmail,
        reservedSet
      );
    }
    existing.emailVerified = true;
    existing.updatedAt = nowIso;
    writeStore(data);
    return toPublic(existing);
  }

  const created: LocalStoredUser = {
    id: data.nextUserId++,
    uid,
    email: cleanEmail,
    username: makeUniqueUsername(data, cleanName || cleanEmail, reservedSet),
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
    updatedAt: nowIso,
  };
  data.users.push(created);
  writeStore(data);
  return toPublic(created);
}

export function localFindUserByEmail(email: string): PublicUserProfile | null {
  const cleanEmail = email.trim().toLowerCase();
  const found = readStore().users.find((u) => u.email === cleanEmail);
  return found ? toPublic(found) : null;
}

export function localFindUserByIdentifier(
  identifier: string
): PublicUserProfile | null {
  const clean = identifier.trim().toLowerCase().replace(/^@+/, "");
  if (!clean) return null;
  const found = readStore().users.find(
    (u) => u.username.toLowerCase() === clean || u.email === clean
  );
  return found ? toPublic(found) : null;
}

export function localVerifyUserCredentials(
  identifier: string,
  password: string,
  verifyFn: (pw: string, hash: string | null) => boolean
): PublicUserProfile | null {
  const clean = identifier.trim().toLowerCase().replace(/^@+/, "");
  if (!clean || !password) return null;
  const found = readStore().users.find(
    (u) => u.username.toLowerCase() === clean || u.email === clean
  );
  if (!found || !verifyFn(password, found.passwordHash)) return null;
  return toPublic(found);
}

export function localGetEmailOtp(email: string): EmailOtpRecord | null {
  const clean = email.trim().toLowerCase();
  return readStore().otps[clean] || null;
}

export function localSaveEmailOtp(params: {
  email: string;
  purpose: "signup" | "login";
  codeHash: string;
  expiresAtMs: number;
  lastSentAtMs: number;
}): void {
  const data = readStore();
  const clean = params.email.trim().toLowerCase();
  data.otps[clean] = {
    email: clean,
    purpose: params.purpose,
    codeHash: params.codeHash,
    attempts: 0,
    expiresAtMs: params.expiresAtMs,
    lastSentAtMs: params.lastSentAtMs,
  };
  writeStore(data);
}

export function localIncrementOtpAttempts(
  email: string,
  nextAttempts: number
): void {
  const data = readStore();
  const clean = email.trim().toLowerCase();
  if (data.otps[clean]) {
    data.otps[clean].attempts = nextAttempts;
    writeStore(data);
  }
}

export function localDeleteEmailOtp(email: string): void {
  const data = readStore();
  const clean = email.trim().toLowerCase();
  if (data.otps[clean]) {
    delete data.otps[clean];
    writeStore(data);
  }
}

export function localCreateOrResumeOtpSignupUser(
  params: { email: string; displayName?: string; roleTitle?: string },
  reservedSet: Set<string>
): PublicUserProfile {
  const data = readStore();
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanName =
    (params.displayName || "").trim().slice(0, 120) ||
    cleanEmail.split("@")[0] ||
    "Metis User";
  const cleanRole = (params.roleTitle || "").trim().slice(0, 120);
  const nowIso = new Date().toISOString();

  const existing = data.users.find((u) => u.email === cleanEmail);
  if (existing) {
    if (!existing.username) {
      existing.username = makeUniqueUsername(
        data,
        cleanName || cleanEmail,
        reservedSet
      );
    }
    if (!existing.displayName) existing.displayName = cleanName;
    if (!existing.roleTitle) existing.roleTitle = cleanRole;
    existing.emailVerified = true;
    existing.updatedAt = nowIso;
    writeStore(data);
    return toPublic(existing);
  }

  const created: LocalStoredUser = {
    id: data.nextUserId++,
    uid: `email_${crypto.randomUUID()}`,
    email: cleanEmail,
    username: makeUniqueUsername(data, cleanName || cleanEmail, reservedSet),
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
    updatedAt: nowIso,
  };
  data.users.push(created);
  writeStore(data);
  return toPublic(created);
}

export function localMarkOtpLoginSuccess(
  email: string,
  reservedSet: Set<string>
): PublicUserProfile | null {
  const data = readStore();
  const cleanEmail = email.trim().toLowerCase();
  const existing = data.users.find((u) => u.email === cleanEmail);
  if (!existing) return null;
  if (!existing.username) {
    existing.username = makeUniqueUsername(
      data,
      existing.displayName || existing.email,
      reservedSet
    );
  }
  existing.emailVerified = true;
  existing.updatedAt = new Date().toISOString();
  writeStore(data);
  return toPublic(existing);
}

export function localCompleteAccountSetup(params: {
  uid: string;
  normalizedUsername: string;
  passwordHash: string;
  displayName?: string;
}): PublicUserProfile {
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
  user.updatedAt = new Date().toISOString();
  writeStore(data);
  return toPublic(user);
}

export function localGetUserByUid(uid: string): PublicUserProfile | null {
  const found = readStore().users.find((u) => u.uid === uid);
  return found ? toPublic(found) : null;
}

export function localUpdateUserProfileByUid(
  uid: string,
  patch: {
    normalizedUsername?: string;
    passwordHash?: string;
    displayName?: string;
    roleTitle?: string;
    bio?: string;
    preferredTheme?: string;
    preferredModel?: string;
  }
): PublicUserProfile | null {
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
  user.updatedAt = new Date().toISOString();
  writeStore(data);
  return toPublic(user);
}

export function localGetUserChats(uid: string): SqlChatSessionInput[] {
  const list = readStore().chats[uid] || [];
  return [...list].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 40);
}

export function localUpsertUserChat(
  uid: string,
  session: SqlChatSessionInput
): void {
  const data = readStore();
  const list = data.chats[uid] || [];
  const next = list.filter((s) => s.id !== session.id);
  next.unshift({
    ...session,
    messages: (session.messages || []).slice(-120),
  });
  data.chats[uid] = next.slice(0, 40);
  writeStore(data);
}

export function localDeleteUserChat(uid: string, sessionId: string): void {
  const data = readStore();
  data.chats[uid] = (data.chats[uid] || []).filter((s) => s.id !== sessionId);
  writeStore(data);
}

export function localGetUserMemories(uid: string): SqlMemoryInput[] {
  const list = readStore().memories[uid] || [];
  return [...list].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 80);
}

export function localSyncUserMemories(
  uid: string,
  items: SqlMemoryInput[]
): void {
  const data = readStore();
  const map = new Map<string, SqlMemoryInput>();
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

export function localDeleteUserMemory(uid: string, memoryId: string): void {
  const data = readStore();
  data.memories[uid] = (data.memories[uid] || []).filter(
    (m) => m.id !== memoryId
  );
  writeStore(data);
}

export function localListWorkspaceItems(
  uid: string,
  workspace?: string
): LocalStoredWorkspaceItem[] {
  const list = readStore().workspaces[uid] || [];
  return list
    .filter((i) => !workspace || i.workspace === workspace)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 60);
}

export function localUpsertWorkspaceItem(
  uid: string,
  item: {
    id: string;
    workspace: string;
    title: string;
    payload: Record<string, unknown>;
    updatedAt?: number;
  }
): void {
  const data = readStore();
  const list = data.workspaces[uid] || [];
  const next = list.filter((i) => i.id !== item.id);
  next.unshift({
    id: item.id,
    workspace: item.workspace,
    title: item.title || "Untitled",
    payload: item.payload,
    updatedAt: Number(item.updatedAt) || Date.now(),
  });
  data.workspaces[uid] = next.slice(0, 60);
  writeStore(data);
}

export function localDeleteWorkspaceItem(uid: string, itemId: string): void {
  const data = readStore();
  data.workspaces[uid] = (data.workspaces[uid] || []).filter(
    (i) => i.id !== itemId
  );
  writeStore(data);
}
