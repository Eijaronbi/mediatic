export interface DeletionRequestValues {
  email: string;
  scope: "account" | "meta_data" | "all";
  details: string;
}

export interface DeletionRequestHandlers {
  onEmail?: (value: string) => void;
  onScope?: (value: "account" | "meta_data" | "all") => void;
  onDetails?: (value: string) => void;
}

/**
 * The fields of a deletion request.
 *
 * The same markup is used by the console and by the static page, so the form
 * looks the same whichever one a person arrives at. The console drives the
 * fields from state; the static page lets the browser handle them.
 */
export function DeletionRequestFieldsView({
  values,
  handlers = {},
}: {
  values: DeletionRequestValues;
  handlers?: DeletionRequestHandlers;
}): JSX.Element {
  return (
    <>
      <div className="legal__field">
        <label htmlFor="deletion-email">The email address you use with Mediatic</label>
        <input
          id="deletion-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          {...(handlers.onEmail
            ? {
                value: values.email,
                onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
                  handlers.onEmail?.(event.target.value),
              }
            : { defaultValue: values.email })}
        />
      </div>

      <div className="legal__field">
        <label htmlFor="deletion-scope">What should we remove?</label>
        <select
          id="deletion-scope"
          name="scope"
          {...(handlers.onScope
            ? {
                value: values.scope,
                onChange: (event: React.ChangeEvent<HTMLSelectElement>) =>
                  handlers.onScope?.(event.target.value as "account" | "meta_data" | "all"),
              }
            : { defaultValue: values.scope })}
        >
          <option value="all">Everything: my account and the information from Meta</option>
          <option value="account">My Mediatic account and its contents</option>
          <option value="meta_data">Only the information we obtained through Meta</option>
        </select>
      </div>

      <div className="legal__field">
        <label htmlFor="deletion-details">Anything we should know? (optional)</label>
        <textarea
          id="deletion-details"
          name="details"
          rows={4}
          {...(handlers.onDetails
            ? {
                value: values.details,
                onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) =>
                  handlers.onDetails?.(event.target.value),
              }
            : { defaultValue: values.details })}
        />
      </div>

      <div className="legal__honeypot" aria-hidden="true">
        <label htmlFor="deletion-website">Website</label>
        <input id="deletion-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
    </>
  );
}
