import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "@fontsource/instrument-serif/400-italic.css";
import { IconContext } from "@phosphor-icons/react";
import "./index.css";
import { TooltipProvider } from "./components/ui";
import { App } from "./App";

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <TooltipProvider delayDuration={250}>
        <IconContext.Provider value={{ weight: "regular", size: 16 }}>
          <App />
        </IconContext.Provider>
      </TooltipProvider>
    </StrictMode>,
  );
}
