import { useLayoutEffect, useState } from "react";

// Max tiles shown; the rest is one "+N more" line (keeps it beside Coverage on PDF page 1).
const MAX = 6;

// Reads the rendered report: every failed check, then every warning, with its section and section colour.
// Reading the DOM (not the audit data) guarantees the list always matches the ✗/! badges the reader sees.
function collectIssues(root) {
  return [
    ...root.querySelectorAll(".element-header .check.fail"),
    ...root.querySelectorAll(".element-header .check.warn"),
  ].map((c) => {
    const name = c.closest(".element-header").querySelector("strong")?.textContent.trim();
    const title = c.closest(".card")?.querySelector(".section-title");
    return name && {
      name,
      warn: c.classList.contains("warn"),
      section: title?.textContent.replace(/\s*Results\s*$/, "").trim(),
      color: title ? getComputedStyle(title).backgroundColor : "#6B7280",
    };
  }).filter(Boolean);
}

export default function PriorityFixes({ data }) {
  const [issues, setIssues] = useState([]);

  // Layout effect: runs after the whole report is in the DOM but before paint, so no empty-then-filled flash.
  useLayoutEffect(() => {
    const root = document.getElementById("seo-audit-root");
    if (root) setIssues(collectIssues(root));
  }, [data]);

  const rest = issues.slice(MAX);
  return (
    <div className="card priority-fixes" data-count={issues.length}>
      <div className="pf-head">
        <div className="pf-titles">
          <div className="box-title">{issues.length ? "Priority Fixes" : "No Priority Fixes"}</div>
          <div className="box-sub">{issues.length ? "Fixing these checks will raise your score the most." : "Every check passed. Great work!"}</div>
        </div>
        <div className={`pf-count ${issues.length ? "" : "ok"}`}>{issues.length ? issues.length : "✓"}</div>
      </div>
      {issues.length > 0 && (
        <div className="pf-list">
          {issues.slice(0, MAX).map((i, n) => (
            <div key={i.name} className={`pf-tile ${i.warn ? "warn" : "fail"}`} style={{ borderLeftColor: i.color }}>
              <div className="pf-num">{n + 1}</div>
              <div className="pf-text">
                <div className="pf-name">{i.name}</div>
                <div className="pf-meta">{[i.section, i.warn ? "Minor" : "Fix"].filter(Boolean).join(" · ")}</div>
              </div>
            </div>
          ))}
          {rest.length > 0 && (
            <div className="pf-more">+ {rest.length} more minor item{rest.length > 1 ? "s" : ""}: {rest.map((i) => i.name).join(", ")}</div>
          )}
        </div>
      )}
    </div>
  );
}
