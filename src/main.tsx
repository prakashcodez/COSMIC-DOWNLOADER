import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { DownloadQueueProvider } from "./state/downloadQueue";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/shell.css";
import "./styles/controls.css";
import "./styles/home.css";
import "./styles/explore.css";
import "./styles/downloads.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <DownloadQueueProvider>
      <App />
    </DownloadQueueProvider>
  </React.StrictMode>
);
