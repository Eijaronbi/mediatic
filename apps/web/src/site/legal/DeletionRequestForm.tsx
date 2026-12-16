import { useState } from "react";
import type { FormEvent } from "react";
import { getConfig } from "../../lib/config";
import { DeletionRequestFieldsView } from "./DeletionRequestFields";
import { submitDeletionRequest } from "./deletionRequest";

export function DeletionRequestForm(): JSX.Element {
  const [email, setEmail] = useState("");
  const [scope, setScope] = useState<"account" | "meta_data" | "all">("all");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [tone, setTone] = useState<"ok" | "bad">("ok");

  const send = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setBusy(true);
    setMessage(null);

    try {
      const result = await submitDeletionRequest(getConfig().apiBaseUrl, { email, scope, details });
      setTone("ok");
      setMessage(
        result.requestId
          ? `We received your request. Your reference is ${result.requestId}.`
          : "We received your request.",
      );
      setDetails("");
    } catch (cause) {
      setTone("bad");
      setMessage(cause instanceof Error ? cause.message : "We could not send your request.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="legal__section legal__form" id="request-form">
      <h2 className="legal__heading">Ask us to delete your information</h2>
      <p>
        Fill this in and the request goes straight into our records. You do not need an active
        account. We will work through it in the order requests arrive.
      </p>

      <form className="legal__form-body" onSubmit={(event) => void send(event)}>
        <DeletionRequestFieldsView
          values={{ email, scope, details }}
          handlers={{
            onEmail: setEmail,
            onScope: setScope,
            onDetails: setDetails,
          }}
        />
        <button type="submit" className="btn btn--primary" disabled={busy || email.length === 0}>
          {busy ? "Sending…" : "Send the request"}
        </button>
      </form>

      {message ? (
        <p className={`legal__message legal__message--${tone}`} role="status">
          {message}
        </p>
      ) : null}
    </section>
  );
}
