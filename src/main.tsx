import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/instrument-sans";
import "./style.css";
import { App } from "./app.tsx";
import { useLibrary } from "./lib/library.ts";
import { initPlayer } from "./lib/player.ts";
import { initPwa } from "./lib/pwa.ts";

const start = () => {
  initPlayer(); initPwa();
  createRoot(document.getElementById("root")!).render(<StrictMode><HashRouter><App /></HashRouter></StrictMode>);
};
if (useLibrary.persist.hasHydrated()) start(); else useLibrary.persist.onFinishHydration(start);
