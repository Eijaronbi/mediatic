import { useEffect } from "react";
import { LegalLayout } from "./LegalPage";
import { DeletionRequestForm } from "./DeletionRequestForm";
import { CONTACT_EMAIL, LEGAL_PAGES, SITE_URL } from "./content";

type LegalPage = (typeof LEGAL_PAGES)[number];

function pageBySlug(slug: string): LegalPage {
  const page = LEGAL_PAGES.find((candidate) => candidate.slug === slug);
  if (!page) throw new Error(`Unknown legal page: ${slug}`);
  return page;
}

function useLegalTitle(page: LegalPage): void {
  useEffect(() => {
    document.title = `${page.title} — mediatic`;

    const description = document.querySelector('meta[name="description"]');
    if (description) description.setAttribute("content", page.description);
  }, [page]);
}

export function PrivacyPolicy(): JSX.Element {
  const page = pageBySlug("privacy-policy");
  useLegalTitle(page);

  return <LegalLayout page={page} />;
}

export function Terms(): JSX.Element {
  const page = pageBySlug("terms");
  useLegalTitle(page);

  return <LegalLayout page={page} />;
}

export function DataDeletion(): JSX.Element {
  const page = pageBySlug("data-deletion");
  useLegalTitle(page);

  return (
    <LegalLayout page={page}>
      <DeletionRequestForm />
      <section className="legal__section">
        <h2 className="legal__heading">Other ways to reach us</h2>
        <p>
          Write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>, or use the form above. The
          Mediatic website is <a href={SITE_URL}>{SITE_URL.replace("https://", "")}</a>.
        </p>
      </section>
    </LegalLayout>
  );
}
