import got from "got";
import { redirectChain, certInfo, finalStatus } from "./deepChecks.js";

// ---------------------------------------------------------- BROKEN LINK CHECKER
// Checks up to 30 links (internal first, relative links included). Internal links that redirect are reported too:
// they should point straight at the final URL.
async function checkBrokenLinks(base) {
  const { $, finalUrl } = base;
  const host = new URL(finalUrl).hostname.replace(/^www\./, "");
  const seen = new Set();
  const anchors = [];
  $("a[href]").each((_, el) => {
    const href = ($(el).attr("href") || "").trim();
    if (!href || /^(#|mailto:|tel:|javascript:|sms:|data:)/i.test(href)) return;
    let url;
    try { url = new URL(href, finalUrl); } catch { return; }
    if (!/^https?:$/.test(url.protocol)) return;
    url.hash = "";
    const key = url.toString();
    if (seen.has(key)) return;
    seen.add(key);
    const internal = url.hostname.replace(/^www\./, "") === host;
    anchors.push({ url: key, anchorText: ($(el).text() || "").trim(), internal });
  });
  const limited = [...anchors.filter((a) => a.internal), ...anchors.filter((a) => !a.internal)].slice(0, 30);
  if (limited.length === 0) {
    return { totalChecked: 0, brokenCount: 0, brokenExamples: [], redirectedInternal: [], ok: true, list: [] };
  }
  console.log(`[tech] Checking ${limited.length} links...`);

  const checked = await Promise.all(
    limited.map(async (a) => ({ ...a, ...(await finalStatus(a.url)) }))
  );
  // 403/429 usually mean "bots blocked", not broken.
  const broken = checked.filter((r) => r.status === 0 || (r.status >= 400 && r.status !== 403 && r.status !== 429));
  const redirectedInternal = checked.filter((r) => r.internal && r.redirected && r.status < 400).map((r) => r.url);

  return {
    totalChecked: limited.length,
    internalChecked: limited.filter((a) => a.internal).length,
    brokenCount: broken.length,
    brokenExamples: broken.slice(0, 5).map(({ url, anchorText, status, internal }) => ({ url, anchorText, status, internal })),
    redirectedInternal: redirectedInternal.slice(0, 5),
    redirectedInternalCount: redirectedInternal.length,
    ok: broken.length === 0,
    list: checked.map(({ url, anchorText, status, internal }) => ({ url, anchorText, status, internal })),
  };
}

/* ----------------------------------------------------------
   MAIN TECHNICAL AUDIT
---------------------------------------------------------- */
export async function tech(base) {
  const { $, headers, finalUrl } = base;
  const https = finalUrl.startsWith("https://");

  // --- derive robots/sitemap URLs safely ---
  const robotsHref = new URL("/robots.txt", finalUrl).toString();
  const sitemapHref = new URL("/sitemap.xml", finalUrl).toString();

  const canonical = $("link[rel='canonical']").attr("href") || "";
  const xrobots = (headers["x-robots-tag"] || "").toString().toLowerCase();
  const analytics = /gtag\(|googletagmanager|ga\(|google-analytics\.com|plausible\.io|umami\.is/i.test($.html());

  /* ---------- ROBOTS.TXT CHECK ---------- */
  const robots = {
    url: robotsHref,
    present: false,
    optimized: false,
    content: "",
    status: null,
  };

  try {
    const res = await got(robotsHref, {
      timeout: { request: 8000 },
      throwHttpErrors: false,
      followRedirect: true,
      https: { rejectUnauthorized: false },
    });
    robots.status = res.statusCode;
    if (res.statusCode >= 200 && res.statusCode < 300 && res.body?.trim()) {
      robots.present = true;
      robots.content = res.body.trim();
      // Rules that apply to all crawlers ("User-agent: *" groups, consecutive UA lines share one group).
      const disallow = [];
      let inStar = false, lastWasUA = false;
      for (const raw of robots.content.split(/\r?\n/)) {
        const line = raw.replace(/#.*/, "").trim();
        const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
        if (!m) continue;
        const key = m[1].toLowerCase(), val = m[2].trim();
        if (key === "user-agent") { inStar = (lastWasUA && inStar) || val === "*"; lastWasUA = true; continue; }
        lastWasUA = false;
        if (key === "sitemap" && val) robots.sitemaps = [...(robots.sitemaps || []), val];
        if (inStar && key === "disallow" && val) disallow.push(val);
      }
      robots.sitemaps = robots.sitemaps || [];
      robots.blocksAll = disallow.includes("/");
      // CSS/JS/theme folders Google needs to render the page.
      robots.blockedResources = disallow.filter((p) => /wp-content|wp-includes|\.css|\.js|\/assets|\/static|\/themes|\/plugins/i.test(p)).slice(0, 5);
      robots.issues = [
        ...(robots.blocksAll ? ["\"Disallow: /\" blocks search engines from the whole site"] : []),
        ...(robots.blockedResources.length ? [`Blocks files Google needs to render the page: ${robots.blockedResources.join(", ")}`] : []),
        ...(!robots.sitemaps.length ? ["No Sitemap: line pointing to the XML sitemap"] : []),
      ];
      robots.optimized = robots.issues.length === 0;
    }
  } catch (err) {
    console.warn(`[tech] robots.txt fetch failed: ${err.message}`);
  }

  /* ---------- SITEMAP CHECK ---------- */
  const sitemap = {
    url: sitemapHref,
    present: false,
    optimized: false,
    urlCount: 0,
    status: null,
  };

  const locs = (xml) => [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*(https?:\/\/[^<\]\s]+)/gi)].map((m) => m[1].trim());
  const getXml = async (u) => {
    try {
      const r = await got(u, { timeout: { request: 8000 }, throwHttpErrors: false, followRedirect: true, https: { rejectUnauthorized: false } });
      return r.statusCode >= 200 && r.statusCode < 300 && /<(urlset|sitemapindex)/i.test(r.body) ? r.body : null;
    } catch { return null; }
  };
  try {
    // Sitemaps named in robots.txt first, then the usual locations (Yoast/Rank Math index, WordPress core).
    const candidates = [...new Set([...(robots.sitemaps || []), sitemapHref,
      new URL("/sitemap_index.xml", finalUrl).toString(), new URL("/wp-sitemap.xml", finalUrl).toString()])];
    let body = null;
    for (const c of candidates) { body = await getXml(c); if (body) { sitemap.url = c; break; } }
    if (body) {
      sitemap.present = true;
      sitemap.status = 200;
      let urls = [];
      if (/<sitemapindex/i.test(body)) {
        // Index: read up to 10 child sitemaps; total URL count is across those.
        const children = locs(body);
        sitemap.childSitemaps = children.length;
        const bodies = await Promise.all(children.slice(0, 10).map(getXml));
        urls = bodies.filter(Boolean).flatMap(locs);
      } else {
        urls = locs(body);
      }
      sitemap.urlCount = urls.length;
      const norm = (u) => { try { const x = new URL(u); return (x.hostname.replace(/^www\./, "") + x.pathname).replace(/\/$/, ""); } catch { return u; } };
      const me = norm(finalUrl);
      sitemap.listsThisPage = urls.some((u) => norm(u) === me);
      // Spot-check 5 URLs: a sitemap should list only live, final (200) URLs.
      const sample = urls.filter((u) => norm(u) !== me).slice(0, 5);
      const statuses = await Promise.all(sample.map(async (u) => ({ url: u, ...(await finalStatus(u)) })));
      const bad = statuses.filter((x) => x.status !== 200 || x.redirected);
      sitemap.sampled = sample.length;
      sitemap.badUrls = bad.map((x) => ({ url: x.url, status: x.redirected ? "redirect" : x.status }));
      sitemap.issues = [
        ...(!urls.length ? ["The sitemap lists no page URLs"] : []),
        ...(urls.length && !sitemap.listsThisPage ? ["This page is not listed in the sitemap"] : []),
        ...(bad.length ? [`${bad.length} of ${sample.length} sampled sitemap URLs don't load directly (404 or redirect)`] : []),
      ];
      sitemap.optimized = sitemap.issues.length === 0;
      console.log(`[tech] Sitemap ${sitemap.url}: ${sitemap.urlCount} URLs`);
    }
  } catch (err) {
    console.warn(`[tech] sitemap check failed: ${err.message}`);
  }

  /* ---------- SCHEMA.ORG DETECTION ---------- */
  // --- Schema.org structured data detection (optimized logic) ---
  // Judged on CONTENT, not on how many JSON-LD blocks there are (several blocks are valid):
  // valid JSON, a business entity with its key fields, and no duplicated page-level types.
  let schemaOrgFound = false;
  let schemaOrgOptimized = false;
  const schemaTypes = [];
  const schemaIssues = [];

  try {
    const nodes = [];
    let invalid = 0;
    $("script[type='application/ld+json']").each((_, el) => {
      try {
        const j = JSON.parse($(el).contents().text());
        for (const top of [].concat(j)) nodes.push(...[].concat(top?.["@graph"] || top));
      } catch {
        invalid++;
      }
    });
    const typesOf = (n) => [].concat(n?.["@type"] || []).map(String);
    nodes.forEach((n) => schemaTypes.push(...typesOf(n)));
    schemaOrgFound = nodes.length > 0;

    if (!schemaOrgFound) {
      // Microdata / RDFa fallback: present, but fields aren't inspected.
      schemaOrgFound = $("[itemscope][itemtype*='schema.org'], [typeof*='schema.org']").length > 0;
      schemaOrgOptimized = schemaOrgFound;
    } else {
      if (invalid) schemaIssues.push(`${invalid} JSON-LD block(s) contain invalid JSON`);

      // Business entity: Organization / LocalBusiness / any subtype (they all end up with name + address/phone or a logo).
      const BIZ = /Organization|Business|Corporation|Store|Restaurant|Contractor|Plumber|Electrician|Service|Agency|Dentist|Physician|Attorney|Hotel/i;
      const biz = nodes.find((n) => typesOf(n).some((t) => BIZ.test(t)));
      if (!biz) {
        schemaIssues.push("No Organization or LocalBusiness entity");
      } else {
        const missing = [];
        if (!biz.name) missing.push("name");
        if (!biz.logo && !biz.image) missing.push("logo");
        if (!biz.address) missing.push("address");
        if (!biz.telephone && !biz.contactPoint) missing.push("telephone");
        if (!biz.sameAs) missing.push("sameAs");
        // Opening hours matter for local businesses (not for a plain Organization/Corporation).
        const isLocal = typesOf(biz).some((t) => !/^(Organization|Corporation|NGO|EducationalOrganization)$/i.test(t));
        if (isLocal && !biz.openingHours && !biz.openingHoursSpecification) missing.push("openingHours");
        if (missing.length) schemaIssues.push(`${typesOf(biz)[0]} is missing: ${missing.join(", ")}`);

        // url should point to this site (copy-pasted schema often keeps another domain).
        const host = (u) => { try { return new URL(u, finalUrl).hostname.replace(/^www\./, ""); } catch { return ""; } };
        const bizUrl = [].concat(biz.url || [])[0];
        if (typeof bizUrl === "string" && host(bizUrl) && host(bizUrl) !== host(finalUrl)) {
          schemaIssues.push(`${typesOf(biz)[0]} url points to ${host(bizUrl)}, not ${host(finalUrl)}`);
        }

        // NAP consistency: phone/address in the schema should also be visible on the page.
        const pageText = $("body").text().replace(/\s+/g, " ").toLowerCase();
        const pageDigits = (pageText + " " + $("a[href^='tel:']").map((_, e) => $(e).attr("href")).get().join(" ")).replace(/\D/g, "");
        const phone = String(biz.telephone || [].concat(biz.contactPoint || [])[0]?.telephone || "").replace(/\D/g, "");
        if (phone.length >= 7 && !pageDigits.includes(phone.slice(-10))) {
          schemaIssues.push("Phone number in the schema is not shown on the page");
        }
        const street = String([].concat(biz.address || [])[0]?.streetAddress || "").toLowerCase().split(",")[0].trim();
        if (street.length >= 5 && !pageText.includes(street)) {
          schemaIssues.push("Street address in the schema is not shown on the page");
        }
      }

      // Rich-result requirements for common types (what Google needs before it can show the enhancement).
      const needs = (n) => {
        const t = typesOf(n);
        if (t.includes("Product") && !(n.name && (n.offers || n.review || n.aggregateRating))) return "Product needs a name plus offers, review or aggregateRating";
        if (t.includes("FAQPage")) {
          const qs = [].concat(n.mainEntity || []);
          if (!qs.length || qs.some((q) => !q?.name || !(q?.acceptedAnswer?.text || [].concat(q?.acceptedAnswer || [])[0]?.text))) return "FAQPage has questions without a name or answer text";
        }
        if (t.includes("BreadcrumbList") && ![].concat(n.itemListElement || []).length) return "BreadcrumbList has no items";
        if (t.some((x) => /^(Article|BlogPosting|NewsArticle)$/.test(x)) && !n.headline) return `${t[0]} is missing a headline`;
        if (t.includes("Review") && !n.reviewRating) return "Review is missing reviewRating";
        return null;
      };
      for (const msg of new Set(nodes.map(needs).filter(Boolean))) schemaIssues.push(msg);

      // Page-level types Google expects only once per page.
      const ONCE = ["FAQPage", "BreadcrumbList", "WebSite", "WebPage"];
      for (const t of ONCE) {
        const count = schemaTypes.filter((x) => x === t).length;
        if (count > 1) schemaIssues.push(`${t} appears ${count} times (merge into one)`);
      }
      schemaOrgOptimized = schemaIssues.length === 0;
    }
  } catch (e) {
    console.warn("[TECH] Schema.org detection failed:", e.message);
  }

  /* ---------- PLATFORM DETECTION (for platform-specific "How to fix" tips) ---------- */
  const html = $.html();
  const gen = ($("meta[name='generator']").map((_, e) => $(e).attr("content")).get().join(" ") || "").toLowerCase();
  const h = headers || {};
  const platform =
    /wordpress/.test(gen) || /\/wp-content\/|\/wp-includes\//.test(html) ? "WordPress" :
    /cdn\.shopify\.com|shopify\.theme/i.test(html) || h["x-shopid"] || h["x-shopify-stage"] ? "Shopify" :
    /wix\.com/.test(gen) || h["x-wix-request-id"] || /static\.wixstatic\.com/.test(html) ? "Wix" :
    /squarespace/.test(gen) || /static1\.squarespace\.com/.test(html) ? "Squarespace" :
    /webflow/.test(gen) || /data-wf-site=/.test(html) ? "Webflow" :
    /joomla/.test(gen) ? "Joomla" :
    /drupal/.test(gen) || h["x-drupal-cache"] || h["x-generator"]?.toLowerCase?.().includes("drupal") ? "Drupal" :
    /ghost/.test(gen) ? "Ghost" :
    /bigcommerce/i.test(html) && /cdn\d*\.bigcommerce\.com/.test(html) ? "BigCommerce" :
    /godaddy|website builder/.test(gen) ? "GoDaddy Website Builder" :
    /hubspot/.test(gen) || h["x-hs-hub-id"] ? "HubSpot CMS" :
    null;
  const builder = platform === "WordPress"
    ? (/elementor/.test(gen) || /elementor/.test(html) ? "Elementor" : /divi/i.test(html) && /et_pb_/.test(html) ? "Divi" : null)
    : null;
  /* ---------- BROKEN LINK SCAN ---------- */
  const brokenLinks = await checkBrokenLinks(base);

  // --- Noindex detection ---
  const hasNoindexHeader = xrobots.includes("noindex");

  // Detect meta-based noindex (<meta name="robots" content="noindex">)
  const hasNoindexMeta = $("meta[name='robots']")
    .toArray()
    .some(el => {
      const content = ($(el).attr("content") || "").toLowerCase();
      return content.includes("noindex");
    });

  const noindex = {
    header: hasNoindexHeader,
    meta: hasNoindexMeta,
    present: hasNoindexHeader || hasNoindexMeta,
  };

  // Robots meta: nofollow and Googlebot-specific rules too.
  const robotsMeta = $("meta[name='robots'], meta[name='googlebot']").map((_, el) => ($(el).attr("content") || "").toLowerCase()).get().join(",");
  noindex.googlebot = /noindex/.test($("meta[name='googlebot']").attr("content") || "");
  noindex.present = noindex.present || noindex.googlebot;
  noindex.nofollow = /nofollow/.test(robotsMeta) || xrobots.includes("nofollow");

  /* ---------- HTTPS, REDIRECTS, CERTIFICATE ---------- */
  const u = new URL(finalUrl);
  const bareHost = u.hostname.replace(/^www\./, "");
  const otherHost = u.hostname.startsWith("www.") ? bareHost : `www.${bareHost}`;
  const [httpChain, otherChain, cert, faviconRes] = await Promise.all([
    redirectChain(`http://${u.hostname}${u.pathname}`),
    redirectChain(`https://${otherHost}${u.pathname}`),
    https ? certInfo(u.hostname) : null,
    finalStatus(new URL($("link[rel~='icon']").attr("href") || "/favicon.ico", finalUrl).toString()),
  ]);
  const hopsOf = (c) => c.filter((x) => x.status >= 300 && x.status < 400).length;
  const endOf = (c) => c[c.length - 1] || {};
  const httpEnd = endOf(httpChain);
  const firstHop = httpChain[0]?.status;
  const httpsRedirect = {
    ok: https && String(httpEnd.url || "").startsWith("https://") && httpEnd.status === 200,
    firstStatus: firstHop,
    hops: hopsOf(httpChain),
    chain: httpChain.map((c) => `${c.status} ${c.url}`),
  };
  const otherEnd = endOf(otherChain);
  // The www / non-www twin either redirects to the same host or doesn't exist (DNS error = fine).
  const wwwOk = otherEnd.status === 0 || (otherEnd.url && new URL(otherEnd.url).hostname === u.hostname);
  httpsRedirect.issues = [
    ...(httpsRedirect.ok && [302, 303, 307].includes(firstHop) ? [`http:// uses a temporary ${firstHop} redirect; use a permanent 301`] : []),
    ...(httpsRedirect.hops > 1 ? [`http:// takes ${httpsRedirect.hops} redirects to reach the page (should be 1)`] : []),
    ...(!wwwOk ? [`${otherHost} does not redirect to ${u.hostname}, so two versions of the site exist`] : []),
    ...(httpChain.some((c) => c.status === "loop") ? ["Redirect loop detected"] : []),
  ];

  // Mixed content: http:// files loaded by an https page are blocked or flagged by browsers.
  const mixed = https
    ? $("img[src^='http:'], script[src^='http:'], iframe[src^='http:'], link[rel='stylesheet'][href^='http:'], source[src^='http:'], video[src^='http:'], audio[src^='http:']")
        .map((_, el) => $(el).attr("src") || $(el).attr("href")).get()
    : [];
  const ssl = {
    enabled: https,
    cert,
    mixedContent: mixed.length,
    mixedExamples: mixed.slice(0, 3),
    issues: [
      ...(cert && cert.daysLeft < 0 ? ["The SSL certificate has expired"] : []),
      ...(cert && cert.daysLeft >= 0 && cert.daysLeft < 30 ? [`The SSL certificate expires in ${cert.daysLeft} days`] : []),
      ...(cert && !cert.nameOk ? [`The certificate is not valid for ${u.hostname}`] : []),
      ...(mixed.length ? [`${mixed.length} file(s) load over insecure http:// (mixed content)`] : []),
    ],
  };
  ssl.ok = https && !(cert && (cert.daysLeft < 0 || !cert.nameOk));

  const securityHeaders = {
    hsts: !!h["strict-transport-security"],
    contentTypeOptions: /nosniff/i.test(h["x-content-type-options"] || ""),
    frameProtection: !!h["x-frame-options"] || /frame-ancestors/i.test(h["content-security-policy"] || ""),
    referrerPolicy: !!h["referrer-policy"],
  };

  /* ---------- CANONICAL ---------- */
  const canonTags = $("link[rel='canonical']");
  const canon = { value: canonical, present: !!canonical, count: canonTags.length, issues: [] };
  if (canonical) {
    let abs = null;
    try { abs = new URL(canonical, finalUrl); } catch { canon.issues.push("The canonical URL is not a valid address"); }
    if (abs) {
      const norm = (x) => (x.hostname.replace(/^www\./, "") + x.pathname).replace(/\/$/, "") + x.search;
      canon.selfReferencing = norm(abs) === norm(u);
      if (canonTags.length > 1) canon.issues.push(`${canonTags.length} canonical tags found; keep exactly one`);
      if (!/^https?:\/\//i.test(canonical)) canon.issues.push("Use an absolute URL (https://…) in the canonical tag");
      if (https && abs.protocol === "http:") canon.issues.push("The canonical points to the http:// version");
      if (!canon.selfReferencing) {
        const st = await finalStatus(abs.toString());
        canon.targetStatus = st.status;
        canon.issues.push(`The canonical points to a different page (${abs.toString()})`);
        if (st.status !== 200) canon.issues.push(`The canonical page returns ${st.status || "no response"}`);
      }
    }
  }

  const viewportContent = $("meta[name='viewport']").attr("content") || "";

  /* ---------- RETURN TECH DATA ---------- */
  return {
    ssl,
    httpsRedirect,
    securityHeaders,
    robots,
    sitemap,
    canonical: canon,
    schemaOrg: { present: schemaOrgFound, optimized: schemaOrgOptimized, types: [...new Set(schemaTypes)], issues: schemaIssues },
    platform: { name: platform, builder },
    analytics: { present: analytics },
    noindex,
    brokenLinks,
    viewport: {
      present: viewportContent.includes("width=device-width"),
      // Blocking pinch-zoom is an accessibility failure.
      blocksZoom: /user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b/i.test(viewportContent),
    },
    favicon: {
      present: $("link[rel~='icon']").length > 0 || faviconRes.status === 200,
      tag: $("link[rel~='icon']").length > 0,
      loads: faviconRes.status === 200,
    },
    iframes: { used: $("iframe").length > 0 }
  };
}
