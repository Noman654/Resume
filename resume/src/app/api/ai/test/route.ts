import { NextRequest, NextResponse } from "next/server";
import { testModelConnection } from "@/lib/ai/client";
import { normalizeAISettings } from "@/lib/ai/config";

export async function POST(request: NextRequest) {
    try {
        const { aiSettings } = await request.json();
        const normalized = normalizeAISettings(aiSettings);
        const response = await testModelConnection(normalized);

        return NextResponse.json({
            ok: true,
            provider: normalized.provider,
            model: normalized.model,
            response,
        });
    } catch (error) {
        const message =
            error instanceof Error ? error.message : "Failed to connect to AI provider";

        return NextResponse.json(
            {
                ok: false,
                error: message,
            },
            { status: 500 }
        );
    }
}
