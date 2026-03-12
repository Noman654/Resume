"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { Panel, Group, Separator } from "react-resizable-panels";
import styles from "./editor.module.css";
import { LeftPane } from "@/components/editor/LeftPane";
import { CenterPane } from "@/components/editor/CenterPane";
import { RightPane } from "@/components/editor/RightPane";
import { loadState, saveState, AppState } from "@/lib/store/resume-store";

export default function EditorPage() {
    const router = useRouter();
    const [state, setState] = useState<AppState | null>(null);
    const autosaveTimerRef = useRef<NodeJS.Timeout | null>(null);
    const DEFAULT_LAYOUT = {
        "left-pane": 22,
        "center-pane": 48,
        "right-pane": 30,
    } as const;

    // Load state on mount
    useEffect(() => {
        const loaded = loadState();
        if (!loaded.texContent && !loaded.resume.vault.length) {
            router.push("/");
            return;
        }
        if (!loaded.liveResumeJson) {
            loaded.liveResumeJson = JSON.stringify(loaded.resume);
        }
        if (!loaded.liveTexContent) {
            loaded.liveTexContent = loaded.texContent;
        }
        setState(loaded);
    }, [router]);

    // Autosave every 5 seconds when dirty
    useEffect(() => {
        if (!state?.isDirty) return;
        if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = setTimeout(() => {
            saveState(state);
            setState((prev) => (prev ? { ...prev, isDirty: false } : prev));
        }, 5000);
        return () => {
            if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
        };
    }, [state]);

    // Save on beforeunload
    useEffect(() => {
        const handleUnload = () => {
            if (state) saveState(state);
        };
        window.addEventListener("beforeunload", handleUnload);
        return () => window.removeEventListener("beforeunload", handleUnload);
    }, [state]);

    const updateState = useCallback((updates: Partial<AppState>) => {
        setState((prev) => {
            if (!prev) return prev;
            const next = { ...prev, ...updates, isDirty: true };
            const texChanged =
                updates.texContent !== undefined && updates.texContent !== prev.texContent;
            const activeVersionId =
                updates.activeVersionId !== undefined
                    ? updates.activeVersionId
                    : prev.activeVersionId;

            if (texChanged) {
                next.compiledPdfUrl = null;
                next.compileErrors = [];
            }

            if (activeVersionId === null) {
                next.liveResumeJson = JSON.stringify(next.resume);
                next.liveTexContent = next.texContent;
            }

            return next;
        });
    }, []);

    const viewLiveResume = useCallback(() => {
        setState((prev) => {
            if (!prev) return prev;
            if (prev.activeVersionId === null) return prev;

            return {
                ...prev,
                resume: prev.liveResumeJson ? JSON.parse(prev.liveResumeJson) : prev.resume,
                texContent: prev.liveTexContent ?? prev.texContent,
                activeVersionId: null,
            };
        });
    }, []);

    const viewVersion = useCallback((versionId: string) => {
        setState((prev) => {
            if (!prev) return prev;
            const version = prev.versions.find((ver) => ver.id === versionId);
            if (!version) return prev;

            return {
                ...prev,
                liveResumeJson:
                    prev.activeVersionId === null
                        ? JSON.stringify(prev.resume)
                        : prev.liveResumeJson,
                liveTexContent:
                    prev.activeVersionId === null ? prev.texContent : prev.liveTexContent,
                resume: JSON.parse(version.resumeJson),
                texContent: version.texContent,
                activeVersionId: versionId,
            };
        });
    }, []);

    const handleExport = useCallback(async () => {
        if (!state) return;
        try {
            const res = await fetch("/api/export", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    texContent: state.texContent,
                    resume: state.resume,
                }),
            });
            if (!res.ok) throw new Error("Export failed");
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `resume-${state.resume.profile.name || "export"}.zip`;
            a.click();
            URL.revokeObjectURL(url);
        } catch (err) {
            console.error("Export error:", err);
            alert("Export failed. Please try again.");
        }
    }, [state]);

    if (!state) {
        return (
            <div className={styles.editorLayout}>
                <div
                    style={{
                        flex: 1,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                    }}
                >
                    <div style={{ textAlign: "center", color: "var(--text-tertiary)" }}>
                        Loading editor...
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className={styles.editorLayout}>
            {/* Header */}
            <header className={styles.editorHeader}>
                <div className={styles.headerLeft}>
                    <button
                        className={styles.backButton}
                        onClick={() => {
                            saveState(state);
                            router.push("/");
                        }}
                    >
                        ← Home
                    </button>
                    <div className={styles.resumeIdentity}>
                        <div className={styles.resumeName}>
                            <span
                                className={`${styles.saveIndicator} ${state.isDirty ? styles.dirty : ""}`}
                            />
                            {state.resume.profile.name || "Untitled Resume"}
                        </div>
                        <div className={styles.resumeSubtitle}>
                            Resume operating system for editing, tailoring, and export
                        </div>
                    </div>
                </div>

                <div className={styles.headerCenter}>
                    {state.versions.length > 0 && (
                        <div className={styles.versionTabs}>
                            <button
                                className={`${styles.versionTab} ${state.activeVersionId === null ? styles.active : ""}`}
                                onClick={viewLiveResume}
                            >
                                Current
                            </button>
                            {state.versions.map((v) => (
                                <button
                                    key={v.id}
                                    className={`${styles.versionTab} ${state.activeVersionId === v.id ? styles.active : ""}`}
                                    onClick={() => viewVersion(v.id)}
                                >
                                    {v.name || v.jdTitle || "Version"}
                                </button>
                            ))}
                        </div>
                    )}
                    {state.versions.length === 0 && (
                        <div className={styles.workspaceBadge}>Live workspace</div>
                    )}
                </div>

                <div className={styles.headerRight}>
                    <button className="btn btn-secondary btn-sm" onClick={handleExport}>
                        📦 Export
                    </button>
                    <button
                        className="btn btn-primary btn-sm"
                        onClick={() => saveState(state)}
                    >
                        💾 Save
                    </button>
                </div>
            </header>

            {/* Three-Pane Editor */}
            <div className={styles.panelContainer}>
                <Group
                    orientation="horizontal"
                    id="editor-group"
                    defaultLayout={DEFAULT_LAYOUT}
                    resizeTargetMinimumSize={24}
                    className={styles.panelGroup}
                    style={{ flex: 1, width: "100%", minHeight: 0 }}
                >
                    {/* Left Pane — Context */}
                    <Panel
                        defaultSize="22%"
                        minSize="15%"
                        maxSize="35%"
                        id="left-pane"
                        className={styles.panelShell}
                    >
                        <LeftPane state={state} updateState={updateState} />
                    </Panel>
                    <Separator className={styles.resizeHandle}>
                        <div className={styles.resizeHandleGrip} />
                    </Separator>

                    {/* Center Pane — Source + Preview */}
                    <Panel
                        defaultSize="48%"
                        minSize="30%"
                        id="center-pane"
                        className={styles.panelShell}
                    >
                        <CenterPane state={state} updateState={updateState} />
                    </Panel>
                    <Separator className={styles.resizeHandle}>
                        <div className={styles.resizeHandleGrip} />
                    </Separator>

                    {/* Right Pane — Intelligence */}
                    <Panel
                        defaultSize="30%"
                        minSize="20%"
                        maxSize="40%"
                        id="right-pane"
                        className={styles.panelShell}
                    >
                        <RightPane state={state} updateState={updateState} />
                    </Panel>
                </Group>
            </div>
        </div>
    );
}
