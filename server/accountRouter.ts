import crypto from "crypto";
import express, { type Router } from "express";
import { isAccountStoreConfigured } from "../src/db/index.ts";
import {
  completeUserAccountSetup,
  createOrResumeOtpSignupUser,
  deleteEmailOtpChallenge,
  deleteUserChatSession,
  deleteUserMemory,
  deleteWorkspaceItem,
  findUserByEmail,
  findUserByIdentifier,
  getEmailOtpChallenge,
  getOrCreateUser,
  getUserByUid,
  getUserChatSessions,
  getUserMemories,
  hashPassword,
  incrementEmailOtpAttempts,
  isUsernameAvailable,
  listWorkspaceItems,
  markOtpLoginSuccess,
  saveEmailOtpChallenge,
  syncUserMemories,
  updateUserProfileByUid,
  upsertUserChatSession,
  upsertWorkspaceItem,
  verifyPassword,
  verifyUserCredentialsByIdentifier,
  type EmailOtpRecord,
  type SqlChatSessionInput,
  type SqlMemoryInput,
} from "../src/db/users.ts";
import {
  requireAuth,
  signEmailSessionToken,
  type AuthRequest,
} from "../src/middleware/auth.ts";
import { getMailConfigStatus, sendLoginOtpEmail } from "./emailSender.ts";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const OTP_CODE_RE = /^\d{6}$/;
const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const OTP_COOLDOWN_MS = 45 * 1000; // 45 seconds between sends per email
const OTP_MAX_ATTEMPTS = 5;

function maskEmailAddress(email: string): string {
  const [local = "", domain = ""] = email.split("@");
  if (!domain) return "***";
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

async function issueOtpForEmail(
  cleanEmail: string,
  purpose: "signup" | "login"
): Promise<{
  maskedEmail: string;
  expiresInSeconds: number;
  cooldownSeconds: number;
}> {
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
      Math.ceil((OTP_COOLDOWN_MS - (now - existing.lastSentAtMs)) / 1000)
    );
    const cooldownErr = new Error(
      `Please wait ${retryAfterSeconds}s before requesting a new code.`
    ) as Error & { statusCode?: number; retryAfterSeconds?: number };
    cooldownErr.statusCode = 429;
    cooldownErr.retryAfterSeconds = retryAfterSeconds;
    throw cooldownErr;
  }

  const code = crypto.randomInt(100000, 1000000).toString();
  const codeHash = hashPassword(code);
  const expiresAtMs = now + OTP_TTL_MS;

  await sendLoginOtpEmail({
    to: cleanEmail,
    code,
    expiresMinutes: Math.round(OTP_TTL_MS / 60000),
  });

  await saveEmailOtpChallenge({
    email: cleanEmail,
    purpose,
    codeHash,
    expiresAtMs,
    lastSentAtMs: now,
  });

  return {
    maskedEmail: maskEmailAddress(cleanEmail),
    expiresInSeconds: Math.round(OTP_TTL_MS / 1000),
    cooldownSeconds: Math.round(OTP_COOLDOWN_MS / 1000),
  };
}

async function validateOtpForEmail(
  cleanEmail: string,
  cleanCode: string,
  expectedPurpose: "signup" | "login"
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const challenge: EmailOtpRecord | null = await getEmailOtpChallenge(cleanEmail);
  if (!challenge || challenge.purpose !== expectedPurpose) {
    return {
      ok: false,
      status: 400,
      error: "No active verification code found. Please request a new code.",
    };
  }

  if (Date.now() > challenge.expiresAtMs) {
    await deleteEmailOtpChallenge(cleanEmail);
    return {
      ok: false,
      status: 400,
      error: "This verification code has expired. Please request a new code.",
    };
  }

  if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
    await deleteEmailOtpChallenge(cleanEmail);
    return {
      ok: false,
      status: 429,
      error: "Too many incorrect attempts. Please request a new verification code.",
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
        error: "Too many incorrect attempts. Please request a new verification code.",
      };
    }
    await incrementEmailOtpAttempts(cleanEmail, nextAttempts);
    return {
      ok: false,
      status: 401,
      error: `Incorrect verification code. ${OTP_MAX_ATTEMPTS - nextAttempts} attempt(s) remaining.`,
    };
  }

  // Single-use OTP: delete immediately upon verification
  await deleteEmailOtpChallenge(cleanEmail);
  return { ok: true };
}

