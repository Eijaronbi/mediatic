import type { AppConfig } from "@mediatic/config";

const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";

export interface EmailMessage {
  subject: string;
  text: string;
}

/**
 * Sends one email through Brevo.
 *
 * Brevo talks to us over its own API, so the deployment needs no mail server
 * of its own. When no key is configured the function reports that it did not
 * send anything, and the caller carries on: the request is already recorded
 * in the database, and the mail is a convenience on top of it.
 */
export async function sendEmail(
  config: AppConfig,
  message: EmailMessage,
): Promise<{ sent: boolean; reason?: string }> {
  const apiKey = config.email.apiKey.trim();

  if (!apiKey) {
    return { sent: false, reason: "no_email_provider_configured" };
  }

  try {
    const response = await fetch(BREVO_ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        "api-key": apiKey,
      },
      body: JSON.stringify({
        sender: { email: config.email.senderEmail, name: config.email.senderName },
        to: [{ email: config.email.recipient }],
        subject: message.subject,
        text: { text: message.text },
      }),
    });

    if (!response.ok) {
      const detail = await response.text();
      console.error("email send failed", { status: response.status, detail: detail.slice(0, 300) });
      return { sent: false, reason: "provider_rejected" };
    }

    return { sent: true };
  } catch (cause) {
    console.error("email send failed", {
      error: cause instanceof Error ? cause.message : "unknown error",
    });
    return { sent: false, reason: "provider_unreachable" };
  }
}
