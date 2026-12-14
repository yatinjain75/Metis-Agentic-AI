import { GoogleGenAI } from "@google/genai";
import {
  AlignmentType,
  BorderStyle,
  Document as DocxDocument,
  Packer,
  Paragraph,
  TabStopType,
  TextRun,
} from "docx";
import mammoth from "mammoth";
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import {
  cleanHexColor,
  cleanXmlText,
  validateDocumentBuffer,
  type DocumentValidationResult,
} from "./documentValidator.ts";

// Shared Resume shapes mirrored on server so server stays completely decoupled from frontend Vite bundles
export interface ServerResumePersonal {
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  github: string;
  portfolio: string;
  otherLink: string;
}

export interface ServerResumeEducation {
  id: string;
  institution: string;
  degree: string;
  branch: string;
  startYear: string;
  graduationYear: string;
  grade: string;
  coursework: string;
  achievements: string;
}

export interface ServerResumeExperience {
  id: string;
  company: string;
  jobTitle: string;
  location: string;
  duration: string;
  responsibilities: string;
  achievements: string;
  technologies: string;
  bullets: string[];
}

export interface ServerResumeProject {
  id: string;
  name: string;
  duration: string;
  description: string;
  contribution: string;
  functionalities: string;
  technologies: string;
  githubUrl: string;
  liveUrl: string;
  bullets: string[];
}

export interface ServerResumeSkills {
  languages: string[];
  frameworks: string[];
  databases: string[];
  cloud: string[];
  tools: string[];
  csConcepts: string[];
  other: string[];
}

export interface ServerResumeCertification {
  id: string;
  title: string;
  issuer: string;
  date: string;
  category: string;
  details: string;
}

export interface ServerResumeAdditionalSection {
  id: string;
  kind: string;
  title: string;
  items: Array<{
    id: string;
    heading: string;
    subheading: string;
    date: string;
    bullets: string[];
  }>;
}

export interface ServerResumeStyle {
  templateId: string;
  fontFamily: string;
  fontSizePt: number;
  lineSpacing: number;
  marginIn: number;
  accentColor: string;
  headingStyle: "underline" | "caps-clean" | "left-bar" | "minimal";
  onePageMode: boolean;
}

export interface ServerResumeDocument {
  id: string;
  title: string;
  roleCategory: string;
  targetRole: string;
  targetCompany: string;
  personal: ServerResumePersonal;
  summary: string;
  education: ServerResumeEducation[];
  experience: ServerResumeExperience[];
  projects: ServerResumeProject[];
  skills: ServerResumeSkills;
  certifications: ServerResumeCertification[];
  additionalSections: ServerResumeAdditionalSection[];
  sectionOrder: string[];
  style: ServerResumeStyle;
  atsScore?: number;
  versionHistory?: Array<Record<string, unknown>>;
  createdAt?: number;
  updatedAt?: number;
}

export const RESUME_INTEGRITY_RULES = `
STRICT FACTUAL INTEGRITY RULES (NON-NEGOTIABLE):
1. NEVER fabricate candidate details, employment history, academic degrees, GPA/CGPA, certifications, awards, or projects.
2. NEVER invent numerical metrics, percentages, user counts, or revenue figures unless explicitly provided by the user.
3. NEVER add unverified technical skills to the candidate's resume. Only organize, clarify, or refine skills the candidate actually listed or clearly demonstrated.
4. NEVER guarantee ATS passage, recruiter callbacks, or interview shortlisting. Clearly frame scores as internal heuristic assessments.
5. Avoid generic AI filler phrases ("results-driven", "passionate team player", "synergistic", "go-getter", "hardworking individual", "leveraging cutting-edge"). Write crisp, natural, concrete, achievement-oriented prose grounded strictly in the candidate's real work.
6. Preserve factual accuracy at all times. Improve presentation and clarity—never manufacture qualifications.
`.trim();

/** Normalize characters so WinAnsi PDF fonts never throw encoding errors. */
function toPdfSafeText(input: unknown): string {
  return String(input ?? "")
    .replace(/[\u2018\u2019\u2032]/g, "'")
    .replace(/[\u201C\u201D\u2033]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2022/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u00A0/g, " ")
    .replace(/\u00B7/g, "|")
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA1-\xFF]/g, " ")
    .replace(/[ \t]+/g, " ")
    .trim();
}

function hexToPdfRgb(hexColor: string) {
  const clean = cleanHexColor(hexColor, "1D4ED8");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return rgb(r, g, b);
}

export function sanitizeResumeFileName(title: string, ext: "pdf" | "docx" | "txt"): string {
  const base = String(title || "Metis_Resume")
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-zA-Z0-9 _()-]/g, "")
    .trim()
    .replace(/\s+/g, "_")
    .slice(0, 80);
  return `${base || "Metis_Resume"}.${ext}`;
}

// ---------------------------------------------------------------------------
// 1. RESUME & JOB DESCRIPTION PARSING ENGINE (PDF + OCR fallback, DOCX, TXT)
// ---------------------------------------------------------------------------

export interface ParsedUploadedDocument {
  text: string;
  fileType: "pdf" | "docx" | "txt";
  pageCount?: number;
  usedOcr: boolean;
  warnings: string[];
}

