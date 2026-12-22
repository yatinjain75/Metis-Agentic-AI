import {
  AlertCircle,
  Brush,
  Check,
  Columns2,
  Crop,
  Download,
  Eraser,
  Eye,
  FlipHorizontal2,
  FlipVertical2,
  Image as ImageIcon,
  Layers,
  Loader2,
  Paintbrush,
  Redo2,
  RotateCcw,
  RotateCw,
  ScanSearch,
  Sliders,
  Sparkles,
  SunMedium,
  Undo2,
  Upload,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  downloadDataUrl,
  fileToBase64,
  generateOrEditImage,
  type AiImageEditorToolId,
} from "../lib/api";
import {
  applyAiImageEditRecipe,
  loadImageElement,
  renderProEditedImage,
  type NormalizedCropRect,
  type ProEditorAdjustments,
  type RgbHistogram,
} from "../lib/mediaRenderer";
import { CURATED_STUDIO_VISUALS, type GeneratedAsset } from "../types/metis";

export interface IncomingEditorImage {
  dataUrl: string;
  mimeType: string;
  name: string;
}

interface ImageEditorStudioProps {
  incomingImage?: IncomingEditorImage | null;
  onClearIncoming?: () => void;
  recentImageAssets: GeneratedAsset[];
  onSaveAsset: (asset: GeneratedAsset) => void;
  onSendToAnalyze: (dataUrl: string, mimeType: string, name: string) => void;
}

interface HistorySnapshot {
  id: string;
  label: string;
  dataUrl: string;
  mimeType: string;
  timestamp: number;
}

const DEFAULT_ADJUSTMENTS: ProEditorAdjustments = {
  exposure: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  temperature: 0,
  tint: 0,
  vibrance: 0,
  saturation: 0,
  clarity: 0,
  sharpen: 0,
  denoise: 0,
  glareRemove: 0,
  reflectionRemove: 0,
  vignette: 0,
  grain: 0,
  fade: 0,
  rotate: 0,
  flipH: false,
  flipV: false,
  preset: "Natural",
};

const AI_MAGIC_TOOLS: Array<{
  id: AiImageEditorToolId;
  label: string;
  detail: string;
  category: "restore" | "lighting" | "retouch";
  localPreviewOps?: Partial<ProEditorAdjustments>;
}> = [
  {
    id: "enhance",
    label: "AI Image Enhancer",
    detail: "Boost crisp detail, clarity & dynamic range",
    category: "restore",
    localPreviewOps: { clarity: 32, sharpen: 28, contrast: 12, vibrance: 14 },
  },
  {
    id: "upscale_4k",
    label: "AI 4K Upscaler",
    detail: "Reconstruct ultra-HD textures to 4K resolution",
    category: "restore",
    localPreviewOps: { sharpen: 40, clarity: 26, denoise: 12 },
  },
  {
    id: "remove_glare",
    label: "AI Glare Remover",
    detail: "Eliminate harsh lens flare, flash & specular hotspots",
    category: "restore",
    localPreviewOps: { glareRemove: 78, highlights: -36, contrast: 10 },
  },
  {
    id: "remove_reflection",
    label: "AI Reflection Remover",
    detail: "Clear window, glass, eyewear & glossy reflections",
    category: "restore",
    localPreviewOps: { reflectionRemove: 76, clarity: 28, contrast: 14 },
  },
  {
    id: "denoise_deblur",
    label: "AI Denoise & De-blur",
    detail: "Clean high-ISO grain, JPEG artifacts & soft edges",
    category: "restore",
    localPreviewOps: { denoise: 62, sharpen: 34, clarity: 18 },
  },
  {
    id: "recover_shadows",
    label: "AI Shadow & Backlight",
    detail: "Lift dark subjects while protecting bright highlights",
    category: "lighting",
    localPreviewOps: { shadows: 52, highlights: -24, exposure: 12, clarity: 16 },
  },
  {
    id: "studio_relight",
    label: "AI Studio Relight",
    detail: "Balanced three-point key, fill & rim illumination",
    category: "lighting",
    localPreviewOps: { contrast: 18, clarity: 24, temperature: 10, vignette: 24 },
  },
  {
    id: "portrait_retouch",
    label: "AI Portrait Retouch",
    detail: "Natural skin cleanup, catchlights & balanced tones",
    category: "retouch",
    localPreviewOps: { denoise: 26, shadows: 16, vibrance: 10, temperature: 6 },
  },
  {
    id: "remove_bg",
    label: "AI Studio Backdrop",
    detail: "Isolate subject onto a clean neutral studio backdrop",
    category: "retouch",
  },
  {
    id: "colorize",
    label: "AI Restore & Colorize",
    detail: "Repair vintage photos & restore authentic color",
    category: "retouch",
    localPreviewOps: { contrast: 16, vibrance: 28, denoise: 24, clarity: 20 },
  },
  {
    id: "remove_object",
    label: "AI Object & Spot Eraser",
    detail: "Paint with Mask Brush to seamlessly remove areas",
    category: "retouch",
  },
];

const COLOR_PRESETS: Array<{
  name: string;
  note: string;
  values: Partial<ProEditorAdjustments>;
}> = [
  { name: "Natural", note: "Neutral baseline", values: {} },
  {
    name: "Editorial Matte",
    note: "Soft lifted blacks",
    values: { contrast: 8, fade: 28, saturation: -14, temperature: 6, vignette: 18 },
  },
  {
    name: "Kodak Warmth",
    note: "Golden film stock",
    values: { temperature: 22, vibrance: 18, contrast: 14, shadows: 12, grain: 16 },
  },
  {
    name: "Noir Monochrome",
    note: "High-contrast B&W",
    values: { saturation: -100, contrast: 32, clarity: 28, vignette: 26, grain: 18 },
  },
  {
    name: "Nordic Cool",
    note: "Crisp slate blues",
    values: { temperature: -24, tint: -6, contrast: 12, clarity: 22, saturation: -10 },
  },
  {
    name: "Golden Hour",
    note: "Warm sunset glow",
    values: { temperature: 32, exposure: 8, highlights: -16, vibrance: 22, vignette: 16 },
  },
  {
    name: "High-Key Studio",
    note: "Clean bright commercial",
    values: { exposure: 16, shadows: 30, highlights: -12, clarity: 16, vibrance: 8 },
  },
  {
    name: "Crisp Architecture",
    note: "Punchy micro-detail",
    values: { clarity: 42, sharpen: 30, contrast: 20, glareRemove: 28, reflectionRemove: 24 },
  },
  {
    name: "Vivid Commercial",
    note: "Rich product pop",
    values: { vibrance: 32, saturation: 14, contrast: 18, sharpen: 22 },
  },
  {
    name: "Cinematic Teal",
    note: "Deep shadow mood",
    values: { temperature: -14, tint: 10, contrast: 24, shadows: -12, vignette: 32 },
  },
];

const CROP_RATIOS: Array<{ label: string; ratio: number | null }> = [
  { label: "Free", ratio: null },
  { label: "1:1", ratio: 1 },
  { label: "4:3", ratio: 4 / 3 },
  { label: "3:2", ratio: 3 / 2 },
  { label: "16:9", ratio: 16 / 9 },
  { label: "4:5", ratio: 4 / 5 },
  { label: "9:16", ratio: 9 / 16 },
];

function inferAspectRatio(w: number, h: number): string {
  if (!w || !h) return "16:9";
  const r = w / h;
  const targets: Array<[string, number]> = [
    ["1:1", 1],
    ["4:3", 4 / 3],
    ["3:4", 3 / 4],
    ["16:9", 16 / 9],
    ["9:16", 9 / 16],
    ["4:1", 4],
    ["1:4", 0.25],
  ];
  let best = "16:9";
  let bestDiff = Infinity;
  for (const [label, val] of targets) {
    const diff = Math.abs(r - val);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = label;
    }
  }
  return best;
}

