import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "../styles.css";

// Mounts into the WordPress page's #seo-audit-root (same as the deployed bundle).
const container = document.getElementById("seo-audit-root");
if (!container) {
  console.error("Container #seo-audit-root not found.");
} else if (window.seoAuditMounted) {
  console.warn("React app already mounted. Skipping second mount.");
} else {
  console.log("React mounting started...");
  createRoot(container).render(<App />);
  console.log("React mounted to #seo-audit-root.");
  window.seoAuditMounted = true;
}
