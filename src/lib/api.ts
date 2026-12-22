import type {
  AgentMediaHandoff,
  AgentTaskItem,
  AgentTraceStep,
  GroundingSource,
  MediaAttachment,
  MemoryCategory,
  MemoryItem,
  TextModelId,
  ThinkingDepth,
} from "../types/metis";
import type { AiImageEditRecipe, VideoBlueprint } from "./mediaRenderer";
import { isAndroidNativeApp, saveOrDownloadDataUrl } from "./nativeBridge";

export interface ApiErrorInfo {
  message: string;
  needsPaidKey?: boolean;
}

const NATIVE_API_BASE_STORAGE_KEY = "metis_android_api_base_url_v1";
const LEGACY_DEAD_NATIVE_API_HOSTS = new Set([
  "ais-pre-t4ganiz6ak5wuqtass6arh-88037666480.asia-east1.run.app",
]);
const DEFAULT_NATIVE_API_BASE = "https://metisagenticai.vercel.app";

const RAW_BUILD_API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(
  /\/+$/,
  ""
);

export function isNativeMobileRuntime(): boolean {
  return isAndroidNativeApp();
}

export function getDefaultNativeApiBaseUrl(): string {
  return RAW_BUILD_API_BASE || DEFAULT_NATIVE_API_BASE;
}

export function getApiBaseUrl(): string {
  if (!isNativeMobileRuntime()) return "";
  try {
    const saved = (localStorage.getItem(NATIVE_API_BASE_STORAGE_KEY) || "")
      .trim()
      .replace(/\/+$/, "");
    if (saved && /^https?:\/\//i.test(saved)) {
      try {
        const host = new URL(saved).hostname.toLowerCase();
        if (LEGACY_DEAD_NATIVE_API_HOSTS.has(host)) {
          localStorage.removeItem(NATIVE_API_BASE_STORAGE_KEY);
          return getDefaultNativeApiBaseUrl();
        }
      } catch {
        // Ignore malformed URL parse and fall through
      }
      return saved;
    }
  } catch {
    // Ignore storage read errors
  }
  return getDefaultNativeApiBaseUrl();
}

export function setNativeApiBaseUrl(rawUrl: string): string {
  const cleaned = rawUrl.trim().replace(/\/+$/, "");
  try {
    if (!cleaned) {
      localStorage.removeItem(NATIVE_API_BASE_STORAGE_KEY);
      return getDefaultNativeApiBaseUrl();
    }
    if (!/^https?:\/\//i.test(cleaned)) {
      throw new Error("Server URL must start with https:// or http://");
    }
    localStorage.setItem(NATIVE_API_BASE_STORAGE_KEY, cleaned);
    return cleaned;
  } catch (err) {
    if (err instanceof Error && err.message.includes("Server URL")) throw err;
    return cleaned || getDefaultNativeApiBaseUrl();
  }
}

export async function testApiHealth(
  overrideBaseUrl?: string
): Promise<{ ok: boolean; configured: boolean; runtime?: string; error?: string }> {
  const base =
    typeof overrideBaseUrl === "string"
      ? overrideBaseUrl.trim().replace(/\/+$/, "")
      : getApiBaseUrl();
  const target = base ? `${base}/api/health` : "/api/health";
  try {
    const res = await fetch(target, { method: "GET" });
    const data = (await res.json()) as {
      ok?: boolean;
      configured?: boolean;
      runtime?: string;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        configured: false,
        error: data.error || `Server responded with HTTP ${res.status}`,
      };
    }
    return {
      ok: true,
      configured: Boolean(data.configured),
      runtime: data.runtime,
    };
  } catch (err) {
    return {
      ok: false,
      configured: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to reach the Metis backend server.",
    };
  }
}

export function apiUrl(path: string): string {
  const base = getApiBaseUrl();
  return base ? `${base}${path}` : path;
}

export function getClientTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

