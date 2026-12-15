import React from "react";
import ReactDOM from "react-dom/client";
import { ClerkProvider } from "@clerk/react";
import { App } from "./App";
import { getConfig, loadRuntimeConfig } from "./lib/config";
import { SiteContentProvider } from "./site/content";
import "./styles.css";

async function bootstrap(): Promise<void> {
  await loadRuntimeConfig();

  const container = document.getElementById("root");
  if (!container) {
    throw new Error("Root container missing");
  }

  const tree = (
    <React.StrictMode>
      <SiteContentProvider>
        <App />
      </SiteContentProvider>
    </React.StrictMode>
  );

  const publishableKey = getConfig().clerkPublishableKey.trim();

  ReactDOM.createRoot(container).render(
    publishableKey ? (
      <ClerkProvider
        publishableKey={publishableKey}
        afterSignOutUrl={`${window.location.origin}${window.location.pathname}#/`}
      >
        {tree}
      </ClerkProvider>
    ) : (
      tree
    ),
  );
}

void bootstrap();
