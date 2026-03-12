import { NextRequest, NextResponse } from "next/server";
import { generateModelText, parseModelJson } from "@/lib/ai/client";
import { AISettings } from "@/lib/ai/config";

interface JDCluster {
    name: string;
    skills: { name: string; matched: boolean }[];
    coverageScore: number;
}

// POST /api/jd/analyze — Parses a JD and returns competency clusters + gap analysis
export async function POST(request: NextRequest) {
    try {
        const { jdText, resume, aiSettings } = (await request.json()) as {
            jdText: string;
            resume: {
                skills?: Array<{ name: string }>;
                vault?: Array<{ bullets?: Array<{ skills?: string[] }> }>;
            };
            aiSettings?: Partial<AISettings>;
        };

        if (!jdText?.trim()) {
            return NextResponse.json(
                { error: "No JD text provided" },
                { status: 400 }
            );
        }

        const keywords = extractKeywords(jdText);
        const resumeSkills = new Set(
            (resume?.skills || []).map((s: { name: string }) => s.name.toLowerCase())
        );

        // Also gather skills from vault bullets
        const bulletSkills = new Set<string>();
        for (const entry of resume?.vault || []) {
            for (const bullet of entry.bullets || []) {
                for (const skill of bullet.skills || []) {
                    bulletSkills.add(skill.toLowerCase());
                }
            }
        }
        const allUserSkills = new Set([...resumeSkills, ...bulletSkills]);

        const deterministicClusters = [
            {
                name: "Programming Languages",
                skills: keywords
                    .filter((k) => PROGRAMMING_LANGUAGES.has(k.toLowerCase()))
                    .map((k) => ({
                        name: k,
                        matched: allUserSkills.has(k.toLowerCase()),
                    })),
                coverageScore: 0,
            },
            {
                name: "Frameworks & Tools",
                skills: keywords
                    .filter((k) => FRAMEWORKS.has(k.toLowerCase()))
                    .map((k) => ({
                        name: k,
                        matched: allUserSkills.has(k.toLowerCase()),
                    })),
                coverageScore: 0,
            },
            {
                name: "Cloud & Infrastructure",
                skills: keywords
                    .filter((k) => CLOUD.has(k.toLowerCase()))
                    .map((k) => ({
                        name: k,
                        matched: allUserSkills.has(k.toLowerCase()),
                    })),
                coverageScore: 0,
            },
            {
                name: "Other Requirements",
                skills: keywords
                    .filter(
                        (k) =>
                            !PROGRAMMING_LANGUAGES.has(k.toLowerCase()) &&
                            !FRAMEWORKS.has(k.toLowerCase()) &&
                            !CLOUD.has(k.toLowerCase())
                    )
                    .map((k) => ({
                        name: k,
                        matched: allUserSkills.has(k.toLowerCase()),
                    })),
                coverageScore: 0,
            },
        ].filter((c) => c.skills.length > 0);

        for (const cluster of deterministicClusters) {
            const matched = cluster.skills.filter((s) => s.matched).length;
            cluster.coverageScore =
                cluster.skills.length > 0 ? matched / cluster.skills.length : 0;
        }

        try {
            const prompt = `You are an expert recruiter and resume strategist.
Analyze this job description and compare it with the user's current skills.

Job description:
${jdText}

Current resume skills:
${JSON.stringify(Array.from(allUserSkills), null, 2)}

Return valid JSON only in this shape:
{
  "clusters": [
    {
      "name": "short cluster label",
      "skills": [
        { "name": "skill keyword", "matched": true }
      ],
      "coverageScore": 0.0
    }
  ]
}

Rules:
- Create 3 to 5 competency clusters.
- coverageScore must be between 0 and 1.
- Use concise skill keywords.
- matched must reflect whether the user already has the skill.
- Do not include markdown or extra text.`;

            const responseText = await generateModelText({
                aiSettings,
                prompt,
                jsonMode: true,
            });

            const parsed = parseModelJson<{ clusters?: JDCluster[] }>(responseText);
            const clusters = (parsed.clusters || [])
                .filter((cluster) => cluster.name && cluster.skills?.length)
                .map((cluster) => ({
                    ...cluster,
                    coverageScore: Math.max(0, Math.min(1, Number(cluster.coverageScore) || 0)),
                }));

            if (clusters.length > 0) {
                return NextResponse.json({ clusters });
            }
        } catch (aiError) {
            console.error("AI JD analysis failed, falling back to deterministic analysis:", aiError);
        }

        return NextResponse.json({ clusters: deterministicClusters });
    } catch (error) {
        console.error("JD analysis error:", error);
        return NextResponse.json(
            { error: "Failed to analyze JD" },
            { status: 500 }
        );
    }
}

// Simple keyword extraction
function extractKeywords(text: string): string[] {
    const words = text.match(/\b[A-Za-z][A-Za-z0-9.#+\-]*\b/g) || [];
    const techTerms = new Set<string>();

    for (const word of words) {
        const lower = word.toLowerCase();
        if (
            PROGRAMMING_LANGUAGES.has(lower) ||
            FRAMEWORKS.has(lower) ||
            CLOUD.has(lower) ||
            OTHER_TECH.has(lower)
        ) {
            // Preserve original casing for display
            techTerms.add(word);
        }
    }

    return Array.from(techTerms);
}

const PROGRAMMING_LANGUAGES = new Set([
    "python", "java", "javascript", "typescript", "go", "golang", "rust",
    "c", "c++", "c#", "ruby", "php", "swift", "kotlin", "scala", "r",
    "sql", "bash", "shell", "perl", "haskell", "elixir", "dart",
]);

const FRAMEWORKS = new Set([
    "react", "angular", "vue", "next.js", "nextjs", "express", "django",
    "flask", "fastapi", "spring", "rails", "node.js", "nodejs",
    "tensorflow", "pytorch", "scikit-learn", "pandas", "numpy",
    "spark", "kafka", "airflow", "dbt", "flink", "hadoop",
    "docker", "kubernetes", "k8s", "terraform", "ansible",
    "graphql", "rest", "grpc", "redux", "svelte",
]);

const CLOUD = new Set([
    "aws", "gcp", "azure", "s3", "ec2", "lambda", "ecs", "eks",
    "rds", "dynamodb", "bigquery", "redshift", "snowflake",
    "databricks", "emr", "glue", "sagemaker", "cloudformation",
    "vercel", "netlify", "heroku", "digitalocean",
]);

const OTHER_TECH = new Set([
    "git", "ci/cd", "jenkins", "github", "gitlab", "jira",
    "agile", "scrum", "microservices", "api", "etl", "elt",
    "data-pipeline", "machine-learning", "deep-learning",
    "nlp", "computer-vision", "devops", "sre", "monitoring",
    "grafana", "prometheus", "elasticsearch", "redis", "mongodb",
    "postgresql", "mysql", "cassandra", "neo4j",
]);