export async function extractTextFromUploadedFile(
  buffer: Buffer,
  fileName: string,
  mimeType: string,
  aiClient?: GoogleGenAI | null
): Promise<ParsedUploadedDocument> {
  const lowerName = (fileName || "").toLowerCase();
  const warnings: string[] = [];

  if (lowerName.endsWith(".pdf") || mimeType === "application/pdf") {
    let extractedPages: string[] = [];
    let pageCount = 0;
    try {
      const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
      const loadingTask = pdfjs.getDocument({
        data: new Uint8Array(buffer),
        useSystemFonts: true,
      });
      const pdf = await loadingTask.promise;
      pageCount = pdf.numPages;
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        const items = content.items as Array<{ str?: string; hasEOL?: boolean }>;
        let pageText = "";
        for (const item of items) {
          if (typeof item.str === "string") {
            pageText += item.str + (item.hasEOL ? "\n" : " ");
          }
        }
        extractedPages.push(pageText.trim());
      }
      await loadingTask.destroy();
    } catch (err) {
      warnings.push(
        `Standard PDF text layer extraction encountered an issue: ${err instanceof Error ? err.message : "unknown parser error"}.`
      );
    }

    let combined = extractedPages.join("\n\n").trim();
    let usedOcr = false;

    // Scanned / image-based PDF fallback via Gemini multimodal OCR
    if (combined.length < 120 && buffer.length > 2048) {
      if (aiClient && buffer.length <= 12 * 1024 * 1024) {
        try {
          const ocrModels = [
            "gemini-3.5-flash-lite",
            "gemini-3.1-flash-lite",
            "gemini-4-hydrogen",
            "gemini-3.5-flash",
          ];
          let ocrText = "";
          let lastOcrErr: unknown = null;
          for (const ocrModel of ocrModels) {
            try {
              const ocrResp = await aiClient.models.generateContent({
                model: ocrModel,
                contents: {
                  parts: [
                    {
                      inlineData: {
                        mimeType: "application/pdf",
                        data: buffer.toString("base64"),
                      },
                    },
                    {
                      text: "Transcribe ALL readable text from this document verbatim, preserving headings, dates, bullet points, contact info, and section structure. If any region is illegible or cut off, explicitly note [Unreadable section] instead of guessing.",
                    },
                  ],
                },
              });
              ocrText = (ocrResp.text || "").trim();
              if (ocrText) break;
            } catch (err) {
              lastOcrErr = err;
            }
          }
          if (!ocrText && lastOcrErr) {
            throw lastOcrErr;
          }
          if (ocrText.length > combined.length) {
            combined = ocrText;
            usedOcr = true;
            warnings.push(
              "This PDF appeared to be scanned or image-based. Gemini OCR was used to extract its text—please double-check dates, emails, and technical terms."
            );
          }
        } catch (ocrErr) {
          warnings.push(
            `Scanned PDF OCR fallback could not run (${ocrErr instanceof Error ? ocrErr.message : "OCR error"}). Please verify extracted content or upload a text-selectable PDF/DOCX.`
          );
        }
      } else {
        warnings.push(
          "Very little selectable text was found in this PDF. It may be scanned or image-based; verify all sections carefully."
        );
      }
    }

    if (!combined) {
      throw new Error(
        "No readable text could be extracted from this PDF. It may be password-protected, corrupted, or blank."
      );
    }

    return {
      text: combined,
      fileType: "pdf",
      pageCount: pageCount || undefined,
      usedOcr,
      warnings,
    };
  }

  if (
    lowerName.endsWith(".docx") ||
    mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    try {
      const result = await mammoth.extractRawText({ buffer });
      const text = (result.value || "").trim();
      for (const msg of result.messages || []) {
        if (msg.message) warnings.push(`DOCX parser note: ${msg.message}`);
      }
      if (!text) {
        throw new Error(
          "The DOCX file contained no readable text. Check whether content is embedded solely as images or text boxes."
        );
      }
      return { text, fileType: "docx", usedOcr: false, warnings };
    } catch (err) {
      throw new Error(
        `Could not parse DOCX document: ${err instanceof Error ? err.message : "invalid Word file"}`
      );
    }
  }

  if (lowerName.endsWith(".txt") || mimeType === "text/plain") {
    const text = buffer.toString("utf8").replace(/^\uFEFF/, "").trim();
    if (!text) {
      throw new Error("The uploaded TXT file is empty.");
    }
    return { text, fileType: "txt", usedOcr: false, warnings };
  }

  throw new Error("Unsupported file type. Please upload a PDF, DOCX, or TXT file.");
}

// ---------------------------------------------------------------------------
// 2. PLAIN TEXT FORMATTER (Used for TXT export + AI context serialization)
// ---------------------------------------------------------------------------

