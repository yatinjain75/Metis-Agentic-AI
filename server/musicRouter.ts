import { GoogleGenAI, Type } from "@google/genai";
import express from "express";
import fs from "fs";
import multer from "multer";
import os from "os";
import path from "path";
import {
  AUDIO_MIME_MAP,
  type BeatPatternSpec,
  type CompositionSpec,
  convertAudioBuffer,
  createMusicFolder,
  deleteMusicFolder,
  deleteMusicTrack,
  duplicateMusicTrack,
  getMusicTrack,
  isFfmpegAvailable,
  isValidMusicId,
  listMusicVault,
  mixMultitrackAudio,
  probeAudioDuration,
  processAudioEdit,
  processMasteringChain,
  processRemixTransform,
  processVocalTrack,
  renderBeatPatternToMp3AndMidi,
  renderCompositionToMp3AndMidi,
  renderSfxToMp3,
  renderVisualizerMp4,
  resolveMusicPath,
  sanitizeAudioFileName,
  saveAudioToVault,
  type SfxDesignSpec,
  type SupportedAudioFormat,
  updateMusicTrackMeta,
  type MusicTrackMeta,
} from "./musicEngine.ts";

const musicUpload = multer({
  dest: path.join(os.tmpdir(), "metis-music-uploads"),
  limits: { fileSize: 45 * 1024 * 1024, files: 6 },
});

function cleanupTempFiles(files?: Express.Multer.File[] | Express.Multer.File): void {
  const list = !files ? [] : Array.isArray(files) ? files : [files];
  for (const f of list) {
    if (f?.path) {
      fs.promises.unlink(f.path).catch(() => {});
    }
  }
}

let cachedMusicKey = "";
let cachedMusicAi: GoogleGenAI | null = null;
let cachedTtsAi: GoogleGenAI | null = null;

function getMusicApiKey(): string {
  return (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
}

function getMusicAiClient(): GoogleGenAI {
  const apiKey = getMusicApiKey();
  if (!apiKey) {
    throw new Error(
      "Server GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets."
    );
  }
  if (!cachedMusicAi || cachedMusicKey !== apiKey) {
    cachedMusicKey = apiKey;
    cachedMusicAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
    cachedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  }
  return cachedMusicAi;
}

function getMusicTtsClient(): GoogleGenAI {
  getMusicAiClient();
  return cachedTtsAi!;
}

const MUSIC_TEXT_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash",
  "gemini-4-hydrogen",
];

function wrapPcmToWavBuffer(pcmBuffer: Buffer, sampleRate = 24000, numChannels = 1, bitsPerSample = 16): Buffer {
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

function parseSafeJson<T>(raw: string): T {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as T;
    }
    throw new Error("Unable to parse structured musical output from AI.");
  }
}

async function runMusicJsonAi<T>(
  prompt: string,
  responseSchema: Record<string, unknown>,
  systemInstruction?: string
): Promise<T> {
  const ai = getMusicAiClient();
  let lastErr: unknown;
  for (const model of MUSIC_TEXT_MODELS) {
    try {
      const resp = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            systemInstruction ||
            "You are Metis Music Studio's master composer, arranger, and audio engineer. Output valid, musically rich, original compositions with accurate note names (like C4, D#4, F3), realistic rhythms, and zero copyrighted reproductions.",
          responseMimeType: "application/json",
          responseSchema,
        },
      });
      return parseSafeJson<T>((resp.text || "{}").trim());
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("AI music planning failed.");
}

async function runMusicTextAi(
  prompt: string,
  systemInstruction?: string
): Promise<string> {
  const ai = getMusicAiClient();
  let lastErr: unknown;
  for (const model of MUSIC_TEXT_MODELS) {
    try {
      const resp = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            systemInstruction ||
            "You are Metis Music Studio's creative songwriter, music theorist, and production advisor. Produce original, expressive, well-structured responses.",
        },
      });
      return (resp.text || "").trim();
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("AI music request failed.");
}

const MAX_INLINE_AUDIO_BYTES = 3_500_000;

function serializeTrack(meta: MusicTrackMeta, includeInline = true) {
  let audioDataUrl: string | undefined;
  let midiDataUrl: string | undefined;

  if (includeInline && meta.storedFileName && meta.sizeBytes <= MAX_INLINE_AUDIO_BYTES) {
    try {
      const audioPath = resolveMusicPath(meta.storedFileName);
      if (fs.existsSync(audioPath)) {
        const buf = fs.readFileSync(audioPath);
        if (buf.length <= MAX_INLINE_AUDIO_BYTES) {
          const mime = meta.mimeType || AUDIO_MIME_MAP[meta.format] || "audio/wav";
          audioDataUrl = `data:${mime};base64,${buf.toString("base64")}`;
        }
      }
    } catch {
      // Ignore inline read errors; audioUrl remains available
    }
  }

  if (includeInline && meta.midiFileName) {
    try {
      const midiPath = resolveMusicPath(meta.midiFileName);
      if (fs.existsSync(midiPath)) {
        const midiBuf = fs.readFileSync(midiPath);
        if (midiBuf.length <= 512_000) {
          midiDataUrl = `data:audio/midi;base64,${midiBuf.toString("base64")}`;
        }
      }
    } catch {
      // Ignore inline midi read errors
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
    midiUrl: meta.midiFileName ? `/api/music/tracks/${meta.id}/download?format=mid` : undefined,
    midiDataUrl,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
    history: meta.history || [],
  };
}

function isLikelyPaidKeyError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes("403") ||
    msg.includes("429") ||
    msg.includes("permission") ||
    msg.includes("billing") ||
    msg.includes("quota") ||
    msg.includes("resource_exhausted") ||
    msg.includes("not found") ||
    msg.includes("paid") ||
    msg.includes("api key")
  );
}

