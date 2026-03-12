export type AIProvider = "ollama" | "gemini";

export interface AISettings {
    provider: AIProvider;
    model: string;
    apiKey: string;
    baseUrl: string;
}

export const DEFAULT_OLLAMA_SETTINGS: AISettings = {
    provider: "ollama",
    model: "llama3.1:8b",
    apiKey: "",
    baseUrl: "http://localhost:11434",
};

export const DEFAULT_GEMINI_SETTINGS: AISettings = {
    provider: "gemini",
    model: "gemini-2.5-flash",
    apiKey: "",
    baseUrl: "https://generativelanguage.googleapis.com",
};

export const DEFAULT_AI_SETTINGS = DEFAULT_OLLAMA_SETTINGS;

export function normalizeAISettings(input?: Partial<AISettings> | null): AISettings {
    const provider = input?.provider === "gemini" ? "gemini" : "ollama";
    const defaults =
        provider === "gemini" ? DEFAULT_GEMINI_SETTINGS : DEFAULT_OLLAMA_SETTINGS;

    return {
        provider,
        model: input?.model?.trim() || defaults.model,
        apiKey: input?.apiKey?.trim() || "",
        baseUrl: input?.baseUrl?.trim() || defaults.baseUrl,
    };
}
