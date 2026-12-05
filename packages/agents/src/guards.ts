import type { ToolPolicy } from "@mediatic/shared";
import { ApprovalRequiredError, BudgetExceededError, ForbiddenError } from "@mediatic/shared";

export interface GuardContext {
  tenantId: string;
  agentKey: string;
  policy: ToolPolicy;
  /** Actions already executed by this agent today. */
  actionsToday: number;
  /** Spend already committed by this agent today, in account currency. */
  spendToday: number;
  /** Budget requested by the current tool call, when applicable. */
  requestedSpend?: number;
}

export interface GuardDecision {
  allowed: boolean;
  requiresApproval: boolean;
  reason?: string;
}

/**
 * Tool policy is deny-first. A tool must appear in the allow list and must
 * not appear in the deny list. Broad denies always win.
 */
export function evaluatePolicy(tool: string, policy: ToolPolicy): GuardDecision {
  if (policy.deny.includes(tool) || policy.deny.includes("*")) {
    return { allowed: false, requiresApproval: false, reason: `tool "${tool}" is denied by policy` };
  }

  if (policy.allow.length > 0 && !policy.allow.includes(tool) && !policy.allow.includes("*")) {
    return { allowed: false, requiresApproval: false, reason: `tool "${tool}" is not in the allow list` };
  }

  return {
    allowed: true,
    requiresApproval: policy.requireApproval.includes(tool) || policy.requireApproval.includes("*"),
  };
}

/**
 * Budget and rate guardrails. These are checked before any provider call so
 * an agent can never exceed a tenant or agent limit.
 */
export function evaluateGuardrails(tool: string, context: GuardContext): GuardDecision {
  const { policy } = context;

  if (policy.maxDailyActions !== undefined && context.actionsToday >= policy.maxDailyActions) {
    throw new BudgetExceededError(`Agent ${context.agentKey} reached its daily action limit`, {
      maxDailyActions: policy.maxDailyActions,
      actionsToday: context.actionsToday,
    });
  }

  if (policy.maxDailySpend !== undefined && context.requestedSpend !== undefined) {
    const projected = context.spendToday + context.requestedSpend;
    if (projected > policy.maxDailySpend) {
      throw new BudgetExceededError(`Agent ${context.agentKey} would exceed its daily spend limit`, {
        maxDailySpend: policy.maxDailySpend,
        spendToday: context.spendToday,
        requestedSpend: context.requestedSpend,
      });
    }
  }

  return { allowed: true, requiresApproval: policy.requireApproval.includes(tool) };
}

export function assertToolAllowed(tool: string, policy: ToolPolicy): void {
  const decision = evaluatePolicy(tool, policy);
  if (!decision.allowed) {
    throw new ForbiddenError(decision.reason ?? `tool "${tool}" is not permitted`);
  }
}

export function assertApprovalSatisfied(tool: string, policy: ToolPolicy, approved: boolean): void {
  const needsApproval = policy.requireApproval.includes(tool) || policy.requireApproval.includes("*");
  if (needsApproval && !approved) {
    throw new ApprovalRequiredError(`executing ${tool}`);
  }
}

/**
 * Reads a numeric budget from arbitrary tool arguments so guardrails can be
 * applied without every adapter agreeing on an argument name.
 */
export function extractRequestedSpend(args: Record<string, unknown>): number | undefined {
  const candidates = ["dailyBudget", "daily_budget", "budget", "amount", "spend", "bidAmount"];
  for (const key of candidates) {
    const value = args[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string") {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return undefined;
}
