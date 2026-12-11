// audit/pdf.js — one-click PDF of the real report.
// Opens the widget page (same bundle users see), shows the audit result in it, and prints it.
// Replaces the old hand-written HTML template that duplicated Report.jsx.
import { getBrowser } from "./utils.js";

// Production: Express serves client/dist on the same port. Dev: Vite dev server.
const PDF_PAGE_URL =
  process.env.PDF_PAGE_URL ||
  (process.env.NODE_ENV === "production" ? `http://127.0.0.1:${process.env.PORT || 8080}/` : "http://localhost:5173/");

export async function renderPdf(payload) {
  const browser = await getBrowser(); // reuse the audit's Chrome (512 MB on Render)
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: 1100, height: 1400 });
    await page.evaluateOnNewDocument(() => { window.__RMT_PDF__ = true; }); // App hides the PDF button
    await page.goto(PDF_PAGE_URL, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForFunction(() => window.ReactApp?.showReport, { timeout: 30000 });

    // Keep only the widget root (drops the form / any page chrome), add the RankMeTop cover header, render the report.
    await page.evaluate((data) => {
      const root = document.getElementById("seo-audit-root");
      const head = document.createElement("div");
      head.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:24px;padding:18px 28px;margin:0 auto 8px;max-width:1200px;border-bottom:4px solid #FFD200;font-family:Inter,Arial,sans-serif";
      const logo = document.createElement("img");
      logo.src = "/rankmetop-logo.png";
      logo.alt = "RankMeTop";
      logo.style.height = "44px";
      const info = document.createElement("div");
      info.style.cssText = "text-align:right;color:#1C1E21";
      const title = document.createElement("div");
      title.style.cssText = "font-size:20px;font-weight:800";
      title.textContent = "SEO Audit Report";
      const sub = document.createElement("div");
      sub.style.cssText = "font-size:12px;color:#6B7280;margin-top:4px";
      sub.textContent = `${data?.meta?.url || ""} · ${new Date(data?.meta?.fetchedAt || Date.now()).toLocaleDateString()}`; // textContent: URL comes from the request
      info.append(title, sub);
      head.append(logo, info);
      document.body.replaceChildren(head, root);
      document.title = `SEO Audit Report – ${data?.meta?.url || ""} – RankMeTop`; // becomes the PDF's title
      document.body.style.background = "#fff";
      window.ReactApp.showReport(data);
    }, payload);

    await page.waitForSelector("#seo-audit-root .fade-in-up", { timeout: 30000 });

    // PDF-only extras: SERP preview moved into On-Page, and the back cover.
    await page.evaluate(() => {
      const el = (tag, css, text) => { const n = document.createElement(tag); if (css) n.style.cssText = css; if (text) n.textContent = text; return n; };
      const font = "font-family:Inter,Arial,sans-serif;";

      // Priority Fixes and Coverage are part of the report itself (PriorityFixes.jsx); the back cover only needs the count.
      const fixCount = Number(document.querySelector("#seo-audit-root .priority-fixes")?.dataset.count || 0);

      // The SERP preview is short and would sit alone on a page; show it inside On-Page, after its intro.
      const serp = [...document.querySelectorAll("#seo-audit-root .card")].find((c) => c.querySelector("h2")?.textContent.includes("SERP"));
      const onpageIntro = [...document.querySelectorAll("#seo-audit-root .section-title")].find((t) => /On-Page/i.test(t.textContent))?.closest(".card")?.querySelector(".section-intro");
      if (serp && onpageIntro) onpageIntro.after(serp);

      // Back cover: always its own last page, so it never ends up as a stray box.
      // min-height ≈ A4 height minus the 16mm top/bottom margins.
      const cta = el("div", `${font}break-before:page;break-inside:avoid;min-height:255mm;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 40px`);
      const logo = el("img", "height:56px;margin-bottom:36px");
      logo.src = "/rankmetop-logo.png";
      const heading = el("div", "font-family:Poppins,Inter,Arial,sans-serif;font-size:34px;font-weight:800;color:#1C1E21;line-height:1.2;max-width:640px",
        fixCount ? "Want help fixing these issues?" : "Want to grow even faster?");
      const sub = el("div", "font-size:16px;line-height:1.6;color:#4B5563;margin:14px 0 28px;max-width:600px",
        fixCount
          ? `This report found ${fixCount} priority fix${fixCount > 1 ? "es" : ""}. RankMeTop's SEO team can turn it into a clear action plan that brings in more leads.`
          : "Your site passed every check. RankMeTop's team can help you turn strong SEO into more leads and booked jobs.");
      const services = el("div", "display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-bottom:34px");
      for (const s of ["SEO", "AI SEO", "PPC", "Local Service Ads", "Website Design"]) {
        services.append(el("span", "font-size:12.5px;font-weight:700;color:#1C1E21;background:#FFF6CC;border:1px solid #FFD200;border-radius:999px;padding:6px 14px", s));
      }
      const panel = el("div", "background:#1C1E21;color:#fff;border-radius:18px;padding:26px 32px;width:100%;max-width:560px;box-sizing:border-box");
      const btn = el("a", "display:inline-block;background:#FFD200;color:#1C1E21;font-weight:800;font-size:16px;border-radius:999px;padding:12px 28px;text-decoration:none", "Book a free strategy call →");
      btn.href = "https://rankmetop.net/schedule/";
      panel.append(
        btn,
        el("div", "font-size:13px;color:#D1D5DB;margin-top:14px", "rankmetop.net/schedule"),
        el("div", "font-size:15px;font-weight:700;margin-top:14px", "(408) 404-5636  ·  hello@rankmetop.net"),
        el("div", "font-size:12.5px;color:#9CA3AF;margin-top:6px", "360 S Baywood Ave, San Jose, CA 95128")
      );
      cta.append(logo, heading, sub, services, panel);
      document.body.append(cta);
    });
    // Wait for images (screenshots, favicon) and the 0.8s fade-in to finish.
    await page.evaluate(async () => {
      await Promise.all([...document.images].map((i) => (i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; }))));
      await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {})));
    });

    const url = payload?.meta?.url || "";
    const date = new Date(payload?.meta?.fetchedAt || Date.now()).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    const small = 'style="font-size:9px;color:#6B7280;width:100%;padding:0 12mm;font-family:Arial,sans-serif;display:flex;justify-content:space-between"';

    return await page.pdf({
      format: "A4",
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: `<div ${small}><span>RankMeTop SEO Audit · ${esc(url)}</span><span>${esc(date)}</span></div>`,
      footerTemplate: `<div ${small}><span>Generated by RankMeTop · rankmetop.net</span><span>Page <span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
      margin: { top: "16mm", bottom: "16mm", left: "8mm", right: "8mm" },
    });
  } finally {
    await page.close().catch(() => {});
  }
}
