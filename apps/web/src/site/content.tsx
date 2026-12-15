import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { apiRequest } from "../lib/api";
import type { SiteContentResponse } from "../lib/types";

/**
 * The words on the public site.
 *
 * Each entry is one thing the site owner can change from the admin portal.
 * The values here are the words the site uses until somebody edits them.
 */
export const SITE_CONTENT_DEFAULTS: Record<string, string> = {
  "nav.signIn": "Sign in",
  "nav.start": "Start free",

  "hero.eyebrow": "AI agents that run your ads",
  "hero.title": "Your ads run themselves. You approve what matters.",
  "hero.lede":
    "Connect the accounts you already use. Tell the agents what you want. They research your market, write your posts, run your campaigns across Google, Meta, TikTok, LinkedIn, Pinterest, Reddit, Snapchat, YouTube and WhatsApp — and ask you before anything goes live or spends money.",
  "hero.ctaPrimary": "Start free",
  "hero.ctaSecondary": "See how it works",
  "hero.note":
    "Nothing changes in your accounts until you approve it. Media spend always goes straight from your accounts to the platforms.",

  "platform.eyebrow": "How it works",
  "platform.title": "Four steps from “we need more customers” to ads that are running.",
  "platform.lede":
    "Most teams run ads from a dozen disconnected places: a spreadsheet for budget, a document for briefs, a dashboard per platform and a chat thread for approvals. mediatic puts the whole pipeline in one place, with you at the one place that matters — the decisions.",

  "jobs.eyebrow": "What your agents do",
  "jobs.title": "A team that covers the whole job, from research to the report.",
  "jobs.lede":
    "Each agent has one job, a set of tools it is allowed to use, and an instruction sheet you can edit in plain words. Tell the strategist to stay under a budget, or the copywriter to sound more formal — it takes effect on the next run.",

  "registry.eyebrow": "Your team",
  "registry.title": "Specialists, not a black box with a chat window.",
  "registry.lede":
    "Each agent has one job, a clear list of what it may do, and its own instructions that you can rewrite in the console. When an agent needs something outside its job, it asks for a decision instead of guessing.",

  "channels.eyebrow": "Channels",
  "channels.title": "Connect the channels you already advertise on.",
  "channels.lede":
    "We talk to each platform directly, so your campaigns, your permissions and your billing stay exactly where they are. Where a channel is only reachable through a partner service, we say so plainly instead of pretending it is native.",

  "pricing.eyebrow": "Cost",
  "pricing.title": "One flat price per business. Never a percentage of your ad spend.",
  "pricing.lede":
    "Your media budget never passes through us: money moves from your ad account straight to Meta, Google and the rest. We charge for running the layer that does the work — and while we build with early users, that is free.",

  "faq.eyebrow": "Questions",
  "faq.title": "The things people ask us first.",

  "cta.title": "Bring one campaign. Watch it travel end to end.",
  "cta.primary": "Start free",
  "cta.secondary": "Sign in",

  "footer.blurb":
    "AI agents that run your ads: research, creative, publishing, media buying and reporting, with you approving every important step.",
};

export interface SiteField {
  key: string;
  label: string;
  group: string;
  multiline: boolean;
}

/** The fields the admin portal shows, grouped the way the page reads. */
export const SITE_FIELDS: SiteField[] = [
  { key: "hero.eyebrow", label: "Small line above the headline", group: "Headline", multiline: false },
  { key: "hero.title", label: "Headline", group: "Headline", multiline: false },
  { key: "hero.lede", label: "Paragraph under the headline", group: "Headline", multiline: true },
  { key: "hero.ctaPrimary", label: "Main button", group: "Headline", multiline: false },
  { key: "hero.ctaSecondary", label: "Second button", group: "Headline", multiline: false },
  { key: "hero.note", label: "Small print under the buttons", group: "Headline", multiline: true },

  { key: "platform.eyebrow", label: "Small line", group: "How it works", multiline: false },
  { key: "platform.title", label: "Heading", group: "How it works", multiline: false },
  { key: "platform.lede", label: "Paragraph", group: "How it works", multiline: true },

  { key: "jobs.eyebrow", label: "Small line", group: "What the agents do", multiline: false },
  { key: "jobs.title", label: "Heading", group: "What the agents do", multiline: false },
  { key: "jobs.lede", label: "Paragraph", group: "What the agents do", multiline: true },

  { key: "registry.eyebrow", label: "Small line", group: "Your team", multiline: false },
  { key: "registry.title", label: "Heading", group: "Your team", multiline: false },
  { key: "registry.lede", label: "Paragraph", group: "Your team", multiline: true },

  { key: "channels.eyebrow", label: "Small line", group: "Channels", multiline: false },
  { key: "channels.title", label: "Heading", group: "Channels", multiline: false },
  { key: "channels.lede", label: "Paragraph", group: "Channels", multiline: true },

  { key: "pricing.eyebrow", label: "Small line", group: "Cost", multiline: false },
  { key: "pricing.title", label: "Heading", group: "Cost", multiline: false },
  { key: "pricing.lede", label: "Paragraph", group: "Cost", multiline: true },

  { key: "faq.eyebrow", label: "Small line", group: "Questions", multiline: false },
  { key: "faq.title", label: "Heading", group: "Questions", multiline: false },

  { key: "cta.title", label: "Heading", group: "Final button", multiline: false },
  { key: "cta.primary", label: "Main button", group: "Final button", multiline: false },
  { key: "cta.secondary", label: "Second button", group: "Final button", multiline: false },

  { key: "footer.blurb", label: "Short description", group: "Footer", multiline: true },
];

interface SiteContentContextValue {
  content: Record<string, string>;
  text: (key: string) => string;
}

const SiteContentContext = createContext<SiteContentContextValue | null>(null);

export function SiteContentProvider({ children }: { children: ReactNode }): JSX.Element {
  const [content, setContent] = useState<Record<string, string>>(SITE_CONTENT_DEFAULTS);

  useEffect(() => {
    let active = true;

    void apiRequest<SiteContentResponse>("/v1/site/content")
      .then((payload) => {
        if (!active) return;
        setContent({ ...SITE_CONTENT_DEFAULTS, ...payload.content });
      })
      .catch(() => {
        if (!active) return;
        setContent(SITE_CONTENT_DEFAULTS);
      });

    return () => {
      active = false;
    };
  }, []);

  const value = useMemo<SiteContentContextValue>(
    () => ({
      content,
      text: (key: string) => content[key] ?? SITE_CONTENT_DEFAULTS[key] ?? "",
    }),
    [content],
  );

  return <SiteContentContext.Provider value={value}>{children}</SiteContentContext.Provider>;
}

export function useSiteText(): (key: string) => string {
  const value = useContext(SiteContentContext);
  if (!value) throw new Error("useSiteText must be used inside SiteContentProvider");
  return value.text;
}
