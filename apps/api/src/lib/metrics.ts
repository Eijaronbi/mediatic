import { Counter, Gauge, Histogram, Registry, collectDefaultMetrics } from "prom-client";

export const metricsRegistry = new Registry();

collectDefaultMetrics({ register: metricsRegistry });

export const httpRequestDuration = new Histogram({
  name: "mediatic_http_request_duration_seconds",
  help: "Duration of HTTP requests handled by the API",
  labelNames: ["method", "route", "status_code"] as const,
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [metricsRegistry],
});

export const agentRunsTotal = new Counter({
  name: "mediatic_agent_runs_total",
  help: "Agent runs by agent key and status",
  labelNames: ["agent", "status"] as const,
  registers: [metricsRegistry],
});

export const toolCallsTotal = new Counter({
  name: "mediatic_tool_calls_total",
  help: "Integration tool calls by provider and status",
  labelNames: ["provider", "status"] as const,
  registers: [metricsRegistry],
});

export const providerLatency = new Histogram({
  name: "mediatic_provider_request_duration_seconds",
  help: "Latency of outbound provider API calls",
  labelNames: ["provider", "operation"] as const,
  buckets: [0.1, 0.5, 1, 2, 5, 10, 20],
  registers: [metricsRegistry],
});

export const queueDepth = new Gauge({
  name: "mediatic_queue_depth",
  help: "Current depth of background queues",
  labelNames: ["queue", "state"] as const,
  registers: [metricsRegistry],
});

