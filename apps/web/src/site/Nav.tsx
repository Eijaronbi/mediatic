import { Logo } from "../components/ui";
import { navigate } from "../hooks/useHashPath";

const LINKS: Array<{ id: string; label: string }> = [
  { id: "how-it-works", label: "How it works" },
  { id: "your-agents", label: "Your agents" },
  { id: "integrations", label: "Channels" },
  { id: "control", label: "Control" },
  { id: "faq", label: "Questions" },
];

export function Nav(): JSX.Element {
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
            Sign in
          </button>
          <button type="button" className="btn btn--primary" onClick={() => navigate("/console/signup")}>
            Start free
          </button>
        </div>
      </div>
    </header>
  );
}
