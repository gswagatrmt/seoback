const clamp = (n, min = 0, max = 100) => Math.max(min, Math.min(max, n));
const letter = (s) =>
  s >= 97
    ? "A+"
    : s >= 90
      ? "A"
      : s >= 80
        ? "A-"
        : s >= 70
          ? "B"
          : s >= 60
            ? "C"
            : s >= 50
              ? "D"
              : "F";

export function gradeAll(sections) {
  const on = gradeOnpage(sections.onpage);
  const pe = gradePerformance(sections.performance);
  const so = gradeSocial(sections.social);
  const tl = gradeTechLocal(sections.tech, sections.local, sections.onpage);

  const overallScore = Math.round(
    (on.score + pe.score + so.score + tl.score) / 4
  );

  return {
    onpage: on,
    performance: pe,
    social: so,
    techlocal: tl,
    overall: { score: overallScore, letter: letter(overallScore) },
  };
}

/* =====================
   ON-PAGE
===================== */
function gradeOnpage(o) {
  let s = 100;

  // Missing tag costs a lot; a present tag that is only outside the ideal length costs a little.
  if (!o.title.value) s -= 14;
  else if (!o.title.ok) s -= 5;
  if (!o.metaDescription.value) s -= 14;
  else if (!o.metaDescription.ok) s -= 5;
  const oneh1 = o.headingUsage.levels.h1 === 1;
  if (!oneh1) s -= 16;

  const hasH2 = o.headingUsage.levels.h2 > 0;
  const hasH3 = o.headingUsage.levels.h3 > 0;
  if (!hasH2 || !hasH3) s -= 14;

  if (o.contentAmount.thin) s -= 20;
  // ALT: scaled by the share of images missing it, 2–8 points.
  const { missing = 0, total = 0 } = o.altAttributes;
  if (missing > 0) s -= Math.max(2, Math.min(8, Math.round((8 * missing) / Math.max(total, missing))));
  if (!o.lang.present) s -= 6;

  // Keywords: fine if a top keyword appears in ANY of title, meta or headings; 2 points per keyword in none (max 6).
  const kws = (o.keywordConsistency?.keywords || []).slice(0, 5);
  const unused = kws.filter((k) => !k.inTitle && !k.inMeta && !k.inHeadings).length;
  s -= Math.min(6, unused * 2);

  // Deeper checks: small deductions, these are refinements rather than failures.
  if (o.altAttributes.poor) s -= 1;
  if (o.headingUsage.h1SameAsTitle) s -= 1;
  if (o.headingOrder?.skipped?.length || o.headingOrder?.empty) s -= 2;
  const kp = o.keywordPlacement;
  if (kp) s -= [kp.inTitle, kp.inH1, kp.inFirstParagraph].filter((x) => !x).length;
  if (o.links) { if (!o.links.inBody) s -= 3; if (o.links.generic || o.links.empty) s -= 1; }
  if (o.trust) s -= Math.min(4, 6 - o.trust.count);
  if (o.lang.present && o.lang.valid === false) s -= 2;


  return { score: clamp(s), letter: letter(s) };
}

