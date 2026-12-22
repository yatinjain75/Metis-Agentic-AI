import {
  Archive,
  AudioLines,
  FileSearch,
  Film,
  Image as ImageIcon,
  Languages,
  LogIn,
  Menu,
  MessageSquare,
  Moon,
  Network,
  Plus,
  Radio,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Workflow,
  X,
} from "lucide-react";
import { onIdTokenChanged } from "firebase/auth";
import {
  type ComponentType,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  AccountAuthModal,
  AccountProfileModal,
} from "./components/AccountAuthModal";
import { AgentStudio } from "./components/AgentStudio";
import { AnalyzeStudio } from "./components/AnalyzeStudio";
import { AudioStudio } from "./components/AudioStudio";
import { DeepResearchStudio } from "./components/DeepResearchStudio";
import { DialogueStudio } from "./components/DialogueStudio";
import { DownloadApkSection } from "./components/DownloadApkSection";
import {
  ImageEditorStudio,
  type IncomingEditorImage,
} from "./components/ImageEditorStudio";
import { ImageStudio } from "./components/ImageStudio";
import { LiveTranslateStudio } from "./components/LiveTranslateStudio";
import { LiveVoiceStudio } from "./components/LiveVoiceStudio";
import { DocumentSparkleIcon } from "./components/documents/DocumentIcon";
import { MedicalCrossPulseIcon } from "./components/medical/MedicalIcon";
import { MusicWaveIcon } from "./components/music/MusicIconAndPlayer";
import { ResumeSparkleIcon } from "./components/resume/ResumeIcon";

const ResumeStudioModule = lazy(
  () => import("./components/resume/ResumeStudioModule")
);

const MusicStudioModule = lazy(
  () => import("./components/music/MusicStudioModule")
);

const DocumentStudioModule = lazy(() =>
  import("./components/documents/DocumentStudioModule").then((m) => ({
    default: m.DocumentStudioModule,
  }))
);

const MedicalAssistanceModule = lazy(() =>
  import("./components/medical/MedicalAssistanceModule").then((m) => ({
    default: m.MedicalAssistanceModule,
  }))
);
import { AndroidServerConfigButton } from "./components/AndroidServerConfigButton";
import { MetisMark } from "./components/MetisMark";
import {
  OfflineIndicator,
  PWAInstallButton,
} from "./components/PWAInstallButton";
import { SearchMatchStudio } from "./components/SearchMatchStudio";
import { StudioGalleryDrawer } from "./components/StudioGalleryDrawer";
import { VideoStudio } from "./components/VideoStudio";
import {
  batchImportChatsToSqlApi,
  deleteChatSessionFromSqlApi,
  deleteMemoryFromSqlApi,
  fetchAccountBootstrapApi,
  saveChatSessionToSqlApi,
  setInMemoryAuthToken,
  syncGoogleAccountApi,
  syncMemoriesToSqlApi,
  type AccountUserProfile,
} from "./lib/accountApi";
import { formatTimeAgo } from "./lib/api";
import { auth, signOutMedicalAccount } from "./lib/firebase";
import { mergeGuestAndRemoteSessions } from "./lib/sessionMerge";
import type {
  ChatSession,
  GeneratedAsset,
  MemoryCategory,
  MemoryItem,
  StudioTab,
} from "./types/metis";

const SESSIONS_STORAGE_KEY = "metis_sessions_v1";
const MEMORIES_STORAGE_KEY = "metis_memories_v1";
const THEME_STORAGE_KEY = "metis_theme_v1";
const GUEST_MODE_KEY = "metis_guest_mode_v1";

function createFreshSession(): ChatSession {
  return {
    id: crypto.randomUUID(),
    title: "New dialogue",
    updatedAt: Date.now(),
    model: "gemini-3.1-flash-lite",
    thinkingLevel: "auto",
    useSearch: false,
    useUrlContext: false,
    systemInstruction: "",
    messages: [],
  };
}

function loadInitialSessions(): ChatSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Fallback to clean session
  }
  return [createFreshSession()];
}

