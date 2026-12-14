import React, { useCallback, useEffect, useRef, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import {
  AudioWaveform,
  Bot,
  Disc3,
  Drum,
  FileText,
  FolderOpen,
  LayoutDashboard,
  Mic,
  Music,
  Piano,
  Radio,
  Settings,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { auth, signInWithGoogle, signOutMedicalAccount } from "../../lib/firebase";
import { fetchMusicLibrary, resolveTrackAudioSrc } from "../../lib/musicApi";
import {
  ensureMusicWorkspaceRoot,
  syncMusicFolderToCloud,
  syncMusicProjectToCloud,
} from "../../lib/musicStore";
import {
  DEFAULT_MUSIC_SETTINGS,
  type MusicFolderItem,
  type MusicSettings,
  type MusicStudioTab,
  type MusicTrackItem,
  type VisualizerMode,
} from "../../types/music";
import {
  ExportFormatModal,
  MusicWaveIcon,
  PersistentTransportBar,
} from "./MusicIconAndPlayer";
import {
  AiMusicAssistantPanel,
  AiMusicGeneratorView,
  MusicDashboardView,
} from "./MusicDashboardAndGeneratorViews";
import { AiVocalStudioView, LyricsStudioView } from "./LyricsAndVocalViews";
import { InstrumentStudioView, SongComposerView } from "./ComposerAndInstrumentViews";
import { AudioEditorView, BeatMakerView } from "./AudioEditorAndBeatViews";
import {
  MixingMasteringView,
  MusicSettingsView,
  MyMusicLibraryView,
  SoundEffectsView,
} from "./MasteringSfxLibraryViews";

const SETTINGS_STORAGE_KEY = "metis_music_studio_settings_v1";

const STUDIO_SECTIONS: Array<{
  id: MusicStudioTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "dashboard", label: "Music Dashboard", shortLabel: "Dashboard", icon: LayoutDashboard },
  { id: "generator", label: "AI Music Generator", shortLabel: "Generator", icon: Sparkles },
  { id: "composer", label: "Song Composer", shortLabel: "Composer", icon: Music },
  { id: "lyrics", label: "Lyrics Studio", shortLabel: "Lyrics", icon: FileText },
  { id: "vocals", label: "AI Vocal Studio", shortLabel: "Vocals", icon: Mic },
  { id: "instruments", label: "Instrument Studio", shortLabel: "Instruments", icon: Piano },
  { id: "editor", label: "Audio Editor", shortLabel: "DAW Editor", icon: SlidersHorizontal },
  { id: "beats", label: "Beat Maker", shortLabel: "Beat Maker", icon: Drum },
  { id: "mastering", label: "Mixing & Mastering", shortLabel: "Mastering", icon: Disc3 },
  { id: "sfx", label: "Sound Effects", shortLabel: "SFX", icon: Radio },
  { id: "library", label: "My Music Library", shortLabel: "Library", icon: FolderOpen },
  { id: "settings", label: "Music Settings", shortLabel: "Settings", icon: Settings },
];

export default function MusicStudioModule() {
  const [activeTab, setActiveTab] = useState<MusicStudioTab>("dashboard");
  const [tracks, setTracks] = useState<MusicTrackItem[]>([]);
  const [folders, setFolders] = useState<MusicFolderItem[]>([]);
  const [loadingVault, setLoadingVault] = useState(true);
  const [assistantOpen, setAssistantOpen] = useState(false);

  // Settings
  const [settings, setSettings] = useState<MusicSettings>(() => {
    try {
      const saved = localStorage.getItem(SETTINGS_STORAGE_KEY);
      return saved ? { ...DEFAULT_MUSIC_SETTINGS, ...JSON.parse(saved) } : DEFAULT_MUSIC_SETTINGS;
    } catch {
      return DEFAULT_MUSIC_SETTINGS;
    }
  });
  const [visualizerMode, setVisualizerMode] = useState<VisualizerMode>(
    settings.defaultVisualizerMode
  );

  // Shared Studio Audio Engine
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [activeTrack, setActiveTrack] = useState<MusicTrackItem | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.88);
  const [muted, setMuted] = useState(false);
  const [exportTrack, setExportTrack] = useState<MusicTrackItem | null>(null);

  // Cross-section handoffs
  const [generatorLyrics, setGeneratorLyrics] = useState<string>("");
  const [vocalHandoff, setVocalHandoff] = useState<{
    lyrics: string;
    title: string;
    language: string;
  } | null>(null);
  const [composerTrack, setComposerTrack] = useState<MusicTrackItem | null>(null);
  const [editorTrack, setEditorTrack] = useState<MusicTrackItem | null>(null);
  const [masterTrack, setMasterTrack] = useState<MusicTrackItem | null>(null);

  // Optional Firebase Cloud Sync
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [cloudSyncStatus, setCloudSyncStatus] = useState("");

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setCloudUser(u);
      if (u) {
        ensureMusicWorkspaceRoot(u.uid, u.displayName).catch(() => {});
      }
    });
    return () => unsub();
  }, []);

  const refreshLibrary = useCallback(async () => {
    try {
      const data = await fetchMusicLibrary();
      setFolders(data.folders);
      setTracks(data.tracks);
      if (cloudUser && settings.autoCloudSync) {
        data.folders.slice(0, 8).forEach((f) => {
          syncMusicFolderToCloud(cloudUser.uid, f).catch(() => {});
        });
      }
    } catch {
      // handled gracefully
    } finally {
      setLoadingVault(false);
    }
  }, [cloudUser, settings.autoCloudSync]);

  useEffect(() => {
    refreshLibrary();
  }, [refreshLibrary]);

  const handleSettingsChange = (next: MusicSettings) => {
    setSettings(next);
    setVisualizerMode(next.defaultVisualizerMode);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const syncTrackIfSignedIn = useCallback(
    (track: MusicTrackItem) => {
      if (cloudUser && settings.autoCloudSync) {
        syncMusicProjectToCloud(cloudUser.uid, track)
          .then(() => setCloudSyncStatus(`Synced "${track.title}" to Firebase`))
          .catch(() => {});
      }
    },
    [cloudUser, settings.autoCloudSync]
  );

  const handleTrackCreated = useCallback(
    (track: MusicTrackItem) => {
      setTracks((prev) => [track, ...prev.filter((t) => t.id !== track.id)]);
      syncTrackIfSignedIn(track);
    },
    [syncTrackIfSignedIn]
  );

  const handleTracksCreated = useCallback(
    (newTracks: MusicTrackItem[]) => {
      setTracks((prev) => {
        const ids = new Set(newTracks.map((t) => t.id));
        return [...newTracks, ...prev.filter((t) => !ids.has(t.id))];
      });
      newTracks.forEach(syncTrackIfSignedIn);
    },
    [syncTrackIfSignedIn]
  );

  const handlePlayTrack = useCallback(
    (track: MusicTrackItem) => {
      const el = audioRef.current;
      const src = resolveTrackAudioSrc(track);
      if (!el || !src) return;
      if (activeTrack?.id === track.id) {
        if (isPlaying) {
          el.pause();
        } else {
          el.play().catch(() => {});
        }
        return;
      }
      setActiveTrack(track);
      setCurrentTime(0);
      setDuration(track.durationSec || 0);
      el.src = src;
      el.volume = muted ? 0 : volume;
      el.play().catch(() => {});
    },
    [activeTrack?.id, isPlaying, muted, volume]
  );

  const handleTogglePlay = () => {
    const el = audioRef.current;
    if (!el || !activeTrack) return;
    if (isPlaying) el.pause();
    else el.play().catch(() => {});
  };

  const handleSeek = (sec: number) => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = sec;
    setCurrentTime(sec);
  };

  const handleVolumeChange = (val: number) => {
    setVolume(val);
    setMuted(val === 0);
    if (audioRef.current) audioRef.current.volume = val;
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (audioRef.current) audioRef.current.volume = next ? 0 : volume;
  };

  const handleSignInCloud = async () => {
    try {
      const user = await signInWithGoogle();
      await ensureMusicWorkspaceRoot(user.uid, user.displayName);
      setCloudSyncStatus("Connected to Firebase Cloud Sync");
      tracks.slice(0, 10).forEach((t) => {
        syncMusicProjectToCloud(user.uid, t).catch(() => {});
      });
    } catch {
      setCloudSyncStatus("Cloud sign-in cancelled or unavailable.");
    }
  };

  const handleSignOutCloud = async () => {
    await signOutMedicalAccount();
    setCloudSyncStatus("Disconnected from Cloud Sync");
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#070B14] text-slate-100">
      {/* Shared Hidden Audio Element */}
      <audio
        ref={audioRef}
        crossOrigin="anonymous"
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
      />

      {/* Top Music Studio Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/90 bg-[#080E1C]/95 px-4 py-3 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-lg shadow-blue-600/25">
            <MusicWaveIcon className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold tracking-wide text-white">
                METIS MUSIC STUDIO
              </h1>
              <span className="hidden text-[11px] text-cyan-400 sm:inline">
                · Imagine. Compose. Create. Experience.
              </span>
            </div>
            <p className="text-[11px] text-slate-400 tabular-nums">
              {loadingVault
                ? "Loading audio vault..."
                : `${tracks.length} projects · Real stereo DSP, FFmpeg DAW, Tone.js & MIDI`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("generator")}
            className="hidden items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 sm:inline-flex"
          >
            <AudioWaveform className="h-3.5 w-3.5" />
            New Track
          </button>
          <button
            type="button"
            onClick={() => setAssistantOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              assistantOpen
                ? "border-cyan-400 bg-cyan-500/20 text-white"
                : "border-slate-700 bg-slate-900 text-slate-200 hover:border-cyan-400/60"
            }`}
          >
            <Bot className="h-3.5 w-3.5 text-cyan-400" />
            AI Music Assistant
          </button>
        </div>
      </header>

      {/* Mobile Horizontal Sub-Nav */}
      <div className="flex gap-1 overflow-x-auto border-b border-slate-800/80 bg-[#091020] px-3 py-2 lg:hidden">
        {STUDIO_SECTIONS.map((sec) => {
          const Icon = sec.icon;
          const active = activeTab === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => setActiveTab(sec.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                active
                  ? "bg-blue-600 text-white"
                  : "text-slate-400 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {sec.shortLabel}
            </button>
          );
        })}
      </div>

      {/* Main Studio Body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop Studio Left Sub-Sidebar (12 Workspaces) */}
        <nav className="hidden w-56 shrink-0 flex-col border-r border-slate-800/90 bg-[#080E1C] p-3 lg:flex overflow-y-auto">
          <p className="px-2.5 pb-2 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
            Production Suite
          </p>
          <div className="space-y-0.5">
            {STUDIO_SECTIONS.map((sec) => {
              const Icon = sec.icon;
              const active = activeTab === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveTab(sec.id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                    active
                      ? "bg-gradient-to-r from-blue-600 to-blue-700 text-white shadow-sm shadow-blue-600/30"
                      : "text-slate-300 hover:bg-slate-800/60 hover:text-white"
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${active ? "text-cyan-200" : "text-slate-400"}`} />
                  <span className="truncate">{sec.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Active Workspace Canvas */}
        <section
          aria-label="Music Studio Workspace"
          className="min-w-0 flex-1 overflow-y-auto p-4 md:p-6"
        >
          <div className="mx-auto max-w-6xl pb-6">
            {activeTab === "dashboard" && (
              <MusicDashboardView
                tracks={tracks}
                activeTrack={activeTrack}
                audioEl={audioRef.current}
                isPlaying={isPlaying}
                visualizerMode={visualizerMode}
                onChangeVisualizerMode={setVisualizerMode}
                onNavigate={setActiveTab}
                onPlayTrack={handlePlayTrack}
                onOpenExport={setExportTrack}
                onOpenInEditor={(t) => {
                  setEditorTrack(t);
                  setActiveTab("editor");
                }}
              />
            )}

            {activeTab === "generator" && (
              <AiMusicGeneratorView
                settings={settings}
                initialLyrics={generatorLyrics}
                onClearInitialLyrics={() => setGeneratorLyrics("")}
                onTracksCreated={handleTracksCreated}
                onPlayTrack={handlePlayTrack}
                onOpenExport={setExportTrack}
                onOpenInComposer={(t) => {
                  setComposerTrack(t);
                  setActiveTab("composer");
                }}
                onOpenInEditor={(t) => {
                  setEditorTrack(t);
                  setActiveTab("editor");
                }}
                activeTrack={activeTrack}
                isPlaying={isPlaying}
              />
            )}

            {activeTab === "composer" && (
              <SongComposerView
                initialTrack={composerTrack}
                onClearInitial={() => setComposerTrack(null)}
                onTrackCreated={handleTrackCreated}
                onPlayTrack={handlePlayTrack}
                onOpenExport={setExportTrack}
                activeTrack={activeTrack}
                isPlaying={isPlaying}
              />
            )}

            {activeTab === "lyrics" && (
              <LyricsStudioView
                onConvertLyricsToSong={(lyr) => {
                  setGeneratorLyrics(lyr);
                  setActiveTab("generator");
                }}
                onSendLyricsToVocals={(lyr, title, language) => {
                  setVocalHandoff({ lyrics: lyr, title, language });
                  setActiveTab("vocals");
                }}
              />
            )}

            {activeTab === "vocals" && (
              <AiVocalStudioView
                tracks={tracks}
                initialLyrics={vocalHandoff?.lyrics}
                initialTitle={vocalHandoff?.title}
                initialLanguage={vocalHandoff?.language}
                onClearInitial={() => setVocalHandoff(null)}
                onTrackCreated={handleTrackCreated}
                onPlayTrack={handlePlayTrack}
                onOpenExport={setExportTrack}
                activeTrack={activeTrack}
                isPlaying={isPlaying}
              />
            )}

            {activeTab === "instruments" && (
              <InstrumentStudioView
                onTrackCreated={handleTrackCreated}
                onPlayTrack={handlePlayTrack}
                onOpenExport={setExportTrack}
                activeTrack={activeTrack}
                isPlaying={isPlaying}
              />
            )}

            {activeTab === "editor" && (
              <AudioEditorView
                tracks={tracks}
                initialTrack={editorTrack}
                onClearInitial={() => setEditorTrack(null)}
                onTrackCreated={handleTrackCreated}
                onPlayTrack={handlePlayTrack}
                onOpenExport={setExportTrack}
                activeTrack={activeTrack}
                isPlaying={isPlaying}
              />
            )}

            {activeTab === "beats" && (
              <BeatMakerView
                onTrackCreated={handleTrackCreated}
                onPlayTrack={handlePlayTrack}
                onOpenExport={setExportTrack}
              />
            )}

            {activeTab === "mastering" && (
              <MixingMasteringView
                tracks={tracks}
                initialTrack={masterTrack}
                onClearInitial={() => setMasterTrack(null)}
                onTrackCreated={handleTrackCreated}
                onPlayTrack={handlePlayTrack}
                onOpenExport={setExportTrack}
                activeTrack={activeTrack}
                isPlaying={isPlaying}
              />
            )}

            {activeTab === "sfx" && (
              <SoundEffectsView
                onTrackCreated={handleTrackCreated}
                onPlayTrack={handlePlayTrack}
                onOpenExport={setExportTrack}
                activeTrack={activeTrack}
                isPlaying={isPlaying}
              />
            )}

            {activeTab === "library" && (
              <MyMusicLibraryView
                tracks={tracks}
                folders={folders}
                activeTrack={activeTrack}
                isPlaying={isPlaying}
                onPlayTrack={handlePlayTrack}
                onOpenExport={setExportTrack}
                onOpenInEditor={(t) => {
                  setEditorTrack(t);
                  setActiveTab("editor");
                }}
                onOpenInComposer={(t) => {
                  setComposerTrack(t);
                  setActiveTab("composer");
                }}
                onOpenInMastering={(t) => {
                  setMasterTrack(t);
                  setActiveTab("mastering");
                }}
                onLibraryChanged={refreshLibrary}
                onNavigateGenerate={() => setActiveTab("generator")}
              />
            )}

            {activeTab === "settings" && (
              <MusicSettingsView
                settings={settings}
                onChangeSettings={handleSettingsChange}
                cloudUser={cloudUser}
                onSignInCloud={handleSignInCloud}
                onSignOutCloud={handleSignOutCloud}
                cloudSyncStatus={cloudSyncStatus}
              />
            )}
          </div>
        </section>

        {/* Collapsible AI Music Assistant */}
        {assistantOpen && (
          <AiMusicAssistantPanel
            activeTrack={activeTrack}
            onClose={() => setAssistantOpen(false)}
            onTrackCreated={handleTrackCreated}
            onPlayTrack={handlePlayTrack}
            onSendLyricsToVocals={(lyr) => {
              setVocalHandoff({
                lyrics: lyr,
                title: "Assistant Song",
                language: "English",
              });
              setActiveTab("vocals");
            }}
          />
        )}
      </div>

      {/* Persistent Studio Transport & Visualizer Bar */}
      <PersistentTransportBar
        track={activeTrack}
        audioRef={audioRef}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        volume={volume}
        muted={muted}
        visualizerMode={visualizerMode}
        onTogglePlay={handleTogglePlay}
        onSeek={handleSeek}
        onVolumeChange={handleVolumeChange}
        onToggleMute={handleToggleMute}
        onChangeVisualizerMode={setVisualizerMode}
        onOpenExport={setExportTrack}
        onOpenInEditor={(t) => {
          setEditorTrack(t);
          setActiveTab("editor");
        }}
      />

      {/* Multi-Format Export Modal */}
      {exportTrack && (
        <ExportFormatModal
          track={exportTrack}
          settings={settings}
          onClose={() => setExportTrack(null)}
        />
      )}
    </div>
  );
}
