import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import "./app.css";

// Main window: suppress the browser/OS text selection menu and any native context
// (no Edge/right-click toolbar). Text fields keep their own editing affordances.
document.addEventListener("contextmenu", (event) => event.preventDefault());

const container = document.getElementById("root");
if (!container) throw new Error("Root container #root not found");

createRoot(container).render(<App />);
