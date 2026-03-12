import { NextRequest, NextResponse } from "next/server";

// POST /api/export — Generates a downloadable zip of .tex + .pdf + resume.json
// TODO: Integrate tectonic for PDF compilation before zipping
export async function POST(request: NextRequest) {
    try {
        const { texContent, resume } = await request.json();

        if (!texContent?.trim()) {
            return NextResponse.json(
                { error: "No LaTeX content to export" },
                { status: 400 }
            );
        }

        // For now, return the files individually until we integrate archiver
        // TODO: Use archiver to create a proper zip with .tex + .pdf + resume.json

        // Create a simple text response with the .tex content
        // In production, this would be a zip binary
        const exportData = {
            texContent,
            resumeJson: JSON.stringify(resume, null, 2),
            // pdfBuffer would come from tectonic compilation
        };

        // Return the .tex file for now
        return new NextResponse(texContent, {
            status: 200,
            headers: {
                "Content-Type": "application/x-tex",
                "Content-Disposition": `attachment; filename="resume.tex"`,
            },
        });
    } catch (error) {
        console.error("Export error:", error);
        return NextResponse.json(
            { error: "Export failed" },
            { status: 500 }
        );
    }
}
