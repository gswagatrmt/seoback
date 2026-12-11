import got from "got";
import { probeImage, finalStatus, maxAge } from "./deepChecks.js";

// [pattern, label] for head scripts that may block on purpose (see renderBlocking below).
export const BLOCKING_OK = [
  [/\/jquery(-migrate)?(\.min)?\.js|\/jquery\/jquery/i, "jQuery (other scripts on the page need it first)"],
  [/cookieyes|cookiebot|cookielaw|onetrust|termly|iubenda|usercentrics|complianz|cookie-?law-?info|osano|quantcast/i, "cookie consent (must run before trackers)"],
  [/optimizely|visualwebsiteoptimizer|vwo|abtasty|googleoptimize|convert\.com|kameleoon/i, "A/B testing (prevents a content flash)"],
  [/polyfill/i, "polyfills"],
];

// --- Optional PSI toggle ---
const USE_PSI = process.env.SKIP_PSI !== "true";

async function fetchPageSpeedInsights(url) {
  const apiKey = process.env.PSI_API_KEY;
  if (!apiKey || !USE_PSI) return { mobile: { score: null }, desktop: { score: null } };

  const run = async (strategy) => {
    try {
      const endpoint = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(url)}&strategy=${strategy}&category=performance&key=${apiKey}`;
      const res = await got(endpoint, { timeout: { request: 25000 }, throwHttpErrors: false });
      const data = JSON.parse(res.body || "{}");
      const lhr = data.lighthouseResult || {};
      const perfScore = Math.round((lhr.categories?.performance?.score ?? 0) * 100);

      const audits = lhr.audits || {};
      const val = (id) => +(audits[id]?.numericValue ?? 0) / 1000;

      // Extract screenshot from PSI (mobile primary, desktop as fallback)
      let screenshot = null;
      if (strategy === 'mobile') {
        // For mobile, prioritize final-screenshot (viewport screenshot)
        screenshot = audits["final-screenshot"]?.details?.data
          || audits["full-page-screenshot"]?.screenshot?.data
          || null;

        if (screenshot) {
          console.log(`[PSI] Captured mobile screenshot from ${audits["final-screenshot"]?.details?.data ? 'final-screenshot' : 'full-page-screenshot'}`);
        }
      } else if (strategy === 'desktop') {
        // For desktop, extract screenshot for fallback purposes (lower quality but available)
        screenshot = audits["final-screenshot"]?.details?.data
          || audits["full-page-screenshot"]?.screenshot?.data
          || null;

        if (screenshot) {
          console.log(`[PSI] Captured desktop screenshot for fallback from ${audits["final-screenshot"]?.details?.data ? 'final-screenshot' : 'full-page-screenshot'}`);
        } else {
          console.log(`[PSI] No desktop screenshot available from PSI`);
        }
      }

      return {
        strategy,
        score: perfScore,
        fcp: +val("first-contentful-paint").toFixed(2),
        lcp: +val("largest-contentful-paint").toFixed(2),
        tbt: +(audits["total-blocking-time"]?.numericValue / 1000 || 0).toFixed(2),
        cls: +(audits["cumulative-layout-shift"]?.numericValue || 0).toFixed(3),
        si: +val("speed-index").toFixed(2),
        // Extra lab metrics used by the Performance checks (null when PSI lacks them)
        ttfbMs: audits["server-response-time"]?.numericValue != null ? Math.round(audits["server-response-time"].numericValue) : null,
        domSize: audits["dom-size"]?.numericValue ?? null,
        requests: audits["network-requests"]?.details?.items?.length ?? null,
        totalBytes: audits["total-byte-weight"]?.numericValue ?? null,
        loadTimeS: audits.metrics?.details?.items?.[0]?.observedLoad != null ? +(audits.metrics.details.items[0].observedLoad / 1000).toFixed(2) : null,
        screenshot, // Only included for mobile
      };
    } catch (e) {
      console.warn(`[PSI] ${strategy} failed:`, e.message);
      return { strategy, score: null };
    }
  };

  const [mobile, desktop] = await Promise.allSettled([run("mobile"), run("desktop")]);
  return {
    mobile: mobile.value || { score: null },
    desktop: desktop.value || { score: null },
  };
}

export async function performanceAudit(base) {
  const { resources, timing, finalUrl, headers, $ } = base;

  // --- Calculate transfer sizes concurrently ---
  const totals = { total: 0, css: 0, js: 0, img: 0, other: 0 };
  const count = { html: 1, js: 0, css: 0, img: 0, total: 1 };

  for (const r of resources) {
    totals.total += r.size || 0;
    if (/css/i.test(r.type)) totals.css += r.size;
    else if (/javascript/i.test(r.type)) totals.js += r.size;
    else if (/image/i.test(r.type)) totals.img += r.size;
    else totals.other += r.size;

    if (r.tag === "script") count.js++;
    if (r.tag === "link") count.css++;
    if (r.tag === "img") count.img++;
  }
  count.total = count.js + count.css + count.img + 1;

  // --- Probe the HTML document itself: compression, HTTP version, CDN, TTFB (average of 3) ---
  // decompress:false keeps the real content-encoding header; http2:true lets got negotiate h2 (it speaks 1.1 otherwise).
  const probe = () => got(finalUrl, {
    http2: true, decompress: false, throwHttpErrors: false, timeout: { request: 15000 },
    headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36", "accept-encoding": "gzip, deflate, br" },
  });
  const probes = (await Promise.allSettled([probe(), probe(), probe()]))
    .filter(r => r.status === "fulfilled").map(r => r.value);
  const doc = probes[0];
  const dh = doc?.headers || headers || {};

  const encoding = (dh["content-encoding"] || "").toLowerCase();
  const compression = { brotliOrGzip: /(br|gzip|zstd|deflate)/.test(encoding), encoding: encoding || null };
  const http2 = !!doc && /^(2|3)/.test(doc.httpVersion || "");

  const cdnName =
    dh["cf-ray"] || /cloudflare/i.test(dh.server || "") ? "Cloudflare" :
    dh["x-amz-cf-id"] ? "Amazon CloudFront" :
    dh["x-served-by"] && /cache/i.test(dh["x-served-by"]) || dh["x-fastly-request-id"] ? "Fastly" :
    dh["x-akamai-transformed"] || /akamai/i.test(dh.server || "") ? "Akamai" :
    dh["x-vercel-cache"] || dh["x-vercel-id"] ? "Vercel" :
    dh["x-nf-request-id"] ? "Netlify" :
    dh["x-sucuri-id"] ? "Sucuri" :
    /bunnycdn/i.test(dh.server || "") || dh["cdn-pullzone"] ? "BunnyCDN" :
    /stackpath|keycdn|cdn77/i.test(dh.server || "") ? dh.server :
    dh["x-cache"] || dh["cf-cache-status"] || dh["x-cdn"] ? "CDN cache detected" : null;
  const cdn = { present: !!cdnName, name: cdnName };

  const ttfbSamples = probes.map(r => r.timings?.phases?.firstByte).filter(n => n != null);
  const ttfbMs = ttfbSamples.length ? Math.round(ttfbSamples.reduce((a, b) => a + b, 0) / ttfbSamples.length) : null;

  const ctype = dh["content-type"] || "";
  const charset = (/charset=([^;]+)/i.exec(ctype)?.[1] || base.$?.("meta[charset]").attr("charset") ||
    /charset=([^;"']+)/i.exec(base.$?.("meta[http-equiv]").attr("content") || "")?.[1] || "").trim().toLowerCase();
  const utf8 = { ok: /^utf-?8$/.test(charset), charset: charset || null };

  // --- PSI data (async but awaited) ---
  const psi = await fetchPageSpeedInsights(finalUrl);
  const lab = psi.mobile?.score != null ? psi.mobile : psi.desktop?.score != null ? psi.desktop : {};

  // Prefer PSI lab data; fall back to our own measurements of the HTML.
  const htmlElements = base.$ ? base.$("*").length : null;
  const extra = {
    ttfb: { ms: ttfbMs, samples: ttfbSamples.length, psiMs: lab.ttfbMs ?? null },
    requests: { count: lab.requests ?? count.total, source: lab.requests != null ? "psi" : "html" },
    domSize: { elements: lab.domSize ?? htmlElements, source: lab.domSize != null ? "psi" : "html" },
    loadTime: { seconds: lab.loadTimeS ?? (doc ? +(doc.timings.phases.total / 1000).toFixed(2) : timing?.allContent ?? null), source: lab.loadTimeS != null ? "psi" : "html" },
  };

  const downloadSizeMB = lab.totalBytes != null
    ? +(lab.totalBytes / (1024 * 1024)).toFixed(2)
    : +(totals.total / (1024 * 1024)).toFixed(2);
  const jsErrors = 0;

  /* ---- Images: modern formats, explicit size (stops layout shift), lazy loading, heavy files ---- */
  const imgs = $("img").map((_, el) => ({
    src: $(el).attr("src") || $(el).attr("data-src") || "",
    sized: !!($(el).attr("width") && $(el).attr("height")),
    lazy: $(el).attr("loading") === "lazy" || /lazy/i.test($(el).attr("class") || "") || !!$(el).attr("data-src"),
  })).get().filter((i) => i.src && !i.src.startsWith("data:"));
  const absImg = (src) => { try { return new URL(src, finalUrl).toString(); } catch { return null; } };
  const isLegacy = (u) => /\.(jpe?g|png|gif|bmp)(\?|$)/i.test(u);
  // Weigh up to 8 images; some CDNs send WebP even for .jpg URLs, so trust the response type.
  const probed = await Promise.all(imgs.slice(0, 8).map((i) => absImg(i.src)).filter(Boolean).map(async (u) => ({ url: u, ...(await probeImage(u)) })));
  const heavy = probed.filter((p) => p.bytes > 200 * 1024);
  const legacyServed = probed.filter((p) => p.status === 200 && /image\/(jpeg|png|gif|bmp)/i.test(p.type));
  const images = {
    total: imgs.length,
    legacyFormat: imgs.filter((i) => isLegacy(i.src)).length,
    legacyServedOfSampled: `${legacyServed.length}/${probed.length}`,
    legacyShare: probed.length ? legacyServed.length / probed.length : 0,
    missingSize: imgs.filter((i) => !i.sized).length,
    // The first ~3 images are usually above the fold and should NOT be lazy.
    notLazy: imgs.slice(3).filter((i) => !i.lazy).length,
    heavy: heavy.length,
    heavyExamples: heavy.slice(0, 3).map((p) => ({ url: p.url, kb: Math.round(p.bytes / 1024) })),
  };

  /* ---- Browser caching of static files (CSS, JS, images) ---- */
  const statics = [...new Set($("link[rel='stylesheet'][href], script[src]").map((_, el) => $(el).attr("href") || $(el).attr("src")).get())]
    .map(absImg).filter(Boolean).slice(0, 4);
  const cacheRes = await Promise.all(statics.map(async (u) => ({ url: u, cc: (await finalStatus(u)).headers?.["cache-control"] || "" })));
  const cacheAll = [...cacheRes, ...probed.slice(0, 3).map((p) => ({ url: p.url, cc: p.cacheControl }))];
  const WEEK = 7 * 86400;
  const shortCache = cacheAll.filter((c) => (maxAge(c.cc) ?? 0) < WEEK && !/immutable/i.test(c.cc));
  const caching = { checked: cacheAll.length, short: shortCache.length, examples: shortCache.slice(0, 3).map((c) => c.url) };

  /* ---- Render-blocking: scripts in <head> without defer/async, number of CSS files ---- */
  const headBlocking = $("head script[src]").filter((_, el) => {
    const e = $(el);
    return e.attr("defer") === undefined && e.attr("async") === undefined && e.attr("type") !== "module";
  }).map((_, el) => $(el).attr("src")).get();
  // Scripts that are blocking on purpose (the usual exclusions in PageSpeed tools and WP Rocket):
  // deferring them breaks the site or causes a flash, so they are listed but not counted.
  const excluded = headBlocking.map((src) => [src, BLOCKING_OK.find(([re]) => re.test(src))?.[1]]).filter(([, why]) => why);
  const renderBlocking = {
    scripts: headBlocking.length - excluded.length,
    excluded: [...new Set(excluded.map(([, why]) => why))],
    stylesheets: $("link[rel='stylesheet']").length,
  };

  let score = 100;
  if (downloadSizeMB > 5) score -= 15;
  if (!compression.brotliOrGzip) score -= 10;
  if (!http2) score -= 10;

  const psiScores = [psi.mobile?.score, psi.desktop?.score].filter(x => x != null);
  if (psiScores.length) {
    const avg = psiScores.reduce((a, b) => a + b, 0) / psiScores.length;
    if (avg < 50) score -= 20;
    else if (avg < 70) score -= 10;
    else if (avg < 90) score -= 5;
  }

  return {
    load: timing,
    downloadSizeMB,
    breakdownMB: {
      html: 0,
      css: +(totals.css / (1024 * 1024)).toFixed(2),
      js: +(totals.js / (1024 * 1024)).toFixed(2),
      images: +(totals.img / (1024 * 1024)).toFixed(2),
      other: +(totals.other / (1024 * 1024)).toFixed(2),
    },
    resourceCounts: count,
    compression,
    http2,
    cdn,
    utf8,
    images,
    caching,
    renderBlocking,
    ...extra,
    jsErrors,
    pageSpeedInsights: psi,
    score: Math.max(0, Math.min(100, Math.round(score))),
  };
}
