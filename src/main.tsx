import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { installDesktopShell } from "./shared/desktop-shell";
import "./app.css";

// Main window: no webpage chrome — no text selection, no native context menu.
installDesktopShell();

const container = document.getElementById("root");
if (!container) throw new Error("Root container #root not found");

createRoot(container).render(<App />);
