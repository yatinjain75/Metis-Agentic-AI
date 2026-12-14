import type { ChatSession, MemoryItem } from "../types/metis";
import { apiUrl } from "./api";
import { auth } from "./firebase";

export interface AccountUserProfile {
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

export interface AccountBootstrapPayload {
  user: AccountUserProfile | null;
  sessions: ChatSession[];
  memories: MemoryItem[];
  workspaceItems: Array<{
    id: string;
    workspace: string;
    title: string;
    payload: Record<string, unknown>;
    updatedAt: number;
  }>;
  sqlSynced: boolean;
}

// Keep auth bearer token strictly in JS memory (never persisted to localStorage/sessionStorage)
let inMemoryAuthToken: string | null = null;

export function setInMemoryAuthToken(token: string | null): void {
  inMemoryAuthToken = token;
}

export function getInMemoryAuthToken(): string | null {
  return inMemoryAuthToken;
}

async function resolveFreshAuthToken(
  token: string,
  forceRefresh = false
): Promise<string> {
  // Email/password accounts use Metis server-signed session tokens
  if (token.startsWith("metis_v1.")) {
    return token;
  }
  // Firebase Google accounts: always pull a valid (auto-refreshed) ID token
  if (auth.currentUser) {
    try {
      const fresh = await auth.currentUser.getIdToken(forceRefresh);
      if (fresh) {
        inMemoryAuthToken = fresh;
        return fresh;
      }
    } catch {
      // Fall back to provided token if refresh fails transiently
    }
  }
  return token;
}

async function fetchWithFreshAuth(
  path: string,
  token: string,
  init: Omit<RequestInit, "headers"> & { includeJsonContentType?: boolean } = {}
): Promise<Response> {
  const { includeJsonContentType = true, ...fetchInit } = init;
  const buildHeaders = (bearer: string): Record<string, string> =>
    includeJsonContentType
      ? { "Content-Type": "application/json", Authorization: `Bearer ${bearer}` }
      : { Authorization: `Bearer ${bearer}` };

  const activeToken = await resolveFreshAuthToken(token, false);
  let res = await fetch(apiUrl(path), {
    ...fetchInit,
    headers: buildHeaders(activeToken),
  });

  // If a Firebase ID token was rejected with 401 (e.g. just expired), force-refresh once and retry
  if (res.status === 401 && !token.startsWith("metis_v1.") && auth.currentUser) {
    const refreshedToken = await resolveFreshAuthToken(token, true);
    if (refreshedToken && refreshedToken !== activeToken) {
      res = await fetch(apiUrl(path), {
        ...fetchInit,
        headers: buildHeaders(refreshedToken),
      });
    }
  }

  return res;
}

async function parseAccountJson<T>(res: Response, fallback: string): Promise<T> {
  const text = await res.text().catch(() => "");
  let data: Record<string, unknown> | null = null;
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    const msg =
      (data && typeof data.error === "string" && data.error) || fallback;
    throw new Error(msg);
  }
  if (!data) throw new Error(fallback);
  return data as T;
}

export async function fetchOtpStatusApi(): Promise<{ configured: boolean }> {
  try {
    const res = await fetch(apiUrl("/api/auth/otp/status"));
    if (!res.ok) return { configured: true };
    const data = (await res.json()) as { configured?: boolean };
    return { configured: Boolean(data.configured) };
  } catch {
    return { configured: true };
  }
}

