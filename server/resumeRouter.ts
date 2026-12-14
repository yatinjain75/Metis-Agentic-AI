import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import express, { type Router } from "express";
import multer from "multer";
import {
  exportCoverLetterToDocx,
  exportCoverLetterToPdf,
  exportResumeToDocx,
  exportResumeToPdf,
  exportResumeToTxt,
  extractTextFromUploadedFile,
  formatResumeAsPlainText,
  RESUME_INTEGRITY_RULES,
  type ServerResumeDocument,
} from "./resumeEngine.ts";

const MAX_UPLOAD_BYTES = 12 * 1024 * 1024; // 12 MB
const ALLOWED_EXTS = [".pdf", ".docx", ".txt"];

const resumeUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
  fileFilter: (_req, file, cb) => {
    const lower = (file.originalname || "").toLowerCase();
    const ok = ALLOWED_EXTS.some((ext) => lower.endsWith(ext));
    if (!ok) {
      cb(new Error("Only PDF, DOCX, and TXT files are supported."));
      return;
    }
    cb(null, true);
  },
});

function getGeminiApiKey(): string {
  return (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
}

function getAiClient(): GoogleGenAI {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error(
      "No Gemini API key is configured on the server yet. Add GEMINI_API_KEY in Settings > Secrets (or Vercel Environment Variables)."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function extractJsonObject<T>(rawText: string): T {
  const cleaned = String(rawText || "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error("AI response did not contain a valid JSON object.");
  }
  return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
}

const RESUME_MODEL_CHAIN = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-4-hydrogen",
  "gemini-3.5-flash",
] as const;

async function runGeminiJson<T>(
  systemInstruction: string,
  userPrompt: string,
  thinkingLevel: ThinkingLevel = ThinkingLevel.LOW
): Promise<T> {
  const ai = getAiClient();
  let lastError: unknown = null;

  for (const model of RESUME_MODEL_CHAIN) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: userPrompt,
        config: {
          systemInstruction: `${systemInstruction}\n\n${RESUME_INTEGRITY_RULES}\n\nRespond ONLY with valid JSON matching the exact requested structure. Do not wrap in markdown commentary.`,
          responseMimeType: "application/json",
          ...(model === "gemini-4-hydrogen" ? { thinkingConfig: { thinkingLevel } } : {}),
        },
      });
      const text = response.text;
      if (!text) {
        throw new Error("Empty response returned from Gemini.");
      }
      return extractJsonObject<T>(text);
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isRetryableOrMissing =
        msg.includes("503") ||
        msg.includes("429") ||
        msg.includes("404") ||
        msg.includes("NOT_FOUND") ||
        msg.includes("is not found") ||
        msg.includes("not supported") ||
        msg.includes("UNAVAILABLE") ||
        msg.includes("RESOURCE_EXHAUSTED") ||
        msg.includes("high demand");
      if (!isRetryableOrMissing) {
        throw err;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("AI service is temporarily busy. Please try again shortly.");
}

function ensureResumeShape(
  partial: Partial<ServerResumeDocument>,
  base?: Partial<ServerResumeDocument>
): ServerResumeDocument {
  const now = Date.now();
  const safeId = (prefix: string) => `${prefix}_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const p = { ...(base?.personal || {}), ...(partial.personal || {}) };
  const s = { ...(base?.skills || {}), ...(partial.skills || {}) };
  const st = { ...(base?.style || {}), ...(partial.style || {}) };

  const normArr = (v: unknown): string[] =>
    Array.isArray(v)
      ? v.map((x) => String(x || "").trim()).filter(Boolean)
      : typeof v === "string"
        ? v.split(",").map((x) => x.trim()).filter(Boolean)
        : [];

  return {
    id: String(partial.id || base?.id || safeId("res")),
    title: String(partial.title || base?.title || p.fullName || "Untitled Resume").trim().slice(0, 160),
    roleCategory: String(partial.roleCategory || base?.roleCategory || "Software Engineer"),
    targetRole: String(partial.targetRole ?? base?.targetRole ?? "").trim().slice(0, 140),
    targetCompany: String(partial.targetCompany ?? base?.targetCompany ?? "").trim().slice(0, 140),
    personal: {
      fullName: String(p.fullName || "").trim(),
      headline: String(p.headline || "").trim(),
      email: String(p.email || "").trim(),
      phone: String(p.phone || "").trim(),
      location: String(p.location || "").trim(),
      linkedin: String(p.linkedin || "").trim(),
      github: String(p.github || "").trim(),
      portfolio: String(p.portfolio || "").trim(),
      otherLink: String(p.otherLink || "").trim(),
    },
    summary: String(partial.summary ?? base?.summary ?? "").trim(),
    education: Array.isArray(partial.education)
      ? partial.education.slice(0, 15).map((ed, idx) => ({
          id: String(ed?.id || `edu_${idx}_${now}`),
          institution: String(ed?.institution || "").trim(),
          degree: String(ed?.degree || "").trim(),
          branch: String(ed?.branch || "").trim(),
          startYear: String(ed?.startYear || "").trim(),
          graduationYear: String(ed?.graduationYear || "").trim(),
          grade: String(ed?.grade || "").trim(),
          coursework: String(ed?.coursework || "").trim(),
          achievements: String(ed?.achievements || "").trim(),
        }))
      : base?.education || [],
    experience: Array.isArray(partial.experience)
      ? partial.experience.slice(0, 25).map((ex, idx) => ({
          id: String(ex?.id || `exp_${idx}_${now}`),
          company: String(ex?.company || "").trim(),
          jobTitle: String(ex?.jobTitle || "").trim(),
          location: String(ex?.location || "").trim(),
          duration: String(ex?.duration || "").trim(),
          responsibilities: String(ex?.responsibilities || "").trim(),
          achievements: String(ex?.achievements || "").trim(),
          technologies: String(ex?.technologies || "").trim(),
          bullets: normArr(ex?.bullets),
        }))
      : base?.experience || [],
    projects: Array.isArray(partial.projects)
      ? partial.projects.slice(0, 25).map((pr, idx) => ({
          id: String(pr?.id || `proj_${idx}_${now}`),
          name: String(pr?.name || "").trim(),
          duration: String(pr?.duration || "").trim(),
          description: String(pr?.description || "").trim(),
          contribution: String(pr?.contribution || "").trim(),
          functionalities: String(pr?.functionalities || "").trim(),
          technologies: String(pr?.technologies || "").trim(),
          githubUrl: String(pr?.githubUrl || "").trim(),
          liveUrl: String(pr?.liveUrl || "").trim(),
          bullets: normArr(pr?.bullets),
        }))
      : base?.projects || [],
    skills: {
      languages: normArr(s.languages),
      frameworks: normArr(s.frameworks),
      databases: normArr(s.databases),
      cloud: normArr(s.cloud),
      tools: normArr(s.tools),
      csConcepts: normArr(s.csConcepts),
      other: normArr(s.other),
    },
    certifications: Array.isArray(partial.certifications)
      ? partial.certifications.slice(0, 30).map((c, idx) => ({
          id: String(c?.id || `cert_${idx}_${now}`),
          title: String(c?.title || "").trim(),
          issuer: String(c?.issuer || "").trim(),
          date: String(c?.date || "").trim(),
          category: String(c?.category || "certification"),
          details: String(c?.details || "").trim(),
        }))
      : base?.certifications || [],
    additionalSections: Array.isArray(partial.additionalSections)
      ? partial.additionalSections.slice(0, 15).map((sec, idx) => ({
          id: String(sec?.id || `add_${idx}_${now}`),
          kind: String(sec?.kind || "custom"),
          title: String(sec?.title || "Additional Section").trim(),
          items: Array.isArray(sec?.items)
            ? sec.items.map((it, j) => ({
                id: String(it?.id || `additem_${idx}_${j}_${now}`),
                heading: String(it?.heading || "").trim(),
                subheading: String(it?.subheading || "").trim(),
                date: String(it?.date || "").trim(),
                bullets: normArr(it?.bullets),
              }))
            : [],
        }))
      : base?.additionalSections || [],
    sectionOrder:
      Array.isArray(partial.sectionOrder) && partial.sectionOrder.length
        ? partial.sectionOrder.map(String)
        : base?.sectionOrder?.length
          ? base.sectionOrder
          : ["summary", "experience", "projects", "skills", "education", "certifications", "additional"],
    style: {
      templateId: String(st.templateId || "ats-single-column"),
      fontFamily: String(st.fontFamily || "helvetica"),
      fontSizePt: Number(st.fontSizePt) || 10.5,
      lineSpacing: Number(st.lineSpacing) || 1.35,
      marginIn: Number(st.marginIn) || 0.6,
      accentColor: String(st.accentColor || "#1D4ED8"),
      headingStyle: (["underline", "caps-clean", "left-bar", "minimal"].includes(String(st.headingStyle))
        ? String(st.headingStyle)
        : "underline") as ServerResumeDocument["style"]["headingStyle"],
      onePageMode: st.onePageMode !== false,
    },
    atsScore: typeof partial.atsScore === "number" ? partial.atsScore : base?.atsScore,
    versionHistory: Array.isArray(partial.versionHistory)
      ? partial.versionHistory
      : base?.versionHistory || [],
    createdAt: Number(base?.createdAt || partial.createdAt || now),
    updatedAt: now,
  };
}

export function buildResumeRouter(): Router {
  const router = express.Router();

  // 1. PARSE UPLOADED EXISTING RESUME (PDF + OCR fallback, DOCX, TXT)
  router.post("/parse", resumeUpload.single("file"), async (req, res) => {
    try {
      if (!req.file?.buffer) {
        res.status(400).json({ error: "Please upload a PDF, DOCX, or TXT resume file." });
        return;
      }
      const ai = getGeminiApiKey() ? getAiClient() : null;
      const extracted = await extractTextFromUploadedFile(
        req.file.buffer,
        req.file.originalname,
        req.file.mimetype,
        ai
      );

      if (!ai) {
        throw new Error(
          "No Gemini API key is configured on the server yet. Add GEMINI_API_KEY to structure uploaded resumes."
        );
      }

      const structured = await runGeminiJson<Partial<ServerResumeDocument>>(
        `You are the Metis Resume Parsing Engine. Extract structured resume fields strictly from the provided raw resume text.
Never invent or guess missing dates, companies, metrics, degrees, or skills. Leave missing fields as empty strings or empty arrays.`,
        `Extract all factual details from this uploaded resume into JSON with keys:
{
  "title": string (e.g. "<Full Name> — Resume"),
  "roleCategory": one of ["General","Software Engineer","Backend Developer","Frontend Developer","Full-Stack Developer","Data Analyst","AI/ML Engineer","Cybersecurity","Cloud Engineer","Business Analyst","Researcher","Company-Specific"],
  "targetRole": string,
  "personal": { "fullName", "headline", "email", "phone", "location", "linkedin", "github", "portfolio", "otherLink" },
  "summary": string,
  "education": [{ "institution", "degree", "branch", "startYear", "graduationYear", "grade", "coursework", "achievements" }],
  "experience": [{ "company", "jobTitle", "location", "duration", "responsibilities", "achievements", "technologies", "bullets": string[] }],
  "projects": [{ "name", "duration", "description", "contribution", "functionalities", "technologies", "githubUrl", "liveUrl", "bullets": string[] }],
  "skills": { "languages": string[], "frameworks": string[], "databases": string[], "cloud": string[], "tools": string[], "csConcepts": string[], "other": string[] },
  "certifications": [{ "title", "issuer", "date", "category": "certification"|"course"|"academic"|"hackathon"|"competition"|"publication"|"award", "details" }],
  "additionalSections": [{ "kind": "internships"|"research"|"publications"|"leadership"|"volunteering"|"extracurricular"|"languages"|"interests"|"custom", "title", "items": [{ "heading", "subheading", "date", "bullets": string[] }] }]
}

RAW RESUME TEXT (File: ${req.file.originalname}):
${extracted.text.slice(0, 28000)}`
      );

      const resume = ensureResumeShape(structured, {
        title: req.file.originalname.replace(/\.[^.]+$/, "") || "Imported Resume",
      });

      res.json({
        resume,
        rawText: extracted.text,
        fileType: extracted.fileType,
        pageCount: extracted.pageCount,
        usedOcr: extracted.usedOcr,
        warnings: extracted.warnings,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Failed to parse uploaded resume.",
      });
    }
  });

  // 2. PARSE UPLOADED JOB DESCRIPTION (PDF, DOCX, TXT)
  router.post("/parse-jd", resumeUpload.single("file"), async (req, res) => {
    try {
      if (!req.file?.buffer) {
        res.status(400).json({ error: "Please upload a PDF, DOCX, or TXT job description file." });
        return;
      }
      const ai = getGeminiApiKey() ? getAiClient() : null;
      const extracted = await extractTextFromUploadedFile(
        req.file.buffer,
        req.file.originalname,
        req.file.mimetype,
        ai
      );
      res.json({
        text: extracted.text,
        fileType: extracted.fileType,
        pageCount: extracted.pageCount,
        usedOcr: extracted.usedOcr,
        warnings: extracted.warnings,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Failed to extract job description text.",
      });
    }
  });

  // 3. AI RESUME GENERATION ENGINE (Guided Builder -> Complete Polished Resume)
  router.post("/generate", async (req, res) => {
    try {
      const draft = req.body?.resume as Partial<ServerResumeDocument> | undefined;
      const summaryContext = (req.body?.summaryContext || {}) as Record<string, string>;
      if (!draft) {
        res.status(400).json({ error: "Resume builder payload is required." });
        return;
      }

      const generated = await runGeminiJson<Partial<ServerResumeDocument>>(
        `You are the Metis AI Resume Generation Engine. Transform the candidate's raw builder inputs into an industry-standard, crisp, natural, ATS-friendly professional resume.
Tasks:
1. Craft a concise, authentic professional summary grounded in the user's real background (no buzzwords).
2. Convert raw work experience responsibilities & achievements into strong action-verb bullet points (quantifying ONLY when the user supplied numbers).
3. Convert raw project descriptions & contributions into concise, technically clear impact bullets.
4. Organize technical skills cleanly into the 7 categories without adding ANY skill the user did not provide.
5. Correct grammar, remove repetition, and keep phrasing sharp and tailored to the target role.`,
        `CANDIDATE INPUTS:
${JSON.stringify({ draft, summaryContext }, null, 2)}

Return a JSON object with keys:
{
  "title": string,
  "roleCategory": string,
  "targetRole": string,
  "personal": { "fullName", "headline", "email", "phone", "location", "linkedin", "github", "portfolio", "otherLink" },
  "summary": string,
  "education": [{ "id", "institution", "degree", "branch", "startYear", "graduationYear", "grade", "coursework", "achievements" }],
  "experience": [{ "id", "company", "jobTitle", "location", "duration", "responsibilities", "achievements", "technologies", "bullets": string[] }],
  "projects": [{ "id", "name", "duration", "description", "contribution", "functionalities", "technologies", "githubUrl", "liveUrl", "bullets": string[] }],
  "skills": { "languages": string[], "frameworks": string[], "databases": string[], "cloud": string[], "tools": string[], "csConcepts": string[], "other": string[] },
  "certifications": [{ "id", "title", "issuer", "date", "category", "details" }],
  "additionalSections": [{ "id", "kind", "title", "items": [{ "id", "heading", "subheading", "date", "bullets": string[] }] }]
}`,
        ThinkingLevel.MEDIUM
      );

      const merged = ensureResumeShape(generated, draft);
      res.json({ resume: merged });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to generate resume.",
      });
    }
  });

  // 4. ATS RESUME ANALYZER (Internal Heuristic 0-100 across 7 Categories + Actionable Fixes)
  router.post("/ats-analyze", async (req, res) => {
    try {
      const resume = req.body?.resume as ServerResumeDocument | undefined;
      const rawText = String(req.body?.rawText || "").trim();
      const targetRole = String(req.body?.targetRole || resume?.targetRole || "").trim();

      const resumeText = resume ? formatResumeAsPlainText(resume) : rawText;
      if (!resumeText || resumeText.length < 40) {
        res.status(400).json({ error: "Provide an active resume or paste/upload resume text to analyze." });
        return;
      }

      const analysis = await runGeminiJson<{
        overallScore: number;
        verdict: string;
        parsingRisks: string[];
        strengths: string[];
        categories: Array<{
          key: string;
          label: string;
          score: number;
          status: "strong" | "moderate" | "needs_attention";
          summary: string;
        }>;
        recommendations: Array<{
          id: string;
          category: string;
          priority: "high" | "medium" | "low";
          issue: string;
          recommendation: string;
          canAutoApply: boolean;
          targetSection?: string;
        }>;
      }>(
        `You are the Metis ATS Resume Analyzer. Perform an honest, rigorous heuristic evaluation of how well this resume is structured for Applicant Tracking Systems and technical recruiters.
IMPORTANT:
- This score is an internal heuristic assessment, NOT a guaranteed score from any specific employer's ATS.
- Never tell the candidate to fabricate skills or metrics. When recommending missing evidence, frame it accurately like: "Your resume has limited evidence of SQL experience. If you have used SQL in your projects, consider adding a specific example."
- Set canAutoApply = true ONLY for formatting, phrasing, clarity, action-verb, or organization improvements that do not require inventing new facts. Set canAutoApply = false when the user must supply new factual info (e.g. missing email, unmentioned skill evidence, real metrics).`,
        `TARGET ROLE: ${targetRole || "General Professional Role"}

RESUME CONTENT:
${resumeText.slice(0, 24000)}

Return JSON:
{
  "overallScore": number (0-100 integer),
  "verdict": string (2 concise sentences summarizing readiness),
  "parsingRisks": string[] (concrete ATS parsing/structure risks if any),
  "strengths": string[] (3-5 grounded strengths),
  "categories": [
    { "key": "formatting", "label": "Formatting Compatibility", "score": 0-100, "status": "strong"|"moderate"|"needs_attention", "summary": string },
    { "key": "keywords", "label": "Keyword Relevance", "score": 0-100, "status": "strong"|"moderate"|"needs_attention", "summary": string },
    { "key": "skills", "label": "Skills Alignment", "score": 0-100, "status": "strong"|"moderate"|"needs_attention", "summary": string },
    { "key": "experience", "label": "Experience Relevance", "score": 0-100, "status": "strong"|"moderate"|"needs_attention", "summary": string },
    { "key": "education", "label": "Education Section", "score": 0-100, "status": "strong"|"moderate"|"needs_attention", "summary": string },
    { "key": "contentQuality", "label": "Content Quality", "score": 0-100, "status": "strong"|"moderate"|"needs_attention", "summary": string },
    { "key": "readability", "label": "Overall Readability", "score": 0-100, "status": "strong"|"moderate"|"needs_attention", "summary": string }
  ],
  "recommendations": [
    {
      "id": "rec_1",
      "category": string,
      "priority": "high"|"medium"|"low",
      "issue": string,
      "recommendation": string,
      "canAutoApply": boolean,
      "targetSection": "summary"|"experience"|"projects"|"skills"|"education"|"certifications"|"additional"
    }
  ]
}`,
        ThinkingLevel.MEDIUM
      );

      res.json({
        analysis: {
          ...analysis,
          overallScore: Math.max(0, Math.min(100, Math.round(Number(analysis.overallScore) || 0))),
          disclaimer:
            "Internal Heuristic Assessment: This score estimates ATS readability and structural alignment. Employer ATS platforms vary widely and no score guarantees screening passage or interview selection.",
          analyzedAt: Date.now(),
        },
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "ATS analysis failed.",
      });
    }
  });

  // 5. APPLY SINGLE ATS RECOMMENDATION INDIVIDUALLY
  router.post("/apply-recommendation", async (req, res) => {
    try {
      const resume = req.body?.resume as ServerResumeDocument | undefined;
      const recommendation = req.body?.recommendation as { issue?: string; recommendation?: string; targetSection?: string } | undefined;
      if (!resume || !recommendation?.recommendation) {
        res.status(400).json({ error: "Resume and recommendation details are required." });
        return;
      }

      const result = await runGeminiJson<{
        resume: Partial<ServerResumeDocument>;
        changeSummary: string;
      }>(
        `You are the Metis Resume Editor. Apply ONLY the single selected ATS recommendation cleanly to the resume while preserving every other section verbatim.
NEVER fabricate experience, metrics, degrees, or unverified skills.`,
        `SELECTED RECOMMENDATION:
Section: ${recommendation.targetSection || "general"}
Issue: ${recommendation.issue || ""}
Recommendation: ${recommendation.recommendation}

CURRENT RESUME JSON:
${JSON.stringify(resume, null, 2)}

Return JSON:
{
  "resume": <full updated ResumeDocument object preserving all existing IDs and unchanged fields>,
  "changeSummary": string (1 sentence describing the exact update applied)
}`
      );

      res.json({
        resume: ensureResumeShape(result.resume || {}, resume),
        changeSummary: result.changeSummary || "Applied selected recommendation.",
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Could not apply recommendation.",
      });
    }
  });

  // 6. JOB DESCRIPTION MATCHER & RESUME TAILORING ENGINE
  router.post("/match-jd", async (req, res) => {
    try {
      const resume = req.body?.resume as ServerResumeDocument | undefined;
      const jobDescription = String(req.body?.jobDescription || "").trim();
      const companyName = String(req.body?.companyName || "").trim();
      const targetJobTitle = String(req.body?.targetJobTitle || "").trim();

      if (!resume) {
        res.status(400).json({ error: "An active resume is required for job matching." });
        return;
      }
      if (jobDescription.length < 40) {
        res.status(400).json({ error: "Please paste or upload a complete job description (at least 40 characters)." });
        return;
      }

      const matched = await runGeminiJson<{
        alignmentEstimate: number;
        roleSummary: string;
        demonstratedSkills: Array<{ skill: string; evidence: string }>;
        claimedSkills: Array<{ skill: string; note: string }>;
        missingSkillsForLearning: Array<{
          skill: string;
          importance: "required" | "preferred";
          learningTip: string;
        }>;
        missingKeywords: string[];
        improvementRecommendations: string[];
        tailoredResume: Partial<ServerResumeDocument>;
      }>(
        `You are the Metis Job Description Matching & Tailoring Engine.
Compare the candidate's actual resume against the target Job Description.

CRITICAL RULES:
1. NEVER add skills, tools, certifications, projects, or experience to tailoredResume that the candidate does NOT already have.
2. Strictly distinguish between:
   - demonstratedSkills: skills backed by actual projects or work experience bullets in the resume (cite exact evidence).
   - claimedSkills: skills listed in the candidate's Skills section without supporting project/work bullet proof yet.
   - missingSkillsForLearning: skills requested by the JD that are NOT on the resume—recommend them strictly for future learning, NEVER insert them into tailoredResume.
3. In tailoredResume: tailor the professional summary, reorder existing relevant skills to the front, and refine phrasing of existing experience/project bullets to clearly highlight genuine alignment with the target role.`,
        `COMPANY: ${companyName || "Target Company"}
TARGET ROLE: ${targetJobTitle || "Target Position"}

JOB DESCRIPTION:
${jobDescription.slice(0, 14000)}

CANDIDATE RESUME JSON:
${JSON.stringify(resume, null, 2)}

Return JSON:
{
  "alignmentEstimate": number (0-100 internal heuristic),
  "roleSummary": string (2 sentences on core role focus and candidate alignment),
  "demonstratedSkills": [{ "skill": string, "evidence": string }],
  "claimedSkills": [{ "skill": string, "note": string }],
  "missingSkillsForLearning": [{ "skill": string, "importance": "required"|"preferred", "learningTip": string }],
  "missingKeywords": string[],
  "improvementRecommendations": string[],
  "tailoredResume": <full updated ResumeDocument object tailored strictly using candidate's real background>
}`,
        ThinkingLevel.MEDIUM
      );

      const tailored = ensureResumeShape(
        {
          ...(matched.tailoredResume || {}),
          title: `${resume.personal?.fullName || resume.title} — ${targetJobTitle || "Tailored"}${companyName ? ` (${companyName})` : ""}`,
          roleCategory: companyName ? "Company-Specific" : resume.roleCategory,
          targetRole: targetJobTitle || resume.targetRole,
          targetCompany: companyName || resume.targetCompany,
        },
        resume
      );

      res.json({
        result: {
          companyName: companyName || "Target Company",
          targetJobTitle: targetJobTitle || resume.targetRole || "Target Role",
          alignmentEstimate: Math.max(0, Math.min(100, Math.round(Number(matched.alignmentEstimate) || 0))),
          disclaimer:
            "Heuristic Alignment Estimate: Reflects factual overlap between your current resume and this job description. Missing skills were NOT added to your tailored resume.",
          roleSummary: matched.roleSummary || "",
          demonstratedSkills: Array.isArray(matched.demonstratedSkills) ? matched.demonstratedSkills : [],
          claimedSkills: Array.isArray(matched.claimedSkills) ? matched.claimedSkills : [],
          missingSkillsForLearning: Array.isArray(matched.missingSkillsForLearning)
            ? matched.missingSkillsForLearning
            : [],
          missingKeywords: Array.isArray(matched.missingKeywords) ? matched.missingKeywords : [],
          improvementRecommendations: Array.isArray(matched.improvementRecommendations)
            ? matched.improvementRecommendations
            : [],
          tailoredResume: tailored,
        },
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Job description matching failed.",
      });
    }
  });

  // 7. AI RESUME EDITING ASSISTANT & IMPROVER
  router.post("/improve", async (req, res) => {
    try {
      const resume = req.body?.resume as ServerResumeDocument | undefined;
      const instruction = String(req.body?.instruction || "").trim();
      const targetSection = String(req.body?.targetSection || "all").trim();

      if (!resume || !instruction) {
        res.status(400).json({ error: "Active resume and editing instruction are required." });
        return;
      }

      const result = await runGeminiJson<{
        resume: Partial<ServerResumeDocument>;
        explanation: string;
        modifiedSections: string[];
      }>(
        `You are the Metis AI Resume Editing Assistant. Execute the user's editing instruction precisely on the targeted content while preserving the rest of the resume unchanged.
If the user asks to fit on one page, tighten phrasing and set style.onePageMode = true while preserving key facts.
NEVER fabricate experience, achievements, numbers, or unverified skills.`,
        `EDITING INSTRUCTION: ${instruction}
TARGET SCOPE: ${targetSection}

CURRENT RESUME JSON:
${JSON.stringify(resume, null, 2)}

Return JSON:
{
  "resume": <updated ResumeDocument preserving IDs and untouched sections>,
  "explanation": string (concise summary of what changed),
  "modifiedSections": string[]
}`,
        ThinkingLevel.LOW
      );

      res.json({
        resume: ensureResumeShape(result.resume || {}, resume),
        explanation: result.explanation || "Updated resume according to your instruction.",
        modifiedSections: Array.isArray(result.modifiedSections) ? result.modifiedSections : [],
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Could not apply AI edit.",
      });
    }
  });

  // 8. STANDALONE PROFESSIONAL SUMMARY GENERATOR (5 Variations)
  router.post("/summaries", async (req, res) => {
    try {
      const {
        jobRole = "",
        experienceLevel = "",
        skills = "",
        projects = "",
        education = "",
        interests = "",
        achievements = "",
      } = req.body || {};

      if (!String(jobRole).trim() && !String(skills).trim() && !String(projects).trim()) {
        res.status(400).json({ error: "Please provide at least a target job role, skills, or background details." });
        return;
      }

      const result = await runGeminiJson<{
        variations: Array<{
          style: "concise" | "technical" | "achievement" | "fresher" | "experienced";
          label: string;
          text: string;
          bestFor: string;
        }>;
      }>(
        `You are the Metis Professional Summary Generator. Write 5 distinct, natural, human-sounding resume summaries grounded strictly in the user's supplied details.
Avoid clichés ("passionate", "results-driven", "hardworking", "dynamic"). Keep each summary 2–4 sentences.`,
        `CANDIDATE INPUTS:
Target Job Role: ${jobRole}
Experience Level: ${experienceLevel}
Technical Skills: ${skills}
Key Projects: ${projects}
Education: ${education}
Career Interests: ${interests}
Real Achievements: ${achievements}

Return JSON:
{
  "variations": [
    { "style": "concise", "label": "Concise", "text": string, "bestFor": string },
    { "style": "technical", "label": "Technical", "text": string, "bestFor": string },
    { "style": "achievement", "label": "Achievement-Oriented", "text": string, "bestFor": string },
    { "style": "fresher", "label": "Fresher-Focused", "text": string, "bestFor": string },
    { "style": "experienced", "label": "Experienced Professional", "text": string, "bestFor": string }
  ]
}`
      );

      res.json({ variations: Array.isArray(result.variations) ? result.variations : [] });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Summary generation failed.",
      });
    }
  });

  // 9. AI SKILLS RECOMMENDATION ENGINE (Strictly Learning Guidance — Never Auto-Injected)
  router.post("/skills-recommend", async (req, res) => {
    try {
      const resume = req.body?.resume as ServerResumeDocument | undefined;
      const targetRole = String(req.body?.targetRole || resume?.targetRole || "").trim();
      const jobDescription = String(req.body?.jobDescription || "").trim();

      if (!resume && !targetRole) {
        res.status(400).json({ error: "Select a resume or specify a target role for skills recommendations." });
        return;
      }

      const resumeText = resume ? formatResumeAsPlainText(resume) : "No resume provided yet.";
      const result = await runGeminiJson<Record<string, unknown>>(
        `You are the Metis AI Skills Recommendation Engine.
Analyze the candidate's existing skills against the target role and optional job description.
Identify skills they ALREADY have vs skills they should LEARN next (technologies, core concepts, certifications, and hands-on project ideas to build proof).
NEVER tell the user to add skills they do not possess to their resume.`,
        `TARGET ROLE: ${targetRole || "Software Engineer"}
JOB DESCRIPTION (optional): ${jobDescription.slice(0, 8000) || "None provided"}

CANDIDATE RESUME:
${resumeText.slice(0, 14000)}

Return JSON:
{
  "targetRole": string,
  "existingRelevantSkills": string[],
  "missingRequiredSkills": [{ "skill": string, "reason": string, "priority": "high"|"medium" }],
  "recommendedTechnologies": [{ "name": string, "category": string, "why": string }],
  "coreConcepts": [{ "concept": string, "applicationTip": string }],
  "recommendedCertifications": [{ "name": string, "provider": string, "relevance": string }],
  "projectIdeas": [{ "title": string, "skillsPracticed": string[], "scope": string }],
  "note": string (explicit reminder that unverified skills are learning goals and should only be added to a resume after building real hands-on experience)
}`
      );

      res.json({ recommendations: result });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Skills recommendation failed.",
      });
    }
  });

  // 10. AI COVER LETTER GENERATOR (5 Tones, Zero Fabrication)
  router.post("/cover-letter", async (req, res) => {
    try {
      const resume = req.body?.resume as ServerResumeDocument | undefined;
      const jobDescription = String(req.body?.jobDescription || "").trim();
      const companyName = String(req.body?.companyName || "").trim();
      const targetRole = String(req.body?.targetRole || resume?.targetRole || "").trim();
      const relevantExperience = String(req.body?.relevantExperience || "").trim();
      const specificAchievements = String(req.body?.specificAchievements || "").trim();
      const tone = String(req.body?.tone || "professional").trim();

      if (!targetRole && !jobDescription) {
        res.status(400).json({ error: "Provide at least a target job role or job description." });
        return;
      }

      const resumeText = resume ? formatResumeAsPlainText(resume) : "";
      const result = await runGeminiJson<{
        title: string;
        content: string;
        highlightsUsed: string[];
      }>(
        `You are the Metis AI Cover Letter Generator. Write an authentic, tailored, human-sounding cover letter matching the requested tone (${tone}).
Structure:
1. Concise, compelling opening stating the role and why the candidate's real background aligns.
2. Concrete qualifications & relevant experience/projects drawn strictly from the candidate's resume and notes.
3. Alignment with key job requirements.
4. Confident, polite closing statement.

STRICT RULES:
- NEVER invent company products, awards, or facts not provided in the job description.
- NEVER fabricate candidate experience, degrees, or metrics.
- Avoid robotic templates like "I am writing to express my utmost enthusiasm...".`,
        `COMPANY NAME: ${companyName || "[Company Name]"}
TARGET ROLE: ${targetRole || "Open Position"}
TONE: ${tone} (options: professional, formal, concise, confident, entry_level)
EXTRA EXPERIENCE NOTES: ${relevantExperience || "None"}
SPECIFIC ACHIEVEMENTS TO HIGHLIGHT: ${specificAchievements || "None"}

JOB DESCRIPTION:
${jobDescription.slice(0, 10000) || "None provided"}

CANDIDATE RESUME:
${resumeText.slice(0, 14000) || "No resume attached"}

Return JSON:
{
  "title": string (e.g. "Cover Letter — <Role> at <Company>"),
  "content": string (full formatted plain-text cover letter with clean paragraph breaks using \\n\\n),
  "highlightsUsed": string[] (3-4 real candidate facts woven into the letter)
}`
      );

      res.json({
        coverLetter: {
          id: `cl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          title: result.title || `Cover Letter — ${targetRole || "Role"}`,
          companyName,
          targetRole,
          tone,
          content: result.content || "",
          resumeId: resume?.id,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
        highlightsUsed: result.highlightsUsed || [],
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Cover letter generation failed.",
      });
    }
  });

  // 11. AI INTERVIEW PREPARATION GENERATOR
  router.post("/interview-prep", async (req, res) => {
    try {
      const resume = req.body?.resume as ServerResumeDocument | undefined;
      const jobDescription = String(req.body?.jobDescription || "").trim();
      const targetRole = String(req.body?.targetRole || resume?.targetRole || "Software Engineer").trim();
      const focusCategories = Array.isArray(req.body?.categories)
        ? req.body.categories
        : ["technical", "hr", "project", "dsa", "programming", "technology"];

      const resumeText = resume ? formatResumeAsPlainText(resume) : "";
      const result = await runGeminiJson<{
        questions: Array<{
          id: string;
          category: "technical" | "hr" | "project" | "dsa" | "programming" | "technology";
          difficulty: "foundational" | "intermediate" | "advanced";
          question: string;
          whyAsked: string;
          suggestedAnswer: string;
          keyPoints: string[];
        }>;
        preparationChecklist: string[];
      }>(
        `You are the Metis AI Interview Coach. Generate 12 targeted, high-value interview questions grounded in the candidate's actual resume projects, listed technologies, and target role.
Cover these categories: ${focusCategories.join(", ")}.
Provide thoughtful, realistic suggested answers and concise talking points—never fabricate candidate project facts.`,
        `TARGET ROLE: ${targetRole}
JOB DESCRIPTION (optional): ${jobDescription.slice(0, 8000) || "None"}

CANDIDATE RESUME:
${resumeText.slice(0, 14000) || "No resume provided"}

Return JSON:
{
  "questions": [
    {
      "id": "q_1",
      "category": "technical"|"hr"|"project"|"dsa"|"programming"|"technology",
      "difficulty": "foundational"|"intermediate"|"advanced",
      "question": string,
      "whyAsked": string,
      "suggestedAnswer": string,
      "keyPoints": string[]
    }
  ],
  "preparationChecklist": string[] (5 concrete prep steps tailored to this candidate)
}`,
        ThinkingLevel.MEDIUM
      );

      res.json({
        prep: {
          targetRole,
          questions: Array.isArray(result.questions) ? result.questions : [],
          preparationChecklist: Array.isArray(result.preparationChecklist)
            ? result.preparationChecklist
            : [],
          disclaimer:
            "Practice & Preparation Aid: Questions and feedback are tailored for practice and do not represent a specific employer's rubric or predict hiring decisions.",
        },
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Interview question generation failed.",
      });
    }
  });

  // 12. MOCK INTERVIEW ANSWER EVALUATOR
  router.post("/interview-evaluate", async (req, res) => {
    try {
      const question = String(req.body?.question || "").trim();
      const userAnswer = String(req.body?.userAnswer || "").trim();
      const targetRole = String(req.body?.targetRole || "Software Engineer").trim();
      const resumeSummary = String(req.body?.resumeSummary || "").trim();

      if (!question || !userAnswer) {
        res.status(400).json({ error: "Both the interview question and your response are required." });
        return;
      }

      const evaluation = await runGeminiJson<Record<string, unknown>>(
        `You are a constructive, encouraging, senior technical interviewer evaluating a practice answer.
Evaluate across 4 dimensions: technicalAccuracy, clarity, completeness, communication (each rated "Strong" | "Developing" | "Needs Work" with specific constructive feedback).
NEVER present subjective feedback as a hiring prediction or guarantee.`,
        `TARGET ROLE: ${targetRole}
CANDIDATE BACKGROUND CONTEXT: ${resumeSummary.slice(0, 2000) || "N/A"}
INTERVIEW QUESTION: ${question}
CANDIDATE'S ANSWER: ${userAnswer.slice(0, 6000)}

Return JSON:
{
  "technicalAccuracy": { "rating": "Strong"|"Developing"|"Needs Work", "feedback": string },
  "clarity": { "rating": "Strong"|"Developing"|"Needs Work", "feedback": string },
  "completeness": { "rating": "Strong"|"Developing"|"Needs Work", "feedback": string },
  "communication": { "rating": "Strong"|"Developing"|"Needs Work", "feedback": string },
  "strengths": string[],
  "improvements": string[],
  "sampleStrongAnswer": string
}`
      );

      res.json({
        evaluation: {
          ...evaluation,
          disclaimer:
            "Constructive Practice Feedback Only: These ratings highlight areas to strengthen during preparation and are not a hiring prediction.",
        },
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Could not evaluate mock interview answer.",
      });
    }
  });

  // 13. VERIFIED RESUME EXPORT (PDF, DOCX, TXT) — Pre-Validated Binary Integrity Gate
  router.post("/export", async (req, res) => {
    try {
      const resume = req.body?.resume as ServerResumeDocument | undefined;
      const format = String(req.body?.format || "pdf").toLowerCase();
      if (!resume) {
        res.status(400).json({ error: "Resume payload is required for export." });
        return;
      }
      if (!["pdf", "docx", "txt"].includes(format)) {
        res.status(400).json({ error: "Unsupported export format. Choose PDF, DOCX, or TXT." });
        return;
      }

      let exported: { buffer: Buffer; validation: Awaited<ReturnType<typeof exportResumeToPdf>>["validation"]; fileName: string };
      let mimeType: string;

      if (format === "pdf") {
        exported = await exportResumeToPdf(resume);
        mimeType = "application/pdf";
      } else if (format === "docx") {
        exported = await exportResumeToDocx(resume);
        mimeType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
      } else {
        exported = await exportResumeToTxt(resume);
        mimeType = "text/plain; charset=utf-8";
      }

      res.json({
        fileName: exported.fileName,
        format,
        mimeType,
        sizeBytes: exported.buffer.length,
        base64: exported.buffer.toString("base64"),
        validation: exported.validation,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Resume export failed.",
      });
    }
  });

  // 14. VERIFIED COVER LETTER EXPORT (PDF, DOCX)
  router.post("/export-cover-letter", async (req, res) => {
    try {
      const { title = "Cover_Letter", senderName = "", senderContact = "", content = "", format = "pdf" } =
        req.body || {};
      if (!String(content).trim()) {
        res.status(400).json({ error: "Cover letter content is required for export." });
        return;
      }
      const fmt = String(format).toLowerCase();
      if (fmt !== "pdf" && fmt !== "docx") {
        res.status(400).json({ error: "Cover letter export supports PDF and DOCX." });
        return;
      }
      const exported =
        fmt === "pdf"
          ? await exportCoverLetterToPdf({ title, senderName, senderContact, content })
          : await exportCoverLetterToDocx({ title, senderName, senderContact, content });

      res.json({
        fileName: exported.fileName,
        format: fmt,
        mimeType:
          fmt === "pdf"
            ? "application/pdf"
            : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        sizeBytes: exported.buffer.length,
        base64: exported.buffer.toString("base64"),
        validation: exported.validation,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Cover letter export failed.",
      });
    }
  });

  return router;
}