export function formatResumeAsPlainText(resume: ServerResumeDocument): string {
  const lines: string[] = [];
  const p = resume.personal || ({} as ServerResumePersonal);

  if (p.fullName) lines.push(p.fullName.toUpperCase());
  if (p.headline) lines.push(p.headline);
  const contacts = [p.email, p.phone, p.location, p.linkedin, p.github, p.portfolio, p.otherLink]
    .map((x) => (x || "").trim())
    .filter(Boolean);
  if (contacts.length) lines.push(contacts.join(" | "));
  lines.push("");

  const order = Array.isArray(resume.sectionOrder) && resume.sectionOrder.length
    ? resume.sectionOrder
    : ["summary", "experience", "projects", "skills", "education", "certifications", "additional"];

  const renderSection = (key: string) => {
    if (key === "summary" && resume.summary?.trim()) {
      lines.push("PROFESSIONAL SUMMARY");
      lines.push("------------------------------------------------------------");
      lines.push(resume.summary.trim());
      lines.push("");
    } else if (key === "experience" && resume.experience?.length) {
      lines.push("WORK EXPERIENCE");
      lines.push("------------------------------------------------------------");
      for (const exp of resume.experience) {
        lines.push(
          `${exp.jobTitle || "Role"} — ${exp.company || "Company"}${exp.location ? ` (${exp.location})` : ""} | ${exp.duration || ""}`.trim()
        );
        const bullets = exp.bullets?.length
          ? exp.bullets
          : [exp.responsibilities, exp.achievements].filter(Boolean);
        for (const b of bullets) {
          if (b?.trim()) lines.push(`  • ${b.trim()}`);
        }
        if (exp.technologies?.trim()) {
          lines.push(`  Technologies: ${exp.technologies.trim()}`);
        }
        lines.push("");
      }
    } else if (key === "projects" && resume.projects?.length) {
      lines.push("PROJECTS");
      lines.push("------------------------------------------------------------");
      for (const proj of resume.projects) {
        const header = `${proj.name || "Project"}${proj.duration ? ` | ${proj.duration}` : ""}`;
        lines.push(header);
        const links = [proj.githubUrl, proj.liveUrl].filter(Boolean).join(" | ");
        if (links) lines.push(`  Links: ${links}`);
        const bullets = proj.bullets?.length
          ? proj.bullets
          : [proj.description, proj.contribution, proj.functionalities].filter(Boolean);
        for (const b of bullets) {
          if (b?.trim()) lines.push(`  • ${b.trim()}`);
        }
        if (proj.technologies?.trim()) {
          lines.push(`  Tech Stack: ${proj.technologies.trim()}`);
        }
        lines.push("");
      }
    } else if (key === "skills" && resume.skills) {
      const skillRows: Array<[string, string[]]> = [
        ["Programming Languages", resume.skills.languages || []],
        ["Frameworks & Libraries", resume.skills.frameworks || []],
        ["Databases", resume.skills.databases || []],
        ["Cloud & Infrastructure", resume.skills.cloud || []],
        ["Developer Tools", resume.skills.tools || []],
        ["Core CS Concepts", resume.skills.csConcepts || []],
        ["Other Technologies", resume.skills.other || []],
      ].filter(([, arr]) => arr.length > 0) as Array<[string, string[]]>;

      if (skillRows.length) {
        lines.push("TECHNICAL SKILLS");
        lines.push("------------------------------------------------------------");
        for (const [label, arr] of skillRows) {
          lines.push(`${label}: ${arr.join(", ")}`);
        }
        lines.push("");
      }
    } else if (key === "education" && resume.education?.length) {
      lines.push("EDUCATION");
      lines.push("------------------------------------------------------------");
      for (const ed of resume.education) {
        const years = [ed.startYear, ed.graduationYear].filter(Boolean).join(" – ");
        lines.push(
          `${ed.degree || "Degree"}${ed.branch ? ` in ${ed.branch}` : ""} — ${ed.institution || "Institution"}${years ? ` | ${years}` : ""}`
        );
        if (ed.grade?.trim()) lines.push(`  Grade / CGPA: ${ed.grade.trim()}`);
        if (ed.coursework?.trim()) lines.push(`  Relevant Coursework: ${ed.coursework.trim()}`);
        if (ed.achievements?.trim()) lines.push(`  Achievements: ${ed.achievements.trim()}`);
        lines.push("");
      }
    } else if (key === "certifications" && resume.certifications?.length) {
      lines.push("CERTIFICATIONS & ACHIEVEMENTS");
      lines.push("------------------------------------------------------------");
      for (const cert of resume.certifications) {
        lines.push(
          `• ${cert.title || "Certification"}${cert.issuer ? ` — ${cert.issuer}` : ""}${cert.date ? ` (${cert.date})` : ""}${cert.details ? `: ${cert.details}` : ""}`
        );
      }
      lines.push("");
    } else if (key === "additional" && resume.additionalSections?.length) {
      for (const sec of resume.additionalSections) {
        if (!sec.items?.length) continue;
        lines.push((sec.title || sec.kind || "ADDITIONAL").toUpperCase());
        lines.push("------------------------------------------------------------");
        for (const item of sec.items) {
          lines.push(
            `${item.heading || ""}${item.subheading ? ` — ${item.subheading}` : ""}${item.date ? ` | ${item.date}` : ""}`.trim()
          );
          for (const b of item.bullets || []) {
            if (b?.trim()) lines.push(`  • ${b.trim()}`);
          }
        }
        lines.push("");
      }
    }
  };

  for (const key of order) renderSection(key);
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

// ---------------------------------------------------------------------------
// 3. VERIFIED PDF EXPORT ENGINE (pdf-lib + documentValidator)
// ---------------------------------------------------------------------------

function wrapPdfLines(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const safe = toPdfSafeText(text);
  if (!safe) return [];
  const words = safe.split(/\s+/);
  const out: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      line = candidate;
    } else {
      if (line) out.push(line);
      // Break super-long tokens (like URLs) safely
      if (font.widthOfTextAtSize(word, fontSize) > maxWidth) {
        let chunk = "";
        for (const ch of word) {
          if (font.widthOfTextAtSize(chunk + ch, fontSize) <= maxWidth) {
            chunk += ch;
          } else {
            if (chunk) out.push(chunk);
            chunk = ch;
          }
        }
        line = chunk;
      } else {
        line = word;
      }
    }
  }
  if (line) out.push(line);
  return out;
}

