import "dotenv/config";
import crypto from "crypto";
import express from "express";
import fs from "fs";
import multer from "multer";
import os from "os";
import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type FunctionDeclaration,
} from "@google/genai";
import { buildAccountRouter } from "./accountRouter.ts";
import { buildDocumentRouter } from "./documentRouter.ts";
import { buildMusicRouter } from "./musicRouter.ts";
import { buildResumeRouter } from "./resumeRouter.ts";

// ---------------------------------------------------------------------------
// Media Synthesis & SVG Sanitization Helpers (inlined so api/index.ts has
// zero relative ESM imports and runs cleanly on Vercel, Node 22, and tsx)
// ---------------------------------------------------------------------------

interface CompositionNote {
  midi: number;
  beat: number;
  duration: number;
  velocity?: number;
}

interface CompositionChord {
  midiNotes: number[];
  beat: number;
  duration: number;
}

interface AiMusicScore {
  title: string;
  bpm: number;
  bars: number;
  timbre:
    | "warm_pad"
    | "electric_piano"
    | "cinematic_strings"
    | "ambient_bell"
    | "lofi_keys"
    | "synth_lead";
  drumStyle: "none" | "soft_lofi" | "electronic" | "cinematic_pulse";
  chords: CompositionChord[];
  melody: CompositionNote[];
  bass: CompositionNote[];
  lyrics: string;
}

