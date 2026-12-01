import React from "react";
import ReactDOM from "react-dom/client";
import { HashRouter } from "react-router-dom";
import App from "./App";
import "./index.css";
import "./playroom.css";
import { registerServiceWorker } from "./lib/push";
import { installNoZoom } from "./lib/noZoom";
import { initTheme } from "./lib/theme";

initTheme();
registerServiceWorker();
installNoZoom();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>,
);