export async function exportResumeToPdf(resume: ServerResumeDocument): Promise<{
  buffer: Buffer;
  validation: DocumentValidationResult;
  fileName: string;
}> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(toPdfSafeText(resume.title || resume.personal?.fullName || "Resume"));
  pdfDoc.setAuthor(toPdfSafeText(resume.personal?.fullName || "Metis Resume Studio"));
  pdfDoc.setCreator("Metis Resume Studio");
  pdfDoc.setProducer("Metis Resume Studio PDF Engine");

  const style = resume.style || ({} as ServerResumeStyle);
  const isSerif = style.fontFamily === "georgia" || style.fontFamily === "source-serif";
  const isMono = style.fontFamily === "ibm-mono";

  const regularFont = await pdfDoc.embedFont(
    isSerif ? StandardFonts.TimesRoman : isMono ? StandardFonts.Courier : StandardFonts.Helvetica
  );
  const boldFont = await pdfDoc.embedFont(
    isSerif
      ? StandardFonts.TimesRomanBold
      : isMono
        ? StandardFonts.CourierBold
        : StandardFonts.HelveticaBold
  );
  const italicFont = await pdfDoc.embedFont(
    isSerif
      ? StandardFonts.TimesRomanItalic
      : isMono
        ? StandardFonts.CourierOblique
        : StandardFonts.HelveticaOblique
  );

  // Letter 612 x 792 pt
  const pageWidth = 612;
  const pageHeight = 792;
  const compactScale = style.onePageMode ? 0.92 : 1;
  const margin = Math.max(32, Math.min(68, (style.marginIn || 0.6) * 72 * (style.onePageMode ? 0.88 : 1)));
  const contentWidth = pageWidth - margin * 2;
  const bodySize = Math.max(8.5, Math.min(11.5, (style.fontSizePt || 10.5) * compactScale));
  const lineH = bodySize * Math.max(1.18, Math.min(1.55, (style.lineSpacing || 1.35) * (style.onePageMode ? 0.93 : 1)));
  const accent = hexToPdfRgb(style.accentColor || "#1D4ED8");
  const ink = rgb(0.08, 0.1, 0.14);
  const muted = rgb(0.32, 0.37, 0.45);
  const ruleGray = rgb(0.82, 0.86, 0.91);

  let page: PDFPage = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  const ensureSpace = (needed: number) => {
    if (y - needed < margin) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
  };

  // Header
  const p = resume.personal || ({} as ServerResumePersonal);
  const fullName = toPdfSafeText(p.fullName || resume.title || "Candidate Resume");
  const nameSize = Math.min(22, bodySize * 1.95);
  const isModernHeader =
    style.templateId === "modern-professional" ||
    style.templateId === "modern-contemporary" ||
    style.templateId === "spec-frontend";

  if (isModernHeader) {
    const bandHeight = p.headline ? 62 : 48;
    page.drawRectangle({
      x: margin,
      y: y - bandHeight + 10,
      width: contentWidth,
      height: bandHeight,
      color: rgb(0.95, 0.97, 1),
      borderColor: accent,
      borderWidth: 0.75,
    });
    page.drawText(fullName, {
      x: margin + 12,
      y: y - 12,
      size: nameSize,
      font: boldFont,
      color: accent,
    });
    let hy = y - 12 - nameSize * 0.85;
    if (p.headline?.trim()) {
      page.drawText(toPdfSafeText(p.headline), {
        x: margin + 12,
        y: hy,
        size: bodySize + 0.5,
        font: regularFont,
        color: ink,
      });
      hy -= lineH;
    }
    const contactParts = [p.email, p.phone, p.location, p.linkedin, p.github, p.portfolio, p.otherLink]
      .map(toPdfSafeText)
      .filter(Boolean);
    if (contactParts.length) {
      const contactLines = wrapPdfLines(contactParts.join("  |  "), regularFont, bodySize - 1, contentWidth - 24);
      for (const cl of contactLines.slice(0, 2)) {
        page.drawText(cl, {
          x: margin + 12,
          y: hy,
          size: bodySize - 1,
          font: regularFont,
          color: muted,
        });
        hy -= bodySize + 1;
      }
    }
    y = y - bandHeight - 6;
  } else {
    page.drawText(fullName, {
      x: margin,
      y: y - nameSize + 4,
      size: nameSize,
      font: boldFont,
      color: ink,
    });
    y -= nameSize + 4;

    if (p.headline?.trim()) {
      page.drawText(toPdfSafeText(p.headline), {
        x: margin,
        y,
        size: bodySize + 0.8,
        font: italicFont,
        color: accent,
      });
      y -= lineH + 1;
    }

    const contactParts = [p.email, p.phone, p.location, p.linkedin, p.github, p.portfolio, p.otherLink]
      .map(toPdfSafeText)
      .filter(Boolean);
    if (contactParts.length) {
      const cLines = wrapPdfLines(contactParts.join("  |  "), regularFont, bodySize - 0.8, contentWidth);
      for (const cl of cLines) {
        page.drawText(cl, { x: margin, y, size: bodySize - 0.8, font: regularFont, color: muted });
        y -= lineH * 0.92;
      }
    }
    page.drawLine({
      start: { x: margin, y: y + 3 },
      end: { x: margin + contentWidth, y: y + 3 },
      thickness: 1,
      color: accent,
    });
    y -= 10;
  }

  const drawSectionHeading = (title: string) => {
    ensureSpace(lineH * 3);
    y -= 4;
    const label = toPdfSafeText(title).toUpperCase();
    const hSize = bodySize + 1;
    if (style.headingStyle === "left-bar") {
      page.drawRectangle({
        x: margin,
        y: y - 2,
        width: 3,
        height: hSize + 2,
        color: accent,
      });
      page.drawText(label, { x: margin + 8, y, size: hSize, font: boldFont, color: accent });
      y -= lineH + 2;
    } else if (style.headingStyle === "minimal") {
      page.drawText(label, { x: margin, y, size: hSize, font: boldFont, color: accent });
      y -= lineH + 1;
    } else {
      page.drawText(label, { x: margin, y, size: hSize, font: boldFont, color: accent });
      y -= 4;
      page.drawLine({
        start: { x: margin, y },
        end: { x: margin + contentWidth, y },
        thickness: style.headingStyle === "caps-clean" ? 0.9 : 0.6,
        color: style.headingStyle === "caps-clean" ? accent : ruleGray,
      });
      y -= lineH * 0.95;
    }
  };

  const drawTitleWithRightDate = (leftText: string, rightText: string, subtitle?: string) => {
    ensureSpace(lineH * 2.2);
    const leftSafe = toPdfSafeText(leftText);
    const rightSafe = toPdfSafeText(rightText);
    const rightW = rightSafe ? regularFont.widthOfTextAtSize(rightSafe, bodySize - 0.6) : 0;
    const availLeft = contentWidth - rightW - (rightW > 0 ? 12 : 0);
    const wrappedLeft = wrapPdfLines(leftSafe, boldFont, bodySize + 0.2, availLeft);
    if (wrappedLeft.length) {
      page.drawText(wrappedLeft[0], { x: margin, y, size: bodySize + 0.2, font: boldFont, color: ink });
      if (rightSafe) {
        page.drawText(rightSafe, {
          x: margin + contentWidth - rightW,
          y,
          size: bodySize - 0.6,
          font: regularFont,
          color: muted,
        });
      }
      y -= lineH;
      for (let i = 1; i < wrappedLeft.length; i++) {
        ensureSpace(lineH);
        page.drawText(wrappedLeft[i], { x: margin, y, size: bodySize + 0.2, font: boldFont, color: ink });
        y -= lineH;
      }
    }
    if (subtitle?.trim()) {
      for (const sl of wrapPdfLines(subtitle, italicFont, bodySize - 0.4, contentWidth)) {
        ensureSpace(lineH);
        page.drawText(sl, { x: margin, y, size: bodySize - 0.4, font: italicFont, color: muted });
        y -= lineH * 0.95;
      }
    }
  };

  const drawBullet = (text: string) => {
    const wrapped = wrapPdfLines(text, regularFont, bodySize, contentWidth - 14);
    for (let i = 0; i < wrapped.length; i++) {
      ensureSpace(lineH);
      if (i === 0) {
        page.drawText("-", { x: margin + 4, y, size: bodySize, font: boldFont, color: accent });
      }
      page.drawText(wrapped[i], { x: margin + 14, y, size: bodySize, font: regularFont, color: ink });
      y -= lineH;
    }
  };

  const order = Array.isArray(resume.sectionOrder) && resume.sectionOrder.length
    ? resume.sectionOrder
    : ["summary", "experience", "projects", "skills", "education", "certifications", "additional"];

  for (const key of order) {
    if (key === "summary" && resume.summary?.trim()) {
      drawSectionHeading("Professional Summary");
      for (const sl of wrapPdfLines(resume.summary, regularFont, bodySize, contentWidth)) {
        ensureSpace(lineH);
        page.drawText(sl, { x: margin, y, size: bodySize, font: regularFont, color: ink });
        y -= lineH;
      }
      y -= 3;
    } else if (key === "experience" && resume.experience?.length) {
      drawSectionHeading("Work Experience");
      for (const exp of resume.experience) {
        const heading = [exp.jobTitle, exp.company].filter(Boolean).join(" — ");
        drawTitleWithRightDate(heading || "Experience", exp.duration || "", exp.location || "");
        const bullets = exp.bullets?.length
          ? exp.bullets
          : [exp.responsibilities, exp.achievements].filter(Boolean);
        for (const b of bullets) {
          if (b?.trim()) drawBullet(b);
        }
        if (exp.technologies?.trim()) {
          for (const tl of wrapPdfLines(`Technologies: ${exp.technologies}`, italicFont, bodySize - 0.6, contentWidth - 14)) {
            ensureSpace(lineH);
            page.drawText(tl, { x: margin + 14, y, size: bodySize - 0.6, font: italicFont, color: muted });
            y -= lineH * 0.92;
          }
        }
        y -= 4;
      }
    } else if (key === "projects" && resume.projects?.length) {
      drawSectionHeading("Projects");
      for (const proj of resume.projects) {
        const links = [proj.githubUrl, proj.liveUrl].filter(Boolean).join(" | ");
        drawTitleWithRightDate(proj.name || "Project", proj.duration || "", links);
        const bullets = proj.bullets?.length
          ? proj.bullets
          : [proj.description, proj.contribution, proj.functionalities].filter(Boolean);
        for (const b of bullets) {
          if (b?.trim()) drawBullet(b);
        }
        if (proj.technologies?.trim()) {
          for (const tl of wrapPdfLines(`Tech Stack: ${proj.technologies}`, italicFont, bodySize - 0.6, contentWidth - 14)) {
            ensureSpace(lineH);
            page.drawText(tl, { x: margin + 14, y, size: bodySize - 0.6, font: italicFont, color: muted });
            y -= lineH * 0.92;
          }
        }
        y -= 4;
      }
    } else if (key === "skills" && resume.skills) {
      const rows: Array<[string, string[]]> = [
        ["Languages", resume.skills.languages || []],
        ["Frameworks", resume.skills.frameworks || []],
        ["Databases", resume.skills.databases || []],
        ["Cloud", resume.skills.cloud || []],
        ["Developer Tools", resume.skills.tools || []],
        ["Core CS Concepts", resume.skills.csConcepts || []],
        ["Other", resume.skills.other || []],
      ].filter(([, list]) => list.length > 0) as Array<[string, string[]]>;
      if (rows.length) {
        drawSectionHeading("Technical Skills");
        for (const [label, list] of rows) {
          const full = `${label}: ${list.join(", ")}`;
          const wrapped = wrapPdfLines(full, regularFont, bodySize, contentWidth);
          for (let i = 0; i < wrapped.length; i++) {
            ensureSpace(lineH);
            if (i === 0) {
              const prefix = `${label}: `;
              const prefixW = boldFont.widthOfTextAtSize(prefix, bodySize);
              page.drawText(prefix, { x: margin, y, size: bodySize, font: boldFont, color: ink });
              const rest = wrapped[0].slice(prefix.length);
              page.drawText(rest, { x: margin + prefixW, y, size: bodySize, font: regularFont, color: ink });
            } else {
              page.drawText(wrapped[i], { x: margin + 10, y, size: bodySize, font: regularFont, color: ink });
            }
            y -= lineH;
          }
        }
        y -= 3;
      }
    } else if (key === "education" && resume.education?.length) {
      drawSectionHeading("Education");
      for (const ed of resume.education) {
        const years = [ed.startYear, ed.graduationYear].filter(Boolean).join(" - ");
        const degreeLine = `${ed.degree || "Degree"}${ed.branch ? ` in ${ed.branch}` : ""}`;
        drawTitleWithRightDate(ed.institution || "Institution", years, `${degreeLine}${ed.grade ? `  |  ${ed.grade}` : ""}`);
        if (ed.coursework?.trim()) drawBullet(`Relevant Coursework: ${ed.coursework}`);
        if (ed.achievements?.trim()) drawBullet(`Academic Achievements: ${ed.achievements}`);
        y -= 3;
      }
    } else if (key === "certifications" && resume.certifications?.length) {
      drawSectionHeading("Certifications & Achievements");
      for (const cert of resume.certifications) {
        const line = `${cert.title || ""}${cert.issuer ? ` — ${cert.issuer}` : ""}${cert.date ? ` (${cert.date})` : ""}${cert.details ? `: ${cert.details}` : ""}`;
        if (line.trim()) drawBullet(line);
      }
      y -= 3;
    } else if (key === "additional" && resume.additionalSections?.length) {
      for (const sec of resume.additionalSections) {
        if (!sec.items?.length) continue;
        drawSectionHeading(sec.title || sec.kind || "Additional");
        for (const item of sec.items) {
          if (item.heading || item.subheading) {
            drawTitleWithRightDate(item.heading || item.subheading, item.date || "", item.heading ? item.subheading : "");
          }
          for (const b of item.bullets || []) {
            if (b?.trim()) drawBullet(b);
          }
          y -= 2;
        }
      }
    }
  }

  const pdfBytes = await pdfDoc.save();
  const buffer = Buffer.from(pdfBytes);
  const validation = await validateDocumentBuffer(buffer, "pdf");
  if (!validation.valid) {
    throw new Error(`Generated PDF failed integrity check: ${validation.errors.join("; ")}`);
  }

  return {
    buffer,
    validation,
    fileName: sanitizeResumeFileName(resume.title || resume.personal?.fullName || "Resume", "pdf"),
  };
}

