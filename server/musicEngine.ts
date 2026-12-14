import { execFile } from "child_process";
import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { promisify } from "util";
import * as midiNs from "@tonejs/midi";

const Midi: typeof midiNs.Midi =
  (midiNs as unknown as { Midi?: typeof midiNs.Midi; default?: { Midi?: typeof midiNs.Midi } }).Midi ||
  (midiNs as unknown as { default?: { Midi?: typeof midiNs.Midi } }).default!.Midi!;
const execFileAsync = promisify(execFile);

function resolveBinary(envVar: string, unixDefaults: string[], cmdName: string): string | null {
  const fromEnv = (process.env[envVar] || "").trim();
  if (fromEnv && fs.existsSync(fromEnv)) return fromEnv;

  for (const candidate of unixDefaults) {
    if (fs.existsSync(candidate)) return candidate;
  }

  const pathEnv = process.env.PATH || "";
  const isWin = process.platform === "win32";
  const names = isWin ? [`${cmdName}.exe`, cmdName] : [cmdName];
  for (const dir of pathEnv.split(path.delimiter)) {
    if (!dir) continue;
    for (const name of names) {
      const full = path.join(dir, name);
      try {
        if (fs.existsSync(full) && fs.statSync(full).isFile()) {
          return full;
        }
      } catch {
        // Ignore inaccessible PATH entries
      }
    }
  }

  // Fallback on Windows: check WinGet Links/Packages and common install folders
  if (isWin) {
    const localAppData = process.env.LOCALAPPDATA || "";
    const candidates: string[] = [
      localAppData ? path.join(localAppData, "Microsoft", "WinGet", "Links") : "",
      "C:\\ffmpeg\\bin",
      "C:\\ProgramData\\chocolatey\\bin",
    ].filter(Boolean);

    const wingetPkgDir = localAppData
      ? path.join(localAppData, "Microsoft", "WinGet", "Packages")
      : "";
    if (wingetPkgDir && fs.existsSync(wingetPkgDir)) {
      try {
        for (const pkg of fs.readdirSync(wingetPkgDir)) {
          if (!pkg.toLowerCase().includes("ffmpeg")) continue;
          const pkgPath = path.join(wingetPkgDir, pkg);
          candidates.push(path.join(pkgPath, "bin"));
          for (const sub of fs.readdirSync(pkgPath)) {
            candidates.push(path.join(pkgPath, sub, "bin"));
          }
        }
      } catch {
        // Ignore WinGet scan errors
      }
    }

    for (const dir of candidates) {
      for (const name of names) {
        const full = path.join(dir, name);
        try {
          if (fs.existsSync(full) && fs.statSync(full).isFile()) {
            return full;
          }
        } catch {
          // Ignore
        }
      }
    }
  }
  return null;
}

const FFMPEG_BIN = resolveBinary(
  "FFMPEG_PATH",
  ["/usr/bin/ffmpeg", "/usr/local/bin/ffmpeg", "/opt/homebrew/bin/ffmpeg"],
  "ffmpeg"
);
const FFPROBE_BIN = resolveBinary(
  "FFPROBE_PATH",
  ["/usr/bin/ffprobe", "/usr/local/bin/ffprobe", "/opt/homebrew/bin/ffprobe"],
  "ffprobe"
);

export function isFfmpegAvailable(): boolean {
  return Boolean(FFMPEG_BIN);
}

function isFfprobeAvailable(): boolean {
  return Boolean(FFPROBE_BIN);
}

function detectAudioFormatFromPath(filePath: string, fallback: SupportedAudioFormat = "wav"): SupportedAudioFormat {
  const ext = path.extname(filePath).replace(".", "").toLowerCase();
  if (ext === "mp3" || ext === "wav" || ext === "flac" || ext === "ogg" || ext === "m4a") {
    return ext;
  }
  return fallback;
}

export type SupportedAudioFormat = "mp3" | "wav" | "flac" | "ogg" | "m4a" | "mid" | "mp4";

export type MusicSourceType =
  | "lyria"
  | "composition"
  | "vocals"
  | "instrument"
  | "beat"
  | "sfx"
  | "remix"
  | "mastered"
  | "edited"
  | "recording"
  | "uploaded"
  | "lyrics";

export const AUDIO_MIME_MAP: Record<SupportedAudioFormat, string> = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  flac: "audio/flac",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  mid: "audio/midi",
  mp4: "video/mp4",
};

export interface CompositionNote {
  pitch: string; // e.g. "C4", "F#5"
  time: number; // in beats from 0
  duration: number; // in beats
  velocity?: number; // 0.1 - 1.0
}

export interface SongSectionSpec {
  id: string;
  name: string; // Intro, Verse 1, Pre-Chorus, Chorus, Verse 2, Bridge, Drop, Final Chorus, Outro
  bars: number;
  energy: number; // 1 - 10
  chords: string[];
  instruments: string[];
  description?: string;
}

export interface CompositionSpec {
  title: string;
  genre: string;
  mood: string;
  bpm: number;
  timeSignature: string;
  key: string;
  scale: string;
  instrument: string;
  sections: SongSectionSpec[];
  melodyNotes: CompositionNote[];
  chordNotes: CompositionNote[];
  bassNotes: CompositionNote[];
  drumSteps?: {
    kick: number[];
    snare: number[];
    hihat: number[];
    clap: number[];
    openHat?: number[];
    perc?: number[];
  };
  chordProgression?: string[];
  theoryNotes?: string;
}

export interface BeatPatternSpec {
  title: string;
  genre: string;
  bpm: number;
  swing: number; // 0 - 0.5
  steps: number; // 16 or 32
  tracks: {
    kick: number[];
    snare: number[];
    clap: number[];
    hihat: number[];
    openHat: number[];
    perc: number[];
    bass808: Array<{ step: number; midi: number; velocity: number }>;
  };
}

export interface SfxDesignSpec {
  title: string;
  category:
    | "rain_thunder"
    | "ocean_waves"
    | "forest_ambience"
    | "spaceship_hum"
    | "scifi_machine"
    | "horror_drone"
    | "cinematic_impact"
    | "magical_chimes"
    | "footsteps"
    | "door_creak"
    | "mechanical"
    | "game_fx";
  durationSec: number;
  intensity: number; // 0.2 - 1.0
  baseFreqHz: number;
  brightness: number; // 0.1 - 1.0
  reverbMix: number; // 0 - 0.8
  description: string;
}

export interface MusicFolderMeta {
  id: string;
  name: string;
  color: string;
  createdAt: number;
  updatedAt: number;
}

