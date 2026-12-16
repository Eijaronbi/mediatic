export interface LegalSection {
  id: string;
  heading: string;
  paragraphs?: string[];
  paragraphsAfter?: string[];
  bullets?: string[];
  steps?: Array<{ title: string; body: string }>;
}

export interface LegalPage {
  slug: string;
  title: string;
  eyebrow: string;
  description: string;
  updated: string;
  intro: string;
  sections: LegalSection[];
}

export const CONTACT_EMAIL = "airnomicks@gmail.com";

export const SITE_URL = "https://mediatic.justusnwosu.xyz";

export const LEGAL_PAGES: LegalPage[] = [
  {
    slug: "privacy-policy",
    title: "Privacy Policy",
    eyebrow: "Legal",
    description:
      "How Mediatic collects, uses, stores and deletes your information, including the Facebook and Instagram data it accesses with your permission.",
    updated: "16 December 2026",
    intro:
      "This policy explains what Mediatic does with information when you use mediatic.justusnwosu.xyz. Mediatic runs AI agents that help businesses write, publish and run advertising across Meta, Google, TikTok and other platforms. This policy covers the information you give us, the information we read from the advertising platforms you connect, and the choices you have over both.",
    sections: [
      {
        id: "scope",
        heading: "Who this policy covers",
        paragraphs: [
          "This policy covers anyone who creates an account on Mediatic, connects a Facebook, Instagram or other advertising account, uses a workspace, or asks us to delete their information. It also covers people who visit the public website without signing in.",
          "Mediatic is an independent software platform. It is not owned, operated or endorsed by Meta, Google, TikTok or any other advertising platform. Those platforms have their own privacy policies, and they apply to the data you have with them.",
        ],
      },
      {
        id: "collect-direct",
        heading: "Information you give us directly",
        paragraphs: [
          "We collect the information you type into Mediatic, because we cannot run the agents without it. This includes:",
        ],
        bullets: [
          "Your account details: the email address, name and profile picture your sign-in provider (Clerk) holds for you.",
          "Your workspace details: the business name you give, the workspace name, its time zone and its currency.",
          "What you ask the agents to do: briefs, objectives, notes, agent instructions, budgets, approval decisions, and the words you write or edit into posts and ads.",
          "Media you upload: images, videos and other files, with the file name, type, size and the prompt used to create them.",
          "Websites you ask us to capture, so the agents can read your own pages when writing for you.",
          "The advertising accounts you choose to connect: the page, Instagram account and ad account identifiers you type in or that Meta returns to us during sign-in.",
        ],
      },
      {
        id: "authentication",
        heading: "Account and authentication information",
        paragraphs: [
          "Sign-in is handled by Clerk. When you sign in, Clerk verifies your identity and gives Mediatic your email address, name and profile picture. Mediatic then creates or finds a matching internal account so it can apply your workspace permissions.",
          "Mediatic does not see or store your password. Clerk keeps it, and the session it issues is exchanged for a short-lived Mediatic session token when you sign in. That token is renewed while you stay signed in.",
        ],
      },
      {
        id: "meta-connection",
        heading: "Connecting a Facebook or Instagram account",
        paragraphs: [
          "Mediatic reads information from Meta only after you start the sign-in in the console and approve the permissions in Meta's own authorization window. We ask Meta for the permissions listed below, and we store the access token Meta issues so the agents can act on your behalf.",
        ],
        bullets: [
          "pages_show_list — the Facebook Pages you manage.",
          "pages_read_engagement — how those Pages perform.",
          "pages_manage_posts — publishing posts to those Pages.",
          "instagram_basic — the Instagram accounts linked to those Pages.",
          "instagram_content_publish — publishing posts and reels to those Instagram accounts.",
          "ads_read — reading campaigns, ads and their performance.",
          "ads_management — creating and changing campaigns, ads and budgets.",
          "business_management — the business assets, such as ad accounts, that the token can reach.",
        ],
        paragraphsAfter: [
          "We do not request permissions for messaging, comments management, or reading or publishing content on personal profiles, and we do not use those capabilities.",
          "What comes back from Meta after you approve: the identity of the account the token belongs to, the Pages, Instagram business accounts and ad accounts you manage, and the performance of campaigns and ads that those accounts run. Mediatic stores the account identifiers, the permissions you granted, the token itself, and the campaign and ad performance figures it reads.",
        ],
      },
      {
        id: "ads-data",
        heading: "Advertising campaign and performance information",
        paragraphs: [
          "When an agent reads or changes an ad account, Mediatic stores what it needs to keep working: the campaigns, ads, creative, budgets and currency, the delivery status of published posts, and daily performance figures such as spend, impressions, clicks and results. These figures are stored against your workspace and are visible only to the members of that workspace.",
          "Your media budget never passes through Mediatic. Money moves from your ad account straight to the platform.",
        ],
      },
      {
        id: "ai-processing",
        heading: "AI processing",
        paragraphs: [
          "Mediatic sends your briefs, your content and the business context needed to do the job to an AI model provider. This deployment is configured to use Google's Gemini models through the Google AI API.",
          "What is sent: the instructions you wrote, the content you asked to be written or improved, the campaign and performance context the agents need, and the pages or website text you asked us to capture. What comes back: generated content, recommendations, campaign changes and reports.",
          "What we keep: the input, the output, the tools each run called, the token usage of each run, and any error the run produced. These records are what make approvals, budgets and reporting work, and they are visible in your console.",
        ],
      },
      {
        id: "third-parties",
        heading: "Who else receives your information",
        paragraphs: [
          "Your information stays inside Mediatic unless one of these services is part of the task you asked for:",
        ],
        bullets: [
          "Meta — when you connect Facebook or Instagram, when your agents read or change campaigns, and when they publish content.",
          "Google AI — when an agent writes, analyses or plans something, as described above.",
          "Our own automation server (n8n) — it runs the workflows you enable, and it calls the Mediatic API with a service credential. It does not hold its own copy of your advertising accounts.",
          "Our own hosting — the servers that run the Mediatic API, database, worker and automation server.",
        ],
        paragraphsAfter: [
          "We do not sell your information, we do not share it with data brokers, and we do not use it to build advertising profiles of people.",
        ],
      },
      {
        id: "not-collected",
        heading: "What we do not collect",
        bullets: [
          "We do not ask for health, financial, biometric or other sensitive personal information.",
          "We do not collect information about people who visit your website on your behalf.",
          "We do not read or publish your personal Facebook or Instagram profile.",
          "We do not track you with advertising cookies of our own.",
        ],
      },
      {
        id: "security",
        heading: "How your information is stored and protected",
        bullets: [
          "Access tokens for connected accounts are encrypted before they are written to the database, with AES-256-GCM, and the encryption key never sits in the database.",
          "The browser is never allowed to read the token columns. Only the Mediatic API, running with the service credential, can read them.",
          "Every workspace is isolated in the database itself, so a query from one workspace cannot reach another workspace's rows.",
          "Sign-in sessions are short-lived, and every request is limited per address to slow down abuse.",
          "Actions that touch connections, approvals and agents are written to an audit trail.",
          "Traffic to the public site and the API is encrypted in transit.",
        ],
      },
      {
        id: "retention",
        heading: "How long we keep information",
        paragraphs: [
          "We keep your workspace information for as long as your account is active, because that is what the agents need to do their work.",
          "Disconnecting a Facebook or Instagram account removes the stored access token and the connection record straight away.",
          "We take a daily backup of the database on our own server so we can recover from a failure. A backup may still hold information that has since been deleted, and it is removed when the backup is replaced.",
          "We do not publish a fixed retention period for every kind of record, because the record depends on why it was created. When you ask us to delete something, we delete it as described in the Data Deletion Instructions, with the small exceptions described there.",
        ],
      },
      {
        id: "rights",
        heading: "Your choices and your rights",
        bullets: [
          "See it — most of what we hold about your workspace is visible to you in the console.",
          "Change it — you can edit your agent instructions, content, campaigns and workspace settings yourself.",
          "Disconnect a platform — you can remove a connected Facebook or Instagram account at any time, and the access token is deleted with it.",
          "Revoke permissions — you can remove Mediatic's permissions from your Meta account settings at any time; see the Data Deletion Instructions.",
          "Delete your information — you can ask us to delete your account, or the information we obtained through Meta integrations, using the request form on the Data Deletion Instructions page.",
          "Ask a question — write to us at the address below.",
        ],
      },
      {
        id: "disconnect",
        heading: "Disconnecting Facebook and Instagram",
        paragraphs: [
          "When you disconnect an account in the console, Mediatic deletes the connection record, the encrypted access token and any refresh token it holds for that account. The agents stop being able to read or change anything on that account straight away.",
          "Content you already published to Meta stays on Meta. Delete it there, in the Meta account itself, where it belongs.",
        ],
      },
      {
        id: "revoking",
        heading: "Revoking Meta permissions",
        paragraphs: [
          "You can remove Mediatic's access from Meta at any time. In your Meta account, go to Settings and privacy, then Apps and websites, find Mediatic (published as “AI Ads for SMEs”), open Permissions, and choose Remove. Once you do that, the token we hold stops working, and you can also disconnect the account in Mediatic so the stored copy is deleted.",
        ],
      },
      {
        id: "deletion",
        heading: "Deletion requests",
        paragraphs: [
          "You can ask us to delete your Mediatic account, or only the information we obtained through Meta integrations, using the form on the Data Deletion Instructions page. You do not need an active account to ask. Write to us at the address below if you would rather ask directly.",
          "We work through requests in the order they arrive, confirm the outcome in our records, and keep a small record of the request itself so we can show what was done.",
        ],
      },
      {
        id: "children",
        heading: "Children",
        paragraphs: [
          "Mediatic is a business tool. It is not directed at children, and we do not knowingly collect information from children. If you believe a child has given us information, write to us and we will delete it.",
        ],
      },
      {
        id: "changes",
        heading: "Changes to this policy",
        paragraphs: [
          "When this policy changes, we update the date at the top of this page. If a change affects how we use information you already gave us, we tell the people affected by email.",
        ],
      },
      {
        id: "contact",
        heading: "Contact",
        paragraphs: [
          `Questions about this policy, or about anything we hold, go to ${CONTACT_EMAIL}. We answer every message about your own data.`,
        ],
      },
    ],
  },
  {
    slug: "terms",
    title: "Terms of Service",
    eyebrow: "Legal",
    description:
      "The terms that apply when you use Mediatic: your account, connected advertising accounts, approvals, AI output, acceptable use, suspension and liability.",
    updated: "16 December 2026",
    intro:
      "These terms are the agreement between you and Mediatic when you use mediatic.justusnwosu.xyz. Read them before you connect an advertising account, because connecting one lets our agents act on your behalf.",
    sections: [
      {
        id: "acceptance",
        heading: "Accepting these terms",
        paragraphs: [
          "By creating an account or using Mediatic, you agree to these terms. If you do not agree, do not use the service. If you use Mediatic for a company, you confirm that you can bind that company to these terms.",
          "You must be old enough to enter a contract where you live, and you must not use Mediatic on behalf of anyone else without their permission.",
        ],
      },
      {
        id: "service",
        heading: "What Mediatic is",
        paragraphs: [
          "Mediatic is a software platform for running advertising. It gives you AI agents that research, write, publish, buy media and report, and it puts the decisions that cost money in front of you before anything is published or spent.",
          "Mediatic is an independent platform. It is not owned, operated, sponsored or endorsed by Meta, Google, TikTok, LinkedIn, Pinterest, Reddit, Snapchat or any other platform. Those platforms keep their own terms, and your use of their services is governed by them, not by these terms.",
        ],
      },
      {
        id: "account",
        heading: "Your account",
        bullets: [
          "Give accurate information and keep it up to date.",
          "Keep your sign-in details to yourself, and tell us straight away if you think somebody else has used your account.",
          "You are responsible for what happens in your workspace, including what your agents do with the access you give them.",
          "You need to be legally able to enter a contract where you live to hold an account.",
        ],
      },
      {
        id: "connections",
        heading: "Authorized third-party connections",
        paragraphs: [
          "When you connect a Facebook, Instagram, Google, TikTok or other advertising account, you confirm that you are allowed to grant us access to it, and that the people who work in your workspace are allowed to use it for the work you do.",
          "You choose which account to connect and which permissions to approve. We act only within the permissions you approved. If your access to an account ends, you tell us and we stop using it.",
        ],
      },
      {
        id: "meta",
        heading: "Facebook and Instagram",
        paragraphs: [
          "Facebook and Instagram are Meta services. When you connect them, you authorize Mediatic to read and change the assets listed in our Privacy Policy, and to publish content to the Pages and Instagram accounts you manage.",
          "Your pages and accounts also have to meet Meta's own rules. If Meta withdraws access, suspends an account or limits a permission, Mediatic cannot override that, and the connection stops working.",
          "Mediatic is not responsible for what Meta does with your account, and Meta is not responsible for Mediatic.",
        ],
      },
      {
        id: "advertising",
        heading: "Advertising account management",
        paragraphs: [
          "Mediatic creates, reads and changes campaigns, ads, creatives and budgets in the advertising accounts you connect, within the limits you set and the approvals you require.",
          "Your media budget never passes through Mediatic. Spending goes directly from your advertising account to the platform, and the platform bills you.",
        ],
      },
      {
        id: "responsibility",
        heading: "Your responsibility for advertising content and spend",
        paragraphs: [
          "You are responsible for everything that reaches the public in your name. Before you approve anything, check it. In particular, you are responsible for:",
        ],
        bullets: [
          "The truth of every claim in your ads, and for having the evidence to back it up.",
          "Following the advertising rules of every platform you use, including the rules on misleading claims, prohibited products, and targeting by personal attributes.",
          "Following the law that applies to your ads, including consumer protection, competition, health and financial advertising rules.",
          "The budget you set and the campaigns you approve.",
          "Getting the rights you need for anything you publish: images, music, footage, logos, likenesses and reviews.",
        ],
      },
      {
        id: "ai",
        heading: "AI recommendations and output",
        paragraphs: [
          "Mediatic's agents are software, not advisers. Their output is generated from your instructions and the context you gave them, so it can be wrong, out of date, or unsuitable for your market.",
          "You review the output before it goes live, and you are responsible for what you publish and how much you spend. Mediatic does not guarantee a result, a return, or a particular level of performance.",
        ],
      },
      {
        id: "platforms",
        heading: "Third-party platforms and their terms",
        paragraphs: [
          "Mediatic talks to advertising platforms directly, through their official APIs. Your use of those platforms is governed by their terms, and their availability, limits and changes affect what Mediatic can do.",
          "We tell you plainly when a capability is only partly available, and we do not present a partner service as if it were native.",
        ],
      },
      {
        id: "acceptable-use",
        heading: "Acceptable use",
        paragraphs: ["You agree not to:"],
        bullets: [
          "Publish content that is unlawful, or that infringes somebody else's rights.",
          "Run ads that break a platform's rules, including misleading claims or prohibited targeting.",
          "Try to reach another workspace's data, or to get around the permissions and approvals in the service.",
          "Probe, scan or overload the service, or use it to send unwanted content.",
          "Use Mediatic to build a profile of people, or to make automated decisions about individuals.",
        ],
      },
      {
        id: "suspension",
        heading: "Suspension and termination",
        paragraphs: [
          "You can stop using Mediatic and disconnect your advertising accounts at any time. Closing your workspace and asking us to delete your information is described in the Data Deletion Instructions.",
          "We may suspend or close an account when we have to: to protect the service and its users, to follow the law, to follow a platform's instruction, or when an account is used to break these terms. Where we can, we tell you why and give you a chance to put it right.",
          "When an account is closed for good, we delete your information as described in the Data Deletion Instructions, and the small exceptions there still apply.",
        ],
      },
      {
        id: "disconnection",
        heading: "Disconnecting accounts and deleting data",
        paragraphs: [
          "Disconnecting a connected account removes the stored access token straight away. The Data Deletion Instructions page explains how to disconnect an account, how to revoke our permissions in Meta, and how to ask us to delete your information.",
        ],
      },
      {
        id: "availability",
        heading: "Availability and changes",
        paragraphs: [
          "We work to keep Mediatic available, but we do not promise that it will never be interrupted. We may change or add features, and we may retire a feature we have announced.",
          "When we change these terms, we update the date at the top of this page and tell the people affected by email. If you do not accept the change, you can close your account.",
        ],
      },
      {
        id: "liability",
        heading: "Limitation of liability",
        paragraphs: [
          "Mediatic is provided as it is. To the fullest extent the law allows, we are not responsible for lost profits, lost revenue, lost business, lost data, or indirect or consequential loss, even if we were told this could happen.",
          "Nothing in these terms limits our responsibility for fraud, for death or personal injury caused by our negligence, or for anything else the law does not let us limit.",
          "Mediatic is not responsible for what the advertising platforms do, for the content of your ads, or for the decisions your agents make before you approve them.",
        ],
      },
      {
        id: "contact",
        heading: "Contact",
        paragraphs: [
          `Questions about these terms go to ${CONTACT_EMAIL}.`,
        ],
      },
    ],
  },
  {
    slug: "data-deletion",
    title: "Data Deletion Instructions",
    eyebrow: "Legal",
    description:
      "How to disconnect Facebook and Instagram, revoke Mediatic's Meta permissions, and ask us to delete your Mediatic account or the information we obtained through Meta.",
    updated: "16 December 2026",
    intro:
      "This page explains, in plain steps, how to remove your information from Mediatic and how to take away the access we hold to your Facebook and Instagram accounts. You can do all of it yourself, and you do not need an active account to ask us to delete your information.",
    sections: [
      {
        id: "disconnect",
        heading: "1. Disconnect Facebook and Instagram from Mediatic",
        paragraphs: [
          "If you are signed in, open the console, choose Channels, and use Disconnect next to the connection. Mediatic deletes the connection record, the stored access token and any refresh token for that account immediately. Your agents can no longer read or change anything on that account.",
          "Content you already published stays on Meta. Delete it in your Meta account, where it belongs.",
        ],
      },
      {
        id: "revoke",
        heading: "2. Revoke Mediatic's permissions in Meta",
        paragraphs: [
          "This is the step that matters most, because it takes the permission away at Meta's side, not only at ours. In your Meta account:",
        ],
        steps: [
          {
            title: "Open your account settings",
            body: "Go to Settings and privacy, then choose Apps and websites.",
          },
          {
            title: "Find Mediatic",
            body: "Mediatic appears as “AI Ads for SMEs”. Open it.",
          },
          {
            title: "Remove the permissions",
            body: "Choose Permissions, then Remove for each permission you granted.",
          },
          {
            title: "Check what is left",
            body: "You can delete the app from the same list. The permissions are gone from that moment, even if you never disconnect the account in Mediatic.",
          },
        ],
        paragraphsAfter: [
          "After you revoke access here, also disconnect the account in Mediatic so the copy of the token we hold is deleted as well.",
        ],
      },
      {
        id: "request",
        heading: "3. Ask us to delete your Mediatic account",
        paragraphs: [
          "Use the form below. Tell us the email address you sign in with and choose what you want removed. You do not need an active account to send a request.",
          "The request is written to our records straight away. You get a reference number, and you can use that number with the status check to see where the request has got to.",
        ],
      },
      {
        id: "meta-data",
        heading: "4. Ask us to delete the information we obtained through Meta",
        paragraphs: [
          "Choose “Information obtained through Meta” in the form, or “Everything”, if you want both. When you choose this, we delete the connection and its tokens, the campaigns, ads and delivery records that came from Meta, and the performance figures we stored for your ad accounts.",
          "We do not delete anything in your Meta account. That is your account, and you remove it from Meta as described in step 2.",
        ],
      },
      {
        id: "tokens",
        heading: "5. What happens to stored access tokens",
        paragraphs: [
          "Disconnecting an account deletes the row that holds the encrypted access token, the encrypted refresh token and the OAuth state. There is no copy left in the database.",
          "If you only revoke the permissions in Meta and do not disconnect in Mediatic, the stored token stays but no longer works, because Meta refuses it. Disconnect as well, and it is gone.",
        ],
      },
      {
        id: "kept",
        heading: "6. What we may have to keep",
        paragraphs: [
          "A small amount of information can stay after a deletion request, for good reasons:",
        ],
        bullets: [
          "A record that a request was received, what it asked for and how it was answered. It holds your email address and the outcome, not your advertising content.",
          "An audit trail of actions in the service: who did what and when, kept for security and to meet legal obligations. It does not hold access tokens.",
          "Records we must keep to meet a legal obligation, such as invoices or proof of a transaction, for as long as the law requires.",
          "Information inside a backup taken before the deletion, until that backup is replaced.",
        ],
      },
      {
        id: "contact",
        heading: "7. How to contact us",
        paragraphs: [
          `Use the form below, or write to ${CONTACT_EMAIL}. If you write, please include the email address you use with Mediatic and what you want removed.`,
        ],
      },
      {
        id: "after",
        heading: "8. What happens after you send a request",
        steps: [
          {
            title: "We receive it",
            body: "The request is written to our records the moment you send it, and you are given a reference number.",
          },
          {
            title: "We check what it covers",
            body: "We find the workspace and the connections that match the email address, so we delete the right things and nothing else.",
          },
          {
            title: "We delete it",
            body: "We remove the account information you asked for, including the connected accounts and their tokens.",
          },
          {
            title: "We record the outcome",
            body: "The request moves to “completed” and the note on it says what was done. You can check the status with your reference number.",
          },
        ],
        paragraphs: [
          "We work through requests in the order they arrive. If we need to ask you something, we reply to the email address on the request.",
        ],
      },
    ],
  },
];