// ---------------------------------------------------------------------------
// 4. VERIFIED DOCX EXPORT ENGINE (docx OOXML + documentValidator)
// ---------------------------------------------------------------------------

function resolveDocxFontName(fontFamily: string): string {
  switch (fontFamily) {
    case "georgia":
      return "Georgia";
    case "source-serif":
      return "Cambria";
    case "ibm-mono":
      return "Consolas";
    case "plus-jakarta":
    case "dm-sans":
      return "Calibri";
    default:
      return "Arial";
  }
}

export async function exportResumeToDocx(resume: ServerResumeDocument): Promise<{
  buffer: Buffer;
  validation: DocumentValidationResult;
  fileName: string;
}> {
  const style = resume.style || ({} as ServerResumeStyle);
  const fontName = resolveDocxFontName(style.fontFamily || "helvetica");
  const accentHex = cleanHexColor(style.accentColor || "#1D4ED8", "1D4ED8");
  const bodyHalfPt = Math.round(Math.max(17, Math.min(24, (style.fontSizePt || 10.5) * 2)));
  const marginTwips = Math.round(Math.max(0.45, Math.min(0.95, style.marginIn || 0.6)) * 1440);
  const lineTwips = Math.round(Math.max(240, Math.min(360, (style.lineSpacing || 1.3) * 230)));

  const children: Paragraph[] = [];
  const p = resume.personal || ({} as ServerResumePersonal);

  // Header
  children.push(
    new Paragraph({
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: cleanXmlText(p.fullName || resume.title || "Candidate Resume"),
          bold: true,
          size: bodyHalfPt + 14,
          font: fontName,
          color: accentHex,
        }),
      ],
    })
  );

  if (p.headline?.trim()) {
    children.push(
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: cleanXmlText(p.headline),
            italics: true,
            size: bodyHalfPt + 2,
            font: fontName,
            color: "334155",
          }),
        ],
      })
    );
  }

  const contacts = [p.email, p.phone, p.location, p.linkedin, p.github, p.portfolio, p.otherLink]
    .map((x) => cleanXmlText(x).trim())
    .filter(Boolean);

  if (contacts.length) {
    children.push(
      new Paragraph({
        spacing: { after: 140 },
        border: {
          bottom: { style: BorderStyle.SINGLE, size: 8, color: accentHex, space: 6 },
        },
        children: [
          new TextRun({
            text: contacts.join("  |  "),
            size: bodyHalfPt - 2,
            font: fontName,
            color: "475569",
          }),
        ],
      })
    );
  }

  const addSectionHeading = (label: string) => {
    children.push(
      new Paragraph({
        spacing: { before: 180, after: 80 },
        border:
          style.headingStyle === "minimal"
            ? undefined
            : {
                bottom: { style: BorderStyle.SINGLE, size: 6, color: accentHex, space: 3 },
              },
        children: [
          new TextRun({
            text: cleanXmlText(label).toUpperCase(),
            bold: true,
            size: bodyHalfPt + 2,
            font: fontName,
            color: accentHex,
          }),
        ],
      })
    );
  };

  const addEntryHeader = (left: string, right: string, subtitle?: string) => {
    const runs: TextRun[] = [
      new TextRun({
        text: cleanXmlText(left),
        bold: true,
        size: bodyHalfPt,
        font: fontName,
        color: "0F172A",
      }),
    ];
    if (right?.trim()) {
      runs.push(
        new TextRun({
          text: `\t${cleanXmlText(right)}`,
          size: bodyHalfPt - 1,
          font: fontName,
          color: "475569",
        })
      );
    }
    children.push(
      new Paragraph({
        spacing: { before: 80, after: subtitle?.trim() ? 20 : 40, line: lineTwips },
        tabStops: [{ type: TabStopType.RIGHT, position: 12240 - marginTwips * 2 }],
        children: runs,
      })
    );
    if (subtitle?.trim()) {
      children.push(
        new Paragraph({
          spacing: { after: 40, line: lineTwips },
          children: [
            new TextRun({
              text: cleanXmlText(subtitle),
              italics: true,
              size: bodyHalfPt - 1,
              font: fontName,
              color: "475569",
            }),
          ],
        })
      );
    }
  };

  const addBullet = (text: string) => {
    const clean = cleanXmlText(text).trim();
    if (!clean) return;
    children.push(
      new Paragraph({
        spacing: { after: 40, line: lineTwips },
        indent: { left: 320, hanging: 180 },
        children: [
          new TextRun({ text: "•  ", bold: true, size: bodyHalfPt, font: fontName, color: accentHex }),
          new TextRun({ text: clean, size: bodyHalfPt, font: fontName, color: "1E293B" }),
        ],
      })
    );
  };

  const order = Array.isArray(resume.sectionOrder) && resume.sectionOrder.length
    ? resume.sectionOrder
    : ["summary", "experience", "projects", "skills", "education", "certifications", "additional"];

  for (const key of order) {
    if (key === "summary" && resume.summary?.trim()) {
      addSectionHeading("Professional Summary");
      children.push(
        new Paragraph({
          spacing: { after: 80, line: lineTwips },
          children: [
            new TextRun({
              text: cleanXmlText(resume.summary),
              size: bodyHalfPt,
              font: fontName,
              color: "1E293B",
            }),
          ],
        })
      );
    } else if (key === "experience" && resume.experience?.length) {
      addSectionHeading("Work Experience");
      for (const exp of resume.experience) {
        const heading = [exp.jobTitle, exp.company].filter(Boolean).join(" — ");
        addEntryHeader(heading || "Experience", exp.duration || "", exp.location || "");
        const bullets = exp.bullets?.length
          ? exp.bullets
          : [exp.responsibilities, exp.achievements].filter(Boolean);
        for (const b of bullets) addBullet(b);
        if (exp.technologies?.trim()) {
          children.push(
            new Paragraph({
              spacing: { after: 60 },
              indent: { left: 320 },
              children: [
                new TextRun({
                  text: `Technologies: ${cleanXmlText(exp.technologies)}`,
                  italics: true,
                  size: bodyHalfPt - 2,
                  font: fontName,
                  color: "475569",
                }),
              ],
            })
          );
        }
      }
    } else if (key === "projects" && resume.projects?.length) {
      addSectionHeading("Projects");
      for (const proj of resume.projects) {
        const links = [proj.githubUrl, proj.liveUrl].filter(Boolean).join(" | ");
        addEntryHeader(proj.name || "Project", proj.duration || "", links);
        const bullets = proj.bullets?.length
          ? proj.bullets
          : [proj.description, proj.contribution, proj.functionalities].filter(Boolean);
        for (const b of bullets) addBullet(b);
        if (proj.technologies?.trim()) {
          children.push(
            new Paragraph({
              spacing: { after: 60 },
              indent: { left: 320 },
              children: [
                new TextRun({
                  text: `Tech Stack: ${cleanXmlText(proj.technologies)}`,
                  italics: true,
                  size: bodyHalfPt - 2,
                  font: fontName,
                  color: "475569",
                }),
              ],
            })
          );
        }
      }
    } else if (key === "skills" && resume.skills) {
      const rows: Array<[string, string[]]> = [
        ["Programming Languages", resume.skills.languages || []],
        ["Frameworks & Libraries", resume.skills.frameworks || []],
        ["Databases", resume.skills.databases || []],
        ["Cloud & Infrastructure", resume.skills.cloud || []],
        ["Developer Tools", resume.skills.tools || []],
        ["Core CS Concepts", resume.skills.csConcepts || []],
        ["Other Technologies", resume.skills.other || []],
      ].filter(([, arr]) => arr.length > 0) as Array<[string, string[]]>;
      if (rows.length) {
        addSectionHeading("Technical Skills");
        for (const [label, arr] of rows) {
          children.push(
            new Paragraph({
              spacing: { after: 45, line: lineTwips },
              children: [
                new TextRun({
                  text: `${label}: `,
                  bold: true,
                  size: bodyHalfPt,
                  font: fontName,
                  color: "0F172A",
                }),
                new TextRun({
                  text: cleanXmlText(arr.join(", ")),
                  size: bodyHalfPt,
                  font: fontName,
                  color: "1E293B",
                }),
              ],
            })
          );
        }
      }
    } else if (key === "education" && resume.education?.length) {
      addSectionHeading("Education");
      for (const ed of resume.education) {
        const years = [ed.startYear, ed.graduationYear].filter(Boolean).join(" – ");
        const degreeSub = `${ed.degree || "Degree"}${ed.branch ? ` in ${ed.branch}` : ""}${ed.grade ? `  |  ${ed.grade}` : ""}`;
        addEntryHeader(ed.institution || "Institution", years, degreeSub);
        if (ed.coursework?.trim()) addBullet(`Relevant Coursework: ${ed.coursework}`);
        if (ed.achievements?.trim()) addBullet(`Academic Achievements: ${ed.achievements}`);
      }
    } else if (key === "certifications" && resume.certifications?.length) {
      addSectionHeading("Certifications & Achievements");
      for (const cert of resume.certifications) {
        const text = `${cert.title || ""}${cert.issuer ? ` — ${cert.issuer}` : ""}${cert.date ? ` (${cert.date})` : ""}${cert.details ? `: ${cert.details}` : ""}`;
        addBullet(text);
      }
    } else if (key === "additional" && resume.additionalSections?.length) {
      for (const sec of resume.additionalSections) {
        if (!sec.items?.length) continue;
        addSectionHeading(sec.title || sec.kind || "Additional");
        for (const item of sec.items) {
          if (item.heading || item.subheading) {
            addEntryHeader(item.heading || item.subheading, item.date || "", item.heading ? item.subheading : "");
          }
          for (const b of item.bullets || []) addBullet(b);
        }
      }
    }
  }

  const doc = new DocxDocument({
    creator: "Metis Resume Studio",
    title: cleanXmlText(resume.title || resume.personal?.fullName || "Resume"),
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: marginTwips,
              bottom: marginTwips,
              left: marginTwips,
              right: marginTwips,
            },
          },
        },
        children,
      },
    ],
  });

  const buffer = await Packer.toBuffer(doc);
  const validation = await validateDocumentBuffer(buffer, "docx");
  if (!validation.valid) {
    throw new Error(`Generated DOCX failed integrity check: ${validation.errors.join("; ")}`);
  }

  return {
    buffer,
    validation,
    fileName: sanitizeResumeFileName(resume.title || resume.personal?.fullName || "Resume", "docx"),
  };
}

