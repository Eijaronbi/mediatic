import type { ReactNode } from "react";
import { Logo } from "../../components/ui";
import type { LegalPage } from "./content";

export function LegalHeader(): JSX.Element {
  return (
    <header className="legal__bar">
      <div className="legal__bar-inner">
        <a href="/" className="legal__brand" aria-label="mediatic home">
          <Logo sub="OS" />
        </a>
        <a className="legal__back" href="/">
          Back to mediatic
        </a>
      </div>
    </header>
  );
}

export function LegalLayout({
  page,
  children,
}: {
  page: LegalPage;
  children?: ReactNode;
}): JSX.Element {
  return (
    <div className="site legal">
      <LegalHeader />
      <main className="legal__main">
        <header className="legal__intro">
          <p className="eyebrow">{page.eyebrow}</p>
          <h1 className="legal__title">{page.title}</h1>
          <p className="legal__lede">{page.intro}</p>
          <p className="legal__updated">Last updated {page.updated}</p>
        </header>

        <div className="legal__body">
          {page.sections.map((section) => (
            <section className="legal__section" key={section.id} id={section.id}>
              <h2 className="legal__heading">{section.heading}</h2>
              {section.paragraphs?.map((paragraph) => (
                <p key={paragraph.slice(0, 48)}>{paragraph}</p>
              ))}
              {section.bullets ? (
                <ul>
                  {section.bullets.map((bullet) => (
                    <li key={bullet.slice(0, 48)}>{bullet}</li>
                  ))}
                </ul>
              ) : null}
              {section.steps ? (
                <ol className="legal__steps">
                  {section.steps.map((step) => (
                    <li key={step.title}>
                      <strong>{step.title}</strong>
                      <span>{step.body}</span>
                    </li>
                  ))}
                </ol>
              ) : null}
              {section.paragraphsAfter?.map((paragraph) => (
                <p key={paragraph.slice(0, 48)}>{paragraph}</p>
              ))}
            </section>
          ))}
          {children}
        </div>
      </main>
      <LegalFooter />
    </div>
  );
}

export function LegalFooter(): JSX.Element {
  return (
    <footer className="legal__footer">
      <div className="legal__footer-inner">
        <p className="muted">
          mediatic is an independent platform. It is not owned, operated or endorsed by Meta, Google,
          TikTok or any other advertising platform.
        </p>
        <nav aria-label="Legal">
          <a href="/privacy-policy/">Privacy Policy</a>
          <a href="/terms/">Terms of Service</a>
          <a href="/data-deletion/">Data Deletion Instructions</a>
        </nav>
      </div>
    </footer>
  );
}