function isAdjustmentsDirty(adj: ProEditorAdjustments): boolean {
  return (
    adj.exposure !== 0 ||
    adj.contrast !== 0 ||
    adj.highlights !== 0 ||
    adj.shadows !== 0 ||
    adj.temperature !== 0 ||
    adj.tint !== 0 ||
    adj.vibrance !== 0 ||
    adj.saturation !== 0 ||
    adj.clarity !== 0 ||
    adj.sharpen !== 0 ||
    adj.denoise !== 0 ||
    adj.glareRemove !== 0 ||
    adj.reflectionRemove !== 0 ||
    adj.vignette !== 0 ||
    adj.grain !== 0 ||
    adj.fade !== 0 ||
    adj.rotate !== 0 ||
    adj.flipH ||
    adj.flipV
  );
}

export function ImageEditorStudio({
  incomingImage,
  onClearIncoming,
  recentImageAssets,
  onSaveAsset,
  onSendToAnalyze,
}: ImageEditorStudioProps) {
  const [imageTitle, setImageTitle] = useState("Untitled Canvas");
  const [originalImage, setOriginalImage] = useState<{
    dataUrl: string;
    mimeType: string;
  } | null>(null);
  const [history, setHistory] = useState<HistorySnapshot[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  const [adjustments, setAdjustments] =
    useState<ProEditorAdjustments>(DEFAULT_ADJUSTMENTS);
  const [cropRect, setCropRect] = useState<NormalizedCropRect>({
    x: 0,
    y: 0,
    w: 1,
    h: 1,
  });
  const [cropRatioLabel, setCropRatioLabel] = useState("Free");

  const [renderedPreview, setRenderedPreview] = useState<{
    dataUrl: string;
    width: number;
    height: number;
  } | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({
    w: 0,
    h: 0,
  });
  const [histogram, setHistogram] = useState<RgbHistogram | null>(null);

  const [inspectorTab, setInspectorTab] = useState<
    "ai" | "adjust" | "presets" | "transform"
  >("ai");
  const [aiResolution, setAiResolution] = useState<"1K" | "2K" | "4K">("4K");
  const [customAiPrompt, setCustomAiPrompt] = useState("");
  const [activeAiTool, setActiveAiTool] = useState<AiImageEditorToolId | null>(
    null
  );
  const [isAiProcessing, setIsAiProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [fallbackNote, setFallbackNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Viewport tools
  const [compareMode, setCompareMode] = useState(false);
  const [compareSplit, setCompareSplit] = useState(50);
  const [zoom, setZoom] = useState(1);

  // Brush Masking for surgical AI inpainting / glare / object removal
  const [maskMode, setMaskMode] = useState(false);
  const [brushSize, setBrushSize] = useState(32);
  const [hasMaskStrokes, setHasMaskStrokes] = useState(false);
  const isDrawingMaskRef = useRef(false);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewImgRef = useRef<HTMLImageElement | null>(null);

  // Export configuration
  const [exportFormat, setExportFormat] = useState<
    "image/png" | "image/jpeg" | "image/webp"
  >("image/png");
  const [exportResolution, setExportResolution] = useState<
    "original" | "2K" | "4K"
  >("4K");
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const renderJobRef = useRef(0);

  const activeLayer =
    historyIndex >= 0 && historyIndex < history.length
      ? history[historyIndex]
      : null;

  const loadNewDocument = useCallback(
    async (dataUrl: string, mimeType: string, name: string) => {
      let cleanUrl = dataUrl;
      let cleanMime = mimeType || "image/png";
      // Rasterize SVG inputs cleanly to high-res PNG so pixel editor tools work at full fidelity
      if (cleanMime.includes("svg")) {
        try {
          const raster = await applyAiImageEditRecipe(dataUrl, {
            filter: {
              brightness: 100,
              contrast: 100,
              saturate: 100,
              sepia: 0,
              grayscale: 0,
              hueRotate: 0,
              vignette: 0,
              tintColor: "#000000",
              tintOpacity: 0,
            },
          });
          cleanUrl = raster.dataUrl;
          cleanMime = raster.mimeType;
        } catch {
          // Keep original URL if rasterization fails
        }
      }

      try {
        const img = await loadImageElement(cleanUrl);
        setNaturalSize({
          w: img.naturalWidth || 1280,
          h: img.naturalHeight || 720,
        });
      } catch {
        setNaturalSize({ w: 1280, h: 720 });
      }

      const initialSnap: HistorySnapshot = {
        id: crypto.randomUUID(),
        label: "Original Image",
        dataUrl: cleanUrl,
        mimeType: cleanMime,
        timestamp: Date.now(),
      };

      setImageTitle(name.replace(/\.[^.]+$/, "") || "Edited Image");
      setOriginalImage({ dataUrl: cleanUrl, mimeType: cleanMime });
      setHistory([initialSnap]);
      setHistoryIndex(0);
      setAdjustments(DEFAULT_ADJUSTMENTS);
      setCropRect({ x: 0, y: 0, w: 1, h: 1 });
      setCropRatioLabel("Free");
      setCompareMode(false);
      setZoom(1);
      setMaskMode(false);
      setHasMaskStrokes(false);
      setError(null);
      setStatusMessage(null);
      setFallbackNote(null);
    },
    []
  );

  // Ingest image handed off from Image Studio or Asset Vault
  useEffect(() => {
    if (incomingImage) {
      void loadNewDocument(
        incomingImage.dataUrl,
        incomingImage.mimeType,
        incomingImage.name
      );
      onClearIncoming?.();
    }
  }, [incomingImage, loadNewDocument, onClearIncoming]);

  // Live debounced preview pipeline whenever active layer or sliders change
  useEffect(() => {
    if (!activeLayer) {
      setRenderedPreview(null);
      setHistogram(null);
      return;
    }

    const jobId = ++renderJobRef.current;
    const timer = window.setTimeout(async () => {
      try {
        const result = await renderProEditedImage({
          sourceDataUrl: activeLayer.dataUrl,
          adjustments,
          crop: { x: 0, y: 0, w: 1, h: 1 },
          maxEdgePx: 1400,
          format: "image/png",
        });
        if (jobId !== renderJobRef.current) return;
        setRenderedPreview({
          dataUrl: result.dataUrl,
          width: result.width,
          height: result.height,
        });
        setHistogram(result.histogram);
      } catch {
        if (jobId !== renderJobRef.current) return;
        setRenderedPreview({
          dataUrl: activeLayer.dataUrl,
          width: naturalSize.w || 1280,
          height: naturalSize.h || 720,
        });
      }
    }, 55);

    return () => window.clearTimeout(timer);
  }, [activeLayer, adjustments, naturalSize.w, naturalSize.h]);

  // Clear mask canvas dimensions when preview updates
  const clearMaskCanvas = useCallback(() => {
    const canvas = maskCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasMaskStrokes(false);
  }, []);

  const pushHistoryLayer = useCallback(
    async (dataUrl: string, mimeType: string, label: string) => {
      try {
        const img = await loadImageElement(dataUrl);
        setNaturalSize({
          w: img.naturalWidth || naturalSize.w,
          h: img.naturalHeight || naturalSize.h,
        });
      } catch {
        // Keep previous natural size
      }

      const snap: HistorySnapshot = {
        id: crypto.randomUUID(),
        label,
        dataUrl,
        mimeType,
        timestamp: Date.now(),
      };
      setHistory((prev) => [...prev.slice(0, historyIndex + 1), snap]);
      setHistoryIndex((prev) => prev + 1);
      setAdjustments(DEFAULT_ADJUSTMENTS);
      setCropRect({ x: 0, y: 0, w: 1, h: 1 });
      clearMaskCanvas();
    },
    [historyIndex, naturalSize.w, naturalSize.h, clearMaskCanvas]
  );

  const handleUploadFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const base64 = await fileToBase64(file);
    const dataUrl = `data:${file.type || "image/png"};base64,${base64}`;
    await loadNewDocument(dataUrl, file.type || "image/png", file.name);
    e.target.value = "";
  };

  const loadSamplePhoto = async (url: string, title: string) => {
    try {
      const resp = await fetch(url);
      const blob = await resp.blob();
      const file = new File([blob], `${title}.jpg`, {
        type: blob.type || "image/jpeg",
      });
      const base64 = await fileToBase64(file);
      const dataUrl = `data:${file.type};base64,${base64}`;
      await loadNewDocument(dataUrl, file.type, title);
    } catch {
      setError("Could not load sample image.");
    }
  };

  const handleCommitAdjustments = async () => {
    if (!activeLayer || !isAdjustmentsDirty(adjustments)) return;
    try {
      const baked = await renderProEditedImage({
        sourceDataUrl: activeLayer.dataUrl,
        adjustments,
        crop: { x: 0, y: 0, w: 1, h: 1 },
        maxEdgePx: Math.max(naturalSize.w, naturalSize.h, 1920),
        format: "image/png",
      });
      await pushHistoryLayer(
        baked.dataUrl,
        "image/png",
        adjustments.preset !== "Natural"
          ? `Preset: ${adjustments.preset}`
          : "Darkroom Grade"
      );
      setStatusMessage("Committed color & optics adjustments to layer history.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to commit adjustments."
      );
    }
  };

  const handleApplyCrop = async () => {
    if (!activeLayer) return;
    const isFull =
      cropRect.x === 0 &&
      cropRect.y === 0 &&
      cropRect.w >= 0.999 &&
      cropRect.h >= 0.999;
    if (isFull) return;

    try {
      const cropped = await renderProEditedImage({
        sourceDataUrl: activeLayer.dataUrl,
        adjustments,
        crop: cropRect,
        maxEdgePx: Math.max(naturalSize.w, naturalSize.h, 1920),
        format: "image/png",
      });
      await pushHistoryLayer(
        cropped.dataUrl,
        "image/png",
        `Crop (${cropRatioLabel})`
      );
      setStatusMessage(`Applied ${cropRatioLabel} crop (${cropped.width}×${cropped.height}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Crop failed.");
    }
  };

  const applyAspectCropPreset = (label: string, targetRatio: number | null) => {
    setCropRatioLabel(label);
    if (!targetRatio || !naturalSize.w || !naturalSize.h) {
      setCropRect({ x: 0, y: 0, w: 1, h: 1 });
      return;
    }
    const imgRatio = naturalSize.w / naturalSize.h;
    if (targetRatio > imgRatio) {
      const newH = imgRatio / targetRatio;
      setCropRect({ x: 0, y: (1 - newH) / 2, w: 1, h: newH });
    } else {
      const newW = targetRatio / imgRatio;
      setCropRect({ x: (1 - newW) / 2, y: 0, w: newW, h: 1 });
    }
  };

  const exportMaskBase64 = (): { data: string; mimeType: string } | undefined => {
    if (!hasMaskStrokes || !maskCanvasRef.current) return undefined;
    const src = maskCanvasRef.current;
    const out = document.createElement("canvas");
    out.width = src.width;
    out.height = src.height;
    const ctx = out.getContext("2d");
    if (!ctx) return undefined;
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(src, 0, 0);
    const dataUrl = out.toDataURL("image/png");
    const comma = dataUrl.indexOf(",");
    if (comma < 0) return undefined;
    return { data: dataUrl.slice(comma + 1), mimeType: "image/png" };
  };

  const handleRunAiTool = async (
    toolId: AiImageEditorToolId,
    toolLabel: string,
    overridePrompt?: string
  ) => {
    if (!activeLayer || isAiProcessing) return;
    if (toolId === "custom" && !(overridePrompt ?? customAiPrompt).trim()) {
      setError("Describe the edit you want Metis AI to apply.");
      return;
    }

    setIsAiProcessing(true);
    setActiveAiTool(toolId);
    setError(null);
    setStatusMessage(null);
    setFallbackNote(null);

    try {
      // Bake any unsaved manual sliders before sending to AI so edits stack cleanly
      let workingDataUrl = activeLayer.dataUrl;
      if (isAdjustmentsDirty(adjustments)) {
        const baked = await renderProEditedImage({
          sourceDataUrl: activeLayer.dataUrl,
          adjustments,
          crop: { x: 0, y: 0, w: 1, h: 1 },
          maxEdgePx: Math.max(naturalSize.w, naturalSize.h, 1920),
          format: "image/png",
        });
        workingDataUrl = baked.dataUrl;
      }

      const commaIdx = workingDataUrl.indexOf(",");
      if (commaIdx < 0) {
        throw new Error("Could not read image pixel buffer.");
      }

      const sourceBase64 = workingDataUrl.slice(commaIdx + 1);
      const mimeMatch = workingDataUrl.match(/^data:([^;]+);base64,/);
      const sourceMime = mimeMatch?.[1] || "image/png";
      const maskPayload = exportMaskBase64();

      const aspect = inferAspectRatio(naturalSize.w, naturalSize.h);
      const res = await generateOrEditImage({
        prompt: (overridePrompt ?? customAiPrompt).trim(),
        model: "gemini-nano-banana-2.1",
        aspectRatio: aspect,
        imageSize: toolId === "upscale_4k" ? "4K" : aiResolution,
        aiTool: toolId,
        sourceImage: { data: sourceBase64, mimeType: sourceMime },
        maskImage: maskPayload,
      });

      let resultDataUrl = "";
      let resultMime = res.mimeType || "image/png";

      if (res.editRecipe) {
        // Ensure tool-specific optical DSP ops are strongly applied in darkroom fallback
        const toolDef = AI_MAGIC_TOOLS.find((t) => t.id === toolId);
        const mergedRecipe = {
          ...res.editRecipe,
          pixelOps: {
            glareReduction: Math.max(
              res.editRecipe.pixelOps?.glareReduction ?? 0,
              toolDef?.localPreviewOps?.glareRemove ?? 0
            ),
            reflectionSuppression: Math.max(
              res.editRecipe.pixelOps?.reflectionSuppression ?? 0,
              toolDef?.localPreviewOps?.reflectionRemove ?? 0
            ),
            clarity: Math.max(
              res.editRecipe.pixelOps?.clarity ?? 0,
              toolDef?.localPreviewOps?.clarity ?? 0
            ),
            sharpen: Math.max(
              res.editRecipe.pixelOps?.sharpen ?? 0,
              toolDef?.localPreviewOps?.sharpen ?? 0
            ),
            denoise: Math.max(
              res.editRecipe.pixelOps?.denoise ?? 0,
              toolDef?.localPreviewOps?.denoise ?? 0
            ),
            shadowRecovery: Math.max(
              res.editRecipe.pixelOps?.shadowRecovery ?? 0,
              toolDef?.localPreviewOps?.shadows ?? 0
            ),
            highlightRecovery: Math.max(
              res.editRecipe.pixelOps?.highlightRecovery ?? 0,
              toolDef?.localPreviewOps?.highlights
                ? Math.abs(toolDef.localPreviewOps.highlights)
                : 0
            ),
          },
        };
        const composited = await applyAiImageEditRecipe(
          workingDataUrl,
          mergedRecipe
        );
        resultDataUrl = composited.dataUrl;
        resultMime = composited.mimeType;
      } else if (res.imageBase64) {
        resultDataUrl = `data:${resultMime};base64,${res.imageBase64}`;
      } else {
        throw new Error("No edited image returned by server.");
      }

      await pushHistoryLayer(resultDataUrl, resultMime, toolLabel);
      setCompareMode(true);
      setCompareSplit(50);
      setStatusMessage(res.caption || `Applied ${toolLabel}.`);
      if (res.fallbackNotice) {
        setFallbackNote(res.fallbackNotice);
      }

      onSaveAsset({
        id: crypto.randomUUID(),
        kind: "image",
        title: `${imageTitle} · ${toolLabel}`,
        prompt: (overridePrompt ?? customAiPrompt).trim() || toolLabel,
        dataUrl: resultDataUrl,
        mimeType: resultMime,
        model: res.model,
        createdAt: Date.now(),
        meta: `${res.resolution || aiResolution} · ${toolLabel}`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI edit failed.");
    } finally {
      setIsAiProcessing(false);
      setActiveAiTool(null);
    }
  };

  const handleExport = async () => {
    if (!activeLayer || isExporting) return;
    setIsExporting(true);
    try {
      const targetMaxEdge =
        exportResolution === "4K"
          ? 3840
          : exportResolution === "2K"
            ? 2560
            : Math.max(naturalSize.w, naturalSize.h, 1280);

      const exported = await renderProEditedImage({
        sourceDataUrl: activeLayer.dataUrl,
        adjustments,
        crop: cropRect,
        maxEdgePx: targetMaxEdge,
        format: exportFormat,
        quality: 0.95,
      });

      const ext =
        exportFormat === "image/jpeg"
          ? "jpg"
          : exportFormat === "image/webp"
            ? "webp"
            : "png";
      const safeName = imageTitle
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, "-")
        .slice(0, 36);
      downloadDataUrl(
        exported.dataUrl,
        `${safeName || "metis-edit"}-${exportResolution.toLowerCase()}.${ext}`
      );
      setShowExportMenu(false);
      setStatusMessage(
        `Exported ${exported.width}×${exported.height} ${ext.toUpperCase()}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setIsExporting(false);
    }
  };

  // Interactive Brush Mask painting handlers
  const drawMaskStroke = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = maskCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "rgba(229, 169, 59, 0.72)";
    ctx.beginPath();
    ctx.arc(x, y, (brushSize / rect.width) * canvas.width * 0.5, 0, Math.PI * 2);
    ctx.fill();
    setHasMaskStrokes(true);
  };

  const handleMaskPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!maskMode) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingMaskRef.current = true;
    drawMaskStroke(e);
  };

  const handleMaskPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!maskMode || !isDrawingMaskRef.current) return;
    drawMaskStroke(e);
  };

  const handleMaskPointerUp = () => {
    isDrawingMaskRef.current = false;
  };

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex >= 0 && historyIndex < history.length - 1;
  const adjustmentsDirty = isAdjustmentsDirty(adjustments);

  const sliderRow = (
    label: string,
    key: keyof ProEditorAdjustments,
    min: number,
    max: number,
    suffix = ""
  ) => {
    const val = Number(adjustments[key]);
    return (
      <label key={String(key)} className="block space-y-1">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-neutral-600 dark:text-neutral-300">{label}</span>
          <span className="font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
            {val > 0 && min < 0 ? `+${val}` : val}
            {suffix}
          </span>
        </div>
        <input
          type="range"
          min={min}
          max={max}
          value={val}
          onChange={(e) =>
            setAdjustments((prev) => ({
              ...prev,
              [key]: Number(e.target.value),
              preset: "Custom",
            }))
          }
          className="w-full h-1.5 accent-[#E5A93B] cursor-pointer"
        />
      </label>
    );
  };

  return (
    <div className="h-full flex flex-col bg-[#F6F6F4] dark:bg-[#0B0D10] overflow-hidden">
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/*"
        onChange={handleUploadFile}
        className="hidden"
      />

      {/* Top Pro Editor Toolbar */}
      <div className="shrink-0 px-4 sm:px-6 py-2.5 border-b border-neutral-200 dark:border-white/8 bg-white dark:bg-[#111419] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => uploadInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-white/12 bg-neutral-50 dark:bg-[#171B22] hover:border-amber-600/50 dark:hover:border-[#E5A93B]/50 text-xs font-medium text-neutral-800 dark:text-neutral-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-amber-700 dark:text-[#E5A93B]" />
            <span>Open Photo</span>
          </button>

          {activeLayer && (
            <div className="hidden sm:flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400 min-w-0">
              <span className="font-medium text-neutral-800 dark:text-neutral-200 truncate max-w-[180px]">
                {imageTitle}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums whitespace-nowrap">
                {naturalSize.w}×{naturalSize.h}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums whitespace-nowrap">
                Layer {historyIndex + 1}/{history.length}
              </span>
            </div>
          )}
        </div>

        {activeLayer && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* History Undo / Redo */}
            <div className="inline-flex items-center rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#171B22] p-0.5">
              <button
                type="button"
                disabled={!canUndo}
                onClick={() => {
                  setHistoryIndex((i) => Math.max(0, i - 1));
                  setAdjustments(DEFAULT_ADJUSTMENTS);
                }}
                title="Undo"
                className="p-1.5 rounded-md text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!canRedo}
                onClick={() => {
                  setHistoryIndex((i) => Math.min(history.length - 1, i + 1));
                  setAdjustments(DEFAULT_ADJUSTMENTS);
                }}
                title="Redo"
                className="p-1.5 rounded-md text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Before/After Split Compare */}
            <button
              type="button"
              onClick={() => {
                setCompareMode((v) => !v);
                setMaskMode(false);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                compareMode
                  ? "bg-amber-600/15 text-amber-800 dark:bg-[#E5A93B]/20 dark:text-[#E5A93B]"
                  : "text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10"
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>Before / After</span>
            </button>

            {/* AI Mask Brush Toggle */}
            <button
              type="button"
              onClick={() => {
                setMaskMode((v) => !v);
                setCompareMode(false);
                if (!maskMode) setInspectorTab("ai");
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                maskMode
                  ? "bg-amber-600/15 text-amber-800 dark:bg-[#E5A93B]/20 dark:text-[#E5A93B]"
                  : "text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10"
              }`}
            >
              <Brush className="w-3.5 h-3.5" />
              <span>Mask Brush</span>
            </button>

            {/* Zoom */}
            <div className="hidden md:inline-flex items-center rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#171B22] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                aria-label="Zoom out"
                className="p-1.5 rounded-md text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-white/10 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="px-1.5 font-mono tabular-nums text-neutral-600 dark:text-neutral-300 cursor-pointer"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                aria-label="Zoom in"
                className="p-1.5 rounded-md text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-white/10 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Analyze handoff */}
            <button
              type="button"
              onClick={() =>
                renderedPreview &&
                onSendToAnalyze(
                  renderedPreview.dataUrl,
                  "image/png",
                  `${imageTitle}.png`
                )
              }
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ScanSearch className="w-3.5 h-3.5" />
              <span>Inspect</span>
            </button>

            {/* Export 4K Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowExportMenu((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D97706] dark:bg-[#E5A93B] text-white dark:text-[#101216] text-xs font-semibold hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export {exportResolution}</span>
              </button>

              {showExportMenu && (
                <div className="absolute right-0 mt-2 w-64 rounded-xl border border-neutral-200 dark:border-white/12 bg-white dark:bg-[#151921] shadow-xl p-4 space-y-3 z-30">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-neutral-900 dark:text-white">
                      Export Settings
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowExportMenu(false)}
                      className="text-neutral-400 hover:text-neutral-700 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <span className="text-neutral-500 dark:text-neutral-400">
                      Resolution
                    </span>
                    <div className="grid grid-cols-3 gap-1">
                      {(["original", "2K", "4K"] as const).map((res) => (
                        <button
                          key={res}
                          type="button"
                          onClick={() => setExportResolution(res)}
                          className={`py-1.5 rounded-md border text-[11px] font-mono cursor-pointer ${
                            exportResolution === res
                              ? "border-amber-600 dark:border-[#E5A93B] bg-amber-600/10 dark:bg-[#E5A93B]/15 text-amber-800 dark:text-[#E5A93B]"
                              : "border-neutral-200 dark:border-white/10 text-neutral-600 dark:text-neutral-400"
                          }`}
                        >
                          {res === "original" ? "Orig" : res}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <span className="text-neutral-500 dark:text-neutral-400">
                      Format
                    </span>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: "image/png", label: "PNG" },
                          { id: "image/jpeg", label: "JPG" },
                          { id: "image/webp", label: "WEBP" },
                        ] as const
                      ).map((fmt) => (
                        <button
                          key={fmt.id}
                          type="button"
                          onClick={() => setExportFormat(fmt.id)}
                          className={`py-1.5 rounded-md border text-[11px] font-mono cursor-pointer ${
                            exportFormat === fmt.id
                              ? "border-amber-600 dark:border-[#E5A93B] bg-amber-600/10 dark:bg-[#E5A93B]/15 text-amber-800 dark:text-[#E5A93B]"
                              : "border-neutral-200 dark:border-white/10 text-neutral-600 dark:text-neutral-400"
                          }`}
                        >
                          {fmt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={handleExport}
                    className="w-full py-2 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {isExporting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>Download Image</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Main Split Workspace: Canvas Stage + Pro Inspector */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_370px] overflow-y-auto lg:overflow-hidden">
        {/* Left/Center Darkroom Viewport */}
        <section className="relative flex flex-col min-h-[340px] lg:min-h-0 bg-neutral-200/60 dark:bg-[#07090C] overflow-hidden">
          {/* Brush Mask Sub-Bar */}
          {activeLayer && maskMode && (
            <div className="shrink-0 px-4 py-2 border-b border-neutral-200 dark:border-white/8 bg-white/95 dark:bg-[#12161D]/95 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <span className="font-medium text-amber-800 dark:text-[#E5A93B] inline-flex items-center gap-1.5">
                  <Paintbrush className="w-3.5 h-3.5" />
                  <span>Paint over glare, reflections, or objects to repair</span>
                </span>
                <label className="inline-flex items-center gap-2 text-neutral-600 dark:text-neutral-400">
                  <span>Brush</span>
                  <input
                    type="range"
                    min={10}
                    max={80}
                    value={brushSize}
                    onChange={(e) => setBrushSize(Number(e.target.value))}
                    className="w-24 accent-[#E5A93B]"
                  />
                  <span className="font-mono tabular-nums">{brushSize}px</span>
                </label>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={clearMaskCanvas}
                  disabled={!hasMaskStrokes}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-200 dark:border-white/10 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10 disabled:opacity-40 cursor-pointer"
                >
                  <Eraser className="w-3 h-3" />
                  <span>Clear Mask</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMaskMode(false)}
                  className="px-2.5 py-1 rounded-md bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 font-medium cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          )}

          {/* Status & Error Banner */}
          {(error || statusMessage || fallbackNote) && (
            <div className="shrink-0 px-4 py-2 border-b border-neutral-200 dark:border-white/8 bg-white/90 dark:bg-[#11151C] flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                {error ? (
                  <>
                    <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                    <span className="text-red-700 dark:text-red-300 truncate">
                      {error}
                    </span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="text-neutral-700 dark:text-neutral-200 truncate">
                      {statusMessage}
                      {fallbackNote ? ` · ${fallbackNote}` : ""}
                    </span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStatusMessage(null);
                  setFallbackNote(null);
                }}
                className="text-neutral-400 hover:text-neutral-700 dark:hover:text-white shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Canvas Stage */}
          <div className="flex-1 min-h-0 overflow-auto flex items-center justify-center p-4 sm:p-8 relative">
            {!activeLayer ? (
              <div className="max-w-2xl w-full space-y-6 text-center">
                <div className="space-y-2">
                  <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-neutral-900 dark:text-white text-balance">
                    Professional AI Photo Editor & Darkroom
                  </h2>
                  <p className="text-sm text-neutral-600 dark:text-neutral-400 max-w-lg mx-auto">
                    Upload any photo to apply AI Image Enhancement, Glare &
                    Reflection Removal, 4K Upscaling, brush-masked object
                    removal, RAW-style grading, and RGB histogram inspection.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  className="w-full py-10 px-6 rounded-xl border-2 border-dashed border-neutral-300 dark:border-white/15 bg-white/80 dark:bg-[#11151B] hover:border-amber-600/60 dark:hover:border-[#E5A93B]/60 flex flex-col items-center gap-3 transition-colors cursor-pointer"
                >
                  <div className="w-11 h-11 rounded-xl bg-amber-600/10 dark:bg-[#E5A93B]/15 flex items-center justify-center text-amber-700 dark:text-[#E5A93B]">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-neutral-900 dark:text-white">
                      Upload a high-resolution photo to edit
                    </p>
                    <p className="text-xs text-neutral-500">
                      Supports PNG, JPG, WebP · Export up to 4K UHD
                    </p>
                  </div>
                </button>

                {/* Quick Load from Recent Generated Images or Curated Plates */}
                <div className="space-y-2.5 text-left">
                  <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                    {recentImageAssets.length > 0
                      ? "Recent Studio Creations & Sample Plates"
                      : "Or open a studio sample plate"}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {recentImageAssets.slice(0, 3).map((asset) => (
                      <button
                        key={asset.id}
                        type="button"
                        onClick={() =>
                          loadNewDocument(
                            asset.dataUrl,
                            asset.mimeType,
                            asset.title
                          )
                        }
                        className="group rounded-lg overflow-hidden border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13171F] hover:border-amber-600/50 dark:hover:border-[#E5A93B]/50 transition-colors text-left cursor-pointer"
                      >
                        <div className="aspect-[16/10] overflow-hidden bg-neutral-100 dark:bg-black">
                          <img
                            src={asset.dataUrl}
                            alt={asset.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                          />
                        </div>
                        <div className="p-2.5">
                          <p className="text-xs font-medium text-neutral-800 dark:text-neutral-200 truncate">
                            {asset.title}
                          </p>
                          <p className="text-[11px] text-neutral-500 truncate">
                            {asset.meta}
                          </p>
                        </div>
                      </button>
                    ))}
                    {recentImageAssets.length < 3 &&
                      CURATED_STUDIO_VISUALS.slice(
                        0,
                        3 - recentImageAssets.length
                      ).map((vis) => (
                        <button
                          key={vis.title}
                          type="button"
                          onClick={() =>
                            loadSamplePhoto(vis.imageUrl, vis.title)
                          }
                          className="group rounded-lg overflow-hidden border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#13171F] hover:border-amber-600/50 dark:hover:border-[#E5A93B]/50 transition-colors text-left cursor-pointer"
                        >
                          <div className="aspect-[16/10] overflow-hidden bg-neutral-100 dark:bg-black">
                            <img
                              src={vis.imageUrl}
                              alt={vis.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                            />
                          </div>
                          <div className="p-2.5">
                            <p className="text-xs font-medium text-neutral-800 dark:text-neutral-200 truncate">
                              {vis.title}
                            </p>
                            <p className="text-[11px] text-neutral-500 truncate">
                              Sample photography plate
                            </p>
                          </div>
                        </button>
                      ))}
                  </div>
                </div>
              </div>
            ) : (
              <div
                className="relative inline-block select-none transition-transform duration-150"
                style={{ transform: `scale(${zoom})`, transformOrigin: "center" }}
              >
                {/* Edited Main Image */}
                <img
                  ref={previewImgRef}
                  src={renderedPreview?.dataUrl || activeLayer.dataUrl}
                  alt={imageTitle}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className="max-h-[68vh] max-w-full rounded-lg shadow-2xl object-contain block"
                />

                {/* Before / After Split Overlay */}
                {compareMode && originalImage && (
                  <>
                    <div
                      className="absolute inset-0 overflow-hidden rounded-lg pointer-events-none"
                      style={{
                        clipPath: `inset(0 ${100 - compareSplit}% 0 0)`,
                      }}
                    >
                      <img
                        src={originalImage.dataUrl}
                        alt="Original before edit"
                        referrerPolicy="no-referrer"
                        draggable={false}
                        className="w-full h-full object-contain block"
                      />
                    </div>
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.8)] pointer-events-none"
                      style={{ left: `${compareSplit}%` }}
                    >
                      <span className="absolute top-3 right-2 px-2 py-0.5 rounded bg-black/75 text-white text-[10px] font-medium whitespace-nowrap">
                        Original
                      </span>
                      <span className="absolute top-3 left-2 px-2 py-0.5 rounded bg-black/75 text-[#E5A93B] text-[10px] font-medium whitespace-nowrap">
                        Edited
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={compareSplit}
                      onChange={(e) => setCompareSplit(Number(e.target.value))}
                      aria-label="Compare before and after split"
                      className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
                    />
                  </>
                )}

                {/* Crop Guide Overlay when Transform tab is active */}
                {inspectorTab === "transform" &&
                  (cropRect.x > 0 ||
                    cropRect.y > 0 ||
                    cropRect.w < 0.999 ||
                    cropRect.h < 0.999) && (
                    <div className="absolute inset-0 pointer-events-none rounded-lg overflow-hidden">
                      <div
                        className="absolute border-2 border-[#E5A93B] shadow-[0_0_0_9999px_rgba(0,0,0,0.52)]"
                        style={{
                          left: `${cropRect.x * 100}%`,
                          top: `${cropRect.y * 100}%`,
                          width: `${cropRect.w * 100}%`,
                          height: `${cropRect.h * 100}%`,
                        }}
                      >
                        <div className="w-full h-full grid grid-cols-3 grid-rows-3">
                          {Array.from({ length: 9 }).map((_, idx) => (
                            <div
                              key={idx}
                              className="border border-white/25"
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                {/* Interactive Brush Mask Canvas Overlay */}
                <canvas
                  ref={maskCanvasRef}
                  width={renderedPreview?.width || 1024}
                  height={renderedPreview?.height || 1024}
                  onPointerDown={handleMaskPointerDown}
                  onPointerMove={handleMaskPointerMove}
                  onPointerUp={handleMaskPointerUp}
                  onPointerCancel={handleMaskPointerUp}
                  className={`absolute inset-0 w-full h-full rounded-lg ${
                    maskMode
                      ? "cursor-crosshair pointer-events-auto"
                      : "pointer-events-none"
                  } ${hasMaskStrokes || maskMode ? "opacity-100" : "opacity-0"}`}
                />

                {/* AI Processing Veil */}
                {isAiProcessing && (
                  <div className="absolute inset-0 rounded-lg bg-black/65 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3 text-white p-6 text-center">
                    <Loader2 className="w-8 h-8 animate-spin text-[#E5A93B]" />
                    <div className="space-y-1">
                      <p className="text-sm font-semibold">
                        Running{" "}
                        {AI_MAGIC_TOOLS.find((t) => t.id === activeAiTool)
                          ?.label || "AI Image Edit"}
                      </p>
                      <p className="text-xs text-neutral-300">
                        gemini-nano-banana-2.1 · Target {aiResolution} clarity
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom History Strip */}
          {activeLayer && history.length > 0 && (
            <div className="shrink-0 px-4 py-2 border-t border-neutral-200 dark:border-white/8 bg-white dark:bg-[#111419] flex items-center gap-2 overflow-x-auto">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-neutral-500 shrink-0 pr-1">
                <Layers className="w-3.5 h-3.5" />
                <span>Layers</span>
              </span>
              {history.map((snap, idx) => (
                <button
                  key={snap.id}
                  type="button"
                  onClick={() => {
                    setHistoryIndex(idx);
                    setAdjustments(DEFAULT_ADJUSTMENTS);
                  }}
                  className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-md border text-[11px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    idx === historyIndex
                      ? "border-amber-600 dark:border-[#E5A93B] bg-amber-600/10 dark:bg-[#E5A93B]/15 text-amber-800 dark:text-[#E5A93B] font-medium"
                      : "border-neutral-200 dark:border-white/10 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                  }`}
                >
                  <img
                    src={snap.dataUrl}
                    alt={snap.label}
                    referrerPolicy="no-referrer"
                    className="w-5 h-5 rounded object-cover"
                  />
                  <span>{snap.label}</span>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Right Pro Inspector Sidebar */}
        <aside className="border-t lg:border-t-0 lg:border-l border-neutral-200 dark:border-white/8 bg-white dark:bg-[#12151B] flex flex-col min-h-0 overflow-hidden">
          {/* 4-Tab Inspector Switcher */}
          <div className="shrink-0 p-2.5 border-b border-neutral-200 dark:border-white/8">
            <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-white/[0.05]">
              {(
                [
                  { id: "ai", label: "AI Tools", icon: Sparkles },
                  { id: "adjust", label: "Adjust", icon: Sliders },
                  { id: "presets", label: "Presets", icon: SunMedium },
                  { id: "transform", label: "Crop", icon: Crop },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = inspectorTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setInspectorTab(tab.id)}
                    className={`py-1.5 px-1.5 rounded-md text-[11px] font-medium inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? "bg-white dark:bg-[#1D222B] text-neutral-900 dark:text-white shadow-xs"
                        : "text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                    }`}
                  >
                    <Icon className="w-3 h-3 shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrollable Inspector Body */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-5">
            {inspectorTab === "ai" && (
              <>
                {/* Output Resolution Selector */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                      AI Engine Output
                    </span>
                    <span className="text-[11px] text-neutral-500">
                      Nano Banana 2.1
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(["1K", "2K", "4K"] as const).map((res) => (
                      <button
                        key={res}
                        type="button"
                        onClick={() => setAiResolution(res)}
                        className={`py-1.5 rounded-lg border text-xs font-mono transition-colors cursor-pointer ${
                          aiResolution === res
                            ? "border-amber-600 dark:border-[#E5A93B] bg-amber-600/10 dark:bg-[#E5A93B]/15 text-amber-800 dark:text-[#E5A93B] font-semibold"
                            : "border-neutral-200 dark:border-white/10 text-neutral-600 dark:text-neutral-400"
                        }`}
                      >
                        {res}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Custom Prompt + Optional Brush Mask Edit */}
                <div className="space-y-2 pb-4 border-b border-neutral-200 dark:border-white/8">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                      Prompt-Directed AI Edit
                    </span>
                    {hasMaskStrokes && (
                      <span className="text-[11px] text-amber-700 dark:text-[#E5A93B] font-medium">
                        Mask active
                      </span>
                    )}
                  </div>
                  <textarea
                    rows={3}
                    value={customAiPrompt}
                    onChange={(e) => setCustomAiPrompt(e.target.value)}
                    placeholder="e.g. Remove reflections from the sunglasses, warm the ambient sunset lighting, and sharpen fabric details..."
                    className="w-full rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#0D1015] p-2.5 text-xs text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:border-[#E5A93B]"
                  />
                  <button
                    type="button"
                    disabled={!activeLayer || isAiProcessing || !customAiPrompt.trim()}
                    onClick={() =>
                      handleRunAiTool("custom", "Custom AI Edit", customAiPrompt)
                    }
                    className="w-full py-2 px-3 rounded-lg bg-[#D97706] dark:bg-[#E5A93B] text-white dark:text-[#101216] text-xs font-semibold hover:opacity-90 disabled:opacity-40 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {isAiProcessing && activeAiTool === "custom" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="w-3.5 h-3.5" />
                    )}
                    <span>Apply AI Edit ({aiResolution})</span>
                  </button>
                </div>

                {/* One-Click AI Restoration & Pro Retouch Suite */}
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                    One-Click AI Restoration & Retouch
                  </p>
                  <div className="space-y-2">
                    {AI_MAGIC_TOOLS.map((tool) => {
                      const runningThis =
                        isAiProcessing && activeAiTool === tool.id;
                      return (
                        <button
                          key={tool.id}
                          type="button"
                          disabled={!activeLayer || isAiProcessing}
                          onClick={() => handleRunAiTool(tool.id, tool.label)}
                          className="w-full text-left p-3 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50/70 dark:bg-[#171B23] hover:border-amber-600/50 dark:hover:border-[#E5A93B]/50 disabled:opacity-45 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-neutral-900 dark:text-white truncate">
                              {tool.label}
                            </p>
                            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 line-clamp-2">
                              {tool.detail}
                            </p>
                          </div>
                          {runningThis ? (
                            <Loader2 className="w-4 h-4 animate-spin text-[#E5A93B] shrink-0" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5 text-amber-700 dark:text-[#E5A93B] shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {inspectorTab === "adjust" && (
              <>
                {/* Live RGB Histogram */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                      Live RGB Histogram
                    </span>
                    <button
                      type="button"
                      onClick={() => setAdjustments(DEFAULT_ADJUSTMENTS)}
                      disabled={!adjustmentsDirty}
                      className="text-amber-700 dark:text-[#E5A93B] hover:underline disabled:opacity-40 cursor-pointer"
                    >
                      Reset Sliders
                    </button>
                  </div>
                  <div className="h-20 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-950 overflow-hidden p-1.5">
                    {histogram ? (
                      <svg
                        viewBox="0 0 64 32"
                        preserveAspectRatio="none"
                        className="w-full h-full"
                      >
                        {(
                          [
                            { arr: histogram.r, fill: "rgba(239,68,68,0.45)" },
                            { arr: histogram.g, fill: "rgba(34,197,94,0.45)" },
                            { arr: histogram.b, fill: "rgba(59,130,246,0.45)" },
                            {
                              arr: histogram.luma,
                              fill: "rgba(255,255,255,0.28)",
                            },
                          ] as const
                        ).map((ch, idx) => {
                          const pts = ch.arr
                            .map(
                              (v, i) =>
                                `${i},${(32 - v * 30).toFixed(2)}`
                            )
                            .join(" ");
                          return (
                            <polygon
                              key={idx}
                              points={`0,32 ${pts} 63,32`}
                              fill={ch.fill}
                            />
                          );
                        })}
                      </svg>
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[11px] text-neutral-500">
                        Load a photo to inspect tonal channels
                      </div>
                    )}
                  </div>
                </div>

                {/* Instant Optical Repair Sliders */}
                <div className="space-y-2.5 pt-2 border-t border-neutral-200 dark:border-white/8">
                  <p className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                    Optical Restoration (Real-Time)
                  </p>
                  {sliderRow("Glare Suppression", "glareRemove", 0, 100, "%")}
                  {sliderRow(
                    "Reflection Dehaze",
                    "reflectionRemove",
                    0,
                    100,
                    "%"
                  )}
                  {sliderRow("Micro-Clarity", "clarity", 0, 100, "%")}
                  {sliderRow("Unsharp Sharpen", "sharpen", 0, 100, "%")}
                  {sliderRow("Edge-Safe Denoise", "denoise", 0, 100, "%")}
                </div>

                {/* Light & Tone */}
                <div className="space-y-2.5 pt-3 border-t border-neutral-200 dark:border-white/8">
                  <p className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                    Light & Dynamic Range
                  </p>
                  {sliderRow("Exposure", "exposure", -100, 100)}
                  {sliderRow("Contrast", "contrast", -100, 100)}
                  {sliderRow("Highlights", "highlights", -100, 100)}
                  {sliderRow("Shadows", "shadows", -100, 100)}
                  {sliderRow("Matte Fade", "fade", 0, 100, "%")}
                </div>

                {/* Color & Finish */}
                <div className="space-y-2.5 pt-3 border-t border-neutral-200 dark:border-white/8">
                  <p className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                    Color & Film Finish
                  </p>
                  {sliderRow("Temperature", "temperature", -100, 100)}
                  {sliderRow("Tint", "tint", -100, 100)}
                  {sliderRow("Vibrance", "vibrance", -100, 100)}
                  {sliderRow("Saturation", "saturation", -100, 100)}
                  {sliderRow("Vignette", "vignette", 0, 100, "%")}
                  {sliderRow("Film Grain", "grain", 0, 100, "%")}
                </div>

                {activeLayer && adjustmentsDirty && (
                  <button
                    type="button"
                    onClick={handleCommitAdjustments}
                    className="w-full py-2.5 px-3 rounded-lg bg-[#D97706] dark:bg-[#E5A93B] text-white dark:text-[#101216] text-xs font-semibold hover:opacity-90 cursor-pointer"
                  >
                    Commit Adjustments to Layer
                  </button>
                )}
              </>
            )}

            {inspectorTab === "presets" && (
              <div className="space-y-3">
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  One-click non-destructive color looks. Fine-tune any preset in
                  the Adjust tab.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {COLOR_PRESETS.map((p) => {
                    const selected = adjustments.preset === p.name;
                    return (
                      <button
                        key={p.name}
                        type="button"
                        disabled={!activeLayer}
                        onClick={() =>
                          setAdjustments({
                            ...DEFAULT_ADJUSTMENTS,
                            rotate: adjustments.rotate,
                            flipH: adjustments.flipH,
                            flipV: adjustments.flipV,
                            ...p.values,
                            preset: p.name,
                          })
                        }
                        className={`p-3 rounded-lg border text-left transition-colors disabled:opacity-40 cursor-pointer ${
                          selected
                            ? "border-amber-600 dark:border-[#E5A93B] bg-amber-600/10 dark:bg-[#E5A93B]/15"
                            : "border-neutral-200 dark:border-white/10 bg-neutral-50/70 dark:bg-[#171B23] hover:border-neutral-300 dark:hover:border-white/20"
                        }`}
                      >
                        <p className="text-xs font-semibold text-neutral-900 dark:text-white truncate">
                          {p.name}
                        </p>
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                          {p.note}
                        </p>
                      </button>
                    );
                  })}
                </div>
                {activeLayer && adjustmentsDirty && (
                  <button
                    type="button"
                    onClick={handleCommitAdjustments}
                    className="w-full py-2.5 px-3 rounded-lg bg-[#D97706] dark:bg-[#E5A93B] text-white dark:text-[#101216] text-xs font-semibold hover:opacity-90 cursor-pointer"
                  >
                    Commit Preset to Layer
                  </button>
                )}
              </div>
            )}

            {inspectorTab === "transform" && (
              <div className="space-y-5">
                {/* Rotate & Flip */}
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                    Orientation & Straighten
                  </p>
                  <div className="grid grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      disabled={!activeLayer}
                      onClick={() =>
                        setAdjustments((prev) => ({
                          ...prev,
                          rotate: ((prev.rotate - 90 + 180) % 360) - 180,
                        }))
                      }
                      className="py-2 rounded-lg border border-neutral-200 dark:border-white/10 hover:bg-neutral-100 dark:hover:bg-white/10 inline-flex flex-col items-center gap-1 text-[10px] text-neutral-700 dark:text-neutral-300 disabled:opacity-40 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>-90°</span>
                    </button>
                    <button
                      type="button"
                      disabled={!activeLayer}
                      onClick={() =>
                        setAdjustments((prev) => ({
                          ...prev,
                          rotate: ((prev.rotate + 90 + 180) % 360) - 180,
                        }))
                      }
                      className="py-2 rounded-lg border border-neutral-200 dark:border-white/10 hover:bg-neutral-100 dark:hover:bg-white/10 inline-flex flex-col items-center gap-1 text-[10px] text-neutral-700 dark:text-neutral-300 disabled:opacity-40 cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>+90°</span>
                    </button>
                    <button
                      type="button"
                      disabled={!activeLayer}
                      onClick={() =>
                        setAdjustments((prev) => ({
                          ...prev,
                          flipH: !prev.flipH,
                        }))
                      }
                      className={`py-2 rounded-lg border inline-flex flex-col items-center gap-1 text-[10px] disabled:opacity-40 cursor-pointer ${
                        adjustments.flipH
                          ? "border-amber-600 dark:border-[#E5A93B] text-amber-800 dark:text-[#E5A93B]"
                          : "border-neutral-200 dark:border-white/10 text-neutral-700 dark:text-neutral-300"
                      }`}
                    >
                      <FlipHorizontal2 className="w-3.5 h-3.5" />
                      <span>Flip H</span>
                    </button>
                    <button
                      type="button"
                      disabled={!activeLayer}
                      onClick={() =>
                        setAdjustments((prev) => ({
                          ...prev,
                          flipV: !prev.flipV,
                        }))
                      }
                      className={`py-2 rounded-lg border inline-flex flex-col items-center gap-1 text-[10px] disabled:opacity-40 cursor-pointer ${
                        adjustments.flipV
                          ? "border-amber-600 dark:border-[#E5A93B] text-amber-800 dark:text-[#E5A93B]"
                          : "border-neutral-200 dark:border-white/10 text-neutral-700 dark:text-neutral-300"
                      }`}
                    >
                      <FlipVertical2 className="w-3.5 h-3.5" />
                      <span>Flip V</span>
                    </button>
                  </div>
                  {sliderRow("Fine Angle", "rotate", -45, 45, "°")}
                </div>

                {/* Aspect Ratio Crop Presets */}
                <div className="space-y-2.5 pt-3 border-t border-neutral-200 dark:border-white/8">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                      Crop Frame
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setCropRect({ x: 0, y: 0, w: 1, h: 1 });
                        setCropRatioLabel("Free");
                      }}
                      className="text-[11px] text-amber-700 dark:text-[#E5A93B] hover:underline cursor-pointer"
                    >
                      Reset Crop
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {CROP_RATIOS.map((c) => (
                      <button
                        key={c.label}
                        type="button"
                        disabled={!activeLayer}
                        onClick={() => applyAspectCropPreset(c.label, c.ratio)}
                        className={`py-1.5 rounded-md border text-[11px] font-mono disabled:opacity-40 cursor-pointer ${
                          cropRatioLabel === c.label
                            ? "border-amber-600 dark:border-[#E5A93B] bg-amber-600/10 dark:bg-[#E5A93B]/15 text-amber-800 dark:text-[#E5A93B]"
                            : "border-neutral-200 dark:border-white/10 text-neutral-600 dark:text-neutral-400"
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>

                  {/* Trim Sliders */}
                  <div className="space-y-2 pt-1">
                    <label className="block space-y-1 text-[11px]">
                      <div className="flex justify-between text-neutral-600 dark:text-neutral-300">
                        <span>Horizontal Position</span>
                        <span className="font-mono tabular-nums">
                          {Math.round(cropRect.x * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0, Math.round((1 - cropRect.w) * 100))}
                        value={Math.round(cropRect.x * 100)}
                        onChange={(e) =>
                          setCropRect((prev) => ({
                            ...prev,
                            x: Number(e.target.value) / 100,
                          }))
                        }
                        className="w-full h-1.5 accent-[#E5A93B]"
                      />
                    </label>
                    <label className="block space-y-1 text-[11px]">
                      <div className="flex justify-between text-neutral-600 dark:text-neutral-300">
                        <span>Vertical Position</span>
                        <span className="font-mono tabular-nums">
                          {Math.round(cropRect.y * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0, Math.round((1 - cropRect.h) * 100))}
                        value={Math.round(cropRect.y * 100)}
                        onChange={(e) =>
                          setCropRect((prev) => ({
                            ...prev,
                            y: Number(e.target.value) / 100,
                          }))
                        }
                        className="w-full h-1.5 accent-[#E5A93B]"
                      />
                    </label>
                    <label className="block space-y-1 text-[11px]">
                      <div className="flex justify-between text-neutral-600 dark:text-neutral-300">
                        <span>Crop Width</span>
                        <span className="font-mono tabular-nums">
                          {Math.round(cropRect.w * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={20}
                        max={100}
                        value={Math.round(cropRect.w * 100)}
                        onChange={(e) => {
                          const nw = Number(e.target.value) / 100;
                          setCropRect((prev) => ({
                            ...prev,
                            w: nw,
                            x: Math.min(prev.x, 1 - nw),
                          }));
                        }}
                        className="w-full h-1.5 accent-[#E5A93B]"
                      />
                    </label>
                    <label className="block space-y-1 text-[11px]">
                      <div className="flex justify-between text-neutral-600 dark:text-neutral-300">
                        <span>Crop Height</span>
                        <span className="font-mono tabular-nums">
                          {Math.round(cropRect.h * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={20}
                        max={100}
                        value={Math.round(cropRect.h * 100)}
                        onChange={(e) => {
                          const nh = Number(e.target.value) / 100;
                          setCropRect((prev) => ({
                            ...prev,
                            h: nh,
                            y: Math.min(prev.y, 1 - nh),
                          }));
                        }}
                        className="w-full h-1.5 accent-[#E5A93B]"
                      />
                    </label>
                  </div>

                  <button
                    type="button"
                    disabled={
                      !activeLayer ||
                      (cropRect.x === 0 &&
                        cropRect.y === 0 &&
                        cropRect.w >= 0.999 &&
                        cropRect.h >= 0.999)
                    }
                    onClick={handleApplyCrop}
                    className="w-full py-2 px-3 rounded-lg bg-[#D97706] dark:bg-[#E5A93B] text-white dark:text-[#101216] text-xs font-semibold hover:opacity-90 disabled:opacity-40 cursor-pointer"
                  >
                    Apply Crop
                  </button>
                </div>

                {/* Reset entire document */}
                {activeLayer && originalImage && (
                  <div className="pt-3 border-t border-neutral-200 dark:border-white/8">
                    <button
                      type="button"
                      onClick={() =>
                        loadNewDocument(
                          originalImage.dataUrl,
                          originalImage.mimeType,
                          imageTitle
                        )
                      }
                      className="w-full py-2 px-3 rounded-lg border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Revert to Original Photo</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
