import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { installDesktopShell } from "./shared/desktop-shell";
import "./app.css";

// Main window: no webpage chrome — no text selection, no native context menu.
installDesktopShell();
// The native frame is gone, so this page paints the window itself: rounded card,
// its own rim and the title bar with the window controls.
document.body.classList.add("main-mode");

const container = document.getElementById("root");
if (!container) throw new Error("Root container #root not found");

createRoot(container).render(<App />);
