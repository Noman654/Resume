"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import styles from "@/app/editor/editor.module.css";
import { AppState } from "@/lib/store/resume-store";
import { Patch, PatchHistoryEntry } from "@/lib/schema/patch";
import { createId } from "@/lib/utils/id";
import { CopilotEditTarget, getCopilotEditTargetLabel } from "@/lib/ai/edit-target";

interface RightPaneProps {
    state: AppState;
    updateState: (updates: Partial<AppState>) => void;
}

interface ChatMessage {
    id: string;
    role: "user" | "assistant";
    content: string;
    timestamp: string;
}

interface SuggestTrace {
    resumeChanged?: boolean;
    texChanged?: boolean;
}

const QUICK_ACTIONS = [
    { icon: "💪", label: "Improve Bullets", prompt: "Improve all bullet points to be more impactful with stronger action verbs and quantified results" },
    { icon: "📊", label: "Add Metrics", prompt: "Add quantifiable metrics and numbers to bullet points that are currently missing them" },
    { icon: "🎯", label: "Tailor for JD", prompt: "Tailor my resume to better match the job description pasted in the left pane" },
    { icon: "✍️", label: "Fix Grammar", prompt: "Fix any grammar or spelling issues throughout the resume" },
    { icon: "🔑", label: "Add Keywords", prompt: "Add relevant industry keywords to improve ATS compatibility" },
    { icon: "📝", label: "Shorten", prompt: "Make all bullet points more concise while keeping the impact" },
];

const EDIT_TARGET_OPTIONS: Array<{
    value: CopilotEditTarget;
    label: string;
    caption: string;
}> = [
    { value: "json", label: "JSON", caption: "Safe content edits" },
    { value: "latex", label: "LaTeX", caption: "Raw layout control" },
    { value: "both", label: "Both", caption: "Content and format" },
];

