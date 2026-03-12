import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import os from "os";
import { execFile } from "child_process";
import util from "util";

const execFileAsync = util.promisify(execFile);

// POST /api/compile — Compiles LaTeX to PDF using tectonic
export async function POST(request: NextRequest) {
    let tempDir = "";
    try {
        const { texContent } = await request.json();

        if (!texContent?.trim()) {
            return NextResponse.json(
                { error: "No LaTeX content provided" },
                { status: 400 }
            );
        }

        // Create a unique temporary directory for this compilation
        tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "resume-compile-"));
        const texPath = path.join(tempDir, "resume.tex");
        const pdfPath = path.join(tempDir, "resume.pdf");

        // Write the incoming LaTeX to our temp file
        await fs.writeFile(texPath, texContent, "utf8");

        // Run tectonic. This compiles the file and automatically resolves missing packages online.
        // First run may be slow (~30s) as it downloads TeX packages.
        try {
            await execFileAsync("tectonic", ["--print", texPath], { cwd: tempDir, timeout: 60000 });
        } catch (execError: any) {
            const stdout = execError.stdout || "";
            const stderr = execError.stderr || execError.message || "Unknown compilation error";
            console.error("Tectonic error output:", stderr, stdout);

            // Parse tectonic stderr and stdout for line-level errors
            const lineMatch = stderr.match(/:(\d+):/) || stdout.match(/l\.(\d+)/);
            const lineNum = lineMatch ? parseInt(lineMatch[1], 10) : 0;

            // Try to find the specific undefined control sequence in stdout
            let specificError = "";
            if (stdout.includes("! Undefined control sequence.")) {
                const lines = stdout.split('\n');
                const idx = lines.findIndex((l: string) => l.includes("! Undefined control sequence."));
                if (idx >= 0 && idx + 1 < lines.length) {
                    specificError = "Undefined control sequence: " + lines[idx + 1].trim();
                }
            }

            const message = specificError || stderr.split("\n").filter((l: string) => l.trim()).slice(-3).join(" | ") || "Compilation failed";

            return NextResponse.json(
                {
                    errors: [
                        {
                            line: lineNum,
                            message,
                            severity: "error",
                        },
                    ],
                },
                { status: 422 }
            );
        }

        // Read the resulting PDF
        const pdfBuffer = await fs.readFile(pdfPath);

        // Return the binary buffer with proper PDF headers for the browser iframe
        return new NextResponse(pdfBuffer, {
            status: 200,
            headers: {
                "Content-Type": "application/pdf",
                "Content-Disposition": 'inline; filename="resume.pdf"',
            },
        });
    } catch (error) {
        console.error("Compile error:", error);
        return NextResponse.json(
            { error: "Compilation failed" },
            { status: 500 }
        );
    } finally {
        // Always clean up our temp directories to avoid disk leak
        if (tempDir) {
            try {
                await fs.rm(tempDir, { recursive: true, force: true });
            } catch (cleanupError) {
                console.error("Failed to clean up temp dir:", cleanupError);
            }
        }
    }
}
