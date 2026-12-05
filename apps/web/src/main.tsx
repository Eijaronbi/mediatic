import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import { loadRuntimeConfig } from "./lib/config";
import "./styles.css";

async function bootstrap(): Promise<void> {
  await loadRuntimeConfig();

  const container = document.getElementById("root");
  if (!container) {
    throw new Error("Root container missing");
  }

  ReactDOM.createRoot(container).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}

void bootstrap();
