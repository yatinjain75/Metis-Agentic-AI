import { GoogleGenAI, Type } from "@google/genai";
import express, { Router } from "express";
import fs from "fs";
import multer from "multer";
import os from "os";
import path from "path";
import Papa from "papaparse";
import {
  buildHtmlFromSpec,
  buildMarkdownFromSpec,
  buildOdpFromDeckSpec,
  buildOdsFromSheets,
  buildPptxFromDeckSpec,
  buildXlsxFromWorkbookSpec,
  createVaultFolder,
  deleteVaultDocument,
  deleteVaultFolder,
  detectFormatFromFilename,
  extractDocumentContent,
  FORMAT_MIME_MAP,
  getVaultDocument,
  isValidVaultId,
  listVaultData,
  renderStructuredSpecToFormat,
  resolveVaultFilePath,
  runPdfToolkitOp,
  sanitizeBaseFileName,
  sanitizeRichHtml,
  saveBufferToVault,
  saveValidatedBufferToVault,
  structuredSpecFromPlainText,
  structuredSpecFromRichHtml,
  SUPPORTED_FORMATS,
  updateVaultDocumentMeta,
  validateDocumentBuffer,
  type PresentationDeckSpec,
  type PresentationSlideSpec,
  type SpreadsheetWorkbookSpec,
  type StructuredDocumentSpec,
  type StructuredSection,
  type SupportedDocFormat,
  type VaultDocumentMeta,
} from "./documentEngine.ts";
import { runDocumentIntegritySuite } from "./documentIntegritySuite.ts";
import { normalizeAndRepairPptxBuffer } from "./documentValidator.ts";

const uploadTmpDir = path.join(os.tmpdir(), "metis-doc-uploads");
if (!fs.existsSync(uploadTmpDir)) {
  fs.mkdirSync(uploadTmpDir, { recursive: true });
}

const docUpload = multer({
  dest: uploadTmpDir,
  limits: {
    fileSize: 30 * 1024 * 1024, // 30 MB per file
    files: 12,
  },
});

function cleanupFiles(files?: Express.Multer.File[] | Express.Multer.File): void {
  const list = !files ? [] : Array.isArray(files) ? files : [files];
  for (const f of list) {
    if (f?.path) {
      fs.promises.unlink(f.path).catch(() => {});
    }
  }
}

let cachedDocAiKey = "";
let cachedDocAi: GoogleGenAI | null = null;

function getDocAiClient(): GoogleGenAI {
  const apiKey = (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    ""
  ).trim();
  if (!apiKey) {
    throw new Error(
      "Server GEMINI_API_KEY is not configured. Add a Gemini API key in Settings > Secrets."
    );
  }
  if (!cachedDocAi || cachedDocAiKey !== apiKey) {
    cachedDocAiKey = apiKey;
    cachedDocAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return cachedDocAi;
}

const DOC_MODEL_CHAIN = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash",
  "gemini-4-hydrogen",
];

function parseAiJson<T>(raw: string): T {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const first = cleaned.indexOf("{");
    const last = cleaned.lastIndexOf("}");
    if (first >= 0 && last > first) {
      return JSON.parse(cleaned.slice(first, last + 1)) as T;
    }
    throw new Error("AI returned malformed JSON response.");
  }
}

async function runDocJsonAi<T>(
  prompt: string,
  responseSchema: Record<string, unknown>,
  systemInstruction?: string
): Promise<T> {
  const ai = getDocAiClient();
  let lastErr: unknown;
  for (const model of DOC_MODEL_CHAIN) {
    try {
      const cfg: Record<string, unknown> = {
        systemInstruction:
          systemInstruction ||
          "You are Metis Document Studio's executive document architect. Produce thorough, publication-grade, well-structured, accurate content with zero placeholder filler. Keep JSON strings concise, properly escaped, and never repeat characters.",
        responseMimeType: "application/json",
        responseSchema,
        maxOutputTokens: 8192,
      };
      if (!model.startsWith("gemini-4")) {
        cfg.temperature = 0.35;
      }
      const resp = await ai.models.generateContent({
        model,
        contents: prompt,
        config: cfg,
      });
      const text = (resp.text || "{}").trim();
      return parseAiJson<T>(text);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("AI document generation failed.");
}

async function runDocTextAi(
  prompt: string,
  systemInstruction?: string
): Promise<string> {
  const ai = getDocAiClient();
  let lastErr: unknown;
  for (const model of DOC_MODEL_CHAIN) {
    try {
      const resp = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            systemInstruction ||
            "You are Metis Document Studio's intelligent document analyst. Respond clearly, accurately, and concisely in well-formatted Markdown.",
        },
      });
      return (resp.text || "").trim();
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("AI request failed.");
}

const MAX_INLINE_DOC_BYTES = 2_800_000;

function serializeDocForClient(meta: VaultDocumentMeta, includeInline = true) {
  let inlineBase64: string | undefined;
  if (includeInline && meta.storedFileName && meta.sizeBytes <= MAX_INLINE_DOC_BYTES) {
    try {
      const filePath = resolveVaultFilePath(meta.storedFileName);
      if (fs.existsSync(filePath)) {
        const buf = fs.readFileSync(filePath);
        if (buf.length <= MAX_INLINE_DOC_BYTES) {
          inlineBase64 = buf.toString("base64");
        }
      }
    } catch {
      // Ignore inline read error; downloadUrl remains primary
    }
  }
  return {
    id: meta.id,
    name: meta.name,
    format: meta.format,
    mimeType: meta.mimeType,
    sizeBytes: meta.sizeBytes,
    folderId: meta.folderId,
    sourceType: meta.sourceType,
    summary: meta.summary,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
    history: meta.history,
    downloadUrl: `/api/documents/files/${meta.id}/download`,
    previewUrl: `/api/documents/files/${meta.id}/preview`,
    hasDeckSpec: Boolean(meta.deckSpec),
    slideCount: meta.deckSpec?.slides.length ?? meta.validation?.metrics?.slideCount,
    sha256: meta.sha256,
    validation: meta.validation,
    inlineBase64,
  };
}

function detectFormatFromPrompt(prompt: string): SupportedDocFormat {
  const p = prompt.toLowerCase();
  if (/\b(powerpoint|pptx|presentation|slide deck|slides|pitch deck)\b/.test(p)) return "pptx";
  if (/\b(excel|xlsx|spreadsheet|workbook|expense tracker|attendance sheet|budget sheet|financial model)\b/.test(p))
    return "xlsx";
  if (/\b(word|docx|resume|cv|cover letter|assignment|letter)\b/.test(p)) return "docx";
  if (/\b(csv|comma separated)\b/.test(p)) return "csv";
  if (/\b(markdown|\.md)\b/.test(p)) return "md";
  if (/\b(html|webpage|web page)\b/.test(p)) return "html";
  if (/\b(json)\b/.test(p)) return "json";
  if (/\b(xml)\b/.test(p)) return "xml";
  if (/\b(rtf|rich text)\b/.test(p)) return "rtf";
  if (/\b(odt|opendocument text)\b/.test(p)) return "odt";
  if (/\b(ods|opendocument spreadsheet)\b/.test(p)) return "ods";
  if (/\b(odp|opendocument presentation)\b/.test(p)) return "odp";
  if (/\b(plain text|\.txt|txt file)\b/.test(p)) return "txt";
  return "pdf";
}

const STRUCTURED_DOC_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    subtitle: { type: Type.STRING },
    summary: { type: Type.STRING },
    sections: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          heading: { type: Type.STRING },
          level: { type: Type.INTEGER },
          paragraphs: { type: Type.ARRAY, items: { type: Type.STRING } },
          bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
          callout: { type: Type.STRING },
          diagramSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
          table: {
            type: Type.OBJECT,
            properties: {
              caption: { type: Type.STRING },
              headers: { type: Type.ARRAY, items: { type: Type.STRING } },
              rows: {
                type: Type.ARRAY,
                items: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
            },
          },
          codeBlock: {
            type: Type.OBJECT,
            properties: {
              language: { type: Type.STRING },
              code: { type: Type.STRING },
            },
          },
        },
        required: ["heading"],
      },
    },
  },
  required: ["title", "summary", "sections"],
};

const PRESENTATION_DECK_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    subtitle: { type: Type.STRING },
    summary: { type: Type.STRING },
    slides: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          slideNumber: { type: Type.INTEGER },
          title: { type: Type.STRING },
          subtitle: { type: Type.STRING },
          layout: {
            type: Type.STRING,
            description:
              "One of: title, bullets, two_column, table, chart, diagram, conclusion",
          },
          bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
          leftColumn: { type: Type.ARRAY, items: { type: Type.STRING } },
          rightColumn: { type: Type.ARRAY, items: { type: Type.STRING } },
          diagramSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
          table: {
            type: Type.OBJECT,
            properties: {
              caption: { type: Type.STRING },
              headers: { type: Type.ARRAY, items: { type: Type.STRING } },
              rows: {
                type: Type.ARRAY,
                items: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
            },
          },
          chart: {
            type: Type.OBJECT,
            properties: {
              type: { type: Type.STRING, description: "bar, line, or pie" },
              title: { type: Type.STRING },
              seriesName: { type: Type.STRING },
              labels: { type: Type.ARRAY, items: { type: Type.STRING } },
              values: { type: Type.ARRAY, items: { type: Type.NUMBER } },
            },
          },
          speakerNotes: { type: Type.STRING },
        },
        required: ["slideNumber", "title", "layout", "speakerNotes"],
      },
    },
  },
  required: ["title", "summary", "slides"],
};

const SPREADSHEET_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    description: { type: Type.STRING },
    sheets: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          headers: { type: Type.ARRAY, items: { type: Type.STRING } },
          rows: {
            type: Type.ARRAY,
            items: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          formulas: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                labelCell: { type: Type.STRING },
                label: { type: Type.STRING },
                cell: { type: Type.STRING },
                formula: { type: Type.STRING },
                numFmt: { type: Type.STRING },
              },
              required: ["cell", "formula"],
            },
          },
        },
        required: ["name", "headers", "rows"],
      },
    },
  },
  required: ["title", "description", "sheets"],
};

function coerceSpreadsheetRows(
  rows: Array<Array<string | number | null>>
): Array<Array<string | number | null>> {
  return (rows || []).map((row) =>
    (row || []).map((cell) => {
      if (cell == null) return "";
      const str = String(cell).trim();
      if (str.startsWith("=")) return str; // Keep live Excel formula!
      if (/^-?\d+(\.\d+)?$/.test(str)) {
        const n = Number(str);
        if (Number.isFinite(n)) return n;
      }
      return str;
    })
  );
}

