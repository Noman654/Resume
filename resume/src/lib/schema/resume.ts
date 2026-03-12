import { z } from 'zod';
import { createId } from '@/lib/utils/id';

// ===== Metric Schema =====
export const MetricSchema = z.object({
  value: z.string(),
  unit: z.string(),
  context: z.string(),
});

// ===== Bullet Schema =====
export const BulletSchema = z.object({
  id: z.string(),
  text: z.string(),
  skills: z.array(z.string()).default([]),
  metrics: z.array(MetricSchema).default([]),
  quantified: z.boolean().default(false),
});

// ===== Vault Entry Schema =====
export const VaultEntrySchema = z.object({
  id: z.string(),
  type: z.enum(['experience', 'project', 'education', 'certification']),
  company: z.string().default(''),
  role: z.string().default(''),
  start_date: z.string().default(''),
  end_date: z.string().default(''),
  bullets: z.array(BulletSchema).default([]),
});

// ===== Skill Schema =====
export const SkillSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.string().default('general'),
  level: z.enum(['beginner', 'intermediate', 'advanced', 'expert']).default('intermediate'),
});

// ===== Profile Schema =====
export const ProfileSchema = z.object({
  name: z.string().nullable().default('').transform(v => v || ''),
  email: z.string().nullable().default('').transform(v => v || ''),
  phone: z.string().nullable().default('').transform(v => v || ''),
  location: z.string().nullable().default('').transform(v => v || ''),
  linkedin: z.string().nullable().default('').transform(v => v || ''),
  github: z.string().nullable().default('').transform(v => v || ''),
  website: z.string().nullable().default('').transform(v => v || ''),
});

// ===== Active Resume Schema =====
export const ActiveResumeSchema = z.object({
  template: z.string().default('jakes_v1'),
  sections_order: z.array(z.string()).default([]),
  bullet_ids: z.array(z.string()).default([]),
});

// ===== Meta Schema =====
export const MetaSchema = z.object({
  id: z.string(),
  version: z.string().default('1.0'),
  created_at: z.string(),
  updated_at: z.string(),
  source: z.enum(['pdf_ingestion', 'tex_import', 'manual']).default('manual'),
});

// ===== Full Resume Schema =====
export const ResumeSchema = z.object({
  meta: MetaSchema,
  profile: ProfileSchema,
  vault: z.array(VaultEntrySchema).default([]),
  skills: z.array(SkillSchema).default([]),
  active_resume: ActiveResumeSchema.default({
    template: 'jakes_v1',
    sections_order: [],
    bullet_ids: [],
  }),
});

// ===== TypeScript Types =====
export type Metric = z.infer<typeof MetricSchema>;
export type Bullet = z.infer<typeof BulletSchema>;
export type VaultEntry = z.infer<typeof VaultEntrySchema>;
export type Skill = z.infer<typeof SkillSchema>;
export type Profile = z.infer<typeof ProfileSchema>;
export type ActiveResume = z.infer<typeof ActiveResumeSchema>;
export type Meta = z.infer<typeof MetaSchema>;
export type Resume = z.infer<typeof ResumeSchema>;

// ===== Helper: Create empty resume =====
export function createEmptyResume(): Resume {
  const now = new Date().toISOString();
  return {
    meta: {
      id: createId(),
      version: '1.0',
      created_at: now,
      updated_at: now,
      source: 'manual',
    },
    profile: {
      name: '',
      email: '',
      phone: '',
      location: '',
      linkedin: '',
      github: '',
      website: '',
    },
    vault: [],
    skills: [],
    active_resume: {
      template: 'jakes_v1',
      sections_order: [],
      bullet_ids: [],
    },
  };
}