export function buildAccountRouter(): Router {
  const router = express.Router();

  // Direct password-only signup/login disabled: OTP verification is strictly required
  router.post("/auth/register", (_req, res) => {
    res.status(403).json({
      error: "OTP verification is required to sign up. Request a verification code first.",
    });
  });

  router.post("/auth/login", (_req, res) => {
    res.status(403).json({
      error: "OTP verification is required to sign in. Verify your username/password and OTP.",
    });
  });

  // Public: Check whether server-side email OTP delivery is configured (boolean only)
  router.get("/auth/otp/status", (_req, res) => {
    const status = getMailConfigStatus();
    res.json({ configured: status.configured });
  });

  // Step 1 (Signup): Request Email OTP for new account signup
  router.post("/auth/signup/request-otp", async (req, res) => {
    if (!isAccountStoreConfigured()) {
      res.status(503).json({
        error: "Account database is not configured on this deployment.",
      });
      return;
    }

    const { email } = (req.body ?? {}) as { email?: string };
    const cleanEmail = String(email || "").trim().toLowerCase();

    if (!EMAIL_RE.test(cleanEmail) || cleanEmail.length > 254) {
      res.status(400).json({ error: "Please enter a valid email address." });
      return;
    }

    try {
      const existing = await findUserByEmail(cleanEmail);
      if (existing && existing.onboardingComplete) {
        res.status(409).json({
          error:
            "An account with this email already exists. Please sign in with your username and password.",
        });
        return;
      }

      const issued = await issueOtpForEmail(cleanEmail, "signup");
      res.json({ sent: true, ...issued });
    } catch (err) {
      const typed = err as Error & {
        statusCode?: number;
        retryAfterSeconds?: number;
        publicDetail?: string;
      };
      if (typed.statusCode === 429) {
        res.status(429).json({
          error: typed.message,
          retryAfterSeconds: typed.retryAfterSeconds,
        });
        return;
      }
      if (typed.message === "EMAIL_PROVIDER_NOT_CONFIGURED") {
        res.status(503).json({
          code: "email_provider_not_configured",
          error:
            "Email OTP sending is not configured on this server yet. Add RESEND_API_KEY (or SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS) in your deployment environment variables.",
        });
        return;
      }
      if (typed.message === "EMAIL_DELIVERY_FAILED") {
        res.status(502).json({
          error:
            typed.publicDetail ||
            "We could not deliver the verification email right now. Check your email provider settings and try again.",
        });
        return;
      }
      res.status(500).json({ error: "Unable to send signup verification code." });
    }
  });

  // Step 2 (Signup): Verify Email OTP, assign unique username, and issue session token for username/password setup
  router.post("/auth/signup/verify-otp", async (req, res) => {
    if (!isAccountStoreConfigured()) {
      res.status(503).json({
        error: "Account database is not configured on this deployment.",
      });
      return;
    }

    const { email, code, displayName, roleTitle } = (req.body ?? {}) as {
      email?: string;
      code?: string;
      displayName?: string;
      roleTitle?: string;
    };

    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanCode = String(code || "").trim();

    if (!EMAIL_RE.test(cleanEmail) || !OTP_CODE_RE.test(cleanCode)) {
      res.status(400).json({
        error: "Enter your email address and the 6-digit verification code.",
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
        roleTitle: typeof roleTitle === "string" ? roleTitle : "",
      });

      const token = signEmailSessionToken({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        authProvider: "email",
      });

      res.status(201).json({
        user,
        token,
        requiresAccountSetup: !user.onboardingComplete,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Unable to verify signup code.",
      });
    }
  });

  // Step 1 (Login): Verify username (or email) + password, then send mandatory Email OTP
  router.post("/auth/login/request-otp", async (req, res) => {
    if (!isAccountStoreConfigured()) {
      res.status(503).json({
        error: "Account database is not configured on this deployment.",
      });
      return;
    }

    const { identifier, password } = (req.body ?? {}) as {
      identifier?: string;
      password?: string;
    };

    const cleanIdentifier = String(identifier || "").trim();
    const cleanPassword = String(password || "");

    if (!cleanIdentifier || !cleanPassword) {
      res.status(400).json({
        error: "Enter both your username (or email) and password.",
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
      const typed = err as Error & {
        statusCode?: number;
        retryAfterSeconds?: number;
        publicDetail?: string;
      };
      if (typed.statusCode === 429) {
        res.status(429).json({
          error: typed.message,
          retryAfterSeconds: typed.retryAfterSeconds,
        });
        return;
      }
      if (typed.message === "EMAIL_PROVIDER_NOT_CONFIGURED") {
        res.status(503).json({
          code: "email_provider_not_configured",
          error:
            "Email OTP sending is not configured on this server yet. Add RESEND_API_KEY (or SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS) in your deployment environment variables.",
        });
        return;
      }
      if (typed.message === "EMAIL_DELIVERY_FAILED") {
        res.status(502).json({
          error:
            typed.publicDetail ||
            "We could not deliver your login verification email right now. Please try again shortly.",
        });
        return;
      }
      res.status(500).json({ error: "Unable to initiate login verification." });
    }
  });

  // Step 2 (Login): Verify Login OTP and issue signed Bearer session token
  router.post("/auth/login/verify-otp", async (req, res) => {
    if (!isAccountStoreConfigured()) {
      res.status(503).json({
        error: "Account database is not configured on this deployment.",
      });
      return;
    }

    const { identifier, code } = (req.body ?? {}) as {
      identifier?: string;
      code?: string;
    };

    const cleanIdentifier = String(identifier || "").trim();
    const cleanCode = String(code || "").trim();

    if (!cleanIdentifier || !OTP_CODE_RE.test(cleanCode)) {
      res.status(400).json({
        error: "Enter your username (or email) and the 6-digit verification code.",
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

      const user = (await markOtpLoginSuccess(matched.email)) || matched;
      const token = signEmailSessionToken({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        authProvider: "email",
      });

      res.json({
        user,
        token,
        requiresAccountSetup: !user.onboardingComplete,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Unable to verify login code.",
      });
    }
  });

  // Protected: Check unique username availability for the signed-in user
  router.get("/auth/username-available", requireAuth, async (req: AuthRequest, res) => {
    if (!isAccountStoreConfigured()) {
      res.status(503).json({ error: "Account database is not configured." });
      return;
    }
    const raw = String(req.query.username || "");
    try {
      const result = await isUsernameAvailable(raw, req.user!.uid);
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Unable to check username.",
      });
    }
  });

  // Protected: Post-signup setup — choose unique username and set password
  router.post("/auth/complete-setup", requireAuth, async (req: AuthRequest, res) => {
    if (!isAccountStoreConfigured()) {
      res.status(503).json({ error: "Account database is not configured." });
      return;
    }

    const authUser = req.user!;
    const { username, password, displayName } = (req.body ?? {}) as {
      username?: string;
      password?: string;
      displayName?: string;
    };

    const cleanPassword = String(password || "");
    if (cleanPassword.length < 8 || cleanPassword.length > 128) {
      res.status(400).json({
        error: "Password must be between 8 and 128 characters long.",
      });
      return;
    }

    try {
      const user = await completeUserAccountSetup({
        uid: authUser.uid,
        username: String(username || ""),
        password: cleanPassword,
        displayName: typeof displayName === "string" ? displayName : undefined,
      });
      res.json({ user });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to save account setup.";
      const isConflict = msg.toLowerCase().includes("taken");
      const isValidation =
        msg.toLowerCase().includes("username") ||
        msg.toLowerCase().includes("reserved") ||
        msg.toLowerCase().includes("lowercase") ||
        msg.toLowerCase().includes("password");
      res.status(isConflict ? 409 : isValidation ? 400 : 500).json({ error: msg });
    }
  });

  // Protected: Sync Firebase Google Sign-In user to SQL database
  router.post("/auth/sync-google", requireAuth, async (req: AuthRequest, res) => {
    const authUser = req.user!;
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
          createdAt: new Date().toISOString(),
        },
        sqlSynced: false,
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
        error: err instanceof Error ? err.message : "Unable to sync account.",
      });
    }
  });

  // Protected: Current User Profile
  router.get("/auth/me", requireAuth, async (req: AuthRequest, res) => {
    const authUser = req.user!;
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
          createdAt: new Date().toISOString(),
        },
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
        error: err instanceof Error ? err.message : "Unable to load profile.",
      });
    }
  });

  // Protected: Update Profile Info (including unique username and optional password)
  router.patch("/auth/profile", requireAuth, async (req: AuthRequest, res) => {
    if (!isAccountStoreConfigured()) {
      res.status(503).json({ error: "Profile sync requires SQL database configuration." });
      return;
    }

    const authUser = req.user!;
    const {
      username,
      password,
      displayName,
      roleTitle,
      bio,
      preferredTheme,
      preferredModel,
    } = (req.body ?? {}) as {
      username?: string;
      password?: string;
      displayName?: string;
      roleTitle?: string;
      bio?: string;
      preferredTheme?: string;
      preferredModel?: string;
    };

    try {
      const user = await updateUserProfileByUid(authUser.uid, {
        username,
        password,
        displayName,
        roleTitle,
        bio,
        preferredTheme,
        preferredModel,
      });
      if (!user) {
        res.status(404).json({ error: "User profile not found." });
        return;
      }
      res.json({ user });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to update profile.";
      const status = msg.toLowerCase().includes("taken")
        ? 409
        : msg.toLowerCase().includes("username") || msg.toLowerCase().includes("password")
          ? 400
          : 500;
      res.status(status).json({ error: msg });
    }
  });

  // Protected: Bootstrap all saved user info, chats, memories, and workspace items
  router.get("/account/bootstrap", requireAuth, async (req: AuthRequest, res) => {
    const authUser = req.user!;
    if (!isAccountStoreConfigured()) {
      res.json({
        user: null,
        sessions: [],
        memories: [],
        workspaceItems: [],
        sqlSynced: false,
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
        listWorkspaceItems(authUser.uid),
      ]);
      res.json({ user, sessions, memories, workspaceItems, sqlSynced: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Unable to load account data.",
      });
    }
  });

  // Protected: Upsert a single chat session + messages
  router.put("/account/chats/:sessionId", requireAuth, async (req: AuthRequest, res) => {
    if (!isAccountStoreConfigured()) {
      res.json({ ok: true, sqlSynced: false });
      return;
    }
    const authUser = req.user!;
    const sessionId = String(req.params.sessionId || "").trim();
    const session = req.body as SqlChatSessionInput;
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
        error: err instanceof Error ? err.message : "Unable to save chat session.",
      });
    }
  });

  // Protected: Batch import guest sessions into SQL when logging in
  router.post("/account/chats/batch", requireAuth, async (req: AuthRequest, res) => {
    if (!isAccountStoreConfigured()) {
      res.json({ ok: true, sqlSynced: false });
      return;
    }
    const authUser = req.user!;
    const { sessions = [] } = (req.body ?? {}) as { sessions?: SqlChatSessionInput[] };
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
        error: err instanceof Error ? err.message : "Unable to import chats.",
      });
    }
  });

  // Protected: Delete a chat session
  router.delete("/account/chats/:sessionId", requireAuth, async (req: AuthRequest, res) => {
    if (!isAccountStoreConfigured()) {
      res.json({ ok: true, sqlSynced: false });
      return;
    }
    const authUser = req.user!;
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
        error: err instanceof Error ? err.message : "Unable to delete chat session.",
      });
    }
  });

  // Protected: Sync memories
  router.put("/account/memories", requireAuth, async (req: AuthRequest, res) => {
    if (!isAccountStoreConfigured()) {
      res.json({ ok: true, sqlSynced: false });
      return;
    }
    const authUser = req.user!;
    const { memories = [] } = (req.body ?? {}) as { memories?: SqlMemoryInput[] };
    if (!Array.isArray(memories)) {
      res.status(400).json({ error: "memories must be an array." });
      return;
    }
    try {
      await syncUserMemories(authUser.uid, memories);
      res.json({ ok: true, sqlSynced: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Unable to save memories.",
      });
    }
  });

  // Protected: Delete a memory
  router.delete("/account/memories/:memoryId", requireAuth, async (req: AuthRequest, res) => {
    if (!isAccountStoreConfigured()) {
      res.json({ ok: true, sqlSynced: false });
      return;
    }
    const authUser = req.user!;
    const memoryId = String(req.params.memoryId || "").trim();
    try {
      await deleteUserMemory(authUser.uid, memoryId);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Unable to delete memory.",
      });
    }
  });

  // Protected: Workspace items (resumes, documents, music, medical notes)
  router.get("/account/workspace/:workspace", requireAuth, async (req: AuthRequest, res) => {
    if (!isAccountStoreConfigured()) {
      res.json({ items: [], sqlSynced: false });
      return;
    }
    const authUser = req.user!;
    const workspace = String(req.params.workspace || "").trim().slice(0, 40);
    try {
      const items = await listWorkspaceItems(authUser.uid, workspace);
      res.json({ items, sqlSynced: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Unable to load workspace items.",
      });
    }
  });

  router.put(
    "/account/workspace/:workspace/:itemId",
    requireAuth,
    async (req: AuthRequest, res) => {
      if (!isAccountStoreConfigured()) {
        res.json({ ok: true, sqlSynced: false });
        return;
      }
      const authUser = req.user!;
      const workspace = String(req.params.workspace || "").trim().slice(0, 40);
      const itemId = String(req.params.itemId || "").trim().slice(0, 120);
      const { title = "Untitled", payload = {}, updatedAt } = (req.body ?? {}) as {
        title?: string;
        payload?: Record<string, unknown>;
        updatedAt?: number;
      };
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
          updatedAt: Number(updatedAt) || Date.now(),
        });
        res.json({ ok: true, sqlSynced: true });
      } catch (err) {
        if (err instanceof Error && err.message === "FORBIDDEN_RESOURCE") {
          res.status(403).json({ error: "Access denied to this workspace item." });
          return;
        }
        res.status(500).json({
          error: err instanceof Error ? err.message : "Unable to save workspace item.",
        });
      }
    }
  );

  router.delete(
    "/account/workspace/:workspace/:itemId",
    requireAuth,
    async (req: AuthRequest, res) => {
      if (!isAccountStoreConfigured()) {
        res.json({ ok: true, sqlSynced: false });
        return;
      }
      const authUser = req.user!;
      const itemId = String(req.params.itemId || "").trim().slice(0, 120);
      try {
        await deleteWorkspaceItem(authUser.uid, itemId);
        res.json({ ok: true });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : "Unable to delete workspace item.",
        });
      }
    }
  );

  return router;
}