/** Splits Markdown text inside a chat message into clean paragraphs, bullets, tables, and code blocks. */
function parseChatMessageToSection(params: {
  speakerLabel: string;
  timestampStr?: string;
  text: string;
  includeCodeBlocks: boolean;
  includeTables: boolean;
  attachments?: Array<{ name: string; mimeType: string; size?: number }>;
  includeAttachments: boolean;
}): StructuredSection {
  const heading = params.timestampStr
    ? `${params.speakerLabel}  (${params.timestampStr})`
    : params.speakerLabel;

  let working = String(params.text || "");
  let extractedCode: { language?: string; code: string } | undefined;

  const codeRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  if (params.includeCodeBlocks) {
    const codeSnippets: string[] = [];
    let firstLang = "";
    working = working.replace(codeRegex, (_m, lang, code) => {
      if (!firstLang && lang) firstLang = lang;
      codeSnippets.push(String(code || "").trimEnd());
      return "\n[Code block included below]\n";
    });
    if (codeSnippets.length > 0) {
      extractedCode = {
        language: firstLang || "text",
        code: codeSnippets.join("\n\n---\n\n"),
      };
    }
  } else {
    working = working.replace(codeRegex, "\n[Code block omitted per export settings]\n");
  }

  let extractedTable: { caption?: string; headers: string[]; rows: string[][] } | undefined;
  const lines = working.split(/\r?\n/);
  const keptLines: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (
      params.includeTables &&
      !extractedTable &&
      line.trim().startsWith("|") &&
      i + 1 < lines.length &&
      /^\s*\|[\s:-|]+\|\s*$/.test(lines[i + 1])
    ) {
      const parseCells = (rowLine: string) =>
        rowLine
          .trim()
          .replace(/^\||\|$/g, "")
          .split("|")
          .map((c) => c.trim());
      const headers = parseCells(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(parseCells(lines[i]));
        i++;
      }
      extractedTable = { headers, rows };
      continue;
    }
    keptLines.push(line);
    i++;
  }

  const paragraphs: string[] = [];
  const bullets: string[] = [];
  for (const block of keptLines.join("\n").split(/\n{2,}/)) {
    const clean = block
      .replace(/\*\*(.*?)\*\*/g, "$1")
      .replace(/__(.*?)__/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .trim();
    if (!clean) continue;
    const subLines = clean.split("\n");
    if (subLines.every((l) => /^\s*[-*•]\s+/.test(l))) {
      for (const l of subLines) {
        bullets.push(l.replace(/^\s*[-*•]\s+/, "").trim());
      }
    } else {
      paragraphs.push(clean);
    }
  }

  let callout: string | undefined;
  if (params.includeAttachments && params.attachments && params.attachments.length > 0) {
    callout = `Attachments: ${params.attachments
      .map((a) => `${a.name} (${a.mimeType || "file"})`)
      .join(", ")}`;
  }

  return {
    heading,
    level: 2,
    paragraphs,
    bullets,
    codeBlock: extractedCode,
    table: extractedTable,
    callout,
  };
}

