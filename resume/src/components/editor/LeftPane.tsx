"use client";

import { useState, useCallback } from "react";
import styles from "@/app/editor/editor.module.css";
import { AppState } from "@/lib/store/resume-store";

interface LeftPaneProps {
    state: AppState;
    updateState: (updates: Partial<AppState>) => void;
}

interface CompetencyCluster {
    name: string;
    skills: { name: string; matched: boolean }[];
    coverageScore: number;
}

export function LeftPane({ state, updateState }: LeftPaneProps) {
    const [jdText, setJdText] = useState(state.jdText || "");
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [clusters, setClusters] = useState<CompetencyCluster[]>([]);

    const handleAnalyze = useCallback(async () => {
        if (!jdText.trim()) return;

        setIsAnalyzing(true);
        updateState({ jdText });

        try {
            const res = await fetch("/api/jd/analyze", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    jdText,
                    resume: state.resume,
                    aiSettings: state.aiSettings,
                }),
            });

            if (!res.ok) throw new Error("Analysis failed");
            const data = await res.json();
            setClusters(data.clusters || []);
        } catch (err) {
            console.error("JD analysis error:", err);
        } finally {
            setIsAnalyzing(false);
        }
    }, [jdText, state.aiSettings, state.resume, updateState]);

    const getScoreColor = (score: number) => {
        if (score >= 0.7) return "badge-success";
        if (score >= 0.4) return "badge-warning";
        return "badge-danger";
    };

    return (
        <div className={styles.leftPane}>
            <div className={styles.panelHeader}>
                <div className={styles.panelTitle}>🎯 Job Context</div>
                {clusters.length > 0 && (
                    <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                            setClusters([]);
                            setJdText("");
                            updateState({ jdText: "" });
                        }}
                    >
                        Clear
                    </button>
                )}
            </div>

            <div className={styles.leftPaneContent}>
                <div className={styles.paneIntro}>
                    <div className={styles.paneIntroEyebrow}>Positioning brief</div>
                    <div className={styles.paneIntroTitle}>Anchor the resume to a real target.</div>
                    <div className={styles.paneIntroBody}>
                        Paste the role description, priorities, and must-have keywords.
                        This workspace will map the gap before you rewrite anything.
                    </div>
                </div>

                {/* JD Input */}
                <textarea
                    className={styles.jdInput}
                    placeholder="Paste a job description here to get AI-powered gap analysis and tailored suggestions..."
                    value={jdText}
                    onChange={(e) => setJdText(e.target.value)}
                />
                <button
                    className={`btn btn-primary ${styles.analyzeBtn}`}
                    onClick={handleAnalyze}
                    disabled={!jdText.trim() || isAnalyzing}
                >
                    {isAnalyzing ? "⏳ Analyzing..." : "🔍 Analyze JD"}
                </button>

                {/* Gap Analysis Results */}
                {clusters.length > 0 && (
                    <div className={styles.gapSection}>
                        <div className={styles.gapSectionTitle}>
                            Competency Clusters
                        </div>
                        {clusters.map((cluster, i) => (
                            <div key={i} className={styles.clusterCard}>
                                <div className={styles.clusterHeader}>
                                    <span className={styles.clusterName}>{cluster.name}</span>
                                    <span
                                        className={`badge ${getScoreColor(cluster.coverageScore)} ${styles.clusterScore}`}
                                    >
                                        {Math.round(cluster.coverageScore * 100)}%
                                    </span>
                                </div>
                                <div className={styles.clusterSkills}>
                                    {cluster.skills.map((skill, j) => (
                                        <span
                                            key={j}
                                            className={`${styles.skillTag} ${skill.matched ? styles.matched : styles.missing}`}
                                        >
                                            {skill.name}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* Empty state when no JD */}
                {!clusters.length && !jdText.trim() && (
                    <div className={styles.emptyState}>
                        <div className={styles.emptyStateIcon}>📋</div>
                        <div className={styles.emptyStateTitle}>
                            No Job Description Yet
                        </div>
                        <div className={styles.emptyStateDesc}>
                            Paste a JD above to see competency clusters, skill gaps, and
                            get AI-powered suggestions to tailor your resume.
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
