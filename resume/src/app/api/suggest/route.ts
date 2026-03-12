import { NextRequest, NextResponse } from "next/server";
import { generateModelText, parseModelJson } from "@/lib/ai/client";
import { generateBasicTex } from "@/lib/templates/default-template";
import { Resume, ResumeSchema } from "@/lib/schema/resume";
import {
    CopilotEditTarget,
    getCopilotEditTargetLabel,
    normalizeCopilotEditTarget,
} from "@/lib/ai/edit-target";
import { AISettings } from "@/lib/ai/config";

interface SuggestRequestBody {
    message?: string;
    resume?: Resume;
    texContent?: string;
    jdText?: string;
    aiSettings?: Partial<AISettings>;
    editTarget?: string;
}

interface SuggestTrace {
    selectedTarget: CopilotEditTarget;
    effectiveTarget: CopilotEditTarget;
    reason: string | null;
    resumeChanged: boolean;
    texChanged: boolean;
    changedLayers: string[];
    viewHint: string;
}

export async function POST(request: NextRequest) {
    try {
        const {
            message,
            resume,
            texContent = "",
            jdText = "",
            aiSettings,
            editTarget,
        } = (await request.json()) as SuggestRequestBody;

        if (!message?.trim()) {
            return NextResponse.json({ error: "No message provided" }, { status: 400 });
        }

        if (!resume) {
            return NextResponse.json({ error: "No resume provided" }, { status: 400 });
        }

        const selectedTarget = normalizeCopilotEditTarget(editTarget);
        const targetResolution = resolveEffectiveTarget(selectedTarget, message);
        const target = targetResolution.target;

        let updatedResume = resume;
        let updatedTexContent = texContent || generateBasicTex(resume);

        if (target === "json" || target === "both") {
            updatedResume = await suggestResumeJson({
                aiSettings,
                message,
                resume,
                jdText,
            });
        }

        if (target === "json") {
            const resumeChanged = summarizeResumeChanges(resume, updatedResume).totalChanges > 0;
            updatedTexContent = resumeChanged ? generateBasicTex(updatedResume) : texContent;
        }

        if (target === "latex") {
            updatedTexContent = await suggestLatexDocument({
                aiSettings,
                message,
                resume,
                jdText,
                currentTexContent: texContent || generateBasicTex(resume),
            });
        }

        if (target === "both") {
            const baselineTex = generateBasicTex(updatedResume);
            updatedTexContent = await suggestLatexDocument({
                aiSettings,
                message,
                resume: updatedResume,
                jdText,
                currentTexContent: texContent || baselineTex,
                baselineTexContent: baselineTex,
            });
        }

        const resumeChangeSummary = summarizeResumeChanges(resume, updatedResume);
        const resumeChanged = resumeChangeSummary.totalChanges > 0;
        const texChanged = hasVisibleTextChange(texContent, updatedTexContent);
        const changeSummary = mergeChangeSummary(resumeChangeSummary, texChanged);
        const hasChanges = changeSummary.totalChanges > 0;
        const trace = buildTrace({
            selectedTarget,
            effectiveTarget: target,
            reason: targetResolution.reason,
            resumeChanged,
            texChanged,
        });

        return NextResponse.json({
            message: buildResultMessage(hasChanges, changeSummary, trace),
            hasChanges,
            editTarget: selectedTarget,
            effectiveEditTarget: target,
            changeSummary,
            updatedResume,
            updatedTexContent,
            trace,
        });
    } catch (error) {
        console.error("Suggestion error:", error);
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Failed to generate suggestions" },
            { status: 500 }
        );
    }
}

async function suggestResumeJson({
    aiSettings,
    message,
    resume,
    jdText,
}: {
    aiSettings?: Partial<AISettings>;
    message: string;
    resume: Resume;
    jdText: string;
}) {
    const prompt = `You are an expert resume editor operating on structured resume JSON.
The user request is: "${message}"

Current resume JSON:
${JSON.stringify(resume, null, 2)}

${jdText ? `Target job description context:\n${jdText}\n\n` : ""}
Task:
- Modify the JSON directly to satisfy the request.
- Preserve every field, id, section, and piece of information unless the user explicitly asked to remove or rewrite it.
- If the request is about tone, clarity, impact, ATS keywords, or content improvements, update only the necessary fields.
- If the request is primarily about page layout, spacing, two-column design, or LaTeX formatting, leave the JSON unchanged.

Return the full JSON object only.
Do not use markdown fences.
Do not omit unchanged fields.
The output must remain valid for the exact same schema as the input.`;

    const responseText = await generateModelText({
        aiSettings,
        prompt,
        jsonMode: true,
    });

    return ResumeSchema.parse(parseModelJson(responseText));
}

