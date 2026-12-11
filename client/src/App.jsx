import { useEffect, useRef, useState } from "react";
import Report from "./Report.jsx";

// Rebuilt from the deployed bundle (rankmetop.net/wp-content/uploads/seo-widget/seo-audit.js) on 2026-12-11.
// Dev uses the local API through the Vite proxy; a build uses the Render backend.
const API_BASE = import.meta.env.DEV ? "" : "https://seoback-g4ci.onrender.com";

// Server steps in the order auditSite runs them, with the slice of the bar each one owns.
const STEPS = {
  fetch: { from: 2, to: 10, label: "Fetching your page…" },
  checks: { from: 10, to: 40, label: "Checking on-page SEO, technical SEO, social profiles, local SEO…" },
  speed: { from: 40, to: 74, label: "Measuring page speed with Google PageSpeed…" },
  screens: { from: 74, to: 92, label: "Capturing desktop and mobile screenshots…" },
  score: { from: 92, to: 97, label: "Scoring your results…" },
};
const ORDER = Object.keys(STEPS); // tracker order under the bar
const SHORT = { fetch: "Page", checks: "Checks", speed: "Speed", screens: "Screenshots", score: "Score" };
const CHECKS = ["onpage", "tech", "social", "local"];
const CHECK_NAMES = { onpage: "on-page SEO", tech: "technical SEO", social: "social profiles", local: "local SEO" };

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
  const [stepLabel, setStepLabel] = useState("");
  const [stepIdx, setStepIdx] = useState(0);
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

    // One smooth flow, never a jump: the bar always moves, and its speed grows with progress
    // (slow start, faster middle, fastest when the result arrives). The server's real steps only set
    // how far it may run (cap); near the cap it slows down but keeps moving. No steps (older server,
    // or joining an audit already running) -> a time-based cap keeps it going.
    const start = Date.now();
    let p = 0, cap = STEPS.fetch.to;
    const pending = new Set(CHECKS);
    setStepLabel(STEPS.fetch.label);
    setStepIdx(0);
    const timer = setInterval(() => {
      const limit = Math.max(cap, Math.min(90, (Date.now() - start) / 1000 * 1.2));
      // % per 100 ms: grows with progress (slow -> fast), plus a smooth catch-up when the server is well ahead.
      let v = 0.04 + p * 0.003 + Math.max(0, limit - p - 8) * 0.012;
      const room = limit - p;
      if (room < 8) v = Math.max(v * Math.max(0, room / 8), 0.05); // ease near the cap, never below 0.5%/s
      // Tuned against real step timings (local, live, fast site): no stalls, finish run under ~0.8 s.
      p = Math.min(p + v, 97);
      setProgress(p);
    }, 100);
    const onStep = (step) => {
      if (STEPS[step]) {
        cap = STEPS[step].to;
        setStepLabel(STEPS[step].label);
        setStepIdx(ORDER.indexOf(step));
      } else if (pending.delete(step)) {
        cap = Math.min(STEPS.checks.to, cap + 6); // one of the four parallel checks finished
        setStepLabel(pending.size ? `Checking ${[...pending].map((c) => CHECK_NAMES[c]).join(", ")}…` : "All checks done…");
      }
    };
    // Result is in: run to 100% with growing steps (fastest at the close), then show the report.
    const finish = () => new Promise((resolve) => {
      clearInterval(timer);
      let step = 0.8;
      const fin = setInterval(() => {
        step *= 1.12;
        p = Math.min(100, p + step);
        setProgress(p);
        if (p >= 100) { clearInterval(fin); setTimeout(resolve, 150); }
      }, 40);
    });

    try {
      const r = await fetch(`${API_BASE}/api/audit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, stream: true }),
      });
      // Reads newline-delimited JSON: {step} lines, then the {ok, result} line. A plain JSON answer is one line too.
      let j = null, buf = "";
      const reader = r.body.getReader(), dec = new TextDecoder();
      const handle = (line) => {
        if (!line.trim()) return;
        const msg = JSON.parse(line);
        if (msg.step) onStep(msg.step); else j = msg;
      };
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop();
        lines.forEach(handle);
      }
      handle(buf);
      if (!r.ok || !j?.ok) throw new Error(j?.error || "Audit failed");
      setStepLabel("Done! Preparing your report…");
      setStepIdx(ORDER.length);
      await finish();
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
        <>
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
        <ol className="progress-steps" aria-hidden="true">
          {ORDER.map((k, i) => (
            <li key={k} className={i < stepIdx ? "done" : i === stepIdx ? "active" : ""}>
              <span className="ps-dot" />
              <span className="ps-name">{SHORT[k]}</span>
            </li>
          ))}
        </ol>
        {stepLabel && <div className="progress-step" aria-live="polite">{stepLabel}</div>}
        </>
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
            <Report
              data={data}
              actions={!window.__RMT_PDF__ && (
                <button type="button" className="btn" onClick={downloadPdf} disabled={pdfBusy}>
                  {pdfBusy ? "Preparing PDF…" : "Download PDF"}
                </button>
              )}
            />
          </div>
        )}
      </div>
    </div>
  );
}
