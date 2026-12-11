import HalfGauge from "./components/HalfGauge.jsx";
import FullGauge from "./components/FullGauge.jsx";
import Radar from "./components/Radar.jsx";
import Badge from "./components/Badge.jsx";
import Kpi from "./components/Kpi.jsx";
import Check from "./components/Check.jsx";
import SocialIcon from "./components/SocialIcon.jsx";
import PriorityFixes from "./components/PriorityFixes.jsx";

// Same score bands as the gauge number colours (FullGauge).
const scoreTone = (n) => (n >= 90 ? "tone-a" : n >= 80 ? "tone-b" : n >= 65 ? "tone-c" : n >= 50 ? "tone-d" : "tone-e");
import SerpPreview from "./components/SerpPreview.jsx";
import HeadingMatrix from "./components/HeadingMatrix.jsx";
import { useState } from "react";

// Keywords arrive lowercase; show acronyms in caps and other words capitalised ("plumbing hvac" -> "Plumbing HVAC").
const ACRONYMS = new Set(["seo", "hvac", "ppc", "ai", "ux", "ui", "usa", "us", "uk", "llc", "crm", "b2b", "b2c", "roi", "faq", "diy", "ac", "it", "pr", "cbd", "nyc", "la", "ca", "tx", "fl", "ny"]);
const niceWord = (s = "") =>
  s.split(" ").map((w) => (ACRONYMS.has(w.toLowerCase()) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");

// "164 characters, 4 over the recommended 130–160."
const lengthMsg = (len, min, max) =>
  len < min ? `${len} characters, ${min - len} under the recommended ${min}–${max}.`
  : len > max ? `${len} characters, ${len - max} over the recommended ${min}–${max}.`
  : `${len} characters, within the recommended ${min}–${max}.`;

// Social networks shown in "Linked Social Profiles" (always = listed even when missing); logos in SocialIcon.jsx.
const SOCIALS = [
  { key: "facebook", name: "Facebook", always: true },
  { key: "instagram", name: "Instagram", always: true },
  { key: "linkedin", name: "LinkedIn", always: true },
  { key: "youtube", name: "YouTube", always: true },
  { key: "twitter", name: "X (Twitter)", always: true },
  { key: "tiktok", name: "TikTok" },
  { key: "pinterest", name: "Pinterest" },
];
// "https://www.instagram.com/rankmetopofficials/" -> "@rankmetopofficials"
const handleOf = (url) => {
  try {
    const u = new URL(url);
    const parts = u.pathname.split("/").filter(Boolean).filter((p) => !["company", "in", "user", "c", "channel"].includes(p));
    const last = parts[parts.length - 1];
    return last ? (last.startsWith("@") ? last : `@${last}`) : u.hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

// Platform-specific "where to do it" tips, keyed by check then by detected platform (tech.platform.name).
// Unknown platform → no tip, so the fix text stays generic.
const TIPS = {
  alt: {
    WordPress: "In WordPress: Media Library → select the image → Alt Text.",
    Shopify: "In Shopify: open the product or file → click the image → Add alt text.",
    Wix: "In Wix: click the image → Settings → “What's in the image?”.",
    Squarespace: "In Squarespace: edit the image block → Image → Alt text.",
    Webflow: "In Webflow: Assets panel → image settings → Alt text.",
  },
  favicon: {
    WordPress: "In WordPress: Appearance → Customize → Site Identity → Site Icon.",
    Shopify: "In Shopify: Online Store → Themes → Customize → Theme settings → Favicon.",
    Wix: "In Wix: Settings → Website Settings → Favicon.",
    Squarespace: "In Squarespace: Design → Browser Icon.",
    Webflow: "In Webflow: Site settings → General → Favicon.",
  },
  seo: {
    WordPress: "In WordPress, an SEO plugin such as Yoast or Rank Math lets you set this per page.",
    Shopify: "In Shopify: edit the page or product → Search engine listing.",
    Wix: "In Wix: page menu → SEO basics.",
    Squarespace: "In Squarespace: Page settings → SEO.",
    Webflow: "In Webflow: Page settings → SEO and Open Graph settings.",
  },
  schema: {
    WordPress: "In WordPress, Yoast, Rank Math or Schema Pro can generate it.",
    Shopify: "Most Shopify themes add product schema; add Organization schema with a schema app or in theme.liquid.",
    Wix: "In Wix: page SEO settings → Advanced SEO → Structured Data Markup.",
    Squarespace: "In Squarespace: add JSON-LD via Settings → Advanced → Code Injection.",
    Webflow: "In Webflow: add JSON-LD in Page settings → Custom code.",
  },
  sitemap: {
    WordPress: "WordPress has a built-in /wp-sitemap.xml; SEO plugins add a better one.",
    Shopify: "Shopify creates /sitemap.xml automatically.",
    Wix: "Wix creates /sitemap.xml automatically once the site is published and connected to a domain.",
    Squarespace: "Squarespace creates /sitemap.xml automatically.",
    Webflow: "In Webflow: Site settings → SEO → Auto-generate sitemap.",
  },
};

// Specific problems a check found (from the audit's "issues" arrays).
function Issues({ list }) {
  if (!list?.length) return null;
  return <ul className="issue-list">{list.map((i) => <li key={i}>{i}</li>)}</ul>;
}

// Shown under a check that failed or has a warning.
const Fix = ({ show, children }) =>
  show ? <p className="fix"><strong>How to fix:</strong> {children}</p> : null;

const Meter = ({ v }) => (
  <div className="meter">
    <div style={{ width: `${v}%` }} />
  </div>
);

function scoreColor(score) {
  const s = Number(score) || 0;
  if (s >= 90) return "#16A34A";   // Dark Green - Excellent
  if (s >= 80) return "#4ADE80";   // Light Green - Good
  if (s >= 65) return "#F59E0B";   // Yellow - Fair
  if (s >= 50) return "#F97316";   // Orange - Weak
  if (s >= 30) return "#DC2626";   // Red - Poor
  return "#B91C1C";                // Dark Red - Very Poor
}


// Dynamic section introduction generator (context-aware)
function getSectionIntro(section, score) {
  const s = score || 0;
  let heading = "";
  let paragraph = "";

  const tone = s >= 85 ? "high" : s >= 60 ? "medium" : "low";

  switch (section.toLowerCase()) {
    case "on-page seo":
      if (tone === "high") {
        heading = "Your On-Page SEO is strong but can be refined further";
        paragraph = `Your page demonstrates solid On-Page SEO fundamentals. Key tags, headings, and content length appear well-structured.
Even with this performance, consider periodically reviewing title and meta tag precision, keyword balance, and page hierarchy 
to maintain and strengthen ranking stability over time.`;
      } else if (tone === "medium") {
        heading = "Your On-Page SEO could be better";
        paragraph = `The page has a fair level of On-Page optimization but several components still need improvement.
Optimizing titles, meta tags, headings, and textual relevance can help search engines interpret the content with more clarity 
and support higher visibility across relevant keywords.`;
      } else {
        heading = "Your On-Page SEO requires significant improvement";
        paragraph = `Key On-Page SEO components are missing or poorly configured. Title tags, meta descriptions, and 
headings may not be aligned to your content intent. Addressing these issues can dramatically improve indexing quality, 
keyword recognition, and user engagement from search results.`;
      }
      break;

    case "usability":
      if (tone === "high") {
        heading = "Your site’s usability is well-optimized";
        paragraph = `The site delivers a consistent experience across devices with proper viewport configuration and user-focused design.
To improve more, test accessibility elements and ensure interactive areas are touch-friendly on all screen sizes.`;
      } else if (tone === "medium") {
        heading = "Your site’s usability is fair but can improve";
        paragraph = `Your site performs decently in terms of usability, though small issues may reduce comfort on mobile devices.
Improving font readability, tap target sizing, and navigation simplicity will enhance the browsing experience.`;
      } else {
        heading = "Your site’s usability needs major attention";
        paragraph = `Usability problems may hinder visitors from easily navigating your site.
Missing viewport settings, layout inconsistencies, or unoptimized mobile behavior can lead to frustration and higher bounce rates.
Fixing these areas will improve engagement and retention.`;
      }
      break;

    case "performance":
      if (tone === "high") {
        heading = "Your website performance is excellent";
        paragraph = `Your site loads efficiently with minimal overhead and optimized assets.
Keep monitoring file sizes, caching policies, and JavaScript execution time to maintain peak performance levels.`;
      } else if (tone === "medium") {
        heading = "Your website performance can be optimized";
        paragraph = `Your site performs moderately well but gains remain on the table.
Review image compression, script loading order, and caching strategies to improve speed and responsiveness.`;
      } else {
        heading = "Your website performance is below expectations";
        paragraph = `Your site’s loading speed and transfer size may be slowing users.
Uncompressed assets, heavy scripts, or missing caching directives hurt ranking and experience. Reduce weight and optimize delivery.`;
      }
      break;

    case "social":
      if (tone === "high") {
        heading = "Your social presence is healthy";
        paragraph = `Your site includes appropriate social metadata and links to key profiles.
Active publishing and consistent metadata keep brand signals clear across platforms.`;
      } else if (tone === "medium") {
        heading = "Your social visibility could be improved";
        paragraph = `Your site contains some social metadata or external links, but coverage is incomplete.
Add Open Graph, Twitter Cards, and link the major profiles to improve previews and authority.`;
      } else {
        heading = "Your social integration is lacking";
        paragraph = `Limited social signals detected. Missing Open Graph or Twitter metadata blocks quality link previews.
Add metadata and visible profile links to strengthen brand perception.`;
      }
      break;

    case "technical":
    case "technical & local":
      if (tone === "high") {
        heading = "Your technical and local setup is well-configured";
        paragraph = `Your website shows a good foundation with SSL, HTTPS redirection, and structured data implemented.
Keep sitemaps, robots.txt, and analytics integrations accurate and active.`;
      } else if (tone === "medium") {
        heading = "Your technical setup can be improved";
        paragraph = `Your site covers several technical basics but lacks consistency in a few areas.
Ensure HTTPS enforcement, schema completeness, and a working sitemap for clean crawling and indexing.`;
      } else {
        heading = "Your technical foundation needs a deeper review";
        paragraph = `Several core technical SEO factors are missing or misconfigured.
Missing HTTPS, sitemaps, or structured data can restrict visibility. Fixing these issues improves indexability and stability.`;
      }
      break;

    default:
      heading = `Your ${section} score`;
      paragraph = `No specific description found for this section.`;
  }

  return { heading, paragraph, tone };
}

export default function Report({ data, actions }) {
  const { meta, grades, sections } = data;
  const [serpOverride, setSerpOverride] = useState({});

  const radarScores = {
    onpage: grades.onpage?.score ?? 0,
    techlocal: grades.techlocal?.score ?? 0,
    performance: grades.performance?.score ?? 0,
    social: grades.social?.score ?? 0,
  };

  const row = (label, value, ok) => (
    <tr key={label}>
      <th>{label}</th>
      <td>
        {value} {ok !== undefined && <Check ok={ok} />}
      </td>
    </tr>
  );

  const on = sections.onpage;
  const pe = sections.performance;
  const so = sections.social;
  const te = sections.tech;
  // " In WordPress: …" style tip for the detected platform, or "" when unknown.
  const tip = (key) => (TIPS[key]?.[te.platform?.name] ? ` ${TIPS[key][te.platform.name]}` : "");
  const lo = sections.local;

  const perfOk = {
    size: pe.downloadSizeMB <= 2,
    compression: !!pe.compression?.brotliOrGzip,
    http2: !!pe.http2,
    jsErrors: (pe.jsErrors || 0) === 0,
  };

  /* ===== Responsive helpers (flex-first, auto-wrap) ===== */
  const flexWrapRow = {
    display: "flex",
    flexWrap: "wrap",
    gap: 16,
    alignItems: "stretch",
  };
  const cardCol = (basis = 300, grow = 1) => ({
    flex: `1 1 ${basis}px`,
    minWidth: basis,
  });
  const centerRow = {
    display: "flex",
    alignItems: "center",
    gap: 16,
    flexWrap: "wrap"
  };
  const tableWrap = { width: "100%", overflowX: "auto" };

  return (
    <>
      {/* ===== Top summary (flex, auto-wrap, balanced) ===== */}
<div className="audit-summary-container">
  {/* === Audit Results Card === */}
  <div className="card audit-card">
    {/* Title left, actions (Download PDF) right; wraps under the title on small screens. */}
    <div className="audit-head">
      <h2>
        Audit Results: <span className="mono">{meta.url}</span>
      </h2>
      {actions}
    </div>

    <div
      style={{
        ...centerRow,
        justifyContent: "center",
        flexWrap: "wrap",
        marginTop: 10,
        gap: 20,
      }}
    >
      <div style={{ flex: "0 0 auto" }}>
        <FullGauge
          score={grades.overall.score}
          letter={grades.overall.letter}
          label="Overall"
          size={140}
        />
      </div>
  <div className="gauge-container">
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          alignItems: "center",
          gap: 24,
        }}
      >
        <FullGauge
          score={grades.onpage.score}
          letter={grades.onpage.letter}
          label="On-Page SEO"
          size={100}
        />
        <FullGauge
          score={grades.techlocal.score}
          letter={grades.techlocal.letter}
          label="Technical SEO"
          size={100}
        />
        <FullGauge
          score={grades.performance.score}
          letter={grades.performance.letter}
          label="Performance"
          size={100}
        />
        <FullGauge
          score={grades.social.score}
          letter={grades.social.letter}
          label="Social"
          size={100}
        />
      </div>
    </div>
</div>
    <div className="label fetched-at" style={{ marginTop: 16, fontSize: 12, color: "#6B7280", textAlign: "center" }}>
      Checked on {new Date(meta.fetchedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
    </div>
  </div>


</div>

  {/* === Priority Fixes + Coverage: side by side, stacked on small screens (outside the summary container, so full width) === */}
  <div className="overview-row">
    <PriorityFixes data={data} />
    <div className="card coverage-card">
      <div className="box-title">Coverage</div>
      <div className="box-sub">How your score is balanced across the four areas.</div>
      <div className="coverage-chart">
        <Radar scores={radarScores} />
      </div>
      <div className="score-bars">
        {[["On-Page", grades.onpage], ["Technical", grades.techlocal], ["Performance", grades.performance], ["Social", grades.social]]
          .filter(([, g]) => g?.score != null)
          .map(([name, g]) => (
            <div key={name} className={`score-bar ${scoreTone(g.score)}`}>
              <span className="sb-name">{name}</span>
              <span className="sb-track"><span className="sb-fill" style={{ width: `${Math.max(0, Math.min(100, g.score))}%` }} /></span>
              <span className="sb-num">{g.score}</span>
            </div>
          ))}
      </div>
    </div>
  </div>

      {/* ===== Device Rendering View (balanced & fixed) ===== */}
      <div className="card pdf-new-page">
        <h2>Device Preview</h2>

        <div
          style={{
            ...flexWrapRow,
            justifyContent: "center",
            gap: 20,
            alignItems: "flex-start",
            marginTop: 12,
            flexWrap: "wrap",
          }}
        >
          {/* Mobile */}
          <div
            style={{
              flex: "1 1 250px",
              maxWidth: "100%",//  keep compact width
              width: "100%",
              textAlign: "center",
              boxSizing: "border-box",
              padding: "0 8px",
            }}
          >
            <h4 style={{ marginBottom: 8, color: "#374151" }}>Mobile View</h4>
            <div 
              style={{
                width: "100%",
                height: "auto",
                aspectRatio: "9 / 16", // ✅ realistic phone ratio
                border: "7px solid #111827",
                borderRadius: "28px",
                overflow: "hidden",
                boxShadow: "0 3px 8px rgba(0,0,0,0.25)",
                background: "#000",
                display: "flex",
                justifyContent: "center",
                alignItems: "flex-start",
                margin: "0 auto",
                maxHeight:"380px",
                maxWidth: "205px",     // ✅ ensures it never looks oversized
              }}
            >
              {meta.screenshotMobile ? (
                <img
                  src={meta.screenshotMobile}
                  alt="Mobile rendering"
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    objectPosition: "top",
                    display: "block"
                  }}
                />
              ) : (
                <div style={{ color: "#9CA3AF", paddingTop: "40%" }}>
                  Mobile preview unavailable
                </div>
              )}
            </div>
          </div>

          {/* Desktop */}
          <div
            style={{
              flex: "1 1 480px",
              minWidth: "250px",
              maxWidth: "100%",
              textAlign: "center",
              boxSizing: "border-box",
              padding: "0 8px",
            }}
          >
            <h4 style={{ marginBottom: 8, color: "#374151" }}>Desktop View</h4>
            <div
              style={{
                width: "100%",
                height: "auto",
                border: "6px solid #111827",
                borderRadius: 10,
                overflow: "hidden",
                background: "#000",
                boxShadow: "0 3px 8px rgba(0,0,0,0.25)",
                display: "flex",
                justifyContent: "center",
                alignItems: "flex-start",
                margin: "0 auto",
                aspectRatio: "16 / 9",
              }}
            >
              {meta.screenshotDesktop ? (
                <img
                  src={meta.screenshotDesktop}
                  alt="Desktop rendering"
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    objectPosition: "top",
                    display: "block",
                  }}
                />
              ) : (
                <div style={{ color: "#9CA3AF", paddingTop: "20%" }}>
                  Desktop preview unavailable
                </div>
              )}
            </div>
          </div>
        </div>
      </div>



      {/* ===== SERP preview ===== */}
      <div className="card">
        <h2>SERP Snippet Preview</h2>
        <SerpPreview
          url={sections.onpage.serpPreview.url}
          title={sections.onpage.serpPreview.title}
          description={sections.onpage.serpPreview.description}
          favicon={sections.onpage.favicon?.url}
        />
      </div>

      {/* ===== On-Page SEO ===== */}
      <div className="card">
        <div
          className="section-title"
          style={{ background: scoreColor(grades.onpage.score) }}
        >
          On-Page SEO Results
        </div>

       <div class="center-row" style={{ ...centerRow, marginBottom: 12 }}>
          {(() => {
            const intro = getSectionIntro("On-Page SEO", grades.onpage.score);
            return (
              <div
                className={`section-intro tone-${intro.tone}`}
                style={{ ...centerRow }}
              >
                <FullGauge
                  score={grades.onpage.score}
                  letter={grades.onpage.letter}
                  label=""
                  size={140}
                />
                <div style={{ minWidth: 240, flex: "1 1 280px" }}>
                  <h3>{intro.heading}</h3>
                  <p
                    style={{
                      fontSize: 14,
                      color: "#4b5563",
                      lineHeight: 1.55,
                      whiteSpace: "pre-line",
                    }}
                  >
                    {intro.paragraph}
                  </p>
                </div>
              </div>
            );
          })()}
        </div>

        {/* Title */}
        <div className="element-block">
          <div className="element-header">
            <strong>Title Tag</strong>
            <Check ok={on.title.ok} warn={!!on.title.value} />
          </div>
          <p>
            {on.title.value
              ? `Your title is ${lengthMsg(on.title.length, 40, 60)}`
              : "No title tag found."}
          </p>
          {on.title.value && (
            <p>
              <em>{on.title.value}</em>
            </p>
          )}
          <p className="note">
            Title Tags help search engines understand and categorize your content.
          </p>
          <Fix show={!on.title.ok}>
            {on.title.value
              ? "Rewrite the title to 40–60 characters with your main keyword near the start, so Google shows it in full."
              : "Add a <title> tag of 40–60 characters with your main keyword and brand name."}
            {tip("seo")}
          </Fix>
        </div>

        {/* Meta Description */}
        <div className="element-block">
          <div className="element-header">
            <strong>Meta Description</strong>
            <Check ok={on.metaDescription.ok} warn={!!on.metaDescription.value} />
          </div>
          <p>
            {on.metaDescription.value
              ? `Your meta description is ${lengthMsg(on.metaDescription.length, 130, 160)}`
              : "No meta description found."}
          </p>
          {on.metaDescription.value && (
            <p>
              <em>{on.metaDescription.value}</em>
            </p>
          )}
          <p className="note">
            Meta Descriptions guide users and improve click-through rates.
          </p>
          {on.metaDescription.sameAsTitle && <Issues list={["The meta description just repeats the title"]} />}
          <Fix show={!on.metaDescription.ok}>
            {on.metaDescription.value
              ? "Adjust the description to 130–160 characters so it isn't cut off in search results; keep a clear call to action."
              : "Add a meta description of 130–160 characters that summarizes the page and invites the click."}
            {tip("seo")}
          </Fix>
        </div>

        {/* H1 */}
        <div className="element-block">
          <div className="element-header">
            <strong>H1 Tag</strong>

            {(() => {
              const hasSingleH1 = on.headingUsage.levels.h1 === 1;

              return <Check ok={hasSingleH1 && !on.headingUsage.h1SameAsTitle} warn={hasSingleH1} />;
            })()}
          </div>
          <p>
            {on.headingUsage.levels.h1 === 0
              ? "No H1 heading found on the page. Every page should have one main H1 header."
              : on.headingUsage.levels.h1 === 1
                ? "Your page includes a main H1 heading."
                : "Multiple H1 headings found on the page. Every page should have one main H1 header."}
          </p>

          {on.headingUsage.h1Values && on.headingUsage.h1Values.length > 0 ? (
            <table style={{ width: "100%", borderCollapse: "collapse", marginTop: "6px" }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "left", padding: "4px 0", color: "#6B7280", fontSize: "13px" }}>#</th>
                  <th style={{ textAlign: "left", padding: "4px 0", color: "#6B7280", fontSize: "13px" }}>H1 Text</th>
                </tr>
              </thead>
              <tbody>
                {on.headingUsage.h1Values.map((text, i) => (
                  <tr key={i}>
                    <td style={{ padding: "4px 0", width: "32px", color: "#9CA3AF", fontSize: "13px" }}>{i + 1}</td>
                    <td style={{ padding: "4px 0", fontSize: "14px", color: "#111827" }}>
                      <em>{text}</em>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p><em>(No H1 content found)</em></p>
          )}

          <p>H1 count: {on.headingUsage.levels.h1}</p>
          {on.headingUsage.h1SameAsTitle && <Issues list={["The H1 is identical to the title tag; use it to say the same thing in different words"]} />}
          <p className="note">
            Use a single H1 to define the main topic of the page.
          </p>
          <Fix show={on.headingUsage.levels.h1 !== 1}>{on.headingUsage.levels.h1 === 0 ? "Add one H1 heading that states the page's main topic and keyword." : "Keep a single H1 for the main topic; change the other H1s to H2s."}</Fix>
        </div>

        {/* H2–H6 */}
        <div className="element-block">
          <div className="element-header">
            <strong>H2–H6 Headings</strong>
            {(() => {
              const hasGoodHeadings =
                on.headingUsage.levels.h2 > 0 && on.headingUsage.levels.h3 > 0;
              return <Check ok={hasGoodHeadings && !on.headingOrder?.skipped?.length && !on.headingOrder?.empty} warn={hasGoodHeadings} />;
            })()}
          </div>
          <p>
            {on.headingUsage.levels.h2 > 0 && on.headingUsage.levels.h3 > 0
              ? "Your page includes both H2 and H3 subheadings, forming solid structure."
              : "Either H2 or H3 headings are missing. Add both to improve hierarchy and clarity."}
          </p>

          <div style={tableWrap}>
            <table className="table" style={{ minWidth: 420, textAlign: "center" }}>
              <thead>
                <tr>
                  <th>H2</th>
                  <th>H3</th>
                  <th>H4</th>
                  <th>H5</th>
                  <th>H6</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{on.headingUsage.levels.h2}</td>
                  <td>{on.headingUsage.levels.h3}</td>
                  <td>{on.headingUsage.levels.h4}</td>
                  <td>{on.headingUsage.levels.h5}</td>
                  <td>{on.headingUsage.levels.h6}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <Issues list={[
            ...(on.headingOrder?.skipped?.length ? [`Heading levels are skipped: ${on.headingOrder.skipped.join(", ")}`] : []),
            ...(on.headingOrder?.empty ? [`${on.headingOrder.empty} empty heading(s)`] : []),
          ]} />
          <p className="note">
            Subheadings improve readability and help search engines parse content structure.
          </p>
          <Fix show={!(on.headingUsage.levels.h2 > 0 && on.headingUsage.levels.h3 > 0) || on.headingOrder?.skipped?.length > 0 || on.headingOrder?.empty > 0}>Break the content into sections with H2 headings and H3s for sub-points, in order (no jumping from H2 to H4), and remove empty headings.</Fix>
        </div>

        {/* Word Count */}
        <div className="element-block">
          <div className="element-header">
            <strong>Content Length</strong>
            <Check ok={!on.contentAmount.thin} />
          </div>
          <p>
            {on.contentAmount.thin
              ? "Low readable content may be seen as thin content."
              : "Content length looks sufficient for evaluation."}
          </p>
          <p>Word Count: {on.contentAmount.wordCount}</p>
          <p className="note">
            Aim for depth and relevance, not just length.
          </p>
          <Fix show={on.contentAmount.thin}>Expand the page to at least 500 words of useful content: services, areas served, FAQs and proof such as reviews.</Fix>
        </div>

        {/* ALT */}
        <div className="element-block">
          <div className="element-header">
            <strong>Image ALT Attributes</strong>
            <Check ok={on.altAttributes.missing === 0 && !on.altAttributes.poor} warn={on.altAttributes.missing <= (on.altAttributes.total || 0) * 0.25} />
          </div>
          <p>
            {on.altAttributes.missing === 0
              ? "All images include ALT attributes."
              : on.altAttributes.total
                ? `${on.altAttributes.missing} of ${on.altAttributes.total} image(s) are missing ALT attributes.`
                : `${on.altAttributes.missing} image(s) are missing ALT attributes.`}
            {on.altAttributes.decorative > 0 && ` ${on.altAttributes.decorative} image(s) are marked decorative (alt=""), which is correct.`}
          </p>
          {on.altAttributes.poor > 0 && <Issues list={[`${on.altAttributes.poor} image(s) use a file name or generic word as alt text (e.g. ${on.altAttributes.poorExamples.join(", ")})`]} />}
          <p className="note">
            ALT text improves accessibility and image SEO.
          </p>
          <Fix show={on.altAttributes.missing > 0 || on.altAttributes.poor > 0}>{`Give every meaningful image short alt text that describes it; use alt="" only for purely decorative images.${tip("alt")}`}</Fix>
        </div>

        {/* Lang */}
        <div className="element-block">
          <div className="element-header">
            <strong>Language Attribute</strong>
            <Check ok={!!on.lang.value && on.lang.valid !== false && !(on.hreflang?.present && !on.hreflang.xDefault)} warn={!!on.lang.value} />
          </div>
          <p>
            {on.lang.value
              ? `Declared language: ${on.lang.value}`
              : "No language declared in the HTML tag."}
          </p>
          <Issues list={[
            ...(on.lang.value && on.lang.valid === false ? [`"${on.lang.value}" is not a valid language code (use e.g. en or en-US)`] : []),
            ...(on.hreflang?.present && !on.hreflang.xDefault ? ["hreflang tags found without an x-default fallback"] : []),
          ]} />
          <p className="note">
            The “lang” attribute helps deliver localized results.
          </p>
          <Fix show={!on.lang.value || on.lang.valid === false}>Add a valid lang attribute to the html tag, e.g. &lt;html lang="en-US"&gt;.</Fix>
        </div>

        {/* Main keyword placement */}
        {on.keywordPlacement && (() => {
          const k = on.keywordPlacement;
          const missing = [!k.inTitle && "title", !k.inH1 && "H1", !k.inFirstParagraph && "opening paragraph"].filter(Boolean);
          return (
            <div className="element-block">
              <div className="element-header">
                <strong>Main Keyword Placement</strong>
                <Check ok={!missing.length} warn={k.inTitle || k.inH1} />
              </div>
              <p>
                Main keyword (most used on the page): <strong>{niceWord(k.keyword)}</strong>.{" "}
                {missing.length ? `Not found in the ${missing.join(", ")}.` : "It appears in the title, the H1 and the opening paragraph."}
              </p>
              <p className="note">The topic should be clear from the top of the page.</p>
              <Fix show={missing.length > 0}>Use the page's main keyword in the title, the H1 and the first paragraph, written naturally.</Fix>
            </div>
          );
        })()}

        {/* Links */}
        {on.links && (
          <div className="element-block">
            <div className="element-header">
              <strong>Links</strong>
              <Check ok={on.links.inBody > 0 && !on.links.generic && !on.links.empty} warn={on.links.inBody > 0} />
            </div>
            <p>
              {on.links.internal} internal and {on.links.external} external links; {on.links.inBody} internal link(s) inside the page content (outside menus and footer).
            </p>
            <Issues list={[
              ...(!on.links.inBody ? ["No internal links inside the content; links only appear in menus or the footer"] : []),
              ...(on.links.generic ? [`${on.links.generic} link(s) use vague text such as "${on.links.genericExamples.join('", "')}"`] : []),
              ...(on.links.empty ? [`${on.links.empty} link(s) have no text or label`] : []),
            ]} />
            <p className="note">Descriptive links within the content help users and spread ranking signals to related pages.</p>
            <Fix show={!on.links.inBody || on.links.generic > 0 || on.links.empty > 0}>Link to related pages from inside the content, using text that says where the link goes (e.g. "AC repair in San Jose", not "click here"); give icon-only links an aria-label.</Fix>
          </div>
        )}

        {/* Trust signals */}
        {on.trust && (() => {
          const items = [["Phone", on.trust.phone], ["Email", on.trust.email], ["Address", on.trust.address], ["About page", on.trust.about], ["Contact page", on.trust.contact], ["Privacy policy", on.trust.privacy]];
          const missing = items.filter(([, v]) => !v).map(([n]) => n);
          return (
            <div className="element-block">
              <div className="element-header">
                <strong>Trust Signals</strong>
                <Check ok={!missing.length} warn={on.trust.count >= 4} />
              </div>
              <p>{items.map(([n, v]) => `${v ? "✓" : "✗"} ${n}`).join(" · ")}</p>
              <p className="note">Visible contact details and company pages build trust with visitors and with Google.</p>
              <Fix show={missing.length > 0}>{`Add the missing items to the page or its footer: ${missing.join(", ")}.`}</Fix>
            </div>
          );
        })()}
      </div>

      {/* ===== Keyword Consistency ===== */}
      <div className="card">
        <h3>Keyword Consistency</h3>

        {/* === Keywords Table === */}
        <div className="table-wrapper">
          <table className="table keyword-consistency" style={{ minWidth: "540px" }}>
            <thead>
              <tr>
                <th>Keyword</th>
                <th>Title</th>
                <th>Meta Description</th>
                <th>Headings</th>
                <th>Frequency</th>
              </tr>
            </thead>
            <tbody>
              {sections.onpage.keywordConsistency.keywords.length === 0 ? (
                <tr>
                  <td colSpan="5" style={{ textAlign: "center", color: "#9CA3AF" }}>
                    No keywords found.
                  </td>
                </tr>
              ) : (
                sections.onpage.keywordConsistency.keywords.map((k) => (
                  <tr key={k.keyword}>
                    <td>{niceWord(k.keyword)}</td>
                    <td><Check ok={k.inTitle} /></td>
                    <td><Check ok={k.inMeta} /></td>
                    <td><Check ok={k.inHeadings} /></td>
                    <td>{k.frequency}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* === Phrases Table === */}
        {sections.onpage.keywordConsistency.phrases &&
          sections.onpage.keywordConsistency.phrases.length > 0 && (
            <>
              <h4 style={{ marginTop: "20px" }}>Two-Word Phrases</h4>
              <div className="table-wrapper">
                <table className="table keyword-consistency" style={{ minWidth: "540px" }}>
                  <thead>
                    <tr>
                      <th>Phrase</th>
                      <th>Title</th>
                      <th>Meta Description</th>
                      <th>Headings</th>
                      <th>Frequency</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sections.onpage.keywordConsistency.phrases.map((p) => (
                      <tr key={p.phrase}>
                        <td>{niceWord(p.phrase)}</td>
                        <td><Check ok={p.inTitle} /></td>
                        <td><Check ok={p.inMeta} /></td>
                        <td><Check ok={p.inHeadings} /></td>
                        <td>{p.frequency}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
      </div>
      {/* ===== Technical & Local ===== */}
      <div className="card">
        <div
          className="section-title"
          style={{ background: scoreColor(grades.techlocal.score) }}
        >
          Technical SEO Results
        </div>

       <div class="center-row" style={{ ...centerRow, marginBottom: 12 }}>
          {(() => {
            const intro = getSectionIntro("Technical & Local", grades.techlocal.score);
            return (
              <div className={`section-intro tone-${intro.tone}`} style={centerRow}>
                <FullGauge
                  score={grades.techlocal.score}
                  letter={grades.techlocal.letter}
                  label=" "
                  size={140}
                />
                <div style={{ minWidth: 240, flex: "1 1 280px" }}>
                  <h3>{intro.heading}</h3>
                  <p
                    style={{
                      fontSize: 14,
                      color: "#4b5563",
                      lineHeight: 1.55,
                      whiteSpace: "pre-line",
                    }}
                  >
                    {intro.paragraph}
                  </p>
                </div>
              </div>
            );
          })()}
        </div>

        {/* Platform (informational, no pass/fail) */}
        {te.platform?.name && (
          <div className="element-block">
            <div className="element-header">
              <strong>Website Platform</strong>
              <Check info />
            </div>
            <p>
              Built with {te.platform.name}
              {te.platform.builder ? ` (${te.platform.builder})` : ""}. The fix tips in this report include {te.platform.name} steps.
            </p>
          </div>
        )}

        {/* SSL */}
        <div className="element-block">
          <div className="element-header">
            <strong>SSL</strong>
            <Check ok={te.ssl.ok ?? te.ssl.enabled} warn={te.ssl.enabled && (te.ssl.issues?.length > 0 || te.securityHeaders?.hsts === false)} />
          </div>
          <p>{te.ssl.enabled ? "SSL enabled." : "SSL not detected."}</p>
          {te.ssl.cert && (
            <p>Certificate by {te.ssl.cert.issuer || "unknown issuer"}, valid for {te.ssl.cert.daysLeft} more days.</p>
          )}
          {te.securityHeaders && (
            <p>
              Security headers:{" "}
              {[["HSTS", te.securityHeaders.hsts], ["nosniff", te.securityHeaders.contentTypeOptions], ["Clickjacking protection", te.securityHeaders.frameProtection], ["Referrer-Policy", te.securityHeaders.referrerPolicy]]
                .map(([n, ok]) => `${ok ? "✓" : "✗"} ${n}`).join(" · ")}
            </p>
          )}
          <Issues list={[...(te.ssl.issues || []), ...(te.ssl.enabled && te.securityHeaders?.hsts === false ? ["HSTS header missing: browsers may still try http:// first"] : [])]} />
          <p className="note">HTTPS is a ranking and trust signal.</p>
          <Fix show={!te.ssl.enabled || te.ssl.issues?.length > 0 || te.securityHeaders?.hsts === false}>
            {!te.ssl.enabled
              ? "Install an SSL certificate (free with Let's Encrypt or Cloudflare) so the site loads over https://."
              : "Renew or fix the certificate if flagged, change any http:// file links to https://, and enable HSTS (Strict-Transport-Security) at the server or CDN."}
          </Fix>
        </div>

        {/* HTTPS Redirect */}
        <div className="element-block">
          <div className="element-header">
            <strong>HTTPS Redirect</strong>
            <Check ok={te.httpsRedirect.ok && !te.httpsRedirect.issues?.length} warn={te.httpsRedirect.ok} />
          </div>
          <p>
            {te.httpsRedirect.ok ? "Redirect to HTTPS works." : "No redirect to HTTPS found."}
            {te.httpsRedirect.chain?.length > 0 && <> Tested: {te.httpsRedirect.chain.join(" → ")}</>}
          </p>
          <Issues list={te.httpsRedirect.issues} />
          <p className="note">Enforce secure access for users and crawlers.</p>
          <Fix show={!te.httpsRedirect.ok || te.httpsRedirect.issues?.length > 0}>Redirect every http:// address to https:// with a permanent (301) redirect at the server or CDN.</Fix>
        </div>

        {/* Noindex Detection */}
        <div className="element-block">
          <div className="element-header">
            <strong>Noindex</strong>
            <Check ok={!te.noindex.present} />
          </div>
          {te.noindex.present ? (
            <p>
              {te.noindex.header && te.noindex.meta && (
                <>Both header and meta noindex found.</>
              )}
              {te.noindex.header && !te.noindex.meta && (
                <>Header noindex directive detected.</>
              )}
              {!te.noindex.header && te.noindex.meta && (
                <>Meta noindex tag detected in HTML head.</>
              )}
              {!te.noindex.header && !te.noindex.meta && te.noindex.googlebot && (
                <>A Googlebot-specific noindex tag was found.</>
              )}
            </p>
          ) : (
            <p>No noindex directives detected. This page is indexable.</p>
          )}
          {te.noindex.nofollow && <Issues list={["nofollow is set: search engines won't follow links on this page"]} />}<p className="note">
            Use noindex only for pages you don’t want search engines to index.
          </p>
          <Fix show={te.noindex.present}>Remove the noindex directive (meta robots tag or X-Robots-Tag header) so Google can index this page.</Fix>

        </div>

        {/* Canonical */}
        <div className="element-block">
          <div className="element-header">
            <strong>Canonical Tag</strong>
            <Check ok={te.canonical.present && !te.canonical.issues?.length} warn={te.canonical.present} />
          </div>
          <p>
            {!te.canonical.present
              ? "No canonical tag detected. Define the preferred URL."
              : te.canonical.selfReferencing
                ? "Canonical URL specified and points to this page."
                : "Canonical URL specified."}
          </p>
          <p>
            <em>{te.canonical.value || "(No canonical URL)"}</em>
          </p>
          <Issues list={te.canonical.issues} />
          <p className="note">
            Canonicals prevent duplicate content issues.
          </p>
          <Fix show={!te.canonical.present || te.canonical.issues?.length > 0}>{te.canonical.present ? "Point the canonical at this page's own final https:// URL (unless it is a true duplicate) and keep exactly one tag." : "Add <link rel=\"canonical\" href=\"…\"> pointing to this page's preferred URL."}{tip("seo")}</Fix>
        </div>

{/* Broken Links */}
  {/* Broken Links */}
<div className="element-block">
  <div className="element-header">
    <strong>Broken Links</strong>
    <Check ok={te.brokenLinks.ok} />
  </div>

  <p>
    {te.brokenLinks.ok
      ? "No broken links found."
      : `${te.brokenLinks.brokenCount} broken link(s) detected.`}
    {te.brokenLinks.totalChecked > 0 && ` Checked ${te.brokenLinks.totalChecked} links (${te.brokenLinks.internalChecked ?? "?"} internal).`}
  </p>
  {te.brokenLinks.redirectedInternalCount > 0 && (
    <Issues list={[`${te.brokenLinks.redirectedInternalCount} internal link(s) go through a redirect; link straight to the final URL: ${te.brokenLinks.redirectedInternal.join(", ")}`]} />
  )}

  {!te.brokenLinks.ok && te.brokenLinks.brokenExamples.length > 0 ? (
    <div
      style={{
        width: "100%",
        overflowX: "auto", // ✅ makes table scrollable on small screens
      }}
    >
      <table
        style={{
          width: "100%",
          borderCollapse: "collapse",
          marginTop: "6px",
          tableLayout: "auto", // ✅ allows flexible column widths
        }}
      >
        <thead>
          <tr>
            <th
              style={{
                textAlign: "left",
                padding: "4px 6px",
                color: "#6B7280",
                fontSize: "13px",
                width: "28px",
              }}
            >
              #
            </th>
            <th
              style={{
                textAlign: "left",
                padding: "4px 6px",
                color: "#6B7280",
                fontSize: "13px",
                minWidth: "140px",
              }}
            >
              URL
            </th>
            <th
              style={{
                textAlign: "left",
                padding: "4px 6px",
                color: "#6B7280",
                fontSize: "13px",
                minWidth: "120px",
              }}
            >
              Anchor Text
            </th>
            <th
              style={{
                textAlign: "left",
                padding: "4px 6px",
                color: "#6B7280",
                fontSize: "13px",
                width: "70px",
              }}
            >
              Status
            </th>
          </tr>
        </thead>
        <tbody>
          {te.brokenLinks.brokenExamples.map((l, i) => (
            <tr key={l.url}>
              <td
                style={{
                  padding: "4px 6px",
                  color: "#9CA3AF",
                  fontSize: "13px",
                  whiteSpace: "nowrap",
                }}
              >
                {i + 1}
              </td>
              <td
                style={{
                  padding: "4px 6px",
                  fontSize: "14px",
                  color: "#111827",
                  wordBreak: "break-word", // ✅ wrap long URLs
                }}
              >
                <a
                  href={l.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: "#2563EB", textDecoration: "none" }}
                >
                  {l.url}
                </a>
              </td>
              <td
                style={{
                  padding: "4px 6px",
                  fontSize: "14px",
                  color: "#111827",
                  wordBreak: "break-word",
                }}
              >
                {l.anchorText ? (
                  <em>{l.anchorText}</em>
                ) : (
                  <em>(No anchor text)</em>
                )}
              </td>
              <td
                style={{
                  padding: "4px 6px",
                  fontSize: "14px",
                  color:
                    l.status === 404 || l.status === "error"
                      ? "#DC2626"
                      : "#6B7280",
                  whiteSpace: "nowrap",
                }}
              >
                {l.status}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    !te.brokenLinks.ok && <p><em>(No detailed links found)</em></p>
  )}

  <p className="note">
    Broken links harm user experience and crawlability.
  </p>
  <Fix show={!te.brokenLinks.ok}>Update or remove the broken links listed above, or redirect their targets to working pages.</Fix>
</div>


        {/* robots.txt */}
        <div className="element-block">
          <div className="element-header">
            <strong>robots.txt</strong>
            <Check ok={te.robots.present && te.robots.optimized} warn={te.robots.present} />
          </div>

          {te.robots.present ? (
            te.robots.optimized ? (
              <p>
                robots.txt detected at{" "}
                <a
                  href={te.robots.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: "#2563eb", textDecoration: "none" }}
                >
                  {te.robots.url}
                </a>{" "}
                and allows crawling.
              </p>
            ) : (
              <>
                <p>robots.txt found, with a few things to fix.</p>
                <Issues list={te.robots.issues} />
              </>
            )
          ) : (
            <p>
              {te.robots.status === 404
                ? "robots.txt returned 404."
                : "No robots.txt found or not accessible."}
            </p>
          )}

          <p className="note">
            Define crawler access and include a Sitemap line when possible.
          </p>
          <Fix show={!(te.robots.present && te.robots.optimized)}>{te.robots.present ? (te.robots.blocksAll || te.robots.blockedResources?.length ? "Remove the Disallow rules listed above so Google can crawl the site and load its CSS/JS; add a Sitemap: line if missing." : "Add a line like \"Sitemap: https://yoursite.com/sitemap.xml\" to robots.txt.") : "Create a robots.txt at the site root that allows crawling and lists your sitemap."}</Fix>
        </div>

        {/* sitemap.xml */}
        <div className="element-block">
          <div className="element-header">
            <strong>sitemap.xml</strong>
            <Check ok={te.sitemap.present && te.sitemap.optimized} warn={te.sitemap.present} />
          </div>

          {te.sitemap.present ? (
            te.sitemap.optimized ? (
              <p>
                Sitemap found:{" "}
                <a
                  href={te.sitemap.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: "#2563eb", textDecoration: "none" }}
                >
                  {te.sitemap.url}
                </a>{" "}
                ({te.sitemap.urlCount} URLs{te.sitemap.childSitemaps ? ` in ${te.sitemap.childSitemaps} sitemaps` : ""}{te.sitemap.listsThisPage ? ", including this page" : ""})
              </p>
            ) : (
              <>
                <p>Sitemap found at {te.sitemap.url} ({te.sitemap.urlCount} URLs), with a few things to fix.</p>
                <Issues list={te.sitemap.issues} />
              </>
            )
          ) : (
            <p>
              {te.sitemap.status === 404
                ? "Sitemap returned 404."
                : "No sitemap.xml detected or not accessible."}
            </p>
          )}

          <p className="note">A good sitemap speeds up crawling.</p>
          <Fix show={!(te.sitemap.present && te.sitemap.optimized)}>{te.sitemap.present ? "List only live, final (200) URLs, include this page, and resubmit the sitemap in Google Search Console." : "Create an XML sitemap and submit it in Google Search Console."}{tip("sitemap")}</Fix>
        </div>

        {/* schema.org */}
        <div className="element-block">
          <div className="element-header">
            <strong>Schema.org Structured Data</strong>
            <Check ok={te.schemaOrg.present && te.schemaOrg.optimized !== false} warn={te.schemaOrg.present} />
          </div>
          <p>
            {!te.schemaOrg.present
              ? "No Schema.org structured data detected."
              : te.schemaOrg.optimized
                ? "Schema.org structured data found and complete."
                : "Schema.org structured data found, with a few things to improve."}
          </p>
          {te.schemaOrg.types?.length > 0 && <p>Types found: {te.schemaOrg.types.join(", ")}</p>}
          <Issues list={te.schemaOrg.issues} />
          <p className="note">
            Structured data helps search engines better understand your business information.
          </p>
          <Fix show={!te.schemaOrg.present || !te.schemaOrg.optimized}>
            {!te.schemaOrg.present
              ? "Add Organization or LocalBusiness schema with name, logo, address, phone, opening hours and sameAs profiles."
              : "Fix the points listed above, then test the page in Google's Rich Results Test."}
            {!te.schemaOrg.present && tip("schema")}
          </Fix>
        </div>

        

        <div className="element-block">
          <div className="element-header">
            <strong>Favicon</strong>
           <Check ok={te.favicon.present && te.favicon.loads !== false} warn={te.favicon.present} />
          </div>
          <p>{!te.favicon.present ? "No favicon detected." : te.favicon.loads === false ? "A favicon tag exists, but the icon file doesn't load." : "Favicon detected."}</p>
          <p className="note">Favicons aid recognition in tabs and SERP.</p>
          <Fix show={!te.favicon.present || te.favicon.loads === false}>Upload a square site icon of at least 512×512 px.{tip("favicon")}</Fix>
        </div>

        <div className="element-block">
          <div className="element-header">
            <strong>Viewport Meta Tag</strong>
            <Check ok={te.viewport.present && !te.viewport.blocksZoom} warn={te.viewport.present} />
          </div>
          <p>
            {te.viewport.present
              ? "Responsive viewport detected."
              : "No viewport meta tag found."}
          </p>
          {te.viewport.blocksZoom && <Issues list={["The viewport blocks pinch-zoom (user-scalable=no or maximum-scale=1), which hurts accessibility"]} />}
          <p className="note">
            The viewport tag lets browsers render correctly on different screens.
          </p>
          <Fix show={!te.viewport.present || te.viewport.blocksZoom}>Use &lt;meta name="viewport" content="width=device-width, initial-scale=1"&gt; without user-scalable=no or maximum-scale=1.</Fix>
        </div>
      </div>

      {/* ===== Performance ===== */}
      <div className="card">
        <div
          className="section-title"
          style={{ background: scoreColor(grades.performance.score) }}
        >
          Performance Results
        </div>

       <div class="center-row" style={{ ...centerRow, marginBottom: 12 }}>
          {(() => {
            const intro = getSectionIntro("Performance", grades.performance.score);
            return (
              <div className={`section-intro tone-${intro.tone}`} style={centerRow}>
                <FullGauge
                  score={grades.performance.score}
                  letter={grades.performance.letter}
                  label=" "
                  size={140}
                />
                <div style={{ minWidth: 240, flex: "1 1 280px" }}>
                  <h3>{intro.heading}</h3>
                  <p
                    style={{
                      fontSize: 14,
                      color: "#4b5563",
                      lineHeight: 1.55,
                      whiteSpace: "pre-line",
                    }}
                  >
                    {intro.paragraph}
                  </p>
                </div>
              </div>
            );
          })()}
        </div>

        <div className="element-block">
          <div className="element-header">
            <strong>Download Size</strong>
            <Check ok={pe.downloadSizeMB <= 2} warn={pe.downloadSizeMB <= 5} />
          </div>
          <p>Total download size: {pe.downloadSizeMB} MB</p>
          <p className="note">
            Keep total page size under ~2 MB for fast loads.
          </p>
          <Fix show={pe.downloadSizeMB > 2}>Compress and resize images (WebP/AVIF), lazy-load images below the fold and remove unused scripts.</Fix>
        </div>

        <div className="element-block">
          <div className="element-header">
            <strong>Compression</strong>
            <Check ok={pe.compression.brotliOrGzip} />
          </div>
          <p>
            {pe.compression.brotliOrGzip
              ? "Brotli/Gzip detected."
              : "No compression detected."}
          </p>
          <p className="note">
            Server compression reduces transfer size and speeds up response.
          </p>
          <Fix show={!pe.compression.brotliOrGzip}>Turn on Brotli or Gzip compression on the server or CDN (Cloudflare enables it by default).</Fix>
        </div>

        <div className="element-block">
          <div className="element-header">
            <strong>HTTP/2</strong>
            <Check ok={pe.http2} />
          </div>
          <p>{pe.http2 ? "HTTP/2 enabled." : "HTTP/2 not detected."}</p>
          <p className="note">HTTP/2 improves multiplexing and latency.</p>
          <Fix show={!pe.http2}>Enable HTTP/2 (or HTTP/3) in your hosting panel or by putting the site behind a CDN such as Cloudflare.</Fix>
        </div>

        {pe.cdn && (
          <div className="element-block">
            <div className="element-header">
              <strong>CDN</strong>
              <Check ok={pe.cdn.present} />
            </div>
            <p>{pe.cdn.present ? `Served through a CDN (${pe.cdn.name}).` : "No CDN detected."}</p>
            <p className="note">A CDN serves your site from locations close to each visitor.</p>
            <Fix show={!pe.cdn.present}>Serve the site through a CDN such as Cloudflare (free plan available) to cut load times for distant visitors.</Fix>
          </div>
        )}

        {pe.ttfb?.ms != null && (
          <div className="element-block">
            <div className="element-header">
              <strong>Server Response Time (TTFB)</strong>
              <Check ok={pe.ttfb.ms <= 800} warn={pe.ttfb.ms <= 1800} />
            </div>
            <p>
              Average time to first byte: {pe.ttfb.ms} ms
              {pe.ttfb.samples > 1 ? ` (${pe.ttfb.samples} tests)` : ""}
              {pe.ttfb.psiMs != null ? ` · Google lab test: ${pe.ttfb.psiMs} ms` : ""}
            </p>
            <p className="note">Aim for under 800 ms; faster hosting and caching help most.</p>
            <Fix show={pe.ttfb.ms > 800}>Enable page caching, upgrade slow hosting, and reduce heavy plugins or database queries.</Fix>
          </div>
        )}

        {pe.requests?.count != null && (
          <div className="element-block">
            <div className="element-header">
              <strong>HTTP Requests</strong>
              <Check ok={pe.requests.count <= 100} warn={pe.requests.count <= 150} />
            </div>
            <p>
              {pe.requests.count} requests · {pe.downloadSizeMB} MB payload
              {pe.requests.source === "html" ? " (estimated from the page HTML)" : ""}
            </p>
            <p className="note">Fewer requests and a lighter payload load faster, especially on mobile.</p>
            <Fix show={pe.requests.count > 100}>Combine or remove unneeded scripts, styles and fonts, and lazy-load images and embeds.</Fix>
          </div>
        )}

        {pe.loadTime?.seconds != null && (
          <div className="element-block">
            <div className="element-header">
              <strong>Load Time</strong>
              <Check ok={pe.loadTime.seconds <= 3} warn={pe.loadTime.seconds <= 5} />
            </div>
            <p>
              {pe.loadTime.source === "psi" ? "Full page load" : "HTML document load"}: {pe.loadTime.seconds} s
            </p>
            <p className="note">Pages that load within about 3 seconds keep more visitors.</p>
            <Fix show={pe.loadTime.seconds > 3}>Optimize images, defer non-critical JavaScript, enable caching and use a CDN.</Fix>
          </div>
        )}

        {pe.domSize?.elements != null && (
          <div className="element-block">
            <div className="element-header">
              <strong>DOM Size</strong>
              <Check ok={pe.domSize.elements <= 1500} warn={pe.domSize.elements <= 3000} />
            </div>
            <p>{pe.domSize.elements.toLocaleString()} elements on the page.</p>
            <p className="note">Keep under ~1,500 elements; large pages render and respond more slowly.</p>
            <Fix show={pe.domSize.elements > 1500}>Simplify the page builder layout: remove hidden or duplicate sections and reduce nested containers.</Fix>
          </div>
        )}

        {pe.utf8 && (
          <div className="element-block">
            <div className="element-header">
              <strong>Character Encoding</strong>
              <Check ok={pe.utf8.ok} />
            </div>
            <p>
              {pe.utf8.charset ? `Encoding declared: ${pe.utf8.charset.toUpperCase()}.` : "No character encoding declared."}
            </p>
            <p className="note">UTF-8 makes text display correctly in every browser and language.</p>
            <Fix show={!pe.utf8.ok}>Declare UTF-8 with &lt;meta charset="utf-8"&gt; as the first tag in the page head.</Fix>
          </div>
        )}

        {pe.images && pe.images.total > 0 && (() => {
          const im = pe.images;
          const list = [
            ...(im.legacyShare > 0.5 ? [`Most sampled images are served as JPEG/PNG (${im.legacyServedOfSampled}); WebP or AVIF are much smaller`] : []),
            ...(im.missingSize ? [`${im.missingSize} image(s) have no width/height, which makes the layout jump while loading`] : []),
            ...(im.notLazy ? [`${im.notLazy} image(s) below the top of the page are not lazy-loaded`] : []),
            ...(im.heavy ? [`${im.heavy} heavy image(s) over 200 KB: ${im.heavyExamples.map((h) => `${h.url.split("/").pop()} (${h.kb} KB)`).join(", ")}`] : []),
          ];
          return (
            <div className="element-block">
              <div className="element-header">
                <strong>Images</strong>
                <Check ok={!list.length} warn={!im.heavy && im.legacyShare <= 0.5} />
              </div>
              <p>{im.total} images on the page.</p>
              <Issues list={list} />
              <p className="note">Images are usually the heaviest part of a page.</p>
              <Fix show={list.length > 0}>Serve images as WebP/AVIF, compress anything over 200 KB, set width and height on every image, and add loading="lazy" to images below the top of the page.{te.platform?.name === "WordPress" ? " In WordPress an image plugin (e.g. ShortPixel, Imagify, EWWW) does all of this." : ""}</Fix>
            </div>
          );
        })()}

        {pe.caching && pe.caching.checked > 0 && (
          <div className="element-block">
            <div className="element-header">
              <strong>Browser Caching</strong>
              <Check ok={!pe.caching.short} warn={pe.caching.short <= pe.caching.checked / 2} />
            </div>
            <p>
              {pe.caching.short
                ? `${pe.caching.short} of ${pe.caching.checked} checked files are cached for less than a week.`
                : `All ${pe.caching.checked} checked files (CSS, JS, images) are cached for at least a week.`}
            </p>
            <p className="note">Long caching makes repeat visits load almost instantly.</p>
            <Fix show={pe.caching.short > 0}>Set Cache-Control: max-age of at least 30 days on CSS, JS and image files (in your caching plugin, server or CDN).</Fix>
          </div>
        )}

        {pe.renderBlocking && (
          <div className="element-block">
            <div className="element-header">
              <strong>Render-Blocking Scripts</strong>
              {/* Skipped scripts (jQuery, consent, A/B) still show a warning, but the score ignores them (graders counts .scripts only). */}
              <Check ok={pe.renderBlocking.scripts === 0 && !pe.renderBlocking.excluded?.length} warn={pe.renderBlocking.scripts <= 3} />
            </div>
            <p>
              {pe.renderBlocking.scripts
                ? `${pe.renderBlocking.scripts} script(s) in the page head load without defer or async and delay the first paint.`
                : pe.renderBlocking.excluded?.length
                  ? "Only scripts that usually have to load first block rendering in the page head, so this does not lower your score."
                  : "No scripts in the page head block rendering."}
              {" "}{pe.renderBlocking.stylesheets} stylesheet file(s).
            </p>
            {pe.renderBlocking.excluded?.length > 0 && (
              <p className="note">Not counted in the score: {pe.renderBlocking.excluded.join(", ")}. Defer them only if your theme and plugins still work afterwards.</p>
            )}
            <p className="note">Blocking scripts keep the page blank until they finish downloading.</p>
            <Fix show={pe.renderBlocking.scripts > 0}>Add defer (or async) to scripts in the head, or move them to the end of the page.</Fix>
          </div>
        )}

        {pe.pageSpeedInsights?.mobile?.score != null || pe.pageSpeedInsights?.desktop?.score != null ? (
          <div className="element-block pdf-new-page">
            <div className="element-header">
              <strong>PageSpeed Insights (PSI & Core Web Vitals)</strong>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "center",
                gap: 40,
                flexWrap: "wrap",
                margin: "20px 0",
              }}
            >
              {["mobile", "desktop"].map((type) => {
                const data = pe.pageSpeedInsights?.[type];
                const score = data?.score ?? 0;
                const color =
                  score >= 90 ? "#16A34A" : score >= 50 ? "#F59E0B" : "#DC2626";
                const radius = 50;
                const circumference = 2 * Math.PI * radius;
                const dash = ((100 - score) / 100) * circumference;

                return (
                  <svg
                    key={type}
                    width="160"
                    height="160"
                    viewBox="0 0 160 160"
                    role="img"
                    aria-label={`${type} PSI score ${score}`}
                  >
                    <circle
                      cx="80"
                      cy="80"
                      r={radius}
                      fill="none"
                      stroke="#E5E7EB"
                      strokeWidth="12"
                    />
                    <circle
                      cx="80"
                      cy="80"
                      r={radius}
                      fill="none"
                      stroke={color}
                      strokeWidth="12"
                      strokeDasharray={circumference}
                      strokeDashoffset={dash}
                      strokeLinecap="round"
                      transform="rotate(-90 80 80)"
                    />
                    <text
                      x="50%"
                      y="52%"
                      textAnchor="middle"
                      fontSize="32"
                      fontWeight="700"
                      fill={color}
                    >
                      {score}
                    </text>
                    <text
                      x="50%"
                      y="70%"
                      textAnchor="middle"
                      fontSize="13"
                      fill="#6B7280"
                    >
                      {type.charAt(0).toUpperCase() + type.slice(1)}
                    </text>
                  </svg>
                );
              })}
            </div>

            {/* Core Web Vitals Table */}
            <div style={tableWrap}>
              <table className="table" style={{ minWidth: 540 }}>
                <thead>
                  <tr>
                    <th>Metric</th>
                    <th>Mobile</th>
                    <th>Desktop</th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const m = pe.pageSpeedInsights.mobile || {};
                    const d = pe.pageSpeedInsights.desktop || {};

                    const color = (metric, value) => {
                      if (value == null) return "#6B7280";
                      const v = Number(value);
                      switch (metric) {
                        case "fcp":
                          return v <= 1.8 ? "#16A34A" : v <= 3 ? "#F59E0B" : "#DC2626";
                        case "lcp":
                          return v <= 2.5 ? "#16A34A" : v <= 4 ? "#F59E0B" : "#DC2626";
                        case "tbt":
                          return v <= 0.2 ? "#16A34A" : v <= 0.6 ? "#F59E0B" : "#DC2626";
                        case "cls":
                          return v <= 0.1 ? "#16A34A" : v <= 0.25 ? "#F59E0B" : "#DC2626";
                        case "si":
                          return v <= 3.4 ? "#16A34A" : v <= 5.8 ? "#F59E0B" : "#DC2626";
                        case "score":
                          return v >= 90 ? "#16A34A" : v >= 50 ? "#F59E0B" : "#DC2626";
                        default:
                          return "#6B7280";
                      }
                    };

                    const format = (v, unit = "s") =>
                      v == null ? "—" : `${v}${unit === "s" ? " s" : ""}`;

                    return (
                      <>
                        <tr>
                          <td>Performance Score</td>
                          <td style={{ color: color("score", m.score), fontWeight: 700 }}>
                            {m.score ?? "—"}
                          </td>
                          <td style={{ color: color("score", d.score), fontWeight: 700 }}>
                            {d.score ?? "—"}
                          </td>
                        </tr>
                        <tr>
                          <td>FCP (s)</td>
                          <td style={{ color: color("fcp", m.fcp) }}>
                            {format(m.fcp)}
                          </td>
                          <td style={{ color: color("fcp", d.fcp) }}>
                            {format(d.fcp)}
                          </td>
                        </tr>
                        <tr>
                          <td>LCP (s)</td>
                          <td style={{ color: color("lcp", m.lcp) }}>
                            {format(m.lcp)}
                          </td>
                          <td style={{ color: color("lcp", d.lcp) }}>
                            {format(d.lcp)}
                          </td>
                        </tr>
                        <tr>
                          <td>TBT (s)</td>
                          <td style={{ color: color("tbt", m.tbt) }}>
                            {format(m.tbt)}
                          </td>
                          <td style={{ color: color("tbt", d.tbt) }}>
                            {format(d.tbt)}
                          </td>
                        </tr>
                        <tr>
                          <td>CLS</td>
                          <td style={{ color: color("cls", m.cls) }}>
                            {m.cls ?? "—"}
                          </td>
                          <td style={{ color: color("cls", d.cls) }}>
                            {d.cls ?? "—"}
                          </td>
                        </tr>
                        <tr>
                          <td>Speed Index (s)</td>
                          <td style={{ color: color("si", m.si) }}>
                            {format(m.si)}
                          </td>
                          <td style={{ color: color("si", d.si) }}>
                            {format(d.si)}
                          </td>
                        </tr>
                      </>
                    );
                  })()}
                </tbody>
              </table>
            </div>

            <p className="note">Data fetched from Google PageSpeed Insights API.</p>
          </div>
        ) : (
          // PSI timed out or is switched off: say so instead of showing red zeros.
          <div className="element-block">
            <div className="element-header">
              <strong>PageSpeed Insights (PSI & Core Web Vitals)</strong>
            </div>
            <p>Google PageSpeed data was not available for this check.</p>
            <p className="note">Google's test sometimes times out on busy sites. Run the audit again to include it.</p>
          </div>
        )}
      </div>

      {/* ===== Social ===== */}
      <div className="card">
        <div
          className="section-title"
          style={{ background: scoreColor(grades.social.score) }}
        >
          Social Results
        </div>

       <div class="center-row" style={{ ...centerRow, marginBottom: 12 }}>
          {(() => {
            const intro = getSectionIntro("Social", grades.social.score);
            return (
              <div className={`section-intro tone-${intro.tone}`} style={centerRow}>
                <FullGauge
                  score={grades.social.score}
                  letter={grades.social.letter}
                  label=""
                  size={140}
                />
                <div style={{ minWidth: 240, flex: "1 1 280px" }}>
                  <h3>{intro.heading}</h3>
                  <p
                    style={{
                      fontSize: 14,
                      color: "#4b5563",
                      lineHeight: 1.55,
                      whiteSpace: "pre-line",
                    }}
                  >
                    {intro.paragraph}
                  </p>
                </div>
              </div>
            );
          })()}
        </div>

        <div className="element-block">
          <div className="element-header">
            <strong>Open Graph Tags</strong>
            <Check ok={so.openGraph.present && !so.openGraph.issues?.length} warn={so.openGraph.present} />
          </div>
          <p>
            {so.openGraph.present
              ? "Open Graph tags detected."
              : "No Open Graph tags found."}
          </p>
          {so.openGraph.present && <Issues list={so.openGraph.issues} />}
          <p className="note">
            Open Graph controls title, description, and image on share.
          </p>
          <Fix show={!so.openGraph.present || so.openGraph.issues?.length > 0}>Add og:title, og:description and og:image tags so shared links look right.{tip("seo")}</Fix>
        </div>

        <div className="element-block">
          <div className="element-header">
            <strong>Twitter/X Cards</strong>
            <Check ok={so.twitterCards.present} />
          </div>
          <p>{so.twitterCards.present ? "Twitter Card present." : "No Twitter Card metadata."}</p>
          <p className="note">Cards improve preview quality on X/Twitter.</p>
          <Fix show={!so.twitterCards.present}>Add &lt;meta name="twitter:card" content="summary_large_image"&gt; plus a title and description.</Fix>
        </div>

        {so.ogImage && (
          <div className="element-block">
            <div className="element-header">
              <strong>Share Image (og:image)</strong>
              <Check ok={so.ogImage.ok && so.ogImage.large !== false} warn={so.ogImage.ok} />
            </div>
            <p>
              {so.ogImage.ok
                ? `A share image is set${so.ogImage.width ? ` (${so.ogImage.width}×${so.ogImage.height} px)` : ""}.`
                : !so.ogImage.present
                  ? "No share image (og:image) set."
                  : so.ogImage.absolute === false
                    ? "og:image is set but is not a full https:// URL."
                    : "og:image is set, but the image doesn't load."}
            </p>
            {so.ogImage.ok && so.ogImage.width && so.ogImage.large === false && <Issues list={[`The image is ${so.ogImage.width}×${so.ogImage.height} px; 1200×630 shows as a large preview`]} />}
            <p className="note">Posts with an image get far more clicks on Facebook, LinkedIn and X.</p>
            <Fix show={!so.ogImage.ok || so.ogImage.large === false}>Set an og:image of 1200×630 px using a full https:// URL.</Fix>
          </div>
        )}

        {so.schemaSameAs && (
          <div className="element-block">
            <div className="element-header">
              <strong>Profiles in Structured Data (sameAs)</strong>
              <Check ok={so.schemaSameAs.present && !so.schemaSameAs.pageOnly?.length && !so.schemaSameAs.schemaOnly?.length} warn={so.schemaSameAs.present} />
            </div>
            <p>
              {so.schemaSameAs.present
                ? `${so.schemaSameAs.links.length} social profile(s) listed in Schema.org sameAs.`
                : "Social profiles are not listed in Schema.org sameAs."}
            </p>
            {so.schemaSameAs.present && <Issues list={[
              ...(so.schemaSameAs.pageOnly?.length ? [`Linked on the page but missing from sameAs: ${so.schemaSameAs.pageOnly.join(", ")}`] : []),
              ...(so.schemaSameAs.schemaOnly?.length ? [`In sameAs but not linked on the page: ${so.schemaSameAs.schemaOnly.join(", ")}`] : []),
            ]} />}
            <p className="note">sameAs tells Google which social profiles belong to your business.</p>
            <Fix show={!so.schemaSameAs.present || so.schemaSameAs.pageOnly?.length > 0 || so.schemaSameAs.schemaOnly?.length > 0}>Keep the same profiles in both places: list every social profile URL in the sameAs property of your Organization or LocalBusiness schema.</Fix>
          </div>
        )}

        <div className="element-block">
          <div className="element-header">
            <strong>Linked Social Profiles</strong>
            <Check
              ok={
                so.links.facebook ||
                so.links.instagram ||
                so.links.linkedin ||
                so.links.youtube ||
                so.links.twitter
              }
            />
          </div>
          <div className="social-list">
            {SOCIALS.filter((n) => n.always || so.links[n.key]).map((n) => {
              const url = so.links[n.key];
              return (
                <div key={n.key} className={`social-item${url ? "" : " missing"}`}>
                  <SocialIcon name={n.key} muted={!url} />
                  <span className="social-name">{n.name}</span>
                  {url ? (
                    <a href={url} target="_blank" rel="noopener noreferrer">{handleOf(url)}</a>
                  ) : (
                    <span className="social-none">Not linked</span>
                  )}
                </div>
              );
            })}
          </div>

          <p className="note">
            Visible profile links help connect brand signals.
          </p>
        </div>
      </div>


    </>
  );
}
