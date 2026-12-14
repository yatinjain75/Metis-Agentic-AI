import {
  ArrowRight,
  AtSign,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
  X,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import {
  checkUsernameAvailableApi,
  completeAccountSetupApi,
  fetchOtpStatusApi,
  requestLoginOtpApi,
  requestSignupOtpApi,
  syncGoogleAccountApi,
  updateAccountProfileApi,
  verifyLoginOtpApi,
  verifySignupOtpApi,
  type AccountUserProfile,
} from "../lib/accountApi";
import { signInWithGoogle } from "../lib/firebase";
import { MetisMark } from "./MetisMark";

interface AccountAuthModalProps {
  open: boolean;
  guestMode: boolean;
  guestDialogueCount: number;
  onToggleGuestMode: (enabled: boolean) => void;
  onClose: () => void;
  onContinueAsGuest: () => void;
  onAuthenticated: (user: AccountUserProfile, token: string) => void;
}

export function AccountAuthModal({
  open,
  guestMode,
  guestDialogueCount,
  onToggleGuestMode,
  onClose,
  onContinueAsGuest,
  onAuthenticated,
}: AccountAuthModalProps) {
  const [mode, setMode] = useState<"login" | "signup">("login");

  // Login state (Step 1: username/email + password -> Step 2: OTP)
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginOtpSent, setLoginOtpSent] = useState(false);

  // Signup state (Step 1: email + name -> Step 2: OTP -> Step 3: choose unique username & password)
  const [signupEmail, setSignupEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [roleTitle, setRoleTitle] = useState("");
  const [signupOtpSent, setSignupOtpSent] = useState(false);

  // Shared OTP state
  const [otpCode, setOtpCode] = useState("");
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpNotice, setOtpNotice] = useState<string | null>(null);

  // Post-signup Step 3: Choose unique username & set password
  const [pendingSetup, setPendingSetup] = useState<{
    user: AccountUserProfile;
    token: string;
  } | null>(null);
  const [setupUsername, setSetupUsername] = useState("");
  const [setupPassword, setSetupPassword] = useState("");
  const [setupConfirmPassword, setSetupConfirmPassword] = useState("");
  const [usernameStatus, setUsernameStatus] = useState<{
    checking: boolean;
    available: boolean | null;
    reason?: string;
  }>({ checking: false, available: null });

  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [otpConfigured, setOtpConfigured] = useState<boolean>(true);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void fetchOtpStatusApi().then((res) => {
      if (!cancelled) setOtpConfigured(res.configured);
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setOtpCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpCooldown]);

  // Debounced live unique username availability check during post-signup setup
  useEffect(() => {
    if (!pendingSetup) return;
    const clean = setupUsername.trim().toLowerCase().replace(/^@+/, "");
    if (!clean) {
      setUsernameStatus({ checking: false, available: null });
      return;
    }
    setUsernameStatus({ checking: true, available: null });
    const timer = window.setTimeout(async () => {
      try {
        const res = await checkUsernameAvailableApi(pendingSetup.token, clean);
        setUsernameStatus({
          checking: false,
          available: res.available,
          reason: res.reason,
        });
      } catch {
        setUsernameStatus({ checking: false, available: null });
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [pendingSetup, setupUsername]);

  if (!open) return null;

  const resetTransient = () => {
    setError(null);
    setOtpNotice(null);
    setOtpCode("");
  };

  const handleRequestLoginOtp = async () => {
    setError(null);
    setOtpNotice(null);
    setBusy(true);
    try {
      const res = await requestLoginOtpApi({
        identifier: loginIdentifier,
        password: loginPassword,
      });
      setLoginOtpSent(true);
      setOtpCode("");
      setOtpCooldown(res.cooldownSeconds || 45);
      setOtpNotice(
        `A 6-digit login verification code was sent to ${res.maskedEmail}. Enter it below to finish signing in.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Invalid username or password."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRequestSignupOtp = async () => {
    setError(null);
    setOtpNotice(null);
    setBusy(true);
    try {
      const res = await requestSignupOtpApi(signupEmail);
      setSignupOtpSent(true);
      setOtpCode("");
      setOtpCooldown(res.cooldownSeconds || 45);
      setOtpNotice(
        `A 6-digit verification code was sent to ${res.maskedEmail}. Check your inbox and spam folder.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to send signup verification code."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    // Step 3: Complete unique username & password setup after OTP signup
    if (pendingSetup) {
      if (setupPassword.length < 8) {
        setError("Password must be at least 8 characters long.");
        return;
      }
      if (setupPassword !== setupConfirmPassword) {
        setError("Passwords do not match.");
        return;
      }
      setBusy(true);
      try {
        const res = await completeAccountSetupApi(pendingSetup.token, {
          username: setupUsername,
          password: setupPassword,
          displayName: displayName.trim() || pendingSetup.user.displayName,
        });
        const token = pendingSetup.token;
        setPendingSetup(null);
        setSetupPassword("");
        setSetupConfirmPassword("");
        setLoginPassword("");
        setOtpCode("");
        setSignupOtpSent(false);
        setLoginOtpSent(false);
        onAuthenticated(res.user, token);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to save your username and password."
        );
      } finally {
        setBusy(false);
      }
      return;
    }

    // Login flow (Credentials -> Mandatory OTP)
    if (mode === "login") {
      if (!loginOtpSent) {
        await handleRequestLoginOtp();
        return;
      }
      setBusy(true);
      try {
        const res = await verifyLoginOtpApi({
          identifier: loginIdentifier,
          code: otpCode.trim(),
        });
        setLoginPassword("");
        setOtpCode("");
        setLoginOtpSent(false);
        setOtpNotice(null);
        if (res.requiresAccountSetup) {
          setPendingSetup({ user: res.user, token: res.token });
          setSetupUsername(res.user.username || "");
        } else {
          onAuthenticated(res.user, res.token);
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Invalid verification code."
        );
      } finally {
        setBusy(false);
      }
      return;
    }

    // Signup flow (Email -> Mandatory OTP -> Choose Unique Username & Password)
    if (!signupOtpSent) {
      await handleRequestSignupOtp();
      return;
    }
    setBusy(true);
    try {
      const res = await verifySignupOtpApi({
        email: signupEmail,
        code: otpCode.trim(),
        displayName: displayName.trim() || undefined,
        roleTitle: roleTitle.trim() || undefined,
      });
      setOtpCode("");
      setOtpNotice(null);
      setSignupOtpSent(false);
      if (res.requiresAccountSetup) {
        setPendingSetup({ user: res.user, token: res.token });
        setSetupUsername(res.user.username || "");
        setSetupPassword("");
        setSetupConfirmPassword("");
      } else {
        onAuthenticated(res.user, res.token);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Invalid verification code."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setGoogleBusy(true);
    try {
      const fbUser = await signInWithGoogle();
      const idToken = await fbUser.getIdToken(true);
      const synced = await syncGoogleAccountApi(idToken);
      onAuthenticated(synced.user, idToken);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Google sign-in failed.";
      if (!msg.includes("popup-closed-by-user")) {
        setError(msg);
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="metis-auth-heading"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
    >
      <div className="relative w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-2xl bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-white/12 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in dialog"
          className="absolute right-3.5 top-3.5 p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="px-6 pt-6 pb-4 space-y-3 border-b border-slate-100 dark:border-white/8">
          <div className="inline-flex items-center gap-2.5">
            <MetisMark className="w-6 h-6" />
            <span className="font-editorial text-lg font-semibold text-slate-900 dark:text-white">
              Metis
            </span>
          </div>

          {pendingSetup ? (
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 mb-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Email verified via OTP</span>
              </div>
              <h2
                id="metis-auth-heading"
                className="font-editorial text-xl font-semibold text-slate-900 dark:text-white"
              >
                Choose your username &amp; password
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                We assigned you a unique username (<span className="font-mono">@{pendingSetup.user.username}</span>). Customize it below and set your password for future logins.
              </p>
            </div>
          ) : (
            <>
              <div>
                <h2
                  id="metis-auth-heading"
                  className="font-editorial text-xl font-semibold text-slate-900 dark:text-white"
                >
                  {mode === "login"
                    ? "Sign in with Username & OTP"
                    : "Sign up with Email OTP"}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {mode === "login"
                    ? "Enter your unique username and password, then confirm with a 6-digit email OTP."
                    : "Verify your email with a 6-digit OTP first, then choose your unique username and password."}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#131C31]">
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    resetTransient();
                  }}
                  className={`py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    mode === "login"
                      ? "bg-white dark:bg-[#1D4ED8] text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("signup");
                    resetTransient();
                  }}
                  className={`py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    mode === "signup"
                      ? "bg-white dark:bg-[#1D4ED8] text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  Sign Up
                </button>
              </div>
            </>
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-3.5">
          {pendingSetup ? (
            <>
              <div className="space-y-1">
                <label
                  htmlFor="setup-username"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Unique Username
                </label>
                <div className="relative">
                  <AtSign className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="setup-username"
                    type="text"
                    required
                    minLength={3}
                    maxLength={30}
                    autoComplete="username"
                    value={setupUsername}
                    onChange={(e) =>
                      setSetupUsername(
                        e.target.value
                          .toLowerCase()
                          .replace(/[^a-z0-9_]/g, "")
                          .slice(0, 30)
                      )
                    }
                    placeholder="your_unique_username"
                    className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#11192D] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40"
                  />
                </div>
                {usernameStatus.checking ? (
                  <p className="text-[11px] text-slate-400">
                    Checking availability…
                  </p>
                ) : usernameStatus.available === true ? (
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                    @{setupUsername} is available
                  </p>
                ) : usernameStatus.available === false ? (
                  <p className="text-[11px] text-red-600 dark:text-red-400">
                    {usernameStatus.reason || "Username unavailable."}
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-400">
                    3–30 lowercase letters, numbers, or underscores.
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="setup-password"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Set Password (min. 8 characters)
                </label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="setup-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-8 pr-9 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#11192D] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="setup-confirm-password"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="setup-confirm-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={setupConfirmPassword}
                    onChange={(e) => setSetupConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#11192D] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40"
                  />
                </div>
              </div>

              {error && (
                <p
                  role="alert"
                  className="p-2.5 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/25 text-xs text-red-700 dark:text-red-300 leading-relaxed"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy || usernameStatus.available === false}
                className="w-full py-2.5 px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                <span>Save Username &amp; Continue</span>
              </button>
            </>
          ) : (
            <>
              {mode === "signup" && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label
                        htmlFor="auth-display-name"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Full Name
                      </label>
                      <div className="relative">
                        <UserIcon className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="auth-display-name"
                          type="text"
                          required
                          disabled={signupOtpSent}
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="Alex Rivera"
                          className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#11192D] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40 disabled:opacity-65"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="auth-role"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Role (optional)
                      </label>
                      <input
                        id="auth-role"
                        type="text"
                        disabled={signupOtpSent}
                        value={roleTitle}
                        onChange={(e) => setRoleTitle(e.target.value)}
                        placeholder="Engineer, Student..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#11192D] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40 disabled:opacity-65"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="auth-signup-email"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Email Address
                      </label>
                      {signupOtpSent && (
                        <button
                          type="button"
                          onClick={() => {
                            setSignupOtpSent(false);
                            resetTransient();
                          }}
                          className="text-[11px] font-medium text-[#1D4ED8] dark:text-cyan-400 hover:underline cursor-pointer"
                        >
                          Change email
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="auth-signup-email"
                        type="email"
                        required
                        disabled={signupOtpSent}
                        autoComplete="email"
                        value={signupEmail}
                        onChange={(e) => setSignupEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#11192D] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40 disabled:opacity-65"
                      />
                    </div>
                  </div>
                </>
              )}

              {mode === "login" && (
                <>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="auth-login-identifier"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Username or Email
                      </label>
                      {loginOtpSent && (
                        <button
                          type="button"
                          onClick={() => {
                            setLoginOtpSent(false);
                            resetTransient();
                          }}
                          className="text-[11px] font-medium text-[#1D4ED8] dark:text-cyan-400 hover:underline cursor-pointer"
                        >
                          Change account
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <AtSign className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="auth-login-identifier"
                        type="text"
                        required
                        disabled={loginOtpSent}
                        autoComplete="username"
                        value={loginIdentifier}
                        onChange={(e) => setLoginIdentifier(e.target.value)}
                        placeholder="alex_rivera or you@example.com"
                        className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#11192D] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40 disabled:opacity-65"
                      />
                    </div>
                  </div>

                  {!loginOtpSent && (
                    <div className="space-y-1">
                      <label
                        htmlFor="auth-login-password"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Password
                      </label>
                      <div className="relative">
                        <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="auth-login-password"
                          type={showPassword ? "text" : "password"}
                          required
                          autoComplete="current-password"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full pl-8 pr-9 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#11192D] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={
                            showPassword ? "Hide password" : "Show password"
                          }
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                        >
                          {showPassword ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {((mode === "login" && loginOtpSent) ||
                (mode === "signup" && signupOtpSent)) && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="auth-otp-code"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      6-Digit Email OTP
                    </label>
                    <button
                      type="button"
                      disabled={busy || otpCooldown > 0}
                      onClick={() => {
                        if (mode === "login") {
                          void handleRequestLoginOtp();
                        } else {
                          void handleRequestSignupOtp();
                        }
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1D4ED8] dark:text-cyan-400 hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>
                        {otpCooldown > 0
                          ? `Resend in ${otpCooldown}s`
                          : "Resend OTP"}
                      </span>
                    </button>
                  </div>
                  <div className="relative">
                    <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="auth-otp-code"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      required
                      autoComplete="one-time-code"
                      value={otpCode}
                      onChange={(e) =>
                        setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                      }
                      placeholder="123456"
                      className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#11192D] text-sm font-mono tracking-[0.35em] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40"
                    />
                  </div>
                </div>
              )}

              {!otpConfigured && !error && (
                <p
                  role="status"
                  className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 text-xs text-amber-800 dark:text-amber-200 leading-relaxed"
                >
                  Email OTP delivery is not configured on this server yet (add{" "}
                  <code className="font-mono">RESEND_API_KEY</code> or{" "}
                  <code className="font-mono">SMTP_*</code> in{" "}
                  <code className="font-mono">.env</code>). Use{" "}
                  <strong>Continue with Google</strong> or{" "}
                  <strong>Continue without login</strong> below.
                </p>
              )}

              {otpNotice && !error && (
                <p
                  role="status"
                  className="p-2.5 rounded-xl bg-blue-50 dark:bg-[#1D4ED8]/15 border border-blue-200 dark:border-[#1D4ED8]/35 text-xs text-blue-800 dark:text-blue-200 leading-relaxed"
                >
                  {otpNotice}
                </p>
              )}

              {error && (
                <p
                  role="alert"
                  className="p-2.5 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/25 text-xs text-red-700 dark:text-red-300 leading-relaxed"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy || googleBusy}
                className="w-full py-2.5 px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ArrowRight className="w-4 h-4" />
                )}
                <span>
                  {mode === "login"
                    ? loginOtpSent
                      ? "Verify OTP & Sign In"
                      : "Continue & Send Login OTP"
                    : signupOtpSent
                      ? "Verify OTP & Continue"
                      : "Send Signup OTP"}
                </span>
              </button>

              <div className="relative py-1 flex items-center">
                <div className="flex-1 border-t border-slate-200 dark:border-white/10" />
                <span className="px-2.5 text-[11px] text-slate-400">or</span>
                <div className="flex-1 border-t border-slate-200 dark:border-white/10" />
              </div>

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={busy || googleBusy}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#11192D] hover:bg-slate-50 dark:hover:bg-[#16213B] text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {googleBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <span className="font-bold text-[#1D4ED8] dark:text-cyan-300">
                    G
                  </span>
                )}
                <span>Continue with Google</span>
              </button>

              {guestDialogueCount > 0 && (
                <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 rounded-xl px-3 py-2">
                  {guestDialogueCount === 1
                    ? "Your current guest dialogue will be preserved and synced when you sign in."
                    : `All ${guestDialogueCount} current guest dialogues will be preserved and synced when you sign in.`}
                </p>
              )}

              <div className="pt-1 border-t border-slate-100 dark:border-white/8 space-y-2.5">
                <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#11192D] border border-slate-200/80 dark:border-white/10">
                  <div className="min-w-0">
                    <label
                      htmlFor="metis-guest-mode-toggle"
                      className="block text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
                    >
                      Guest Mode
                    </label>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                      {guestMode
                        ? "Saved on this browser. Skip sign-in on future visits."
                        : "Stay signed out on this browser and keep dialogues locally."}
                    </p>
                  </div>
                  <button
                    id="metis-guest-mode-toggle"
                    type="button"
                    role="switch"
                    aria-checked={guestMode}
                    aria-label="Toggle Guest Mode"
                    onClick={() => onToggleGuestMode(!guestMode)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40 cursor-pointer ${
                      guestMode
                        ? "bg-[#1D4ED8]"
                        : "bg-slate-300 dark:bg-slate-700"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                        guestMode ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onContinueAsGuest}
                  className="w-full py-2 px-4 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors cursor-pointer"
                >
                  Continue without login
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}

interface AccountProfileModalProps {
  open: boolean;
  user: AccountUserProfile | null;
  token: string | null;
  chatCount: number;
  memoryCount: number;
  onClose: () => void;
  onUpdated: (user: AccountUserProfile) => void;
  onSignOut: () => void;
}

export function AccountProfileModal({
  open,
  user,
  token,
  chatCount,
  memoryCount,
  onClose,
  onUpdated,
  onSignOut,
}: AccountProfileModalProps) {
  const [username, setUsername] = useState(user?.username || "");
  const [displayName, setDisplayName] = useState(user?.displayName || "");
  const [roleTitle, setRoleTitle] = useState(user?.roleTitle || "");
  const [bio, setBio] = useState(user?.bio || "");
  const [newPassword, setNewPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && user) {
      setUsername(user.username || "");
      setDisplayName(user.displayName || "");
      setRoleTitle(user.roleTitle || "");
      setBio(user.bio || "");
      setNewPassword("");
      setError(null);
      setSaved(false);
    }
  }, [open, user]);

  if (!open || !user) return null;

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const res = await updateAccountProfileApi(token, {
        username: username.trim() || undefined,
        password: newPassword.length > 0 ? newPassword : undefined,
        displayName,
        roleTitle,
        bio,
      });
      onUpdated(res.user);
      setNewPassword("");
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2200);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="metis-profile-heading"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
    >
      <div className="relative w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-2xl bg-white dark:bg-[#0D1424] border border-slate-200 dark:border-white/12 shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-white/8 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2
              id="metis-profile-heading"
              className="font-editorial text-lg font-semibold text-slate-900 dark:text-white"
            >
              Account Profile
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {user.username ? `@${user.username} · ` : ""}
              {user.email} · {chatCount} chats · {memoryCount} memories
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-3.5">
          <div className="space-y-1">
            <label
              htmlFor="profile-username"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Unique Username
            </label>
            <div className="relative">
              <AtSign className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="profile-username"
                type="text"
                minLength={3}
                maxLength={30}
                value={username}
                onChange={(e) =>
                  setUsername(
                    e.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9_]/g, "")
                      .slice(0, 30)
                  )
                }
                placeholder="your_unique_username"
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#11192D] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="profile-name"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Full Name
            </label>
            <input
              id="profile-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#11192D] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="profile-role"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Role / Occupation
            </label>
            <input
              id="profile-role"
              type="text"
              value={roleTitle}
              onChange={(e) => setRoleTitle(e.target.value)}
              placeholder="Software Engineer, Researcher, Student..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#11192D] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="profile-bio"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Short Bio / Context
            </label>
            <textarea
              id="profile-bio"
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Optional background or preferences..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#11192D] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40 resize-none"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="profile-password"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              {user.hasPassword
                ? "Change Password (optional)"
                : "Set Login Password (optional, min. 8 chars)"}
            </label>
            <input
              id="profile-password"
              type="password"
              minLength={newPassword.length > 0 ? 8 : undefined}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Leave blank to keep current password"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#11192D] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40"
            />
          </div>

          {error && (
            <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
          )}

          <div className="flex items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/12 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              <span>{saved ? "Saved" : "Save Profile"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
