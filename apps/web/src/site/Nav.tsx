import { Logo } from "../components/ui";
import { navigate } from "../hooks/useHashPath";
import { useSiteText } from "./content";

const LINKS: Array<{ id: string; label: string }> = [
  { id: "how-it-works", label: "How it works" },
  { id: "your-agents", label: "Your agents" },
  { id: "integrations", label: "Channels" },
  { id: "pricing", label: "Cost" },
  { id: "faq", label: "Questions" },
];

export function Nav(): JSX.Element {
  const text = useSiteText();

  const scrollTo = (id: string): void => {
    const target = document.getElementById(id);
    if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <header className="nav">
      <div className="nav__inner">
        <a href="#/" onClick={() => navigate("/")} aria-label="mediatic home">
          <Logo sub="OS" />
        </a>
        <nav className="nav__links" aria-label="Primary">
          {LINKS.map((link) => (
            <button key={link.id} type="button" className="nav__link" onClick={() => scrollTo(link.id)}>
              {link.label}
            </button>
          ))}
        </nav>
        <div className="nav__actions">
          <button type="button" className="btn btn--ghost" onClick={() => navigate("/console/signin")}>
            {text("nav.signIn")}
          </button>
          <button type="button" className="btn btn--primary" onClick={() => navigate("/console/signup")}>
            {text("nav.start")}
          </button>
        </div>
      </div>
    </header>
  );
}
