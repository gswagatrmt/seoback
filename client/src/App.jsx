import { useEffect, useRef, useState } from "react";
import Report from "./Report.jsx";

// Rebuilt from the deployed bundle (rankmetop.net/wp-content/uploads/seo-widget/seo-audit.js) on 2026-12-11.
// Dev uses the local API through the Vite proxy; a build uses the Render backend.
const API_BASE = import.meta.env.DEV ? "" : "https://seoback-g4ci.onrender.com";

function showFormError(msg) {
  const box = document.getElementById("errorMsg"); // lives in the WordPress form, outside React
  if (box) {
    box.textContent = msg;
    box.style.display = msg ? "block" : "none";
  }
}

export default function App() {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [progress, setProgress] = useState(0);
  const running = useRef(false);
  const [pdfBusy, setPdfBusy] = useState(false);

  // The WordPress form (#firstForm) calls window.ReactApp.runAudit(domain) on submit.
  // showReport is used by the server's PDF renderer (audit/pdf.js) to display a finished result.
  useEffect(() => {
    window.ReactApp = { runAudit, showReport };
  }, []);

  function showReport(result) {
    setErr("");
    setData(result);
    setLoading(false);
    setProgress(100);
  }

  async function downloadPdf() {
    setPdfBusy(true);
    try {
      const r = await fetch(`${API_BASE}/api/audit/pdf`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload: data }),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "PDF failed");
      const host = new URL(data.meta.url).hostname.replace(/^www\./, "");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await r.blob());
      a.download = `seo-audit-${host}-${new Date().toISOString().slice(0, 10)}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    } catch (ex) {
      setErr(`Could not create the PDF: ${ex.message}`);
    } finally {
      setPdfBusy(false);
    }
  }

  async function runAudit(url) {
    console.log("[App] runAudit called. Lock status:", { local: running.current, global: window.globalAuditRunning });
    if (running.current || window.globalAuditRunning) {
      console.warn("[App] Audit blocked by lock.");
      return;
    }
    running.current = window.globalAuditRunning = true;
    setErr("");
    setData(null);
    setLoading(true);
    setProgress(0);

    if (!/^(?!:\/\/)([a-zA-Z0-9-_]+\.)+[a-zA-Z]{2,}$/.test(url)) {
      showFormError("Please enter a valid website URL.");
      setLoading(false);
      running.current = window.globalAuditRunning = false;
      return;
    }
    showFormError("");

    // Fake progress: fast to 50, slower to 80, crawl to 95, then 100 when the API answers.
    const timer = setInterval(() => {
      setProgress((p) => {
        if (p >= 95) return 95;
        const step = p < 50 ? Math.random() * 0.4 + 0.1 : p < 80 ? Math.random() * 0.2 + 0.05 : Math.random() * 0.05 + 0.01;
        return Math.min(p + step, 95);
      });
    }, 500);

    try {
      const r = await fetch(`${API_BASE}/api/audit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(j.error || "Audit failed");
      clearInterval(timer);
      setProgress(100);
      const bg = document.querySelector(".elementor-element-b35b410"); // Elementor section behind the tool
      if (bg) bg.style.backgroundImage = "none";
      if (typeof window.adjustAuditBackground === "function") window.adjustAuditBackground();
      setData(j.result);
      setLoading(false);
    } catch (ex) {
      clearInterval(timer);
      setErr(ex.message || "Something went wrong.");
      setLoading(false);
      setProgress(0);
    } finally {
      running.current = window.globalAuditRunning = false;
    }
  }

  return (
    <div className="container">
      {loading && (
        <div className="loading-container" style={{ marginTop: "6px" }}>
          <span>{Math.round(progress)}% Complete</span>
          <div
            className="rmt-progress-bar rmt-progress-bar-striped rmt-progress-bar-animated"
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin="0"
            aria-valuemax="100"
            style={{
              width: `${progress}%`,
              backgroundColor: "#1B84FF",
              height: "30px",
              lineHeight: "28px",
              fontSize: "15px",
              fontWeight: "bold",
              letterSpacing: "2px",
              borderRadius: "4px",
            }}
          />
        </div>
      )}

      {err && (
        <div
          className="alert alert-danger"
          style={{ marginTop: "20px", padding: "15px", backgroundColor: "#f8d7da", color: "#721c24", border: "1px solid #f5c6cb", borderRadius: "4px" }}
        >
          <strong>Error:</strong> {err}
        </div>
      )}

      <div className="fullWidth" style={{ width: "100%" }}>
        {data && !loading && progress === 100 && (
          <div className="fade-in-up">
            {!window.__RMT_PDF__ && (
              <div style={{ display: "flex", justifyContent: "flex-end", margin: "8px 0" }}>
                <button type="button" className="btn" onClick={downloadPdf} disabled={pdfBusy}>
                  {pdfBusy ? "Preparing PDF…" : "Download PDF"}
                </button>
              </div>
            )}
            <Report data={data} />
          </div>
        )}
      </div>
    </div>
  );
}