export async function exportResumeToTxt(resume: ServerResumeDocument): Promise<{
  buffer: Buffer;
  validation: DocumentValidationResult;
  fileName: string;
}> {
  const txt = formatResumeAsPlainText(resume);
  const buffer = Buffer.from(txt, "utf8");
  const validation = await validateDocumentBuffer(buffer, "txt");
  return {
    buffer,
    validation,
    fileName: sanitizeResumeFileName(resume.title || resume.personal?.fullName || "Resume", "txt"),
  };
}

// ---------------------------------------------------------------------------
// 5. COVER LETTER VERIFIED PDF & DOCX EXPORTERS
// ---------------------------------------------------------------------------

export async function exportCoverLetterToPdf(params: {
  title: string;
  senderName?: string;
  senderContact?: string;
  content: string;
}): Promise<{ buffer: Buffer; validation: DocumentValidationResult; fileName: string }> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(toPdfSafeText(params.title || "Cover Letter"));
  pdfDoc.setCreator("Metis Resume Studio");
  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 612;
  const pageHeight = 792;
  const margin = 60;
  const maxWidth = pageWidth - margin * 2;
  const accent = rgb(0.11, 0.31, 0.85);
  const ink = rgb(0.09, 0.12, 0.18);
  const muted = rgb(0.35, 0.4, 0.48);

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  if (params.senderName?.trim()) {
    page.drawText(toPdfSafeText(params.senderName), { x: margin, y, size: 16, font: bold, color: accent });
    y -= 20;
  }
  if (params.senderContact?.trim()) {
    page.drawText(toPdfSafeText(params.senderContact), { x: margin, y, size: 9.5, font: regular, color: muted });
    y -= 14;
  }
  page.drawLine({
    start: { x: margin, y },
    end: { x: margin + maxWidth, y },
    thickness: 0.8,
    color: accent,
  });
  y -= 24;

  const paragraphs = String(params.content || "").split(/\r?\n/);
  for (const para of paragraphs) {
    if (!para.trim()) {
      y -= 10;
      continue;
    }
    const lines = wrapPdfLines(para, regular, 10.5, maxWidth);
    for (const line of lines) {
      if (y < margin + 16) {
        page = pdfDoc.addPage([pageWidth, pageHeight]);
        y = pageHeight - margin;
      }
      page.drawText(line, { x: margin, y, size: 10.5, font: regular, color: ink });
      y -= 15.5;
    }
    y -= 4;
  }

  const buffer = Buffer.from(await pdfDoc.save());
  const validation = await validateDocumentBuffer(buffer, "pdf");
  if (!validation.valid) {
    throw new Error(`Cover letter PDF failed integrity check: ${validation.errors.join("; ")}`);
  }
  return {
    buffer,
    validation,
    fileName: sanitizeResumeFileName(params.title || "Cover_Letter", "pdf"),
  };
}

