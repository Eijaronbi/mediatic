export type MediaJobKind = "capture" | "image" | "video";

export interface MediaJobPayload {
  kind: MediaJobKind;
  brief: string;
  siteUrl?: string | null;
  format?: string | null;
  aspectRatio?: string | null;
  title?: string | null;
}

export interface MediaJob {
  id: string;
  tenant_id: string;
  workspace_id: string | null;
  kind: string;
  attempts: number;
  payload: MediaJobPayload;
  created_at: string;
}

export interface RenderResult {
  storagePath?: string;
  mimeType?: string;
  sizeBytes?: number;
  width?: number;
  height?: number;
  durationSeconds?: number;
  capture?: Record<string, unknown>;
  error?: string;
}