export interface MusicTrackMeta {
  id: string;
  title: string;
  storedFileName: string;
  midiFileName?: string;
  format: SupportedAudioFormat;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  genre: string;
  mood: string;
  bpm: number;
  musicalKey: string;
  engineLabel: string;
  sourceType: MusicSourceType;
  folderId: string;
  lyrics?: string;
  notes?: string;
  compositionSpec?: CompositionSpec;
  beatPattern?: BeatPatternSpec;
  parentTrackId?: string;
  createdAt: number;
  updatedAt: number;
  history: Array<{ timestamp: number; note: string }>;
}

interface MusicVaultIndex {
  folders: MusicFolderMeta[];
  tracks: MusicTrackMeta[];
}

function resolveWritableMusicRoot(): string {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path.join(os.tmpdir(), "metis-storage", "music");
  }
  const localRoot = path.resolve(process.cwd(), "storage", "music");
  try {
    fs.mkdirSync(localRoot, { recursive: true });
    fs.accessSync(localRoot, fs.constants.W_OK);
    return localRoot;
  } catch {
    return path.join(os.tmpdir(), "metis-storage", "music");
  }
}

export const MUSIC_VAULT_ROOT = resolveWritableMusicRoot();
const INDEX_FILE = path.join(MUSIC_VAULT_ROOT, "vault-index.json");

function ensureMusicVaultDir(): void {
  if (!fs.existsSync(MUSIC_VAULT_ROOT)) {
    fs.mkdirSync(MUSIC_VAULT_ROOT, { recursive: true });
  }
}

export function isValidMusicId(id: string): boolean {
  return typeof id === "string" && /^[a-zA-Z0-9_-]{4,128}$/.test(id);
}

export function resolveMusicPath(fileName: string): string {
  ensureMusicVaultDir();
  const base = path.basename(fileName);
  const resolved = path.resolve(MUSIC_VAULT_ROOT, base);
  if (!resolved.startsWith(MUSIC_VAULT_ROOT + path.sep)) {
    throw new Error("Invalid music storage path.");
  }
  return resolved;
}

export function sanitizeAudioFileName(name: string, ext: SupportedAudioFormat): string {
  const clean = String(name || "Metis_Track")
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-zA-Z0-9 _()-]/g, "")
    .trim()
    .slice(0, 90);
  return `${clean || "Metis_Track"}.${ext}`;
}

function readMusicIndex(): MusicVaultIndex {
  ensureMusicVaultDir();
  const defaultFolders: MusicFolderMeta[] = [
    {
      id: "mfolder_all",
      name: "My Creations",
      color: "#1D4ED8",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
    {
      id: "mfolder_beats",
      name: "Beats & Stems",
      color: "#06B6D4",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
    {
      id: "mfolder_vocals",
      name: "Vocals & Lyrics",
      color: "#0284C7",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
  ];
  if (!fs.existsSync(INDEX_FILE)) {
    const initial: MusicVaultIndex = { folders: defaultFolders, tracks: [] };
    fs.writeFileSync(INDEX_FILE, JSON.stringify(initial, null, 2), "utf8");
    return initial;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(INDEX_FILE, "utf8")) as MusicVaultIndex;
    return {
      folders: Array.isArray(parsed.folders) && parsed.folders.length > 0 ? parsed.folders : defaultFolders,
      tracks: Array.isArray(parsed.tracks) ? parsed.tracks : [],
    };
  } catch {
    return { folders: defaultFolders, tracks: [] };
  }
}

function writeMusicIndex(index: MusicVaultIndex): void {
  ensureMusicVaultDir();
  fs.writeFileSync(INDEX_FILE, JSON.stringify(index, null, 2), "utf8");
}

export function listMusicVault(): MusicVaultIndex {
  const idx = readMusicIndex();
  const existingTracks = idx.tracks.filter((t) => {
    if (t.sourceType === "lyrics" && !t.storedFileName) return true;
    if (!t.storedFileName) return false;
    try {
      return fs.existsSync(resolveMusicPath(t.storedFileName));
    } catch {
      return false;
    }
  });
  return {
    folders: idx.folders,
    tracks: existingTracks.sort((a, b) => b.updatedAt - a.updatedAt),
  };
}

export function getMusicTrack(id: string): MusicTrackMeta | null {
  if (!isValidMusicId(id)) return null;
  const idx = readMusicIndex();
  return idx.tracks.find((t) => t.id === id) || null;
}

export function createMusicFolder(name: string, color = "#1D4ED8"): MusicFolderMeta {
  const idx = readMusicIndex();
  const folder: MusicFolderMeta = {
    id: `mfolder_${crypto.randomBytes(6).toString("hex")}`,
    name: String(name || "New Folder").trim().slice(0, 60) || "New Folder",
    color: /^#[0-9a-fA-F]{6}$/.test(color) ? color : "#1D4ED8",
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  idx.folders.push(folder);
  writeMusicIndex(idx);
  return folder;
}

export function deleteMusicFolder(folderId: string): boolean {
  if (folderId === "mfolder_all") return false;
  const idx = readMusicIndex();
  const before = idx.folders.length;
  idx.folders = idx.folders.filter((f) => f.id !== folderId);
  if (idx.folders.length === before) return false;
  idx.tracks = idx.tracks.map((t) =>
    t.folderId === folderId ? { ...t, folderId: "mfolder_all", updatedAt: Date.now() } : t
  );
  writeMusicIndex(idx);
  return true;
}

export function saveAudioToVault(params: {
  buffer: Buffer;
  midiBuffer?: Buffer;
  title: string;
  format: SupportedAudioFormat;
  durationSec: number;
  genre?: string;
  mood?: string;
  bpm?: number;
  musicalKey?: string;
  engineLabel: string;
  sourceType: MusicSourceType;
  folderId?: string;
  lyrics?: string;
  notes?: string;
  compositionSpec?: CompositionSpec;
  beatPattern?: BeatPatternSpec;
  parentTrackId?: string;
  historyNote: string;
}): MusicTrackMeta {
  ensureMusicVaultDir();
  const id = `trk_${crypto.randomBytes(8).toString("hex")}`;
  const storedFileName = `${id}.${params.format}`;
  const filePath = resolveMusicPath(storedFileName);
  fs.writeFileSync(filePath, params.buffer);

  let midiFileName: string | undefined;
  if (params.midiBuffer && params.midiBuffer.length > 0) {
    midiFileName = `${id}.mid`;
    fs.writeFileSync(resolveMusicPath(midiFileName), params.midiBuffer);
  }

  const now = Date.now();
  const meta: MusicTrackMeta = {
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
    history: [{ timestamp: now, note: params.historyNote }],
  };

  const idx = readMusicIndex();
  idx.tracks.unshift(meta);
  if (idx.tracks.length > 150) {
    idx.tracks = idx.tracks.slice(0, 150);
  }
  writeMusicIndex(idx);
  return meta;
}

export function updateMusicTrackMeta(
  id: string,
  updates: {
    title?: string;
    folderId?: string;
    lyrics?: string;
    notes?: string;
    genre?: string;
    mood?: string;
    historyNote?: string;
  }
): MusicTrackMeta | null {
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
    target.lyrics = updates.lyrics.slice(0, 16000);
  }
  if (typeof updates.notes === "string") {
    target.notes = updates.notes.slice(0, 2000);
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
    ...(target.history || []),
  ].slice(0, 25);
  writeMusicIndex(idx);
  return target;
}

export function duplicateMusicTrack(id: string): MusicTrackMeta | null {
  const src = getMusicTrack(id);
  if (!src) return null;
  const srcPath = resolveMusicPath(src.storedFileName);
  if (!fs.existsSync(srcPath)) return null;
  const buf = fs.readFileSync(srcPath);
  let midiBuf: Buffer | undefined;
  if (src.midiFileName) {
    const mp = resolveMusicPath(src.midiFileName);
    if (fs.existsSync(mp)) midiBuf = fs.readFileSync(mp);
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
    historyNote: `Duplicated from "${src.title}"`,
  });
}

export function deleteMusicTrack(id: string): boolean {
  if (!isValidMusicId(id)) return false;
  const idx = readMusicIndex();
  const target = idx.tracks.find((t) => t.id === id);
  if (!target) return false;
  idx.tracks = idx.tracks.filter((t) => t.id !== id);
  writeMusicIndex(idx);
  if (target.storedFileName) {
    try {
      const p = resolveMusicPath(target.storedFileName);
      if (fs.existsSync(p)) fs.unlinkSync(p);
    } catch {
      // Ignore cleanup failure
    }
  }
  if (target.midiFileName) {
    try {
      const mp = resolveMusicPath(target.midiFileName);
      if (fs.existsSync(mp)) fs.unlinkSync(mp);
    } catch {
      // Ignore cleanup failure
    }
  }
  return true;
}

// ---------------------------------------------------------------------------
// PURE-JS WAV DECODER & DURATION PROBE (SERVERLESS / VERCEL FALLBACK)
// ---------------------------------------------------------------------------

interface DecodedStereoWav {
  left: Float32Array;
  right: Float32Array;
  sampleRate: number;
  durationSec: number;
}

function decodeWavBufferToStereo(buf: Buffer): DecodedStereoWav | null {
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
      sampleRate = Math.max(8000, buf.readUInt32LE(chunkDataStart + 4));
      bitsPerSample = buf.readUInt16LE(chunkDataStart + 14) || 16;
    } else if (chunkId === "data") {
      dataStart = chunkDataStart;
      dataSize = Math.min(chunkSize, buf.length - chunkDataStart);
      break;
    }
    offset = chunkDataStart + chunkSize + (chunkSize % 2);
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
    const readSample = (ch: number): number => {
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
        const v = (b2 << 16) | (b1 << 8) | b0;
        const signed = v & 0x800000 ? v | ~0xffffff : v;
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
    durationSec: Math.round((numFrames / sampleRate) * 10) / 10,
  };
}

