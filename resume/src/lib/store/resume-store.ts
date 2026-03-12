'use client';

import { AISettings, DEFAULT_AI_SETTINGS, normalizeAISettings } from '@/lib/ai/config';
import {
    CopilotEditTarget,
    DEFAULT_COPILOT_EDIT_TARGET,
    normalizeCopilotEditTarget,
} from '@/lib/ai/edit-target';
import { Resume, createEmptyResume } from '@/lib/schema/resume';
import { PatchHistoryEntry } from '@/lib/schema/patch';

export type CenterTab = 'details' | 'source' | 'preview';

// ===== Application State =====
export interface AppState {
    resume: Resume;
    texContent: string;
    liveResumeJson: string | null;
    liveTexContent: string | null;
    compiledPdfUrl: string | null;
    jdText: string;
    patches: PatchHistoryEntry[];
    versions: VersionSnapshot[];
    activeVersionId: string | null;
    isCompiling: boolean;
    compileErrors: CompileError[];
    isDirty: boolean;
    aiSettings: AISettings;
    copilotEditTarget: CopilotEditTarget;
    centerTab: CenterTab;
}

export interface VersionSnapshot {
    id: string;
    name: string;
    jdTitle: string;
    createdAt: string;
    resumeJson: string;
    texContent: string;
}

export interface CompileError {
    line: number;
    message: string;
    severity: 'error' | 'warning';
}

// ===== Local Storage Helpers =====
const STORAGE_KEY = 'resume-copilot-state';

export function saveState(state: Partial<AppState>): void {
    if (typeof window === 'undefined') return;
    try {
        const existing = loadState();
        const merged = { ...existing, ...state, isDirty: false };
        merged.aiSettings = normalizeAISettings(merged.aiSettings);
        merged.copilotEditTarget = normalizeCopilotEditTarget(merged.copilotEditTarget);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    } catch (e) {
        console.error('Failed to save state:', e);
    }
}

export function loadState(): AppState {
    if (typeof window === 'undefined') return createDefaultState();
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return createDefaultState();
        const parsed = JSON.parse(raw) as Partial<AppState>;
        return {
            ...createDefaultState(),
            ...parsed,
            aiSettings: normalizeAISettings(parsed.aiSettings),
            copilotEditTarget: normalizeCopilotEditTarget(parsed.copilotEditTarget),
        };
    } catch {
        return createDefaultState();
    }
}

export function clearState(): void {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(STORAGE_KEY);
}

function createDefaultState(): AppState {
    return {
        resume: createEmptyResume(),
        texContent: '',
        liveResumeJson: null,
        liveTexContent: null,
        compiledPdfUrl: null,
        jdText: '',
        patches: [],
        versions: [],
        activeVersionId: null,
        isCompiling: false,
        compileErrors: [],
        isDirty: false,
        aiSettings: DEFAULT_AI_SETTINGS,
        copilotEditTarget: DEFAULT_COPILOT_EDIT_TARGET,
        centerTab: 'details',
    };
}