async function suggestLatexDocument({
    aiSettings,
    message,
    resume,
    jdText,
    currentTexContent,
    baselineTexContent,
}: {
    aiSettings?: Partial<AISettings>;
    message: string;
    resume: Resume;
    jdText: string;
    currentTexContent: string;
    baselineTexContent?: string;
}) {
    const prompt = `You are an expert LaTeX resume editor.
The user request is: "${message}"

Current resume JSON for semantic reference:
${JSON.stringify(resume, null, 2)}

${jdText ? `Target job description context:\n${jdText}\n\n` : ""}${
        baselineTexContent
            ? `Fresh baseline LaTeX generated from the updated JSON:
${baselineTexContent}

`
            : ""
    }Current LaTeX document:
${currentTexContent}

Task:
- Return the FULL LaTeX document after applying the request.
- Preserve information. Do not drop sections, bullets, contact details, or skills unless the user explicitly asks you to remove them.
- If the user asks for one page, compact spacing, top/bottom space reduction, or a two-column layout, implement that in LaTeX.
- Keep the document valid and compilable.
- If the current document already satisfies the request, return it unchanged.

Output only raw LaTeX. Do not use markdown fences.`;

    const responseText = await generateModelText({
        aiSettings,
        prompt,
        jsonMode: false,
    });

    return stripCodeFences(responseText);
}

function stripCodeFences(raw: string) {
    return raw
        .trim()
        .replace(/^```latex\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/\s*```$/, "")
        .trim();
}

function hasVisibleTextChange(previous: string, next: string) {
    return normalizeText(previous) !== normalizeText(next);
}

function normalizeText(value: string) {
    return value.replace(/\r\n/g, "\n").trim();
}

function mergeChangeSummary(
    resumeSummary: ReturnType<typeof summarizeResumeChanges>,
    texChanged: boolean
) {
    const sections =
        texChanged
            ? [...resumeSummary.sections.filter((section) => section !== "none"), "latex"]
            : resumeSummary.sections;

    return {
        ...resumeSummary,
        latexChanges: texChanged ? 1 : 0,
        totalChanges: resumeSummary.totalChanges + (texChanged ? 1 : 0),
        sections: sections.length > 0 ? sections : ["none"],
    };
}

function buildResultMessage(
    hasChanges: boolean,
    changeSummary: ReturnType<typeof mergeChangeSummary>,
    trace: SuggestTrace
) {
    if (!hasChanges) {
        const reasonText = trace.reason ? ` ${trace.reason}.` : "";
        return `No visible changes were produced for ${getCopilotEditTargetLabel(trace.effectiveTarget).toLowerCase()}.${reasonText} ${trace.viewHint}`.trim();
    }

    const reasonText = trace.reason ? ` ${trace.reason}.` : "";
    return `Applied changes to ${trace.changedLayers.join(" + ")}. Updated ${changeSummary.totalChanges} area${changeSummary.totalChanges === 1 ? "" : "s"} across ${changeSummary.sections.join(", ")}.${reasonText} ${trace.viewHint}`.trim();
}

function resolveEffectiveTarget(
    selectedTarget: CopilotEditTarget,
    message: string
) {
    if (selectedTarget !== "both") {
        return { target: selectedTarget, reason: null };
    }

    const asksForLatexOnly =
        /\b(?:latex|tex|source|preview)\b/i.test(message) &&
        !/\b(?:json|details?)\b/i.test(message);
    const asksForJsonOnly =
        /\b(?:json|details?)\b/i.test(message) &&
        !/\b(?:latex|tex|source|preview)\b/i.test(message);

    if (asksForLatexOnly) {
        return {
            target: "latex" as const,
            reason: "Interpreted your prompt as LaTeX-only because you explicitly referenced LaTeX/source",
        };
    }

    if (asksForJsonOnly) {
        return {
            target: "json" as const,
            reason: "Interpreted your prompt as JSON-only because you explicitly referenced Details/JSON",
        };
    }

    return { target: selectedTarget, reason: null };
}