async function parseJsonResponse<T>(
  res: Response,
  fallbackMessage: string
): Promise<T> {
  const rawText = await res.text().catch(() => "");
  let data: Record<string, unknown> | null = null;
  if (rawText) {
    try {
      data = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    let message =
      (data && typeof data.error === "string" && data.error) ||
      (data && typeof data.message === "string" && data.message) ||
      "";
    if (!message) {
      if (res.status === 404) {
        message =
          "API endpoint not found on this deployment. Redeploy the latest build with the /api serverless function configured.";
      } else if (res.status === 413) {
        message =
          "Uploaded file is too large for the serverless request limit (4.5 MB). Try a smaller image, audio clip, or shorter file.";
      } else if (res.status === 504) {
        message =
          "The request timed out on the server. Try again or use a shorter prompt.";
      } else {
        const plain = rawText.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
        message = plain ? plain.slice(0, 240) : fallbackMessage;
      }
    }
    throw Object.assign(new Error(message), {
      needsPaidKey: Boolean(data?.needsPaidKey),
    });
  }

  if (!data) {
    throw new Error(fallbackMessage);
  }
  return data as T;
}

export async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const commaIdx = result.indexOf(",");
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.readAsDataURL(file);
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatTimeAgo(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  void saveOrDownloadDataUrl(dataUrl, filename);
}

export async function streamMetisChat(
  params: {
    messages: Array<{
      role: "user" | "model";
      text: string;
      attachments?: MediaAttachment[];
    }>;
    model: TextModelId;
    thinkingLevel: ThinkingDepth;
    useSearch: boolean;
    useUrlContext: boolean;
    systemInstruction: string;
    memories?: MemoryItem[];
  },
  callbacks: {
    onChunk: (text: string) => void;
    onGrounding: (sources: GroundingSource[]) => void;
    onDone: () => void;
    onError: (err: ApiErrorInfo) => void;
  },
  signal?: AbortSignal
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(apiUrl("/api/chat/stream"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...params,
        clientTimeZone: getClientTimeZone(),
        messages: params.messages.map((m) => ({
          role: m.role,
          text: m.text,
          attachments: m.attachments?.map((a) => ({
            mimeType: a.mimeType,
            data: a.data,
            name: a.name,
          })),
        })),
      }),
      signal,
    });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    callbacks.onError({
      message:
        "Unable to reach the Metis server. Check your connection and try again.",
    });
    return;
  }

  if (!response.ok || !response.body) {
    const raw = await response.text().catch(() => "");
    let message = raw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (response.status === 404) {
      message =
        "API endpoint not found on this deployment. Redeploy with the latest vercel.json and /api function.";
    } else if (!message) {
      message = `Stream request failed (HTTP ${response.status}).`;
    }
    callbacks.onError({ message: message.slice(0, 260) });
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let receivedChunk = false;
  let terminalHandled = false;

  const processBlock = (block: string): boolean => {
    const dataLines = block
      .split("\n")
      .filter((line) => line.startsWith("data: "))
      .map((line) => line.slice(6));
    if (dataLines.length === 0) return false;
    const rawJson = dataLines.join("\n").trim();
    if (!rawJson) return false;
    try {
      const event = JSON.parse(rawJson);
      if (event.type === "chunk" && typeof event.text === "string") {
        receivedChunk = true;
        callbacks.onChunk(event.text);
      } else if (event.type === "grounding" && Array.isArray(event.sources)) {
        callbacks.onGrounding(event.sources);
      } else if (event.type === "error") {
        terminalHandled = true;
        callbacks.onError({
          message: event.message || "Generation error.",
          needsPaidKey: Boolean(event.needsPaidKey),
        });
        return true;
      } else if (event.type === "done") {
        terminalHandled = true;
        if (!receivedChunk) {
          callbacks.onError({
            message:
              "Metis returned an empty response. Please click Try Again.",
          });
        } else {
          callbacks.onDone();
        }
        return true;
      }
    } catch {
      // Skip malformed JSON frame
    }
    return false;
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");

    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";

    for (const block of blocks) {
      if (processBlock(block)) return;
    }
  }

  // Flush any trailing SSE frame left without a closing double newline
  const remaining = (buffer + decoder.decode()).replace(/\r\n/g, "\n").trim();
  if (remaining) {
    for (const block of remaining.split("\n\n")) {
      if (processBlock(block)) return;
    }
  }

  if (!terminalHandled) {
    if (!receivedChunk) {
      callbacks.onError({
        message: "Connection closed before a response was received. Please try again.",
      });
    } else {
      callbacks.onDone();
    }
  }
}

