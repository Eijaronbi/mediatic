/**
 * Plain words for the things the console shows.
 *
 * The API speaks in keys like `meta.publish_post` and `budget_change`. A
 * business owner does not, so every screen reads these labels instead of the
 * raw values.
 */

const CHANNEL_NAMES: Record<string, string> = {
  meta: "Meta",
  facebook: "Facebook",
  instagram: "Instagram",
  messenger: "Messenger",
  threads: "Threads",
  googleads: "Google Ads",
  google: "Google",
  tiktok: "TikTok",
  linkedin: "LinkedIn",
  x: "X",
  twitter: "X",
  pinterest: "Pinterest",
  reddit: "Reddit",
  snapchat: "Snapchat",
  youtube: "YouTube",
  whatsapp: "WhatsApp",
  mediatic: "Mediatic",
};

const TOOL_NAMES: Record<string, string> = {
  submit_content: "Submit content for review",
  publish_post: "Publish a post",
  publish_instagram_media: "Post to Instagram",
  create_campaign: "Create a campaign",
  pause_campaign: "Pause a campaign",
  resume_campaign: "Resume a campaign",
  update_campaign: "Change a campaign",
  update_budget: "Change a budget",
  list_campaigns: "Read your campaigns",
  list_ads: "Read your ads",
  get_insights: "Read performance",
  create_ad: "Create an ad",
  upload_media: "Upload a file",
  delete_post: "Delete a post",
};

/** The friendly name of a channel or provider. */
export function channelName(provider: string | null | undefined): string {
  if (!provider) return "";
  const key = provider.toLowerCase();
  return CHANNEL_NAMES[key] ?? provider;
}

/**
 * A sentence that says what an action did.
 *
 * `meta.publish_post` becomes "Publish a post on Meta". An action nobody
 * recognises keeps its own name, so nothing is hidden from the reader.
 */
export function actionName(toolName: string): string {
  const [qualifier, action] = toolName.includes(".")
    ? [toolName.split(".")[0] ?? "", toolName.split(".").slice(1).join(".")]
    : ["", toolName];

  const friendly = TOOL_NAMES[action] ?? humanize(action);
  const channel = channelName(qualifier);

  if (!channel || channel === "Mediatic") return friendly;
  if (friendly.startsWith("Read")) return `${friendly} on ${channel}`;

  return `${friendly} on ${channel}`;
}

function humanize(value: string): string {
  const words = value.replace(/[_-]+/g, " ").trim();
  if (!words) return value;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export interface ApprovalCopy {
  title: string;
  detail: string;
  action: string;
}

/** What an approval is, in words. */
export function approvalCopy(kind: string, payload: Record<string, unknown> | null): ApprovalCopy {
  const data = payload ?? {};

  switch (kind) {
    case "campaign":
      return {
        title: "A campaign change",
        detail: "Pause, start or change one of your campaigns.",
        action: "Apply the change",
      };
    case "budget_change":
      return {
        title: "A budget change",
        detail: readAmount(data),
        action: "Apply the budget",
      };
    case "content":
    default:
      return {
        title: "A post is ready",
        detail: readContent(data),
        action: "Publish it",
      };
  }
}

function readAmount(payload: Record<string, unknown>): string {
  const amount = payload.amount ?? payload.budget ?? payload.daily_budget;
  if (typeof amount === "number") return `The daily budget changes to ${amount}.`;
  if (typeof amount === "string") return `The daily budget changes to ${amount}.`;
  return "Your team wants to change how much a campaign spends.";
}

function readContent(payload: Record<string, unknown>): string {
  const title = payload.title ?? payload.headline;
  const body = payload.body ?? payload.text ?? payload.content;

  if (typeof title === "string" && title.length > 0) {
    return typeof body === "string" && body.length > 0 ? `${title}. ${body}` : title;
  }

  if (typeof body === "string" && body.length > 0) return body;

  return "Your team wrote something and wants your okay before it goes out.";
}

/** The friendly name of a decision status. */
export function statusName(status: string): string {
  switch (status) {
    case "pending":
      return "Waiting";
    case "approved":
      return "Approved";
    case "rejected":
      return "Turned down";
    case "proposed":
      return "Prepared";
    case "executed":
      return "Done";
    case "succeeded":
      return "Done";
    case "failed":
      return "Failed";
    case "cancelled":
      return "Stopped";
    case "running":
      return "Working";
    case "queued":
      return "Queued";
    case "succeeded_run":
      return "Done";
    default:
      return status.charAt(0).toUpperCase() + status.slice(1);
  }
}

/**
 * A time a person can read at a glance.
 *
 * "3 minutes ago" says more than "2026-12-12T14:03:11Z" when the question is
 * how long something has been waiting.
 */
export function timeAgo(value: string): string {
  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) return value;

  const seconds = Math.floor((Date.now() - timestamp) / 1000);

  if (seconds < 60) return "just now";
  if (seconds < 3600) {
    const minutes = Math.floor(seconds / 60);
    return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  }
  if (seconds < 86_400) {
    const hours = Math.floor(seconds / 3600);
    return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  }

  const days = Math.floor(seconds / 86_400);
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;

  return new Date(timestamp).toLocaleDateString();
}

/** The friendly name of a role in a business. */
export function roleName(role: string | null | undefined): string {
  switch (role) {
    case "owner":
      return "Owner";
    case "admin":
      return "Admin";
    case "marketer":
      return "Marketer";
    case "approver":
      return "Approver";
    case "analyst":
      return "Analyst";
    case "viewer":
      return "Viewer";
    default:
      return role ?? "";
  }
}