/* =====================
   TECH + LOCAL (includes usability)
===================== */
function gradeTechLocal(t, l, o) {
  let s = 100;

  // Technical
  if (!t.ssl.enabled) s -= 15;
  else if (t.ssl.ok === false) s -= 12; // expired or wrong-name certificate
  if (t.ssl.mixedContent) s -= 4;
  if (t.ssl.enabled && t.securityHeaders && !t.securityHeaders.hsts) s -= 2;
  if (t.httpsRedirect.ok && t.httpsRedirect.issues?.length) s -= 3;
  if (t.robots?.blocksAll) s -= 20;
  if (t.brokenLinks?.redirectedInternalCount) s -= 2;
  if (t.favicon?.present && t.favicon.loads === false) s -= 2;
  if (t.viewport?.blocksZoom) s -= 2;
  if (t.noindex?.nofollow) s -= 3;
  if (!t.canonical.present) s -= 10;
  else if (t.canonical.issues?.length) s -= 3;
  if (!t.httpsRedirect.ok) s -= 8;

   // Broken links
  // list holds every CHECKED link; only brokenCount are broken.
  if (t.brokenLinks?.brokenCount > 0) {
    const count = t.brokenLinks.brokenCount;
    if (count > 8) s -= 14;
    else if (count > 5) s -= 10;
    else s -= 5;
  }
 
  if (t.schemaOrg) {
    if (t.schemaOrg.optimized) s -= 0;
    else if (t.schemaOrg.present) s -= 3;
    else s -= 15;
  } else {
    s -= 15;
  }
  
  if (!t.robots.present) s -= 8;
  else if (!t.robots.optimized) s -= 4;

  if (!t.sitemap.present) s -= 12;
  else if (!t.sitemap.optimized) s -= 6;


  // Noindex
  if (t.noindex?.present) {
    if (t.noindex.header && t.noindex.meta) s -= 8;
    else s -= 6;
  }

 if (!t.viewport.present) s -= 5;
  if (!t.favicon.present) s -= 5;


  return { score: clamp(s), letter: letter(s) };
}

/* =====================
   PERFORMANCE
===================== */
function gradePerformance(p) {
  let s = 100;

  if (p.downloadSizeMB > 5) s -= 30;
  else if (p.downloadSizeMB > 2) s -= 15;

  const compressionOk = !!p.compression?.brotliOrGzip;
  const http2Ok = !!p.http2;

  if (!compressionOk) s -= 15;
  if (!http2Ok) s -= 10;
  if (p.cdn && !p.cdn.present) s -= 5;
  if (p.utf8 && !p.utf8.ok) s -= 3;

  const ttfb = p.ttfb?.ms;
  if (ttfb != null) { if (ttfb > 1800) s -= 12; else if (ttfb > 800) s -= 6; }
  const dom = p.domSize?.elements;
  if (dom != null) { if (dom > 3000) s -= 8; else if (dom > 1500) s -= 4; }
  const reqs = p.requests?.count;
  if (reqs != null && reqs > 100) s -= 5;
  const im = p.images;
  if (im) {
    if (im.heavy) s -= Math.min(6, im.heavy * 2);
    if (im.legacyShare > 0.5) s -= 3;
    if (im.missingSize) s -= 2;
    if (im.notLazy) s -= 1;
  }
  if (p.caching?.short) s -= p.caching.short > p.caching.checked / 2 ? 4 : 2;
  const rb = p.renderBlocking?.scripts || 0;
  if (rb > 3) s -= 3; else if (rb > 0) s -= 1;

  const m = p.pageSpeedInsights?.mobile?.score ?? null;
  const d = p.pageSpeedInsights?.desktop?.score ?? null;

  if (m != null || d != null) {
    const bothScores = [m, d].filter((v) => v != null);
    const avgPSI = bothScores.length
      ? bothScores.reduce((a, b) => a + b, 0) / bothScores.length
      : 0;

    if (avgPSI >= 90) s -= 0;
    else if (avgPSI >= 80) s -= 10;
    else if (avgPSI >= 50) s -= 24;
    else s -= 35;
  }

  return { score: clamp(s), letter: letter(s) };
}

/* =====================
   SOCIAL
===================== */
function gradeSocial(soc) {
  let s = 100;
  if (!soc.links.facebook) s -= 15;
  if (!soc.links.instagram) s -= 15;
  if (!soc.links.twitter) s -= 15;
  if (!soc.links.linkedin) s -= 15;
  if (!soc.links.youtube) s -= 15;
  if (!soc.openGraph.present) s -= 15;
  if (!soc.twitterCards.present) s -= 10;
  if (soc.ogImage && !soc.ogImage.ok) s -= 5;
  else if (soc.ogImage?.large === false) s -= 2;
  if (soc.openGraph.present && soc.openGraph.issues?.length) s -= 2;
  if (soc.schemaSameAs?.pageOnly?.length || soc.schemaSameAs?.schemaOnly?.length) s -= 1;
  if (soc.schemaSameAs && !soc.schemaSameAs.present) s -= 3;
  return { score: clamp(s), letter: letter(s) };
}
