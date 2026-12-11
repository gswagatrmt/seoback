import "dotenv/config";  // Loads environment variables from .env file
import express from "express";
import path from "path";
import bodyParser from "body-parser";
import { fileURLToPath } from "url";
import cors from "cors";

// Import audit and PDF functions from the 'audit' folder
import { auditSite } from "./audit/utils.js";  // Audit logic
import { renderPdf } from "./audit/pdf.js";    // PDF generation logic

// Use process.env to get environment variables for backend and frontend URLs
const FRONTEND_BASE = process.env.FRONTEND_URL;  // Get FRONTEND_URL from environment variable
console.log("API Base URL:", FRONTEND_BASE);
// Initialize Express app
const app = express();

// CORS setup to allow frontend communication from the specified origin
app.use(cors({
  origin: `${FRONTEND_BASE}`,  // Set the frontend URL dynamically from environment variable
  methods: ["GET", "POST"],
  allowedHeaders: ["Content-Type"]
}));

// Use bodyParser to parse incoming requests with JSON payload
app.use(bodyParser.json({ limit: "10mb" })); // PDF requests carry the full result incl. base64 screenshots

// Get the directory name from the current module URL (for ES Modules)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// --- SAFE /api/audit route ---
app.post("/api/audit", async (req, res) => {
  try {
    const { url } = req.body || {};
    if (!url) {
      return res.status(400).json({ ok: false, error: "Missing URL parameter" });
    }

    console.log(`[API] Received request for: ${url}`);

    // Stream mode (new widget sends stream:true): one JSON line per real step, then the result line.
    // Old widgets omit it and get the plain single JSON answer below.
    if (req.body.stream) {
      res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("X-Accel-Buffering", "no");
      res.flushHeaders();
      const send = (obj) => res.write(JSON.stringify(obj) + "\n");
      const result = await auditSite(url, (step) => send({ step })).catch((err) => {
        console.error("[AUDIT] auditSite() error:", err.message);
        return null;
      });
      send(result ? { ok: true, result } : { ok: false, error: "Audit process failed (no result returned). Check server logs." });
      return res.end();
    }

    // Run the SEO audit using the auditSite function, which is assumed to be imported from 'audit/utils.js'
    const result = await auditSite(url).catch(err => {
      console.error("[AUDIT] auditSite() error:", err.message);
      if (err.stack) console.error(err.stack);
      return null;  // In case of an error in auditSite(), return null to avoid crashing the server
    });

    // If auditSite failed (no result), return a failure response
    if (!result) {
      console.log("[AUDIT] Returning clean failure JSON.");
      return res.status(500).json({
        ok: false,
        error: "Audit process failed (no result returned). Check server logs.",
      });
    }

    // Defensive: ensure we always send something
    if (!result || typeof result !== "object") {
      console.error("[AUDIT] No valid result returned");
      return res.status(500).json({ ok: false, error: "Audit returned no data" });
    }

    console.log(`[AUDIT] Completed successfully for: ${url}`);
    return res.json({ ok: true, result });

  } catch (err) {
    // Catch any other errors that may occur
    console.error("[AUDIT] Fatal error:", err);
    return res.status(500).json({
      ok: false,
      error: err.message || "Unknown server error"
    });
  }
});

// --- SAFE /api/audit/pdf route ---
app.post("/api/audit/pdf", async (req, res) => {
  try {
    const { payload } = req.body || {};
    if (!payload) return res.status(400).json({ ok: false, error: "Missing payload" });

    console.log("[PDF] Generating report...");

    // Generate the PDF using the renderPdf function (assumed to be imported from 'audit/pdf.js')
    const buffer = await renderPdf(payload);
    if (!buffer?.length) throw new Error("Empty PDF buffer");

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", "attachment; filename=seo-audit.pdf");
    res.end(buffer, "binary");

    console.log("[PDF] PDF successfully generated and sent.");
  } catch (err) {
    // Catch any errors that occur during PDF generation
    console.error("[PDF] Error:", err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// --- New /api/ping route ---
// A simple ping endpoint that can be hit every 5 minutes by uptimerobot
app.get("/api/ping", (req, res) => {
  console.log("[PING] Received ping request.");
  res.status(200).json({ ok: true, message: "Server is alive" });
});

// Set up the backend server to listen on the specified port (default to 8080)
const PORT = process.env.PORT || 8080;
app.listen(PORT, () => console.log(`SEO Audit running on :${PORT}`));

// Serve built client only in production
if (process.env.NODE_ENV === "production") {
  const dist = path.join(__dirname, "client", "dist"); // Path to build folder
  app.use(express.static(dist)); // Serve static files from the dist folder

  // Serve the React app's index.html for any route that isn't handled by the API
  app.get("*", (_, res) => res.sendFile(path.join(dist, "index.html")));
}