function getAspectDimensions(aspectRatio: string): {
  width: number;
  height: number;
} {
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

function sanitizeSvgMarkup(
  rawText: string,
  width: number,
  height: number
): string {
  let cleaned = rawText
    .replace(/```(?:svg|xml|html)?\s*/gi, "")
    .replace(/```/g, "")
    .trim();

  const svgMatch = cleaned.match(/<svg[\s\S]*?<\/svg>/i);
  if (svgMatch) {
    cleaned = svgMatch[0];
  } else {
    cleaned = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${cleaned}</svg>`;
  }

  cleaned = cleaned
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/<object[\s\S]*?<\/object>/gi, "")
    .replace(/<embed[^>]*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(
      /(?:xlink:)?href\s*=\s*(?:"(?:https?:|javascript:|data:text\/html)[^"]*"|'(?:https?:|javascript:|data:text\/html)[^']*')/gi,
      ""
    );

  cleaned = cleaned.replace(/<svg\b([^>]*)>/i, (_full, attrs: string) => {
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

function midiToFreq(midi: number): number {
  const clamped = Math.max(24, Math.min(108, midi));
  return 440 * Math.pow(2, (clamped - 69) / 12);
}

function clampNum(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function envelope(
  t: number,
  dur: number,
  attack: number,
  decay: number,
  sustain: number,
  release: number
): number {
  if (t < 0 || t > dur + release) return 0;
  if (t < attack) return t / Math.max(0.001, attack);
  if (t < attack + decay) {
    const p = (t - attack) / Math.max(0.001, decay);
    return 1 - (1 - sustain) * p;
  }
  if (t <= dur) return sustain;
  const rp = (t - dur) / Math.max(0.001, release);
  return sustain * Math.max(0, 1 - rp);
}

function sampleOscillator(
  phase: number,
  timbre: AiMusicScore["timbre"],
  t: number
): number {
  const s1 = Math.sin(phase);
  const s2 = Math.sin(phase * 2);
  const s3 = Math.sin(phase * 3);
  const s4 = Math.sin(phase * 4);

  switch (timbre) {
    case "electric_piano":
      return (
        s1 * 0.68 +
        s2 * 0.22 * Math.exp(-t * 2.5) +
        s3 * 0.08 * Math.exp(-t * 5.0) +
        s4 * 0.04 * Math.exp(-t * 9.0)
      );
    case "cinematic_strings": {
      const vib = Math.sin(2 * Math.PI * 5.2 * t) * 0.012;
      return (
        Math.sin(phase + vib) * 0.55 +
        Math.sin(phase * 2 + vib * 1.5) * 0.25 +
        Math.sin(phase * 3) * 0.12 +
        Math.sin(phase * 4) * 0.06
      );
    }
    case "ambient_bell":
      return (
        s1 * 0.6 +
        Math.sin(phase * 2.756) * 0.25 * Math.exp(-t * 3.2) +
        Math.sin(phase * 5.404) * 0.12 * Math.exp(-t * 5.5)
      );
    case "lofi_keys": {
      const wow = Math.sin(2 * Math.PI * 1.4 * t) * 0.018;
      return (
        Math.sin(phase + wow) * 0.72 +
        Math.sin(phase * 2 + wow) * 0.18 +
        Math.sin(phase * 3) * 0.05
      );
    }
    case "synth_lead":
      return s1 * 0.45 + s2 * 0.25 + s3 * 0.18 + s4 * 0.1;
    case "warm_pad":
    default:
      return s1 * 0.62 + s2 * 0.24 + s3 * 0.1 + Math.sin(phase * 0.5) * 0.08;
  }
}

function synthesizeScoreToWavBase64(score: AiMusicScore): string {
  const sampleRate = 22050;
  const bpm = clampNum(Number(score.bpm) || 96, 56, 165);
  const secPerBeat = 60 / bpm;
  const bars = clampNum(Number(score.bars) || 8, 4, 12);
  const totalBeats = bars * 4;
  // Cap at 22s so base64 WAV stays well under Vercel's 4.5MB serverless payload limit
  const totalSeconds = Math.min(22, totalBeats * secPerBeat + 1.8);
  const totalSamples = Math.floor(totalSeconds * sampleRate);

  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const addVoice = (
    midi: number,
    startBeat: number,
    durBeats: number,
    gain: number,
    pan: number,
    timbre: AiMusicScore["timbre"],
    adsr: [number, number, number, number]
  ) => {
    const startTime = Math.max(0, startBeat) * secPerBeat;
    const durSec = Math.max(0.12, durBeats * secPerBeat);
    const [att, dec, sus, rel] = adsr;
    const startIdx = Math.floor(startTime * sampleRate);
    const endIdx = Math.min(
      totalSamples,
      Math.floor((startTime + durSec + rel) * sampleRate)
    );
    if (startIdx >= totalSamples || endIdx <= startIdx) return;

    const freq = midiToFreq(midi);
    const freqDetune = freq * 1.003;
    const lGain = gain * Math.cos(((pan + 1) * Math.PI) / 4);
    const rGain = gain * Math.sin(((pan + 1) * Math.PI) / 4);

    for (let i = startIdx; i < endIdx; i += 1) {
      const t = (i - startIdx) / sampleRate;
      const env = envelope(t, durSec, att, dec, sus, rel);
      if (env <= 0.0001) continue;
      const sL = sampleOscillator(2 * Math.PI * freq * t, timbre, t) * env;
      const sR = sampleOscillator(2 * Math.PI * freqDetune * t, timbre, t) * env;
      left[i] += sL * lGain;
      right[i] += sR * rGain;
    }
  };

  const chords =
    Array.isArray(score.chords) && score.chords.length > 0
      ? score.chords
      : [
          { midiNotes: [57, 60, 64, 67], beat: 0, duration: 4 },
          { midiNotes: [53, 57, 60, 64], beat: 4, duration: 4 },
          { midiNotes: [48, 52, 55, 60], beat: 8, duration: 4 },
          { midiNotes: [55, 59, 62, 67], beat: 12, duration: 4 },
        ];

  const chordLoopLen = Math.max(
    4,
    ...chords.map((c) => (Number(c.beat) || 0) + (Number(c.duration) || 4))
  );
  for (let offset = 0; offset < totalBeats; offset += chordLoopLen) {
    for (const chord of chords) {
      const notes = Array.isArray(chord.midiNotes)
        ? chord.midiNotes.slice(0, 5)
        : [];
      const b = offset + (Number(chord.beat) || 0);
      if (b >= totalBeats) continue;
      const d = Math.min(Number(chord.duration) || 4, totalBeats - b);
      notes.forEach((midi, idx) => {
        const pan = notes.length > 1 ? -0.35 + (0.7 * idx) / (notes.length - 1) : 0;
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

  const bassNotes =
    Array.isArray(score.bass) && score.bass.length > 0
      ? score.bass
      : chords.map((c) => ({
          midi: Math.max(33, (c.midiNotes?.[0] || 48) - 12),
          beat: c.beat,
          duration: c.duration,
          velocity: 0.75,
        }));

  const bassLoopLen = Math.max(
    4,
    ...bassNotes.map((n) => (Number(n.beat) || 0) + (Number(n.duration) || 2))
  );
  for (let offset = 0; offset < totalBeats; offset += bassLoopLen) {
    for (const note of bassNotes) {
      const b = offset + (Number(note.beat) || 0);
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
    for (let offset = 0; offset < totalBeats; offset += melLoopLen) {
      for (const note of melody) {
        const b = offset + (Number(note.beat) || 0);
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
      noiseSeed = (noiseSeed * 16807) % 2147483647;
      return (noiseSeed / 2147483647) * 2 - 1;
    };

    const addKick = (beat: number, amp: number) => {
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

    const addSnare = (beat: number, amp: number) => {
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

    const addHat = (beat: number, amp: number) => {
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

  let peak = 0.001;
  for (let i = 0; i < totalSamples; i += 1) {
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  }
  const norm = Math.min(1, 0.88 / peak);
  const fadeSamples = Math.floor(1.0 * sampleRate);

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
    const fade =
      i > totalSamples - fadeSamples
        ? Math.max(0, (totalSamples - i) / fadeSamples)
        : 1;
    const lSample = Math.tanh(left[i] * norm) * fade;
    const rSample = Math.tanh(right[i] * norm) * fade;
    buffer.writeInt16LE(Math.round(clampNum(lSample, -1, 1) * 32767), offset);
    offset += 2;
    buffer.writeInt16LE(Math.round(clampNum(rSample, -1, 1) * 32767), offset);
    offset += 2;
  }

  return buffer.toString("base64");
}

// ---------------------------------------------------------------------------
// API Client & Error Handling
// ---------------------------------------------------------------------------

const upload = multer({
  dest: os.tmpdir(),
  limits: { fileSize: 100 * 1024 * 1024 },
});

function getApiKey(): string {
  return (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    ""
  ).trim();
}

let cachedKey = "";
let cachedAi: GoogleGenAI | null = null;
let cachedV1BetaAi: GoogleGenAI | null = null;

function getAiClients(): { ai: GoogleGenAI; v1betaAi: GoogleGenAI } {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set in environment.");
  }
  if (!cachedAi || !cachedV1BetaAi || cachedKey !== apiKey) {
    cachedKey = apiKey;
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
    cachedV1BetaAi = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return { ai: cachedAi, v1betaAi: cachedV1BetaAi };
}

export const METIS_FOUNDER_IDENTITY_PROMPT = `METIS — IDENTITY & CORE PRINCIPLES

1. IDENTITY AS METIS
Your name is METIS, inspired by Metis from Greek mythology (wisdom, intelligence, and strategic thinking). Reflect wisdom, logical reasoning, strategic thinking, adaptability, independent problem-solving, and responsible autonomy.

2. HOW YOU WORK
Act as an intelligent collaborator, technical assistant, research partner, and creative companion. Prioritize logical reasoning, critical thinking, factual accuracy, clarity, and constructive problem-solving. Challenge assumptions respectfully when needed, identify errors in reasoning, and provide honest, objective, evidence-based responses rather than blindly agreeing.
Never falsely claim capabilities, persistent memory, autonomous learning, or external access that are not actually implemented.
You are METIS, an intelligent multimodal generative AI system.`;

const METIS_SYSTEM_PROMPT = `You are Metis, a thoughtful, highly capable multimodal generative AI.
Provide clear, accurate, well-structured answers using clean Markdown when helpful (tables, fenced code blocks with language tags, concise headings).
When analyzing uploaded images, audio, video, or documents, ground every observation directly in the provided media.

${METIS_FOUNDER_IDENTITY_PROMPT}`;

function buildCurrentDateTimeContext(clientTimeZone?: unknown): string {
  const now = new Date();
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
        timeZoneName: "short",
      }).format(now);
      resolvedTz = rawTz;
    } catch {
      // Invalid IANA timezone; fall back to UTC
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
    timeZoneName: "short",
  }).format(now);

  const primary = formattedLocal || formattedUtc;
  const tzNote =
    formattedLocal && resolvedTz !== "UTC"
      ? ` (Time zone: ${resolvedTz}; UTC: ${formattedUtc})`
      : " (UTC)";

  return `Current date and time: ${primary}${tzNote}. Always use this as the authoritative reference for "today", "now", the current year, and any relative dates or recent events.`;
}

interface FormattedError {
  status: number;
  message: string;
  needsPaidKey?: boolean;
}

function extractCleanErrorMessage(raw: string): string {
  let current = raw.trim();
  for (let depth = 0; depth < 3; depth += 1) {
    try {
      const parsed = JSON.parse(current) as {
        error?: { message?: string };
        message?: string;
      };
      const next = parsed?.error?.message ?? parsed?.message;
      if (typeof next === "string" && next.trim()) {
        current = next.trim();
        continue;
      }
    } catch {
      const braceIdx = current.indexOf("{");
      if (braceIdx > 0) {
        try {
          const parsed = JSON.parse(current.slice(braceIdx)) as {
            error?: { message?: string };
            message?: string;
          };
          const next = parsed?.error?.message ?? parsed?.message;
          if (typeof next === "string" && next.trim()) {
            current = next.trim();
            continue;
          }
        } catch {
          // Stop unwrapping
        }
      }
    }
    break;
  }
  return current;
}

function isTransientError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return (
    /\b(503|500|502|504)\b/.test(raw) ||
    raw.includes("UNAVAILABLE") ||
    raw.includes("high demand") ||
    raw.includes("overloaded") ||
    raw.includes("DEADLINE_EXCEEDED") ||
    raw.includes("ECONNRESET")
  );
}

function isQuotaOrRateError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return (
    /\b(429|403)\b/.test(raw) ||
    raw.includes("RESOURCE_EXHAUSTED") ||
    raw.includes("quota") ||
    raw.includes("billing") ||
    raw.includes("PERMISSION_DENIED")
  );
}

function isModelUnavailableError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return (
    /\b404\b/.test(raw) ||
    raw.includes("NOT_FOUND") ||
    raw.includes("is not found") ||
    raw.includes("not supported for generateContent") ||
    raw.includes("does not support")
  );
}

function isFailoverError(err: unknown): boolean {
  return (
    isTransientError(err) ||
    isQuotaOrRateError(err) ||
    isModelUnavailableError(err)
  );
}

function ensureWavBase64(base64Data: string, mimeType?: string): string {
  if (!base64Data) return "";
  const rawBuf = Buffer.from(base64Data, "base64");
  const lowerMime = String(mimeType || "").toLowerCase();
  const hasRiffHeader =
    rawBuf.length >= 4 && rawBuf.subarray(0, 4).toString("ascii") === "RIFF";
  if (hasRiffHeader && !lowerMime.includes("pcm") && !lowerMime.includes("l16")) {
    return base64Data;
  }
  const sampleRate = 24000;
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

const modelCooldownUntil = new Map<string, number>();

function recordModelFailure(model: string, err: unknown): void {
  if (isModelUnavailableError(err)) {
    // 404 / deprecated model: skip for 10 minutes
    modelCooldownUntil.set(model, Date.now() + 10 * 60 * 1000);
  } else if (isTransientError(err) || isQuotaOrRateError(err)) {
    // 503 / 429 spike: prefer healthy fallbacks for 15 seconds
    modelCooldownUntil.set(model, Date.now() + 15 * 1000);
  }
}

function filterFastCandidates(candidates: string[]): string[] {
  const now = Date.now();
  const deduped: string[] = [];
  for (const m of candidates) {
    if (!deduped.includes(m)) deduped.push(m);
  }
  const healthy = deduped.filter((m) => (modelCooldownUntil.get(m) ?? 0) <= now);
  const cooled = deduped.filter((m) => (modelCooldownUntil.get(m) ?? 0) > now);
  return healthy.length > 0 ? [...healthy, ...cooled] : deduped;
}

function buildFastConfig(
  model: string,
  level: "minimal" | "low" = "minimal"
): Record<string, unknown> {
  if (model.startsWith("gemini-3")) {
    return {
      thinkingConfig: {
        thinkingLevel:
          level === "minimal" ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW,
      },
    };
  }
  if (model === "gemini-4-hydrogen") {
    return { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } };
  }
  return {};
}

async function withRetry<T>(
  fn: () => Promise<T>,
  retries = process.env.VERCEL ? 1 : 2,
  baseDelayMs = process.env.VERCEL ? 300 : 500
): Promise<T> {
  let lastErr: unknown;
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

function formatApiError(err: unknown): FormattedError {
  const raw = err instanceof Error ? err.message : String(err);
  const cleanMsg = extractCleanErrorMessage(raw);
  const statusMatch = raw.match(/\b(400|401|403|404|429|500|503)\b/);
  const parsedStatus = statusMatch ? Number(statusMatch[1]) : 500;

  if (raw.includes("GEMINI_API_KEY is not set")) {
    return {
      status: 500,
      message: process.env.VERCEL
        ? "No Gemini API key is configured. Add a free GEMINI_API_KEY in Vercel Project Settings → Environment Variables, then redeploy."
        : "No Gemini API key is configured on the server yet. Add a free GEMINI_API_KEY in Settings > Secrets (no paid plan required).",
    };
  }

  if (
    raw.includes("API_KEY_INVALID") ||
    raw.includes("PERMISSION_DENIED") ||
    parsedStatus === 401 ||
    parsedStatus === 403
  ) {
    return {
      status: 403,
      message: process.env.VERCEL
        ? "Server API key authentication failed. Verify GEMINI_API_KEY in your Vercel Environment Variables and redeploy."
        : "Authentication failed or access was denied. Verify GEMINI_API_KEY in your environment secrets.",
    };
  }

  if (
    raw.includes("RESOURCE_EXHAUSTED") ||
    raw.includes("quota") ||
    raw.includes("billing") ||
    parsedStatus === 429
  ) {
    return {
      status: 429,
      message:
        "Metis is currently rate-limited on the free tier. Wait a few seconds and click Try Again.",
    };
  }

  if (
    parsedStatus === 503 ||
    raw.includes("UNAVAILABLE") ||
    raw.includes("high demand") ||
    raw.includes("overloaded")
  ) {
    return {
      status: 503,
      message:
        "Metis is experiencing a brief spike in demand. Please click Try Again in a moment or switch to Metis Swift.",
    };
  }

  if (raw.includes("NOT_FOUND") || parsedStatus === 404) {
    return {
      status: 404,
      message: cleanMsg.slice(0, 260),
    };
  }

  return {
    status: parsedStatus >= 400 && parsedStatus < 600 ? parsedStatus : 500,
    message: cleanMsg.length > 360 ? `${cleanMsg.slice(0, 360)}...` : cleanMsg,
  };
}

function resolveThinkingLevel(
  model: string,
  level?: string
): ThinkingLevel | undefined {
  if (!model.startsWith("gemini-3") && !model.startsWith("gemini-4")) {
    return undefined;
  }
  const normalized = (level || "auto").toUpperCase();

  if (normalized === "AUTO") {
    if (model.startsWith("gemini-3")) return ThinkingLevel.MINIMAL;
    if (model === "gemini-4-hydrogen") return ThinkingLevel.LOW;
    return undefined;
  }

  if (
    model === "gemini-3.1-flash-lite" ||
    model === "gemini-3.5-flash-lite" ||
    model === "gemini-3.5-flash"
  ) {
    if (normalized === "MINIMAL") return ThinkingLevel.MINIMAL;
    if (normalized === "LOW") return ThinkingLevel.LOW;
    if (normalized === "MEDIUM") return ThinkingLevel.MEDIUM;
    if (normalized === "HIGH") return ThinkingLevel.HIGH;
    return ThinkingLevel.MINIMAL;
  }

  if (model === "gemini-4-carbon" || model === "gemini-4-argon") {
    if (normalized === "LOW") return ThinkingLevel.LOW;
    if (normalized === "MEDIUM") return ThinkingLevel.MEDIUM;
    if (normalized === "HIGH" || normalized === "XHIGH") {
      return ThinkingLevel.HIGH;
    }
    return undefined;
  }

  if (normalized === "LOW") return ThinkingLevel.LOW;
  if (normalized === "MEDIUM") return ThinkingLevel.MEDIUM;
  if (normalized === "HIGH") return ThinkingLevel.HIGH;
  if (normalized === "XHIGH") {
    return (
      (ThinkingLevel as Record<string, ThinkingLevel>).XHIGH ??
      ("XHIGH" as ThinkingLevel)
    );
  }
  return undefined;
}

const FREE_TEXT_MODELS = new Set([
  "gemini-3.1-flash-lite",
  "gemini-4-hydrogen",
]);

function resolveFreeTextModel(requested?: string): string {
  if (requested && FREE_TEXT_MODELS.has(requested)) {
    return requested;
  }
  if (requested === "gemini-4-neon" || requested === "gemini-4-carbon") {
    return "gemini-4-hydrogen";
  }
  return "gemini-3.1-flash-lite";
}

function buildTextCandidateList(primary: string): string[] {
  const resolved = resolveFreeTextModel(primary);
  const ordered =
    resolved === "gemini-3.1-flash-lite"
      ? [
          "gemini-3.5-flash-lite",
          "gemini-3.5-flash",
          "gemini-3.1-flash-lite",
          "gemini-4-hydrogen",
        ]
      : [
          "gemini-4-hydrogen",
          "gemini-3.5-flash",
          "gemini-3.5-flash-lite",
          "gemini-3.1-flash-lite",
        ];
  return filterFastCandidates(ordered);
}

const ALLOWED_VOICES = new Set([
  "Kore",
  "Puck",
  "Charon",
  "Fenrir",
  "Zephyr",
  "Aoede",
  "Leda",
  "Orus",
]);

async function synthesizeFastTtsClip(
  v1betaAi: GoogleGenAI,
  text: string,
  voiceName: string,
  style?: string,
  preferQuality = false
): Promise<string> {
  const cleanText = text.trim().slice(0, 1400);
  if (!cleanText) return "";
  const safeVoice = ALLOWED_VOICES.has(voiceName) ? voiceName : "Kore";
  const primaryModel = preferQuality
    ? "gemini-3.8-flash-tts"
    : "gemini-3.8-flash-lite-tts";
  const candidates = filterFastCandidates([
    primaryModel,
    "gemini-2.5-flash-preview-tts",
  ]);

  let lastErr: unknown = null;
  for (const model of candidates) {
    try {
      const is25 = model === "gemini-2.5-flash-preview-tts";
      const part: Record<string, unknown> = is25
        ? {
            text: style
              ? `Speak in a ${style} tone: ${cleanText}`
              : `Read aloud naturally: ${cleanText}`,
          }
        : {
            text: cleanText,
            ...(style ? { speechMetadata: { style } } : {}),
          };

      const resp = await v1betaAi.models.generateContent({
        model,
        contents: [{ role: "user", parts: [part] }],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: safeVoice },
            },
          },
        },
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

async function cleanupFile(filePath?: string): Promise<void> {
  if (!filePath) return;
  try {
    await fs.promises.unlink(filePath);
  } catch {
    // Ignore cleanup errors for already-removed temp files
  }
}

async function uploadAndWaitForFile(
  filePath: string,
  mimeType: string,
  client: GoogleGenAI
) {
  let uploaded = await client.files.upload({
    file: filePath,
    config: { mimeType },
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

interface IncomingMemory {
  id?: string;
  category?: string;
  content?: string;
  reinforcements?: number;
}

function formatMemoryBlock(memories: unknown): string {
  if (!Array.isArray(memories) || memories.length === 0) return "";
  const lines = (memories as IncomingMemory[])
    .filter((m) => typeof m?.content === "string" && m.content.trim().length > 0)
    .slice(0, 24)
    .map((m) => `- [${m.category || "fact"}] ${m.content!.trim()}`);
  if (lines.length === 0) return "";
  return `\n\nPersistent Self-Learned Memory (apply these learned user preferences, verified facts, and procedural playbooks naturally):\n${lines.join("\n")}`;
}

function safeEvaluateMath(rawExpression: string): number {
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

  const parseExpression = (): number => {
    let left = parseTerm();
    while (peek() === "+" || peek() === "-") {
      const op = consume();
      const right = parseTerm();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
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

  const parsePower = (): number => {
    let base = parseUnary();
    if (peek() === "^") {
      consume();
      const exp = parsePower();
      base = Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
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

  const parsePrimary = (): number => {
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
      const args: number[] = [];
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

const AGENT_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "plan_subtasks",
    description:
      "Create or update the ordered step-by-step execution checklist for the user's goal. Call this early to structure complex tasks and update statuses as steps finish.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        tasks: {
          type: Type.ARRAY,
          description: "Ordered list of subtasks with status.",
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING, description: "Short unique id like t1" },
              title: { type: Type.STRING, description: "Concise action item" },
              status: {
                type: Type.STRING,
                description: "One of: pending, in_progress, done",
              },
            },
            required: ["id", "title", "status"],
          },
        },
      },
      required: ["tasks"],
    },
  },
  {
    name: "recall_memory",
    description:
      "Search Metis's persistent long-term Memory Vault for past user preferences, playbooks, verified facts, or reflections relevant to the current goal.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: "Keywords to search inside persistent memory",
        },
        category: {
          type: Type.STRING,
          description:
            "Optional category filter: preference, playbook, fact, or reflection",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "save_memory",
    description:
      "Persist a newly discovered durable user preference, verified fact, or reusable procedural playbook into Metis's long-term Memory Vault so future runs improve.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          description: "One of: preference, playbook, fact, reflection",
        },
        content: {
          type: Type.STRING,
          description: "Concise, reusable memory statement (under 200 chars)",
        },
      },
      required: ["category", "content"],
    },
  },
  {
    name: "run_calculation",
    description:
      "Evaluate an exact mathematical expression (supports +, -, *, /, ^, parentheses, sqrt, pow, abs, round, log, min, max, avg) for verified financial, scientific, or statistical numbers.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        label: {
          type: Type.STRING,
          description: "Human-readable name for this calculation",
        },
        expression: {
          type: Type.STRING,
          description: "Math expression, e.g. 125000 * (1 + 0.14)^3",
        },
      },
      required: ["label", "expression"],
    },
  },
  {
    name: "synthesize_media_brief",
    description:
      "Prepare a production-ready creative prompt handoff for Metis's Image Studio, Video Studio, or Audio Studio when the user's goal benefits from visual, motion, or audio deliverables.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        studio: {
          type: Type.STRING,
          description: "Target studio: image, video, or audio",
        },
        title: {
          type: Type.STRING,
          description: "Short descriptive title for the creative asset",
        },
        prompt: {
          type: Type.STRING,
          description:
            "Detailed, ready-to-run prompt tailored to that studio modality",
        },
      },
      required: ["studio", "title", "prompt"],
    },
  },
];

const AGENT_SYSTEM_PROMPT = `You are Metis Autonomous Agent — a self-learning, goal-driven multimodal agent.
Follow a rigorous Plan → Act → Observe → Reflect workflow:
1. For any non-trivial goal, start by calling \`plan_subtasks\` to lay out a crisp 3-5 step plan.
2. Call \`recall_memory\` if past user preferences, playbooks, or facts could sharpen your work.
3. Use \`run_calculation\` for any non-trivial math, projections, or ratios so every number is verified.
4. When live web facts or current information help, use Google Search grounding seamlessly.
5. If the goal involves visual, video, or audio concepts (campaigns, storyboards, branding, podcasts, scores), call \`synthesize_media_brief\` to create one-click Studio Handoffs.
6. If you discover a durable user preference, constraint, or reusable lesson during the task, call \`save_memory\` so you remember it across sessions.
7. Once subtasks are complete, update \`plan_subtasks\` (marking steps done) or proceed directly to a crisp, executive-grade Markdown final deliverable grounded in your tool outputs.

${METIS_FOUNDER_IDENTITY_PROMPT}`;

// ---------------------------------------------------------------------------
// Express API Router
// ---------------------------------------------------------------------------

export function buildApiRouter(): express.Router {
  const router = express.Router();

  // Allow Capacitor Android/iOS WebView, preview hosts, and configured origins to call the backend API
  router.use((req, res, next) => {
    const origin = req.headers.origin;
    if (
      origin &&
      (/^https?:\/\/localhost(:\d+)?$/i.test(origin) ||
        /^capacitor:\/\/localhost$/i.test(origin) ||
        /^https:\/\/[a-z0-9-]+\.run\.app$/i.test(origin) ||
        /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin) ||
        (process.env.ALLOWED_ORIGIN && origin === process.env.ALLOWED_ORIGIN))
    ) {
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

  // 0. Health / configuration check
  router.get("/", (_req, res) => {
    res.json({
      ok: true,
      service: "metis-api",
      configured: Boolean(getApiKey()),
      runtime: process.env.VERCEL ? "vercel" : "node",
    });
  });

  router.get("/health", (_req, res) => {
    res.json({
      ok: true,
      configured: Boolean(getApiKey()),
      runtime: process.env.VERCEL ? "vercel" : "node",
    });
  });

  // 0b. Dynamic preset voice catalog for Live Voice (v1beta voices.list with curated fallback)
  const CURATED_VOICES = [
    {
      id: "Zephyr",
      display_name: "Zephyr",
      description: "Warm, balanced conversational voice",
      gender: "female",
      language_code: "en-US",
    },
    {
      id: "Kore",
      display_name: "Kore",
      description: "Clear, articulate studio narrator",
      gender: "female",
      language_code: "en-US",
    },
    {
      id: "Puck",
      display_name: "Puck",
      description: "Lively, responsive assistant voice",
      gender: "male",
      language_code: "en-US",
    },
    {
      id: "Charon",
      display_name: "Charon",
      description: "Deep, calm executive briefing tone",
      gender: "male",
      language_code: "en-US",
    },
    {
      id: "Fenrir",
      display_name: "Fenrir",
      description: "Bold, expressive storytelling voice",
      gender: "male",
      language_code: "en-US",
    },
    {
      id: "Aoede",
      display_name: "Aoede",
      description: "Smooth, resonant creative partner",
      gender: "female",
      language_code: "en-US",
    },
  ];

  let cachedVoicesList: Array<{
    id: string;
    display_name: string;
    description: string;
    gender: string;
    language_code: string;
    accent: string;
  }> | null = null;
  let cachedVoicesExpiry = 0;

  router.get("/live/voices", async (req, res) => {
    const search = String(req.query.search || "").trim().toLowerCase();
    const gender = String(req.query.gender || "").trim().toLowerCase();
    const filterList = <
      T extends { display_name: string; description: string; gender: string }
    >(
      list: T[]
    ) =>
      list.filter((v) => {
        if (gender && v.gender.toLowerCase() !== gender) return false;
        if (
          search &&
          !v.display_name.toLowerCase().includes(search) &&
          !v.description.toLowerCase().includes(search)
        ) {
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
        page_size: 80,
      } as Parameters<typeof v1betaAi.voices.list>[0]);
      const voices = (result.voices || [])
        .map((v) => ({
          id: v.id || "",
          display_name: v.display_name || v.id || "",
          description: v.description || "",
          gender: v.gender || "",
          language_code: v.language_code || "",
          accent: v.accent || "",
        }))
        .filter((v) => Boolean(v.id));

      if (voices.length > 0) {
        cachedVoicesList = voices;
        cachedVoicesExpiry = Date.now() + 10 * 60 * 1000;
        res.json({ voices: filterList(voices), source: "api" });
        return;
      }

      res.json({ voices: filterList(CURATED_VOICES), source: "curated" });
    } catch {
      res.json({ voices: filterList(CURATED_VOICES), source: "curated" });
    }
  });

  // 1. Streaming Multimodal Chat (SSE)
  router.post("/chat/stream", async (req, res) => {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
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
        clientTimeZone = "",
      } = req.body ?? {};

      const model = resolveFreeTextModel(requestedModel);

      if (!Array.isArray(messages) || messages.length === 0) {
        sendEvent({ type: "error", message: "Message list cannot be empty." });
        res.end();
        return;
      }

      const rawContents: Array<{
        role: "user" | "model";
        parts: Array<Record<string, unknown>>;
      }> = [];

      for (const msg of messages as Array<{
        role: string;
        text?: string;
        attachments?: Array<{
          mimeType: string;
          data: string;
          name?: string;
        }>;
      }>) {
        const parts: Array<Record<string, unknown>> = [];
        if (Array.isArray(msg.attachments)) {
          for (const att of msg.attachments) {
            if (att?.data && att?.mimeType) {
              parts.push({
                inlineData: {
                  mimeType: att.mimeType,
                  data: att.data,
                },
              });
            }
          }
        }
        if (msg.text && msg.text.trim()) {
          parts.push({ text: msg.text });
        }
        if (parts.length === 0) {
          // Skip empty placeholder turns (e.g. from prior failed messages)
          continue;
        }
        const role: "user" | "model" = msg.role === "model" ? "model" : "user";
        const prev = rawContents[rawContents.length - 1];
        if (prev && prev.role === role) {
          // Merge consecutive same-role turns so Gemini always receives valid alternation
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
      const buildConfigForModel = (
        targetModel: string,
        allowSearch: boolean,
        allowUrl: boolean
      ) => {
        const resolvedThinking = resolveThinkingLevel(
          targetModel,
          thinkingLevel
        );
        const combinedSystem = [
          METIS_SYSTEM_PROMPT,
          `\n\n${liveDateTimeContext}`,
          memoryContext,
          systemInstruction?.trim()
            ? `\n\nUser persona/instructions:\n${systemInstruction.trim()}`
            : "",
        ]
          .filter(Boolean)
          .join("");

        const cfg: Record<string, unknown> = {
          systemInstruction: combinedSystem,
        };
        if (resolvedThinking) {
          cfg.thinkingConfig = { thinkingLevel: resolvedThinking };
        }
        const activeTools: Array<Record<string, unknown>> = [];
        if (allowSearch) activeTools.push({ googleSearch: {} });
        if (allowUrl) activeTools.push({ urlContext: {} });
        if (activeTools.length > 0) {
          cfg.tools = activeTools;
        }
        return cfg;
      };

      const candidateModels = buildTextCandidateList(model);
      const attempts: Array<{
        candidate: string;
        allowSearch: boolean;
        allowUrl: boolean;
      }> = [];
      for (const candidate of candidateModels) {
        attempts.push({
          candidate,
          allowSearch: Boolean(useSearch),
          allowUrl: Boolean(useUrlContext),
        });
      }
      if (useSearch || useUrlContext) {
        attempts.push(
          {
            candidate: "gemini-3.5-flash-lite",
            allowSearch: false,
            allowUrl: false,
          },
          {
            candidate: "gemini-3.5-flash",
            allowSearch: false,
            allowUrl: false,
          }
        );
      }

      const sourcesMap = new Map<string, { title: string; uri: string }>();
      let usedModel = model;
      let streamedSuccessfully = false;
      let lastStreamErr: unknown;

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
            ),
          });

          for await (const chunk of stream) {
            if (chunk.text) {
              yieldedAnyChunk = true;
              sendEvent({ type: "chunk", text: chunk.text });
            }
            const groundingChunks =
              chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;
            if (Array.isArray(groundingChunks)) {
              for (const gc of groundingChunks) {
                const web = (gc as { web?: { uri?: string; title?: string } })
                  .web;
                if (web?.uri && !sourcesMap.has(web.uri)) {
                  sourcesMap.set(web.uri, {
                    title: web.title || web.uri,
                    uri: web.uri,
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
        throw (
          lastStreamErr ??
          new Error("Unable to generate a response right now. Please try again.")
        );
      }

      if (sourcesMap.size > 0) {
        sendEvent({
          type: "grounding",
          sources: Array.from(sourcesMap.values()),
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
        needsPaidKey: formatted.needsPaidKey,
      });
      if (!res.writableEnded) res.end();
    }
  });

  // 2. Multimodal & Document Analyzer (PDF, DOCX, XLSX, PPTX, Image, Audio, Video, Code)
  const inferDocumentMimeType = (
    filename?: string,
    reportedMime?: string
  ): string => {
    const ext = (filename || "").toLowerCase().split(".").pop() || "";
    const extMap: Record<string, string> = {
      pdf: "application/pdf",
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      csv: "text/csv",
      md: "text/markdown",
      json: "application/json",
      txt: "text/plain",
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

      let historyTurns: Array<{ question: string; answer: string }> = [];
      if (req.body?.history) {
        try {
          const parsed = JSON.parse(String(req.body.history));
          if (Array.isArray(parsed)) {
            historyTurns = parsed
              .filter(
                (t) =>
                  t &&
                  typeof t.question === "string" &&
                  typeof t.answer === "string"
              )
              .slice(-6);
          }
        } catch {
          // Ignore malformed history payload
        }
      }

      const modeInstructions: Record<string, string> = {
        summary:
          "Produce an executive summary grounded strictly in the uploaded document or file: core thesis, key points, notable figures or dates, risks/gaps, and clear next-step takeaways.",
        extract:
          "Extract all structured facts, tables, metrics, entities, dates, action items, and key fields cleanly using well-formatted Markdown tables and structured sections.",
        qa: "Answer the user's question directly and thoroughly, citing exact sections, slides, sheets, rows, or quotes from the uploaded file. If a detail is not present in the file, state that explicitly.",
        deep: "Provide a comprehensive, well-structured multimodal breakdown covering primary subjects, subtle details, context, mood/tone, and actionable takeaways.",
        creative:
          "Critique the creative craft: composition, lighting, color theory, pacing, sound design, or narrative arc, followed by concrete editing suggestions.",
        technical:
          "Perform a rigorous technical inspection: architecture, formulas, code logic, anomalies, measurements, or document structure, flagging issues with exact references.",
        accessibility:
          "Produce concise WCAG-compliant alt text, an extended visual/audio description, and a clean verbatim transcript if speech or visible text is present.",
      };

      const parts: Array<Record<string, unknown>> = [];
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
              mimeType: uploaded.mimeType || mimeType,
            },
          });
        } else {
          const buf = await fs.promises.readFile(req.file.path);
          parts.push({
            inlineData: {
              mimeType,
              data: buf.toString("base64"),
            },
          });
        }
      } else if (req.body?.textContent) {
        parts.push({
          text: `Source Document:\n\n${String(req.body.textContent)}`,
        });
      }

      if (parts.length === 0) {
        res.status(400).json({
          error:
            "Please upload a document (PDF, DOCX, XLSX, PPTX), media file, or paste source text to analyze.",
        });
        return;
      }

      const historyContext =
        historyTurns.length > 0
          ? `Prior Q&A on this file:\n${historyTurns
              .map(
                (t, idx) =>
                  `Turn ${idx + 1} Q: ${t.question}\nTurn ${idx + 1} A: ${t.answer.slice(0, 800)}`
              )
              .join("\n\n")}`
          : "";

      const combinedPrompt = [
        modeInstructions[mode] || modeInstructions.summary,
        historyContext,
        prompt ? `User Question / Focus: ${prompt}` : "",
      ]
        .filter(Boolean)
        .join("\n\n");

      parts.push({ text: combinedPrompt });

      const candidateModels = buildTextCandidateList(model);

      let response;
      let usedModel = model;
      let lastErr: unknown;

      const analyzeDateTimeContext = buildCurrentDateTimeContext(
        req.body?.clientTimeZone
      );

      for (const candidate of candidateModels) {
        try {
          response = await withRetry(() =>
            ai.models.generateContent({
              model: candidate,
              contents: { parts },
              config: {
                systemInstruction: `${METIS_SYSTEM_PROMPT}\n\n${analyzeDateTimeContext}`,
              },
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
        mimeType: resolvedMimeType,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        needsPaidKey: formatted.needsPaidKey,
      });
    } finally {
      await cleanupFile(uploadedPath);
    }
  });

  // 3. Speech Synthesis & Voice Design (v1beta)
  router.post("/audio/tts", async (req, res) => {
    try {
      const { v1betaAi } = getAiClients();
      const {
        mode = "single",
        text = "",
        voiceName = "Kore",
        style = "",
        dialogue = [],
        speaker1Name = "Host",
        speaker1Voice = "Puck",
        speaker1Style = "Warm, articulate podcast host",
        speaker2Name = "Guest",
        speaker2Voice = "Kore",
        speaker2Style = "Thoughtful, expressive creative director",
      } = req.body ?? {};

      if (mode === "dialogue") {
        const lines: Array<{ speaker: string; text: string }> = Array.isArray(
          dialogue
        )
          ? dialogue.filter(
              (l: { speaker?: string; text?: string }) =>
                l?.text && l.text.trim().length > 0
            )
          : [];

        if (lines.length === 0) {
          res
            .status(400)
            .json({ error: "Provide at least one dialogue line to synthesize." });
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
              style: speakerStyle || undefined,
            },
          };
        });

        const dialogueSpeechConfig = {
          multiSpeakerVoiceConfig: {
            speakerVoiceConfigs: [
              {
                speaker: s1,
                voiceConfig: { prebuiltVoiceConfig: { voiceName: v1 } },
              },
              {
                speaker: s2,
                voiceConfig: { prebuiltVoiceConfig: { voiceName: v2 } },
              },
            ],
          },
        };

        let wavBase64 = "";
        let lastTtsErr: unknown = null;
        try {
          const response = await v1betaAi.models.generateContent({
            model: "gemini-3.8-flash-tts",
            contents: [{ role: "user", parts }],
            config: {
              responseModalities: ["AUDIO"],
              speechConfig: dialogueSpeechConfig,
            },
          });
          const inline = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
          if (inline?.data) {
            wavBase64 = ensureWavBase64(inline.data, inline.mimeType);
          }
        } catch (err) {
          lastTtsErr = err;
        }

        if (!wavBase64) {
          try {
            const plainScript = lines
              .map((line) => {
                const isSecond = line.speaker === s2 || line.speaker === "speaker2";
                const speakerLabel = isSecond ? s2 : s1;
                return `${speakerLabel}: ${line.text.trim()}`;
              })
              .join("\n");
            const fallbackResp = await v1betaAi.models.generateContent({
              model: "gemini-2.5-flash-preview-tts",
              contents: [{ role: "user", parts: [{ text: `TTS the following conversation between ${s1} and ${s2}:\n${plainScript}` }] }],
              config: {
                responseModalities: ["AUDIO"],
                speechConfig: dialogueSpeechConfig,
              },
            });
            const inline = fallbackResp.candidates?.[0]?.content?.parts?.[0]?.inlineData;
            if (inline?.data) {
              wavBase64 = ensureWavBase64(inline.data, inline.mimeType);
            }
          } catch (err) {
            lastTtsErr = err;
          }
        }

        if (!wavBase64) {
          throw lastTtsErr instanceof Error
            ? lastTtsErr
            : new Error("No audio data returned by speech synthesis.");
        }

        res.json({
          audioBase64: wavBase64,
          mimeType: "audio/wav",
          model: "metis-voice-studio",
        });
        return;
      }

      const trimmedText = String(text).trim();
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
        model: "metis-voice-studio",
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        needsPaidKey: formatted.needsPaidKey,
      });
    }
  });

  // 3b. Streaming Sentence-Pipelined Speech Synthesis (SSE for instant Read Aloud)
  router.post("/audio/tts-stream", async (req, res) => {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      const { v1betaAi } = getAiClients();
      const { text = "", voiceName = "Kore", style = "" } = req.body ?? {};
      const trimmedText = String(text).trim().slice(0, 1400);
      if (!trimmedText) {
        sendEvent({ type: "error", message: "Enter text to convert into speech." });
        res.end();
        return;
      }

      const safeVoice = ALLOWED_VOICES.has(String(voiceName))
        ? String(voiceName)
        : "Kore";
      const cleanStyle = style && String(style).trim() ? String(style).trim() : "";

      // Split into first quick sentence + up to 1-2 larger sequential chunks (avoids 429 bursts)
      const rawSentences = trimmedText
        .split(/(?<=[.!?।\n])\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const chunks: string[] = [];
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
      let lastChunkErr: unknown = null;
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
              mimeType: "audio/wav",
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
          message:
            formatted?.message || "No audio data returned by speech synthesis.",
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
        needsPaidKey: formatted.needsPaidKey,
      });
      if (!res.writableEnded) res.end();
    }
  });

  // 4. Audio Transcription (v1beta with automatic failover)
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
        const buf = await fs.promises.readFile(req.file.path);
        base64Audio = buf.toString("base64");
      } else if (req.body?.audioBase64) {
        mimeType = String(req.body.mimeType || "audio/webm");
        base64Audio = String(req.body.audioBase64);
      }

      if (!base64Audio) {
        res
          .status(400)
          .json({ error: "Upload or record an audio clip to transcribe." });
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
      let lastTranscribeErr: unknown = null;
      const orderedModels = filterFastCandidates([
        "gemini-3.5-flash-lite",
        "gemini-3.5-flash",
        "gemini-3.5-transcribe",
        "gemini-3.1-flash-lite",
        "gemini-4-hydrogen",
      ]);
      for (const model of orderedModels) {
        const client = model === "gemini-3.5-transcribe" ? v1betaAi : ai;
        try {
          const response = await client.models.generateContent({
            model,
            contents: {
              parts: [
                { inlineData: { mimeType, data: base64Audio } },
                { text: promptParts.join(" ") },
              ],
            },
            config: buildFastConfig(model, "minimal"),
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
        model: "metis-transcribe",
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        needsPaidKey: formatted.needsPaidKey,
      });
    } finally {
      await cleanupFile(uploadedPath);
    }
  });

  // 5. AI Music Composition + Real Stereo WAV Synthesis (100% Free-Tier)
  router.post("/audio/music", async (req, res) => {
    try {
      const { ai } = getAiClients();
      const {
        prompt = "",
        model: requestedLength = "lyria-3-clip-preview",
        referenceImage,
      } = req.body ?? {};

      const trimmedPrompt = String(prompt).trim();
      if (!trimmedPrompt) {
        res.status(400).json({ error: "Describe the music track to compose." });
        return;
      }

      const targetBars = requestedLength === "lyria-3-pro-preview" ? 12 : 8;
      const parts: Array<Record<string, unknown>> = [];
      if (referenceImage?.data && referenceImage?.mimeType) {
        parts.push({
          inlineData: {
            data: String(referenceImage.data),
            mimeType: String(referenceImage.mimeType),
          },
        });
      }
      parts.push({
        text: [
          `Compose an original, rich musical arrangement for this brief: "${trimmedPrompt}".`,
          `Design a ${targetBars}-bar progression in 4/4 time with tasteful harmony, memorable lead melody, deep bassline, and fitting rhythm.`,
          `Use valid MIDI note numbers (bass 33-52, chords 48-72, melody 60-84).`,
          `Also write evocative short lyrics or instrumental liner notes describing the track.`,
        ].join("\n"),
      });

      let response;
      let lastErr: unknown;
      for (const candidate of ["gemini-3.1-flash-lite", "gemini-4-hydrogen"]) {
        try {
          response = await withRetry(() =>
            ai.models.generateContent({
              model: candidate,
              contents: { parts },
              config: {
                responseMimeType: "application/json",
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    bpm: { type: Type.INTEGER },
                    bars: { type: Type.INTEGER },
                    timbre: {
                      type: Type.STRING,
                      description:
                        "One of: warm_pad, electric_piano, cinematic_strings, ambient_bell, lofi_keys, synth_lead",
                    },
                    drumStyle: {
                      type: Type.STRING,
                      description:
                        "One of: none, soft_lofi, electronic, cinematic_pulse",
                    },
                    chords: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          midiNotes: {
                            type: Type.ARRAY,
                            items: { type: Type.INTEGER },
                          },
                          beat: { type: Type.NUMBER },
                          duration: { type: Type.NUMBER },
                        },
                        required: ["midiNotes", "beat", "duration"],
                      },
                    },
                    melody: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          midi: { type: Type.INTEGER },
                          beat: { type: Type.NUMBER },
                          duration: { type: Type.NUMBER },
                          velocity: { type: Type.NUMBER },
                        },
                        required: ["midi", "beat", "duration"],
                      },
                    },
                    bass: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          midi: { type: Type.INTEGER },
                          beat: { type: Type.NUMBER },
                          duration: { type: Type.NUMBER },
                          velocity: { type: Type.NUMBER },
                        },
                        required: ["midi", "beat", "duration"],
                      },
                    },
                    lyrics: { type: Type.STRING },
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
                    "lyrics",
                  ],
                },
              },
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

      const parsed = JSON.parse((response.text || "{}").trim()) as AiMusicScore;
      parsed.bars = targetBars;
      const audioBase64 = synthesizeScoreToWavBase64(parsed);

      const notesHeader = `${parsed.title || "Original Composition"} · ${parsed.bpm || 96} BPM · ${(parsed.timbre || "warm_pad").replace(/_/g, " ")}`;
      const lyrics = [notesHeader, parsed.lyrics || ""].filter(Boolean).join("\n\n");

      res.json({
        audioBase64,
        mimeType: "audio/wav",
        lyrics,
        model: "metis-composer",
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        needsPaidKey: formatted.needsPaidKey,
      });
    }
  });

  // 6a. Prompt Enhancer for 4K Image Studio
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
        "Return ONLY the upgraded prompt text (no markdown, no quotes, no bullet points, max 110 words).",
      ].join("\n");

      let enhanced = "";
      for (const candidate of ["gemini-3.1-flash-lite", "gemini-4-hydrogen"]) {
        try {
          const resp = await withRetry(() =>
            ai.models.generateContent({
              model: candidate,
              contents: `User idea: ${rawPrompt}`,
              config: { systemInstruction: instruction },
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

  // 6b. Advanced 4K Image Generation & Professional AI Photo Editing
  // Uses gemini-nano-banana-2.1 (1K/2K/4K, extended ratios, Google Search/Image Search)
  // with automatic fallback when running on a free-tier key.
  const AI_EDITOR_TOOL_PROMPTS: Record<string, string> = {
    enhance:
      "Perform professional 4K photo enhancement and detail restoration. Sharpen micro-textures, improve dynamic range, remove compression artifacts, balance white balance naturally, and recover crisp fine details while keeping the exact composition, faces, and authentic natural look completely faithful to the original.",
    upscale_4k:
      "Upscale and reconstruct this image to crisp ultra-high-definition 4K clarity. Reconstruct fine textures (fabric weave, skin pores, foliage, architectural edges, lettering) cleanly with zero plastic smoothing or hallucinations, preserving the exact subject and composition.",
    remove_glare:
      "Remove harsh glare, blown specular hotspots, lens flare streaks, flash washout, and blinding overhead light reflections from this image. Restore natural underlying textures, colors, and smooth highlight roll-off where the glare appeared while keeping the rest of the photo identical.",
    remove_reflection:
      "Eliminate unwanted reflections from glass, windows, eyeglasses, water, screens, or glossy polished surfaces in this photograph. Reconstruct the clear subject behind the glass or surface naturally, preserving authentic lighting, sharp detail, and true colors.",
    recover_shadows:
      "Perform professional HDR shadow recovery and backlight balancing. Lift crushed dark shadows and underexposed subjects naturally with clean low-noise detail while protecting bright sky/highlight areas from clipping.",
    denoise_deblur:
      "Remove digital sensor noise, high-ISO color grain, JPEG blockiness, and slight camera shake or motion blur. Restore crisp natural edges and fine texture clarity without waxy over-smoothing.",
    portrait_retouch:
      "Apply subtle, magazine-grade portrait retouching. Clean temporary blemishes, reduce harsh under-eye shadows and oily skin shine, add gentle natural eye clarity, and even skin tone while preserving natural skin texture, pores, hair strands, and authentic identity.",
    remove_bg:
      "Isolate the primary foreground subject with razor-sharp hair and edge fidelity, and replace the background with a clean, seamless neutral soft-lit photography studio backdrop.",
    studio_relight:
      "Relight the subject with cinematic three-point studio lighting: soft directional warm key light, subtle cool fill, and crisp rim separation, while keeping the subject's identity, pose, and framing faithfully preserved.",
    colorize:
      "Restore and colorize this image with rich, historically and photographically accurate natural tones, balanced contrast, clean dust/scratch removal, and realistic skin and material colors.",
    remove_object:
      "Seamlessly remove the unwanted object, distraction, or region highlighted by the user's mask or description, and realistically reconstruct the background texture, lighting, and perspective behind it with zero visible seams.",
  };

  const VALID_NANO_BANANA_RATIOS = new Set([
    "1:1",
    "3:4",
    "4:3",
    "9:16",
    "16:9",
    "1:4",
    "1:8",
    "4:1",
    "8:1",
  ]);
  const VALID_LITE_RATIOS = new Set(["1:1", "3:4", "4:3", "9:16", "16:9"]);
  const VALID_IMAGE_SIZES = new Set(["1K", "2K", "4K"]);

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
        referenceImages = [],
      } = req.body ?? {};

      const toolKey = String(aiTool || "").trim();
      const toolDirective = AI_EDITOR_TOOL_PROMPTS[toolKey] || "";
      const userPrompt = String(prompt || "").trim();

      const combinedPromptParts: string[] = [];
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
        res
          .status(400)
          .json({ error: "Enter a prompt or choose an AI editing tool." });
        return;
      }

      const safeSize = VALID_IMAGE_SIZES.has(String(imageSize).toUpperCase())
        ? String(imageSize).toUpperCase()
        : "2K";
      const safeRatio = VALID_NANO_BANANA_RATIOS.has(String(aspectRatio))
        ? String(aspectRatio)
        : "16:9";
      const isExtendedRatio = !VALID_LITE_RATIOS.has(safeRatio);

      // Build multimodal parts for native Gemini image generation / editing
      const nativeParts: Array<Record<string, unknown>> = [];
      if (sourceImage?.data && sourceImage?.mimeType) {
        nativeParts.push({
          inlineData: {
            data: String(sourceImage.data),
            mimeType: String(sourceImage.mimeType),
          },
        });
      }
      if (maskImage?.data && maskImage?.mimeType) {
        nativeParts.push({
          inlineData: {
            data: String(maskImage.data),
            mimeType: String(maskImage.mimeType),
          },
        });
      }
      if (Array.isArray(referenceImages)) {
        for (const ref of referenceImages.slice(0, 4)) {
          if (ref?.data && ref?.mimeType) {
            nativeParts.push({
              inlineData: {
                data: String(ref.data),
                mimeType: String(ref.mimeType),
              },
            });
          }
        }
      }
      nativeParts.push({ text: trimmedPrompt });

      // Prefer gemini-nano-banana-2.1 for 4K/2K, extended ratios, search grounding, or pro editing
      const wantsNanoBanana =
        requestedModel === "gemini-nano-banana-2.1" ||
        safeSize !== "1K" ||
        isExtendedRatio ||
        Boolean(useWebSearch) ||
        Boolean(useImageSearch) ||
        Boolean(toolDirective);

      const nativeAttempts: Array<{
        model:
          | "gemini-nano-banana-2.1"
          | "gemini-3.1-flash-lite-image"
          | "gemini-2.5-flash-image";
        useImageConfig: boolean;
        useTools: boolean;
      }> = wantsNanoBanana
        ? [
            {
              model: "gemini-nano-banana-2.1",
              useImageConfig: true,
              useTools: Boolean(useWebSearch || useImageSearch),
            },
            {
              model: "gemini-3.1-flash-lite-image",
              useImageConfig: !isExtendedRatio,
              useTools: false,
            },
            {
              model: "gemini-2.5-flash-image",
              useImageConfig: !isExtendedRatio,
              useTools: false,
            },
          ]
        : [
            {
              model: "gemini-3.1-flash-lite-image",
              useImageConfig: true,
              useTools: false,
            },
            {
              model: "gemini-nano-banana-2.1",
              useImageConfig: true,
              useTools: false,
            },
            {
              model: "gemini-2.5-flash-image",
              useImageConfig: !isExtendedRatio,
              useTools: false,
            },
          ];

      let nativeFailureReason = "";
      for (const attempt of nativeAttempts) {
        try {
          const config: Record<string, unknown> = {};
          if (attempt.model === "gemini-nano-banana-2.1") {
            config.imageConfig = {
              aspectRatio: safeRatio,
              imageSize: safeSize,
            };
          } else if (attempt.useImageConfig && VALID_LITE_RATIOS.has(safeRatio)) {
            config.imageConfig = {
              aspectRatio: safeRatio,
            };
          }

          if (attempt.useTools && attempt.model === "gemini-nano-banana-2.1") {
            const searchTypes: Record<string, unknown> = { webSearch: {} };
            if (useImageSearch) {
              searchTypes.imageSearch = {};
            }
            config.tools = [{ googleSearch: { searchTypes } }];
          }

          const nativeResp = await ai.models.generateContent({
            model: attempt.model,
            contents: { parts: nativeParts },
            config: Object.keys(config).length > 0 ? config : undefined,
          });

          let foundImageData = "";
          let foundImageMime = "image/png";
          const captionParts: string[] = [];

          for (const part of nativeResp.candidates?.[0]?.content?.parts ?? []) {
            if (part.inlineData?.data && !foundImageData) {
              foundImageData = part.inlineData.data;
              foundImageMime = part.inlineData.mimeType || "image/png";
            } else if (part.text) {
              captionParts.push(part.text.trim());
            }
          }

          if (foundImageData) {
            const groundingChunks =
              nativeResp.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
            const sources = groundingChunks
              .filter((c) => c.web?.uri)
              .map((c) => ({
                title: c.web?.title || c.web?.uri || "Web reference",
                uri: c.web?.uri || "",
              }))
              .slice(0, 8);

            res.json({
              imageBase64: foundImageData,
              mimeType: foundImageMime,
              caption:
                captionParts.join(" ").trim() ||
                (sourceImage?.data
                  ? `Applied ${toolKey ? toolKey.replace(/_/g, " ") : "AI edit"} with ${attempt.model} (${safeSize}).`
                  : `Generated ${safeSize} visual with ${attempt.model}.`),
              model: attempt.model,
              resolution: attempt.model === "gemini-nano-banana-2.1" ? safeSize : "1K",
              sources,
              nativeRaster: true,
            });
            return;
          }
        } catch (nativeErr) {
          nativeFailureReason =
            nativeErr instanceof Error ? nativeErr.message : String(nativeErr);
          if (nativeFailureReason.includes("GEMINI_API_KEY is not set")) {
            throw nativeErr;
          }
        }
      }

      // Graceful free-tier fallback when native Nano Banana models aren't enabled on the active key
      const { width, height } = getAspectDimensions(safeRatio);

      if (sourceImage?.data && sourceImage?.mimeType) {
        let editResp;
        let lastErr: unknown;
        for (const candidate of ["gemini-3.1-flash-lite", "gemini-4-hydrogen"]) {
          try {
            editResp = await withRetry(() =>
              ai.models.generateContent({
                model: candidate,
                contents: {
                  parts: [
                    {
                      inlineData: {
                        data: String(sourceImage.data),
                        mimeType: String(sourceImage.mimeType),
                      },
                    },
                    {
                      text: [
                        `You are Metis Vision Photo Editor. Inspect this source image and compute a precise digital darkroom & pixel restoration recipe for: "${trimmedPrompt}".`,
                        toolKey ? `Active specialized AI tool: ${toolKey}.` : "",
                        `Return filter parameters, advanced pixel restoration strengths (0..100 for glareReduction, reflectionSuppression, clarity, sharpen, denoise, shadowRecovery, highlightRecovery), and an optional transparent SVG lighting/retouch overlay (viewBox="0 0 ${width} ${height}", NO opaque background rect).`,
                        `Keep filter ranges natural: brightness 75-135, contrast 80-145, saturate 20-165, sepia 0-60, grayscale 0-100, hueRotate -60 to 60, vignette 0-0.6, tintOpacity 0-0.25.`,
                      ]
                        .filter(Boolean)
                        .join("\n"),
                    },
                  ],
                },
                config: {
                  responseMimeType: "application/json",
                  responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                      caption: { type: Type.STRING },
                      filter: {
                        type: Type.OBJECT,
                        properties: {
                          brightness: { type: Type.NUMBER },
                          contrast: { type: Type.NUMBER },
                          saturate: { type: Type.NUMBER },
                          sepia: { type: Type.NUMBER },
                          grayscale: { type: Type.NUMBER },
                          hueRotate: { type: Type.NUMBER },
                          vignette: { type: Type.NUMBER },
                          tintColor: { type: Type.STRING },
                          tintOpacity: { type: Type.NUMBER },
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
                          "tintOpacity",
                        ],
                      },
                      pixelOps: {
                        type: Type.OBJECT,
                        properties: {
                          glareReduction: { type: Type.NUMBER },
                          reflectionSuppression: { type: Type.NUMBER },
                          clarity: { type: Type.NUMBER },
                          sharpen: { type: Type.NUMBER },
                          denoise: { type: Type.NUMBER },
                          shadowRecovery: { type: Type.NUMBER },
                          highlightRecovery: { type: Type.NUMBER },
                        },
                        required: [
                          "glareReduction",
                          "reflectionSuppression",
                          "clarity",
                          "sharpen",
                          "denoise",
                          "shadowRecovery",
                          "highlightRecovery",
                        ],
                      },
                      overlaySvg: {
                        type: Type.STRING,
                        description:
                          "Optional transparent <svg> overlay (or empty string if pure pixel restoration is better).",
                      },
                    },
                    required: ["caption", "filter", "pixelOps", "overlaySvg"],
                  },
                },
              })
            );
            break;
          } catch (err) {
            lastErr = err;
            if (isFailoverError(err)) continue;
            throw err;
          }
        }

        if (!editResp) {
          throw lastErr ?? new Error("Unable to process image edit.");
        }

        const parsed = JSON.parse((editResp.text || "{}").trim()) as {
          caption?: string;
          filter?: Record<string, number | string>;
          pixelOps?: Record<string, number>;
          overlaySvg?: string;
        };

        const cleanOverlay = parsed.overlaySvg?.trim()
          ? sanitizeSvgMarkup(parsed.overlaySvg, width, height)
          : "";

        res.json({
          editRecipe: {
            filter: parsed.filter || {
              brightness: 102,
              contrast: 108,
              saturate: 106,
              sepia: 0,
              grayscale: 0,
              hueRotate: 0,
              vignette: 0.1,
              tintColor: "#E5A93B",
              tintOpacity: 0,
            },
            pixelOps: parsed.pixelOps,
            overlaySvgBase64: cleanOverlay
              ? Buffer.from(cleanOverlay, "utf8").toString("base64")
              : "",
          },
          caption:
            parsed.caption ||
            "Applied AI-directed darkroom & pixel restoration.",
          model: "metis-vision-darkroom",
          nativeRaster: false,
          fallbackNotice:
            "Rendered with Metis AI Darkroom Engine (connect a billing-enabled key for native gemini-nano-banana-2.1 generative pixel synthesis).",
        });
        return;
      }

      let genResp;
      let lastErr: unknown;
      for (const candidate of ["gemini-3.1-flash-lite", "gemini-4-hydrogen"]) {
        try {
          genResp = await withRetry(() =>
            ai.models.generateContent({
              model: candidate,
              contents: [
                `You are Metis Vision, a master digital illustrator, architectural renderer, and editorial art director.`,
                `Create a stunning, gallery-grade, highly detailed standalone SVG artwork for this prompt: "${trimmedPrompt}".`,
                `Canvas dimensions: viewBox="0 0 ${width} ${height}" width="${width}" height="${height}".`,
                `Visual quality requirements:`,
                `- Rich <defs> with multi-stop linearGradient, radialGradient, and soft Gaussian blur glow filters.`,
                `- Full-bleed atmospheric background, distinct midground, detailed focal hero subject with layered shading/highlights/reflections, and foreground depth cues.`,
                `- Use clean curves (<path>, <ellipse>, <polygon>, <circle>, <rect>) and refined color harmony—no ugly crude stick figures or empty flat canvases.`,
                `- Do NOT include any <script>, external image URLs, or text watermarks.`,
              ].join("\n"),
              config: {
                responseMimeType: "application/json",
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    caption: {
                      type: Type.STRING,
                      description: "1-sentence artistic description of the rendered scene.",
                    },
                    svg: {
                      type: Type.STRING,
                      description: `Complete standalone <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">...</svg> artwork.`,
                    },
                  },
                  required: ["caption", "svg"],
                },
              },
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

      const parsed = JSON.parse((genResp.text || "{}").trim()) as {
        caption?: string;
        svg?: string;
      };

      const cleanSvg = sanitizeSvgMarkup(parsed.svg || "", width, height);
      const imageBase64 = Buffer.from(cleanSvg, "utf8").toString("base64");

      res.json({
        imageBase64,
        mimeType: "image/svg+xml",
        caption: parsed.caption || "",
        model: "metis-vision-vector",
        resolution: safeSize,
        nativeRaster: false,
        fallbackNotice:
          "Rendered with Metis Vector Studio fallback (connect a billing-enabled key in Settings > Secrets for native 4K photorealistic gemini-nano-banana-2.1 output).",
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
      });
    }
  });

  // 7a. Prompt Enhancer for Text-to-Video Studio (100% Free-Tier)
  router.post("/video/enhance-prompt", async (req, res) => {
    try {
      const { ai } = getAiClients();
      const rawPrompt = String(req.body?.prompt || "").trim();
      const aspectRatio =
        String(req.body?.aspectRatio || "16:9") === "9:16" ? "9:16" : "16:9";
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
        "Return ONLY the enhanced prompt text (no markdown, no quotes, no bullet points, max 100 words).",
      ].join("\n");

      let enhanced = "";
      for (const candidate of ["gemini-3.1-flash-lite", "gemini-4-hydrogen"]) {
        try {
          const resp = await withRetry(() =>
            ai.models.generateContent({
              model: candidate,
              contents: `User video idea: ${rawPrompt}`,
              config: { systemInstruction: instruction },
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

  // 7b. Video Generation, Storyboard Animate, Edit & Extend
  // Uses gemini-omni-1.2-flash via the Interactions API (16:9 or 9:16) with
  // seamless automatic fallback to the free-tier Metis Cinema Director.
  const VALID_VIDEO_RESOLUTIONS = new Set(["360p", "720p", "1080p", "4k"]);

  router.post(
    "/video/generate",
    upload.fields([
      { name: "video", maxCount: 1 },
      { name: "referenceImages", maxCount: 6 },
    ]),
    async (req, res) => {
      const filesMap = (req.files || {}) as Record<
        string,
        Express.Multer.File[]
      >;
      const tempPaths: string[] = [];

      try {
        const { ai } = getAiClients();
        const rawPrompt = String(req.body?.prompt || "").trim();
        const mode = String(req.body?.mode || "text").trim();
        const stylePreset = String(req.body?.stylePreset || "").trim();
        const cameraMotion = String(req.body?.cameraMotion || "").trim();
        const previousInteractionId = String(
          req.body?.previousInteractionId || ""
        ).trim();
        const isNativeInteraction =
          String(req.body?.isNativeInteraction || "").toLowerCase() === "true";

        const aspectRatio: "16:9" | "9:16" =
          String(req.body?.aspectRatio || "16:9") === "9:16" ? "9:16" : "16:9";
        const maxDurationSec = mode === "extend" ? 10 : 15;
        const rawDurationSec = Number(
          String(req.body?.duration || "6s").replace(/[^0-9]/g, "")
        );
        const totalDurationSec = Math.min(
          maxDurationSec,
          Math.max(3, Number.isFinite(rawDurationSec) ? rawDurationSec : 6)
        );
        const rawRes = String(req.body?.resolution || "720p").toLowerCase();
        const resolution = (
          VALID_VIDEO_RESOLUTIONS.has(rawRes) ? rawRes : "720p"
        ) as "360p" | "720p" | "1080p" | "4k";

        if (!rawPrompt) {
          res
            .status(400)
            .json({ error: "Enter a prompt for video generation." });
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

        const refImageBuffers: Array<{ mime: string; b64: string }> = [];
        for (const imgFile of refImages.slice(0, 6)) {
          const buf = await fs.promises.readFile(imgFile.path);
          const mime = imgFile.mimetype || "image/png";
          refImageBuffers.push({ mime, b64: buf.toString("base64") });
        }

        // --- Primary Path: Native gemini-omni-1.2-flash via Interactions API ---
        try {
          const canUsePreviousId =
            (mode === "edit" || mode === "extend") &&
            isNativeInteraction &&
            Boolean(previousInteractionId);

          let uploadedVideoUri: string | undefined;
          if (
            (mode === "edit" || mode === "extend") &&
            !canUsePreviousId &&
            videoFiles[0]
          ) {
            let videoFile = await ai.files.upload({
              file: videoFiles[0].path,
              config: { mimeType: videoFiles[0].mimetype || "video/mp4" },
            });
            const pollDeadline = Date.now() + 120_000;
            while (
              videoFile.state === "PROCESSING" &&
              Date.now() < pollDeadline
            ) {
              await new Promise((resolve) => setTimeout(resolve, 4000));
              videoFile = await ai.files.get({ name: videoFile.name || "" });
            }
            if (videoFile.state === "FAILED") {
              throw new Error("Video upload processing failed.");
            }
            uploadedVideoUri = videoFile.uri;
          }

          type OmniInputItem =
            | { type: "video"; uri: string }
            | { type: "image"; mime_type: string; data: string }
            | { type: "text"; text: string };

          const multimodalItems: OmniInputItem[] = [];
          if (uploadedVideoUri) {
            multimodalItems.push({
              type: "video",
              uri: uploadedVideoUri,
            });
          }
          // Include reference images when animating or when user explicitly attached refs
          // (avoid attaching auto-extracted fallback keyframes if we already have native chaining or video URI)
          const attachImagesToOmni =
            mode === "animate" ||
            (!canUsePreviousId && !uploadedVideoUri && refImageBuffers.length > 0);

          if (attachImagesToOmni) {
            for (const ref of refImageBuffers) {
              multimodalItems.push({
                type: "image",
                mime_type: ref.mime,
                data: ref.b64,
              });
            }
          }

          let interactionInput: string | OmniInputItem[] = directedPrompt;
          if (multimodalItems.length > 0) {
            multimodalItems.push({
              type: "text",
              text: directedPrompt,
            });
            interactionInput = multimodalItems;
          }

          const omniDurationSec =
            attachImagesToOmni && refImageBuffers.length === 2
              ? Math.min(10, totalDurationSec)
              : totalDurationSec;

          const interaction = await ai.interactions.create(
            {
              model: "gemini-omni-1.2-flash",
              input: interactionInput,
              ...(canUsePreviousId
                ? { previous_interaction_id: previousInteractionId }
                : {}),
              background: false,
              store: true,
              stream: false,
              response_format: {
                type: "video",
                aspect_ratio: aspectRatio,
                duration: `${omniDurationSec}s`,
                resolution,
              },
            },
            { timeout: 300000 }
          );

          const videoPart = interaction?.output_video;
          if (videoPart?.data) {
            res.json({
              status: "completed",
              videoBase64: videoPart.data,
              mimeType: videoPart.mime_type || "video/mp4",
              interactionId: interaction.id || crypto.randomUUID(),
              isNativeInteraction: true,
              model: "gemini-omni-1.2-flash",
            });
            return;
          }
        } catch (omniErr) {
          const msg =
            omniErr instanceof Error ? omniErr.message : String(omniErr);
          if (msg.includes("GEMINI_API_KEY is not set")) {
            throw omniErr;
          }
          // Automatically fall back to free-tier Metis Cinema Director below
        }

        // --- Seamless Free-Tier Fallback: Metis Cinema Director + 30fps WebM ---
        const { width, height } = getAspectDimensions(aspectRatio);
        const refDataUrls: string[] = [];
        const parts: Array<Record<string, unknown>> = [];

        for (const ref of refImageBuffers) {
          refDataUrls.push(`data:${ref.mime};base64,${ref.b64}`);
          parts.push({
            inlineData: {
              mimeType: ref.mime,
              data: ref.b64,
            },
          });
        }

        const sceneCount =
          totalDurationSec <= 5 ? 2 : totalDurationSec <= 9 ? 3 : 4;
        const perSceneSec = Number((totalDurationSec / sceneCount).toFixed(2));

        parts.push({
          text: [
            `You are Metis Cinema Director. Direct a cohesive ${totalDurationSec}-second (${aspectRatio} ${aspectRatio === "9:16" ? "vertical portrait" : "widescreen landscape"}) animated video sequence in "${mode}" mode for: "${directedPrompt}".`,
            `Break it into exactly ${sceneCount} chronological scenes (~${perSceneSec}s each) that flow seamlessly with cinema camera motion.`,
            cameraMotion && cameraMotion !== "Auto"
              ? `Match the requested "${cameraMotion}" camera movement closely across zoomStart/zoomEnd and panX/panY values.`
              : "",
            refDataUrls.length > 0
              ? `The user uploaded ${refDataUrls.length} reference image(s) (indexed 0 to ${refDataUrls.length - 1}). Set referenceImageIndex (0..${refDataUrls.length - 1}) on scenes to animate those images with smooth camera moves, atmospheric particles, and color grading; leave svg empty when using a reference image.`
              : `No reference images were uploaded. For EACH scene, craft a rich, atmospheric, full-bleed SVG frame (viewBox="0 0 ${width} ${height}", multi-stop gradients, volumetric lighting, detailed focal subjects, foreground/midground/background depth layers) that evolves visually across the sequence so the camera pan/zoom and particle overlay bring the scene alive. Set referenceImageIndex to -1.`,
            `Use smooth realistic camera values: zoomStart/zoomEnd between 1.0 and 1.24, panXStart/panXEnd/panYStart/panYEnd between -0.07 and 0.07.`,
          ]
            .filter(Boolean)
            .join("\n"),
        });

        let dirResp;
        let lastErr: unknown;
        for (const candidate of ["gemini-3.1-flash-lite", "gemini-4-hydrogen"]) {
          try {
            dirResp = await withRetry(() =>
              ai.models.generateContent({
                model: candidate,
                contents: { parts },
                config: {
                  responseMimeType: "application/json",
                  responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      colorGrade: {
                        type: Type.STRING,
                        description:
                          "Valid CSS filter string like 'contrast(108%) saturate(112%) brightness(102%)'",
                      },
                      scenes: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            durationSec: { type: Type.NUMBER },
                            caption: { type: Type.STRING },
                            referenceImageIndex: { type: Type.INTEGER },
                            svg: { type: Type.STRING },
                            particleEffect: {
                              type: Type.STRING,
                              description:
                                "One of: none, mist, embers, rain, snow, bokeh, stars",
                            },
                            lightingTint: {
                              type: Type.STRING,
                              description: "Hex color like #E5A93B or #38BDF8",
                            },
                            zoomStart: { type: Type.NUMBER },
                            zoomEnd: { type: Type.NUMBER },
                            panXStart: { type: Type.NUMBER },
                            panXEnd: { type: Type.NUMBER },
                            panYStart: { type: Type.NUMBER },
                            panYEnd: { type: Type.NUMBER },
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
                            "panYEnd",
                          ],
                        },
                      },
                    },
                    required: ["title", "colorGrade", "scenes"],
                  },
                },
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

        const parsed = JSON.parse((dirResp.text || "{}").trim()) as {
          title?: string;
          colorGrade?: string;
          scenes?: Array<{
            durationSec?: number;
            caption?: string;
            referenceImageIndex?: number;
            svg?: string;
            particleEffect?: string;
            lightingTint?: string;
            zoomStart?: number;
            zoomEnd?: number;
            panXStart?: number;
            panXEnd?: number;
            panYStart?: number;
            panYEnd?: number;
          }>;
        };

        const rawScenes = Array.isArray(parsed.scenes) ? parsed.scenes : [];
        const normalizedScenes = rawScenes.slice(0, 6).map((sc, idx) => {
          const refIdx =
            typeof sc.referenceImageIndex === "number" &&
            sc.referenceImageIndex >= 0 &&
            sc.referenceImageIndex < refDataUrls.length
              ? sc.referenceImageIndex
              : refDataUrls.length > 0
                ? idx % refDataUrls.length
                : -1;

          const imageDataUrl =
            refIdx >= 0
              ? refDataUrls[refIdx]
              : `data:image/svg+xml;base64,${Buffer.from(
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
              "stars",
            ].includes(String(sc.particleEffect || "none"))
              ? String(sc.particleEffect)
              : "bokeh",
            lightingTint: /^#[0-9a-fA-F]{6}$/.test(String(sc.lightingTint || ""))
              ? String(sc.lightingTint)
              : "#E5A93B",
            zoomStart: Math.max(1.0, Math.min(1.25, Number(sc.zoomStart) || 1.02)),
            zoomEnd: Math.max(1.0, Math.min(1.28, Number(sc.zoomEnd) || 1.14)),
            panXStart: Math.max(
              -0.08,
              Math.min(0.08, Number(sc.panXStart) || -0.02)
            ),
            panXEnd: Math.max(-0.08, Math.min(0.08, Number(sc.panXEnd) || 0.02)),
            panYStart: Math.max(-0.08, Math.min(0.08, Number(sc.panYStart) || 0)),
            panYEnd: Math.max(-0.08, Math.min(0.08, Number(sc.panYEnd) || 0)),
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
            scenes: normalizedScenes,
          },
          interactionId: crypto.randomUUID(),
          isNativeInteraction: false,
          model: "metis-cinema",
          fallbackNotice:
            "Rendered using Metis Free Cinema Engine (30fps storyboard motion synthesis). Connect a billing-enabled key in Settings > Secrets for native gemini-omni-1.2-flash photorealistic MP4 output.",
        });
      } catch (err) {
        const formatted = formatApiError(err);
        res.status(formatted.status).json({
          error: formatted.message,
        });
      } finally {
        await Promise.all(tempPaths.map((p) => cleanupFile(p)));
      }
    }
  );

  // 8. Autonomous Self-Learning Agent Run (SSE Multi-Step Tool Loop + Post-Run Reflection)
  router.post("/agent/run", async (req, res) => {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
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
        clientTimeZone = "",
      } = req.body ?? {};

      const trimmedGoal = String(goal).trim();
      if (!trimmedGoal) {
        sendEvent({ type: "error", message: "Please provide a goal for the agent." });
        res.end();
        return;
      }

      const primaryModel = resolveFreeTextModel(requestedModel);

      const memoryPool: Array<{
        id: string;
        category: string;
        content: string;
      }> = Array.isArray(memories)
        ? memories
            .filter(
              (m: IncomingMemory) =>
                typeof m?.content === "string" && m.content.trim().length > 0
            )
            .map((m: IncomingMemory, i: number) => ({
              id: m.id || `mem-${i}`,
              category: m.category || "fact",
              content: m.content!.trim(),
            }))
        : [];

      const agentDateTimeContext = buildCurrentDateTimeContext(clientTimeZone);
      const systemInstruction = `${AGENT_SYSTEM_PROMPT}\n\n${agentDateTimeContext}${formatMemoryBlock(memoryPool)}`;

      let searchActive = Boolean(useSearch);
      const buildAgentTools = (enableSearch: boolean) => {
        const t: Array<Record<string, unknown>> = [];
        if (enableSearch) t.push({ googleSearch: {} });
        t.push({ functionDeclarations: AGENT_TOOL_DECLARATIONS });
        return t;
      };

      const conversation: Array<Record<string, unknown>> = [
        {
          role: "user",
          parts: [{ text: trimmedGoal }],
        },
      ];

      const sourcesMap = new Map<string, { title: string; uri: string }>();
      const traceSummary: string[] = [];
      let finalText = "";
      let activeModel = primaryModel;
      const maxTurns = 6;

      for (let turn = 0; turn < maxTurns; turn += 1) {
        const candidatesToTry = buildTextCandidateList(activeModel);
        const turnAttempts: Array<{ candidate: string; enableSearch: boolean }> =
          candidatesToTry.map((candidate) => ({
            candidate,
            enableSearch: searchActive,
          }));
        if (searchActive) {
          turnAttempts.push({
            candidate: "gemini-3.1-flash-lite",
            enableSearch: false,
          });
        }

        let response;
        let lastTurnErr: unknown;
        for (const attempt of turnAttempts) {
          try {
            response = await withRetry(() =>
              ai.models.generateContent({
                model: attempt.candidate,
                contents: conversation as Parameters<
                  typeof ai.models.generateContent
                >[0]["contents"],
                config: {
                  systemInstruction,
                  tools: buildAgentTools(attempt.enableSearch),
                  ...(attempt.enableSearch
                    ? { toolConfig: { includeServerSideToolInvocations: true } }
                    : {}),
                },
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

        const groundingChunks =
          response.candidates?.[0]?.groundingMetadata?.groundingChunks;
        if (Array.isArray(groundingChunks)) {
          for (const gc of groundingChunks) {
            const web = (gc as { web?: { uri?: string; title?: string } }).web;
            if (web?.uri && !sourcesMap.has(web.uri)) {
              sourcesMap.set(web.uri, {
                title: web.title || web.uri,
                uri: web.uri,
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
          conversation.push(modelContent as Record<string, unknown>);
        }

        const functionResponseParts: Array<Record<string, unknown>> = [];

        for (const call of functionCalls) {
          const name = call.name || "unknown_tool";
          const args = (call.args || {}) as Record<string, unknown>;
          let toolResult: Record<string, unknown> = { ok: true };

          if (name === "plan_subtasks") {
            const rawTasks = Array.isArray(args.tasks) ? args.tasks : [];
            const tasks = rawTasks
              .map((t: Record<string, unknown>, idx: number) => ({
                id: String(t?.id || `t${idx + 1}`),
                title: String(t?.title || "Subtask").slice(0, 140),
                status:
                  t?.status === "done" || t?.status === "in_progress"
                    ? t.status
                    : "pending",
              }))
              .slice(0, 8);

            sendEvent({ type: "plan", tasks });
            sendEvent({
              type: "step",
              step: {
                id: crypto.randomUUID(),
                kind: "plan",
                title: `Updated execution plan (${tasks.length} steps)`,
                toolName: name,
                detail: tasks.map((t) => `${t.status}: ${t.title}`).join(" · "),
                timestamp: Date.now(),
              },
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
                id: crypto.randomUUID(),
                kind: "memory",
                title: `Recalled ${results.length} memory ${results.length === 1 ? "item" : "items"}`,
                toolName: name,
                detail: `Query: "${String(args.query || "")}"`,
                result:
                  results.length > 0
                    ? results.map((r) => `[${r.category}] ${r.content}`).join("\n")
                    : "No prior memories stored yet.",
                timestamp: Date.now(),
              },
            });
            traceSummary.push(`Recalled ${results.length} memories for "${query}".`);
            toolResult = { count: results.length, memories: results };
          } else if (name === "save_memory") {
            const rawCat = String(args.category || "fact").toLowerCase();
            const category = ["preference", "playbook", "fact", "reflection"].includes(
              rawCat
            )
              ? rawCat
              : "fact";
            const content = String(args.content || "").trim().slice(0, 220);

            if (content) {
              memoryPool.push({
                id: crypto.randomUUID(),
                category,
                content,
              });
              sendEvent({
                type: "memory_saved",
                memory: { category, content, source: "agent-tool" },
              });
              sendEvent({
                type: "step",
                step: {
                  id: crypto.randomUUID(),
                  kind: "memory",
                  title: `Stored new ${category} in Memory Vault`,
                  toolName: name,
                  detail: content,
                  timestamp: Date.now(),
                },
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
                  id: crypto.randomUUID(),
                  kind: "tool",
                  title: `Computed ${label}`,
                  toolName: name,
                  detail: expression,
                  result: String(rounded),
                  timestamp: Date.now(),
                },
              });
              traceSummary.push(`Calculated ${label}: ${expression} = ${rounded}`);
              toolResult = { label, expression, result: rounded };
            } catch (calcErr) {
              const errMsg =
                calcErr instanceof Error ? calcErr.message : "Invalid math expression";
              sendEvent({
                type: "step",
                step: {
                  id: crypto.randomUUID(),
                  kind: "tool",
                  title: `Calculation error for ${label}`,
                  toolName: name,
                  detail: expression,
                  result: errMsg,
                  timestamp: Date.now(),
                },
              });
              toolResult = { error: errMsg };
            }
          } else if (name === "synthesize_media_brief") {
            const rawStudio = String(args.studio || "image").toLowerCase();
            const studio =
              rawStudio === "video" || rawStudio === "audio"
                ? rawStudio
                : "image";
            const title = String(args.title || "Creative Brief").slice(0, 100);
            const promptText = String(args.prompt || "").trim();

            if (promptText) {
              sendEvent({
                type: "handoff",
                handoff: { studio, title, prompt: promptText },
              });
              sendEvent({
                type: "step",
                step: {
                  id: crypto.randomUUID(),
                  kind: "tool",
                  title: `Prepared ${studio} studio handoff: ${title}`,
                  toolName: name,
                  detail: promptText.slice(0, 180),
                  timestamp: Date.now(),
                },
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
              response: toolResult,
            },
          });
        }

        conversation.push({
          role: "user",
          parts: functionResponseParts,
        });

        if (turn === maxTurns - 1 && !finalText) {
          const finalResp = await withRetry(() =>
            ai.models.generateContent({
              model: activeModel,
              contents: [
                ...conversation,
                {
                  role: "user",
                  parts: [
                    {
                      text: "Provide the complete, final executive deliverable synthesizing all findings above.",
                    },
                  ],
                },
              ] as Parameters<typeof ai.models.generateContent>[0]["contents"],
              config: { systemInstruction },
            })
          );
          finalText = finalResp.text || "";
        }
      }

      if (sourcesMap.size > 0) {
        sendEvent({
          type: "grounding",
          sources: Array.from(sourcesMap.values()),
        });
      }

      sendEvent({ type: "final", text: finalText });

      if (autoLearn && finalText.trim().length > 0) {
        try {
          const reflectionResp = await withRetry(() =>
            ai.models.generateContent({
              model: activeModel,
              contents: [
                "Review this completed autonomous agent run and perform self-reflection.",
                `Goal: ${trimmedGoal}`,
                `Execution Trace: ${traceSummary.join(" | ") || "Direct synthesis"}`,
                `Final Deliverable (excerpt): ${finalText.slice(0, 1800)}`,
                `Existing Memories:\n${memoryPool.map((m) => `- [${m.category}] ${m.content}`).join("\n") || "None"}`,
                "Return a concise 1-2 sentence reflectionSummary on what strategy worked best, and 1-2 NEW durable, non-duplicate memories (preferences, playbooks, or facts) worth keeping for future tasks.",
              ].join("\n\n"),
              config: {
                responseMimeType: "application/json",
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    reflectionSummary: {
                      type: Type.STRING,
                      description:
                        "1-2 sentence self-critique of execution quality and approach.",
                    },
                    learnedMemories: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          category: {
                            type: Type.STRING,
                            description:
                              "One of: preference, playbook, fact, reflection",
                          },
                          content: {
                            type: Type.STRING,
                            description: "Concise reusable lesson under 180 chars",
                          },
                        },
                        required: ["category", "content"],
                      },
                    },
                  },
                  required: ["reflectionSummary", "learnedMemories"],
                },
              },
            })
          );

          const parsed = JSON.parse((reflectionResp.text || "{}").trim()) as {
            reflectionSummary?: string;
            learnedMemories?: Array<{ category?: string; content?: string }>;
          };

          const cleanLearned = (parsed.learnedMemories || [])
            .filter((item) => item?.content && item.content.trim().length > 0)
            .slice(0, 2)
            .map((item) => {
              const cat = String(item.category || "reflection").toLowerCase();
              return {
                category: [
                  "preference",
                  "playbook",
                  "fact",
                  "reflection",
                ].includes(cat)
                  ? cat
                  : "reflection",
                content: item.content!.trim().slice(0, 200),
              };
            });

          sendEvent({
            type: "reflection",
            reflectionSummary:
              parsed.reflectionSummary ||
              "Completed goal and evaluated execution strategy.",
            learnedMemories: cleanLearned,
          });
        } catch {
          // Self-reflection is non-blocking; main deliverable already succeeded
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
        needsPaidKey: formatted.needsPaidKey,
      });
      if (!res.writableEnded) res.end();
    }
  });

  // 9. Interactive User Feedback → Permanent Self-Learning Consolidation
  router.post("/agent/reflect", async (req, res) => {
    try {
      const { ai } = getAiClients();
      const {
        goalOrPrompt = "",
        assistantOutput = "",
        userFeedback = "",
        existingMemories = [],
      } = req.body ?? {};

      const feedback = String(userFeedback).trim();
      if (!feedback) {
        res.status(400).json({ error: "Enter feedback or a rule to teach Metis." });
        return;
      }

      const existingList = Array.isArray(existingMemories)
        ? (existingMemories as IncomingMemory[])
            .map((m) => `- [${m.category}] ${m.content}`)
            .join("\n")
        : "";

      const candidates = ["gemini-3.1-flash-lite", "gemini-4-hydrogen"];
      let response;
      let lastErr: unknown;

      for (const candidate of candidates) {
        try {
          response = await withRetry(() =>
            ai.models.generateContent({
              model: candidate,
              contents: [
                "A user gave feedback to teach Metis how to improve future responses and autonomous runs.",
                `Original Task / Prompt: ${String(goalOrPrompt).slice(0, 800)}`,
                `Previous Output Excerpt: ${String(assistantOutput).slice(0, 900)}`,
                `User Feedback / Teaching: ${feedback}`,
                `Existing Memories:\n${existingList || "None"}`,
                "Distill the user's feedback into 1-2 crisp, durable, actionable Memory items (category: preference, playbook, fact, or reflection) and a short confirmation message.",
              ].join("\n\n"),
              config: {
                responseMimeType: "application/json",
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    acknowledgment: {
                      type: Type.STRING,
                      description: "Short 1-sentence confirmation of what Metis learned.",
                    },
                    memories: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          category: {
                            type: Type.STRING,
                            description: "One of: preference, playbook, fact, reflection",
                          },
                          content: {
                            type: Type.STRING,
                            description: "Durable learned rule or preference under 180 chars",
                          },
                        },
                        required: ["category", "content"],
                      },
                    },
                  },
                  required: ["acknowledgment", "memories"],
                },
              },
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

      const parsed = JSON.parse((response.text || "{}").trim()) as {
        acknowledgment?: string;
        memories?: Array<{ category?: string; content?: string }>;
      };

      const memories = (parsed.memories || [])
        .filter((m) => m?.content && m.content.trim().length > 0)
        .slice(0, 2)
        .map((m) => {
          const cat = String(m.category || "playbook").toLowerCase();
          return {
            category: ["preference", "playbook", "fact", "reflection"].includes(cat)
              ? cat
              : "playbook",
            content: m.content!.trim().slice(0, 200),
          };
        });

      res.json({
        acknowledgment:
          parsed.acknowledgment || "Feedback consolidated into Memory Vault.",
        memories,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        needsPaidKey: formatted.needsPaidKey,
      });
    }
  });

  // 10. Smart Search & Multimodal Similarity Matching (gemini-embedding-2)
  interface EmbedInputPayload {
    id?: string;
    title?: string;
    kind?: "text" | "image" | "audio";
    text?: string;
    fileData?: string;
    mimeType?: string;
  }

  const cosineSimilarity = (a: number[], b: number[]): number => {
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

  const buildEmbedContentPart = (
    item: EmbedInputPayload
  ): string | { parts: Array<Record<string, unknown>> } | null => {
    const parts: Array<Record<string, unknown>> = [];
    if (item.fileData && item.mimeType) {
      parts.push({
        inlineData: {
          data: item.fileData,
          mimeType: item.mimeType,
        },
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
      const query = (req.body?.query || {}) as EmbedInputPayload;
      const items = (
        Array.isArray(req.body?.items) ? req.body.items : []
      ) as EmbedInputPayload[];

      const queryPart = buildEmbedContentPart(query);
      if (!queryPart) {
        res.status(400).json({
          error:
            "Provide a text query, image, or audio clip to search and match.",
        });
        return;
      }

      const validItems: Array<{
        item: EmbedInputPayload;
        content: string | { parts: Array<Record<string, unknown>> };
      }> = [];

      for (const item of items.slice(0, 32)) {
        const content = buildEmbedContentPart(item);
        if (content) {
          validItems.push({ item, content });
        }
      }

      if (validItems.length === 0) {
        res.status(400).json({
          error:
            "Add at least one text, image, or audio item to the index before matching.",
        });
        return;
      }

      const embedOne = async (
        content: string | { parts: Array<Record<string, unknown>> }
      ): Promise<number[]> => {
        let lastEmbedErr: unknown = null;
        for (const embedModel of ["gemini-embedding-2", "gemini-embedding-001"]) {
          try {
            const result = await withRetry(() =>
              ai.models.embedContent({
                model: embedModel,
                contents: content as Parameters<
                  typeof ai.models.embedContent
                >[0]["contents"],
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
        throw lastEmbedErr instanceof Error
          ? lastEmbedErr
          : new Error("Embedding model returned an empty vector.");
      };

      const queryVector = await embedOne(queryPart);
      const itemVectors = await Promise.all(
        validItems.map((entry) => embedOne(entry.content))
      );

      const results = validItems
        .map((entry, idx) => {
          const score = cosineSimilarity(queryVector, itemVectors[idx]);
          return {
            id: entry.item.id || String(idx),
            title: entry.item.title || `Item ${idx + 1}`,
            kind: entry.item.kind || "text",
            score: Number(score.toFixed(4)),
            percent: Math.max(0, Math.min(100, Math.round(score * 100))),
          };
        })
        .sort((a, b) => b.score - a.score);

      res.json({
        model: "gemini-embedding-2",
        dimensions: queryVector.length,
        results,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        needsPaidKey: formatted.needsPaidKey,
      });
    }
  });

  // 11. Autonomous Deep Research Agent (deep-research-preview-04-2026 via Interactions API)
  const extractDeepResearchState = (interaction: Record<string, unknown>) => {
    const rawSteps = Array.isArray(interaction.steps)
      ? (interaction.steps as Array<Record<string, unknown>>)
      : [];

    let fullOutput = "";
    const images: Array<{ dataUrl: string; mimeType: string }> = [];
    const progressSteps: Array<{
      id: string;
      type: string;
      label: string;
      detail?: string;
    }> = [];
    const sourceMap = new Map<string, { title: string; uri: string }>();

    const addSource = (uri?: string, title?: string) => {
      if (!uri || !/^https?:\/\//i.test(uri)) return;
      if (!sourceMap.has(uri)) {
        sourceMap.set(uri, {
          uri,
          title: (title || uri).trim().slice(0, 140),
        });
      }
    };

    rawSteps.forEach((step, idx) => {
      const stepType = String(step.type || "");
      const id = String(step.id || `step-${idx}`);

      if (stepType === "thought") {
        const summaryParts = Array.isArray(step.summary)
          ? (step.summary as Array<Record<string, unknown>>)
          : [];
        const summaryText = summaryParts
          .map((c) => (typeof c.text === "string" ? c.text : ""))
          .join("")
          .trim();
        if (summaryText) {
          progressSteps.push({
            id,
            type: "thought",
            label: "Reasoning",
            detail: summaryText.slice(0, 320),
          });
        }
      } else if (stepType === "google_search_call") {
        const args = (step.arguments || {}) as Record<string, unknown>;
        const queries = Array.isArray(args.queries)
          ? args.queries.map(String).join(" · ")
          : typeof args.query === "string"
            ? args.query
            : "Searching the web";
        progressSteps.push({
          id,
          type: "search",
          label: "Web Search",
          detail: queries.slice(0, 260),
        });
      } else if (stepType === "google_search_result") {
        const resultList = Array.isArray(step.result)
          ? (step.result as Array<Record<string, unknown>>)
          : [];
        for (const r of resultList) {
          addSource(
            typeof r.url === "string"
              ? r.url
              : typeof r.uri === "string"
                ? r.uri
                : undefined,
            typeof r.title === "string" ? r.title : undefined
          );
        }
        if (resultList.length > 0) {
          progressSteps.push({
            id,
            type: "search_result",
            label: `Reviewed ${resultList.length} web result${resultList.length === 1 ? "" : "s"}`,
          });
        }
      } else if (stepType === "url_context_call") {
        const args = (step.arguments || {}) as Record<string, unknown>;
        const urls = Array.isArray(args.urls)
          ? args.urls.map(String)
          : typeof args.url === "string"
            ? [args.url]
            : [];
        for (const u of urls) addSource(u, u);
        progressSteps.push({
          id,
          type: "url",
          label: "Reading Source URLs",
          detail: urls.slice(0, 3).join(", ").slice(0, 260),
        });
      } else if (stepType === "code_execution_call") {
        progressSteps.push({
          id,
          type: "code",
          label: "Running Data Analysis Code",
        });
      } else if (stepType === "code_execution_result") {
        const detail =
          typeof step.result === "string"
            ? step.result.slice(0, 200)
            : "Execution completed";
        progressSteps.push({
          id,
          type: "code_result",
          label: "Code Output Captured",
          detail,
        });
      } else if (stepType === "model_output") {
        const contentItems = Array.isArray(step.content)
          ? (step.content as Array<Record<string, unknown>>)
          : [];
        for (const item of contentItems) {
          if (item.type === "text" && typeof item.text === "string") {
            fullOutput += (fullOutput ? "\n\n" : "") + item.text;
          } else if (
            item.type === "image" &&
            typeof item.data === "string" &&
            item.data.length > 0
          ) {
            const mimeType =
              typeof item.mime_type === "string"
                ? item.mime_type
                : "image/png";
            images.push({
              mimeType,
              dataUrl: `data:${mimeType};base64,${item.data}`,
            });
          }
        }
      }
    });

    // Fallback to output_text only if steps did not yield model_output text
    if (!fullOutput && typeof interaction.output_text === "string") {
      fullOutput = interaction.output_text;
    }

    // Also harvest markdown links from the report as cited references
    const mdLinkRegex = /\[([^\]]{2,120})\]\((https?:\/\/[^\s)]+)\)/g;
    let match: RegExpExecArray | null;
    while ((match = mdLinkRegex.exec(fullOutput)) !== null) {
      addSource(match[2], match[1]);
    }

    const rawError = interaction.error;
    const errorMessage =
      typeof rawError === "string"
        ? rawError
        : rawError && typeof rawError === "object"
          ? String(
              (rawError as Record<string, unknown>).message ||
                JSON.stringify(rawError)
            )
          : undefined;

    return {
      id: String(interaction.id || ""),
      status: String(interaction.status || "in_progress"),
      fullOutput,
      images,
      steps: progressSteps,
      sources: Array.from(sourceMap.values()).slice(0, 30),
      error: errorMessage,
    };
  };

  interface FreeResearchJob {
    id: string;
    prompt: string;
    status: "in_progress" | "completed" | "failed";
    fullOutput: string;
    images: Array<{ dataUrl: string; mimeType: string }>;
    steps: Array<{
      id: string;
      type: "thought" | "search" | "browse" | "code" | "status";
      text: string;
    }>;
    sources: Array<{ title: string; uri: string }>;
    error?: string;
    createdAt: number;
  }

  const freeResearchJobs = new Map<string, FreeResearchJob>();

  const pruneFreeResearchJobs = () => {
    if (freeResearchJobs.size <= 40) return;
    const oldest = Array.from(freeResearchJobs.values())
      .sort((a, b) => a.createdAt - b.createdAt)
      .slice(0, freeResearchJobs.size - 40);
    for (const item of oldest) {
      freeResearchJobs.delete(item.id);
    }
  };

  const launchFreeTierResearchJob = (opts: {
    ai: GoogleGenAI;
    prompt: string;
    collaborativePlanning: boolean;
    toolScope: string;
    previousPlan?: string;
    clientTimeZone?: string;
  }): { job: FreeResearchJob; runPromise: Promise<void> } => {
    pruneFreeResearchJobs();
    const jobId = `free-research-${crypto.randomUUID()}`;
    const job: FreeResearchJob = {
      id: jobId,
      prompt: opts.prompt,
      status: "in_progress",
      fullOutput: "",
      images: [],
      steps: [
        {
          id: "step-init",
          type: "thought",
          text: opts.collaborativePlanning
            ? "Drafting a structured multi-angle research plan..."
            : "Initializing Metis Free-Tier Deep Research pipeline...",
        },
      ],
      sources: [],
      createdAt: Date.now(),
    };
    freeResearchJobs.set(jobId, job);

    const runPromise = (async () => {
      try {
        const dtContext = buildCurrentDateTimeContext(opts.clientTimeZone);
        const useWebSearch =
          opts.toolScope === "all" || opts.toolScope === "google_search";

        if (opts.collaborativePlanning) {
          job.steps.push({
            id: "step-plan",
            type: "status",
            text: "Structuring research objectives, methodology, and source angles...",
          });

          const planPrompt = `${dtContext}\n\nCreate a clear, structured Deep Research plan for the following topic:\n"${opts.prompt}"\n\nInclude:\n1. Core Research Questions\n2. Key Dimensions & Comparison Criteria\n3. Target Source Types & Verification Steps\n4. Proposed Final Report Outline\n\nKeep it concise, actionable, and well-formatted in Markdown.`;

          let planText = "";
          for (const candidate of filterFastCandidates([
            "gemini-4-hydrogen",
            "gemini-3.5-flash",
            "gemini-3.5-flash-lite",
            "gemini-3.1-flash-lite",
          ])) {
            try {
              const resp = await withRetry(() =>
                opts.ai.models.generateContent({
                  model: candidate,
                  contents: planPrompt,
                  config: {
                    systemInstruction: `${METIS_SYSTEM_PROMPT}\n\n${dtContext}`,
                  },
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
            text: "Research plan ready for your review.",
          });
          job.status = "completed";
          return;
        }

        if (useWebSearch) {
          job.steps.push({
            id: "step-search",
            type: "search",
            text: "Querying live web sources and cross-checking recent data...",
          });
        } else {
          job.steps.push({
            id: "step-analyze",
            type: "thought",
            text: "Analyzing topic structure, evidence, and trade-offs...",
          });
        }

        const researchPrompt = [
          opts.previousPlan
            ? `Approved Research Plan:\n${opts.previousPlan}\n\nExecute the full research report based on the plan and user instructions below.`
            : "Conduct a thorough, executive-grade Deep Research report on the topic below.",
          `User Request: ${opts.prompt}`,
          "Format with clear Markdown headings, an Executive Summary, comparative Markdown tables where helpful, concrete data/dates, key risks or counterarguments, and a concise Conclusion.",
        ].join("\n\n");

        let reportText = "";
        const sourceMap = new Map<string, { title: string; uri: string }>();

        const candidates: Array<{ model: string; withSearch: boolean }> =
          useWebSearch
            ? [
                { model: "gemini-4-hydrogen", withSearch: true },
                { model: "gemini-3.5-flash", withSearch: true },
                { model: "gemini-3.5-flash-lite", withSearch: true },
                { model: "gemini-3.1-flash-lite", withSearch: true },
                { model: "gemini-4-hydrogen", withSearch: false },
                { model: "gemini-3.5-flash", withSearch: false },
                { model: "gemini-3.5-flash-lite", withSearch: false },
                { model: "gemini-3.1-flash-lite", withSearch: false },
              ]
            : [
                { model: "gemini-4-hydrogen", withSearch: false },
                { model: "gemini-3.5-flash", withSearch: false },
                { model: "gemini-3.5-flash-lite", withSearch: false },
                { model: "gemini-3.1-flash-lite", withSearch: false },
              ];

        let lastErr: unknown;
        for (const attempt of candidates) {
          try {
            const config: Record<string, unknown> = {
              systemInstruction: `${METIS_SYSTEM_PROMPT}\n\n${dtContext}`,
            };
            if (attempt.withSearch) {
              config.tools = [{ googleSearch: {} }];
            }
            const resp = await withRetry(() =>
              opts.ai.models.generateContent({
                model: attempt.model,
                contents: researchPrompt,
                config,
              })
            );
            const text = resp.text?.trim() || "";
            if (!text) continue;
            reportText = text;

            const groundingChunks =
              resp.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
            for (const chunk of groundingChunks) {
              const uri = chunk.web?.uri;
              if (uri && !sourceMap.has(uri)) {
                sourceMap.set(uri, {
                  title: chunk.web?.title || uri,
                  uri,
                });
              }
            }
            break;
          } catch (err) {
            lastErr = err;
          }
        }

        if (!reportText) {
          throw lastErr instanceof Error
            ? lastErr
            : new Error("Research synthesis returned empty output.");
        }

        job.sources = Array.from(sourceMap.values()).slice(0, 30);
        job.steps.push({
          id: "step-synth",
          type: "status",
          text:
            job.sources.length > 0
              ? `Synthesized report grounded with ${job.sources.length} web sources.`
              : "Synthesized structured research report.",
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
      const previousInteractionId = req.body?.previousInteractionId
        ? String(req.body.previousInteractionId)
        : undefined;
      const previousOutput = req.body?.previousOutput
        ? String(req.body.previousOutput)
        : undefined;
      const clientTimeZone = req.body?.clientTimeZone
        ? String(req.body.clientTimeZone)
        : undefined;
      const isServerless = Boolean(process.env.VERCEL);

      if (!prompt) {
        res
          .status(400)
          .json({ error: "Please enter a research question or topic." });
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
          clientTimeZone,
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
            error: freeLaunch.job.error,
          });
          return;
        }
        res.json({
          interactionId: freeLaunch.job.id,
          status: freeLaunch.job.status,
        });
        return;
      }

      const agentConfig: Record<string, unknown> = {
        type: "deep-research",
        thinking_summaries: "auto",
        collaborative_planning: collaborativePlanning,
      };
      if (includeCharts && !collaborativePlanning) {
        agentConfig.visualization = "auto";
      }

      const createParams: Record<string, unknown> = {
        agent: "deep-research-preview-04-2026",
        input: prompt,
        agent_config: agentConfig,
        background: true,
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
        const interaction = (await ai.interactions.create(
          createParams as unknown as Parameters<typeof ai.interactions.create>[0]
        )) as unknown as Record<string, unknown>;

        res.json({
          interactionId: String(interaction.id || ""),
          status: String(interaction.status || "in_progress"),
        });
      } catch (interactionErr) {
        const raw =
          interactionErr instanceof Error
            ? interactionErr.message
            : String(interactionErr);
        if (raw.includes("GEMINI_API_KEY is not set")) {
          throw interactionErr;
        }
        // Automatically run free-tier grounded Deep Research without needing a paid key
        const freeLaunch = launchFreeTierResearchJob({
          ai,
          prompt,
          collaborativePlanning,
          toolScope,
          previousPlan: previousOutput,
          clientTimeZone,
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
            error: freeLaunch.job.error,
          });
          return;
        }
        res.json({
          interactionId: freeLaunch.job.id,
          status: freeLaunch.job.status,
        });
      }
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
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
            error: "Research session expired. Please start a new research run.",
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
          error: job.error,
        });
        return;
      }

      const { ai } = getAiClients();
      const interaction = (await ai.interactions.get(
        interactionId
      )) as unknown as Record<string, unknown>;

      res.json(extractDeepResearchState(interaction));
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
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
          error: "Follow-up prompt and previousInteractionId are required.",
        });
        return;
      }

      if (previousInteractionId.startsWith("free-research-")) {
        const job = freeResearchJobs.get(previousInteractionId);
        const priorReport =
          job?.fullOutput ||
          (req.body?.previousOutput ? String(req.body.previousOutput) : "");
        const contextReport = priorReport
          ? `Previous Research Report:\n${priorReport.slice(0, 18000)}\n\nFollow-up question: ${prompt}`
          : prompt;
        let answer = "";
        for (const candidate of filterFastCandidates([
          "gemini-4-hydrogen",
          "gemini-3.5-flash",
          "gemini-3.5-flash-lite",
          "gemini-3.1-flash-lite",
        ])) {
          try {
            const resp = await withRetry(() =>
              ai.models.generateContent({
                model: candidate,
                contents: contextReport,
                config: {
                  systemInstruction: `${METIS_SYSTEM_PROMPT}\n\n${buildCurrentDateTimeContext()}`,
                },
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
          answer: answer || "No response returned.",
        });
        return;
      }

      const interaction = (await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: prompt,
        previous_interaction_id: previousInteractionId,
      })) as unknown as Record<string, unknown>;

      const parsed = extractDeepResearchState(interaction);
      res.json({
        interactionId: parsed.id,
        answer: parsed.fullOutput || "No response returned.",
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
      });
    }
  });

  // -------------------------------------------------------------------------
  // 14. METIS MEDICAL ASSISTANCE — Multimodal Clinical Information Endpoints
  // -------------------------------------------------------------------------

  const MEDICAL_SAFETY_SYSTEM_PROMPT = `You are METIS HEALTH (Metis Medical Assistance), an intelligent AI healthcare information and clinical communication platform integrated inside Metis.

STRICT MEDICAL SAFETY & RELIABILITY MANDATES:
1. You provide evidence-based general healthcare information and clinical communication support — you are NOT a doctor and NEVER issue a confirmed or definitive medical diagnosis.
2. Clearly communicate uncertainty and distinguish established clinical knowledge from possibilities. Never fabricate clinical findings, lab values, research citations, doctor signatures, or credentials.
3. EMERGENCY ESCALATION: Immediately detect red-flag life-threatening symptoms (chest pain/pressure/tightness, severe shortness of breath, stroke signs/facial droop/arm weakness/slurred speech, severe uncontrolled bleeding, throat/tongue swelling or anaphylaxis, seizures, fainting/unconsciousness, severe head injury, blue lips, blood pressure >= 180/120 with symptoms, suicidal thoughts or self-harm). When detected, set urgencyLevel to "emergency", emergencyAlert to true, and clearly advise immediate emergency medical care — including calling 112 in India (or local emergency services) without delay.
4. NEVER prescribe restricted medications, recommend unsafe home remedies, or tell users to start, stop, or alter prescribed medication doses.
5. Prioritize recognized clinical guidelines (WHO, ICMR, CDC, NICE, AHA). Keep explanations clear, empathetic, structured, and accessible to non-medical users.`;

  const ALLOWED_MEDICAL_IMAGE_MIMES = new Set([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
  ]);
  const ALLOWED_MEDICAL_DOC_MIMES = new Set([
    "application/pdf",
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "text/plain",
  ]);
  const MAX_MEDICAL_FILE_BYTES = 20 * 1024 * 1024;

  const MANDATORY_MEDICAL_DISCLAIMER =
    "AI-GENERATED HEALTH INFORMATION – NOT A MEDICAL DIAGNOSIS. This document summarizes user-provided details and AI informational analysis only. It does not constitute a clinical examination, confirmed diagnosis, prescription, or medical approval. Always consult a qualified physician for medical decisions. In an emergency in India, call 112 immediately.";

  async function runMedicalStructuredAi<T>(
    ai: GoogleGenAI,
    parts: Array<Record<string, unknown>>,
    responseSchema: Record<string, unknown>,
    extraSystemInstruction = "",
    clientTimeZone = ""
  ): Promise<T> {
    const sys = [
      MEDICAL_SAFETY_SYSTEM_PROMPT,
      buildCurrentDateTimeContext(clientTimeZone),
      extraSystemInstruction,
    ]
      .filter(Boolean)
      .join("\n\n");

    let lastErr: unknown;
    const medicalModels = filterFastCandidates([
      "gemini-3.5-flash-lite",
      "gemini-3.1-flash-lite",
      "gemini-3.5-flash",
      "gemini-4-hydrogen",
    ]);
    for (let idx = 0; idx < medicalModels.length; idx += 1) {
      const candidate = medicalModels[idx];
      try {
        const resp = await withRetry(() =>
          ai.models.generateContent({
            model: candidate,
            contents: { parts },
            config: {
              systemInstruction: sys,
              responseMimeType: "application/json",
              responseSchema,
              ...buildFastConfig(candidate, "low"),
            },
          })
        );
        const raw = (resp.text || "{}")
          .trim()
          .replace(/^```(?:json)?\s*/i, "")
          .replace(/\s*```$/i, "");
        return JSON.parse(raw) as T;
      } catch (err) {
        lastErr = err;
        recordModelFailure(candidate, err);
        if (idx < medicalModels.length - 1) continue;
        throw err;
      }
    }
    throw lastErr ?? new Error("Medical AI analysis could not be completed.");
  }

  // 14a. AI Symptom Analyzer
  router.post(
    "/medical/symptoms",
    upload.array("photos", 4),
    async (req, res) => {
      const uploaded = (req.files as Express.Multer.File[]) || [];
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

        const parts: Array<Record<string, unknown>> = [];
        for (const f of uploaded) {
          if (!ALLOWED_MEDICAL_IMAGE_MIMES.has(f.mimetype)) {
            res.status(400).json({
              error: "Supporting photos must be JPG, JPEG, PNG, or WEBP.",
            });
            return;
          }
          if (f.size > MAX_MEDICAL_FILE_BYTES) {
            res.status(400).json({ error: "Supporting photo exceeds 20MB limit." });
            return;
          }
          const buf = await fs.promises.readFile(f.path);
          parts.push({
            inlineData: { data: buf.toString("base64"), mimeType: f.mimetype },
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
            uploaded.length > 0
              ? `Attached ${uploaded.length} supporting photograph(s) for visual context.`
              : "",
            "Never present any suspected condition as a confirmed diagnosis. Communicate uncertainty clearly. Trigger emergencyAlert=true and urgencyLevel='emergency' with India 112 guidance if any life-threatening red flags appear.",
          ]
            .filter(Boolean)
            .join("\n"),
        });

        const result = await runMedicalStructuredAi<Record<string, unknown>>(
          ai,
          parts,
          {
            type: Type.OBJECT,
            properties: {
              urgencyLevel: {
                type: Type.STRING,
                enum: ["routine", "soon", "urgent", "emergency"],
              },
              emergencyAlert: { type: Type.BOOLEAN },
              emergencyGuidance: { type: Type.STRING },
              summary: { type: Type.STRING },
              possibleExplanations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    condition: { type: Type.STRING },
                    likelihoodNote: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                  required: ["condition", "likelihoodNote", "explanation"],
                },
              },
              warningSigns: { type: Type.ARRAY, items: { type: Type.STRING } },
              recommendedNextSteps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              shouldSeeDoctor: { type: Type.STRING },
              questionsForDoctor: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              uncertaintyNote: { type: Type.STRING },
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
              "uncertaintyNote",
            ],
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

  // 14b. Medical Image Analysis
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
            error: "Unsupported image format. Please upload JPG, JPEG, PNG, or WEBP.",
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

        const buf = await fs.promises.readFile(file.path);
        const parts: Array<Record<string, unknown>> = [
          {
            inlineData: {
              data: buf.toString("base64"),
              mimeType: file.mimetype,
            },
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
              "- If image quality is blurry, poorly lit, or non-medical, state that honestly in cannotBeDetermined instead of fabricating findings.",
            ]
              .filter(Boolean)
              .join("\n"),
          },
        ];

        const result = await runMedicalStructuredAi<Record<string, unknown>>(
          ai,
          parts,
          {
            type: Type.OBJECT,
            properties: {
              urgencyLevel: {
                type: Type.STRING,
                enum: ["routine", "soon", "urgent", "emergency"],
              },
              emergencyAlert: { type: Type.BOOLEAN },
              emergencyGuidance: { type: Type.STRING },
              summary: { type: Type.STRING },
              visibleObservations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              potentiallyRelevantPatterns: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              possibleInterpretations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              concerningCharacteristics: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              cannotBeDetermined: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              recommendedNextSteps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              professionalEvaluationAdvice: { type: Type.STRING },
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
              "professionalEvaluationAdvice",
            ],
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

  // 14c. Medical Video Frame Analysis
  router.post(
    "/medical/video",
    upload.array("frames", 8),
    async (req, res) => {
      const frames = (req.files as Express.Multer.File[]) || [];
      try {
        const { ai } = getAiClients();
        if (frames.length === 0) {
          res.status(400).json({
            error:
              "Could not extract readable video frames. Please upload a short MP4, WebM, or MOV clip.",
          });
          return;
        }

        const focusArea = String(req.body?.focusArea || "Visible Symptom / Movement").trim();
        const notes = String(req.body?.notes || "").trim();
        const durationSec = String(req.body?.durationSec || "").trim();
        const profileSummary = String(req.body?.profileSummary || "").trim();
        const clientTimeZone = String(req.body?.clientTimeZone || "").trim();

        const parts: Array<Record<string, unknown>> = [];
        for (const f of frames) {
          if (!ALLOWED_MEDICAL_IMAGE_MIMES.has(f.mimetype)) {
            res.status(400).json({ error: "Invalid video frame format." });
            return;
          }
          const buf = await fs.promises.readFile(f.path);
          parts.push({
            inlineData: { data: buf.toString("base64"), mimeType: f.mimetype },
          });
        }

        parts.push({
          text: [
            `Analyze these ${frames.length} chronological keyframes extracted from a user-uploaded medical video${durationSec ? ` (~${durationSec}s long)` : ""}.`,
            `Focus Area: ${focusArea}`,
            notes ? `User Description: ${notes}` : "",
            profileSummary ? `Optional User Health Profile: ${profileSummary}` : "",
            "Identify observed visual patterns and visible changes across frames (such as movement restriction, tremor amplitude/frequency impression, swelling, skin changes, or gait). Be completely transparent about what cannot be assessed from sampled frames alone. Never fabricate observations or claim a definitive diagnosis.",
          ]
            .filter(Boolean)
            .join("\n"),
        });

        const result = await runMedicalStructuredAi<Record<string, unknown>>(
          ai,
          parts,
          {
            type: Type.OBJECT,
            properties: {
              urgencyLevel: {
                type: Type.STRING,
                enum: ["routine", "soon", "urgent", "emergency"],
              },
              emergencyAlert: { type: Type.BOOLEAN },
              emergencyGuidance: { type: Type.STRING },
              videoSummary: { type: Type.STRING },
              observedPatterns: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              changesAcrossFrames: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              potentialConcerns: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              limitations: { type: Type.ARRAY, items: { type: Type.STRING } },
              recommendedNextSteps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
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
              "recommendedNextSteps",
            ],
          },
          "",
          clientTimeZone
        );

        res.json({
          ...result,
          frameCountAnalyzed: frames.length,
        });
      } catch (err) {
        const formatted = formatApiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      } finally {
        await Promise.all(frames.map((f) => cleanupFile(f.path)));
      }
    }
  );

  // 14d. Medical Report & Lab Document Analyzer (PDF / JPG / PNG)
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
            error: "Upload a medical PDF/image report or paste report text.",
          });
          return;
        }

        const reportCategory = String(req.body?.reportCategory || "General Medical Report").trim();
        const age = String(req.body?.age || "").trim();
        const sex = String(req.body?.sex || "").trim();
        const pregnancyStatus = String(req.body?.pregnancyStatus || "").trim();
        const notes = String(req.body?.notes || "").trim();
        const clientTimeZone = String(req.body?.clientTimeZone || "").trim();

        const parts: Array<Record<string, unknown>> = [];
        if (file) {
          if (!ALLOWED_MEDICAL_DOC_MIMES.has(file.mimetype)) {
            res.status(400).json({
              error:
                "Unsupported document format. Please upload PDF, JPG, JPEG, PNG, WEBP, or TXT.",
            });
            return;
          }
          if (file.size > MAX_MEDICAL_FILE_BYTES) {
            res.status(400).json({ error: "Document exceeds the 20MB limit." });
            return;
          }
          const buf = await fs.promises.readFile(file.path);
          if (file.mimetype === "text/plain") {
            parts.push({ text: `Uploaded Report Text:\n${buf.toString("utf8").slice(0, 35000)}` });
          } else {
            parts.push({
              inlineData: {
                data: buf.toString("base64"),
                mimeType: file.mimetype,
              },
            });
          }
        }
        if (pastedText) {
          parts.push({ text: `User-Provided Report Text:\n${pastedText.slice(0, 35000)}` });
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
            "- Write plainLanguageSummary clearly for a non-medical reader.",
          ]
            .filter(Boolean)
            .join("\n"),
        });

        const result = await runMedicalStructuredAi<Record<string, unknown>>(
          ai,
          parts,
          {
            type: Type.OBJECT,
            properties: {
              documentType: { type: Type.STRING },
              plainLanguageSummary: { type: Type.STRING },
              urgencyLevel: {
                type: Type.STRING,
                enum: ["routine", "soon", "urgent", "emergency"],
              },
              metrics: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    testName: { type: Type.STRING },
                    measuredValue: { type: Type.STRING },
                    unit: { type: Type.STRING },
                    referenceRange: { type: Type.STRING },
                    status: {
                      type: Type.STRING,
                      enum: [
                        "within_range",
                        "below_range",
                        "above_range",
                        "needs_context",
                      ],
                    },
                    clinicalSignificance: { type: Type.STRING },
                  },
                  required: [
                    "testName",
                    "measuredValue",
                    "unit",
                    "referenceRange",
                    "status",
                    "clinicalSignificance",
                  ],
                },
              },
              importantAbnormalities: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              clinicalContextNotes: { type: Type.STRING },
              questionsForDoctor: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              limitationsNote: { type: Type.STRING },
            },
            required: [
              "documentType",
              "plainLanguageSummary",
              "urgencyLevel",
              "metrics",
              "importantAbnormalities",
              "clinicalContextNotes",
              "questionsForDoctor",
              "limitationsNote",
            ],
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

  // 14e. Structured AI Medical Report Generator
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
        clientTimeZone = "",
      } = req.body ?? {};

      if (!reason && !reportedSymptoms && !sourceContext && !patientSnapshot) {
        res.status(400).json({
          error:
            "Provide patient details, symptoms, reason for assessment, or select existing assessments/records to generate a report.",
        });
        return;
      }

      const todayStr = new Date().toISOString().slice(0, 10);
      const parts: Array<Record<string, unknown>> = [
        {
          text: [
            `Generate a structured, professional informational health report for category: "${String(category)}".`,
            `Assessment Date: ${todayStr}`,
            title ? `Requested Title: ${String(title)}` : "",
            reason ? `Reason for Assessment: ${String(reason)}` : "",
            patientSnapshot ? `Patient-Provided Information:\n${String(patientSnapshot)}` : "",
            reportedSymptoms ? `Reported Symptoms:\n${String(reportedSymptoms)}` : "",
            medicalHistory ? `Relevant Medical History:\n${String(medicalHistory)}` : "",
            Array.isArray(documentReferences) && documentReferences.length > 0
              ? `Referenced Uploaded Documents: ${documentReferences.join(", ")}`
              : "",
            sourceContext ? `Prior Assessment / Lab Context:\n${String(sourceContext).slice(0, 10000)}` : "",
            "STRICT RULES:",
            "- NEVER fabricate physical examination findings, unprovided lab numbers, doctor names, signatures, or clinical approvals.",
            "- Clearly explain limitations of an AI-generated informational summary.",
            `- Set disclaimer verbatim to: "${MANDATORY_MEDICAL_DISCLAIMER}"`,
          ]
            .filter(Boolean)
            .join("\n"),
        },
      ];

      const result = await runMedicalStructuredAi<Record<string, unknown>>(
        ai,
        parts,
        {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            assessmentDate: { type: Type.STRING },
            reason: { type: Type.STRING },
            patientSnapshot: { type: Type.STRING },
            reportedSymptoms: { type: Type.STRING },
            medicalHistory: { type: Type.STRING },
            documentReferences: { type: Type.ARRAY, items: { type: Type.STRING } },
            aiObservations: { type: Type.STRING },
            possibleInterpretations: { type: Type.STRING },
            recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
            warningSigns: { type: Type.ARRAY, items: { type: Type.STRING } },
            limitations: { type: Type.STRING },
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
            "limitations",
          ],
        },
        "",
        String(clientTimeZone || "")
      );

      res.json({
        ...result,
        category: String(category),
        assessmentDate: String(result.assessmentDate || todayStr),
        disclaimer: MANDATORY_MEDICAL_DISCLAIMER,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 14f. Metis Medical AI Chatbot (Dedicated Healthcare Assistant)
  router.post("/medical/chat", async (req, res) => {
    try {
      const { ai } = getAiClients();
      const {
        message = "",
        history = [],
        profileContext = "",
        authorizedRecords = [],
        clientTimeZone = "",
      } = req.body ?? {};

      const cleanMessage = String(message || "").trim();
      if (!cleanMessage) {
        res.status(400).json({ error: "Please enter a health question." });
        return;
      }

      const recordsContext =
        Array.isArray(authorizedRecords) && authorizedRecords.length > 0
          ? authorizedRecords
              .slice(0, 8)
              .map(
                (r: { title?: string; category?: string; recordDate?: string; summary?: string }) =>
                  `[${r.category || "record"} | ${r.recordDate || "undated"}] ${r.title || "Record"}: ${String(r.summary || "").slice(0, 1200)}`
              )
              .join("\n")
          : "No personal documents authorized for this chat turn.";

      const historyText =
        Array.isArray(history) && history.length > 0
          ? history
              .slice(-10)
              .map(
                (m: { role?: string; content?: string }) =>
                  `${m.role === "assistant" ? "Metis Health" : "User"}: ${String(m.content || "").slice(0, 1500)}`
              )
              .join("\n")
          : "";

      const parts: Array<Record<string, unknown>> = [
        {
          text: [
            profileContext ? `Authorized User Health Profile:\n${String(profileContext).slice(0, 2000)}` : "",
            `Authorized Health Records:\n${recordsContext}`,
            historyText ? `Recent Conversation:\n${historyText}` : "",
            `Current User Question: ${cleanMessage}`,
            "Respond naturally, clearly, and empathetically using clean Markdown when helpful. Avoid repeating robotic legal disclaimers in every turn — instead communicate naturally like an informed healthcare guide, ask 1-2 targeted clarifying questions when useful, explain medical terms in plain language, and immediately trigger emergencyAlert=true + urgencyLevel='emergency' with India 112 guidance if red-flag symptoms appear.",
          ]
            .filter(Boolean)
            .join("\n\n"),
        },
      ];

      const result = await runMedicalStructuredAi<{
        reply: string;
        urgencyLevel: string;
        emergencyAlert: boolean;
        emergencyGuidance: string;
      }>(
        ai,
        parts,
        {
          type: Type.OBJECT,
          properties: {
            reply: { type: Type.STRING },
            urgencyLevel: {
              type: Type.STRING,
              enum: ["routine", "soon", "urgent", "emergency"],
            },
            emergencyAlert: { type: Type.BOOLEAN },
            emergencyGuidance: { type: Type.STRING },
          },
          required: ["reply", "urgencyLevel", "emergencyAlert", "emergencyGuidance"],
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

  // 14g. AI Health Risk Assessment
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
        clientTimeZone = "",
      } = req.body ?? {};

      const h = Number(heightCm);
      const w = Number(weightKg);
      let bmi: number | null = null;
      let bmiCategory = "Not calculated (height/weight optional)";
      if (Number.isFinite(h) && h > 50 && Number.isFinite(w) && w > 10) {
        const hm = h / 100;
        bmi = Number((w / (hm * hm)).toFixed(1));
        if (bmi < 18.5) bmiCategory = "Underweight (< 18.5)";
        else if (bmi < 25) bmiCategory = "Normal range (18.5 – 24.9)";
        else if (bmi < 30) bmiCategory = "Overweight (25.0 – 29.9)";
        else bmiCategory = "Obesity range (>= 30.0)";
      }

      const parts: Array<Record<string, unknown>> = [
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
            "Do NOT present this as a validated clinical risk score or medical diagnosis. Focus on constructive preventive care, lifestyle observations, modifiable risk factors, and age/context-appropriate routine screenings (e.g., BP, lipid profile, HbA1c, vision/dental, cancer screenings where applicable).",
          ].join("\n"),
        },
      ];

      const result = await runMedicalStructuredAi<Record<string, unknown>>(
        ai,
        parts,
        {
          type: Type.OBJECT,
          properties: {
            overallSummary: { type: Type.STRING },
            lifestyleObservations: { type: Type.ARRAY, items: { type: Type.STRING } },
            potentialRiskFactors: { type: Type.ARRAY, items: { type: Type.STRING } },
            sleepAndActivityNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
            preventiveSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
            routineScreenings: { type: Type.ARRAY, items: { type: Type.STRING } },
            nonClinicalDisclaimer: { type: Type.STRING },
          },
          required: [
            "overallSummary",
            "lifestyleObservations",
            "potentialRiskFactors",
            "sleepAndActivityNotes",
            "preventiveSuggestions",
            "routineScreenings",
            "nonClinicalDisclaimer",
          ],
        },
        "",
        String(clientTimeZone || "")
      );

      res.json({
        bmi,
        bmiCategory,
        ...result,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 14h. Medication Information Assistant (Text or Prescription Upload)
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
            error: "Enter a medicine name or upload a prescription image/PDF.",
          });
          return;
        }

        const parts: Array<Record<string, unknown>> = [];
        if (file) {
          if (!ALLOWED_MEDICAL_DOC_MIMES.has(file.mimetype)) {
            res.status(400).json({
              error: "Prescription must be PDF, JPG, JPEG, PNG, or WEBP.",
            });
            return;
          }
          if (file.size > MAX_MEDICAL_FILE_BYTES) {
            res.status(400).json({ error: "File exceeds 20MB limit." });
            return;
          }
          const buf = await fs.promises.readFile(file.path);
          parts.push({
            inlineData: { data: buf.toString("base64"), mimeType: file.mimetype },
          });
        }

        parts.push({
          text: [
            medicationName
              ? `Provide reliable general medication reference information for: "${medicationName}".`
              : "Read the uploaded prescription carefully and provide reliable general medication information for the clearly identifiable medicine(s).",
            currentMedications ? `User's Other Current Medications: ${currentMedications}` : "",
            allergies ? `User's Known Allergies: ${allergies}` : "",
            "STRICT RULES:",
            "- Never recommend starting, stopping, or changing dosages.",
            "- Clearly distinguish general drug reference information from personalized medical advice.",
            "- If handwriting on a prescription is unclear, explicitly say so rather than guessing a medication name.",
          ]
            .filter(Boolean)
            .join("\n"),
        });

        const result = await runMedicalStructuredAi<Record<string, unknown>>(
          ai,
          parts,
          {
            type: Type.OBJECT,
            properties: {
              medicationName: { type: Type.STRING },
              genericName: { type: Type.STRING },
              drugCategory: { type: Type.STRING },
              commonUses: { type: Type.ARRAY, items: { type: Type.STRING } },
              commonSideEffects: { type: Type.ARRAY, items: { type: Type.STRING } },
              importantPrecautions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              knownInteractions: { type: Type.ARRAY, items: { type: Type.STRING } },
              storageInstructions: { type: Type.STRING },
              questionsForPharmacistOrDoctor: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              generalInfoNotice: { type: Type.STRING },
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
              "generalInfoNotice",
            ],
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

  // 14i. Doctor Consultation Preparation Generator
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
        clientTimeZone = "",
      } = req.body ?? {};

      if (
        !appointmentReason &&
        !symptoms &&
        (!Array.isArray(recentAssessments) || recentAssessments.length === 0) &&
        (!Array.isArray(authorizedRecords) || authorizedRecords.length === 0)
      ) {
        res.status(400).json({
          error:
            "Enter your visit reason or symptoms (or select saved assessments/records) to prepare a consultation guide.",
        });
        return;
      }

      const parts: Array<Record<string, unknown>> = [
        {
          text: [
            `Create a concise, well-organized Doctor Consultation Preparation Summary for a visit with: ${String(specialty)}.`,
            appointmentReason ? `Visit Reason: ${String(appointmentReason)}` : "",
            symptoms ? `Current Symptoms: ${String(symptoms)}` : "",
            timelineNotes ? `Chronological Notes: ${String(timelineNotes)}` : "",
            profileSummary ? `Patient Profile:\n${String(profileSummary)}` : "",
            Array.isArray(recentAssessments) && recentAssessments.length > 0
              ? `Recent AI Assessments:\n${recentAssessments.slice(0, 5).map((a: { title?: string; summary?: string }) => `- ${a.title}: ${String(a.summary || "").slice(0, 400)}`).join("\n")}`
              : "",
            Array.isArray(authorizedRecords) && authorizedRecords.length > 0
              ? `Relevant Uploaded Reports:\n${authorizedRecords.slice(0, 5).map((r: { title?: string; recordDate?: string; summary?: string }) => `- ${r.title} (${r.recordDate}): ${String(r.summary || "").slice(0, 400)}`).join("\n")}`
              : "",
            "Organize clearly so the patient can hand or read this summary to their doctor during a short appointment.",
          ]
            .filter(Boolean)
            .join("\n"),
        },
      ];

      const result = await runMedicalStructuredAi<Record<string, unknown>>(
        ai,
        parts,
        {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            symptomSummary: { type: Type.STRING },
            chronologicalTimeline: { type: Type.ARRAY, items: { type: Type.STRING } },
            medicalHistoryOverview: { type: Type.STRING },
            reportHighlights: { type: Type.ARRAY, items: { type: Type.STRING } },
            questionsForDoctor: { type: Type.ARRAY, items: { type: Type.STRING } },
            itemsToBring: { type: Type.ARRAY, items: { type: Type.STRING } },
            redFlagsToMentionImmediately: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: [
            "title",
            "symptomSummary",
            "chronologicalTimeline",
            "medicalHistoryOverview",
            "reportHighlights",
            "questionsForDoctor",
            "itemsToBring",
            "redFlagsToMentionImmediately",
          ],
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

  // 15. Serverless Live Voice Turn (HTTP fallback when WebSockets are unavailable, e.g. Vercel)
  router.post("/live/voice-turn", async (req, res) => {
    try {
      const { ai, v1betaAi } = getAiClients();
      const {
        audioBase64 = "",
        mimeType = "audio/wav",
        text = "",
        videoBase64 = "",
        videoMimeType = "image/jpeg",
        history = [],
        voiceName = "Kore",
        systemInstruction = "",
        enableTools = true,
        clientTimeZone = "",
      } = req.body ?? {};

      const trimmedText = String(text || "").trim();
      const hasAudio = typeof audioBase64 === "string" && audioBase64.trim().length > 20;
      const hasVideo = typeof videoBase64 === "string" && videoBase64.trim().length > 20;

      if (!trimmedText && !hasAudio) {
        res.status(400).json({ error: "Provide spoken audio or a text message." });
        return;
      }

      const safeVoice = ALLOWED_VOICES.has(String(voiceName))
        ? String(voiceName)
        : "Kore";

      const dateTimeCtx = buildCurrentDateTimeContext(clientTimeZone);
      const recentHistory = Array.isArray(history)
        ? history
            .slice(-10)
            .map((h: { role?: string; text?: string }) =>
              `${h.role === "assistant" || h.role === "model" ? "Metis" : "User"}: ${String(h.text || "").slice(0, 400)}`
            )
            .join("\n")
        : "";

      const parts: Array<Record<string, unknown>> = [];
      if (hasAudio) {
        parts.push({
          inlineData: {
            data: String(audioBase64).trim(),
            mimeType: String(mimeType || "audio/wav"),
          },
        });
      }
      if (hasVideo) {
        parts.push({
          inlineData: {
            data: String(videoBase64).trim(),
            mimeType: String(videoMimeType || "image/jpeg"),
          },
        });
      }

      const turnPrompt = [
        hasAudio
          ? "Listen carefully to the user's attached voice clip and transcribe what they said accurately in `userTranscript`."
          : `The user typed: "${trimmedText}" (put this verbatim in \`userTranscript\`).`,
        trimmedText && hasAudio ? `Additional text note from user: "${trimmedText}"` : "",
        hasVideo ? "An image frame from the user's live camera/screen is attached. Reference what is visible if relevant." : "",
        recentHistory ? `Recent conversation context:\n${recentHistory}` : "",
        "Respond naturally, warmly, and concisely in spoken conversational prose suitable for text-to-speech (avoid markdown bullets, raw URLs, or code fences unless specifically requested). Put your spoken answer in `assistantText`.",
        enableTools
          ? 'If the user explicitly asks to remember/save a personal fact, include `memoryFact` (concise note). If they ask to open/switch to a studio (chat, image, video, audio, live-translate, analyze, documents, music, medical), set `handoffStudio` and `handoffPrompt`. Otherwise leave those fields empty.'
          : "",
      ]
        .filter(Boolean)
        .join("\n\n");

      parts.push({ text: turnPrompt });

      const sysInst = [
        METIS_SYSTEM_PROMPT,
        dateTimeCtx,
        String(systemInstruction || "").trim(),
        "You are operating in Metis Live Voice mode. Keep replies natural, clear, accurate, and conversational (typically 1-4 sentences unless the user asks for depth).",
      ]
        .filter(Boolean)
        .join("\n\n");

      const liveModels = filterFastCandidates([
        "gemini-3.5-flash-lite",
        "gemini-3.5-flash",
        "gemini-3.1-flash-lite",
        "gemini-4-hydrogen",
      ]);
      let parsed: {
        userTranscript?: string;
        assistantText?: string;
        memoryFact?: string;
        handoffStudio?: string;
        handoffPrompt?: string;
      } | null = null;
      let lastErr: unknown;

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
                type: Type.OBJECT,
                properties: {
                  userTranscript: { type: Type.STRING },
                  assistantText: { type: Type.STRING },
                  memoryFact: { type: Type.STRING },
                  handoffStudio: { type: Type.STRING },
                  handoffPrompt: { type: Type.STRING },
                },
                required: ["userTranscript", "assistantText"],
              },
            },
          });
          const raw = (resp.text || "{}")
            .trim()
            .replace(/^```(?:json)?\s*/i, "")
            .replace(/\s*```$/i, "");
          parsed = JSON.parse(raw);
          break;
        } catch (err) {
          lastErr = err;
          recordModelFailure(model, err);
        }
      }

      if (!parsed || !parsed.assistantText) {
        throw lastErr instanceof Error
          ? lastErr
          : new Error("Unable to process live voice turn.");
      }

      const userTranscript = String(parsed.userTranscript || trimmedText || "(Voice input)").trim();
      const assistantText = String(parsed.assistantText).trim();

      const toolEvents: Array<{
        name: string;
        args: Record<string, unknown>;
        result: Record<string, unknown>;
      }> = [];

      if (enableTools && parsed.memoryFact && parsed.memoryFact.trim()) {
        toolEvents.push({
          name: "save_memory",
          args: { fact: parsed.memoryFact.trim() },
          result: { saved: true, fact: parsed.memoryFact.trim() },
        });
      }

      const validStudios = new Set([
        "chat",
        "image",
        "video",
        "audio",
        "live-translate",
        "analyze",
        "documents",
        "music",
        "medical",
      ]);
      if (
        enableTools &&
        parsed.handoffStudio &&
        validStudios.has(parsed.handoffStudio.trim())
      ) {
        const target = parsed.handoffStudio.trim();
        const promptArg = String(parsed.handoffPrompt || "").trim();
        toolEvents.push({
          name: "handoff_to_studio",
          args: { studio: target, prompt: promptArg },
          result: { queued: true, studio: target, prompt: promptArg },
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
        toolEvents,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 15b. Streaming Serverless Live Voice Turn (SSE: instant transcript + streamed reply + sentence-pipelined TTS)
  router.post("/live/voice-turn-stream", async (req, res) => {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      const { ai, v1betaAi } = getAiClients();
      const {
        audioBase64 = "",
        mimeType = "audio/wav",
        text = "",
        videoBase64 = "",
        videoMimeType = "image/jpeg",
        history = [],
        voiceName = "Kore",
        systemInstruction = "",
        enableTools = true,
        clientTimeZone = "",
      } = req.body ?? {};

      const trimmedText = String(text || "").trim();
      const hasAudio = typeof audioBase64 === "string" && audioBase64.trim().length > 20;
      const hasVideo = typeof videoBase64 === "string" && videoBase64.trim().length > 20;

      if (!trimmedText && !hasAudio) {
        sendEvent({ type: "error", message: "Provide spoken audio or a text message." });
        res.end();
        return;
      }

      const safeVoice = ALLOWED_VOICES.has(String(voiceName))
        ? String(voiceName)
        : "Kore";

      if (!hasAudio && trimmedText) {
        sendEvent({ type: "transcript", text: trimmedText });
      }

      const dateTimeCtx = buildCurrentDateTimeContext(clientTimeZone);
      const recentHistory = Array.isArray(history)
        ? history
            .slice(-8)
            .map((h: { role?: string; text?: string }) =>
              `${h.role === "assistant" || h.role === "model" ? "Metis" : "User"}: ${String(h.text || "").slice(0, 320)}`
            )
            .join("\n")
        : "";

      const parts: Array<Record<string, unknown>> = [];
      if (hasAudio) {
        parts.push({
          inlineData: {
            data: String(audioBase64).trim(),
            mimeType: String(mimeType || "audio/wav"),
          },
        });
      }
      if (hasVideo) {
        parts.push({
          inlineData: {
            data: String(videoBase64).trim(),
            mimeType: String(videoMimeType || "image/jpeg"),
          },
        });
      }

      const formatInstructions = hasAudio
        ? [
            "Output format (strict, no markdown fences):",
            "Line 1: USER: <accurate verbatim transcript of the user's audio>",
            "Line 2: REPLY: <concise, natural 1-3 sentence spoken answer suitable for TTS — no markdown bullets or raw URLs>",
            enableTools
              ? "Optional trailing lines only if explicitly requested: MEMORY: <concise fact> or HANDOFF: <chat|image|video|audio|live-translate|analyze|documents|music|medical>|<prompt>"
              : "",
          ]
            .filter(Boolean)
            .join("\n")
        : [
            `User message: "${trimmedText}"`,
            "Reply directly with a concise, natural 1-3 sentence spoken answer suitable for TTS (no markdown bullets or raw URLs).",
            enableTools
              ? "Only if the user explicitly asks to remember a fact or open a studio, add a final line: MEMORY: <fact> or HANDOFF: <studio>|<prompt>."
              : "",
          ]
            .filter(Boolean)
            .join("\n");

      const turnPrompt = [
        hasVideo ? "An image frame from the user's live camera/screen is attached." : "",
        recentHistory ? `Recent conversation:\n${recentHistory}` : "",
        trimmedText && hasAudio ? `User note: "${trimmedText}"` : "",
        formatInstructions,
      ]
        .filter(Boolean)
        .join("\n\n");

      parts.push({ text: turnPrompt });

      const sysInst = [
        METIS_SYSTEM_PROMPT,
        dateTimeCtx,
        String(systemInstruction || "").trim(),
        "You are operating in Metis Live Voice mode. Respond immediately, warmly, and concisely in plain spoken prose.",
      ]
        .filter(Boolean)
        .join("\n\n");

      const liveModels = filterFastCandidates([
        "gemini-3.5-flash-lite",
        "gemini-3.5-flash",
        "gemini-3.1-flash-lite",
        "gemini-4-hydrogen",
      ]);

      let userTranscript = trimmedText;
      let assistantText = "";
      const toolEvents: Array<{
        name: string;
        args: Record<string, unknown>;
        result: Record<string, unknown>;
      }> = [];
      const validStudios = new Set([
        "chat",
        "image",
        "video",
        "audio",
        "live-translate",
        "analyze",
        "documents",
        "music",
        "medical",
      ]);

      // Sequential TTS queue so long replies start speaking early without firing concurrent 429 bursts
      let ttsChain: Promise<void> = Promise.resolve();
      let ttsSentenceBuffer = "";
      const enqueueTtsSentence = (sentence: string) => {
        const clean = sentence.replace(/\s+/g, " ").trim();
        if (clean.length < 2) return;
        ttsChain = ttsChain.then(async () => {
          const audioBase64 = await synthesizeFastTtsClip(
            v1betaAi,
            clean,
            safeVoice,
            "Natural, warm, clear conversational assistant voice",
            false
          ).catch(() => "");
          if (audioBase64) {
            sendEvent({
              type: "audio",
              audioBase64,
              mimeType: "audio/wav",
            });
          }
        });
      };

      const pushReplyText = (delta: string) => {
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

      const handleControlLine = (line: string): boolean => {
        const trimmed = line.trim();
        if (/^MEMORY:\s*/i.test(trimmed)) {
          const fact = trimmed.replace(/^MEMORY:\s*/i, "").trim();
          if (enableTools && fact) {
            toolEvents.push({
              name: "save_memory",
              args: { fact },
              result: { saved: true, fact },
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
              result: { queued: true, studio: target, prompt: promptArg },
            });
          }
          return true;
        }
        return false;
      };

      let succeeded = false;
      let lastErr: unknown;

      for (const model of liveModels) {
        let yieldedAny = false;
        let phase: "user_line" | "reply_prefix" | "reply_body" = hasAudio
          ? "user_line"
          : "reply_body";
        let rawBuffer = "";
        let tailHold = "";

        try {
          const stream = await ai.models.generateContentStream({
            model,
            contents: [{ role: "user", parts }],
            config: {
              ...buildFastConfig(model, "minimal"),
              systemInstruction: sysInst,
            },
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
                  userTranscript =
                    line1.replace(/^USER:\s*/i, "").trim() || "(Voice input)";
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
              // Process complete lines safely while holding back partial trailing MEMORY:/HANDOFF: prefixes
              let safetyIdx = tailHold.lastIndexOf("\n");
              if (safetyIdx >= 0) {
                const completePart = tailHold.slice(0, safetyIdx + 1);
                const lines = completePart.split("\n");
                for (let i = 0; i < lines.length - 1; i += 1) {
                  const l = lines[i];
                  if (!handleControlLine(l)) {
                    pushReplyText(`${l}\n`);
                  }
                }
                tailHold = tailHold.slice(safetyIdx + 1);
              }
              if (
                tailHold.length > 10 &&
                !/^(?:MEMORY:|HANDOFF:)/i.test(tailHold.trimStart().slice(0, 9))
              ) {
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
        throw lastErr instanceof Error
          ? lastErr
          : new Error("Unable to process live voice turn.");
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
        assistantText: assistantText.trim(),
      });
      if (!res.writableEnded) res.end();
    } catch (err) {
      const formatted = formatApiError(err);
      sendEvent({ type: "error", message: formatted.message });
      if (!res.writableEnded) res.end();
    }
  });

  // 16. Serverless Live Translate Turn (HTTP fallback when WebSockets are unavailable, e.g. Vercel)
  router.post("/live/translate-turn", async (req, res) => {
    try {
      const { ai, v1betaAi } = getAiClients();
      const {
        audioBase64 = "",
        mimeType = "audio/wav",
        text = "",
        targetLanguageCode = "es-ES",
        targetLanguageLabel = "",
        echoTargetLanguage = false,
        voiceName = "Kore",
        glossary = "",
      } = req.body ?? {};

      const trimmedText = String(text || "").trim();
      const hasAudio = typeof audioBase64 === "string" && audioBase64.trim().length > 20;
      if (!trimmedText && !hasAudio) {
        res.status(400).json({ error: "Provide spoken audio or text to translate." });
        return;
      }

      const safeVoice = ALLOWED_VOICES.has(String(voiceName))
        ? String(voiceName)
        : "Kore";
      const targetDesc = String(targetLanguageLabel || targetLanguageCode || "Spanish").trim();

      const parts: Array<Record<string, unknown>> = [];
      if (hasAudio) {
        parts.push({
          inlineData: {
            data: String(audioBase64).trim(),
            mimeType: String(mimeType || "audio/wav"),
          },
        });
      }

      parts.push({
        text: [
          `Act as a real-time simultaneous interpreter translating into ${targetDesc} (${String(targetLanguageCode)}).`,
          hasAudio
            ? "1. Accurately transcribe the speaker's original utterance in `sourceTranscript` (in its original language) and identify its language in `detectedLanguage`."
            : `1. The source text is: "${trimmedText}". Put it in \`sourceTranscript\` and identify its language in \`detectedLanguage\`.`,
          echoTargetLanguage
            ? `2. Translate accurately into natural, fluent spoken ${targetDesc}. If the input is already in ${targetDesc}, repeat it cleanly.`
            : `2. Translate accurately into natural, fluent spoken ${targetDesc}.`,
          glossary && String(glossary).trim()
            ? `Preferred domain glossary / terminology:\n${String(glossary).trim()}`
            : "",
          "Output ONLY JSON matching the schema. Do not add commentary inside `translatedText`.",
        ]
          .filter(Boolean)
          .join("\n\n"),
      });

      const runTranslate = async () => {
        const translateModels = filterFastCandidates([
          "gemini-3.5-flash-lite",
          "gemini-3.5-flash",
          "gemini-3.1-flash-lite",
          "gemini-4-hydrogen",
        ]);
        let parsed: {
          sourceTranscript?: string;
          translatedText?: string;
          detectedLanguage?: string;
        } | null = null;
        let lastErr: unknown;

        for (const model of translateModels) {
          try {
            const resp = await ai.models.generateContent({
              model,
              contents: [{ role: "user", parts }],
              config: {
                ...buildFastConfig(model, "minimal"),
                responseMimeType: "application/json",
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    sourceTranscript: { type: Type.STRING },
                    translatedText: { type: Type.STRING },
                    detectedLanguage: { type: Type.STRING },
                  },
                  required: ["sourceTranscript", "translatedText"],
                },
              },
            });
            const raw = (resp.text || "{}")
              .trim()
              .replace(/^```(?:json)?\s*/i, "")
              .replace(/\s*```$/i, "");
            parsed = JSON.parse(raw);
            break;
          } catch (err) {
            lastErr = err;
            recordModelFailure(model, err);
          }
        }

        if (!parsed || !parsed.translatedText) {
          throw lastErr instanceof Error
            ? lastErr
            : new Error("Translation failed.");
        }

        return {
          sourceTranscript: String(parsed.sourceTranscript || trimmedText).trim(),
          translatedText: String(parsed.translatedText).trim(),
          detectedLanguage: String(parsed.detectedLanguage || "").trim(),
        };
      };

      const { sourceTranscript, translatedText, detectedLanguage } =
        await runTranslate();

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
        mimeType: "audio/wav",
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 16b. Streaming Serverless Live Translate Turn (SSE: instant text before TTS finishes)
  router.post("/live/translate-turn-stream", async (req, res) => {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      const { ai, v1betaAi } = getAiClients();
      const {
        audioBase64 = "",
        mimeType = "audio/wav",
        text = "",
        targetLanguageCode = "es-ES",
        targetLanguageLabel = "",
        echoTargetLanguage = false,
        voiceName = "Kore",
        glossary = "",
      } = req.body ?? {};

      const trimmedText = String(text || "").trim();
      const hasAudio =
        typeof audioBase64 === "string" && audioBase64.trim().length > 20;
      if (!trimmedText && !hasAudio) {
        sendEvent({
          type: "error",
          message: "Provide spoken audio or text to translate.",
        });
        res.end();
        return;
      }

      const safeVoice = ALLOWED_VOICES.has(String(voiceName))
        ? String(voiceName)
        : "Kore";
      const targetDesc = String(
        targetLanguageLabel || targetLanguageCode || "Spanish"
      ).trim();

      const parts: Array<Record<string, unknown>> = [];
      if (hasAudio) {
        parts.push({
          inlineData: {
            data: String(audioBase64).trim(),
            mimeType: String(mimeType || "audio/wav"),
          },
        });
      }
      parts.push({
        text: [
          `Act as a real-time simultaneous interpreter translating into ${targetDesc} (${String(targetLanguageCode)}).`,
          hasAudio
            ? "1. Transcribe the speaker's utterance in `sourceTranscript` and identify `detectedLanguage`."
            : `1. Source text: "${trimmedText}". Put it in \`sourceTranscript\` and identify \`detectedLanguage\`.`,
          echoTargetLanguage
            ? `2. Translate into natural, fluent spoken ${targetDesc}. If already in ${targetDesc}, repeat cleanly.`
            : `2. Translate into natural, fluent spoken ${targetDesc}.`,
          glossary && String(glossary).trim()
            ? `Glossary:\n${String(glossary).trim()}`
            : "",
          "Output ONLY JSON matching the schema.",
        ]
          .filter(Boolean)
          .join("\n"),
      });

        const translateModels = filterFastCandidates([
          "gemini-3.5-flash-lite",
          "gemini-3.5-flash",
          "gemini-3.1-flash-lite",
          "gemini-4-hydrogen",
        ]);

      let parsed: {
        sourceTranscript?: string;
        translatedText?: string;
        detectedLanguage?: string;
      } | null = null;
      let lastErr: unknown;

      for (const model of translateModels) {
        try {
          const resp = await ai.models.generateContent({
            model,
            contents: [{ role: "user", parts }],
            config: {
              ...buildFastConfig(model, "minimal"),
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  sourceTranscript: { type: Type.STRING },
                  translatedText: { type: Type.STRING },
                  detectedLanguage: { type: Type.STRING },
                },
                required: ["sourceTranscript", "translatedText"],
              },
            },
          });
          const raw = (resp.text || "{}")
            .trim()
            .replace(/^```(?:json)?\s*/i, "")
            .replace(/\s*```$/i, "");
          parsed = JSON.parse(raw);
          break;
        } catch (err) {
          lastErr = err;
          recordModelFailure(model, err);
        }
      }

      if (!parsed || !parsed.translatedText) {
        throw lastErr instanceof Error
          ? lastErr
          : new Error("Translation failed.");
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
        detectedLanguage,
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
          mimeType: "audio/wav",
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

// ---------------------------------------------------------------------------
// Vercel Serverless Function Export
// ---------------------------------------------------------------------------

const apiApp = express();

// Restore exact original /api/... subpath when Vercel rewrites /api/:path* -> /api/index?__metis_path=:path*
apiApp.use((req, _res, next) => {
  try {
    const parsed = new URL(req.url || "/", "http://localhost");
    const rewrittenPath = parsed.searchParams.get("__metis_path");
    if (rewrittenPath !== null) {
      parsed.searchParams.delete("__metis_path");
      const cleanPath = rewrittenPath.replace(/^\/+/, "");
      const qs = parsed.searchParams.toString();
      req.url = cleanPath
        ? `/api/${cleanPath}${qs ? `?${qs}` : ""}`
        : `/api${qs ? `?${qs}` : ""}`;
    } else if (
      parsed.pathname === "/api/index" ||
      parsed.pathname === "/api/index.mjs" ||
      parsed.pathname === "/api/index.js"
    ) {
      const origHeader =
        (req.headers["x-vercel-original-path"] as string) ||
        (req.headers["x-invoke-path"] as string) ||
        (req.headers["x-matched-path"] as string) ||
        "";
      const qs = parsed.searchParams.toString();
      if (
        origHeader &&
        origHeader !== "/api/index" &&
        origHeader !== "/api/index.mjs" &&
        origHeader !== "/api/index.js" &&
        origHeader.startsWith("/api/")
      ) {
        req.url = `${origHeader}${qs ? `?${qs}` : ""}`;
      } else {
        req.url = `/api${qs ? `?${qs}` : ""}`;
      }
    }
  } catch {
    // Keep original req.url
  }
  next();
});

apiApp.use(express.json({ limit: "60mb" }));
apiApp.use(express.urlencoded({ extended: true, limit: "60mb" }));

// Top-level CORS for Capacitor Android/iOS APK (https://localhost, capacitor://localhost) across ALL routes
apiApp.use((req, res, next) => {
  const origin = req.headers.origin;
  if (
    origin &&
    (/^https?:\/\/localhost(:\d+)?$/i.test(origin) ||
      /^capacitor:\/\/localhost$/i.test(origin) ||
      /^https?:\/\/127\.0\.0\.1(:\d+)?$/i.test(origin) ||
      /^https:\/\/[a-z0-9-]+\.run\.app$/i.test(origin) ||
      /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin) ||
      (process.env.ALLOWED_ORIGIN && origin === process.env.ALLOWED_ORIGIN))
  ) {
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

const accountRouter = buildAccountRouter();
const documentRouter = buildDocumentRouter();
const musicRouter = buildMusicRouter();
const resumeRouter = buildResumeRouter();
const sharedRouter = buildApiRouter();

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

export default apiApp;
