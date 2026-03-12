"use client";

import { useState, useCallback } from "react";
import dynamic from "next/dynamic";
import styles from "@/app/editor/editor.module.css";
import { AppState } from "@/lib/store/resume-store";
import { generateBasicTex } from "@/lib/templates/default-template";
import { Resume, VaultEntry, Bullet } from "@/lib/schema/resume";
import { createId } from "@/lib/utils/id";

// Dynamically import Monaco to avoid SSR issues
const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
    ssr: false,
    loading: () => (
        <div
            style={{
                flex: 1,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "var(--text-tertiary)",
            }}
        >
            Loading editor...
        </div>
    ),
});

interface CenterPaneProps {
    state: AppState;
    updateState: (updates: Partial<AppState>) => void;
}

// ============ Profile Form ============
function ProfileForm({
    resume,
    onChange,
}: {
    resume: Resume;
    onChange: (r: Resume) => void;
}) {
    const update = (field: string, value: string) => {
        onChange({
            ...resume,
            profile: { ...resume.profile, [field]: value },
        });
    };

    const fields = [
        { key: "name", label: "👤 Name", placeholder: "John Doe", full: true },
        { key: "email", label: "✉️ Email", placeholder: "john@example.com" },
        { key: "phone", label: "📱 Phone", placeholder: "+1 555-0123" },
        { key: "location", label: "📍 Location", placeholder: "San Francisco, CA" },
        { key: "linkedin", label: "🔗 LinkedIn", placeholder: "linkedin.com/in/..." },
        { key: "github", label: "💻 GitHub", placeholder: "github.com/..." },
        { key: "website", label: "🌐 Website", placeholder: "https://..." },
    ];

    return (
        <div className={styles.formSection}>
            <div className={styles.formSectionHeader}>
                <div className={styles.formSectionTitle}>👤 Profile</div>
            </div>
            <div className={styles.formCard}>
                <div className={styles.formGrid}>
                    {fields.map((f) => (
                        <div
                            key={f.key}
                            className={`${styles.formField} ${f.full ? styles.formGridFull : ""}`}
                        >
                            <label className={styles.formLabel}>{f.label}</label>
                            <input
                                className={styles.formInput}
                                value={(resume.profile as Record<string, string>)[f.key] || ""}
                                onChange={(e) => update(f.key, e.target.value)}
                                placeholder={f.placeholder}
                            />
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}

// ============ Entry Card (Experience/Education/Project) ============
function EntryCard({
    entry,
    onUpdate,
    onDelete,
}: {
    entry: VaultEntry;
    onUpdate: (e: VaultEntry) => void;
    onDelete: () => void;
}) {
    const [isOpen, setIsOpen] = useState(false);

    const typeColors: Record<string, string> = {
        experience: styles.experience || "",
        project: styles.project || "",
        education: styles.education || "",
        certification: styles.certification || "",
    };

    const updateField = (field: string, value: string) => {
        onUpdate({ ...entry, [field]: value });
    };

    const updateBullet = (idx: number, text: string) => {
        const newBullets = [...entry.bullets];
        newBullets[idx] = { ...newBullets[idx], text };
        onUpdate({ ...entry, bullets: newBullets });
    };

    const addBullet = () => {
        const newBullet: Bullet = {
            id: createId(),
            text: "",
            skills: [],
            metrics: [],
            quantified: false,
        };
        onUpdate({ ...entry, bullets: [...entry.bullets, newBullet] });
    };

    const removeBullet = (idx: number) => {
        const newBullets = entry.bullets.filter((_, i) => i !== idx);
        onUpdate({ ...entry, bullets: newBullets });
    };

    return (
        <div className={styles.entryCard}>
            <div className={styles.entryCardHeader} onClick={() => setIsOpen(!isOpen)}>
                <div className={styles.entryCardTitle}>
                    <div className={styles.entryCardRole}>
                        {entry.role || entry.company || "Untitled Entry"}
                    </div>
                    <div className={styles.entryCardCompany}>
                        {entry.company && entry.role ? entry.company : ""}
                    </div>
                </div>
                <div className={styles.entryCardMeta}>
                    <span className={`${styles.typeBadge} ${typeColors[entry.type]}`}>
                        {entry.type}
                    </span>
                    {entry.start_date && (
                        <span className={styles.entryCardDate}>
                            {entry.start_date} — {entry.end_date || "Present"}
                        </span>
                    )}
                    <span className={`${styles.entryCardChevron} ${isOpen ? styles.open : ""}`}>
                        ▾
                    </span>
                </div>
            </div>

            {isOpen && (
                <div className={styles.entryCardBody}>
                    <div className={styles.entryFields}>
                        <div className={styles.formField}>
                            <label className={styles.formLabel}>Role / Title</label>
                            <input
                                className={styles.formInput}
                                value={entry.role}
                                onChange={(e) => updateField("role", e.target.value)}
                                placeholder="Software Engineer"
                            />
                        </div>
                        <div className={styles.formField}>
                            <label className={styles.formLabel}>Company / Org</label>
                            <input
                                className={styles.formInput}
                                value={entry.company}
                                onChange={(e) => updateField("company", e.target.value)}
                                placeholder="Google"
                            />
                        </div>
                        <div className={styles.formField}>
                            <label className={styles.formLabel}>Start Date</label>
                            <input
                                className={styles.formInput}
                                value={entry.start_date}
                                onChange={(e) => updateField("start_date", e.target.value)}
                                placeholder="01/2023"
                            />
                        </div>
                        <div className={styles.formField}>
                            <label className={styles.formLabel}>End Date</label>
                            <input
                                className={styles.formInput}
                                value={entry.end_date}
                                onChange={(e) => updateField("end_date", e.target.value)}
                                placeholder="Present"
                            />
                        </div>
                    </div>

                    {/* Bullets */}
                    <div className={styles.bulletsSection}>
                        <div className={styles.bulletsSectionLabel}>
                            Bullet Points ({entry.bullets.length})
                        </div>
                        {entry.bullets.map((bullet, idx) => (
                            <div key={bullet.id} className={styles.bulletItem}>
                                <div className={styles.bulletDot} />
                                <textarea
                                    className={styles.bulletInput}
                                    value={bullet.text}
                                    onChange={(e) => updateBullet(idx, e.target.value)}
                                    placeholder="Describe what you did, the impact, and metrics..."
                                    rows={2}
                                />
                                <button
                                    className={styles.bulletDelete}
                                    onClick={() => removeBullet(idx)}
                                    title="Remove bullet"
                                >
                                    ✕
                                </button>
                            </div>
                        ))}
                        <button className={styles.addBulletBtn} onClick={addBullet}>
                            + Add Bullet
                        </button>
                    </div>

                    {/* Delete Entry */}
                    <div style={{ display: "flex", justifyContent: "flex-end" }}>
                        <button className="btn btn-danger btn-sm" onClick={onDelete}>
                            🗑 Remove Entry
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}

// ============ Skills Section ============
function SkillsSection({
    resume,
    onChange,
}: {
    resume: Resume;
    onChange: (r: Resume) => void;
}) {
    const [newSkill, setNewSkill] = useState("");

    const removeSkill = (id: string) => {
        onChange({
            ...resume,
            skills: resume.skills.filter((s) => s.id !== id),
        });
    };

    const addSkill = () => {
        if (!newSkill.trim()) return;
        onChange({
            ...resume,
            skills: [
                ...resume.skills,
                {
                    id: createId(),
                    name: newSkill.trim(),
                    category: "general",
                    level: "intermediate" as const,
                },
            ],
        });
        setNewSkill("");
    };

    // Group by category
    const categories = resume.skills.reduce(
        (acc, s) => {
            const cat = s.category || "general";
            if (!acc[cat]) acc[cat] = [];
            acc[cat].push(s);
            return acc;
        },
        {} as Record<string, typeof resume.skills>
    );

    return (
        <div className={styles.formSection}>
            <div className={styles.formSectionHeader}>
                <div className={styles.formSectionTitle}>🛠 Skills</div>
            </div>
            <div className={styles.formCard}>
                {Object.entries(categories).map(([cat, skills]) => (
                    <div key={cat} style={{ marginBottom: "var(--space-3)" }}>
                        <div className={styles.formLabel} style={{ marginBottom: "var(--space-2)" }}>
                            {cat}
                        </div>
                        <div className={styles.skillsGrid}>
                            {skills.map((skill) => (
                                <div key={skill.id} className={styles.skillTagItem}>
                                    {skill.name}
                                    <button
                                        className={styles.skillTagRemove}
                                        onClick={() => removeSkill(skill.id)}
                                    >
                                        ✕
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                ))}
                {resume.skills.length === 0 && (
                    <div style={{ fontSize: "var(--text-xs)", color: "var(--text-tertiary)", padding: "var(--space-2)" }}>
                        No skills added yet. Type below to add one.
                    </div>
                )}
                <div className={styles.skillsGrid} style={{ marginTop: "var(--space-2)" }}>
                    <input
                        className={styles.addSkillInput}
                        value={newSkill}
                        onChange={(e) => setNewSkill(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter") {
                                e.preventDefault();
                                addSkill();
                            }
                        }}
                        placeholder="+ Add skill..."
                    />
                </div>
            </div>
        </div>
    );
}

// ============ Main CenterPane ============
export function CenterPane({ state, updateState }: CenterPaneProps) {
    const [addingEntry, setAddingEntry] = useState(false);
    const [newEntryType, setNewEntryType] = useState<"experience" | "project" | "education" | "certification">("experience");
    const activeTab = state.centerTab;

    const handleEditorChange = useCallback(
        (value: string | undefined) => {
            if (value !== undefined) {
                updateState({ texContent: value });
            }
        },
        [updateState]
    );

    const handleCompile = useCallback(async () => {
        updateState({ isCompiling: true, compileErrors: [] });

        try {
            const res = await fetch("/api/compile", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ texContent: state.texContent }),
            });

            if (!res.ok) {
                const errData = await res.json();
                updateState({
                    isCompiling: false,
                    compileErrors: errData.errors || [
                        { line: 0, message: "Compilation failed", severity: "error" as const },
                    ],
                });
                return;
            }

            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            updateState({
                compiledPdfUrl: url,
                isCompiling: false,
                compileErrors: [],
                centerTab: "preview",
            });
        } catch (err) {
            console.error("Compile error:", err);
            updateState({
                isCompiling: false,
                compileErrors: [
                    { line: 0, message: "Failed to compile", severity: "error" as const },
                ],
            });
        }
    }, [state.texContent, updateState]);

    const handleResumeChange = useCallback(
        (newResume: Resume) => {
            updateState({ resume: newResume });
        },
        [updateState]
    );

    const handleUpdateEntry = useCallback(
        (index: number, entry: VaultEntry) => {
            const newVault = [...state.resume.vault];
            newVault[index] = entry;
            updateState({ resume: { ...state.resume, vault: newVault } });
        },
        [state.resume, updateState]
    );

    const handleDeleteEntry = useCallback(
        (index: number) => {
            const newVault = state.resume.vault.filter((_, i) => i !== index);
            updateState({ resume: { ...state.resume, vault: newVault } });
        },
        [state.resume, updateState]
    );

    const handleAddEntry = useCallback(() => {
        const newEntry: VaultEntry = {
            id: createId(),
            type: newEntryType,
            company: "",
            role: "",
            start_date: "",
            end_date: "",
            bullets: [],
        };
        updateState({
            resume: { ...state.resume, vault: [...state.resume.vault, newEntry] },
        });
        setAddingEntry(false);
    }, [newEntryType, state.resume, updateState]);

    const handleSyncToLatex = useCallback(() => {
        const newTex = generateBasicTex(state.resume);
        updateState({ texContent: newTex, isDirty: true });
    }, [state.resume, updateState]);

    return (
        <div className={styles.centerPane}>
            <div className={styles.centerWorkspace}>
                {/* Tabs */}
                <div className={styles.centerTabs}>
                    <div className={styles.centerTabList}>
                        <button
                            className={`${styles.centerTab} ${activeTab === "details" ? styles.active : ""}`}
                            onClick={() => updateState({ centerTab: "details" })}
                        >
                            <span className={styles.centerTabIcon}>📋</span>
                            Details
                        </button>
                        <button
                            className={`${styles.centerTab} ${activeTab === "source" ? styles.active : ""}`}
                            onClick={() => updateState({ centerTab: "source" })}
                        >
                            <span className={styles.centerTabIcon}>📝</span>
                            Source
                        </button>
                        <button
                            className={`${styles.centerTab} ${activeTab === "preview" ? styles.active : ""}`}
                            onClick={() => updateState({ centerTab: "preview" })}
                        >
                            <span className={styles.centerTabIcon}>📄</span>
                            Preview
                        </button>
                    </div>

                    <div className={styles.centerActionBar}>
                        {activeTab === "details" && (
                            <button
                                className="btn btn-secondary btn-sm"
                                onClick={handleSyncToLatex}
                            >
                                🔄 Sync to LaTeX
                            </button>
                        )}
                        <button
                            className="btn btn-secondary btn-sm"
                            onClick={handleCompile}
                            disabled={state.isCompiling}
                        >
                            {state.isCompiling ? "⏳ Compiling..." : "▶ Compile"}
                        </button>
                    </div>
                </div>

                {/* Content */}
                {activeTab === "details" ? (
                    <div className={styles.detailsContainer}>
                        {/* Profile */}
                        <ProfileForm resume={state.resume} onChange={handleResumeChange} />

                        {/* Experience / Entries */}
                        <div className={styles.formSection}>
                            <div className={styles.formSectionHeader}>
                                <div className={styles.formSectionTitle}>
                                    💼 Experience & Entries ({state.resume.vault.length})
                                </div>
                            </div>
                            {state.resume.vault.map((entry, idx) => (
                                <EntryCard
                                    key={entry.id}
                                    entry={entry}
                                    onUpdate={(e) => handleUpdateEntry(idx, e)}
                                    onDelete={() => handleDeleteEntry(idx)}
                                />
                            ))}

                            {/* Add Entry */}
                            {addingEntry ? (
                                <div className={styles.formCard}>
                                    <div className={styles.formLabel} style={{ marginBottom: "var(--space-2)" }}>
                                        Select entry type
                                    </div>
                                    <div className={styles.typeSelector}>
                                        {(["experience", "project", "education", "certification"] as const).map((t) => (
                                            <button
                                                key={t}
                                                className={`${styles.typeSelectorBtn} ${newEntryType === t ? styles.selected : ""}`}
                                                onClick={() => setNewEntryType(t)}
                                            >
                                                {t === "experience" ? "💼" : t === "project" ? "🚀" : t === "education" ? "🎓" : "📜"}{" "}
                                                {t.charAt(0).toUpperCase() + t.slice(1)}
                                            </button>
                                        ))}
                                    </div>
                                    <div style={{ display: "flex", gap: "var(--space-2)", marginTop: "var(--space-3)" }}>
                                        <button className="btn btn-primary btn-sm" onClick={handleAddEntry}>
                                            + Add {newEntryType}
                                        </button>
                                        <button className="btn btn-ghost btn-sm" onClick={() => setAddingEntry(false)}>
                                            Cancel
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <button className={styles.addEntryBtn} onClick={() => setAddingEntry(true)}>
                                    + Add New Entry
                                </button>
                            )}
                        </div>

                        {/* Skills */}
                        <SkillsSection resume={state.resume} onChange={handleResumeChange} />
                    </div>
                ) : activeTab === "source" ? (
                    <div className={styles.editorContainer}>
                        <MonacoEditor
                            height="100%"
                            language="latex"
                            theme="vs-dark"
                            value={state.texContent}
                            onChange={handleEditorChange}
                            options={{
                                fontSize: 13,
                                fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
                                minimap: { enabled: false },
                                lineNumbers: "on",
                                wordWrap: "on",
                                scrollBeyondLastLine: false,
                                renderLineHighlight: "line",
                                padding: { top: 12, bottom: 12 },
                                smoothScrolling: true,
                                cursorBlinking: "smooth",
                                cursorSmoothCaretAnimation: "on",
                                bracketPairColorization: { enabled: true },
                                automaticLayout: true,
                                tabSize: 2,
                                unicodeHighlight: { invisibleCharacters: false },
                            }}
                        />
                    </div>
                ) : (
                    <div className={styles.previewContainer}>
                        <div className={styles.previewCanvas}>
                            {state.compiledPdfUrl ? (
                                <iframe
                                    src={state.compiledPdfUrl}
                                    className={styles.previewFrame}
                                    title="PDF Preview"
                                />
                            ) : (
                                <div className={styles.previewPlaceholder}>
                                    <div className="icon">📄</div>
                                    <p>Click &quot;Compile&quot; to generate a PDF preview</p>
                                    <p
                                        style={{
                                            fontSize: "var(--text-xs)",
                                            color: "var(--text-tertiary)",
                                            marginTop: "var(--space-2)",
                                        }}
                                    >
                                        Your LaTeX source will be compiled to PDF
                                    </p>
                                </div>
                            )}
                        </div>

                        {state.compileErrors.length > 0 && (
                            <div className={styles.compileErrorsPanel}>
                                <div className={styles.compileErrorsTitle}>⚠ Compile Errors</div>
                                <div className={styles.compileErrorsList}>
                                    {state.compileErrors.map((err, i) => (
                                        <div
                                            key={i}
                                            className={styles.compileErrorItem}
                                        >
                                            {err.line > 0 && (
                                                <span className={styles.compileErrorLine}>
                                                    Line {err.line}:
                                                </span>
                                            )}
                                            {err.message}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
