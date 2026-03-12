import { z } from 'zod';

// ===== Patch Schema =====
export const PatchSchema = z.object({
    patch_id: z.string(),
    target_id: z.string(),
    before: z.string(),
    after: z.string(),
    rationale: z.string(),
    impact_tags: z.array(z.string()).default([]),
    confidence: z.number().min(0).max(1),
    applied: z.boolean().default(false),
});

// ===== Patch History Entry =====
export const PatchHistoryEntrySchema = z.object({
    patch: PatchSchema,
    applied_at: z.string().nullable().default(null),
    reverted_at: z.string().nullable().default(null),
    status: z.enum(['pending', 'applied', 'rejected', 'reverted']).default('pending'),
});

// ===== Types =====
export type Patch = z.infer<typeof PatchSchema>;
export type PatchHistoryEntry = z.infer<typeof PatchHistoryEntrySchema>;

// ===== Helper: Create a patch ID =====
export function createPatchId(): string {
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
    const seq = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    return `ptch_${dateStr}_${seq}`;
}