function buildTrace({
    selectedTarget,
    effectiveTarget,
    reason,
    resumeChanged,
    texChanged,
}: {
    selectedTarget: CopilotEditTarget;
    effectiveTarget: CopilotEditTarget;
    reason: string | null;
    resumeChanged: boolean;
    texChanged: boolean;
}): SuggestTrace {
    const changedLayers = [];
    if (resumeChanged) changedLayers.push("Details/JSON");
    if (texChanged) changedLayers.push("Source/LaTeX");

    return {
        selectedTarget,
        effectiveTarget,
        reason,
        resumeChanged,
        texChanged,
        changedLayers: changedLayers.length > 0 ? changedLayers : ["nothing visible"],
        viewHint: resumeChanged && texChanged
            ? "Check Details for structured edits, then open Source or recompile Preview for layout changes."
            : texChanged
              ? "Details did not change. Open Source, then recompile Preview."
              : resumeChanged
                ? "Check the Details tab for the visible changes."
                : "Try being more specific about whether you want Details, Source, or both changed.",
    };
}

function summarizeResumeChanges(
    previousResume: Record<string, unknown>,
    nextResume: Record<string, unknown>
) {
    let profileChanges = 0;
    let bulletChanges = 0;
    let entryChanges = 0;
    let skillChanges = 0;

    const previousProfile = (previousResume.profile ?? {}) as Record<string, unknown>;
    const nextProfile = (nextResume.profile ?? {}) as Record<string, unknown>;

    for (const key of new Set([...Object.keys(previousProfile), ...Object.keys(nextProfile)])) {
        if (JSON.stringify(previousProfile[key]) !== JSON.stringify(nextProfile[key])) {
            profileChanges += 1;
        }
    }

    const previousVault = Array.isArray(previousResume.vault) ? previousResume.vault : [];
    const nextVault = Array.isArray(nextResume.vault) ? nextResume.vault : [];

    const previousEntryMap = new Map(
        previousVault.map((entry) => [String((entry as { id?: string }).id || ""), entry])
    );

    for (const entry of nextVault) {
        const typedEntry = entry as {
            id?: string;
            company?: string;
            role?: string;
            start_date?: string;
            end_date?: string;
            bullets?: Array<{ id?: string; text?: string }>;
        };
        const previousEntry = previousEntryMap.get(String(typedEntry.id || "")) as
            | typeof typedEntry
            | undefined;

        if (!previousEntry) {
            entryChanges += 1;
            bulletChanges += typedEntry.bullets?.length || 0;
            continue;
        }

        if (
            previousEntry.company !== typedEntry.company ||
            previousEntry.role !== typedEntry.role ||
            previousEntry.start_date !== typedEntry.start_date ||
            previousEntry.end_date !== typedEntry.end_date
        ) {
            entryChanges += 1;
        }

        const previousBulletMap = new Map(
            (previousEntry.bullets || []).map((bullet) => [String(bullet.id || ""), bullet.text || ""])
        );

        for (const bullet of typedEntry.bullets || []) {
            const currentText = bullet.text || "";
            if (previousBulletMap.get(String(bullet.id || "")) !== currentText) {
                bulletChanges += 1;
            }
        }
    }

    const previousSkills = JSON.stringify(previousResume.skills ?? []);
    const nextSkills = JSON.stringify(nextResume.skills ?? []);
    if (previousSkills !== nextSkills) {
        const previousSkillCount = Array.isArray(previousResume.skills) ? previousResume.skills.length : 0;
        const nextSkillCount = Array.isArray(nextResume.skills) ? nextResume.skills.length : 0;
        skillChanges = Math.max(1, Math.abs(nextSkillCount - previousSkillCount));
    }

    const sections = [];
    if (profileChanges > 0) sections.push("profile");
    if (entryChanges > 0) sections.push("entries");
    if (bulletChanges > 0) sections.push("bullets");
    if (skillChanges > 0) sections.push("skills");

    return {
        profileChanges,
        entryChanges,
        bulletChanges,
        skillChanges,
        totalChanges: profileChanges + entryChanges + bulletChanges + skillChanges,
        sections: sections.length > 0 ? sections : ["none"],
    };
}
