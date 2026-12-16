import { submitDeletionRequest } from "./deletionRequest";

/**
 * The behaviour of the deletion form on the static page.
 *
 * The static page carries the same markup as the console, so it needs the
 * same behaviour. The network call is shared with the console through the
 * module above, and only the wiring around it lives here.
 */
function basePath(): string {
  const meta = document.querySelector('meta[name="mediatic-base"]');
  const value = meta?.getAttribute("content");
  return value && value.length > 0 ? value : "/";
}

async function apiBaseUrl(): Promise<string> {
  try {
    const response = await fetch(`${basePath()}config.json`, { cache: "no-store" });
    if (!response.ok) return "";
    const payload = (await response.json()) as { apiBaseUrl?: string };
    return payload.apiBaseUrl ?? "";
  } catch {
    return "";
  }
}

function setMessage(form: HTMLFormElement, text: string, tone: "ok" | "bad"): void {
  const holder = form.parentElement?.querySelector<HTMLElement>(".legal__message");
  if (!holder) return;

  holder.textContent = text;
  holder.classList.remove("legal__message--ok", "legal__message--bad");
  holder.classList.add(`legal__message--${tone}`);
  holder.hidden = false;
}

async function submit(form: HTMLFormElement): Promise<void> {
  const data = new FormData(form);
  const email = String(data.get("email") ?? "").trim();
  const scope = String(data.get("scope") ?? "all") as "account" | "meta_data" | "all";
  const details = String(data.get("details") ?? "").trim();
  const website = String(data.get("website") ?? "").trim();

  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (button) {
    button.disabled = true;
    button.textContent = "Sending…";
  }

  try {
    const result = await submitDeletionRequest(await apiBaseUrl(), {
      email,
      scope,
      details: details.length > 0 ? details : undefined,
      website: website.length > 0 ? website : undefined,
    });

    setMessage(
      form,
      result.requestId
        ? `We received your request. Your reference is ${result.requestId}.`
        : "We received your request.",
      "ok",
    );

    const detailsField = form.querySelector<HTMLTextAreaElement>("#deletion-details");
    if (detailsField) detailsField.value = "";
  } catch (cause) {
    setMessage(
      form,
      cause instanceof Error
        ? cause.message
        : "We could not send your request. Please try again, or email us and we will do it for you.",
      "bad",
    );
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "Send the request";
    }
  }
}

export function mountDeletionForm(): void {
  const form = document.querySelector<HTMLFormElement>("#deletion-request-form");
  if (!form) return;

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void submit(form);
  });
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => mountDeletionForm());
  } else {
    mountDeletionForm();
  }
}