export async function generateSpeech(payload: {
  mode: "single" | "voice_design" | "dialogue";
  text?: string;
  voiceName?: string;
  style?: string;
  dialogue?: Array<{ speaker: string; text: string }>;
  speaker1Name?: string;
  speaker1Voice?: string;
  speaker1Style?: string;
  speaker2Name?: string;
  speaker2Voice?: string;
  speaker2Style?: string;
}): Promise<{ audioBase64: string; mimeType: string; model: string }> {
  const res = await fetch(apiUrl("/api/audio/tts"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<{ audioBase64: string; mimeType: string; model: string }>(
    res,
    "Speech synthesis failed."
  );
}

export async function transcribeAudio(payload: {
  file?: File;
  audioBase64?: string;
  mimeType?: string;
  includeTimestamps: boolean;
  includeSummary: boolean;
}): Promise<{ transcript: string; model: string }> {
  const form = new FormData();
  if (payload.file) {
    form.append("audio", payload.file);
  } else if (payload.audioBase64) {
    form.append("audioBase64", payload.audioBase64);
    form.append("mimeType", payload.mimeType || "audio/webm");
  }
  form.append("includeTimestamps", String(payload.includeTimestamps));
  form.append("includeSummary", String(payload.includeSummary));

  const res = await fetch(apiUrl("/api/audio/transcribe"), {
    method: "POST",
    body: form,
  });
  return parseJsonResponse<{ transcript: string; model: string }>(
    res,
    "Transcription failed."
  );
}

export async function generateMusic(payload: {
  prompt: string;
  model: "lyria-3-clip-preview" | "lyria-3-pro-preview";
  referenceImage?: { data: string; mimeType: string };
}): Promise<{
  audioBase64: string;
  mimeType: string;
  lyrics: string;
  model: string;
}> {
  const res = await fetch(apiUrl("/api/audio/music"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<{
    audioBase64: string;
    mimeType: string;
    lyrics: string;
    model: string;
  }>(res, "Music generation failed.");
}

export type AiImageEditorToolId =
  | "enhance"
  | "upscale_4k"
  | "remove_glare"
  | "remove_reflection"
  | "recover_shadows"
  | "denoise_deblur"
  | "portrait_retouch"
  | "remove_bg"
  | "studio_relight"
  | "colorize"
  | "remove_object"
  | "custom";

export async function enhanceImagePrompt(payload: {
  prompt: string;
  style?: string;
  aspectRatio?: string;
}): Promise<{ enhancedPrompt: string }> {
  const res = await fetch(apiUrl("/api/image/enhance-prompt"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<{ enhancedPrompt: string }>(
    res,
    "Prompt enhancement failed."
  );
}

export async function generateOrEditImage(payload: {
  prompt: string;
  model: "gemini-3.1-flash-lite-image" | "gemini-nano-banana-2.1";
  aspectRatio: string;
  imageSize?: "1K" | "2K" | "4K" | string;
  negativePrompt?: string;
  stylePreset?: string;
  useWebSearch?: boolean;
  useImageSearch?: boolean;
  aiTool?: AiImageEditorToolId | "";
  sourceImage?: { data: string; mimeType: string };
  maskImage?: { data: string; mimeType: string };
  referenceImages?: Array<{ data: string; mimeType: string }>;
  previousInteractionId?: string;
}): Promise<{
  imageBase64?: string;
  mimeType?: string;
  editRecipe?: AiImageEditRecipe;
  caption: string;
  interactionId?: string;
  model: string;
  resolution?: string;
  sources?: GroundingSource[];
  nativeRaster?: boolean;
  fallbackNotice?: string;
}> {
  const res = await fetch(apiUrl("/api/image/generate"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<{
    imageBase64?: string;
    mimeType?: string;
    editRecipe?: AiImageEditRecipe;
    caption: string;
    interactionId?: string;
    model: string;
    resolution?: string;
    sources?: GroundingSource[];
    nativeRaster?: boolean;
    fallbackNotice?: string;
  }>(res, "Image generation failed.");
}

export async function enhanceVideoPrompt(payload: {
  prompt: string;
  aspectRatio: "16:9" | "9:16";
  style?: string;
  cameraMotion?: string;
}): Promise<{ enhancedPrompt: string }> {
  const res = await fetch(apiUrl("/api/video/enhance-prompt"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<{ enhancedPrompt: string }>(
    res,
    "Video prompt enhancement failed."
  );
}

export async function generateOrEditVideo(payload: {
  prompt: string;
  mode?: "text" | "animate" | "edit" | "extend";
  aspectRatio: "16:9" | "9:16";
  duration: string;
  resolution: "360p" | "720p" | "1080p" | "4k";
  stylePreset?: string;
  cameraMotion?: string;
  videoFile?: File | null;
  referenceImages?: File[];
  previousInteractionId?: string;
  isNativeInteraction?: boolean;
  onProgress?: (status: string, elapsedSec: number) => void;
  signal?: AbortSignal;
}): Promise<{
  videoBase64?: string;
  mimeType?: string;
  blueprint?: VideoBlueprint;
  interactionId?: string;
  isNativeInteraction?: boolean;
  fallbackNotice?: string;
  model: string;
}> {
  const form = new FormData();
  form.append("prompt", payload.prompt);
  if (payload.mode) {
    form.append("mode", payload.mode);
  }
  form.append("aspectRatio", payload.aspectRatio);
  form.append("duration", payload.duration);
  form.append("resolution", payload.resolution);
  if (payload.stylePreset) {
    form.append("stylePreset", payload.stylePreset);
  }
  if (payload.cameraMotion) {
    form.append("cameraMotion", payload.cameraMotion);
  }
  if (payload.previousInteractionId) {
    form.append("previousInteractionId", payload.previousInteractionId);
  }
  if (typeof payload.isNativeInteraction === "boolean") {
    form.append("isNativeInteraction", String(payload.isNativeInteraction));
  }
  if (payload.videoFile) {
    form.append("video", payload.videoFile);
  }
  if (payload.referenceImages) {
    for (const img of payload.referenceImages) {
      form.append("referenceImages", img);
    }
  }

  const res = await fetch(apiUrl("/api/video/generate"), {
    method: "POST",
    body: form,
    signal: payload.signal,
  });
  const data = await parseJsonResponse<{
    videoBase64?: string;
    mimeType?: string;
    blueprint?: VideoBlueprint;
    interactionId?: string;
    isNativeInteraction?: boolean;
    fallbackNotice?: string;
    model?: string;
  }>(res, "Video generation failed.");

  if (data.blueprint) {
    return {
      blueprint: data.blueprint as VideoBlueprint,
      interactionId: data.interactionId,
      isNativeInteraction: Boolean(data.isNativeInteraction),
      fallbackNotice: data.fallbackNotice,
      model: data.model || "metis-cinema",
    };
  }

  return {
    videoBase64: data.videoBase64,
    mimeType: data.mimeType || "video/mp4",
    interactionId: data.interactionId,
    isNativeInteraction: Boolean(data.isNativeInteraction),
    fallbackNotice: data.fallbackNotice,
    model: data.model || "gemini-omni-1.2-flash",
  };
}

export async function analyzeMedia(payload: {
  file?: File | null;
  textContent?: string;
  prompt: string;
  mode: string;
  model: TextModelId;
  history?: Array<{ question: string; answer: string }>;
}): Promise<{
  analysis: string;
  model: string;
  fileName: string;
  mimeType: string;
}> {
  const form = new FormData();
  if (payload.file) form.append("file", payload.file);
  if (payload.textContent) form.append("textContent", payload.textContent);
  form.append("prompt", payload.prompt);
  form.append("mode", payload.mode);
  form.append("model", payload.model);
  form.append("clientTimeZone", getClientTimeZone());
  if (payload.history && payload.history.length > 0) {
    form.append("history", JSON.stringify(payload.history));
  }

  const res = await fetch(apiUrl("/api/analyze"), {
    method: "POST",
    body: form,
  });
  return parseJsonResponse<{
    analysis: string;
    model: string;
    fileName: string;
    mimeType: string;
  }>(res, "Analysis failed.");
}

export async function runMetisAgent(
  params: {
    goal: string;
    memories: MemoryItem[];
    model: TextModelId;
    useSearch: boolean;
    autoLearn: boolean;
  },
  callbacks: {
    onPlan: (tasks: AgentTaskItem[]) => void;
    onStep: (step: AgentTraceStep) => void;
    onMemorySaved: (memory: {
      category: MemoryCategory;
      content: string;
      source: MemoryItem["source"];
    }) => void;
    onHandoff: (handoff: AgentMediaHandoff) => void;
    onGrounding: (sources: GroundingSource[]) => void;
    onFinal: (text: string) => void;
    onReflection: (
      summary: string,
      learned: Array<{ category: MemoryCategory; content: string }>
    ) => void;
    onDone: () => void;
    onError: (err: ApiErrorInfo) => void;
  },
  signal?: AbortSignal
): Promise<void> {
  const response = await fetch(apiUrl("/api/agent/run"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...params,
      clientTimeZone: getClientTimeZone(),
    }),
    signal,
  });

  if (!response.ok || !response.body) {
    const raw = await response.text().catch(() => "");
    let message = raw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (response.status === 404) {
      message =
        "API endpoint not found on this deployment. Redeploy with the latest vercel.json and /api function.";
    } else if (!message) {
      message = "Agent request failed.";
    }
    callbacks.onError({ message: message.slice(0, 260) });
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let terminalHandled = false;

  const processBlock = (block: string): boolean => {
    const dataLines = block
      .split("\n")
      .filter((line) => line.startsWith("data: "))
      .map((line) => line.slice(6));
    if (dataLines.length === 0) return false;
    const rawJson = dataLines.join("\n").trim();
    if (!rawJson) return false;
    try {
      const event = JSON.parse(rawJson);
      if (event.type === "plan" && Array.isArray(event.tasks)) {
        callbacks.onPlan(event.tasks);
      } else if (event.type === "step" && event.step) {
        callbacks.onStep(event.step);
      } else if (event.type === "memory_saved" && event.memory) {
        callbacks.onMemorySaved(event.memory);
      } else if (event.type === "handoff" && event.handoff) {
        callbacks.onHandoff(event.handoff);
      } else if (event.type === "grounding" && Array.isArray(event.sources)) {
        callbacks.onGrounding(event.sources);
      } else if (event.type === "final" && typeof event.text === "string") {
        callbacks.onFinal(event.text);
      } else if (event.type === "reflection") {
        callbacks.onReflection(
          event.reflectionSummary || "",
          Array.isArray(event.learnedMemories) ? event.learnedMemories : []
        );
      } else if (event.type === "error") {
        terminalHandled = true;
        callbacks.onError({
          message: event.message || "Agent execution failed.",
          needsPaidKey: Boolean(event.needsPaidKey),
        });
        return true;
      } else if (event.type === "done") {
        terminalHandled = true;
        callbacks.onDone();
        return true;
      }
    } catch {
      // Ignore incomplete SSE chunks
    }
    return false;
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");

    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";

    for (const block of blocks) {
      if (processBlock(block)) return;
    }
  }

  const remaining = (buffer + decoder.decode()).replace(/\r\n/g, "\n").trim();
  if (remaining) {
    for (const block of remaining.split("\n\n")) {
      if (processBlock(block)) return;
    }
  }

  if (!terminalHandled) {
    callbacks.onDone();
  }
}

export async function teachMetisFeedback(payload: {
  goalOrPrompt: string;
  assistantOutput: string;
  userFeedback: string;
  existingMemories: MemoryItem[];
}): Promise<{
  acknowledgment: string;
  memories: Array<{ category: MemoryCategory; content: string }>;
}> {
  const res = await fetch(apiUrl("/api/agent/reflect"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<{
    acknowledgment: string;
    memories: Array<{ category: MemoryCategory; content: string }>;
  }>(res, "Unable to save teaching feedback.");
}

export interface SemanticItemInput {
  id: string;
  title: string;
  kind: "text" | "image" | "audio";
  text?: string;
  fileData?: string;
  mimeType?: string;
}

export interface SemanticMatchResult {
  id: string;
  title: string;
  kind: "text" | "image" | "audio";
  score: number;
  percent: number;
}

export async function matchSemanticItems(payload: {
  query: {
    text?: string;
    fileData?: string;
    mimeType?: string;
  };
  items: SemanticItemInput[];
}): Promise<{
  model: string;
  dimensions: number;
  results: SemanticMatchResult[];
}> {
  const res = await fetch(apiUrl("/api/search/match"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<{
    model: string;
    dimensions: number;
    results: SemanticMatchResult[];
  }>(res, "Semantic similarity matching failed.");
}

export interface DeepResearchProgressStep {
  id: string;
  type: string;
  label: string;
  detail?: string;
}

export interface DeepResearchStatusResponse {
  id: string;
  status: string;
  fullOutput: string;
  images: Array<{ dataUrl: string; mimeType: string }>;
  steps: DeepResearchProgressStep[];
  sources: GroundingSource[];
  error?: string;
}

export async function startDeepResearch(payload: {
  prompt: string;
  collaborativePlanning?: boolean;
  includeCharts?: boolean;
  toolScope?: "all" | "google_search" | "url_context" | "code_execution";
  previousInteractionId?: string;
  previousOutput?: string;
}): Promise<{
  interactionId: string;
  status: string;
  fullOutput?: string;
  images?: Array<{ dataUrl: string; mimeType: string }>;
  steps?: DeepResearchProgressStep[];
  sources?: GroundingSource[];
  error?: string;
}> {
  const res = await fetch(apiUrl("/api/research/start"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...payload,
      clientTimeZone: getClientTimeZone(),
    }),
  });
  return parseJsonResponse(res, "Failed to start Deep Research.");
}

export async function pollDeepResearch(
  interactionId: string
): Promise<DeepResearchStatusResponse> {
  const res = await fetch(
    apiUrl(`/api/research/status/${encodeURIComponent(interactionId)}`)
  );
  return parseJsonResponse<DeepResearchStatusResponse>(
    res,
    "Failed to fetch Deep Research status."
  );
}

export async function followUpDeepResearch(payload: {
  prompt: string;
  previousInteractionId: string;
  previousOutput?: string;
}): Promise<{ interactionId: string; answer: string }> {
  const res = await fetch(apiUrl("/api/research/followup"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<{ interactionId: string; answer: string }>(
    res,
    "Failed to send research follow-up."
  );
}

export function getLiveTranslateWsUrl(): string {
  const apiBase = getApiBaseUrl();
  if (apiBase) {
    const base = apiBase.replace(/^http/i, "ws");
    return `${base}/ws/live-translate`;
  }
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/ws/live-translate`;
}

export interface LiveVoicePreset {
  id: string;
  display_name: string;
  description: string;
  gender?: string;
  language_code?: string;
  accent?: string;
}

export async function fetchLiveVoices(params?: {
  search?: string;
  gender?: string;
}): Promise<{ voices: LiveVoicePreset[]; source: "api" | "curated" }> {
  const query = new URLSearchParams();
  if (params?.search?.trim()) query.set("search", params.search.trim());
  if (params?.gender?.trim()) query.set("gender", params.gender.trim());
  const qs = query.toString();
  const res = await fetch(apiUrl(`/api/live/voices${qs ? `?${qs}` : ""}`));
  return parseJsonResponse<{
    voices: LiveVoicePreset[];
    source: "api" | "curated";
  }>(res, "Unable to load voice catalog.");
}

export function getLiveVoiceWsUrl(): string {
  const apiBase = getApiBaseUrl();
  if (apiBase) {
    const base = apiBase.replace(/^http/i, "ws");
    return `${base}/ws/live-voice`;
  }
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/ws/live-voice`;
}

export function float32ChunksToWavBase64(
  chunks: Float32Array[],
  sampleRate = 16000
): string {
  let totalSamples = 0;
  for (const c of chunks) totalSamples += c.length;
  if (totalSamples === 0) return "";

  const dataByteLength = totalSamples * 2;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataByteLength, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeStr(36, "data");
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (const chunk of chunks) {
    for (let i = 0; i < chunk.length; i += 1) {
      const clamped = Math.max(-1, Math.min(1, chunk[i]));
      const int16 = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
      view.setInt16(offset, int16, true);
      offset += 2;
    }
  }

  const bytes = new Uint8Array(buffer);
  let binary = "";
  const blockSize = 0x8000;
  for (let i = 0; i < bytes.length; i += blockSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + blockSize));
  }
  return btoa(binary);
}

export interface LiveVoiceTurnResponse {
  userTranscript: string;
  assistantText: string;
  audioBase64: string;
  mimeType: string;
  toolEvents?: Array<{
    name: string;
    args: Record<string, unknown>;
    result: Record<string, unknown>;
  }>;
}

export async function sendLiveVoiceTurn(payload: {
  audioBase64?: string;
  mimeType?: string;
  text?: string;
  videoBase64?: string;
  videoMimeType?: string;
  history?: Array<{ role: "user" | "model"; text: string }>;
  voiceName?: string;
  systemInstruction?: string;
  enableTools?: boolean;
}): Promise<LiveVoiceTurnResponse> {
  const res = await fetch(apiUrl("/api/live/voice-turn"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...payload,
      clientTimeZone: getClientTimeZone(),
    }),
  });
  return parseJsonResponse<LiveVoiceTurnResponse>(
    res,
    "Live voice turn failed."
  );
}

export interface LiveTranslateTurnResponse {
  sourceTranscript: string;
  translatedText: string;
  detectedLanguage?: string;
  audioBase64: string;
  mimeType: string;
}

export async function sendLiveTranslateTurn(payload: {
  audioBase64?: string;
  mimeType?: string;
  text?: string;
  targetLanguageCode: string;
  targetLanguageLabel?: string;
  echoTargetLanguage?: boolean;
  voiceName?: string;
  glossary?: string;
}): Promise<LiveTranslateTurnResponse> {
  const res = await fetch(apiUrl("/api/live/translate-turn"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<LiveTranslateTurnResponse>(
    res,
    "Live translation turn failed."
  );
}

async function consumeSsePost(
  path: string,
  body: unknown,
  onEvent: (event: Record<string, unknown>) => void | Promise<void>,
  signal?: AbortSignal
): Promise<boolean> {
  const res = await fetch(apiUrl(path), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });

  if (res.status === 404) {
    return false;
  }

  if (!res.ok || !res.body) {
    const raw = await res.text().catch(() => "");
    const plain = raw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    throw new Error(plain ? plain.slice(0, 240) : `Request failed (HTTP ${res.status}).`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";

    for (const block of blocks) {
      const dataLine = block
        .split("\n")
        .find((line) => line.startsWith("data: "));
      if (!dataLine) continue;
      let parsed: Record<string, unknown> | null = null;
      try {
        parsed = JSON.parse(dataLine.slice(6)) as Record<string, unknown>;
      } catch {
        parsed = null;
      }
      if (parsed) {
        await onEvent(parsed);
      }
    }
  }
  return true;
}

export async function streamSpeechTts(
  payload: {
    text: string;
    voiceName?: string;
    style?: string;
  },
  callbacks: {
    onAudioChunk: (audioBase64: string, mimeType: string, index: number) => void;
    onDone: () => void;
    onError: (message: string) => void;
  },
  signal?: AbortSignal
): Promise<void> {
  let finished = false;
  try {
    const supported = await consumeSsePost(
      "/api/audio/tts-stream",
      payload,
      (ev) => {
        if (ev.type === "audio" && typeof ev.audioBase64 === "string") {
          callbacks.onAudioChunk(
            ev.audioBase64,
            String(ev.mimeType || "audio/wav"),
            Number(ev.index || 0)
          );
        } else if (ev.type === "error") {
          finished = true;
          callbacks.onError(String(ev.message || "Speech synthesis failed."));
        } else if (ev.type === "done") {
          finished = true;
          callbacks.onDone();
        }
      },
      signal
    );

    if (!supported) {
      const single = await generateSpeech({
        mode: "single",
        text: payload.text,
        voiceName: payload.voiceName,
        style: payload.style,
      });
      callbacks.onAudioChunk(single.audioBase64, single.mimeType, 0);
      callbacks.onDone();
      return;
    }

    if (!finished) callbacks.onDone();
  } catch (err) {
    if ((err as Error).name === "AbortError") return;
    callbacks.onError(
      err instanceof Error ? err.message : "Speech synthesis failed."
    );
  }
}

export async function streamLiveVoiceTurn(
  payload: {
    audioBase64?: string;
    mimeType?: string;
    text?: string;
    videoBase64?: string;
    videoMimeType?: string;
    history?: Array<{ role: "user" | "model"; text: string }>;
    voiceName?: string;
    systemInstruction?: string;
    enableTools?: boolean;
  },
  callbacks: {
    onTranscript?: (text: string) => void;
    onTextDelta?: (delta: string) => void;
    onTools?: (
      tools: Array<{
        name: string;
        args: Record<string, unknown>;
        result: Record<string, unknown>;
      }>
    ) => void;
    onAudio?: (audioBase64: string, mimeType: string) => void;
    onDone?: (final: { userTranscript: string; assistantText: string }) => void;
  },
  signal?: AbortSignal
): Promise<void> {
  let finalUser = payload.text || "";
  let finalAssistant = "";
  let streamErr: string | null = null;

  const supported = await consumeSsePost(
    "/api/live/voice-turn-stream",
    {
      ...payload,
      clientTimeZone: getClientTimeZone(),
    },
    (ev) => {
      if (ev.type === "transcript" && typeof ev.text === "string") {
        finalUser = ev.text;
        callbacks.onTranscript?.(ev.text);
      } else if (ev.type === "text_delta" && typeof ev.text === "string") {
        finalAssistant += ev.text;
        callbacks.onTextDelta?.(ev.text);
      } else if (ev.type === "tools" && Array.isArray(ev.toolEvents)) {
        callbacks.onTools?.(
          ev.toolEvents as Array<{
            name: string;
            args: Record<string, unknown>;
            result: Record<string, unknown>;
          }>
        );
      } else if (ev.type === "audio" && typeof ev.audioBase64 === "string") {
        callbacks.onAudio?.(ev.audioBase64, String(ev.mimeType || "audio/wav"));
      } else if (ev.type === "done") {
        if (typeof ev.userTranscript === "string") finalUser = ev.userTranscript;
        if (typeof ev.assistantText === "string") {
          finalAssistant = ev.assistantText;
        }
      } else if (ev.type === "error") {
        streamErr = String(ev.message || "Unable to complete live voice turn.");
      }
    },
    signal
  );

  if (streamErr) {
    throw new Error(streamErr);
  }

  if (!supported) {
    const res = await sendLiveVoiceTurn(payload);
    if (res.userTranscript) callbacks.onTranscript?.(res.userTranscript);
    if (res.assistantText) callbacks.onTextDelta?.(res.assistantText);
    if (Array.isArray(res.toolEvents) && res.toolEvents.length > 0) {
      callbacks.onTools?.(res.toolEvents);
    }
    if (res.audioBase64) callbacks.onAudio?.(res.audioBase64, res.mimeType);
    callbacks.onDone?.({
      userTranscript: res.userTranscript,
      assistantText: res.assistantText,
    });
    return;
  }

  callbacks.onDone?.({
    userTranscript: finalUser,
    assistantText: finalAssistant,
  });
}

export async function streamLiveTranslateTurn(
  payload: {
    audioBase64?: string;
    mimeType?: string;
    text?: string;
    targetLanguageCode: string;
    targetLanguageLabel?: string;
    echoTargetLanguage?: boolean;
    voiceName?: string;
    glossary?: string;
  },
  callbacks: {
    onTranslation?: (res: {
      sourceTranscript: string;
      translatedText: string;
      detectedLanguage?: string;
    }) => void;
    onAudio?: (audioBase64: string, mimeType: string) => void;
  },
  signal?: AbortSignal
): Promise<void> {
  let streamErr: string | null = null;
  const supported = await consumeSsePost(
    "/api/live/translate-turn-stream",
    payload,
    (ev) => {
      if (ev.type === "translation") {
        callbacks.onTranslation?.({
          sourceTranscript: String(ev.sourceTranscript || ""),
          translatedText: String(ev.translatedText || ""),
          detectedLanguage:
            typeof ev.detectedLanguage === "string"
              ? ev.detectedLanguage
              : undefined,
        });
      } else if (ev.type === "audio" && typeof ev.audioBase64 === "string") {
        callbacks.onAudio?.(ev.audioBase64, String(ev.mimeType || "audio/wav"));
      } else if (ev.type === "error") {
        streamErr = String(ev.message || "Live translation turn failed.");
      }
    },
    signal
  );

  if (streamErr) {
    throw new Error(streamErr);
  }

  if (!supported) {
    const res = await sendLiveTranslateTurn(payload);
    callbacks.onTranslation?.({
      sourceTranscript: res.sourceTranscript,
      translatedText: res.translatedText,
      detectedLanguage: res.detectedLanguage,
    });
    if (res.audioBase64) {
      callbacks.onAudio?.(res.audioBase64, res.mimeType);
    }
  }
}

