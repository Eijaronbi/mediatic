import { z } from "zod";
import { CAPABILITY_KINDS, PLATFORMS } from "./domain.js";

export const tenantIdSchema = z.string().uuid();
export const workspaceIdSchema = z.string().uuid();
export const userIdSchema = z.string().uuid();

export const platformSchema = z.enum(PLATFORMS);
export const capabilityKindSchema = z.enum(CAPABILITY_KINDS);

export const createTenantSchema = z.object({
  name: z.string().min(2).max(120),
  slug: z
    .string()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "slug must be lowercase kebab-case"),
});

export const createWorkspaceSchema = z.object({
  name: z.string().min(2).max(120),
  timezone: z.string().min(1).default("UTC"),
  defaultCurrency: z.string().length(3).default("USD"),
});

export const registerAgentSchema = z.object({
  key: z
    .string()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9_]+$/, "key must be snake_case"),
  name: z.string().min(2).max(120),
  kind: z.enum([
    "strategist",
    "researcher",
    "copywriter",
    "designer",
    "publisher",
    "media_buyer",
    "analyst",
    "optimizer",
    "approver",
  ]),
  model: z.string().min(1),
  instructions: z.string().min(1).max(20_000),
  requiresApproval: z.boolean().default(false),
  toolPolicy: z
    .object({
      allow: z.array(z.string()).default([]),
      deny: z.array(z.string()).default([]),
      requireApproval: z.array(z.string()).default([]),
      maxDailySpend: z.number().nonnegative().optional(),
      maxDailyActions: z.number().int().positive().optional(),
    })
    .default({ allow: [], deny: [], requireApproval: [] }),
});

export const runAgentSchema = z.object({
  input: z.record(z.unknown()).default({}),
  async: z.boolean().default(true),
});

export const toolPolicySchema = z.object({
  allow: z.array(z.string()),
  deny: z.array(z.string()),
  requireApproval: z.array(z.string()),
  maxDailySpend: z.number().nonnegative().optional(),
  maxDailyActions: z.number().int().positive().optional(),
});

export const contentDraftSchema = z.object({
  title: z.string().min(1).max(300),
  body: z.string().min(1).max(20_000),
  objective: z.enum(["awareness", "traffic", "engagement", "leads", "sales"]),
  scheduledAt: z.string().datetime().optional(),
});

export const campaignDraftSchema = z.object({
  platform: platformSchema,
  name: z.string().min(1).max(200),
  objective: z.enum(["awareness", "traffic", "engagement", "leads", "sales"]),
  dailyBudget: z.number().nonnegative().optional(),
  lifetimeBudget: z.number().nonnegative().optional(),
  currency: z.string().length(3).default("USD"),
});

export const approvalDecisionSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  reason: z.string().max(2000).optional(),
});

export const connectIntegrationSchema = z.object({
  provider: z.string().min(2).max(60),
  platform: platformSchema,
  connectionId: z.string().min(2).max(120),
  redirectUrl: z.string().url().optional(),
});

export type CreateTenantInput = z.infer<typeof createTenantSchema>;
export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;
export type RegisterAgentInput = z.infer<typeof registerAgentSchema>;
export type RunAgentInput = z.infer<typeof runAgentSchema>;
export type ContentDraftInput = z.infer<typeof contentDraftSchema>;
export type CampaignDraftInput = z.infer<typeof campaignDraftSchema>;
export type ApprovalDecisionInput = z.infer<typeof approvalDecisionSchema>;
export type ConnectIntegrationInput = z.infer<typeof connectIntegrationSchema>;
