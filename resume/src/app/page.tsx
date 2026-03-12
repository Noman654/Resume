"use client";

import { useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import styles from "./page.module.css";
import {
  AIProvider,
  AISettings,
  DEFAULT_AI_SETTINGS,
  DEFAULT_GEMINI_SETTINGS,
  DEFAULT_OLLAMA_SETTINGS,
} from "@/lib/ai/config";
import { createEmptyResume } from "@/lib/schema/resume";
import { generateBasicTex } from "@/lib/templates/default-template";

type IngestMode = "pdf" | "text" | "tex" | null;

export default function LandingPage() {
  const router = useRouter();
  const [ingestMode, setIngestMode] = useState<IngestMode>(null);
  const [textInput, setTextInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [aiSettings, setAiSettings] = useState<AISettings>(DEFAULT_AI_SETTINGS);
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [connectionMessage, setConnectionMessage] = useState("");
  const [connectionStatus, setConnectionStatus] = useState<"idle" | "success" | "error">("idle");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleAiProviderChange = useCallback((provider: AIProvider) => {
    setAiSettings((prev) => ({
      ...(provider === "gemini" ? DEFAULT_GEMINI_SETTINGS : DEFAULT_OLLAMA_SETTINGS),
      apiKey: provider === "gemini" ? prev.apiKey : "",
    }));
  }, []);

  const handleTestConnection = useCallback(async () => {
    setIsTestingConnection(true);
    setConnectionMessage("");
    setConnectionStatus("idle");

    try {
      const res = await fetch("/api/ai/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aiSettings }),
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
  }, [aiSettings]);

  const handleFileUpload = useCallback(
    async (file: File) => {
      setIsLoading(true);
      setLoadingMessage("Parsing your resume...");

      try {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("mode", file.name.endsWith(".tex") ? "tex" : "pdf");
        formData.append("aiSettings", JSON.stringify(aiSettings));

        // Start a poller to update the UI message while the AI provider processes the resume
        let isDone = false;
        setTimeout(() => {
          if (!isDone) setLoadingMessage("Extracting text from your resume...");
        }, 1500);
        setTimeout(() => {
          if (!isDone) setLoadingMessage(`Analyzing structure with ${aiSettings.provider}...`);
        }, 4000);

        const res = await fetch("/api/ingest", {
          method: "POST",
          body: formData,
        });
        isDone = true;

        if (!res.ok) {
          const errorData = await res.json().catch(() => null);
          throw new Error(errorData?.error || "Ingestion failed");
        }
        const data = await res.json();

        setLoadingMessage("Generating LaTeX resume...");
        // Small delay for UX
        await new Promise((r) => setTimeout(r, 500));

        // Store result in localStorage and redirect
        localStorage.setItem(
          "resume-copilot-state",
            JSON.stringify({
            resume: data.resume,
            texContent: data.texContent,
            liveResumeJson: JSON.stringify(data.resume),
            liveTexContent: data.texContent,
            compiledPdfUrl: null,
            jdText: "",
            patches: [],
            versions: [],
            activeVersionId: null,
            isCompiling: false,
            compileErrors: [],
            isDirty: false,
            aiSettings,
          })
        );

        router.push("/editor");
      } catch (err) {
        console.error("Ingestion error:", err);
        setIsLoading(false);
        alert(err instanceof Error ? err.message : "Failed to process your resume. Please try again.");
      }
    },
    [aiSettings, router]
  );

  const handleTextSubmit = useCallback(async () => {
    if (!textInput.trim()) return;
    setIsLoading(true);
    setLoadingMessage("Extracting your career data...");

    try {
      const res = await fetch("/api/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: textInput, mode: "text", aiSettings }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => null);
        throw new Error(errorData?.error || "Ingestion failed");
      }
      const data = await res.json();

      setLoadingMessage("Generating LaTeX resume...");
      await new Promise((r) => setTimeout(r, 500));

      localStorage.setItem(
        "resume-copilot-state",
        JSON.stringify({
          resume: data.resume,
          texContent: data.texContent,
          liveResumeJson: JSON.stringify(data.resume),
          liveTexContent: data.texContent,
          compiledPdfUrl: null,
          jdText: "",
          patches: [],
            versions: [],
            activeVersionId: null,
            isCompiling: false,
            compileErrors: [],
            isDirty: false,
            aiSettings,
          })
        );

      router.push("/editor");
    } catch (err) {
      console.error("Ingestion error:", err);
      setIsLoading(false);
      alert(err instanceof Error ? err.message : "Failed to process your text. Please try again.");
    }
  }, [aiSettings, textInput, router]);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragActive(false);
      const file = e.dataTransfer.files[0];
      if (file) handleFileUpload(file);
    },
    [handleFileUpload]
  );

  const handleStartFresh = useCallback(() => {
    const emptyResume = createEmptyResume();
    localStorage.setItem(
      "resume-copilot-state",
      JSON.stringify({
        resume: emptyResume,
        texContent: generateBasicTex(emptyResume),
        liveResumeJson: JSON.stringify(emptyResume),
        liveTexContent: generateBasicTex(emptyResume),
        compiledPdfUrl: null,
        jdText: "",
        patches: [],
        versions: [],
        activeVersionId: null,
        isCompiling: false,
        compileErrors: [],
        isDirty: false,
        aiSettings,
      })
    );
    router.push("/editor");
  }, [aiSettings, router]);

  return (
    <div className={styles.landing}>
      {/* Header */}
      <header className={styles.header}>
        <div className={styles.logo}>
          <div className={styles.logoIcon}>⚡</div>
          <div className={styles.logoText}>
            Resume<span>Copilot</span>
          </div>
        </div>
        <div className={styles.headerActions}>
          <a
            href="https://github.com"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost btn-sm"
          >
            ⭐ GitHub
          </a>
        </div>
      </header>

      {/* Hero */}
      <section className={styles.hero}>
        <div className={styles.heroTag}>✨ Open Source • MIT License</div>
        <h1 className={styles.heroTitle}>
          The <span className="highlight">VS Code</span> for Resumes
        </h1>
        <p className={styles.heroSubtitle}>
          Own your LaTeX source. See every AI edit as a diff. Grow your Career
          Vault. Ship ATS-perfect resumes in 15 minutes — not 90.
        </p>

        {/* Ingest Options */}
        <div className={styles.ingestSection}>
          <div className={styles.ingestTitle}>Get Started</div>
          <div className={styles.modelBox}>
            <div className={styles.modelBoxHeader}>
              <div>
                <div className={styles.modelBoxTitle}>Model Routing</div>
                <div className={styles.modelBoxDesc}>
                  Select the AI provider used for resume parsing and suggestions.
                </div>
              </div>
            </div>

            <div className={styles.modelActions}>
              <button
                className="btn btn-secondary btn-sm"
                onClick={handleTestConnection}
                disabled={isTestingConnection}
              >
                {isTestingConnection ? "Testing..." : "Test connection"}
              </button>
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

            <div className={styles.modelGrid}>
              <div className={styles.modelField}>
                <label className={styles.modelLabel}>Provider</label>
                <select
                  className={styles.modelSelect}
                  value={aiSettings.provider}
                  onChange={(e) => handleAiProviderChange(e.target.value as AIProvider)}
                >
                  <option value="ollama">Ollama</option>
                  <option value="gemini">Gemini</option>
                </select>
              </div>

              <div className={styles.modelField}>
                <label className={styles.modelLabel}>Model</label>
                <input
                  className={styles.modelInput}
                  value={aiSettings.model}
                  onChange={(e) =>
                    setAiSettings((prev) => ({ ...prev, model: e.target.value }))
                  }
                  placeholder={
                    aiSettings.provider === "gemini"
                      ? "gemini-2.5-flash"
                      : "llama3.1:8b"
                  }
                />
              </div>

              <div className={styles.modelField}>
                <label className={styles.modelLabel}>
                  {aiSettings.provider === "gemini" ? "Endpoint" : "Base URL"}
                </label>
                <input
                  className={styles.modelInput}
                  value={aiSettings.baseUrl}
                  onChange={(e) =>
                    setAiSettings((prev) => ({ ...prev, baseUrl: e.target.value }))
                  }
                />
              </div>

              {aiSettings.provider === "gemini" && (
                <div className={styles.modelField}>
                  <label className={styles.modelLabel}>API Key</label>
                  <input
                    type="password"
                    className={styles.modelInput}
                    value={aiSettings.apiKey}
                    onChange={(e) =>
                      setAiSettings((prev) => ({ ...prev, apiKey: e.target.value }))
                    }
                    placeholder="Paste Gemini API key"
                  />
                </div>
              )}
            </div>
          </div>

          <div className={styles.ingestCards}>
            <button
              className={styles.ingestCard}
              onClick={() => setIngestMode("pdf")}
            >
              <span className={styles.ingestCardIcon}>📄</span>
              <span className={styles.ingestCardTitle}>Upload PDF</span>
              <span className={styles.ingestCardDesc}>
                AI extracts your career data automatically
              </span>
            </button>
            <button
              className={styles.ingestCard}
              onClick={() => setIngestMode("text")}
            >
              <span className={styles.ingestCardIcon}>📝</span>
              <span className={styles.ingestCardTitle}>Paste Text</span>
              <span className={styles.ingestCardDesc}>
                Paste raw resume content or LinkedIn export
              </span>
            </button>
            <button
              className={styles.ingestCard}
              onClick={handleStartFresh}
            >
              <span className={styles.ingestCardIcon}>🚀</span>
              <span className={styles.ingestCardTitle}>Start Fresh</span>
              <span className={styles.ingestCardDesc}>
                Begin with a clean LaTeX template
              </span>
            </button>
          </div>
        </div>

        {/* Features */}
        <div className={styles.features}>
          <div className={styles.feature}>
            <span className={styles.featureIcon}>🔍</span>
            <div className={styles.featureContent}>
              <h3>Surgical AI Diffs</h3>
              <p>See exactly what the AI changed and why. Accept or reject each edit.</p>
            </div>
          </div>
          <div className={styles.feature}>
            <span className={styles.featureIcon}>🏦</span>
            <div className={styles.featureContent}>
              <h3>Career Vault</h3>
              <p>Your structured knowledge base of all work history. Gets smarter over time.</p>
            </div>
          </div>
          <div className={styles.feature}>
            <span className={styles.featureIcon}>📦</span>
            <div className={styles.featureContent}>
              <h3>Full Portability</h3>
              <p>Export .tex + .pdf + .json anytime. No vendor lock-in, ever.</p>
            </div>
          </div>
        </div>
      </section>

      {/* PDF Upload Modal */}
      {ingestMode === "pdf" && (
        <div
          className={styles.modalOverlay}
          onClick={() => setIngestMode(null)}
        >
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2>📄 Upload Your Resume</h2>
              <button
                className={styles.modalClose}
                onClick={() => setIngestMode(null)}
              >
                ✕
              </button>
            </div>
            <div
              className={`${styles.uploadZone} ${dragActive ? styles.dragActive : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.tex"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileUpload(file);
                }}
              />
              <div className={styles.uploadIcon}>📤</div>
              <div className={styles.uploadText}>
                Drop your PDF or .tex file here
              </div>
              <div className={styles.uploadHint}>
                or click to browse • PDF, TEX supported
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Text Paste Modal */}
      {ingestMode === "text" && (
        <div
          className={styles.modalOverlay}
          onClick={() => setIngestMode(null)}
        >
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2>📝 Paste Your Resume</h2>
              <button
                className={styles.modalClose}
                onClick={() => setIngestMode(null)}
              >
                ✕
              </button>
            </div>
            <textarea
              className={styles.textArea}
              placeholder="Paste your resume text here...&#10;&#10;Include your name, contact info, experience, education, skills, and any other relevant details."
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              autoFocus
            />
            <div className={styles.modalActions}>
              <button
                className="btn btn-secondary"
                onClick={() => setIngestMode(null)}
              >
                Cancel
              </button>
              <button
                className="btn btn-primary btn-lg"
                onClick={handleTextSubmit}
                disabled={!textInput.trim()}
              >
                ⚡ Extract & Generate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Loading Overlay */}
      {isLoading && (
        <div className={styles.loadingOverlay}>
          <div className={styles.spinner} />
          <div className={styles.loadingText}>{loadingMessage}</div>
          <div className={styles.loadingSubtext}>
            This usually takes 10-15 seconds
          </div>
        </div>
      )}
    </div>
  );
}
