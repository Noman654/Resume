import { AISettings, normalizeAISettings } from "@/lib/ai/config";

interface GenerateTextOptions {
    aiSettings?: Partial<AISettings> | null;
    prompt: string;
    jsonMode?: boolean;
}

export async function generateModelText({
    aiSettings,
    prompt,
    jsonMode = false,
}: GenerateTextOptions): Promise<string> {
    const settings = normalizeAISettings(aiSettings);
    return settings.provider === "gemini"
        ? generateWithGemini(settings, prompt, jsonMode)
        : generateWithOllama(settings, prompt, jsonMode);
}

export async function testModelConnection(
    aiSettings?: Partial<AISettings> | null
): Promise<string> {
    const response = await generateModelText({
        aiSettings,
        prompt:
            'Reply with exactly this text and nothing else: {"status":"ok","message":"connection healthy"}',
        jsonMode: false,
    });

    return response.trim();
}

export function parseModelJson<T>(raw: string): T {
    const cleaned = raw
        .trim()
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/\s*```$/, "");

    const candidates = [cleaned];
    const objectStart = cleaned.indexOf("{");
    const objectEnd = cleaned.lastIndexOf("}");
    const arrayStart = cleaned.indexOf("[");
    const arrayEnd = cleaned.lastIndexOf("]");

    if (objectStart !== -1 && objectEnd > objectStart) {
        candidates.push(cleaned.slice(objectStart, objectEnd + 1));
    }

    if (arrayStart !== -1 && arrayEnd > arrayStart) {
        candidates.push(cleaned.slice(arrayStart, arrayEnd + 1));
    }

    for (const candidate of candidates) {
        try {
            return JSON.parse(candidate) as T;
        } catch {
            // Try next candidate.
        }
    }

    throw new Error("Model returned invalid JSON");
}

async function generateWithOllama(
    settings: AISettings,
    prompt: string,
    jsonMode: boolean
): Promise<string> {
    const res = await fetch(`${settings.baseUrl.replace(/\/$/, "")}/api/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            model: settings.model,
            prompt,
            stream: false,
            ...(jsonMode ? { format: "json" } : {}),
        }),
    });

    if (!res.ok) {
        throw new Error(`Ollama request failed: ${res.status} ${await res.text()}`);
    }

    const data = (await res.json()) as { response?: string };
    if (!data.response) {
        throw new Error("Ollama returned an empty response");
    }

    return data.response;
}

async function generateWithGemini(
    settings: AISettings,
    prompt: string,
    jsonMode: boolean
): Promise<string> {
    if (!settings.apiKey) {
        throw new Error("Gemini API key is required");
    }

    const endpoint = `${settings.baseUrl.replace(/\/$/, "")}/v1beta/models/${encodeURIComponent(
        settings.model
    )}:generateContent`;

    const res = await fetch(endpoint, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": settings.apiKey,
        },
        body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            ...(jsonMode
                ? { generationConfig: { responseMimeType: "application/json" } }
                : {}),
        }),
    });

    if (!res.ok) {
        throw new Error(`Gemini request failed: ${res.status} ${await res.text()}`);
    }

    const data = (await res.json()) as {
        candidates?: Array<{
            content?: {
                parts?: Array<{ text?: string }>;
            };
        }>;
    };

    const text =
        data.candidates?.[0]?.content?.parts
            ?.map((part) => part.text || "")
            .join("")
            .trim() || "";

    if (!text) {
        throw new Error("Gemini returned an empty response");
    }

    return text;
}
