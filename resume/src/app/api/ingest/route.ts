import { NextRequest, NextResponse } from "next/server";
import { createEmptyResume, ResumeSchema, type Resume } from "@/lib/schema/resume";
import { generateModelText, parseModelJson } from "@/lib/ai/client";
import { AISettings } from "@/lib/ai/config";
import { generateBasicTex } from "@/lib/templates/default-template";
import pdfParse from "pdf-parse/lib/pdf-parse.js";

// POST /api/ingest — Ingests PDF, text, or .tex and returns resume.json + texContent
export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get("content-type") || "";

    let rawText = "";
    let mode = "text";
    let aiSettings: Partial<AISettings> | undefined;

    if (contentType.includes("multipart/form-data")) {
      // File upload (PDF or .tex)
      const formData = await request.formData();
      const file = formData.get("file") as File | null;
      mode = (formData.get("mode") as string) || "pdf";
      aiSettings = parseAISettings(formData.get("aiSettings"));

      if (!file) {
        return NextResponse.json({ error: "No file provided" }, { status: 400 });
      }

      if (mode === "tex") {
        // .tex file — read as text directly
        rawText = await file.text();
      } else {
        // PDF — extract text, then send text to the selected AI provider
        const buffer = await file.arrayBuffer();
        const pdf = await pdfParse(Buffer.from(buffer));
        rawText = pdf.text || "";
      }
    } else {
      // JSON body with text
      const body = await request.json();
      rawText = body.text || "";
      mode = body.mode || "text";
      aiSettings = body.aiSettings;
    }

    if (!rawText.trim()) {
      return NextResponse.json(
        { error: "No content to process" },
        { status: 400 }
      );
    }

    // If it's a .tex file, we can use it directly as the LaTeX source
    if (mode === "tex") {
      const resume = createEmptyResume();
      resume.meta.source = "tex_import";
      // TODO: Parse .tex to extract structured data into resume.json
      return NextResponse.json({
        resume,
        texContent: rawText,
      });
    }

    // For PDF/text: Use selected AI provider to extract structured data
    const resume = createEmptyResume();
    resume.meta.source = mode === "pdf" ? "pdf_ingestion" : "manual";

    try {
      const extracted = await parseResumeWithAI(rawText, aiSettings);
      if (extracted) {
        if (extracted.profile) resume.profile = { ...resume.profile, ...extracted.profile };
        if (extracted.vault) resume.vault = extracted.vault;
        if (extracted.skills) resume.skills = extracted.skills;
      } else {
        // Fallback name extraction
        const lines = rawText.split("\n").filter((l) => l.trim());
        if (lines.length > 0) {
          resume.profile.name = lines[0].trim();
        }
      }
    } catch (e) {
      console.error("Error calling ollama:", e);
      // Fallback
      const lines = rawText.split("\n").filter((l) => l.trim());
      if (lines.length > 0) resume.profile.name = lines[0].trim();
    }

    const validatedResult = ResumeSchema.safeParse(resume);
    const validated = validatedResult.success
      ? validatedResult.data
      : buildFallbackResume(rawText, mode === "pdf" ? "pdf_ingestion" : "manual");

    if (!validatedResult.success) {
      console.error("Resume validation failed; using fallback resume:", validatedResult.error.flatten());
    }

    // Generate a LaTeX template populated with the AI-extracted content
    const texContent = generateBasicTex(validated);

    return NextResponse.json({
      resume: validated,
      texContent,
    });
  } catch (error) {
    console.error("Ingestion error:", error);
    return NextResponse.json(
      { error: "Failed to process input" },
      { status: 500 }
    );
  }
}

function buildFallbackResume(
  rawText: string,
  source: Resume["meta"]["source"]
): Resume {
  const resume = createEmptyResume();
  resume.meta.source = source;
  const lines = rawText
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length > 0) {
    resume.profile.name = lines[0];
  }

  return resume;
}

function parseAISettings(value: FormDataEntryValue | null): Partial<AISettings> | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  try {
    return JSON.parse(value) as Partial<AISettings>;
  } catch {
    return undefined;
  }
}

async function parseResumeWithAI(
  rawText: string,
  aiSettings?: Partial<AISettings>
): Promise<Partial<Resume> | null> {
  const prompt = `You are an expert ATS resume parser. Extract the following resume text into a highly structured JSON object.
DO NOT OUTPUT ANYTHING OTHER THAN JSON.
The JSON must follow this precise structure:
{
  "profile": {
    "name": "full name (or empty string)",
    "email": "email (or empty string)",
    "phone": "phone (or empty string)",
    "location": "location (or empty string)",
    "linkedin": "url (or empty string)",
    "github": "url (or empty string)",
    "website": "url (or empty string)"
  },
  "vault": [
    {
      "id": "unique_string",
      "type": "experience" | "education" | "project" | "certification",
      "company": "Company Name (or Institution)",
      "role": "Job Title (or Degree)",
      "start_date": "MM/YYYY",
      "end_date": "MM/YYYY or Present",
      "bullets": [
        {
          "id": "unique_string",
          "text": "Detailed bullet point text",
          "skills": ["skill1", "skill2"],
          "metrics": [{"value": "20", "unit": "%", "context": "increased sales"}],
          "quantified": true
        }
      ]
    }
  ],
  "skills": [
    {
      "id": "unique_string",
      "name": "Skill Name",
      "category": "language/framework/tool",
      "level": "beginner/intermediate/advanced/expert"
    }
  ]
}

Make sure to generate unique IDs for everything.
Ignore standard boilerplate. Focus on extracting valid details from this text:
---
${rawText.substring(0, 12000)}
---
OUTPUT ONLY VALID JSON:`;

  try {
    const responseText = await generateModelText({
      aiSettings,
      prompt,
      jsonMode: true,
    });

    return parseModelJson<Partial<Resume>>(responseText);
  } catch (error) {
    console.error("Failed to parse resume with AI provider:", error);
    return null;
  }
}
