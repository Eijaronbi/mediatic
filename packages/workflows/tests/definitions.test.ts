import { describe, expect, it } from "vitest";
import { WORKFLOW_DEFINITIONS, workflowByKey, workflowByWebhookPath } from "../src/definitions.js";

describe("workflow definitions", () => {
  it("keeps every key unique", () => {
    const keys = WORKFLOW_DEFINITIONS.map((workflow) => workflow.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("keeps every webhook path unique", () => {
    const paths = WORKFLOW_DEFINITIONS.map((workflow) => workflow.webhookPath);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("gives every workflow a name a customer can read", () => {
    for (const workflow of WORKFLOW_DEFINITIONS) {
      expect(workflow.name).not.toMatch(/dispatch|pipeline|pull|cycle|escalation/i);
      expect(workflow.description.length).toBeGreaterThan(10);
    }
  });

  it("finds a workflow by its key and by its webhook path", () => {
    const workflow = workflowByKey("ads_pipeline");
    expect(workflow?.webhookPath).toBe("mediatic/pipeline/ads");
    expect(workflowByWebhookPath("mediatic/pipeline/ads")?.key).toBe("ads_pipeline");
  });
});