const COMPOSITION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    genre: { type: Type.STRING },
    mood: { type: Type.STRING },
    bpm: { type: Type.INTEGER },
    timeSignature: { type: Type.STRING },
    key: { type: Type.STRING },
    scale: { type: Type.STRING },
    instrument: { type: Type.STRING },
    theoryNotes: { type: Type.STRING },
    chordProgression: { type: Type.ARRAY, items: { type: Type.STRING } },
    sections: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          name: { type: Type.STRING },
          bars: { type: Type.INTEGER },
          energy: { type: Type.INTEGER },
          chords: { type: Type.ARRAY, items: { type: Type.STRING } },
          instruments: { type: Type.ARRAY, items: { type: Type.STRING } },
          description: { type: Type.STRING },
        },
        required: ["name", "bars", "energy", "chords", "instruments"],
      },
    },
    melodyNotes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          pitch: { type: Type.STRING },
          time: { type: Type.NUMBER },
          duration: { type: Type.NUMBER },
          velocity: { type: Type.NUMBER },
        },
        required: ["pitch", "time", "duration"],
      },
    },
    chordNotes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          pitch: { type: Type.STRING },
          time: { type: Type.NUMBER },
          duration: { type: Type.NUMBER },
          velocity: { type: Type.NUMBER },
        },
        required: ["pitch", "time", "duration"],
      },
    },
    bassNotes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          pitch: { type: Type.STRING },
          time: { type: Type.NUMBER },
          duration: { type: Type.NUMBER },
          velocity: { type: Type.NUMBER },
        },
        required: ["pitch", "time", "duration"],
      },
    },
    drumSteps: {
      type: Type.OBJECT,
      properties: {
        kick: { type: Type.ARRAY, items: { type: Type.INTEGER } },
        snare: { type: Type.ARRAY, items: { type: Type.INTEGER } },
        hihat: { type: Type.ARRAY, items: { type: Type.INTEGER } },
        clap: { type: Type.ARRAY, items: { type: Type.INTEGER } },
      },
    },
  },
  required: ["title", "bpm", "key", "scale", "instrument", "sections", "melodyNotes", "chordNotes", "bassNotes"],
};

const BEAT_PATTERN_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    genre: { type: Type.STRING },
    bpm: { type: Type.INTEGER },
    swing: { type: Type.NUMBER },
    steps: { type: Type.INTEGER },
    tracks: {
      type: Type.OBJECT,
      properties: {
        kick: { type: Type.ARRAY, items: { type: Type.INTEGER } },
        snare: { type: Type.ARRAY, items: { type: Type.INTEGER } },
        clap: { type: Type.ARRAY, items: { type: Type.INTEGER } },
        hihat: { type: Type.ARRAY, items: { type: Type.INTEGER } },
        openHat: { type: Type.ARRAY, items: { type: Type.INTEGER } },
        perc: { type: Type.ARRAY, items: { type: Type.INTEGER } },
        bass808: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              step: { type: Type.INTEGER },
              midi: { type: Type.INTEGER },
              velocity: { type: Type.NUMBER },
            },
            required: ["step", "midi", "velocity"],
          },
        },
      },
      required: ["kick", "snare", "clap", "hihat", "openHat", "perc", "bass808"],
    },
  },
  required: ["title", "genre", "bpm", "tracks"],
};

const SFX_DESIGN_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    category: { type: Type.STRING },
    durationSec: { type: Type.NUMBER },
    intensity: { type: Type.NUMBER },
    baseFreqHz: { type: Type.NUMBER },
    brightness: { type: Type.NUMBER },
    reverbMix: { type: Type.NUMBER },
    description: { type: Type.STRING },
  },
  required: ["title", "category", "durationSec", "intensity", "baseFreqHz", "description"],
};

async function generateWithLyria3(params: {
  model: "lyria-3-clip-preview" | "lyria-3-pro-preview";
  prompt: string;
  imageBase64?: string;
  imageMimeType?: string;
}): Promise<{ buffer: Buffer; mimeType: string; lyrics: string }> {
  const ai = getMusicAiClient();
  const contents =
    params.imageBase64 && params.imageMimeType
      ? {
          parts: [
            { text: params.prompt },
            { inlineData: { data: params.imageBase64, mimeType: params.imageMimeType } },
          ],
        }
      : params.prompt;

  // Per gemini-api skill: omit responseModalities so both MP3 inlineData and lyrics text return
  const response = await ai.models.generateContentStream({
    model: params.model,
    contents,
  });

  const audioChunks: Buffer[] = [];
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
    lyrics: lyrics.trim(),
  };
}

