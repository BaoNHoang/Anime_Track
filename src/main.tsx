import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./app/App";
import "@fontsource-variable/manrope";
import "./styles.css";

const APP_UPDATE_INTERVAL_MS = 60 * 60 * 1000;

const updateServiceWorker = registerSW({
  immediate: true,
  onRegisteredSW: (_serviceWorkerUrl, registration) => {
    if (!registration) return;

    window.setInterval(() => {
      void registration.update().catch(() => undefined);
    }, APP_UPDATE_INTERVAL_MS);
  },
  onNeedRefresh: () => {
    void updateServiceWorker(true);
  }
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
