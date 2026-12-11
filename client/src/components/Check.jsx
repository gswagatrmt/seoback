// Status badge: filled circle (colour from CSS via currentColor) with a white symbol.
// pass ✓ green, warning ! amber, fail ✗ red, info i blue (informational, not scored).
const MARKS = {
  ok: <path d="M5.8 10.3l2.8 2.8 5.6-5.8" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />,
  warn: <><path d="M10 5.5v5.5" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" /><circle cx="10" cy="14.3" r="1.25" fill="#fff" /></>,
  fail: <path d="M6.8 6.8l6.4 6.4M13.2 6.8l-6.4 6.4" stroke="#fff" strokeWidth="2" strokeLinecap="round" />,
  info: <><circle cx="10" cy="5.9" r="1.25" fill="#fff" /><path d="M10 9v5.6" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" /></>,
};

export default function Check({ ok, warn = false, info = false }) {
  const state = info ? "info" : ok ? "ok" : warn ? "warn" : "fail";
  const label = { ok: "Pass", warn: "Warning", fail: "Fail", info: "Information only" }[state];
  return (
    <span className={`check ${state}`} role="img" aria-label={label} title={label}>
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="10" cy="10" r="10" fill="currentColor" />
        {MARKS[state]}
      </svg>
    </span>
  );
}
