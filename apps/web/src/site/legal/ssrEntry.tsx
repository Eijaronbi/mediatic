import { renderToStaticMarkup } from "react-dom/server";
import { LegalLayout } from "./LegalPage";
import { DeletionRequestFieldsView } from "./DeletionRequestFields";
import { CONTACT_EMAIL, LEGAL_PAGES, SITE_URL } from "./content";

type LegalPage = (typeof LEGAL_PAGES)[number];

function pageBySlug(slug: string): LegalPage {
  const page = LEGAL_PAGES.find((candidate) => candidate.slug === slug);
  if (!page) throw new Error(`Unknown legal page: ${slug}`);
  return page;
}

/**
 * The static copy of the deletion form.
 *
 * The console drives the same fields from React state. On the static page the
 * browser handles the fields, and the small script that ships with the page
 * sends the request.
 */
function staticDeletionForm(): JSX.Element {
  return (
    <>
      <section className="legal__section legal__form" id="request-form">
        <h2 className="legal__heading">Ask us to delete your information</h2>
        <p>
          Fill this in and the request goes straight into our records. You do not need an active
          account. We will work through it in the order requests arrive.
        </p>
        <form className="legal__form-body" id="deletion-request-form">
          <DeletionRequestFieldsView values={{ email: "", scope: "all", details: "" }} />
          <button type="submit" className="btn btn--primary">
            Send the request
          </button>
        </form>
        <p className="legal__message" hidden />
      </section>
      <section className="legal__section">
        <h2 className="legal__heading">Other ways to reach us</h2>
        <p>
          Write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>, or use the form above. The
          Mediatic website is <a href={SITE_URL}>{SITE_URL.replace("https://", "")}</a>.
        </p>
      </section>
    </>
  );
}

/** Renders one legal page as the HTML that goes into the static file. */
export function renderLegalPage(slug: string): string {
  const page = pageBySlug(slug);

  return renderToStaticMarkup(
    <LegalLayout page={page}>{slug === "data-deletion" ? staticDeletionForm() : null}</LegalLayout>,
  );
}

export function legalPageMetadata(slug: string): { title: string; description: string } {
  const page = pageBySlug(slug);
  return { title: page.title, description: page.description };
}
