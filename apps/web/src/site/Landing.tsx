import { useReveal } from "../hooks/useReveal";
import { Nav } from "./Nav";
import { Hero } from "./Hero";
import { Platform } from "./Platform";
import { AgentRoster, IntegrationWall } from "./Registry";
import { CallToAction, Faq, Footer, Governance, Pricing } from "./Governance";

export function Landing(): JSX.Element {
  useReveal();

  return (
    <div className="site">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Nav />
      <main id="main">
        <Hero />
        <Platform />
        <AgentRoster />
        <IntegrationWall />
        <Governance />
        <Pricing />
        <Faq />
        <CallToAction />
      </main>
      <Footer />
    </div>
  );
}