export function RightPane({ state, updateState }: RightPaneProps) {
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [inputText, setInputText] = useState("");
    const [isGenerating, setIsGenerating] = useState(false);
    const [showSuggestions, setShowSuggestions] = useState(true);
    const [showModelConfig, setShowModelConfig] = useState(false);
    const [isTestingConnection, setIsTestingConnection] = useState(false);
    const [connectionMessage, setConnectionMessage] = useState("");
    const [connectionStatus, setConnectionStatus] = useState<"idle" | "success" | "error">("idle");
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const chatScrollRef = useRef<HTMLDivElement>(null);

    // Add welcome message client-side only
    useEffect(() => {
        setMessages([
            {
                id: "welcome",
                role: "assistant",
                content:
                    "👋 Hey! I'm your Resume Copilot. I can help you improve bullets, add metrics, tailor for jobs, and more. Try the quick actions below or just tell me what you want to change!",
                timestamp: new Date().toISOString(),
            },
        ]);
    }, []);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, isGenerating]);

    const handleSend = useCallback(async (overrideText?: string) => {
        const text = (overrideText || inputText).trim();
        if (!text || isGenerating) return;

        const userMessage: ChatMessage = {
            id: createId(),
            role: "user",
            content: text,
            timestamp: new Date().toISOString(),
        };

        setMessages((prev) => [...prev, userMessage]);
        setInputText("");
        setIsGenerating(true);

        try {
            const res = await fetch("/api/suggest", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    message: text,
                    resume: state.resume,
                    texContent: state.texContent,
                    jdText: state.jdText,
                    aiSettings: state.aiSettings,
                    editTarget: state.copilotEditTarget,
                }),
            });

            if (!res.ok) throw new Error("Suggestion failed");
            const data = await res.json();

            const assistantMessage: ChatMessage = {
                id: createId(),
                role: "assistant",
                content: data.message || "✅ Done! I've applied the changes to your resume. Check the Details tab to see the updates.",
                timestamp: new Date().toISOString(),
            };
            setMessages((prev) => [...prev, assistantMessage]);

            // Apply full resume update if returned
            if (data.hasChanges && (data.updatedResume || data.updatedTexContent)) {
                const trace = (data.trace ?? {}) as SuggestTrace;
                const previousVersion = {
                    id: createId(),
                    name:
                        "Before AI " +
                        getCopilotEditTargetLabel(
                            (data.effectiveEditTarget as CopilotEditTarget | undefined) ??
                                state.copilotEditTarget
                        ) +
                        ": " +
                        text.substring(0, 18) +
                        (text.length > 18 ? "..." : ""),
                    createdAt: new Date().toISOString(),
                    resumeJson: JSON.stringify(state.resume),
                    texContent: state.texContent,
                    jdTitle: "Rollback Snapshot",
                };

                updateState({
                    resume: data.updatedResume ?? state.resume,
                    texContent: data.updatedTexContent ?? state.texContent,
                    versions: [...state.versions, previousVersion],
                    activeVersionId: null,
                    centerTab: trace.texChanged && !trace.resumeChanged ? "source" : "details",
                });
            } else if (data.patches?.length > 0) {
                const newPatches: PatchHistoryEntry[] = data.patches.map(
                    (p: Patch) => ({
                        patch: p,
                        applied_at: null,
                        reverted_at: null,
                        status: "pending" as const,
                    })
                );
                updateState({
                    patches: [...state.patches, ...newPatches],
                });
            }
        } catch (err) {
            console.error("Chat error:", err);
            const errorMessage: ChatMessage = {
                id: createId(),
                role: "assistant",
                content:
                    "❌ Sorry, I couldn't process that. Check the selected provider settings and try again.",
                timestamp: new Date().toISOString(),
            };
            setMessages((prev) => [...prev, errorMessage]);
        } finally {
            setIsGenerating(false);
        }
    }, [inputText, isGenerating, state, updateState]);

    const handleApplyPatch = useCallback(
        (patchIndex: number) => {
            const patch = state.patches[patchIndex];
            if (!patch || patch.status !== "pending") return;

            let newTex = state.texContent;
            if (patch.patch.before) {
                newTex = newTex.replace(patch.patch.before, patch.patch.after);
            }

            const newResume = { ...state.resume };
            for (const entry of newResume.vault) {
                for (const bullet of entry.bullets) {
                    if (bullet.id === patch.patch.target_id) {
                        bullet.text = patch.patch.after;
                    }
                }
            }

            const updatedPatches = [...state.patches];
            updatedPatches[patchIndex] = {
                ...patch,
                status: "applied",
                applied_at: new Date().toISOString(),
            };

            updateState({
                texContent: newTex,
                resume: newResume,
                patches: updatedPatches,
            });
        },
        [state, updateState]
    );

    const handleRejectPatch = useCallback(
        (patchIndex: number) => {
            const updatedPatches = [...state.patches];
            updatedPatches[patchIndex] = {
                ...updatedPatches[patchIndex],
                status: "rejected",
            };
            updateState({ patches: updatedPatches });
        },
        [state.patches, updateState]
    );

    const handleRevertPatch = useCallback(
        (patchIndex: number) => {
            const patch = state.patches[patchIndex];
            if (!patch || patch.status !== "applied") return;

            let newTex = state.texContent;
            newTex = newTex.replace(patch.patch.after, patch.patch.before);

            const updatedPatches = [...state.patches];
            updatedPatches[patchIndex] = {
                ...patch,
                status: "reverted",
                reverted_at: new Date().toISOString(),
            };

            updateState({
                texContent: newTex,
                patches: updatedPatches,
            });
        },
        [state, updateState]
    );

    const getConfidenceBadge = (confidence: number) => {
        if (confidence >= 0.8) return "badge-success";
        if (confidence >= 0.5) return "badge-warning";
        return "badge-info";
    };

    const pendingPatches = state.patches.filter((p) => p.status === "pending");
    const visiblePatches = state.patches.filter((p) => p.status !== "rejected");

    const formatTime = (ts: string) => {
        try {
            return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        } catch {
            return "";
        }
    };

    const handleTestConnection = useCallback(async () => {
        setIsTestingConnection(true);
        setConnectionMessage("");
        setConnectionStatus("idle");

        try {
            const res = await fetch("/api/ai/test", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ aiSettings: state.aiSettings }),
            });

            const data = await res.json();
            if (!res.ok || !data.ok) {
                throw new Error(data.error || "Connection test failed");
            }

            setConnectionStatus("success");
            setConnectionMessage(`Connected to ${data.provider}:${data.model}`);
        } catch (error) {
            setConnectionStatus("error");
            setConnectionMessage(
                error instanceof Error ? error.message : "Connection test failed"
            );
        } finally {
            setIsTestingConnection(false);
        }
    }, [state.aiSettings]);

    return (
        <div className={styles.rightPane}>
            {/* Header */}
            <div className={styles.panelHeader}>
                <div className={styles.panelTitle}>
                    🤖 AI Copilot
                    {pendingPatches.length > 0 && (
                        <span className="badge badge-info" style={{ marginLeft: "var(--space-2)" }}>
                            {pendingPatches.length}
                        </span>
                    )}
                </div>
                <div className={styles.panelActions}>
                    <button
                        className={`btn btn-ghost btn-sm ${showModelConfig ? styles.panelToggleActive : ""}`}
                        onClick={() => setShowModelConfig((prev) => !prev)}
                    >
                        {showModelConfig ? "Hide AI" : "AI Settings"}
                    </button>
                    {pendingPatches.length > 1 && (
                        <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => {
                                pendingPatches.forEach((_, i) => {
                                    const realIndex = state.patches.findIndex(
                                        (p) => p === pendingPatches[i]
                                    );
                                    if (realIndex !== -1) handleApplyPatch(realIndex);
                                });
                            }}
                        >
                            ✅ Apply All
                        </button>
                    )}
                </div>
            </div>

            {/* Chat Messages Section */}
            <div className={styles.chatSection}>
                <div className={styles.chatBodyScroll} ref={chatScrollRef}>
                    <div className={styles.copilotSummaryBar}>
                        <div className={styles.copilotSummaryPrimary}>
                            <span className={styles.copilotSummaryLabel}>Live model</span>
                            <span className={styles.copilotSummaryValue}>
                                {state.aiSettings.provider} / {state.aiSettings.model}
                            </span>
                        </div>
                        <div className={styles.copilotSummaryPrimary}>
                            <span className={styles.copilotSummaryLabel}>Edit target</span>
                            <span className={styles.copilotSummaryValue}>
                                {getCopilotEditTargetLabel(state.copilotEditTarget)}
                            </span>
                        </div>
                        {connectionMessage && (
                            <div
                                className={`${styles.connectionStatus} ${
                                    connectionStatus === "success"
                                        ? styles.success
                                        : connectionStatus === "error"
                                          ? styles.error
                                          : ""
                                }`}
                            >
                                {connectionMessage}
                            </div>
                        )}
                    </div>

                    {showModelConfig && (
                        <div className={styles.modelConfigCard}>
                            <div className={styles.modelConfigHeader}>
                                <div>
                                    <div className={styles.modelConfigTitle}>AI Routing</div>
                                    <div className={styles.modelConfigDesc}>
                                        Local Ollama or cloud Gemini, selectable per workspace.
                                    </div>
                                </div>
                                <span className="badge badge-info">{state.aiSettings.provider}</span>
                            </div>

                            <div className={styles.modelConfigActions}>
                                <button
                                    className="btn btn-secondary btn-sm"
                                    onClick={handleTestConnection}
                                    disabled={isTestingConnection}
                                >
                                    {isTestingConnection ? "Testing..." : "Test connection"}
                                </button>
                            </div>

                            <div className={styles.modelConfigGrid}>
                                <div className={`${styles.modelField} ${styles.modelFieldFull}`}>
                                    <label className={styles.modelLabel}>Copilot edit target</label>
                                    <div className={styles.editTargetGrid}>
                                        {EDIT_TARGET_OPTIONS.map((option) => (
                                            <button
                                                key={option.value}
                                                type="button"
                                                className={`${styles.editTargetCard} ${
                                                    state.copilotEditTarget === option.value
                                                        ? styles.editTargetCardActive
                                                        : ""
                                                }`}
                                                onClick={() =>
                                                    updateState({ copilotEditTarget: option.value })
                                                }
                                            >
                                                <span className={styles.editTargetTitle}>
                                                    {option.label}
                                                </span>
                                                <span className={styles.editTargetCaption}>
                                                    {option.caption}
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className={styles.modelField}>
                                    <label className={styles.modelLabel}>Provider</label>
                                    <select
                                        className={styles.modelSelect}
                                        value={state.aiSettings.provider}
                                        onChange={(e) => {
                                            const provider = e.target.value as "ollama" | "gemini";
                                            updateState({
                                                aiSettings: {
                                                    provider,
                                                    model:
                                                        provider === "gemini"
                                                            ? "gemini-2.5-flash"
                                                            : "llama3.1:8b",
                                                    apiKey:
                                                        provider === "gemini"
                                                            ? state.aiSettings.apiKey
                                                            : "",
                                                    baseUrl:
                                                        provider === "gemini"
                                                            ? "https://generativelanguage.googleapis.com"
                                                            : "http://localhost:11434",
                                                },
                                            });
                                        }}
                                    >
                                        <option value="ollama">Ollama</option>
                                        <option value="gemini">Gemini</option>
                                    </select>
                                </div>

                                <div className={styles.modelField}>
                                    <label className={styles.modelLabel}>Model</label>
                                    <input
                                        className={styles.modelInput}
                                        value={state.aiSettings.model}
                                        onChange={(e) =>
                                            updateState({
                                                aiSettings: {
                                                    ...state.aiSettings,
                                                    model: e.target.value,
                                                },
                                            })
                                        }
                                        placeholder={
                                            state.aiSettings.provider === "gemini"
                                                ? "gemini-2.5-flash"
                                                : "llama3.1:8b"
                                        }
                                    />
                                </div>

                                <div className={styles.modelField}>
                                    <label className={styles.modelLabel}>
                                        {state.aiSettings.provider === "gemini" ? "Endpoint" : "Base URL"}
                                    </label>
                                    <input
                                        className={styles.modelInput}
                                        value={state.aiSettings.baseUrl}
                                        onChange={(e) =>
                                            updateState({
                                                aiSettings: {
                                                    ...state.aiSettings,
                                                    baseUrl: e.target.value,
                                                },
                                            })
                                        }
                                        placeholder={
                                            state.aiSettings.provider === "gemini"
                                                ? "https://generativelanguage.googleapis.com"
                                                : "http://localhost:11434"
                                        }
                                    />
                                </div>

                                {state.aiSettings.provider === "gemini" && (
                                    <div className={styles.modelField}>
                                        <label className={styles.modelLabel}>API Key</label>
                                        <input
                                            type="password"
                                            className={styles.modelInput}
                                            value={state.aiSettings.apiKey}
                                            onChange={(e) =>
                                                updateState({
                                                    aiSettings: {
                                                        ...state.aiSettings,
                                                        apiKey: e.target.value,
                                                    },
                                                })
                                            }
                                            placeholder="Paste Gemini API key"
                                        />
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    <div className={styles.paneIntroCompact}>
                        <div className={styles.paneIntroEyebrow}>Operator mode</div>
                        <div className={styles.paneIntroTitle}>Use AI like a collaborator, not autocomplete.</div>
                        <div className={styles.paneIntroCopy}>
                            Current target: {getCopilotEditTargetLabel(state.copilotEditTarget)}.
                            Use JSON for safe content edits, LaTeX for layout work, or Both when you want the model to touch structure and formatting together.
                        </div>
                    </div>
                    <div className={styles.chatMessagesScroll}>
                        {messages.map((msg) => (
                            <div
                                key={msg.id}
                                className={`${styles.chatMessage} ${styles[msg.role]}`}
                            >
                                {msg.role === "assistant" && (
                                    <div className={styles.messageHeader}>
                                        <div className={`${styles.messageAvatar} ${styles.ai}`}>✦</div>
                                        <span className={styles.messageSender}>Copilot</span>
                                        <span className={styles.messageTime}>{formatTime(msg.timestamp)}</span>
                                    </div>
                                )}
                                <div className={styles.messageContent}>{msg.content}</div>
                                {msg.role === "user" && (
                                    <div style={{ textAlign: "right", marginTop: "2px" }}>
                                        <span className={styles.messageTime} style={{ color: "rgba(255,255,255,0.6)" }}>
                                            {formatTime(msg.timestamp)}
                                        </span>
                                    </div>
                                )}
                            </div>
                        ))}

                        {/* Typing Indicator */}
                        {isGenerating && (
                            <div className={styles.typingIndicator}>
                                <div className={styles.typingDots}>
                                    <div className={styles.typingDot} />
                                    <div className={styles.typingDot} />
                                    <div className={styles.typingDot} />
                                </div>
                                <span className={styles.typingLabel}>Copilot is thinking...</span>
                            </div>
                        )}

                        <div ref={messagesEndRef} />
                    </div>
                </div>

                {/* Suggestions Section (collapsible) */}
                {visiblePatches.length > 0 && (
                    <div className={styles.suggestionsSection}>
                        <div
                            className={styles.suggestionsToggle}
                            onClick={() => setShowSuggestions(!showSuggestions)}
                        >
                            <span>📌 Suggestions ({visiblePatches.length})</span>
                            <span>{showSuggestions ? "▾" : "▸"}</span>
                        </div>
                        {showSuggestions && (
                            <div className={styles.suggestionsContent}>
                                {visiblePatches.map((entry) => {
                                    const index = state.patches.indexOf(entry);
                                    return (
                                        <div key={entry.patch.patch_id} className={styles.suggestionCard}>
                                            <div className={styles.suggestionHeader}>
                                                <span className={styles.suggestionTarget}>
                                                    {entry.patch.target_id}
                                                </span>
                                                <span
                                                    className={`badge ${getConfidenceBadge(entry.patch.confidence)} ${styles.confidenceBadge}`}
                                                >
                                                    {Math.round(entry.patch.confidence * 100)}%
                                                </span>
                                            </div>

                                            <div className={styles.diffBlock}>
                                                <div className={`${styles.diffLine} ${styles.removed}`}>
                                                    − {entry.patch.before}
                                                </div>
                                                <div className={`${styles.diffLine} ${styles.added}`}>
                                                    + {entry.patch.after}
                                                </div>
                                            </div>

                                            <div className={styles.suggestionRationale}>
                                                💡 {entry.patch.rationale}
                                            </div>

                                            {entry.patch.impact_tags.length > 0 && (
                                                <div className={styles.suggestionTags}>
                                                    {entry.patch.impact_tags.map((tag) => (
                                                        <span key={tag} className="badge badge-info">
                                                            {tag}
                                                        </span>
                                                    ))}
                                                </div>
                                            )}

                                            <div className={styles.suggestionActions}>
                                                {entry.status === "pending" && (
                                                    <>
                                                        <button
                                                            className="btn btn-success btn-sm"
                                                            onClick={() => handleApplyPatch(index)}
                                                        >
                                                            ✓ Accept
                                                        </button>
                                                        <button
                                                            className="btn btn-danger btn-sm"
                                                            onClick={() => handleRejectPatch(index)}
                                                        >
                                                            ✕ Reject
                                                        </button>
                                                    </>
                                                )}
                                                {entry.status === "applied" && (
                                                    <button
                                                        className="btn btn-ghost btn-sm"
                                                        onClick={() => handleRevertPatch(index)}
                                                    >
                                                        ↩ Revert
                                                    </button>
                                                )}
                                                {entry.status === "reverted" && (
                                                    <span
                                                        className="badge badge-warning"
                                                        style={{ fontStyle: "italic" }}
                                                    >
                                                        Reverted
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Quick Actions */}
            <div className={styles.quickActions}>
                {QUICK_ACTIONS.map((action) => (
                    <button
                        key={action.label}
                        className={styles.actionChip}
                        onClick={() => handleSend(action.prompt)}
                        disabled={isGenerating}
                    >
                        {action.icon} {action.label}
                    </button>
                ))}
            </div>

            {/* Chat Input */}
            <div className={styles.chatInputContainer}>
                <div className={styles.chatInputWrapper}>
                    <textarea
                        className={styles.chatInput}
                        placeholder={`Tell AI what to change in ${getCopilotEditTargetLabel(
                            state.copilotEditTarget
                        ).toLowerCase()}...`}
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                handleSend();
                            }
                        }}
                        rows={1}
                    />
                    <button
                        className={styles.sendBtn}
                        onClick={() => handleSend()}
                        disabled={!inputText.trim() || isGenerating}
                    >
                        {isGenerating ? "⏳" : "→"}
                    </button>
                </div>
            </div>
        </div>
    );
}
