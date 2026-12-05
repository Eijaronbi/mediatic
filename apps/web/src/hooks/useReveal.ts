import { useEffect } from "react";

const FALLBACK_DELAY_MS = 2_500;

function revealAll(): void {
  for (const node of document.querySelectorAll<HTMLElement>(".reveal")) {
    node.dataset.visible = "true";
  }
}

export function useReveal(): void {
  useEffect(() => {
    const nodes = Array.from(document.querySelectorAll<HTMLElement>(".reveal"));
    if (nodes.length === 0) return;

    if (typeof IntersectionObserver === "undefined") {
      revealAll();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            (entry.target as HTMLElement).dataset.visible = "true";
            observer.unobserve(entry.target);
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    );

    const observeAll = (): void => {
      for (const node of document.querySelectorAll<HTMLElement>(".reveal:not([data-visible='true'])")) {
        observer.observe(node);
      }
    };

    observeAll();

    const mutations = new MutationObserver(() => observeAll());
    mutations.observe(document.body, { childList: true, subtree: true });

    const fallback = window.setTimeout(revealAll, FALLBACK_DELAY_MS);

    return () => {
      window.clearTimeout(fallback);
      mutations.disconnect();
      observer.disconnect();
    };
  }, []);
}