function normalizeCompositionSpec(raw: Partial<CompositionSpec>, fallbackTitle: string): CompositionSpec {
  const sections = (raw.sections || []).map((s, idx) => ({
    id: s.id || `sec_${idx + 1}`,
    name: s.name || `Section ${idx + 1}`,
    bars: Math.max(2, Math.min(16, Math.round(Number(s.bars) || 4))),
    energy: Math.max(1, Math.min(10, Math.round(Number(s.energy) || 6))),
    chords: Array.isArray(s.chords) && s.chords.length > 0 ? s.chords : ["C", "G", "Am", "F"],
    instruments: Array.isArray(s.instruments) && s.instruments.length > 0 ? s.instruments : ["Piano", "Strings"],
    description: s.description || "",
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
    sections:
      sections.length > 0
        ? sections
        : [
            { id: "sec_1", name: "Intro", bars: 4, energy: 4, chords: ["C", "Am"], instruments: ["Piano"] },
            { id: "sec_2", name: "Verse", bars: 4, energy: 6, chords: ["C", "G", "Am", "F"], instruments: ["Piano", "Bass"] },
            { id: "sec_3", name: "Chorus", bars: 4, energy: 9, chords: ["F", "G", "Am", "C"], instruments: ["Piano", "Strings", "Drums"] },
            { id: "sec_4", name: "Outro", bars: 4, energy: 3, chords: ["F", "C"], instruments: ["Piano"] },
          ],
    melodyNotes:
      Array.isArray(raw.melodyNotes) && raw.melodyNotes.length > 0
        ? raw.melodyNotes
        : [
            { pitch: "E4", time: 0, duration: 1, velocity: 0.8 },
            { pitch: "G4", time: 1, duration: 1, velocity: 0.82 },
            { pitch: "A4", time: 2, duration: 1.5, velocity: 0.85 },
            { pitch: "G4", time: 3.5, duration: 0.5, velocity: 0.78 },
            { pitch: "C5", time: 4, duration: 2, velocity: 0.88 },
            { pitch: "B4", time: 6, duration: 1, velocity: 0.8 },
            { pitch: "G4", time: 7, duration: 1, velocity: 0.78 },
          ],
    chordNotes: Array.isArray(raw.chordNotes) ? raw.chordNotes : [],
    bassNotes: Array.isArray(raw.bassNotes) ? raw.bassNotes : [],
    drumSteps: raw.drumSteps,
  };
}

export function buildMusicRouter(): express.Router {
  const router = express.Router();

  // 1. LIBRARY & FOLDERS
  router.get("/library", (_req, res) => {
    try {
      const vault = listMusicVault();
      res.json({
        folders: vault.folders,
        tracks: vault.tracks.map((t) => serializeTrack(t, false)),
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

  // 2. UPLOAD AUDIO OR VOICE RECORDING
  router.post("/upload", musicUpload.single("file"), async (req, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: "No audio file provided." });
        return;
      }
      const originalName = req.file.originalname || "Uploaded_Audio.wav";
      const extRaw = path.extname(originalName).replace(".", "").toLowerCase();
      const sourceType = (String(req.body?.sourceType || "uploaded") as MusicTrackMeta["sourceType"]);
      const folderId = String(req.body?.folderId || "mfolder_all");
      const title = String(req.body?.title || originalName.replace(/\.[^.]+$/, "")).trim();

      let finalFormat: SupportedAudioFormat = "mp3";
      let buffer: Buffer;
      let durationSec = 0;

      if (["mp3", "wav", "flac", "ogg", "m4a"].includes(extRaw)) {
        finalFormat = extRaw as SupportedAudioFormat;
        buffer = fs.readFileSync(req.file.path);
        durationSec = await probeAudioDuration(req.file.path);
      } else {
        // Convert browser WebM/Opus recordings cleanly into universal MP3 via FFmpeg
        const converted = await convertAudioBuffer({
          inputPath: req.file.path,
          targetFormat: "mp3",
          bitrateKbps: 256,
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
        historyNote: sourceType === "recording" ? "Recorded vocal track via microphone" : `Uploaded "${originalName}"`,
      });

      res.json({ track: serializeTrack(meta) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Audio upload failed." });
    } finally {
      cleanupTempFiles(req.file);
    }
  });

  // 3. PLAYABLE AUDIO STREAMING (SUPPORTS BYTE-RANGE SEEKING)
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
      if (!fs.existsSync(filePath)) {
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

  // 4. MULTI-FORMAT EXPORT & DOWNLOAD (MP3, WAV, FLAC, OGG, M4A, MIDI, MP4 VISUALIZER)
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
      const requestedFmt = String(req.query.format || meta.format).toLowerCase() as SupportedAudioFormat;
      const bitrate = Number(req.query.bitrate) || 256;
      const sampleRate = Number(req.query.sampleRate) || 44100;
      const visStyle = (String(req.query.visStyle || "waveform") as "waveform" | "spectrum" | "circular");

      if (requestedFmt === "mid") {
        if (!meta.midiFileName) {
          res.status(404).json({ error: "No MIDI sequence is attached to this track." });
          return;
        }
        const midiPath = resolveMusicPath(meta.midiFileName);
        if (!fs.existsSync(midiPath)) {
          res.status(404).json({ error: "MIDI file not found." });
          return;
        }
        const fname = sanitizeAudioFileName(meta.title, "mid");
        res.setHeader("Content-Type", "audio/midi");
        res.setHeader("Content-Disposition", `attachment; filename="${fname}"`);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.sendFile(midiPath);
        return;
      }

      const srcPath = resolveMusicPath(meta.storedFileName);
      if (!fs.existsSync(srcPath)) {
        res.status(404).json({ error: "Audio file unavailable." });
        return;
      }

      if (requestedFmt === "mp4") {
        if (!isFfmpegAvailable()) {
          res.status(501).json({
            error:
              "MP4 video visualizer rendering requires FFmpeg, which is unavailable in serverless hosting. Download the audio in WAV/MP3 or MIDI instead.",
          });
          return;
        }
        const rendered = await renderVisualizerMp4({ inputPath: srcPath, style: visStyle });
        const fname = sanitizeAudioFileName(`${meta.title}_Visualizer`, "mp4");
        res.setHeader("Content-Type", "video/mp4");
        res.setHeader("Content-Disposition", `attachment; filename="${fname}"`);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.send(rendered.buffer);
        return;
      }

      if (
        requestedFmt === meta.format &&
        !req.query.bitrate &&
        !req.query.sampleRate
      ) {
        const fname = sanitizeAudioFileName(meta.title, meta.format);
        res.setHeader("Content-Type", meta.mimeType || AUDIO_MIME_MAP[meta.format]);
        res.setHeader("Content-Disposition", `attachment; filename="${fname}"`);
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
        targetFormat: requestedFmt as "mp3" | "wav" | "flac" | "ogg" | "m4a",
        bitrateKbps: bitrate,
        sampleRate,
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

  // 5. TRACK METADATA UPDATE, DUPLICATE, DELETE
  router.patch("/tracks/:id", (req, res) => {
    try {
      const updated = updateMusicTrackMeta(String(req.params.id || ""), {
        title: typeof req.body?.title === "string" ? req.body.title : undefined,
        folderId: typeof req.body?.folderId === "string" ? req.body.folderId : undefined,
        lyrics: typeof req.body?.lyrics === "string" ? req.body.lyrics : undefined,
        notes: typeof req.body?.notes === "string" ? req.body.notes : undefined,
        genre: typeof req.body?.genre === "string" ? req.body.genre : undefined,
        mood: typeof req.body?.mood === "string" ? req.body.mood : undefined,
        historyNote: typeof req.body?.historyNote === "string" ? req.body.historyNote : undefined,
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

  // 6. AI MUSIC GENERATOR (LYRIA 3 CLIP / PRO + METIS FREE-TIER COMPOSITION SYNTH)
  router.post("/generate", musicUpload.single("coverImage"), async (req, res) => {
    try {
      const b = req.body ?? {};
      const prompt = String(b.prompt || "").trim();
      if (!prompt) {
        res.status(400).json({ error: "Describe the music you want to generate." });
        return;
      }

      const engine = String(b.engine || "lyria-clip").toLowerCase(); // lyria-clip | lyria-pro | metis-composer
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
        lyrics ? `Incorporate these original lyrics:\n${lyrics.slice(0, 2000)}` : "",
        "Compose 100% original music; do not copy any existing copyrighted song or artist voice.",
      ]
        .filter(Boolean)
        .join("\n");

      // A. LYRIA 3 MODEL PATH (lyria-3-clip-preview / lyria-3-pro-preview)
      if (engine === "lyria-clip" || engine === "lyria-pro") {
        const model = engine === "lyria-pro" ? "lyria-3-pro-preview" : "lyria-3-clip-preview";
        let imageBase64: string | undefined;
        let imageMimeType: string | undefined;
        if (req.file) {
          imageBase64 = fs.readFileSync(req.file.path).toString("base64");
          imageMimeType = req.file.mimetype || "image/jpeg";
        }

        try {
          const tracks: ReturnType<typeof serializeTrack>[] = [];
          for (let v = 0; v < variations; v++) {
            const varPrompt =
              variations > 1
                ? `${fullBrief}\nVariation ${v + 1}: give this take a distinct melodic motif and dynamic arc.`
                : fullBrief;
            const out = await generateWithLyria3({
              model,
              prompt: varPrompt,
              imageBase64,
              imageMimeType,
            });
            const ext: SupportedAudioFormat = out.mimeType.includes("wav") ? "wav" : "mp3";
            const tmpPath = resolveMusicPath(`tmp_lyria_${Date.now()}_${v}.${ext}`);
            fs.writeFileSync(tmpPath, out.buffer);
            const probedDur = (await probeAudioDuration(tmpPath)) || (engine === "lyria-pro" ? 90 : 30);
            fs.unlinkSync(tmpPath);

            const meta = saveAudioToVault({
              buffer: out.buffer,
              title:
                String(b.title || "").trim() ||
                `${genre} ${mood} ${variations > 1 ? `(Take ${v + 1})` : "Original"}`,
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
              historyNote: `Generated with ${model}`,
            });
            tracks.push(serializeTrack(meta));
          }
          res.json({ tracks, engineUsed: model });
          return;
        } catch (err) {
          const needsPaid = isLikelyPaidKeyError(err);
          res.status(needsPaid ? 402 : 502).json({
            error: needsPaid
              ? `${model} requires a billing-enabled Gemini API key in Settings > Secrets. You can either add a paid Gemini API key in Settings > Secrets or switch to the Free-Tier Composition Synth Engine right below to compose and synthesize real stereo audio + MIDI immediately.`
              : err instanceof Error
                ? err.message
                : `${model} generation failed.`,
            requiresPaidKey: needsPaid,
            modelUsed: model,
          });
          return;
        }
      }

      // B. FREE-TIER AI COMPOSITION & DSP SYNTHESIS ENGINE (REAL AUDIO + MIDI)
      const tracks: ReturnType<typeof serializeTrack>[] = [];
      for (let v = 0; v < variations; v++) {
        const compPrompt = [
          `Compose a rich, original multi-track musical arrangement (melody, chords, bassline, and drum steps) for this creative brief:`,
          fullBrief,
          `Target length: ~${Math.min(48, Math.max(16, Math.round((durationSec / 60) * bpm)))} beats (spanning Intro, Verse, Chorus, Bridge/Drop, Outro).`,
          variations > 1 ? `Variation ${v + 1}: craft a distinctly different melody contour and chord voicing.` : "",
          `Return 24-56 expressive melodyNotes, 16-36 chordNotes (spread across beats in triads/7ths), 16-32 bassNotes, and a 16-step drumSteps pattern (indices 0-15) matching ${genre}.`,
        ]
          .filter(Boolean)
          .join("\n");

        const rawSpec = await runMusicJsonAi<Partial<CompositionSpec>>(compPrompt, COMPOSITION_SCHEMA);
        const spec = normalizeCompositionSpec(
          {
            ...rawSpec,
            genre,
            mood,
            bpm,
            timeSignature,
            instrument: instruments.split(",")[0]?.trim() || rawSpec.instrument || "Piano",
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
          historyNote: `Composed & synthesized (${spec.bpm} BPM, ${spec.key} ${spec.scale})`,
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

  // 7. AI SONGWRITER & LYRICS STUDIO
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

      const taskMap: Record<string, string> = {
        generate: `Write complete, original, singable song lyrics in ${language} in a ${style} style (mood: ${mood}) about: "${topic}". Include clear section headers ([Intro], [Verse 1], [Pre-Chorus], [Chorus], [Verse 2], [Bridge], [Final Chorus], [Outro]) with natural rhythm and strong rhymes.`,
        improve: `Polish and elevate these lyrics in ${language} (${style} style). Strengthen imagery, cadence, rhyme schemes, and emotional hook while keeping the author's core meaning.\n\nExisting lyrics:\n${existingLyrics}`,
        "rewrite-verse": `Rewrite the requested verse/section in ${language} (${style} style) according to this instruction: "${instruction || "Make Verse 2 more vivid and rhythmic"}". Return the full updated song.\n\nExisting lyrics:\n${existingLyrics}`,
        translate: `Translate and musically adapt these lyrics into singable ${targetLanguage} while preserving poetic flow, rhyme, and section markers:\n\n${existingLyrics}`,
        multilingual: `Write a cohesive bilingual/multilingual song combining ${language} and ${targetLanguage} (${style} style, mood: ${mood}) about: "${topic || "love, resilience, and hope"}".`,
        alternatives: `Generate 3 distinct alternative Chorus + Hook options and 5 creative Song Title suggestions in ${language} (${style} style) for:\n${topic || existingLyrics.slice(0, 1200)}`,
      };

      const prompt = [
        taskMap[action] || taskMap.generate,
        "Output ONLY clean Markdown lyrics with suggested Title at the top, BPM/Key hint, and section headers. All lyrics must be 100% original.",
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
        style,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Lyrics generation failed." });
    }
  });

  // 8. AI VOCAL GENERATOR (AUTHORIZED GEMINI 3.8 TTS VOICES + FFMPEG VOCAL CHAIN + MIXING)
  router.post("/vocals", async (req, res) => {
    try {
      const b = req.body ?? {};
      const lyrics = String(b.lyrics || "").trim();
      if (!lyrics) {
        res.status(400).json({ error: "Enter lyrics or vocal lines to generate vocals." });
        return;
      }

      const voiceName = ["Kore", "Zephyr", "Puck", "Charon", "Fenrir"].includes(String(b.voiceName))
        ? String(b.voiceName)
        : "Kore";
      const vocalGender = String(b.vocalGender || "Female");
      const emotion = String(b.emotion || "Emotional & Expressive");
      const singingStyle = String(b.singingStyle || "Melodic Pop Ballad");
      const language = String(b.language || "English");
      const pitchSemitones = Number(b.pitchSemitones) || 0;
      const reverb = Number(b.reverb ?? 0.35);
      const addHarmony = Boolean(b.addHarmony);
      const addBackgroundLayer = Boolean(b.addBackgroundLayer);
      const eqTone = (String(b.eqTone || "studio") as "warm" | "bright" | "studio" | "cinematic");
      const backingTrackId = String(b.backingTrackId || "").trim();
      const backingVolume = Number(b.backingVolume ?? 0.45);
      const title = String(b.title || `AI Vocal — ${singingStyle}`).trim();

      const cleanLyrics = lyrics
        .replace(/\[[^\]]+\]/g, " ... ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 1400);

      const ttsClient = getMusicTtsClient();
      const vocalStylePrompt = `${vocalGender} vocalist performing in ${language}, ${singingStyle} cadence, ${emotion} delivery, melodic rhythmic phrasing with clear breath support`;
      let vocalWavBuffer: Buffer | null = null;
      let lastVocalErr: unknown = null;

      try {
        const ttsResp = await ttsClient.models.generateContent({
          model: "gemini-3.8-flash-lite-tts",
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: cleanLyrics,
                  speechMetadata: { style: vocalStylePrompt },
                },
              ],
            },
          ],
          config: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        });
        const inline = ttsResp.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        if (inline?.data) {
          const rawBuf = Buffer.from(inline.data, "base64");
          const mime = String(inline.mimeType || "").toLowerCase();
          vocalWavBuffer =
            mime.includes("pcm") || mime.includes("l16") || rawBuf.subarray(0, 4).toString("ascii") !== "RIFF"
              ? wrapPcmToWavBuffer(rawBuf, 24000)
              : rawBuf;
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
                    text: `Perform expressively as a ${vocalStylePrompt}:\n${cleanLyrics}`,
                  },
                ],
              },
            ],
            config: {
              responseModalities: ["AUDIO"],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
            },
          });
          const inline = fallbackResp.candidates?.[0]?.content?.parts?.[0]?.inlineData;
          if (inline?.data) {
            const rawBuf = Buffer.from(inline.data, "base64");
            const mime = String(inline.mimeType || "").toLowerCase();
            vocalWavBuffer =
              mime.includes("pcm") || mime.includes("l16") || rawBuf.subarray(0, 4).toString("ascii") !== "RIFF"
                ? wrapPcmToWavBuffer(rawBuf, 24000)
                : rawBuf;
          }
        } catch (fallbackErr) {
          lastVocalErr = fallbackErr;
        }
      }

      if (!vocalWavBuffer) {
        throw lastVocalErr instanceof Error
          ? lastVocalErr
          : new Error("Vocal synthesis returned no audio data.");
      }

      let backingPath: string | undefined;
      if (backingTrackId && isValidMusicId(backingTrackId)) {
        const bg = getMusicTrack(backingTrackId);
        if (bg?.storedFileName) {
          const p = resolveMusicPath(bg.storedFileName);
          if (fs.existsSync(p)) backingPath = p;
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
        backingVolume,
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
        historyNote: `Generated AI vocals (${voiceName}, ${singingStyle})`,
      });

      res.json({ track: serializeTrack(meta) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Vocal generation failed." });
    }
  });

  // 9. AI COMPOSER, MELODY GENERATOR & SONG STRUCTURE EDITOR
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
      const existingSpec = b.existingSpec as CompositionSpec | undefined;
      const structureInstruction = String(b.structureInstruction || "").trim();

      const aiPrompt = existingSpec && structureInstruction
        ? [
            `Modify this existing musical composition according to the user's arrangement instruction: "${structureInstruction}".`,
            `Current Composition JSON:\n${JSON.stringify(existingSpec).slice(0, 14000)}`,
            `Return the updated complete CompositionSpec JSON with adjusted sections, melodyNotes, chordNotes, bassNotes, and drumSteps.`,
          ].join("\n\n")
        : [
            `Compose an original multi-track MIDI & audio arrangement:`,
            `Brief: ${prompt}`,
            `Key: ${key} ${scale} | Tempo: ${bpm} BPM | Time Signature: ${timeSignature}`,
            `Lead Instrument: ${instrument} | Genre: ${genre} | Rhythm: ${rhythm} | Complexity: ${complexity}`,
            chordProgression ? `Preferred Chord Progression: ${chordProgression}` : "",
            `Include structured sections (Intro, Verse 1, Chorus, Bridge, Outro), 24-48 melodyNotes strictly in ${key} ${scale}, rich chordNotes, solid bassNotes, drumSteps (0-15), and concise theoryNotes explaining the harmony.`,
          ]
            .filter(Boolean)
            .join("\n");

      const rawSpec = await runMusicJsonAi<Partial<CompositionSpec>>(aiPrompt, COMPOSITION_SCHEMA);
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
        historyNote: structureInstruction
          ? `Modified arrangement: ${structureInstruction.slice(0, 80)}`
          : `Composed ${spec.instrument} arrangement in ${spec.key} ${spec.scale}`,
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
        historyNote: `Rendered edited Piano Roll & structure (${spec.melodyNotes.length} melody notes)`,
      });
      res.json({ track: serializeTrack(meta), compositionSpec: spec });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Render failed." });
    }
  });

  // 10. AI INSTRUMENT STUDIO (ISOLATED INSTRUMENT STEMS)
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
        `Put the primary performance in melodyNotes (20-44 expressive notes suited to ${instrument}'s authentic range and idiom). Keep chordNotes minimal unless ${instrument} is polyphonic (Piano/Guitar/Synth). Set drumSteps only if instrument is Drums, Tabla, or Percussion.`,
      ].join("\n");

      const rawSpec = await runMusicJsonAi<Partial<CompositionSpec>>(aiPrompt, COMPOSITION_SCHEMA);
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
          drumSteps: isPerc ? rawSpec.drumSteps || { kick: [0, 6, 10], snare: [4, 12], hihat: [0, 2, 4, 6, 8, 10, 12, 14], clap: [] } : undefined,
        },
        `${instrument} Stem — ${key} ${scale}`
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
        historyNote: `Generated isolated ${instrument} stem (${bpm} BPM, ${key} ${scale})`,
      });

      res.json({ track: serializeTrack(meta), compositionSpec: spec });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Instrument stem generation failed." });
    }
  });

  // 11. AI BEAT MAKER (AI GENERATION + SEQUENCER RENDER + MIDI)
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
        `Include authentic kick, snare, clap, hihat, openHat, perc step arrays, and a melodic bass808 array (midi notes between 31 and 48).`,
      ].join("\n");

      const rawBeat = await runMusicJsonAi<Partial<BeatPatternSpec>>(aiPrompt, BEAT_PATTERN_SCHEMA);
      const pattern: BeatPatternSpec = {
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
          bass808:
            Array.isArray(rawBeat.tracks?.bass808) && rawBeat.tracks!.bass808.length > 0
              ? rawBeat.tracks!.bass808.filter((x) => x.step >= 0 && x.step < 16)
              : [
                  { step: 0, midi: 36, velocity: 0.92 },
                  { step: 6, midi: 39, velocity: 0.85 },
                  { step: 10, midi: 34, velocity: 0.88 },
                ],
        },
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
        historyNote: `Generated ${genre} beat at ${bpm} BPM`,
      });

      res.json({ track: serializeTrack(meta), beatPattern: pattern });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Beat generation failed." });
    }
  });

  router.post("/beat/render", async (req, res) => {
    try {
      const pattern = req.body?.beatPattern as BeatPatternSpec;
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
        historyNote: `Bounced ${loops}-bar custom drum pattern (${pattern.bpm} BPM)`,
      });
      res.json({ track: serializeTrack(meta), beatPattern: pattern });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Beat bounce failed." });
    }
  });

  // 12. AI SOUND EFFECT GENERATOR
  router.post("/sfx", async (req, res) => {
    try {
      const b = req.body ?? {};
      const prompt = String(b.prompt || "").trim();
      if (!prompt) {
        res.status(400).json({ error: "Describe the sound effect to generate." });
        return;
      }
      const durationSec = Math.max(2, Math.min(20, Number(b.durationSec) || 6));
      const intensity = Math.max(0.2, Math.min(1.0, Number(b.intensity ?? 0.75)));
      const atmosphere = String(b.atmosphere || "Cinematic").trim();

      const aiPrompt = [
        `Design acoustic synthesis parameters for this sound effect:`,
        `Prompt: "${prompt}" | Target Duration: ${durationSec}s | Intensity: ${intensity} | Atmosphere: ${atmosphere}.`,
        `Choose the closest category from: rain_thunder, ocean_waves, forest_ambience, spaceship_hum, scifi_machine, horror_drone, cinematic_impact, magical_chimes, footsteps, door_creak, mechanical, game_fx.`,
      ].join("\n");

      const raw = await runMusicJsonAi<Partial<SfxDesignSpec>>(aiPrompt, SFX_DESIGN_SCHEMA);
      const validCats = new Set([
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
        "game_fx",
      ]);
      const spec: SfxDesignSpec = {
        title: raw.title || prompt.slice(0, 60),
        category: (validCats.has(String(raw.category)) ? raw.category : "spaceship_hum") as SfxDesignSpec["category"],
        durationSec,
        intensity,
        baseFreqHz: Number(raw.baseFreqHz) || 110,
        brightness: Number(raw.brightness) || 0.5,
        reverbMix: Number(raw.reverbMix ?? 0.35),
        description: raw.description || prompt,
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
        historyNote: `Synthesized ${durationSec}s SFX (${spec.category})`,
      });

      res.json({ track: serializeTrack(meta), sfxSpec: spec });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Sound effect generation failed." });
    }
  });

  // 13. PROFESSIONAL AUDIO EDITOR (SINGLE-TRACK PROCESS & MULTITRACK MIXDOWN/MERGE)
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

      const outputFormat = (["mp3", "wav", "flac", "ogg"].includes(String(b.outputFormat))
        ? String(b.outputFormat)
        : "mp3") as "mp3" | "wav" | "flac" | "ogg";

      const result = await processAudioEdit(inputPath, {
        trimStartSec: Number(b.trimStartSec) || 0,
        trimEndSec: b.trimEndSec ? Number(b.trimEndSec) : undefined,
        fadeInSec: Number(b.fadeInSec) || 0,
        fadeOutSec: Number(b.fadeOutSec) || 0,
        volumeDb: Number(b.volumeDb) || 0,
        speed: Number(b.speed) || 1.0,
        pitchSemitones: Number(b.pitchSemitones) || 0,
        reverse: String(b.reverse) === "true" || b.reverse === true,
        removeSilence: String(b.removeSilence) === "true" || b.removeSilence === true,
        loopCount: Number(b.loopCount) || 1,
        outputFormat,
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
        parentTrackId: b.trackId ? String(b.trackId) : undefined,
        notes: result.summary,
        historyNote: result.summary,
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
      const outputFormat = (["mp3", "wav", "flac", "ogg"].includes(String(b.outputFormat))
        ? String(b.outputFormat)
        : "mp3") as "mp3" | "wav" | "flac" | "ogg";

      const resolvedTracks: Array<{
        filePath: string;
        volume: number;
        offsetSec: number;
        trimStartSec?: number;
        trimEndSec?: number;
      }> = [];

      for (const item of items) {
        const id = String(item.trackId || "");
        if (!isValidMusicId(id)) continue;
        const meta = getMusicTrack(id);
        if (!meta?.storedFileName) continue;
        const fp = resolveMusicPath(meta.storedFileName);
        if (fs.existsSync(fp)) {
          resolvedTracks.push({
            filePath: fp,
            volume: Number(item.volume ?? 1),
            offsetSec: Math.max(0, Number(item.offsetSec) || 0),
            trimStartSec: item.trimStartSec ? Number(item.trimStartSec) : undefined,
            trimEndSec: item.trimEndSec ? Number(item.trimEndSec) : undefined,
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
        historyNote: `${mode === "concat" ? "Merged" : "Mixed"} ${resolvedTracks.length} tracks (${outputFormat.toUpperCase()})`,
      });

      res.json({ track: serializeTrack(saved) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Multitrack mixdown failed." });
    }
  });

  // 14. AI MIXING & MASTERING ENGINE
  router.post("/master", musicUpload.single("file"), async (req, res) => {
    try {
      const b = req.body ?? {};
      let inputPath = "";
      let baseTitle = "Mastered Track";
      let parentTrackId: string | undefined;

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

      const profile = (["streaming", "podcast", "cinematic", "studio", "radio", "social"].includes(
        String(b.profile)
      )
        ? String(b.profile)
        : "streaming") as "streaming" | "podcast" | "cinematic" | "studio" | "radio" | "social";

      const outputFormat = b.outputFormat === "wav" ? "wav" : "mp3";
      const mastered = await processMasteringChain(inputPath, {
        profile,
        bassDb: b.bassDb !== undefined ? Number(b.bassDb) : undefined,
        midDb: b.midDb !== undefined ? Number(b.midDb) : undefined,
        trebleDb: b.trebleDb !== undefined ? Number(b.trebleDb) : undefined,
        compression: b.compression !== undefined ? Number(b.compression) : undefined,
        reverb: b.reverb !== undefined ? Number(b.reverb) : undefined,
        delay: b.delay !== undefined ? Number(b.delay) : undefined,
        noiseReduction: String(b.noiseReduction) === "true" || b.noiseReduction === true,
        stereoWidth: b.stereoWidth !== undefined ? Number(b.stereoWidth) : undefined,
        vocalEnhance: String(b.vocalEnhance) === "true" || b.vocalEnhance === true,
        limiter: String(b.limiter) !== "false",
        outputFormat,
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
        historyNote: mastered.chainSummary,
      });

      res.json({ track: serializeTrack(saved), chainSummary: mastered.chainSummary });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Mastering failed." });
    } finally {
      cleanupTempFiles(req.file);
    }
  });

  // 15. AI MUSIC REMIXER (WITH EXPLICIT RIGHTS CONFIRMATION & ORIGINAL PRESERVATION)
  router.post("/remix", musicUpload.single("file"), async (req, res) => {
    try {
      const b = req.body ?? {};
      const rightsConfirmed = String(b.rightsConfirmed) === "true" || b.rightsConfirmed === true;
      if (!rightsConfirmed) {
        res.status(400).json({
          error: "Please confirm that you own or hold valid rights/licensing to remix this audio material.",
        });
        return;
      }

      let originalTrack: MusicTrackMeta | null = null;
      if (req.file) {
        const origDur = (await probeAudioDuration(req.file.path)) || 10;
        const origExt = path.extname(req.file.originalname).replace(".", "").toLowerCase();
        const safeFmt: SupportedAudioFormat = ["mp3", "wav", "flac", "ogg", "m4a"].includes(origExt)
          ? (origExt as SupportedAudioFormat)
          : "mp3";
        let origBuf: Buffer;
        let finalOrigFmt: SupportedAudioFormat = safeFmt;
        if (safeFmt === origExt) {
          origBuf = fs.readFileSync(req.file.path);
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
          historyNote: "Preserved original upload prior to remixing",
        });
      } else if (b.trackId && isValidMusicId(String(b.trackId))) {
        originalTrack = getMusicTrack(String(b.trackId));
      }

      if (!originalTrack) {
        res.status(400).json({ error: "Upload an audio track or choose one from My Music Library." });
        return;
      }

      const mode = (["instrumental", "vocal_isolate", "tempo_shift", "genre_layer"].includes(String(b.mode))
        ? String(b.mode)
        : "tempo_shift") as "instrumental" | "vocal_isolate" | "tempo_shift" | "genre_layer";
      const targetGenre = String(b.targetGenre || "Electronic").trim();
      const tempoFactor = Number(b.tempoFactor) || 1.0;
      const pitchSemitones = Number(b.pitchSemitones) || 0;

      let layerWav: Buffer | undefined;
      if (mode === "genre_layer") {
        const layerSpec = await runMusicJsonAi<Partial<CompositionSpec>>(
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
        layerWavBuffer: layerWav,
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
        historyNote: remixed.summary,
      });

      res.json({
        originalTrack: serializeTrack(originalTrack),
        remixTrack: serializeTrack(savedRemix),
        summary: remixed.summary,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Remix failed." });
    } finally {
      cleanupTempFiles(req.file);
    }
  });

  // 16. AI MUSIC ASSISTANT (PROJECT-AWARE CONVERSATIONAL PRODUCER)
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

      const plan = await runMusicJsonAi<{
        intent: "compose" | "beat" | "lyrics" | "master" | "sfx" | "chat";
        title?: string;
        genre?: string;
        mood?: string;
        bpm?: number;
        key?: string;
        instrument?: string;
        masterProfile?: "streaming" | "podcast" | "cinematic" | "studio" | "radio" | "social";
        prompt: string;
        reply?: string;
      }>(
        [
          `User request: "${message}"`,
          activeTrack
            ? `Active project in studio: "${activeTrack.title}" (${activeTrack.genre}, ${activeTrack.bpm} BPM, ${activeTrack.musicalKey}, ${activeTrack.durationSec}s).`
            : "No active project selected yet.",
          history.length > 0 ? `Recent conversation:\n${JSON.stringify(history)}` : "",
          `Decide intent:`,
          `- "compose": user wants to create/compose a melody, song, soundtrack, or add instruments.`,
          `- "beat": user wants a drum beat, hip-hop/EDM/trap/lo-fi groove.`,
          `- "lyrics": user wants song lyrics written or improved.`,
          `- "master": user wants to master/enhance the active audio track.`,
          `- "sfx": user wants a sound effect or ambient soundscape.`,
          `- "chat": user is asking about music theory, chord explanations, instrument suggestions, or general production advice (write the full helpful Markdown answer in "reply").`,
        ].join("\n\n"),
        {
          type: Type.OBJECT,
          properties: {
            intent: { type: Type.STRING },
            title: { type: Type.STRING },
            genre: { type: Type.STRING },
            mood: { type: Type.STRING },
            bpm: { type: Type.INTEGER },
            key: { type: Type.STRING },
            instrument: { type: Type.STRING },
            masterProfile: { type: Type.STRING },
            prompt: { type: Type.STRING },
            reply: { type: Type.STRING },
          },
          required: ["intent", "prompt"],
        }
      );

      if (plan.intent === "compose") {
        const rawSpec = await runMusicJsonAi<Partial<CompositionSpec>>(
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
          historyNote: `Created via AI Music Assistant: "${message.slice(0, 70)}"`,
        });
        res.json({
          reply: `I composed **"${saved.title}"** (${saved.bpm} BPM, ${saved.musicalKey}) with ${spec.sections.length} musical sections and exported both playable MP3 audio and a multi-track MIDI file.\n\n${spec.theoryNotes ? `**Arrangement Notes:** ${spec.theoryNotes}` : ""}`,
          generatedTrack: serializeTrack(saved),
        });
        return;
      }

      if (plan.intent === "beat") {
        const rawBeat = await runMusicJsonAi<Partial<BeatPatternSpec>>(
          `Design a 16-step drum & 808 beat for: ${plan.prompt}. Genre: ${plan.genre || "Electronic"}, BPM: ${plan.bpm || 120}.`,
          BEAT_PATTERN_SCHEMA
        );
        const pattern: BeatPatternSpec = {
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
            bass808: rawBeat.tracks?.bass808 || [{ step: 0, midi: 36, velocity: 0.9 }],
          },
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
          historyNote: `Created beat via AI Music Assistant (${pattern.bpm} BPM)`,
        });
        res.json({
          reply: `I built **"${saved.title}"** at **${pattern.bpm} BPM** with a custom drum groove and 808 bassline—ready to preview, open in Beat Maker, or download as MP3/MIDI.`,
          generatedTrack: serializeTrack(saved),
        });
        return;
      }

      if (plan.intent === "master" && activeTrack?.storedFileName) {
        const profile = plan.masterProfile || "streaming";
        const mastered = await processMasteringChain(resolveMusicPath(activeTrack.storedFileName), {
          profile,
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
          historyNote: mastered.chainSummary,
        });
        res.json({
          reply: `Mastered **"${activeTrack.title}"** using the **${profile}** profile.\n\n${mastered.chainSummary}`,
          generatedTrack: serializeTrack(saved),
        });
        return;
      }

      if (plan.intent === "sfx") {
        const raw = await runMusicJsonAi<Partial<SfxDesignSpec>>(
          `Design SFX synthesis parameters for: ${plan.prompt}.`,
          SFX_DESIGN_SCHEMA
        );
        const spec: SfxDesignSpec = {
          title: raw.title || plan.title || "Sound Effect",
          category: (raw.category as SfxDesignSpec["category"]) || "cinematic_impact",
          durationSec: Math.max(2, Math.min(12, Number(raw.durationSec) || 6)),
          intensity: 0.78,
          baseFreqHz: Number(raw.baseFreqHz) || 110,
          brightness: 0.5,
          reverbMix: 0.35,
          description: raw.description || plan.prompt,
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
          historyNote: `Generated SFX via AI Music Assistant`,
        });
        res.json({
          reply: `Synthesized sound effect **"${saved.title}"** (${saved.durationSec}s).`,
          generatedTrack: serializeTrack(saved),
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

      const answer =
        plan.reply ||
        (await runMusicTextAi(
          `${activeTrack ? `Active Project Context: "${activeTrack.title}" (${activeTrack.genre}, ${activeTrack.bpm} BPM, ${activeTrack.musicalKey}, notes: ${activeTrack.notes || "none"})\n\n` : ""}User Question: ${message}`
        ));
      res.json({ reply: answer });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "AI Music Assistant failed." });
    }
  });

  return router;
}