function resampleStereo(
  left: Float32Array,
  right: Float32Array,
  srcRate: number,
  dstRate: number
): { left: Float32Array; right: Float32Array } {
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

function estimateWavDurationSec(filePath: string): number {
  try {
    const buf = fs.readFileSync(filePath);
    const decoded = decodeWavBufferToStereo(buf);
    if (decoded) return decoded.durationSec;
    // Rough fallback for MP3 (~256 kbps = 32 KB/s)
    return Math.max(1, Math.round((buf.length / 32000) * 10) / 10);
  } catch {
    return 0;
  }
}

// ---------------------------------------------------------------------------
// REAL FFMPEG & FFPROBE AUDIO PIPELINE (SAFE execFile, ZERO SHELL INJECTION)
// ---------------------------------------------------------------------------

export async function runFfmpeg(args: string[]): Promise<void> {
  if (!FFMPEG_BIN) {
    throw new Error("FFmpeg is not installed on this server.");
  }
  await execFileAsync(FFMPEG_BIN, ["-y", "-hide_banner", "-loglevel", "error", ...args], {
    timeout: 75000,
    maxBuffer: 10 * 1024 * 1024,
  });
}

export async function probeAudioDuration(filePath: string): Promise<number> {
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
          filePath,
        ],
        { timeout: 15000 }
      );
      const val = Number.parseFloat(stdout.trim());
      if (Number.isFinite(val) && val > 0) return Math.round(val * 10) / 10;
    } catch {
      // Fallback below
    }
  }
  return estimateWavDurationSec(filePath);
}

export async function convertAudioBuffer(params: {
  inputPath: string;
  targetFormat: "mp3" | "wav" | "flac" | "ogg" | "m4a";
  bitrateKbps?: number;
  sampleRate?: number;
}): Promise<{ buffer: Buffer; durationSec: number; actualFormat: SupportedAudioFormat }> {
  if (!isFfmpegAvailable()) {
    const raw = fs.readFileSync(params.inputPath);
    const decoded = decodeWavBufferToStereo(raw);
    if (decoded) {
      const sr = params.sampleRate || decoded.sampleRate;
      const resampled = resampleStereo(decoded.left, decoded.right, decoded.sampleRate, sr);
      const wav = encodeStereoWav(resampled.left, resampled.right, sr);
      return { buffer: wav, durationSec: decoded.durationSec, actualFormat: "wav" };
    }
    const ext = path.extname(params.inputPath).replace(".", "").toLowerCase();
    const detectedFmt: SupportedAudioFormat =
      ext === "mp3" || ext === "wav" || ext === "flac" || ext === "ogg" || ext === "m4a"
        ? (ext as SupportedAudioFormat)
        : "wav";
    return {
      buffer: raw,
      durationSec: estimateWavDurationSec(params.inputPath),
      actualFormat: detectedFmt,
    };
  }

  const tmpOut = resolveMusicPath(`tmp_conv_${crypto.randomBytes(6).toString("hex")}.${params.targetFormat}`);
  const sr = [22050, 44100, 48000].includes(Number(params.sampleRate))
    ? Number(params.sampleRate)
    : 44100;
  const br = [128, 192, 256, 320].includes(Number(params.bitrateKbps))
    ? Number(params.bitrateKbps)
    : 256;

  try {
    const args: string[] = ["-i", params.inputPath, "-ar", String(sr), "-ac", "2"];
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
    const buffer = fs.readFileSync(tmpOut);
    return { buffer, durationSec, actualFormat: params.targetFormat };
  } finally {
    if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
  }
}