export async function requestSignupOtpApi(email: string): Promise<{
  sent: boolean;
  maskedEmail: string;
  expiresInSeconds: number;
  cooldownSeconds: number;
}> {
  const res = await fetch(apiUrl("/api/auth/signup/request-otp"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  return parseAccountJson<{
    sent: boolean;
    maskedEmail: string;
    expiresInSeconds: number;
    cooldownSeconds: number;
  }>(res, "Unable to send signup verification code.");
}

export async function verifySignupOtpApi(params: {
  email: string;
  code: string;
  displayName?: string;
  roleTitle?: string;
}): Promise<{
  user: AccountUserProfile;
  token: string;
  requiresAccountSetup: boolean;
}> {
  const res = await fetch(apiUrl("/api/auth/signup/verify-otp"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseAccountJson<{
    user: AccountUserProfile;
    token: string;
    requiresAccountSetup: boolean;
  }>(res, "Invalid or expired signup verification code.");
}

export async function requestLoginOtpApi(params: {
  identifier: string;
  password: string;
}): Promise<{
  otpRequired: boolean;
  sent: boolean;
  maskedEmail: string;
  expiresInSeconds: number;
  cooldownSeconds: number;
}> {
  const res = await fetch(apiUrl("/api/auth/login/request-otp"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseAccountJson<{
    otpRequired: boolean;
    sent: boolean;
    maskedEmail: string;
    expiresInSeconds: number;
    cooldownSeconds: number;
  }>(res, "Invalid username or password.");
}

export async function verifyLoginOtpApi(params: {
  identifier: string;
  code: string;
}): Promise<{
  user: AccountUserProfile;
  token: string;
  requiresAccountSetup: boolean;
}> {
  const res = await fetch(apiUrl("/api/auth/login/verify-otp"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseAccountJson<{
    user: AccountUserProfile;
    token: string;
    requiresAccountSetup: boolean;
  }>(res, "Invalid or expired verification code.");
}

export async function checkUsernameAvailableApi(
  token: string,
  username: string
): Promise<{ available: boolean; normalized: string; reason?: string }> {
  const res = await fetchWithFreshAuth(
    `/api/auth/username-available?username=${encodeURIComponent(username)}`,
    token,
    { method: "GET", includeJsonContentType: false }
  );
  return parseAccountJson<{
    available: boolean;
    normalized: string;
    reason?: string;
  }>(res, "Unable to check username availability.");
}

export async function completeAccountSetupApi(
  token: string,
  params: { username: string; password: string; displayName?: string }
): Promise<{ user: AccountUserProfile }> {
  const res = await fetchWithFreshAuth("/api/auth/complete-setup", token, {
    method: "POST",
    body: JSON.stringify(params),
  });
  return parseAccountJson<{ user: AccountUserProfile }>(
    res,
    "Unable to complete account setup."
  );
}

export async function syncGoogleAccountApi(
  firebaseIdToken: string
): Promise<{ user: AccountUserProfile; sqlSynced: boolean }> {
  const res = await fetchWithFreshAuth("/api/auth/sync-google", firebaseIdToken, {
    method: "POST",
  });
  return parseAccountJson<{ user: AccountUserProfile; sqlSynced: boolean }>(
    res,
    "Unable to sync Google account."
  );
}

export async function fetchAccountBootstrapApi(
  token: string
): Promise<AccountBootstrapPayload> {
  const res = await fetchWithFreshAuth("/api/account/bootstrap", token, {
    method: "GET",
    includeJsonContentType: false,
  });
  return parseAccountJson<AccountBootstrapPayload>(
    res,
    "Unable to load saved account data."
  );
}

export async function updateAccountProfileApi(
  token: string,
  patch: {
    username?: string;
    password?: string;
    displayName?: string;
    roleTitle?: string;
    bio?: string;
    preferredTheme?: "dark" | "light";
    preferredModel?: string;
  }
): Promise<{ user: AccountUserProfile }> {
  const res = await fetchWithFreshAuth("/api/auth/profile", token, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
  return parseAccountJson<{ user: AccountUserProfile }>(
    res,
    "Unable to update profile."
  );
}

function sanitizeSessionForSql(session: ChatSession) {
  return {
    ...session,
    messages: session.messages.map((m) => ({
      id: m.id,
      role: m.role,
      text: m.text,
      createdAt: m.createdAt,
      model: m.model,
      sources: m.sources,
      attachments: m.attachments?.map((a) => ({
        id: a.id,
        name: a.name,
        mimeType: a.mimeType,
        size: a.size,
      })),
    })),
  };
}

export async function saveChatSessionToSqlApi(
  token: string,
  session: ChatSession
): Promise<void> {
  const res = await fetchWithFreshAuth(
    `/api/account/chats/${encodeURIComponent(session.id)}`,
    token,
    {
      method: "PUT",
      body: JSON.stringify(sanitizeSessionForSql(session)),
    }
  );
  if (!res.ok) {
    throw new Error("Unable to save chat.");
  }
}

export async function batchImportChatsToSqlApi(
  token: string,
  sessions: ChatSession[]
): Promise<void> {
  const nonEmpty = sessions
    .filter((s) => s.messages.length > 0)
    .map(sanitizeSessionForSql);
  if (nonEmpty.length === 0) return;

  const CHUNK_SIZE = 20;
  for (let i = 0; i < nonEmpty.length; i += CHUNK_SIZE) {
    const chunk = nonEmpty.slice(i, i + CHUNK_SIZE);
    await fetchWithFreshAuth("/api/account/chats/batch", token, {
      method: "POST",
      body: JSON.stringify({ sessions: chunk }),
    });
  }
}

export async function deleteChatSessionFromSqlApi(
  token: string,
  sessionId: string
): Promise<void> {
  await fetchWithFreshAuth(
    `/api/account/chats/${encodeURIComponent(sessionId)}`,
    token,
    {
      method: "DELETE",
      includeJsonContentType: false,
    }
  );
}

export async function syncMemoriesToSqlApi(
  token: string,
  memories: MemoryItem[]
): Promise<void> {
  await fetchWithFreshAuth("/api/account/memories", token, {
    method: "PUT",
    body: JSON.stringify({ memories: memories.slice(0, 80) }),
  });
}

export async function deleteMemoryFromSqlApi(
  token: string,
  memoryId: string
): Promise<void> {
  await fetchWithFreshAuth(
    `/api/account/memories/${encodeURIComponent(memoryId)}`,
    token,
    {
      method: "DELETE",
      includeJsonContentType: false,
    }
  );
}
