export type CopilotEditTarget = "json" | "latex" | "both";

export const DEFAULT_COPILOT_EDIT_TARGET: CopilotEditTarget = "json";

export function normalizeCopilotEditTarget(
    value?: string | null
): CopilotEditTarget {
    if (value === "latex" || value === "both") {
        return value;
    }

    return "json";
}

export function getCopilotEditTargetLabel(target: CopilotEditTarget): string {
    switch (target) {
        case "latex":
            return "LaTeX only";
        case "both":
            return "JSON + LaTeX";
        default:
            return "JSON only";
    }
}