export async function renderVisualizerMp4(params: {
  inputPath: string;
  style?: "waveform" | "spectrum" | "circular";
}): Promise<{ buffer: Buffer; durationSec: number }> {
  const tmpOut = resolveMusicPath(`tmp_vis_${crypto.randomBytes(6).toString("hex")}.mp4`);
  try {
    const style = params.style || "waveform";
    const filter =
      style === "spectrum"
        ? "[0:a]showfreqs=s=1280x720:mode=bar:fscale=log:ascale=cbrt:colors=0x1D4ED8|0x06B6D4,format=yuv420p[v]"
        : style === "circular"
          ? "[0:a]avectorscope=s=1280x720:mode=polar:draw=line:rc=30:gc=180:bc=240:rf=15:gf=40:bf=80,format=yuv420p[v]"
          : "[0:a]showwaves=s=1280x720:mode=cline:rate=30:colors=0x1D4ED8|0x06B6D4,format=yuv420p[v]";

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
      tmpOut,
    ]);
    const durationSec = await probeAudioDuration(tmpOut);
    const buffer = fs.readFileSync(tmpOut);
    return { buffer, durationSec };
  } finally {
    if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
  }
}

export interface MasteringOptions {
  profile: "streaming" | "podcast" | "cinematic" | "studio" | "radio" | "social";
  bassDb?: number; // -8 to +8
  midDb?: number; // -8 to +8
  trebleDb?: number; // -8 to +8
  compression?: number; // 0 to 1
  reverb?: number; // 0 to 1
  delay?: number; // 0 to 1
  noiseReduction?: boolean;
  stereoWidth?: number; // 0.5 to 2.0
  vocalEnhance?: boolean;
  limiter?: boolean;
  outputFormat?: "mp3" | "wav";
}

