import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./index.css";
import App from "./App.jsx";

// Dev-only: Suppress the specific React warning about `checked` without `onChange`
// This avoids console noise while keeping component logic unchanged.
if (import.meta && import.meta.env && import.meta.env.DEV) {
  const originalError = console.error;
  console.error = (...args) => {
    const msg = String(args[0] ?? "");
    if (
      msg.includes(
        "You provided a `checked` prop to a form field without an `onChange` handler",
      )
    ) {
      return; // swallow this specific warning in development
    }
    originalError(...args);
  };
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
