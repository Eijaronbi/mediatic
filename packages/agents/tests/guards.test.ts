import { describe, expect, it } from "vitest";
import {
  assertApprovalSatisfied,
  assertToolAllowed,
  evaluateGuardrails,
  extractRequestedSpend,
} from "@mediatic/agents";
import { AppError } from "@mediatic/shared";

describe("tool policy", () => {
  it("denies tools on the deny list even when allowed", () => {
    expect(() =>
      assertToolAllowed("publish_post", { allow: ["publish_post"], deny: ["publish_post"], requireApproval: [] }),
    ).toThrow(AppError);
  });

  it("denies tools outside the allow list when an allow list exists", () => {
    expect(() =>
      assertToolAllowed("pause_campaign", { allow: ["publish_post"], deny: [], requireApproval: [] }),
    ).toThrow(AppError);
  });

  it("allows tools when no allow list is configured", () => {
    expect(() =>
      assertToolAllowed("publish_post", { allow: [], deny: [], requireApproval: [] }),
    ).not.toThrow();
  });
});

describe("approval gates", () => {
  it("requires approval for tools on the requireApproval list", () => {
    expect(() =>
      assertApprovalSatisfied("create_campaign", { allow: [], deny: [], requireApproval: ["create_campaign"] }, false),
    ).toThrow(/Approval required/);
  });

  it("permits approved tools", () => {
    expect(() =>
      assertApprovalSatisfied("create_campaign", { allow: [], deny: [], requireApproval: ["create_campaign"] }, true),
    ).not.toThrow();
  });
});

describe("guardrails", () => {
  it("blocks action when the daily limit is reached", () => {
    expect(() =>
      evaluateGuardrails("publish_post", {
        tenantId: "t1",
        agentKey: "publisher",
        policy: { allow: [], deny: [], requireApproval: [], maxDailyActions: 10 },
        actionsToday: 10,
        spendToday: 0,
      }),
    ).toThrow(/daily action limit/);
  });

  it("blocks spend above the daily cap", () => {
    expect(() =>
      evaluateGuardrails("create_campaign", {
        tenantId: "t1",
        agentKey: "media_buyer",
        policy: { allow: [], deny: [], requireApproval: [], maxDailySpend: 100 },
        actionsToday: 0,
        spendToday: 90,
        requestedSpend: 50,
      }),
    ).toThrow(/daily spend limit/);
  });

  it("allows spend within the cap", () => {
    expect(() =>
      evaluateGuardrails("create_campaign", {
        tenantId: "t1",
        agentKey: "media_buyer",
        policy: { allow: [], deny: [], requireApproval: [], maxDailySpend: 100 },
        actionsToday: 0,
        spendToday: 10,
        requestedSpend: 50,
      }),
    ).not.toThrow();
  });
});

describe("spend extraction", () => {
  it("reads budget arguments under different names", () => {
    expect(extractRequestedSpend({ dailyBudget: 25 })).toBe(25);
    expect(extractRequestedSpend({ daily_budget: "30" })).toBe(30);
    expect(extractRequestedSpend({ unrelated: 5 })).toBeUndefined();
  });
});