export async function exportCoverLetterToDocx(params: {
  title: string;
  senderName?: string;
  senderContact?: string;
  content: string;
}): Promise<{ buffer: Buffer; validation: DocumentValidationResult; fileName: string }> {
  const children: Paragraph[] = [];
  if (params.senderName?.trim()) {
    children.push(
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({ text: cleanXmlText(params.senderName), bold: true, size: 30, font: "Calibri", color: "1D4ED8" }),
        ],
      })
    );
  }
  if (params.senderContact?.trim()) {
    children.push(
      new Paragraph({
        spacing: { after: 180 },
        border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "1D4ED8", space: 6 } },
        children: [
          new TextRun({ text: cleanXmlText(params.senderContact), size: 19, font: "Calibri", color: "475569" }),
        ],
      })
    );
  }
  const paragraphs = String(params.content || "").split(/\r?\n\r?\n/);
  for (const block of paragraphs) {
    const clean = cleanXmlText(block).trim();
    if (!clean) continue;
    children.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { after: 180, line: 280 },
        children: [
          new TextRun({ text: clean, size: 22, font: "Calibri", color: "1E293B" }),
        ],
      })
    );
  }
  const doc = new DocxDocument({
    creator: "Metis Resume Studio",
    title: cleanXmlText(params.title || "Cover Letter"),
    sections: [
      {
        properties: {
          page: { margin: { top: 1080, bottom: 1080, left: 1080, right: 1080 } },
        },
        children,
      },
    ],
  });
  const buffer = await Packer.toBuffer(doc);
  const validation = await validateDocumentBuffer(buffer, "docx");
  if (!validation.valid) {
    throw new Error(`Cover letter DOCX failed integrity check: ${validation.errors.join("; ")}`);
  }
  return {
    buffer,
    validation,
    fileName: sanitizeResumeFileName(params.title || "Cover_Letter", "docx"),
  };
}