function loadInitialMemories(): MemoryItem[] {
  try {
    const raw = localStorage.getItem(MEMORIES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Fallback to empty memory vault
  }
  return [];
}

const STUDIO_NAV: Array<{
  id: StudioTab;
  label: string;
  icon: ComponentType<{ className?: string }>;
}> = [
  { id: "dialogue", label: "Dialogue", icon: MessageSquare },
  {
    id: "resume",
    label: "Resume Studio",
    icon: ResumeSparkleIcon,
  },
  {
    id: "music",
    label: "Music Studio",
    icon: MusicWaveIcon,
  },
  {
    id: "documents",
    label: "Document Studio",
    icon: DocumentSparkleIcon,
  },
  {
    id: "medical",
    label: "Medical Assistance",
    icon: MedicalCrossPulseIcon,
  },
  { id: "voice", label: "Live Voice", icon: Radio },
  { id: "agent", label: "Agent & Memory", icon: Workflow },
  { id: "research", label: "Deep Research", icon: Sparkles },
  { id: "search", label: "Smart Search", icon: Network },
  { id: "translate", label: "Live Translate", icon: Languages },
  { id: "analyze", label: "Analyze Docs", icon: FileSearch },
  { id: "image", label: "Image Studio", icon: ImageIcon },
  { id: "image-editor", label: "Image Editor", icon: SlidersHorizontal },
  { id: "video", label: "Video Studio", icon: Film },
  { id: "audio", label: "Audio Studio", icon: AudioLines },
];

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem(THEME_STORAGE_KEY);
      if (stored === "light") return false;
      return true;
    } catch {
      return true;
    }
  });

  const [activeTab, setActiveTab] = useState<StudioTab>("dialogue");
  const [sessions, setSessions] = useState<ChatSession[]>(loadInitialSessions);
  const [activeSessionId, setActiveSessionId] = useState<string>(
    () => loadInitialSessions()[0].id
  );
  const [memories, setMemories] = useState<MemoryItem[]>(loadInitialMemories);
  const [assets, setAssets] = useState<GeneratedAsset[]>([]);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [studioPrefill, setStudioPrefill] = useState<{
    tab: StudioTab;
    prompt: string;
  } | null>(null);
  const [incomingAnalyzeMedia, setIncomingAnalyzeMedia] = useState<{
    dataUrl: string;
    mimeType: string;
    name: string;
  } | null>(null);
  const [incomingEditorImage, setIncomingEditorImage] =
    useState<IncomingEditorImage | null>(null);
  const [accountUser, setAccountUser] = useState<AccountUserProfile | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [guestMode, setGuestMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(GUEST_MODE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(GUEST_MODE_KEY) !== "1";
    } catch {
      return true;
    }
  });
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const authTokenRef = useRef<string | null>(null);
  const sqlHydratedRef = useRef<boolean>(false);
  const sessionsRef = useRef<ChatSession[]>(sessions);
  const activeSessionIdRef = useRef<string>(activeSessionId);
  const memoriesRef = useRef<MemoryItem[]>(memories);

  useEffect(() => {
    authTokenRef.current = authToken;
  }, [authToken]);

  useEffect(() => {
    sessionsRef.current = sessions;
  }, [sessions]);

  useEffect(() => {
    activeSessionIdRef.current = activeSessionId;
  }, [activeSessionId]);

  useEffect(() => {
    memoriesRef.current = memories;
  }, [memories]);

  const setPersistedGuestMode = useCallback((enabled: boolean) => {
    setGuestMode(enabled);
    try {
      localStorage.setItem(GUEST_MODE_KEY, enabled ? "1" : "0");
    } catch {
      // Ignore storage errors
    }
  }, []);

  const hydrateFromSql = useCallback(
    async (user: AccountUserProfile, token: string) => {
      sqlHydratedRef.current = false;
      setAccountUser(user);
      setAuthToken(token);
      setInMemoryAuthToken(token);
      setPersistedGuestMode(false);
      setAuthModalOpen(false);
      if (user.preferredTheme === "light") setDarkMode(false);
      else if (user.preferredTheme === "dark") setDarkMode(true);

      try {
        const payload = await fetchAccountBootstrapApi(token);
        if (payload.user) {
          setAccountUser(payload.user);
        }

        const remoteSessions = Array.isArray(payload.sessions)
          ? payload.sessions
          : [];

        // Merge with the latest local guest dialogues so zero messages,
        // attachments, or active dialogue context are ever lost on sign-in
        const { mergedSessions, sessionsToSync, preservedActiveSessionId } =
          mergeGuestAndRemoteSessions(
            sessionsRef.current,
            remoteSessions,
            activeSessionIdRef.current
          );

        if (mergedSessions.length > 0) {
          setSessions(mergedSessions);
          if (preservedActiveSessionId) {
            setActiveSessionId(preservedActiveSessionId);
          }
        }

        if (sessionsToSync.length > 0) {
          await batchImportChatsToSqlApi(token, sessionsToSync).catch(() => {});
        }

        const remoteMemories = Array.isArray(payload.memories)
          ? payload.memories
          : [];
        const seenMemContent = new Set(
          remoteMemories.map((m) => m.content.trim().toLowerCase())
        );
        const localOnlyMemories = memoriesRef.current.filter(
          (m) => !seenMemContent.has(m.content.trim().toLowerCase())
        );
        const mergedMemories = [...remoteMemories, ...localOnlyMemories].slice(
          0,
          80
        );
        if (mergedMemories.length > 0) {
          setMemories(mergedMemories);
        }
        if (localOnlyMemories.length > 0) {
          await syncMemoriesToSqlApi(token, mergedMemories).catch(() => {});
        }
      } catch {
        // Keep all current local guest sessions intact if remote hydration is unavailable
      } finally {
        sqlHydratedRef.current = true;
      }
    },
    [setPersistedGuestMode]
  );

  useEffect(() => {
    const unsubscribe = onIdTokenChanged(auth, async (fbUser) => {
      if (!fbUser) return;
      // Do not overwrite an active email/password session
      if (authTokenRef.current?.startsWith("metis_v1.")) return;

      try {
        // If already hydrated with a Firebase session, silently keep the refreshed token in sync
        if (authTokenRef.current) {
          const refreshedToken = await fbUser.getIdToken();
          if (refreshedToken && refreshedToken !== authTokenRef.current) {
            setAuthToken(refreshedToken);
            setInMemoryAuthToken(refreshedToken);
          }
          return;
        }

        // Initial session restore: force-refresh so an expired cached token is never sent
        const freshIdToken = await fbUser.getIdToken(true);
        const synced = await syncGoogleAccountApi(freshIdToken);
        await hydrateFromSql(synced.user, freshIdToken);
      } catch {
        // Ignore silent sync failures; user can still use Guest Mode or sign in
      }
    });
    return () => unsubscribe();
  }, [hydrateFromSql]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute("content", darkMode ? "#0B0D10" : "#F6F6F4");
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, darkMode ? "dark" : "light");
    } catch {
      // Ignore storage quota issues
    }
  }, [darkMode]);

  useEffect(() => {
    try {
      const lightSessions = sessions.slice(0, 20).map((s) => ({
        ...s,
        messages: s.messages.map((m) => ({
          ...m,
          attachments: m.attachments?.map((a) => ({
            ...a,
            data: "",
            previewUrl: undefined,
          })),
        })),
      }));
      localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(lightSessions));
    } catch {
      // Ignore storage quota issues
    }
  }, [sessions]);

  useEffect(() => {
    try {
      localStorage.setItem(
        MEMORIES_STORAGE_KEY,
        JSON.stringify(memories.slice(0, 60))
      );
    } catch {
      // Ignore storage quota issues
    }
  }, [memories]);

  useEffect(() => {
    const onAndroidBack = () => {
      if (profileModalOpen) {
        setProfileModalOpen(false);
        return;
      }
      if (authModalOpen) {
        setAuthModalOpen(false);
        return;
      }
      if (mobileNavOpen) {
        setMobileNavOpen(false);
        return;
      }
      if (galleryOpen) {
        setGalleryOpen(false);
        return;
      }
      if (activeTab !== "dialogue") {
        setActiveTab("dialogue");
      }
    };
    window.addEventListener("metis-android-back", onAndroidBack);
    return () => window.removeEventListener("metis-android-back", onAndroidBack);
  }, [profileModalOpen, authModalOpen, mobileNavOpen, galleryOpen, activeTab]);

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) || sessions[0];

  // Debounced SQL persistence for active chat session
  useEffect(() => {
    if (!authToken || !sqlHydratedRef.current) return;
    if (!activeSession || activeSession.messages.length === 0) return;
    const timer = window.setTimeout(() => {
      void saveChatSessionToSqlApi(authToken, activeSession).catch(() => {});
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [authToken, activeSession]);

  // Debounced SQL persistence for memories
  useEffect(() => {
    if (!authToken || !sqlHydratedRef.current) return;
    const timer = window.setTimeout(() => {
      void syncMemoriesToSqlApi(authToken, memories).catch(() => {});
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [authToken, memories]);

  const handleUpdateActiveSession = (
    updater: (prev: ChatSession) => ChatSession
  ) => {
    setSessions((prev) =>
      prev.map((s) => (s.id === activeSession.id ? updater(s) : s))
    );
  };

  const handleAddMemory = (
    category: MemoryCategory,
    content: string,
    source: MemoryItem["source"]
  ) => {
    const clean = content.trim();
    if (!clean) return;
    const normalized = clean.toLowerCase();

    setMemories((prev) => {
      const existing = prev.find(
        (m) => m.content.trim().toLowerCase() === normalized
      );
      if (existing) {
        return prev.map((m) =>
          m.id === existing.id
            ? {
                ...m,
                reinforcements: m.reinforcements + 1,
                updatedAt: Date.now(),
              }
            : m
        );
      }
      const next: MemoryItem = {
        id: crypto.randomUUID(),
        category,
        content: clean,
        source,
        reinforcements: 1,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      return [next, ...prev];
    });
  };

  const handleReinforceMemory = (id: string) => {
    setMemories((prev) =>
      prev.map((m) =>
        m.id === id
          ? { ...m, reinforcements: m.reinforcements + 1, updatedAt: Date.now() }
          : m
      )
    );
  };

  const handleDeleteMemory = (id: string) => {
    setMemories((prev) => prev.filter((m) => m.id !== id));
    if (authToken) {
      void deleteMemoryFromSqlApi(authToken, id).catch(() => {});
    }
  };

  const handleClearMemories = () => {
    setMemories([]);
    if (authToken) {
      void syncMemoriesToSqlApi(authToken, []).catch(() => {});
    }
  };

  const handleNewSession = () => {
    const fresh = createFreshSession();
    setSessions((prev) => [fresh, ...prev]);
    setActiveSessionId(fresh.id);
    setActiveTab("dialogue");
    setMobileNavOpen(false);
  };

  const handleDeleteSession = (id: string) => {
    setSessions((prev) => {
      const remaining = prev.filter((s) => s.id !== id);
      if (remaining.length === 0) {
        const fresh = createFreshSession();
        setActiveSessionId(fresh.id);
        return [fresh];
      }
      if (id === activeSessionId) {
        setActiveSessionId(remaining[0].id);
      }
      return remaining;
    });
    if (authToken) {
      void deleteChatSessionFromSqlApi(authToken, id).catch(() => {});
    }
  };

  const handleContinueAsGuest = () => {
    setPersistedGuestMode(true);
    setAuthModalOpen(false);
  };

  const handleSignOut = async () => {
    sqlHydratedRef.current = false;
    setAccountUser(null);
    setAuthToken(null);
    setInMemoryAuthToken(null);
    setProfileModalOpen(false);
    setPersistedGuestMode(true);
    if (auth.currentUser) {
      await signOutMedicalAccount().catch(() => {});
    }
  };

  const handleSaveAsset = (asset: GeneratedAsset) => {
    setAssets((prev) => [asset, ...prev]);
  };

  const handleJumpToStudio = (tab: StudioTab, prefillPrompt?: string) => {
    if (prefillPrompt) {
      setStudioPrefill({ tab, prompt: prefillPrompt });
    }
    setActiveTab(tab);
    setMobileNavOpen(false);
  };

  const handleSendToAnalyze = (
    dataUrl: string,
    mimeType: string,
    name: string
  ) => {
    setIncomingAnalyzeMedia({ dataUrl, mimeType, name });
    setActiveTab("analyze");
    setGalleryOpen(false);
  };

  const handleOpenInEditor = (
    dataUrl: string,
    mimeType: string,
    name: string
  ) => {
    if (dataUrl) {
      setIncomingEditorImage({ dataUrl, mimeType, name });
    }
    setActiveTab("image-editor");
    setGalleryOpen(false);
    setMobileNavOpen(false);
  };

  const activeStudioLabel =
    STUDIO_NAV.find((n) => n.id === activeTab)?.label || "Dialogue";

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#EFEFEC] dark:bg-[#0F1216] border-r border-neutral-200 dark:border-white/8">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-5 py-4">
        <button
          type="button"
          onClick={() => {
            setActiveTab("dialogue");
            setMobileNavOpen(false);
          }}
          className="inline-flex items-center gap-2.5 text-neutral-900 dark:text-white cursor-pointer"
        >
          <MetisMark className="w-6 h-6" />
          <span className="font-editorial text-xl font-semibold tracking-tight whitespace-nowrap">
            Metis
          </span>
        </button>

        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Primary New Session CTA */}
      <div className="px-4 pb-3">
        <button
          type="button"
          onClick={handleNewSession}
          className="w-full py-2.5 px-3.5 rounded-lg border border-neutral-300 dark:border-white/12 bg-white dark:bg-[#161A21] hover:border-amber-600/50 dark:hover:border-[#E5A93B]/50 text-xs font-semibold text-neutral-900 dark:text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4 text-amber-700 dark:text-[#E5A93B]" />
          <span>New Dialogue</span>
        </button>
      </div>

      {/* Scrollable Middle Area: Studios + Recent Dialogues */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {/* Multimodal Studios Navigation */}
        <nav aria-label="Metis Studios" className="px-3 py-2 space-y-0.5">
          <p className="px-2.5 pb-1.5 text-[11px] font-medium text-neutral-500 dark:text-neutral-500">
            Workspaces
          </p>
          {STUDIO_NAV.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const isBlueModule =
              item.id === "resume" ||
              item.id === "medical" ||
              item.id === "documents" ||
              item.id === "music";
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? isBlueModule
                      ? "bg-[#1D4ED8]/12 dark:bg-[#1D4ED8]/22 text-[#1D4ED8] dark:text-cyan-200 ring-1 ring-[#1D4ED8]/25 dark:ring-cyan-400/25 shadow-xs"
                      : "bg-white dark:bg-[#1A1F27] text-neutral-900 dark:text-white shadow-xs"
                    : "text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200/50 dark:hover:bg-white/[0.04]"
                }`}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isBlueModule
                        ? isActive
                          ? "text-[#1D4ED8] dark:text-cyan-300"
                          : "text-[#1D4ED8] dark:text-cyan-400/90"
                        : isActive
                          ? "text-amber-700 dark:text-[#E5A93B]"
                          : ""
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === "agent" && memories.length > 0 && (
                  <span className="font-mono text-[11px] text-neutral-500 tabular-nums">
                    {memories.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Recent Dialogue History */}
        <div className="px-3 pt-4 pb-3 border-t border-neutral-200/80 dark:border-white/8 mt-2">
          <p className="px-2.5 pb-2 text-[11px] font-medium text-neutral-500 dark:text-neutral-500">
            Recent Dialogues
          </p>
          <div className="space-y-0.5">
            {sessions.map((session) => {
              const selected =
                activeTab === "dialogue" && session.id === activeSession.id;
              return (
                <div
                  key={session.id}
                  className={`group flex items-center gap-1 rounded-lg px-2.5 py-2 transition-colors ${
                    selected
                      ? "bg-neutral-200/70 dark:bg-white/[0.08] text-neutral-900 dark:text-white"
                      : "text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200/40 dark:hover:bg-white/[0.04]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSessionId(session.id);
                      setActiveTab("dialogue");
                      setMobileNavOpen(false);
                    }}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <p className="text-xs font-medium truncate">
                      {session.title}
                    </p>
                    <p className="text-[11px] text-neutral-500 tabular-nums mt-0.5">
                      {formatTimeAgo(session.updatedAt)}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSession(session.id)}
                    aria-label={`Delete ${session.title}`}
                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-neutral-400 hover:text-red-600 dark:hover:text-red-400 transition-opacity cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Dedicated Download Android APK Section */}
      <DownloadApkSection />
    </div>
  );

  return (
    <div className="metis-app-shell flex bg-[#F6F6F4] dark:bg-[#0B0D10] text-[#14171D] dark:text-[#F2F3F5]">
      {/* Desktop Left Rail */}
      <aside className="hidden lg:block w-[264px] shrink-0 h-full metis-safe-sidebar">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[272px] max-w-[85vw] h-full metis-safe-sidebar bg-[#F6F6F4] dark:bg-[#0B0D10]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* Clean Top Workspace Bar */}
        <header className="shrink-0 min-h-14 py-2 metis-safe-header border-b border-neutral-200 dark:border-white/8 flex items-center justify-between gap-2 sm:gap-4 bg-[#F6F6F4]/90 dark:bg-[#0B0D10]/90 backdrop-blur-sm">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 -ml-1.5 sm:-ml-2 rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/60 dark:hover:bg-white/10 shrink-0 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-1.5 sm:gap-2 text-sm min-w-0">
              <span className="hidden sm:inline font-editorial font-semibold text-neutral-900 dark:text-white whitespace-nowrap shrink-0">
                Metis
              </span>
              <span
                className="hidden sm:inline text-neutral-400 dark:text-neutral-600"
                aria-hidden="true"
              >
                /
              </span>
              <span className="text-neutral-800 sm:text-neutral-600 dark:text-neutral-100 sm:dark:text-neutral-300 font-semibold sm:font-medium truncate">
                {activeStudioLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <AndroidServerConfigButton />
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setGalleryOpen(true)}
              aria-label="Asset Vault"
              title="Asset Vault"
              className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] hover:border-amber-600/40 dark:hover:border-[#E5A93B]/40 text-xs font-medium text-neutral-800 dark:text-neutral-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Archive className="w-3.5 h-3.5 text-amber-700 dark:text-[#E5A93B] shrink-0" />
              <span className="hidden sm:inline">Asset Vault</span>
              {assets.length > 0 && (
                <span className="font-mono text-[11px] text-neutral-500 tabular-nums">
                  {assets.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={
                darkMode ? "Switch to light theme" : "Switch to dark theme"
              }
              className="p-2 rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] text-neutral-700 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white transition-colors shrink-0 cursor-pointer"
            >
              {darkMode ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            {accountUser ? (
              <button
                type="button"
                onClick={() => setProfileModalOpen(true)}
                aria-label="Open account profile"
                className="inline-flex items-center gap-2 pl-1.5 pr-1.5 sm:pr-2.5 py-1 rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13161B] hover:border-[#1D4ED8]/50 dark:hover:border-cyan-400/50 text-xs font-medium text-neutral-800 dark:text-neutral-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="w-6 h-6 rounded-md bg-[#1D4ED8] text-white text-[11px] font-semibold inline-flex items-center justify-center uppercase shrink-0">
                  {(accountUser.displayName || accountUser.email || "U")
                    .trim()
                    .slice(0, 2)}
                </span>
                <span className="hidden sm:inline max-w-[130px] truncate">
                  {accountUser.username
                    ? `@${accountUser.username}`
                    : accountUser.displayName || accountUser.email}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                aria-label="Sign In"
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </header>

        {/* Active Studio Viewport */}
        <main className="flex-1 min-h-0 overflow-hidden metis-safe-main">
          {activeTab === "dialogue" && (
            <DialogueStudio
              session={activeSession}
              memories={memories}
              onUpdateSession={handleUpdateActiveSession}
              onAddMemory={handleAddMemory}
              onJumpToStudio={handleJumpToStudio}
              onSaveAsset={handleSaveAsset}
            />
          )}
          {activeTab === "resume" && (
            <Suspense
              fallback={
                <div className="h-full w-full flex flex-col items-center justify-center gap-3 bg-[#F7FAFF] dark:bg-[#070B14] text-slate-600 dark:text-slate-300">
                  <ResumeSparkleIcon className="w-8 h-8 text-[#1D4ED8] dark:text-cyan-400 animate-pulse" />
                  <p className="text-sm font-medium">
                    Loading Metis Resume Studio…
                  </p>
                </div>
              }
            >
              <ResumeStudioModule />
            </Suspense>
          )}
          {activeTab === "music" && (
            <Suspense
              fallback={
                <div className="h-full w-full flex flex-col items-center justify-center gap-3 bg-[#070B14] text-slate-300">
                  <MusicWaveIcon className="w-8 h-8 text-cyan-400 animate-pulse" />
                  <p className="text-sm font-medium">
                    Loading Metis Music Studio…
                  </p>
                </div>
              }
            >
              <MusicStudioModule />
            </Suspense>
          )}
          {activeTab === "documents" && (
            <Suspense
              fallback={
                <div className="h-full w-full flex flex-col items-center justify-center gap-3 bg-[#F7FAFF] dark:bg-[#070B14] text-slate-600 dark:text-slate-300">
                  <DocumentSparkleIcon className="w-8 h-8 text-[#1D4ED8] dark:text-cyan-400 animate-pulse" />
                  <p className="text-sm font-medium">
                    Loading Metis Document Studio…
                  </p>
                </div>
              }
            >
              <DocumentStudioModule sessions={sessions} />
            </Suspense>
          )}
          {activeTab === "medical" && (
            <Suspense
              fallback={
                <div className="h-full w-full flex flex-col items-center justify-center gap-3 bg-[#F8FAFF] dark:bg-[#090D16] text-slate-600 dark:text-slate-300">
                  <MedicalCrossPulseIcon className="w-8 h-8 text-[#1D4ED8] dark:text-cyan-400 animate-pulse" />
                  <p className="text-sm font-medium">
                    Loading Metis Medical Assistance…
                  </p>
                </div>
              }
            >
              <MedicalAssistanceModule />
            </Suspense>
          )}
          {activeTab === "voice" && (
            <LiveVoiceStudio
              memories={memories}
              onAddMemory={handleAddMemory}
              onJumpToStudio={handleJumpToStudio}
            />
          )}
          {activeTab === "agent" && (
            <AgentStudio
              memories={memories}
              onAddMemory={handleAddMemory}
              onReinforceMemory={handleReinforceMemory}
              onDeleteMemory={handleDeleteMemory}
              onClearMemories={handleClearMemories}
              onJumpToStudio={handleJumpToStudio}
            />
          )}
          {activeTab === "research" && <DeepResearchStudio />}
          {activeTab === "search" && (
            <SearchMatchStudio
              memories={memories}
              assets={assets}
              onSendToAnalyze={handleSendToAnalyze}
            />
          )}
          {activeTab === "translate" && <LiveTranslateStudio />}
          {activeTab === "image" && (
            <ImageStudio
              prefillPrompt={
                studioPrefill?.tab === "image"
                  ? studioPrefill.prompt
                  : undefined
              }
              onSaveAsset={handleSaveAsset}
              onSendToAnalyze={handleSendToAnalyze}
              onOpenInEditor={handleOpenInEditor}
            />
          )}
          {activeTab === "image-editor" && (
            <ImageEditorStudio
              incomingImage={incomingEditorImage}
              onClearIncoming={() => setIncomingEditorImage(null)}
              recentImageAssets={assets.filter((a) => a.kind === "image")}
              onSaveAsset={handleSaveAsset}
              onSendToAnalyze={handleSendToAnalyze}
            />
          )}
          {activeTab === "video" && (
            <VideoStudio
              prefillPrompt={
                studioPrefill?.tab === "video"
                  ? studioPrefill.prompt
                  : undefined
              }
              onSaveAsset={handleSaveAsset}
              onSendToAnalyze={handleSendToAnalyze}
            />
          )}
          {activeTab === "audio" && (
            <AudioStudio
              prefillPrompt={
                studioPrefill?.tab === "audio"
                  ? studioPrefill.prompt
                  : undefined
              }
              onSaveAsset={handleSaveAsset}
              onSendToAnalyze={handleSendToAnalyze}
            />
          )}
          {activeTab === "analyze" && (
            <AnalyzeStudio
              incomingMedia={incomingAnalyzeMedia}
              onClearIncoming={() => setIncomingAnalyzeMedia(null)}
              onSaveAsset={handleSaveAsset}
            />
          )}
        </main>
      </div>

      {/* Asset Vault Slide-Over */}
      <StudioGalleryDrawer
        open={galleryOpen}
        assets={assets}
        onClose={() => setGalleryOpen(false)}
        onDelete={(id) =>
          setAssets((prev) => prev.filter((item) => item.id !== id))
        }
        onInspectInAnalyze={(asset) =>
          handleSendToAnalyze(asset.dataUrl, asset.mimeType, asset.title)
        }
        onOpenInEditor={(asset) =>
          handleOpenInEditor(asset.dataUrl, asset.mimeType, asset.title)
        }
      />

      <AccountAuthModal
        open={authModalOpen}
        guestMode={guestMode}
        guestDialogueCount={
          sessions.filter(
            (s) => s.messages.length > 0 || s.systemInstruction.trim().length > 0
          ).length
        }
        onToggleGuestMode={setPersistedGuestMode}
        onClose={() => setAuthModalOpen(false)}
        onContinueAsGuest={handleContinueAsGuest}
        onAuthenticated={(user, token) => {
          void hydrateFromSql(user, token);
        }}
      />

      <AccountProfileModal
        open={profileModalOpen}
        user={accountUser}
        token={authToken}
        chatCount={sessions.filter((s) => s.messages.length > 0).length}
        memoryCount={memories.length}
        onClose={() => setProfileModalOpen(false)}
        onUpdated={(updated) => setAccountUser(updated)}
        onSignOut={() => {
          void handleSignOut();
        }}
      />

      <OfflineIndicator />
    </div>
  );
}