export function buildDocumentRouter(): Router {
  const router = express.Router();

  // 1. LIST VAULT DOCUMENTS & FOLDERS
  router.get("/files", (_req, res) => {
    try {
      const data = listVaultData();
      res.json({
        documents: data.documents.map((d) => serializeDocForClient(d, false)),
        folders: data.folders,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to load documents.",
      });
    }
  });

  // 2. FOLDER MANAGEMENT
  router.post("/folders", (req, res) => {
    try {
      const { name, color } = req.body ?? {};
      if (!name || !String(name).trim()) {
        res.status(400).json({ error: "Folder name is required." });
        return;
      }
      const folder = createVaultFolder(String(name), String(color || "#1D4ED8"));
      res.json({ folder });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to create folder.",
      });
    }
  });

  router.delete("/folders/:folderId", (req, res) => {
    try {
      const deleted = deleteVaultFolder(String(req.params.folderId || ""));
      res.json({ deleted });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to delete folder.",
      });
    }
  });

  // 3. SECURE FILE UPLOAD TO VAULT
  router.post("/upload", docUpload.single("file"), async (req, res) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: "Select a file to upload." });
        return;
      }
      const buffer = fs.readFileSync(file.path);
      const format = detectFormatFromFilename(file.originalname, file.mimetype);
      const extracted = await extractDocumentContent(buffer, format);
      const folderId = String(req.body?.folderId || "folder_general");

      const meta = saveBufferToVault({
        buffer,
        name: file.originalname,
        format,
        sourceType: "uploaded",
        folderId,
        summary:
          extracted.text.slice(0, 320).replace(/\s+/g, " ").trim() ||
          `Uploaded ${format.toUpperCase()} document`,
        historyNote: `Uploaded ${file.originalname} (${Math.max(1, Math.round(buffer.length / 1024))} KB)`,
        sheetPreview: extracted.sheets ? { sheets: extracted.sheets } : undefined,
      });

      res.json({
        document: serializeDocForClient(meta),
        extractedText: extracted.text.slice(0, 30000),
        extractedHtml: extracted.html,
        pageCount: extracted.pageCount,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "File upload failed.",
      });
    } finally {
      cleanupFiles(req.file);
    }
  });

  // 3b. AUTOMATED FILE INTEGRITY SELF-TEST SUITE
  router.post("/integrity-test", async (req, res) => {
    try {
      const requested = Array.isArray(req.body?.formats)
        ? (req.body.formats as string[])
            .map((f) => String(f).toLowerCase() as SupportedDocFormat)
            .filter((f) => SUPPORTED_FORMATS.has(f))
        : undefined;
      const report = await runDocumentIntegritySuite(requested);
      res.status(report.passed ? 200 : 500).json(report);
    } catch (err) {
      res.status(500).json({
        passed: false,
        error: err instanceof Error ? err.message : "Integrity test suite failed.",
      });
    }
  });

  // 3c. SINGLE-FILE STRUCTURAL VALIDATION ENDPOINT
  router.get("/files/:id/validate", async (req, res) => {
    try {
      const id = String(req.params.id || "");
      if (!isValidVaultId(id)) {
        res.status(400).json({ error: "Invalid document ID." });
        return;
      }
      const meta = getVaultDocument(id);
      if (!meta) {
        res.status(404).json({ error: "Document not found." });
        return;
      }
      const filePath = resolveVaultFilePath(meta.storedFileName);
      if (!fs.existsSync(filePath)) {
        res.status(404).json({ error: "Stored document file is unavailable." });
        return;
      }
      const buffer = fs.readFileSync(filePath);
      const validation = await validateDocumentBuffer(buffer, meta.format);
      res.json({ documentId: meta.id, name: meta.name, validation });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Validation failed.",
      });
    }
  });

  // 4. DOWNLOAD VERIFIED BINARY FILE (Binary-safe, validated, RFC 5987 headers)
  router.get("/files/:id/download", async (req, res) => {
    try {
      const id = String(req.params.id || "");
      if (!isValidVaultId(id)) {
        res.status(400).json({ error: "Invalid document ID." });
        return;
      }
      const meta = getVaultDocument(id);
      if (!meta) {
        res.status(404).json({ error: "Document not found." });
        return;
      }
      const filePath = resolveVaultFilePath(meta.storedFileName);
      if (!fs.existsSync(filePath)) {
        res.status(404).json({ error: "Stored document file is unavailable." });
        return;
      }

      let buffer: Buffer = fs.readFileSync(filePath);
      if (buffer.length === 0) {
        res.status(500).json({ error: "Stored document is empty (0 bytes)." });
        return;
      }

      // Validate before serving; automatically repair legacy PPTX files if needed
      let validation = await validateDocumentBuffer(buffer, meta.format);
      if (!validation.valid && meta.format === "pptx") {
        try {
          const repaired = await normalizeAndRepairPptxBuffer(buffer);
          const recheck = await validateDocumentBuffer(repaired, "pptx");
          if (recheck.valid) {
            fs.writeFileSync(filePath, repaired);
            buffer = repaired;
            validation = recheck;
          }
        } catch {
          // Fall through to validation error
        }
      }

      if (!validation.valid) {
        res.status(500).json({
          error: `Document failed binary integrity validation and cannot be downloaded: ${validation.errors.join("; ")}`,
        });
        return;
      }

      const exactFileName = sanitizeBaseFileName(meta.name, meta.format);
      const asciiFallback = exactFileName.replace(/[^\x20-\x7E]/g, "_").replace(/"/g, "");
      const utf8Encoded = encodeURIComponent(exactFileName);
      const exactMime = FORMAT_MIME_MAP[meta.format] || meta.mimeType || "application/octet-stream";

      res.status(200);
      res.setHeader("Content-Type", exactMime);
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${asciiFallback}"; filename*=UTF-8''${utf8Encoded}`
      );
      res.setHeader("Content-Length", String(buffer.length));
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("X-Document-Verified", "true");
      res.setHeader("X-Document-SHA256", validation.sha256);
      res.end(buffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Download failed.",
      });
    }
  });

  // 5. DOCUMENT PREVIEW (Validates & parses ACTUAL stored binary file)
  router.get("/files/:id/preview", async (req, res) => {
    try {
      const id = String(req.params.id || "");
      if (!isValidVaultId(id)) {
        res.status(400).json({ error: "Invalid document ID." });
        return;
      }
      const meta = getVaultDocument(id);
      if (!meta) {
        res.status(404).json({ error: "Document not found." });
        return;
      }
      const filePath = resolveVaultFilePath(meta.storedFileName);
      if (!fs.existsSync(filePath)) {
        res.status(404).json({ error: "Stored document file is unavailable." });
        return;
      }

      let buffer: Buffer = fs.readFileSync(filePath);
      let validation = await validateDocumentBuffer(buffer, meta.format);
      if (!validation.valid && meta.format === "pptx") {
        try {
          const repaired = await normalizeAndRepairPptxBuffer(buffer);
          const recheck = await validateDocumentBuffer(repaired, "pptx");
          if (recheck.valid) {
            fs.writeFileSync(filePath, repaired);
            buffer = repaired;
            validation = recheck;
          }
        } catch {
          // Keep original validation failure
        }
      }

      if (!validation.valid) {
        res.status(422).json({
          error: `Document file failed structural validation: ${validation.errors.join("; ")}`,
          validation,
        });
        return;
      }

      if (req.query.raw === "1") {
        const exactMime = FORMAT_MIME_MAP[meta.format] || meta.mimeType;
        res.status(200);
        res.setHeader("Content-Type", exactMime);
        res.setHeader("Content-Disposition", "inline");
        res.setHeader("Content-Length", String(buffer.length));
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.end(buffer);
        return;
      }

      // Always parse content directly from the ACTUAL stored binary file
      const extracted = await extractDocumentContent(buffer, meta.format);
      const parsedSlideCount = extracted.slides?.length || 0;
      const deckSpecMatchesActualFile =
        meta.deckSpec && parsedSlideCount > 0 && meta.deckSpec.slides.length === parsedSlideCount;

      res.json({
        document: serializeDocForClient(meta),
        previewKind:
          meta.format === "pdf"
            ? "pdf"
            : meta.format === "pptx" || meta.format === "odp"
              ? "slides"
              : meta.format === "xlsx" || meta.format === "csv" || meta.format === "ods"
                ? "sheet"
                : meta.format === "html" || meta.format === "docx"
                  ? "html"
                  : "text",
        rawPdfUrl: meta.format === "pdf" ? `/api/documents/files/${meta.id}/preview?raw=1` : undefined,
        text: extracted.text.slice(0, 60000),
        html: extracted.html ? sanitizeRichHtml(extracted.html) : undefined,
        pageCount: extracted.pageCount || validation.metrics.pageCount,
        deckSpec: deckSpecMatchesActualFile ? meta.deckSpec : undefined,
        slides: extracted.slides || (deckSpecMatchesActualFile ? meta.deckSpec?.slides : undefined),
        sheets: extracted.sheets && extracted.sheets.length > 0 ? extracted.sheets : meta.sheetPreview?.sheets,
        validation: {
          valid: validation.valid,
          signature: validation.signature,
          sizeBytes: validation.sizeBytes,
          sha256: validation.sha256,
          checks: validation.checks,
          metrics: validation.metrics,
        },
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to generate preview.",
      });
    }
  });

  // 6. RENAME / MOVE / DELETE VAULT DOCUMENT
  router.patch("/files/:id", (req, res) => {
    try {
      const id = String(req.params.id || "");
      const updated = updateVaultDocumentMeta(id, {
        name: typeof req.body?.name === "string" ? req.body.name : undefined,
        folderId: typeof req.body?.folderId === "string" ? req.body.folderId : undefined,
        summary: typeof req.body?.summary === "string" ? req.body.summary : undefined,
      });
      if (!updated) {
        res.status(404).json({ error: "Document not found." });
        return;
      }
      res.json({ document: serializeDocForClient(updated) });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to update document.",
      });
    }
  });

  router.delete("/files/:id", (req, res) => {
    try {
      const deleted = deleteVaultDocument(String(req.params.id || ""));
      if (!deleted) {
        res.status(404).json({ error: "Document not found." });
        return;
      }
      res.json({ deleted: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to delete document.",
      });
    }
  });

  // 7. AI DOCUMENT / PRESENTATION / SPREADSHEET CREATOR
  router.post("/create", docUpload.single("sourceFile"), async (req, res) => {
    try {
      const body = req.body ?? {};
      const prompt = String(body.prompt || "").trim();
      const requestedFormat = String(body.format || "auto").toLowerCase();
      const style = String(body.style || "Professional").trim();
      const folderId = String(body.folderId || "folder_general");
      const sourceType =
        body.templateId && String(body.templateId).trim() ? "template" : "generated";

      let sourceContext = String(body.sourceContext || "").trim();
      if (req.file) {
        const buf = fs.readFileSync(req.file.path);
        const srcFmt = detectFormatFromFilename(req.file.originalname, req.file.mimetype);
        const ext = await extractDocumentContent(buf, srcFmt);
        sourceContext = `${sourceContext}\n\n[Source file: ${req.file.originalname}]\n${ext.text.slice(0, 45000)}`.trim();
      } else if (body.sourceDocId && isValidVaultId(String(body.sourceDocId))) {
        const refMeta = getVaultDocument(String(body.sourceDocId));
        if (refMeta) {
          const buf = fs.readFileSync(resolveVaultFilePath(refMeta.storedFileName));
          const ext = await extractDocumentContent(buf, refMeta.format);
          sourceContext = `${sourceContext}\n\n[Source document: ${refMeta.name}]\n${ext.text.slice(0, 45000)}`.trim();
        }
      }

      if (!prompt && !sourceContext) {
        res.status(400).json({ error: "Enter a natural language prompt or attach a source document." });
        return;
      }

      const targetFormat: SupportedDocFormat =
        requestedFormat !== "auto" && SUPPORTED_FORMATS.has(requestedFormat as SupportedDocFormat)
          ? (requestedFormat as SupportedDocFormat)
          : detectFormatFromPrompt(prompt);

      const author = String(body.author || "Metis Document Studio").trim();
      const includeCoverPage = String(body.includeCoverPage) !== "false";
      const includeToc = String(body.includeToc) === "true";
      const watermark = String(body.watermark || "").trim();
      const headerText = String(body.headerText || "").trim();
      const footerText = String(body.footerText || "").trim();

      // A. PRESENTATION CREATION (PPTX / ODP)
      if (targetFormat === "pptx" || targetFormat === "odp") {
        const slideCount = Math.max(4, Math.min(24, Number(body.slideCount) || 10));
        const audience = String(body.audience || "General & Professional Audience").trim();
        const depth = String(body.contentDepth || "Detailed").trim();
        const colorScheme = String(body.colorScheme || "Royal Blue").trim();

        const deckPrompt = [
          `Design a complete, visually structured ${slideCount}-slide presentation.`,
          `User Request: ${prompt || "Create a presentation summarizing the source material."}`,
          `Style: ${style}`,
          `Target Audience: ${audience}`,
          `Content Depth: ${depth}`,
          sourceContext ? `\nReference Material:\n${sourceContext.slice(0, 28000)}` : "",
          `\nRequirements:`,
          `- CRITICAL: You MUST generate EXACTLY ${slideCount} slides inside the "slides" array (slideNumber 1 through ${slideCount}). Never return fewer than ${slideCount} slides.`,
          `- Slide 1 MUST use layout "title". Slide ${slideCount} (the final slide) MUST use layout "conclusion".`,
          `- Vary intermediate slide layouts thoughtfully across "bullets", "two_column", "table" (include real comparison data), "chart" (include realistic numeric labels & values), and "diagram" (3-5 crisp process/architecture steps).`,
          `- Every slide MUST include practical speakerNotes.`,
        ].join("\n");

        const aiDeck = await runDocJsonAi<PresentationDeckSpec & { summary?: string }>(
          deckPrompt,
          PRESENTATION_DECK_SCHEMA
        );

        const deckSpec: PresentationDeckSpec = {
          title: aiDeck.title || "Metis Presentation",
          subtitle: aiDeck.subtitle || `${style} Deck · ${audience}`,
          topic: prompt.slice(0, 200),
          audience,
          style,
          colorScheme,
          slides: (aiDeck.slides || []).map((s, idx) => ({
            ...s,
            slideNumber: idx + 1,
          })),
        };

        const buffer =
          targetFormat === "odp"
            ? await buildOdpFromDeckSpec(deckSpec)
            : await buildPptxFromDeckSpec(deckSpec);

        const { meta, validation } = await saveValidatedBufferToVault({
          buffer,
          name: body.fileName ? String(body.fileName) : deckSpec.title,
          format: targetFormat,
          sourceType,
          folderId,
          summary:
            aiDeck.summary ||
            `${deckSpec.slides.length}-slide ${style} presentation (${colorScheme} theme).`,
          historyNote: `Generated & verified ${deckSpec.slides.length}-slide ${targetFormat.toUpperCase()} (${style})`,
          deckSpec,
        });

        res.json({
          document: serializeDocForClient(meta),
          deckSpec,
          validation,
          message: `Created & verified ${deckSpec.slides.length}-slide presentation "${meta.name}".`,
        });
        return;
      }

      // B. SPREADSHEET CREATION (XLSX / CSV / ODS)
      if (targetFormat === "xlsx" || targetFormat === "csv" || targetFormat === "ods") {
        const sheetPrompt = [
          `Create a structured, realistic, practical workbook for this request:`,
          `User Request: ${prompt}`,
          `Style: ${style}`,
          sourceContext ? `\nSource Data:\n${sourceContext.slice(0, 28000)}` : "",
          `\nRequirements:`,
          `- Include 1 to 3 well-organized sheets with clear column headers and 8–20 realistic rows of data.`,
          `- Use numeric strings for numbers (e.g., "1250.50") so calculations work cleanly.`,
          `- Include real Excel formulas in the "formulas" array (e.g., SUM, AVERAGE, COUNT, MAX, MIN) referencing exact cell coordinates like "C2:C15" placed cleanly in a Total/Summary row below the data (e.g. cell "C17", labelCell "B17", label "Total").`,
        ].join("\n");

        const aiWb = await runDocJsonAi<SpreadsheetWorkbookSpec>(
          sheetPrompt,
          SPREADSHEET_SCHEMA
        );

        const workbookSpec: SpreadsheetWorkbookSpec = {
          title: aiWb.title || "Metis Spreadsheet",
          description: aiWb.description || "AI-generated spreadsheet workbook",
          sheets: (aiWb.sheets || []).map((sh) => ({
            ...sh,
            rows: coerceSpreadsheetRows(sh.rows || []),
          })),
        };

        let buffer: Buffer;
        let sheetPreview: { sheets: Array<{ name: string; rows: string[][] }> };

        if (targetFormat === "csv") {
          const first = workbookSpec.sheets[0] || { name: "Sheet1", headers: [], rows: [] };
          const csvRows = [first.headers, ...first.rows.map((r) => r.map((c) => String(c ?? "")))];
          buffer = Buffer.from("\uFEFF" + Papa.unparse(csvRows, { newline: "\r\n" }), "utf8");
          sheetPreview = { sheets: [{ name: first.name, rows: csvRows }] };
        } else if (targetFormat === "ods") {
          const odsSheets = workbookSpec.sheets.map((sh) => ({
            name: sh.name,
            rows: [sh.headers, ...sh.rows.map((r) => r.map((c) => String(c ?? "")))],
          }));
          buffer = await buildOdsFromSheets(odsSheets);
          sheetPreview = { sheets: odsSheets };
        } else {
          const built = await buildXlsxFromWorkbookSpec(workbookSpec);
          buffer = built.buffer;
          sheetPreview = built.sheetPreview;
        }

        const { meta, validation } = await saveValidatedBufferToVault({
          buffer,
          name: body.fileName ? String(body.fileName) : workbookSpec.title,
          format: targetFormat,
          sourceType,
          folderId,
          summary: workbookSpec.description || `Workbook with ${workbookSpec.sheets.length} sheet(s).`,
          historyNote: `Generated & verified ${targetFormat.toUpperCase()} workbook (${workbookSpec.sheets.length} sheets)`,
          sheetPreview,
        });

        res.json({
          document: serializeDocForClient(meta),
          sheets: sheetPreview.sheets,
          validation,
          message: `Created & verified ${targetFormat.toUpperCase()} spreadsheet "${meta.name}".`,
        });
        return;
      }

      // C. STRUCTURED DOCUMENTS (PDF, DOCX, TXT, MD, HTML, RTF, JSON, XML, ODT)
      const targetLength = String(body.targetLength || "standard").trim();
      const sectionGuidance =
        targetLength === "comprehensive"
          ? "Generate a comprehensive, deeply detailed multi-chapter document with 8 to 12 rich sections, multiple paragraphs per section, structured comparison tables, process diagrams, and key callouts."
          : targetLength === "concise"
            ? "Generate a crisp, executive 3 to 5 section document focused on high-signal takeaways."
            : "Generate a well-developed, publication-grade 5 to 8 section document with clear headings, thorough paragraphs, relevant tables, bullets, and process diagrams where helpful.";

      const docPrompt = [
        `Create a complete, publication-ready ${targetFormat.toUpperCase()} document.`,
        `User Request: ${prompt}`,
        `Document Style: ${style}`,
        sectionGuidance,
        sourceContext ? `\nReference Material:\n${sourceContext.slice(0, 32000)}` : "",
        `\nInclude real, substantive content with zero placeholder brackets like [Insert X] unless the user specifically requested a blank fillable template.`,
      ].join("\n");

      const aiSpec = await runDocJsonAi<StructuredDocumentSpec>(
        docPrompt,
        STRUCTURED_DOC_SCHEMA
      );

      const fullSpec: StructuredDocumentSpec = {
        ...aiSpec,
        author,
        style,
        date: new Date().toLocaleDateString("en-US", {
          year: "numeric",
          month: "long",
          day: "numeric",
        }),
        includeCoverPage,
        includeToc: includeToc || (aiSpec.sections?.length || 0) >= 6,
        headerText: headerText || aiSpec.title,
        footerText: footerText || "Metis Document Studio",
        includePageNumbers: true,
        watermark: watermark || undefined,
      };

      const { buffer, sheetPreview } = await renderStructuredSpecToFormat(
        fullSpec,
        targetFormat
      );

      const { meta, validation } = await saveValidatedBufferToVault({
        buffer,
        name: body.fileName ? String(body.fileName) : fullSpec.title,
        format: targetFormat,
        sourceType,
        folderId,
        summary: fullSpec.summary || `${style} ${targetFormat.toUpperCase()} document`,
        historyNote: `Generated & verified ${targetFormat.toUpperCase()} (${style})`,
        sheetPreview,
      });

      res.json({
        document: serializeDocForClient(meta),
        spec: fullSpec,
        validation,
        message: `Created & verified ${targetFormat.toUpperCase()} document "${meta.name}".`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Document generation failed.",
      });
    } finally {
      cleanupFiles(req.file);
    }
  });

  // 8. PRESENTATION SLIDE-LEVEL NATURAL LANGUAGE EDITOR & DECK EXPORT
  router.post("/presentation/edit-slide", async (req, res) => {
    try {
      const { docId, slideNumber, instruction, action, targetFormat } = req.body ?? {};
      if (!docId || !isValidVaultId(String(docId))) {
        res.status(400).json({ error: "Valid presentation docId is required." });
        return;
      }
      const meta = getVaultDocument(String(docId));
      if (!meta || !meta.deckSpec) {
        res.status(404).json({
          error: "Editable slide structure not found for this file. Generate or import a deck first.",
        });
        return;
      }

      const deck: PresentationDeckSpec = JSON.parse(JSON.stringify(meta.deckSpec));
      const idx = Math.max(0, Math.min(deck.slides.length - 1, (Number(slideNumber) || 1) - 1));
      let changeSummary = "";

      if (action === "delete" && deck.slides.length > 2) {
        const removed = deck.slides.splice(idx, 1)[0];
        deck.slides.forEach((s, i) => (s.slideNumber = i + 1));
        changeSummary = `Removed slide ${idx + 1} ("${removed.title}").`;
      } else if (action === "move-up" && idx > 0) {
        const [item] = deck.slides.splice(idx, 1);
        deck.slides.splice(idx - 1, 0, item);
        deck.slides.forEach((s, i) => (s.slideNumber = i + 1));
        changeSummary = `Moved "${item.title}" to slide ${idx}.`;
      } else if (action === "move-down" && idx < deck.slides.length - 1) {
        const [item] = deck.slides.splice(idx, 1);
        deck.slides.splice(idx + 1, 0, item);
        deck.slides.forEach((s, i) => (s.slideNumber = i + 1));
        changeSummary = `Moved "${item.title}" to slide ${idx + 2}.`;
      } else if (action === "export-pdf") {
        const pdfSpec: StructuredDocumentSpec = {
          title: deck.title,
          subtitle: deck.subtitle,
          style: deck.style,
          includeCoverPage: true,
          includePageNumbers: true,
          sections: deck.slides.map((s) => ({
            heading: `Slide ${s.slideNumber}: ${s.title}`,
            level: 1,
            paragraphs: s.subtitle ? [s.subtitle] : [],
            bullets: [...(s.bullets || []), ...(s.leftColumn || []), ...(s.rightColumn || [])],
            diagramSteps: s.diagramSteps,
            table: s.table,
            callout: s.speakerNotes ? `Speaker Notes: ${s.speakerNotes}` : undefined,
          })),
        };
        const { buffer } = await renderStructuredSpecToFormat(pdfSpec, "pdf");
        const { meta: pdfMeta } = await saveValidatedBufferToVault({
          buffer,
          name: `${deck.title} (Slides PDF)`,
          format: "pdf",
          sourceType: "converted",
          folderId: meta.folderId,
          summary: `PDF handout exported from ${deck.slides.length}-slide presentation "${deck.title}".`,
          historyNote: `Exported & verified presentation PDF`,
        });
        res.json({
          document: serializeDocForClient(pdfMeta),
          deckSpec: deck,
          changeSummary: `Exported ${deck.slides.length}-slide presentation to PDF.`,
        });
        return;
      } else {
        const inst = String(instruction || "").trim();
        if (!inst) {
          res.status(400).json({ error: "Enter a slide edit instruction." });
          return;
        }
        const targetSlide = deck.slides[idx];
        const editPrompt = [
          `Edit slide ${idx + 1} of presentation "${deck.title}" according to the user's instruction.`,
          `Current slide JSON: ${JSON.stringify(targetSlide)}`,
          `User Instruction: ${inst}`,
          action === "add-slide"
            ? `Actually create a BRAND NEW slide to insert after slide ${idx + 1} based on this instruction.`
            : `Rewrite and upgrade this slide. If the user asks for a diagram, use layout "diagram" with 3–5 diagramSteps. If they ask for a chart, use layout "chart" with numeric labels & values. If they ask for a table, use layout "table".`,
        ].join("\n");

        const updatedSlide = await runDocJsonAi<PresentationSlideSpec>(editPrompt, {
          type: Type.OBJECT,
          properties: {
            slideNumber: { type: Type.INTEGER },
            title: { type: Type.STRING },
            subtitle: { type: Type.STRING },
            layout: { type: Type.STRING },
            bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
            leftColumn: { type: Type.ARRAY, items: { type: Type.STRING } },
            rightColumn: { type: Type.ARRAY, items: { type: Type.STRING } },
            diagramSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
            table: {
              type: Type.OBJECT,
              properties: {
                caption: { type: Type.STRING },
                headers: { type: Type.ARRAY, items: { type: Type.STRING } },
                rows: {
                  type: Type.ARRAY,
                  items: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
              },
            },
            chart: {
              type: Type.OBJECT,
              properties: {
                type: { type: Type.STRING },
                title: { type: Type.STRING },
                seriesName: { type: Type.STRING },
                labels: { type: Type.ARRAY, items: { type: Type.STRING } },
                values: { type: Type.ARRAY, items: { type: Type.NUMBER } },
              },
            },
            speakerNotes: { type: Type.STRING },
          },
          required: ["title", "layout", "speakerNotes"],
        });

        if (action === "add-slide") {
          deck.slides.splice(idx + 1, 0, {
            ...updatedSlide,
            slideNumber: idx + 2,
          });
          deck.slides.forEach((s, i) => (s.slideNumber = i + 1));
          changeSummary = `Added new slide ${idx + 2}: "${updatedSlide.title}".`;
        } else {
          deck.slides[idx] = {
            ...updatedSlide,
            slideNumber: idx + 1,
          };
          changeSummary = `Updated slide ${idx + 1} ("${updatedSlide.title}") — ${inst.slice(0, 90)}.`;
        }
      }

      const outFmt: SupportedDocFormat = targetFormat === "odp" ? "odp" : meta.format === "odp" ? "odp" : "pptx";
      const buffer =
        outFmt === "odp"
          ? await buildOdpFromDeckSpec(deck)
          : await buildPptxFromDeckSpec(deck);

      const { meta: saved } = await saveValidatedBufferToVault({
        buffer,
        name: meta.name,
        format: outFmt,
        sourceType: "edited",
        folderId: meta.folderId,
        summary: `${deck.slides.length}-slide presentation · ${changeSummary}`,
        historyNote: changeSummary,
        existingId: meta.id,
        deckSpec: deck,
      });

      res.json({
        document: serializeDocForClient(saved),
        deckSpec: deck,
        changeSummary,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Slide edit failed.",
      });
    }
  });

  // 9. AI AUTOMATIC DOCUMENT EDITOR (Mode A)
  router.post("/edit", docUpload.single("file"), async (req, res) => {
    try {
      const instruction = String(req.body?.instruction || "").trim();
      if (!instruction) {
        res.status(400).json({ error: "Enter editing instructions for Metis AI." });
        return;
      }

      let sourceBuf: Buffer;
      let sourceName: string;
      let sourceFmt: SupportedDocFormat;
      let existingFolder = "folder_general";

      if (req.file) {
        sourceBuf = fs.readFileSync(req.file.path);
        sourceName = req.file.originalname;
        sourceFmt = detectFormatFromFilename(req.file.originalname, req.file.mimetype);
      } else if (req.body?.docId && isValidVaultId(String(req.body.docId))) {
        const meta = getVaultDocument(String(req.body.docId));
        if (!meta) {
          res.status(404).json({ error: "Selected document not found." });
          return;
        }
        sourceBuf = fs.readFileSync(resolveVaultFilePath(meta.storedFileName));
        sourceName = meta.name;
        sourceFmt = meta.format;
        existingFolder = meta.folderId;
      } else {
        res.status(400).json({ error: "Upload a document or choose one from My Documents." });
        return;
      }

      const requestedOut = String(req.body?.outputFormat || "same").toLowerCase();
      const targetFormat: SupportedDocFormat =
        requestedOut !== "same" && SUPPORTED_FORMATS.has(requestedOut as SupportedDocFormat)
          ? (requestedOut as SupportedDocFormat)
          : sourceFmt;

      const extracted = await extractDocumentContent(sourceBuf, sourceFmt);
      const baseStem = path.parse(sourceName).name;

      if (targetFormat === "xlsx" || targetFormat === "csv" || targetFormat === "ods") {
        const editedWb = await runDocJsonAi<SpreadsheetWorkbookSpec>(
          [
            `Modify this spreadsheet according to the user's editing instruction.`,
            `Original Filename: ${sourceName}`,
            `Instruction: ${instruction}`,
            `\nCurrent Content:\n${extracted.text.slice(0, 32000)}`,
          ].join("\n"),
          SPREADSHEET_SCHEMA
        );
        const cleanWb: SpreadsheetWorkbookSpec = {
          title: editedWb.title || baseStem,
          description: editedWb.description || `Edited per: ${instruction.slice(0, 120)}`,
          sheets: (editedWb.sheets || []).map((sh) => ({
            ...sh,
            rows: coerceSpreadsheetRows(sh.rows || []),
          })),
        };
        const built = await buildXlsxFromWorkbookSpec(cleanWb);
        const outBuf =
          targetFormat === "csv"
            ? Buffer.from(
                "\uFEFF" +
                  Papa.unparse(
                    [
                      cleanWb.sheets[0]?.headers || [],
                      ...(cleanWb.sheets[0]?.rows || []).map((r) => r.map((c) => String(c ?? ""))),
                    ],
                    { newline: "\r\n" }
                  ),
                "utf8"
              )
            : targetFormat === "ods"
              ? await buildOdsFromSheets(built.sheetPreview.sheets)
              : built.buffer;

        const { meta: saved } = await saveValidatedBufferToVault({
          buffer: outBuf,
          name: `${baseStem} (Edited)`,
          format: targetFormat,
          sourceType: "edited",
          folderId: existingFolder,
          summary: cleanWb.description || `Edited workbook (${instruction.slice(0, 120)})`,
          historyNote: `AI Edit: ${instruction.slice(0, 140)}`,
          sheetPreview: built.sheetPreview,
        });

        res.json({
          document: serializeDocForClient(saved),
          changeSummary: `Applied AI spreadsheet edits: ${instruction}`,
          editedHtml: `<p>${cleanWb.description}</p>`,
        });
        return;
      }

      const aiEdited = await runDocJsonAi<
        StructuredDocumentSpec & { changeSummary?: string }
      >(
        [
          `You are editing an existing document ("${sourceName}").`,
          `User Editing Instruction: ${instruction}`,
          `\nOriginal Extracted Document Content:\n${extracted.text.slice(0, 38000)}`,
          `\nReturn the complete revised document structured with headings, paragraphs, bullets, tables, and a concise changeSummary explaining what was improved.`,
        ].join("\n"),
        {
          ...STRUCTURED_DOC_SCHEMA,
          properties: {
            ...STRUCTURED_DOC_SCHEMA.properties,
            changeSummary: { type: Type.STRING },
          },
          required: ["title", "summary", "sections", "changeSummary"],
        }
      );

      const fullSpec: StructuredDocumentSpec = {
        ...aiEdited,
        includeCoverPage: (aiEdited.sections?.length || 0) >= 4,
        includeToc: /table of contents|\btoc\b/i.test(instruction),
        includePageNumbers: true,
        footerText: "Edited with Metis Document Studio",
      };

      const { buffer, sheetPreview } = await renderStructuredSpecToFormat(
        fullSpec,
        targetFormat
      );
      const { meta: saved } = await saveValidatedBufferToVault({
        buffer,
        name: `${baseStem} (Edited)`,
        format: targetFormat,
        sourceType: "edited",
        folderId: existingFolder,
        summary: aiEdited.changeSummary || fullSpec.summary || "AI-edited document",
        historyNote: `AI Edit: ${instruction.slice(0, 140)}`,
        sheetPreview,
      });

      res.json({
        document: serializeDocForClient(saved),
        changeSummary:
          aiEdited.changeSummary || `Applied requested edits to "${sourceName}".`,
        editedHtml: sanitizeRichHtml(buildHtmlFromSpec(fullSpec)),
        editedMarkdown: buildMarkdownFromSpec(fullSpec),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "AI document editing failed.",
      });
    } finally {
      cleanupFiles(req.file);
    }
  });

  // 10. MANUAL RICH-TEXT DOCUMENT EDITOR SAVE (Mode B)
  router.post("/save-manual", async (req, res) => {
    try {
      const {
        title = "Untitled Document",
        html = "",
        format = "docx",
        fontSize = 11,
        lineSpacing = 1.45,
        marginPt = 52,
        headerText = "",
        footerText = "",
        includePageNumbers = true,
        watermark = "",
        folderId = "folder_general",
      } = req.body ?? {};

      const targetFormat: SupportedDocFormat = SUPPORTED_FORMATS.has(
        String(format).toLowerCase() as SupportedDocFormat
      )
        ? (String(format).toLowerCase() as SupportedDocFormat)
        : "docx";

      const cleanHtml = sanitizeRichHtml(String(html || ""));
      if (!cleanHtml.replace(/<[^>]+>/g, "").trim()) {
        res.status(400).json({ error: "Document content cannot be empty." });
        return;
      }

      const spec = structuredSpecFromRichHtml(String(title), cleanHtml, {
        fontSize: Number(fontSize) || 11,
        lineSpacing: Number(lineSpacing) || 1.45,
        marginPt: Number(marginPt) || 52,
        headerText: String(headerText || "").trim() || undefined,
        footerText: String(footerText || "").trim() || undefined,
        includePageNumbers: Boolean(includePageNumbers),
        watermark: String(watermark || "").trim() || undefined,
      });

      let buffer: Buffer;
      if (targetFormat === "html") {
        buffer = Buffer.from(
          `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><title>${String(title).replace(/</g, "&lt;")}</title><style>body{font-family:system-ui,sans-serif;max-width:820px;margin:40px auto;padding:0 24px;line-height:${Number(lineSpacing) || 1.5};font-size:${Number(fontSize) || 11}pt;color:#0f172a}</style></head><body>${cleanHtml}</body></html>`,
          "utf8"
        );
      } else {
        const rendered = await renderStructuredSpecToFormat(spec, targetFormat);
        buffer = rendered.buffer;
      }

      const { meta: saved } = await saveValidatedBufferToVault({
        buffer,
        name: String(title),
        format: targetFormat,
        sourceType: "edited",
        folderId: String(folderId),
        summary: `Saved from Metis Manual Rich-Text Editor (${targetFormat.toUpperCase()}).`,
        historyNote: `Manual editor export (${targetFormat.toUpperCase()})`,
      });

      res.json({
        document: serializeDocForClient(saved),
        message: `Saved "${saved.name}" cleanly.`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to save edited document.",
      });
    }
  });

  // 11. REAL PDF TOOLKIT OPERATIONS
  router.post("/pdf-ops", docUpload.array("files", 12), async (req, res) => {
    try {
      const files = (req.files as Express.Multer.File[]) || [];
      const operation = String(req.body?.operation || "").trim() as Parameters<
        typeof runPdfToolkitOp
      >[0]["operation"];

      const pdfBuffers: Buffer[] = [];
      const imageFiles: Array<{ buffer: Buffer; mimeType: string; name: string }> = [];

      for (const f of files) {
        const buf = fs.readFileSync(f.path);
        const lower = (f.mimetype + " " + f.originalname).toLowerCase();
        if (lower.includes("png") || lower.includes("jpg") || lower.includes("jpeg")) {
          imageFiles.push({ buffer: buf, mimeType: f.mimetype || "image/png", name: f.originalname });
        } else {
          pdfBuffers.push(buf);
        }
      }

      // Also allow referencing an existing vault PDF by docId
      if (req.body?.docId && isValidVaultId(String(req.body.docId))) {
        const meta = getVaultDocument(String(req.body.docId));
        if (meta && meta.format === "pdf") {
          pdfBuffers.unshift(fs.readFileSync(resolveVaultFilePath(meta.storedFileName)));
        }
      }

      const result = await runPdfToolkitOp({
        operation,
        pdfBuffers,
        imageFiles,
        pageRange: String(req.body?.pageRange || ""),
        pageOrder: String(req.body?.pageOrder || ""),
        deletePages: String(req.body?.deletePages || ""),
        rotateDegrees: Number(req.body?.rotateDegrees) || 90,
        watermarkText: String(req.body?.watermarkText || ""),
        headerText: String(req.body?.headerText || ""),
        footerText: String(req.body?.footerText || ""),
        addPageNumbers: String(req.body?.addPageNumbers) !== "false",
        targetPage: Number(req.body?.targetPage) || 1,
      });

      const outName =
        String(req.body?.outputName || "").trim() || `Metis PDF (${operation})`;
      const { meta: saved } = await saveValidatedBufferToVault({
        buffer: result.buffer,
        name: outName,
        format: "pdf",
        sourceType: "edited",
        folderId: String(req.body?.folderId || "folder_general"),
        summary: result.summary,
        historyNote: `PDF Toolkit: ${result.summary}`,
      });

      res.json({
        document: serializeDocForClient(saved),
        summary: result.summary,
        pageCount: result.pageCount,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "PDF toolkit operation failed.",
      });
    } finally {
      cleanupFiles(req.files as Express.Multer.File[]);
    }
  });

  // 12. DOCUMENT CONVERSION ENGINE
  router.post("/convert", docUpload.array("files", 10), async (req, res) => {
    try {
      const files = (req.files as Express.Multer.File[]) || [];
      const targetFormat = String(req.body?.targetFormat || "pdf").toLowerCase() as SupportedDocFormat;
      if (!SUPPORTED_FORMATS.has(targetFormat)) {
        res.status(400).json({ error: `Unsupported target format "${targetFormat}".` });
        return;
      }

      let sourceBuffers: Array<{ buffer: Buffer; name: string; mimeType: string }> = [];
      if (files.length > 0) {
        sourceBuffers = files.map((f) => ({
          buffer: fs.readFileSync(f.path),
          name: f.originalname,
          mimeType: f.mimetype || "",
        }));
      } else if (req.body?.docId && isValidVaultId(String(req.body.docId))) {
        const meta = getVaultDocument(String(req.body.docId));
        if (!meta) {
          res.status(404).json({ error: "Document not found in vault." });
          return;
        }
        sourceBuffers = [
          {
            buffer: fs.readFileSync(resolveVaultFilePath(meta.storedFileName)),
            name: meta.name,
            mimeType: meta.mimeType,
          },
        ];
      } else {
        res.status(400).json({ error: "Upload a file or select one from My Documents to convert." });
        return;
      }

      // Special fast path: Images -> PDF
      const allImages = sourceBuffers.every(
        (s) =>
          s.mimeType.startsWith("image/") ||
          /\.(png|jpe?g|webp)$/i.test(s.name)
      );
      if (allImages && targetFormat === "pdf") {
        const validImg = sourceBuffers.filter(
          (s) => s.mimeType.includes("png") || s.mimeType.includes("jpeg") || s.mimeType.includes("jpg") || /\.(png|jpe?g)$/i.test(s.name)
        );
        if (validImg.length === 0) {
          res.status(400).json({
            error: "Images-to-PDF currently supports PNG and JPEG files. Please convert WEBP images to PNG/JPG first.",
          });
          return;
        }
        const pdfRes = await runPdfToolkitOp({
          operation: "images-to-pdf",
          pdfBuffers: [],
          imageFiles: validImg,
        });
        const stem = path.parse(validImg[0].name).name;
        const { meta: saved } = await saveValidatedBufferToVault({
          buffer: pdfRes.buffer,
          name: validImg.length > 1 ? `${stem} + ${validImg.length - 1} Images` : stem,
          format: "pdf",
          sourceType: "converted",
          summary: pdfRes.summary,
          historyNote: `Converted ${validImg.length} image(s) to PDF`,
        });
        res.json({
          document: serializeDocForClient(saved),
          formattingNotice: "Each image was embedded cleanly at full aspect ratio on A4 PDF pages.",
        });
        return;
      }

      const primary = sourceBuffers[0];
      const sourceFormat = detectFormatFromFilename(primary.name, primary.mimeType);
      const baseStem = path.parse(primary.name).name;
      const extracted = await extractDocumentContent(primary.buffer, sourceFormat);

      let formattingNotice = `Converted ${sourceFormat.toUpperCase()} to ${targetFormat.toUpperCase()} preserving document text and structure.`;

      if (sourceFormat === "pdf" && targetFormat === "docx") {
        formattingNotice =
          "Extracted selectable text and section structure from the PDF into an editable Word (.docx) document. Complex multi-column layouts or embedded vector graphics in scanned PDFs may require light visual touch-ups in Word.";
      } else if (sourceFormat === "pptx" && targetFormat === "pdf") {
        formattingNotice =
          "Converted PowerPoint slide titles, content, and speaker notes into a clean printable PDF handout.";
      }

      // Direct spreadsheet conversions preserve exact tabular rows
      if (
        (sourceFormat === "csv" || sourceFormat === "xlsx" || sourceFormat === "ods") &&
        (targetFormat === "xlsx" || targetFormat === "csv" || targetFormat === "ods" || targetFormat === "json")
      ) {
        const sheets = extracted.sheets || [{ name: "Sheet1", rows: [] }];
        let outBuffer: Buffer;
        if (targetFormat === "xlsx") {
          const wbSpec: SpreadsheetWorkbookSpec = {
            title: baseStem,
            sheets: sheets.map((sh) => ({
              name: sh.name,
              headers: sh.rows[0] || ["Column 1"],
              rows: coerceSpreadsheetRows(sh.rows.slice(1)),
            })),
          };
          const built = await buildXlsxFromWorkbookSpec(wbSpec);
          outBuffer = built.buffer;
        } else if (targetFormat === "csv") {
          outBuffer = Buffer.from("\uFEFF" + Papa.unparse(sheets[0]?.rows || [], { newline: "\r\n" }), "utf8");
        } else if (targetFormat === "ods") {
          outBuffer = await buildOdsFromSheets(sheets);
        } else {
          const headers = sheets[0]?.rows[0] || [];
          const objects = (sheets[0]?.rows.slice(1) || []).map((r) => {
            const o: Record<string, string> = {};
            headers.forEach((h, i) => (o[h || `col_${i + 1}`] = r[i] ?? ""));
            return o;
          });
          outBuffer = Buffer.from(JSON.stringify(objects, null, 2), "utf8");
        }

        const { meta: saved } = await saveValidatedBufferToVault({
          buffer: outBuffer,
          name: baseStem,
          format: targetFormat,
          sourceType: "converted",
          summary: `Converted from ${primary.name} (${sourceFormat.toUpperCase()} -> ${targetFormat.toUpperCase()}).`,
          historyNote: `Converted ${sourceFormat.toUpperCase()} -> ${targetFormat.toUpperCase()}`,
          sheetPreview: { sheets },
        });
        res.json({ document: serializeDocForClient(saved), formattingNotice });
        return;
      }

      // Converting document -> PPTX/ODP uses Gemini to organize clean slides!
      if (targetFormat === "pptx" || targetFormat === "odp") {
        const aiDeck = await runDocJsonAi<PresentationDeckSpec & { summary?: string }>(
          [
            `Transform this ${sourceFormat.toUpperCase()} document ("${primary.name}") into a clear, engaging presentation deck.`,
            `Document Content:\n${extracted.text.slice(0, 32000)}`,
            `Organize into 6 to 12 well-paced slides with title slide, key findings, tables/diagrams where relevant, conclusion slide, and speaker notes.`,
          ].join("\n"),
          PRESENTATION_DECK_SCHEMA
        );
        const deckSpec: PresentationDeckSpec = {
          title: aiDeck.title || baseStem,
          subtitle: aiDeck.subtitle || `Converted from ${primary.name}`,
          style: "Professional",
          colorScheme: "Royal Blue",
          slides: (aiDeck.slides || []).map((s, idx) => ({ ...s, slideNumber: idx + 1 })),
        };
        const outBuf =
          targetFormat === "odp"
            ? await buildOdpFromDeckSpec(deckSpec)
            : await buildPptxFromDeckSpec(deckSpec);
        const { meta: saved } = await saveValidatedBufferToVault({
          buffer: outBuf,
          name: baseStem,
          format: targetFormat,
          sourceType: "converted",
          summary: `Converted "${primary.name}" into a ${deckSpec.slides.length}-slide presentation.`,
          historyNote: `Converted ${sourceFormat.toUpperCase()} -> ${targetFormat.toUpperCase()}`,
          deckSpec,
        });
        res.json({
          document: serializeDocForClient(saved),
          formattingNotice: `Organized "${primary.name}" into ${deckSpec.slides.length} structured presentation slides with speaker notes.`,
        });
        return;
      }

      // General format conversion via structured document representation
      const spec =
        sourceFormat === "html" && extracted.html
          ? structuredSpecFromRichHtml(baseStem, extracted.html)
          : structuredSpecFromPlainText(baseStem, extracted.text, extracted.tables);

      const { buffer, sheetPreview } = await renderStructuredSpecToFormat(
        spec,
        targetFormat
      );

      const { meta: saved } = await saveValidatedBufferToVault({
        buffer,
        name: baseStem,
        format: targetFormat,
        sourceType: "converted",
        summary: `Converted "${primary.name}" from ${sourceFormat.toUpperCase()} to ${targetFormat.toUpperCase()}.`,
        historyNote: `Converted ${sourceFormat.toUpperCase()} -> ${targetFormat.toUpperCase()}`,
        sheetPreview,
      });

      res.json({
        document: serializeDocForClient(saved),
        formattingNotice,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "File conversion failed.",
      });
    } finally {
      cleanupFiles(req.files as Express.Multer.File[]);
    }
  });

  // 13. AI DOCUMENT ANALYZER (Long Docs, Comparison, Tables, Condense-to-File, Follow-Up Q&A)
  router.post("/analyze", docUpload.array("files", 4), async (req, res) => {
    try {
      const files = (req.files as Express.Multer.File[]) || [];
      const mode = String(req.body?.mode || "summarize").trim();
      const question = String(req.body?.question || "").trim();
      const rawHistory = String(req.body?.history || "[]");
      const docIdsRaw = String(req.body?.docIds || "[]");
      const outputFormat = String(req.body?.outputFormat || "pdf").toLowerCase() as SupportedDocFormat;
      const targetPages = Math.max(1, Math.min(20, Number(req.body?.targetPages) || 5));

      let docIds: string[] = [];
      try {
        const parsed = JSON.parse(docIdsRaw);
        if (Array.isArray(parsed)) docIds = parsed.map(String);
      } catch {
        // Ignore
      }

      const docs: Array<{ name: string; format: SupportedDocFormat; text: string; pageCount?: number }> = [];

      for (const f of files) {
        const buf = fs.readFileSync(f.path);
        const fmt = detectFormatFromFilename(f.originalname, f.mimetype);
        const ext = await extractDocumentContent(buf, fmt);
        docs.push({ name: f.originalname, format: fmt, text: ext.text, pageCount: ext.pageCount });
      }
      for (const id of docIds) {
        if (!isValidVaultId(id)) continue;
        const meta = getVaultDocument(id);
        if (!meta) continue;
        const buf = fs.readFileSync(resolveVaultFilePath(meta.storedFileName));
        const ext = await extractDocumentContent(buf, meta.format);
        docs.push({ name: meta.name, format: meta.format, text: ext.text, pageCount: ext.pageCount });
      }

      if (docs.length === 0) {
        res.status(400).json({ error: "Upload at least one document or pick one from My Documents." });
        return;
      }

      // Smart condensation for ultra-long documents (e.g., 100-150 page PDFs)
      const docBundle = docs
        .map((d, i) => {
          const maxPerDoc = docs.length > 1 ? 30000 : 80000;
          let snippet = d.text;
          if (snippet.length > maxPerDoc) {
            const head = snippet.slice(0, Math.round(maxPerDoc * 0.55));
            const midStart = Math.round(snippet.length * 0.45);
            const mid = snippet.slice(midStart, midStart + Math.round(maxPerDoc * 0.25));
            const tail = snippet.slice(-Math.round(maxPerDoc * 0.2));
            snippet = `${head}\n\n[... Middle Excerpt ...]\n${mid}\n\n[... Final Excerpt ...]\n${tail}`;
          }
          return `=== DOCUMENT ${i + 1}: ${d.name} (${d.format.toUpperCase()}${d.pageCount ? `, ${d.pageCount} pages` : ""}) ===\n${snippet}`;
        })
        .join("\n\n");

      // Special mode: Condense long document into downloadable N-page summary file!
      if (mode === "condense-file") {
        const aiSummaryDoc = await runDocJsonAi<StructuredDocumentSpec>(
          [
            `Condense the provided document into a crisp, well-structured ~${targetPages}-page executive summary document.`,
            question ? `Additional user focus: ${question}` : "",
            `\nSource Material:\n${docBundle}`,
            `Organize into clear sections with executive summary, key findings, structured tables of important figures/dates, and actionable takeaways.`,
          ].join("\n"),
          STRUCTURED_DOC_SCHEMA
        );
        const fullSpec: StructuredDocumentSpec = {
          ...aiSummaryDoc,
          includeCoverPage: true,
          includeToc: true,
          includePageNumbers: true,
          footerText: `Condensed Summary of ${docs[0].name}`,
        };
        const safeFmt: SupportedDocFormat = SUPPORTED_FORMATS.has(outputFormat)
          ? outputFormat
          : "pdf";
        const { buffer } = await renderStructuredSpecToFormat(fullSpec, safeFmt);
        const { meta: saved } = await saveValidatedBufferToVault({
          buffer,
          name: `${path.parse(docs[0].name).name} (${targetPages}-Page Summary)`,
          format: safeFmt,
          sourceType: "generated",
          folderId: "folder_reports",
          summary: fullSpec.summary || `Condensed summary of ${docs[0].name}`,
          historyNote: `Condensed ${docs[0].name} into ${safeFmt.toUpperCase()} summary`,
        });
        res.json({
          analysis: buildMarkdownFromSpec(fullSpec),
          generatedDocument: serializeDocForClient(saved),
          documentsAnalyzed: docs.map((d) => ({ name: d.name, pageCount: d.pageCount })),
        });
        return;
      }

      let historyText = "";
      try {
        const h = JSON.parse(rawHistory) as Array<{ role: string; content: string }>;
        if (Array.isArray(h) && h.length > 0) {
          historyText =
            "\nPrevious Q&A Context:\n" +
            h
              .slice(-8)
              .map((m) => `${m.role === "user" ? "User" : "Metis"}: ${m.content.slice(0, 1200)}`)
              .join("\n");
        }
      } catch {
        // Ignore
      }

      const modeInstructions: Record<string, string> = {
        summarize:
          "Provide a thorough structured executive summary with Key Highlights, Section-by-Section Breakdown, Important Figures/Dates, and Main Conclusions.",
        "explain-simple":
          "Explain the entire document in clear, jargon-free, simple language that a non-expert can immediately grasp, using intuitive analogies and structured sections.",
        "extract-key-info":
          "Extract all critical facts, dates, deadlines, metrics, named entities, obligations, and action items in a clean structured format.",
        "extract-tables":
          "Extract all structured tables, numeric schedules, and comparative data found in the document as clean Markdown tables with brief explanations.",
        compare:
          "Compare the uploaded documents systematically. Provide: (1) Executive Diff Overview, (2) Side-by-Side Comparison Markdown Table, (3) Specific Additions, Removals, and Revisions, and (4) Material Impact Assessment.",
        qa: `Answer the user's question accurately using ONLY evidence grounded in the uploaded document(s), quoting exact figures or sections where relevant.\nUser Question: ${question}`,
      };

      const analysis = await runDocTextAi(
        [
          modeInstructions[mode] || modeInstructions.summarize,
          question && mode !== "qa" ? `\nSpecific User Focus: ${question}` : "",
          historyText,
          `\nDocuments:\n${docBundle}`,
        ].join("\n")
      );

      res.json({
        analysis,
        documentsAnalyzed: docs.map((d) => ({
          name: d.name,
          format: d.format,
          pageCount: d.pageCount,
          characters: d.text.length,
        })),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Document analysis failed.",
      });
    } finally {
      cleanupFiles(req.files as Express.Multer.File[]);
    }
  });

  // 14. FULL CHAT-TO-DOCUMENT EXPORTER (Zero Truncation, Paginated, All 5 Formats)
  router.post("/export-chat", async (req, res) => {
    try {
      const {
        title = "Metis Conversation",
        format = "pdf",
        messages = [],
        speakerFilter = "both", // both | userOnly | aiOnly
        selectedMessageIds,
        dateStart,
        dateEnd,
        includeTimestamps = true,
        includeCodeBlocks = true,
        includeTables = true,
        includeImages = true,
        includeAttachments = true,
        folderId = "folder_exports",
      } = req.body ?? {};

      const allowedChatFormats = new Set<SupportedDocFormat>([
        "pdf",
        "docx",
        "txt",
        "md",
        "html",
      ]);
      const targetFormat: SupportedDocFormat = allowedChatFormats.has(
        String(format).toLowerCase() as SupportedDocFormat
      )
        ? (String(format).toLowerCase() as SupportedDocFormat)
        : "pdf";

      type IncomingChatMessage = {
        id: string;
        role: "user" | "model" | "assistant";
        text: string;
        createdAt?: number;
        attachments?: Array<{
          name: string;
          mimeType: string;
          data?: string;
          size?: number;
        }>;
      };

      let filtered: IncomingChatMessage[] = Array.isArray(messages) ? messages : [];

      if (Array.isArray(selectedMessageIds) && selectedMessageIds.length > 0) {
        const idSet = new Set(selectedMessageIds.map(String));
        filtered = filtered.filter((m) => idSet.has(String(m.id)));
      }
      if (dateStart) {
        const startMs = new Date(String(dateStart)).getTime();
        if (!Number.isNaN(startMs)) {
          filtered = filtered.filter((m) => (m.createdAt || 0) >= startMs);
        }
      }
      if (dateEnd) {
        const endMs = new Date(String(dateEnd)).getTime() + 86_400_000 - 1;
        if (!Number.isNaN(endMs)) {
          filtered = filtered.filter((m) => (m.createdAt || 0) <= endMs);
        }
      }
      if (speakerFilter === "userOnly") {
        filtered = filtered.filter((m) => m.role === "user");
      } else if (speakerFilter === "aiOnly") {
        filtered = filtered.filter((m) => m.role !== "user");
      }

      if (filtered.length === 0) {
        res.status(400).json({
          error: "No conversation messages matched your selected filters.",
        });
        return;
      }

      const embeddedImages: Array<{ label?: string; bytes: Uint8Array; mimeType: string }> = [];
      const sections: StructuredSection[] = filtered.map((m, idx) => {
        const speakerLabel =
          m.role === "user" ? `Message ${idx + 1} — User` : `Message ${idx + 1} — Metis AI`;
        const tsStr =
          includeTimestamps && m.createdAt
            ? new Date(m.createdAt).toLocaleString("en-US", {
                dateStyle: "medium",
                timeStyle: "short",
              })
            : undefined;

        if (includeImages && Array.isArray(m.attachments)) {
          for (const att of m.attachments) {
            if (
              att.data &&
              (att.mimeType === "image/png" ||
                att.mimeType === "image/jpeg" ||
                att.mimeType === "image/jpg")
            ) {
              try {
                const rawB64 = att.data.replace(/^data:[^;]+;base64,/, "");
                embeddedImages.push({
                  label: `Attachment from Message ${idx + 1}: ${att.name}`,
                  bytes: new Uint8Array(Buffer.from(rawB64, "base64")),
                  mimeType: att.mimeType,
                });
              } catch {
                // Ignore malformed base64
              }
            }
          }
        }

        return parseChatMessageToSection({
          speakerLabel,
          timestampStr: tsStr,
          text: m.text || "(Attachment only)",
          includeCodeBlocks: Boolean(includeCodeBlocks),
          includeTables: Boolean(includeTables),
          attachments: m.attachments,
          includeAttachments: Boolean(includeAttachments),
        });
      });

      const exportDate = new Date().toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });

      const spec: StructuredDocumentSpec = {
        title: String(title || "Metis Conversation Export"),
        subtitle: `Complete Conversation Transcript · ${filtered.length} message(s) exported`,
        author: "Metis Document Studio",
        date: exportDate,
        style: "Conversation Export",
        summary: `Exported ${filtered.length} message(s) on ${exportDate} (${
          speakerFilter === "userOnly"
            ? "User messages only"
            : speakerFilter === "aiOnly"
              ? "Metis AI responses only"
              : "Full User & Metis AI dialogue"
        }).`,
        includeCoverPage: targetFormat === "pdf" || targetFormat === "docx",
        includeToc: false,
        headerText: String(title || "Metis Conversation"),
        footerText: "Exported from Metis AI",
        includePageNumbers: true,
        sections,
      };

      const { buffer } = await renderStructuredSpecToFormat(
        spec,
        targetFormat,
        embeddedImages
      );

      const { meta: saved } = await saveValidatedBufferToVault({
        buffer,
        name: `${String(title || "Metis Conversation")} (Chat Export)`,
        format: targetFormat,
        sourceType: "chat_export",
        folderId: String(folderId),
        summary: `Exported ${filtered.length} conversation message(s) as ${targetFormat.toUpperCase()}.`,
        historyNote: `Chat export (${filtered.length} messages -> ${targetFormat.toUpperCase()})`,
      });

      res.json({
        document: serializeDocForClient(saved),
        exportedMessageCount: filtered.length,
        message: `Exported all ${filtered.length} message(s) to ${saved.name}.`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Conversation export failed.",
      });
    }
  });

  // 15. AI DOCUMENT ASSISTANT (Conversational Tool Orchestrator)
  router.post("/assistant", async (req, res) => {
    try {
      const {
        message = "",
        history = [],
        attachedDocIds = [],
        recentConversation,
      } = req.body ?? {};
      const userMsg = String(message || "").trim();
      if (!userMsg) {
        res.status(400).json({ error: "Enter a message for the Document Assistant." });
        return;
      }

      const vault = listVaultData();
      const attachedMetas = (Array.isArray(attachedDocIds) ? attachedDocIds : [])
        .map((id) => getVaultDocument(String(id)))
        .filter((d): d is VaultDocumentMeta => Boolean(d));

      const recentHistory = (Array.isArray(history) ? history : [])
        .slice(-8)
        .map((m: { role?: string; content?: string }) => `${m.role}: ${String(m.content || "").slice(0, 600)}`)
        .join("\n");

      const plan = await runDocJsonAi<{
        action:
          | "create_document"
          | "create_presentation"
          | "create_spreadsheet"
          | "export_last_chat"
          | "analyze_docs"
          | "clarify_or_reply";
        reply: string;
        format?: string;
        style?: string;
        slideCount?: number;
        audience?: string;
        topicPrompt?: string;
        analysisMode?: string;
      }>(
        [
          `You are Metis AI Document Assistant inside Metis Document Studio.`,
          `Decide whether to immediately execute a real document tool OR ask a brief clarifying question if critical details are missing.`,
          `Available Vault Files: ${vault.documents
            .slice(0, 12)
            .map((d) => `${d.name} (${d.format})`)
            .join(", ") || "None yet"}`,
          `User-selected attached files: ${attachedMetas.map((d) => d.name).join(", ") || "None"}`,
          `Recent Metis conversation available for export: ${
            recentConversation?.title
              ? `"${recentConversation.title}" (${recentConversation.messages?.length || 0} messages)`
              : "None"
          }`,
          recentHistory ? `\nAssistant Chat History:\n${recentHistory}` : "",
          `\nLatest User Message: ${userMsg}`,
          `\nRules:`,
          `- If the user explicitly asks to create a PDF, DOCX, report, resume, proposal, assignment, invoice, etc. with a clear topic, pick "create_document" and set format ("pdf","docx","md","html","txt","rtf","odt","json","xml").`,
          `- If the user asks to create a PowerPoint / presentation / slides and has given enough detail (or after answering a clarifying question), pick "create_presentation" and set slideCount & audience. If they ONLY said something very broad like "Create a presentation about AI" with zero context on audience/slides/style on turn 1, you MAY pick "clarify_or_reply" to ask 1 short friendly question (style, slide count, audience) — otherwise generate immediately!`,
          `- If the user asks to create an Excel spreadsheet, expense tracker, attendance sheet, CSV, or table workbook, pick "create_spreadsheet".`,
          `- If the user asks to convert their last/recent conversation into a PDF/DOCX/MD/HTML/TXT, pick "export_last_chat".`,
          `- If the user asks to summarize, compare, or extract info/dates/tables from attached files, pick "analyze_docs".`,
        ].join("\n"),
        {
          type: Type.OBJECT,
          properties: {
            action: { type: Type.STRING },
            reply: { type: Type.STRING },
            format: { type: Type.STRING },
            style: { type: Type.STRING },
            slideCount: { type: Type.INTEGER },
            audience: { type: Type.STRING },
            topicPrompt: { type: Type.STRING },
            analysisMode: { type: Type.STRING },
          },
          required: ["action", "reply"],
        }
      );

      // Extract attached file context if present
      let attachedContext = "";
      for (const m of attachedMetas.slice(0, 3)) {
        const buf = fs.readFileSync(resolveVaultFilePath(m.storedFileName));
        const ext = await extractDocumentContent(buf, m.format);
        attachedContext += `\n=== ${m.name} ===\n${ext.text.slice(0, 24000)}\n`;
      }

      if (plan.action === "export_last_chat") {
        const msgs = Array.isArray(recentConversation?.messages)
          ? recentConversation.messages
          : [];
        if (msgs.length === 0) {
          res.json({
            reply:
              "I couldn't find any messages in your recent Dialogue conversation yet. Start a conversation in Dialogue or open the Chat to Document tab to select a saved chat.",
          });
          return;
        }
        const fmt: SupportedDocFormat = ["pdf", "docx", "txt", "md", "html"].includes(
          String(plan.format || "pdf").toLowerCase()
        )
          ? (String(plan.format || "pdf").toLowerCase() as SupportedDocFormat)
          : "pdf";
        const sections: StructuredSection[] = msgs.map(
          (m: { role: string; text: string; createdAt?: number }, idx: number) =>
            parseChatMessageToSection({
              speakerLabel:
                m.role === "user"
                  ? `Message ${idx + 1} — User`
                  : `Message ${idx + 1} — Metis AI`,
              timestampStr: m.createdAt
                ? new Date(m.createdAt).toLocaleString()
                : undefined,
              text: m.text || "",
              includeCodeBlocks: true,
              includeTables: true,
              includeAttachments: true,
            })
        );
        const spec: StructuredDocumentSpec = {
          title: String(recentConversation.title || "Metis Conversation"),
          subtitle: `Full Conversation Export · ${msgs.length} messages`,
          includeCoverPage: fmt === "pdf" || fmt === "docx",
          includePageNumbers: true,
          footerText: "Exported from Metis AI",
          sections,
        };
        const { buffer } = await renderStructuredSpecToFormat(spec, fmt);
        const { meta: saved } = await saveValidatedBufferToVault({
          buffer,
          name: `${spec.title} (Chat Export)`,
          format: fmt,
          sourceType: "chat_export",
          folderId: "folder_exports",
          summary: `Exported ${msgs.length} messages to ${fmt.toUpperCase()}.`,
          historyNote: `Assistant chat export (${msgs.length} messages)`,
        });
        res.json({
          reply: `Done! I converted your complete conversation **"${spec.title}"** (${msgs.length} messages) into a verified ${fmt.toUpperCase()} document. You can preview or download it below.`,
          generatedDocument: serializeDocForClient(saved),
        });
        return;
      }

      if (plan.action === "create_presentation") {
        const slides = Math.max(5, Math.min(20, Number(plan.slideCount) || 10));
        const style = plan.style || "Professional";
        const audience = plan.audience || "General & Professional";
        const aiDeck = await runDocJsonAi<PresentationDeckSpec & { summary?: string }>(
          [
            `Build a complete ${slides}-slide presentation.`,
            `Request: ${plan.topicPrompt || userMsg}`,
            `Style: ${style} | Audience: ${audience}`,
            attachedContext ? `\nSource Document Context:\n${attachedContext}` : "",
            `Include varied visual layouts (title, bullets, two_column, table, chart, diagram, conclusion) and speaker notes on every slide.`,
          ].join("\n"),
          PRESENTATION_DECK_SCHEMA
        );
        const deckSpec: PresentationDeckSpec = {
          title: aiDeck.title || "Metis Presentation",
          subtitle: aiDeck.subtitle || `${style} · ${audience}`,
          style,
          audience,
          colorScheme: "Royal Blue",
          slides: (aiDeck.slides || []).map((s, idx) => ({ ...s, slideNumber: idx + 1 })),
        };
        const buffer = await buildPptxFromDeckSpec(deckSpec);
        const { meta: saved } = await saveValidatedBufferToVault({
          buffer,
          name: deckSpec.title,
          format: "pptx",
          sourceType: "generated",
          summary: `${deckSpec.slides.length}-slide ${style} PowerPoint presentation.`,
          historyNote: `Assistant created & verified ${deckSpec.slides.length}-slide PPTX`,
          deckSpec,
        });
        res.json({
          reply: `Your verified **${deckSpec.slides.length}-slide PowerPoint presentation** ("${deckSpec.title}") is ready with diagrams, structured layouts, and speaker notes. Preview it or download the \`.pptx\` below.`,
          generatedDocument: serializeDocForClient(saved),
        });
        return;
      }

      if (plan.action === "create_spreadsheet") {
        const aiWb = await runDocJsonAi<SpreadsheetWorkbookSpec>(
          [
            `Create an Excel workbook with realistic rows and live Excel formulas (SUM, AVERAGE, etc.).`,
            `Request: ${plan.topicPrompt || userMsg}`,
            attachedContext ? `\nSource Context:\n${attachedContext}` : "",
          ].join("\n"),
          SPREADSHEET_SCHEMA
        );
        const cleanWb: SpreadsheetWorkbookSpec = {
          title: aiWb.title || "Metis Workbook",
          description: aiWb.description || "AI-generated Excel workbook",
          sheets: (aiWb.sheets || []).map((sh) => ({
            ...sh,
            rows: coerceSpreadsheetRows(sh.rows || []),
          })),
        };
        const built = await buildXlsxFromWorkbookSpec(cleanWb);
        const { meta: saved } = await saveValidatedBufferToVault({
          buffer: built.buffer,
          name: cleanWb.title,
          format: "xlsx",
          sourceType: "generated",
          summary: cleanWb.description || `Excel workbook with ${cleanWb.sheets.length} sheet(s).`,
          historyNote: `Assistant created & verified XLSX workbook`,
          sheetPreview: built.sheetPreview,
        });
        res.json({
          reply: `Created and verified your Excel workbook **"${cleanWb.title}"** with ${cleanWb.sheets.length} formatted sheet(s) and live formulas. Preview the table or download the \`.xlsx\` file below.`,
          generatedDocument: serializeDocForClient(saved),
        });
        return;
      }

      if (plan.action === "create_document") {
        const fmt: SupportedDocFormat = SUPPORTED_FORMATS.has(
          String(plan.format || "").toLowerCase() as SupportedDocFormat
        )
          ? (String(plan.format).toLowerCase() as SupportedDocFormat)
          : detectFormatFromPrompt(userMsg);
        const style = plan.style || "Professional";
        const aiSpec = await runDocJsonAi<StructuredDocumentSpec>(
          [
            `Generate a complete, richly structured ${fmt.toUpperCase()} document.`,
            `Request: ${plan.topicPrompt || userMsg}`,
            `Style: ${style}`,
            attachedContext ? `\nSource Context:\n${attachedContext}` : "",
          ].join("\n"),
          STRUCTURED_DOC_SCHEMA
        );
        const fullSpec: StructuredDocumentSpec = {
          ...aiSpec,
          style,
          includeCoverPage: (aiSpec.sections?.length || 0) >= 3,
          includeToc: (aiSpec.sections?.length || 0) >= 5,
          includePageNumbers: true,
          footerText: "Metis Document Studio",
        };
        const { buffer, sheetPreview } = await renderStructuredSpecToFormat(fullSpec, fmt);
        const { meta: saved } = await saveValidatedBufferToVault({
          buffer,
          name: fullSpec.title || "Metis Document",
          format: fmt,
          sourceType: "generated",
          summary: fullSpec.summary || `${style} ${fmt.toUpperCase()} document`,
          historyNote: `Assistant generated & verified ${fmt.toUpperCase()}`,
          sheetPreview,
        });
        res.json({
          reply: `I generated and verified **"${saved.name}"** (${fmt.toUpperCase()}) with structured sections and formatting. You can preview, edit, or download it directly below.`,
          generatedDocument: serializeDocForClient(saved),
        });
        return;
      }

      if (plan.action === "analyze_docs" && attachedContext) {
        const analysisReply = await runDocTextAi(
          [
            `User Request: ${userMsg}`,
            `Attached Document(s):\n${attachedContext}`,
            `Provide a crisp, structured, evidence-grounded answer.`,
          ].join("\n")
        );
        res.json({ reply: analysisReply });
        return;
      }

      res.json({ reply: plan.reply });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Document Assistant failed.",
      });
    }
  });

  return router;
}