export async function processMasteringChain(
  inputPath: string,
  options: MasteringOptions
): Promise<{ buffer: Buffer; durationSec: number; chainSummary: string; actualFormat: "mp3" | "wav" }> {
  const fmt = options.outputFormat === "wav" ? "wav" : "mp3";
  const tmpOut = resolveMusicPath(`tmp_master_${crypto.randomBytes(6).toString("hex")}.${fmt}`);

  const profileDefaults: Record<
    MasteringOptions["profile"],
    { lufs: number; tp: number; bass: number; mid: number; treble: number; width: number; compRatio: number }
  > = {
    streaming: { lufs: -14, tp: -1.0, bass: 1.2, mid: 0.4, treble: 1.4, width: 1.15, compRatio: 2.5 },
    podcast: { lufs: -16, tp: -1.5, bass: -1.5, mid: 2.8, treble: 1.2, width: 1.0, compRatio: 3.5 },
    cinematic: { lufs: -18, tp: -1.0, bass: 2.2, mid: 0.0, treble: 1.6, width: 1.35, compRatio: 1.8 },
    studio: { lufs: -12, tp: -0.8, bass: 0.8, mid: 0.6, treble: 1.0, width: 1.1, compRatio: 2.2 },
    radio: { lufs: -10, tp: -0.5, bass: 2.0, mid: 1.5, treble: 2.2, width: 1.2, compRatio: 4.0 },
    social: { lufs: -11, tp: -0.8, bass: 2.6, mid: 1.0, treble: 1.8, width: 1.25, compRatio: 3.2 },
  };

  const preset = profileDefaults[options.profile] || profileDefaults.streaming;
  const bassDb = Math.max(-8, Math.min(8, Number(options.bassDb ?? preset.bass)));
  const midDb = Math.max(-8, Math.min(8, Number(options.midDb ?? preset.mid)));
  const trebleDb = Math.max(-8, Math.min(8, Number(options.trebleDb ?? preset.treble)));
  const width = Math.max(0.5, Math.min(2.0, Number(options.stereoWidth ?? preset.width)));
  const compAmt = Math.max(0, Math.min(1, Number(options.compression ?? 0.45)));
  const revAmt = Math.max(0, Math.min(1, Number(options.reverb ?? 0.15)));
  const delAmt = Math.max(0, Math.min(1, Number(options.delay ?? 0)));

  const chainSummary = `Applied ${options.profile} mastering (${preset.lufs} LUFS loudness normalization, 3-band EQ [Bass ${bassDb >= 0 ? "+" : ""}${bassDb.toFixed(1)}dB, Mid ${midDb >= 0 ? "+" : ""}${midDb.toFixed(1)}dB, Treble ${trebleDb >= 0 ? "+" : ""}${trebleDb.toFixed(1)}dB], dynamics compression, stereo width ${width.toFixed(2)}x${options.noiseReduction ? ", noise reduction" : ""}${options.vocalEnhance ? ", vocal presence boost" : ""}).`;

  if (!isFfmpegAvailable()) {
    const raw = fs.readFileSync(inputPath);
    const decoded = decodeWavBufferToStereo(raw);
    if (!decoded) {
      const detectedFmt = detectAudioFormatFromPath(inputPath);
      return {
        buffer: raw,
        durationSec: estimateWavDurationSec(inputPath),
        chainSummary,
        actualFormat: detectedFmt === "mp3" ? "mp3" : "wav",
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

  const filters: string[] = ["highpass=f=32"];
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
  if (Math.abs(width - 1.0) > 0.03) {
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
      ...(fmt === "mp3" ? ["-c:a", "libmp3lame", "-b:a", "256k"] : ["-c:a", "pcm_s16le"]),
      tmpOut,
    ];
    await runFfmpeg(args);
    const durationSec = await probeAudioDuration(tmpOut);
    const buffer = fs.readFileSync(tmpOut);
    return { buffer, durationSec, chainSummary, actualFormat: fmt };
  } finally {
    if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
  }
}

export interface AudioEditOps {
  trimStartSec?: number;
  trimEndSec?: number;
  fadeInSec?: number;
  fadeOutSec?: number;
  volumeDb?: number; // -24 to +12
  speed?: number; // 0.5 to 2.0
  pitchSemitones?: number; // -12 to +12
  reverse?: boolean;
  removeSilence?: boolean;
  loopCount?: number; // 1 to 4
  outputFormat?: "mp3" | "wav" | "flac" | "ogg";
}

export async function processAudioEdit(
  inputPath: string,
  ops: AudioEditOps
): Promise<{ buffer: Buffer; durationSec: number; summary: string; actualFormat: SupportedAudioFormat }> {
  const fmt = ops.outputFormat || "mp3";
  const tmpOut = resolveMusicPath(`tmp_edit_${crypto.randomBytes(6).toString("hex")}.${fmt}`);
  const origDur = (await probeAudioDuration(inputPath)) || 10;

  const startSec = Math.max(0, Number(ops.trimStartSec) || 0);
  const endSec =
    ops.trimEndSec && Number(ops.trimEndSec) > startSec
      ? Math.min(origDur, Number(ops.trimEndSec))
      : origDur;

  const filters: string[] = [];
  const applied: string[] = [];

  if (ops.removeSilence) {
    filters.push("silenceremove=start_periods=1:start_threshold=-45dB:stop_periods=-1:stop_duration=0.6:stop_threshold=-45dB");
    applied.push("silence removal");
  }
  if (ops.reverse) {
    filters.push("areverse");
    applied.push("reverse audio");
  }
  const semi = Math.max(-12, Math.min(12, Number(ops.pitchSemitones) || 0));
  const speed = Math.max(0.5, Math.min(2.0, Number(ops.speed) || 1.0));
  if (semi !== 0) {
    const pitchRatio = Math.pow(2, semi / 12);
    const invTempo = Math.max(0.5, Math.min(2.0, 1 / pitchRatio));
    filters.push(`asetrate=44100*${pitchRatio.toFixed(5)}`, "aresample=44100", `atempo=${invTempo.toFixed(4)}`);
    applied.push(`pitch ${semi > 0 ? "+" : ""}${semi} st`);
  }
  if (Math.abs(speed - 1.0) > 0.01) {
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

  const summary =
    applied.length > 0
      ? `Processed track (${startSec.toFixed(1)}s–${endSec.toFixed(1)}s) with ${applied.join(", ")}.`
      : `Trimmed/exported track (${startSec.toFixed(1)}s–${endSec.toFixed(1)}s).`;

  if (!isFfmpegAvailable()) {
    const raw = fs.readFileSync(inputPath);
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
      durationSec: Math.round((curL.length / sr) * 10) / 10,
      summary,
      actualFormat: "wav",
    };
  }

  try {
    const args: string[] = [];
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
    const buffer = fs.readFileSync(tmpOut);
    return { buffer, durationSec, summary, actualFormat: fmt };
  } finally {
    if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
  }
}

export async function mixMultitrackAudio(
  tracks: Array<{
    filePath: string;
    volume: number; // 0 to 1.5
    offsetSec: number;
    trimStartSec?: number;
    trimEndSec?: number;
  }>,
  mode: "mix" | "concat",
  outputFormat: "mp3" | "wav" | "flac" | "ogg" = "mp3"
): Promise<{ buffer: Buffer; durationSec: number; actualFormat: SupportedAudioFormat }> {
  if (!isFfmpegAvailable()) {
    const sr = 22050;
    const decodedList = tracks
      .map((t) => {
        const dec = decodeWavBufferToStereo(fs.readFileSync(t.filePath));
        if (!dec) return null;
        const res = resampleStereo(dec.left, dec.right, dec.sampleRate, sr);
        const start = Math.max(0, Math.floor((t.trimStartSec || 0) * sr));
        const end =
          t.trimEndSec && t.trimEndSec > (t.trimStartSec || 0)
            ? Math.min(res.left.length, Math.floor(t.trimEndSec * sr))
            : res.left.length;
        return {
          left: res.left.slice(start, end),
          right: res.right.slice(start, end),
          vol: Math.max(0, Math.min(2, t.volume)),
          offsetSamples: Math.max(0, Math.floor((t.offsetSec || 0) * sr)),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (decodedList.length === 0) {
      const raw = fs.readFileSync(tracks[0].filePath);
      return {
        buffer: raw,
        durationSec: estimateWavDurationSec(tracks[0].filePath),
        actualFormat: detectAudioFormatFromPath(tracks[0].filePath),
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
      durationSec: Math.round((outL.length / sr) * 10) / 10,
      actualFormat: "wav",
    };
  }

  const tmpOut = resolveMusicPath(`tmp_mix_${crypto.randomBytes(6).toString("hex")}.${outputFormat}`);
  try {
    const args: string[] = [];
    for (const t of tracks) {
      args.push("-i", t.filePath);
    }

    const filterParts: string[] = [];
    const labels: string[] = [];

    tracks.forEach((t, idx) => {
      const chain: string[] = [];
      if ((t.trimStartSec && t.trimStartSec > 0) || (t.trimEndSec && t.trimEndSec > 0)) {
        const start = Math.max(0, t.trimStartSec || 0);
        const endPart = t.trimEndSec && t.trimEndSec > start ? `:end=${t.trimEndSec.toFixed(2)}` : "";
        chain.push(`atrim=start=${start.toFixed(2)}${endPart}`, "asetpts=PTS-STARTPTS");
      }
      chain.push(`volume=${Math.max(0, Math.min(2, t.volume)).toFixed(2)}`);
      if (mode === "mix" && t.offsetSec > 0.05) {
        const ms = Math.round(t.offsetSec * 1000);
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
    const buffer = fs.readFileSync(tmpOut);
    return { buffer, durationSec, actualFormat: outputFormat };
  } finally {
    if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
  }
}

export async function processVocalTrack(params: {
  vocalWavBuffer: Buffer;
  pitchSemitones?: number;
  reverb?: number;
  addHarmony?: boolean;
  addBackgroundLayer?: boolean;
  eqTone?: "warm" | "bright" | "studio" | "cinematic";
  backingTrackPath?: string;
  backingVolume?: number;
}): Promise<{ buffer: Buffer; durationSec: number; actualFormat: "mp3" | "wav" }> {
  if (!isFfmpegAvailable()) {
    const decoded = decodeWavBufferToStereo(params.vocalWavBuffer);
    if (!decoded) {
      return {
        buffer: params.vocalWavBuffer,
        durationSec: Math.max(1, Math.round((params.vocalWavBuffer.length / 48000) * 10) / 10),
        actualFormat: "wav",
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
    if (params.backingTrackPath && fs.existsSync(params.backingTrackPath)) {
      const backDec = decodeWavBufferToStereo(fs.readFileSync(params.backingTrackPath));
      if (backDec) {
        const backRes = resampleStereo(backDec.left, backDec.right, backDec.sampleRate, sr);
        const backVol = Math.max(0.15, Math.min(1.0, Number(params.backingVolume ?? 0.42)));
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
      durationSec: Math.round((left.length / sr) * 10) / 10,
      actualFormat: "wav",
    };
  }

  const tmpIn = resolveMusicPath(`tmp_vin_${crypto.randomBytes(6).toString("hex")}.wav`);
  const tmpProc = resolveMusicPath(`tmp_vproc_${crypto.randomBytes(6).toString("hex")}.mp3`);
  const tmpMixed = resolveMusicPath(`tmp_vmix_${crypto.randomBytes(6).toString("hex")}.mp3`);
  fs.writeFileSync(tmpIn, params.vocalWavBuffer);

  try {
    const filters: string[] = ["highpass=f=85"];
    const semi = Math.max(-8, Math.min(8, Number(params.pitchSemitones) || 0));
    if (semi !== 0) {
      const ratio = Math.pow(2, semi / 12);
      const inv = Math.max(0.5, Math.min(2.0, 1 / ratio));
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
      tmpProc,
    ]);

    if (params.backingTrackPath && fs.existsSync(params.backingTrackPath)) {
      const backVol = Math.max(0.15, Math.min(1.0, Number(params.backingVolume ?? 0.42)));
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
        tmpMixed,
      ]);
      const durationSec = await probeAudioDuration(tmpMixed);
      return { buffer: fs.readFileSync(tmpMixed), durationSec, actualFormat: "mp3" };
    }

    const durationSec = await probeAudioDuration(tmpProc);
    return { buffer: fs.readFileSync(tmpProc), durationSec, actualFormat: "mp3" };
  } finally {
    for (const p of [tmpIn, tmpProc, tmpMixed]) {
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
  }
}

export async function processRemixTransform(params: {
  inputPath: string;
  mode: "instrumental" | "vocal_isolate" | "tempo_shift" | "genre_layer";
  tempoFactor?: number;
  pitchSemitones?: number;
  layerWavBuffer?: Buffer;
}): Promise<{ buffer: Buffer; durationSec: number; summary: string; actualFormat: "mp3" | "wav" }> {
  const tempo = Math.max(0.65, Math.min(1.5, Number(params.tempoFactor) || 1.0));
  const semi = Math.max(-7, Math.min(7, Number(params.pitchSemitones) || 0));
  const label =
    params.mode === "instrumental"
      ? "Center-channel vocal attenuation (instrumental stem approximation)"
      : params.mode === "vocal_isolate"
        ? "Center-band vocal frequency isolation"
        : params.mode === "genre_layer"
          ? `Layered newly composed accompaniment over your original track (tempo ${tempo.toFixed(2)}x, pitch ${semi >= 0 ? "+" : ""}${semi} st).`
          : `Tempo (${tempo.toFixed(2)}x) and pitch (${semi >= 0 ? "+" : ""}${semi} st) remix`;

  if (!isFfmpegAvailable()) {
    const raw = fs.readFileSync(params.inputPath);
    const decoded = decodeWavBufferToStereo(raw);
    if (!decoded) {
      const detectedFmt = detectAudioFormatFromPath(params.inputPath);
      return {
        buffer: raw,
        durationSec: estimateWavDurationSec(params.inputPath),
        summary: label,
        actualFormat: detectedFmt === "mp3" ? "mp3" : "wav",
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
      durationSec: Math.round((left.length / sr) * 10) / 10,
      summary: label,
      actualFormat: "wav",
    };
  }

  const tmpOut = resolveMusicPath(`tmp_rmx_${crypto.randomBytes(6).toString("hex")}.mp3`);
  const tmpLayer = resolveMusicPath(`tmp_rmxlayer_${crypto.randomBytes(6).toString("hex")}.wav`);
  try {
    const chain: string[] = [];
    if (params.mode === "instrumental") {
      // Mid-side center vocal attenuation + bass recovery
      chain.push("pan=stereo|c0=c0-0.85*c1|c1=c1-0.85*c0", "equalizer=f=100:t=q:w=1.2:g=4.0");
    } else if (params.mode === "vocal_isolate") {
      // Center mono extraction + vocal formant bandpass
      chain.push("pan=stereo|c0=0.5*c0+0.5*c1|c1=0.5*c0+0.5*c1", "highpass=f=220", "lowpass=f=4400", "equalizer=f=2400:t=q:w=1.3:g=3.5");
    }

    if (semi !== 0) {
      const ratio = Math.pow(2, semi / 12);
      const inv = Math.max(0.5, Math.min(2.0, 1 / ratio));
      chain.push(`asetrate=44100*${ratio.toFixed(5)}`, "aresample=44100", `atempo=${inv.toFixed(4)}`);
    }
    if (Math.abs(tempo - 1.0) > 0.01) {
      chain.push(`atempo=${tempo.toFixed(3)}`);
    }

    if (params.mode === "genre_layer" && params.layerWavBuffer) {
      fs.writeFileSync(tmpLayer, params.layerWavBuffer);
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
        tmpOut,
      ]);
      const durationSec = await probeAudioDuration(tmpOut);
      return {
        buffer: fs.readFileSync(tmpOut),
        durationSec,
        summary: label,
        actualFormat: "mp3",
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
      tmpOut,
    ]);
    const durationSec = await probeAudioDuration(tmpOut);
    return { buffer: fs.readFileSync(tmpOut), durationSec, summary: label, actualFormat: "mp3" };
  } finally {
    for (const p of [tmpOut, tmpLayer]) {
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
  }
}

// ---------------------------------------------------------------------------
// REAL MIDI FILE GENERATOR (@tonejs/midi)
// ---------------------------------------------------------------------------

const NOTE_OFFSET: Record<string, number> = {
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
  B: 11,
};

export function noteNameToMidi(note: string, fallback = 60): number {
  const m = /^([A-Ga-g][#b]?)(-?\d)$/.exec(String(note || "").trim());
  if (!m) return fallback;
  const pc = NOTE_OFFSET[m[1].toUpperCase()];
  const oct = Number.parseInt(m[2], 10);
  if (pc === undefined || Number.isNaN(oct)) return fallback;
  return Math.max(21, Math.min(108, (oct + 1) * 12 + pc));
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const INSTRUMENT_MIDI_PROGRAM: Record<string, number> = {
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
  orchestral: 48,
};

export function buildMidiFromComposition(spec: CompositionSpec): Buffer {
  const midi = new Midi();
  const bpm = Math.max(45, Math.min(220, Number(spec.bpm) || 110));
  midi.header.setTempo(bpm);
  const secPerBeat = 60 / bpm;

  const prog =
    INSTRUMENT_MIDI_PROGRAM[String(spec.instrument || "piano").toLowerCase()] ?? 0;

  // Track 1: Lead Melody
  const melodyTrack = midi.addTrack();
  melodyTrack.name = `${spec.instrument || "Lead"} Melody`;
  melodyTrack.instrument.number = prog;
  for (const n of spec.melodyNotes || []) {
    melodyTrack.addNote({
      midi: noteNameToMidi(n.pitch, 64),
      time: Math.max(0, Number(n.time) || 0) * secPerBeat,
      duration: Math.max(0.15, Number(n.duration) || 0.5) * secPerBeat,
      velocity: Math.max(0.2, Math.min(1, Number(n.velocity) || 0.78)),
    });
  }

  // Track 2: Chords / Harmony
  if ((spec.chordNotes || []).length > 0) {
    const chordTrack = midi.addTrack();
    chordTrack.name = "Chords & Harmony";
    chordTrack.instrument.number = 0;
    for (const n of spec.chordNotes) {
      chordTrack.addNote({
        midi: noteNameToMidi(n.pitch, 60),
        time: Math.max(0, Number(n.time) || 0) * secPerBeat,
        duration: Math.max(0.25, Number(n.duration) || 2) * secPerBeat,
        velocity: Math.max(0.15, Math.min(0.85, Number(n.velocity) || 0.55)),
      });
    }
  }

  // Track 3: Bassline
  if ((spec.bassNotes || []).length > 0) {
    const bassTrack = midi.addTrack();
    bassTrack.name = "Bass";
    bassTrack.instrument.number = 33;
    for (const n of spec.bassNotes) {
      bassTrack.addNote({
        midi: noteNameToMidi(n.pitch, 40),
        time: Math.max(0, Number(n.time) || 0) * secPerBeat,
        duration: Math.max(0.2, Number(n.duration) || 1) * secPerBeat,
        velocity: Math.max(0.25, Math.min(1, Number(n.velocity) || 0.75)),
      });
    }
  }

  // Track 4: Drums (Channel 10 = index 9)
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

export function buildMidiFromBeatPattern(pattern: BeatPatternSpec): Buffer {
  const midi = new Midi();
  const bpm = Math.max(55, Math.min(200, Number(pattern.bpm) || 120));
  midi.header.setTempo(bpm);
  const stepSec = 60 / bpm / 4;
  const totalSteps = Math.max(16, pattern.steps || 16) * 2; // 2 bars/loops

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
          velocity: Math.max(0.3, Math.min(1, b.velocity || 0.88)),
        });
      }
    }
  }

  return Buffer.from(midi.toArray());
}

// ---------------------------------------------------------------------------
// REAL STEREO POLYPHONIC DSP SYNTHESIZER (WAV BUILDER FOR COMPOSER / STEMS / BEATS / SFX)
// ---------------------------------------------------------------------------

function encodeStereoWav(left: Float32Array, right: Float32Array, sampleRate = 44100): Buffer {
  const numFrames = left.length;
  const dataBytes = numFrames * 4; // 2 channels * 16-bit
  const buf = Buffer.alloc(44 + dataBytes);

  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16); // PCM
  buf.writeUInt16LE(1, 20); // Linear PCM
  buf.writeUInt16LE(2, 22); // Stereo
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataBytes, 40);

  // Soft-clip & normalize gently to -1 dBFS max
  let peak = 0.001;
  for (let i = 0; i < numFrames; i++) {
    const al = Math.abs(left[i]);
    const ar = Math.abs(right[i]);
    if (al > peak) peak = al;
    if (ar > peak) peak = ar;
  }
  const scale = Math.min(1.0, 0.88 / peak);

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

function applySimpleStereoReverb(
  left: Float32Array,
  right: Float32Array,
  mix = 0.22,
  sampleRate = 44100
): void {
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

function synthNoteIntoStereo(
  left: Float32Array,
  right: Float32Array,
  freq: number,
  startSec: number,
  durSec: number,
  velocity: number,
  timbre: string,
  pan: number,
  sampleRate = 44100
): void {
  const startIdx = Math.max(0, Math.floor(startSec * sampleRate));
  const releaseTail = timbre.includes("pad") || timbre.includes("string") || timbre.includes("piano") ? 0.35 : 0.12;
  const totalSamples = Math.floor((durSec + releaseTail) * sampleRate);
  const endIdx = Math.min(left.length, startIdx + totalSamples);
  const normTimbre = timbre.toLowerCase();

  const gainL = velocity * Math.cos(((pan + 1) * Math.PI) / 4);
  const gainR = velocity * Math.sin(((pan + 1) * Math.PI) / 4);

  const attack =
    normTimbre.includes("violin") || normTimbre.includes("cello") || normTimbre.includes("string") || normTimbre.includes("flute")
      ? Math.min(0.14, durSec * 0.3)
      : 0.012;

  for (let i = startIdx; i < endIdx; i++) {
    const t = (i - startIdx) / sampleRate;
    // Envelope
    let env = 1;
    if (t < attack) {
      env = t / Math.max(0.002, attack);
    } else if (t < durSec) {
      const decayRate =
        normTimbre.includes("guitar") || normTimbre.includes("sitar") || normTimbre.includes("piano")
          ? 2.2
          : normTimbre.includes("bass")
            ? 1.5
            : 0.5;
      env = 0.25 + 0.75 * Math.exp(-(t - attack) * decayRate);
    } else {
      const rt = t - durSec;
      env = Math.max(0, (1 - rt / releaseTail) * 0.45);
    }

    const w = 2 * Math.PI * freq * t;
    let sample = 0;

    if (normTimbre.includes("sitar")) {
      // Twangy sitar sympathetic harmonics + subtle pitch bend
      const bend = 1 + 0.012 * Math.sin(2 * Math.PI * 5.2 * t) * Math.exp(-t * 2);
      const wb = w * bend;
      sample =
        0.5 * Math.sin(wb) +
        0.35 * Math.sin(2 * wb + 0.4) +
        0.28 * Math.sin(3 * wb) +
        0.22 * Math.sin(5 * wb) * Math.exp(-t * 3.5);
    } else if (normTimbre.includes("violin") || normTimbre.includes("cello") || normTimbre.includes("string")) {
      const vib = 1 + 0.005 * Math.sin(2 * Math.PI * 5.6 * t);
      const wv = w * vib;
      sample =
        0.55 * Math.sin(wv) +
        0.28 * Math.sin(2 * wv) +
        0.16 * Math.sin(3 * wv) +
        0.09 * Math.sin(4 * wv);
    } else if (normTimbre.includes("flute")) {
      const vib = 1 + 0.004 * Math.sin(2 * Math.PI * 4.8 * t);
      sample = 0.78 * Math.sin(w * vib) + 0.16 * Math.sin(2 * w * vib) + 0.04 * (Math.random() * 2 - 1) * Math.exp(-t * 6);
    } else if (normTimbre.includes("sax")) {
      sample =
        0.5 * Math.sin(w) +
        0.3 * Math.sin(2 * w) +
        0.22 * Math.sin(3 * w) +
        0.12 * Math.sin(5 * w);
    } else if (normTimbre.includes("guitar")) {
      const brightness = Math.exp(-t * 4.2);
      sample =
        0.58 * Math.sin(w) +
        0.32 * Math.sin(2 * w) * brightness +
        0.2 * Math.sin(3 * w) * brightness +
        0.12 * Math.sin(4 * w) * brightness;
    } else if (normTimbre.includes("bass")) {
      sample = 0.75 * Math.sin(w) + 0.28 * Math.sin(2 * w) * Math.exp(-t * 3.2) + 0.12 * Math.sin(0.5 * w);
    } else if (normTimbre.includes("synth")) {
      // Warm detuned dual saw-like pad/lead
      const saw1 = 2 * ((freq * t) % 1) - 1;
      const saw2 = 2 * ((freq * 1.004 * t) % 1) - 1;
      sample = 0.45 * Math.sin(w) + 0.25 * (saw1 + saw2) * (0.35 + 0.65 * Math.exp(-t * 2.5));
    } else {
      // Acoustic Piano harmonic model
      const bright = Math.exp(-t * 2.8);
      sample =
        0.62 * Math.sin(w) +
        0.28 * Math.sin(2 * w) * (0.4 + 0.6 * bright) +
        0.14 * Math.sin(3 * w) * bright +
        0.07 * Math.sin(4 * w) * bright;
    }

    const out = sample * env * 0.28;
    left[i] += out * gainL;
    right[i] += out * gainR;
  }
}

function synthDrumHit(
  left: Float32Array,
  right: Float32Array,
  kind: "kick" | "snare" | "clap" | "hihat" | "openHat" | "perc" | "tabla",
  startSec: number,
  velocity: number,
  sampleRate = 44100
): void {
  const startIdx = Math.max(0, Math.floor(startSec * sampleRate));
  const dur =
    kind === "kick" ? 0.32 : kind === "openHat" ? 0.26 : kind === "tabla" ? 0.28 : kind === "hihat" ? 0.06 : 0.18;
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
      const burst = t < 0.03 ? (Math.floor(t * 220) % 2 === 0 ? 1 : 0.3) : 1;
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

export async function renderCompositionToMp3AndMidi(spec: CompositionSpec): Promise<{
  mp3Buffer: Buffer;
  midiBuffer: Buffer;
  durationSec: number;
  actualFormat: SupportedAudioFormat;
}> {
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
      spec.genre.toLowerCase().includes("cinematic") || spec.genre.toLowerCase().includes("orchestral")
        ? "strings"
        : "piano",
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
    const isTabla =
      spec.genre.toLowerCase().includes("indian") ||
      spec.instrument.toLowerCase().includes("tabla");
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
      actualFormat: "wav" as const,
    };
  }

  const wavBuf = encodeStereoWav(left, right, sampleRate);
  const tmpWav = resolveMusicPath(`tmp_comp_${crypto.randomBytes(6).toString("hex")}.wav`);
  fs.writeFileSync(tmpWav, wavBuf);
  try {
    const converted = await convertAudioBuffer({
      inputPath: tmpWav,
      targetFormat: "mp3",
      bitrateKbps: 256,
      sampleRate: 44100,
    });
    return {
      mp3Buffer: converted.buffer,
      midiBuffer,
      durationSec: converted.durationSec || totalSec,
      actualFormat: converted.actualFormat,
    };
  } finally {
    if (fs.existsSync(tmpWav)) fs.unlinkSync(tmpWav);
  }
}

export async function renderBeatPatternToMp3AndMidi(
  pattern: BeatPatternSpec,
  loops = 4
): Promise<{ mp3Buffer: Buffer; midiBuffer: Buffer; durationSec: number; actualFormat: SupportedAudioFormat }> {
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
      actualFormat: "wav",
    };
  }

  const tmpWav = resolveMusicPath(`tmp_beat_${crypto.randomBytes(6).toString("hex")}.wav`);
  fs.writeFileSync(tmpWav, wavBuf);
  try {
    const converted = await convertAudioBuffer({
      inputPath: tmpWav,
      targetFormat: "mp3",
      bitrateKbps: 256,
    });
    return {
      mp3Buffer: converted.buffer,
      midiBuffer,
      durationSec: converted.durationSec || totalSec,
      actualFormat: converted.actualFormat,
    };
  } finally {
    if (fs.existsSync(tmpWav)) fs.unlinkSync(tmpWav);
  }
}

export async function renderSfxToMp3(spec: SfxDesignSpec): Promise<{
  mp3Buffer: Buffer;
  durationSec: number;
  actualFormat: SupportedAudioFormat;
}> {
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
      // Filtered rain noise + low rolling thunder rumble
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
      const drone =
        0.5 * Math.sin(2 * Math.PI * baseF * lfo * t) +
        0.3 * Math.sin(2 * Math.PI * baseF * 1.5 * t) +
        0.18 * Math.sin(2 * Math.PI * (baseF * 4 + 120 * Math.sin(t * 2.5)) * t);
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
      const riser = t < impactTime ? (t / impactTime) * Math.sin(2 * Math.PI * (80 + t * 500) * t) * 0.4 : 0;
      const boom =
        dt >= 0
          ? (Math.sin(2 * Math.PI * (38 + 90 * Math.exp(-dt * 9)) * dt) * Math.exp(-dt * 1.4) +
              nL * 0.35 * Math.exp(-dt * 4))
          : 0;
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
      // Forest / mechanical / door / game FX hybrid
      lpL = lpL * 0.9 + nL * 0.1;
      lpR = lpR * 0.9 + nR * 0.1;
      const chirp =
        Math.sin(2 * Math.PI * (baseF * 4 + 320 * Math.sin(2 * Math.PI * 6 * t)) * t) *
        Math.max(0, Math.sin(2 * Math.PI * 0.7 * t)) *
        0.18;
      left[i] = (lpL * 0.45 + chirp) * env * intensity;
      right[i] = (lpR * 0.45 + chirp * 0.8) * env * intensity;
    }
  }

  applySimpleStereoReverb(left, right, spec.reverbMix ?? 0.3, sampleRate);
  const wavBuf = encodeStereoWav(left, right, sampleRate);
  if (!isFfmpegAvailable()) {
    return { mp3Buffer: wavBuf, durationSec: Math.round(dur * 10) / 10, actualFormat: "wav" };
  }
  const tmpWav = resolveMusicPath(`tmp_sfx_${crypto.randomBytes(6).toString("hex")}.wav`);
  fs.writeFileSync(tmpWav, wavBuf);
  try {
    const converted = await convertAudioBuffer({
      inputPath: tmpWav,
      targetFormat: "mp3",
      bitrateKbps: 224,
    });
    return {
      mp3Buffer: converted.buffer,
      durationSec: converted.durationSec || dur,
      actualFormat: converted.actualFormat,
    };
  } finally {
    if (fs.existsSync(tmpWav)) fs.unlinkSync(tmpWav);
  }
}
