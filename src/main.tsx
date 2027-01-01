import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { TrainerStoreProvider } from "./lib/local-store";
import { registerOfflineServiceWorker } from "./lib/pwa-offline";
import "./styles.css";

registerOfflineServiceWorker();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <TrainerStoreProvider>
      <App />
    </TrainerStoreProvider>
  </StrictMode>,
);
