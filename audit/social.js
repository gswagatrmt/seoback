import { probeImage } from "./deepChecks.js";

// Safe social analyzer – handles malformed HTML without crashing
export async function social(base) {
  const { $, finalUrl } = base;
  let anchors = [];

  try {
    anchors = $("a").toArray()
      .map(el => {
        try {
          return $(el).attr("href") || "";
        } catch {
          return "";
        }
      })
      .filter(Boolean);
  } catch (e) {
    console.warn("[SOCIAL] Failed to collect anchors safely:", e.message);
    anchors = [];
  }

  // Safe helpers
  const safeGet = sel => {
    try {
      return $(sel).attr("content") || "";
    } catch {
      return "";
    }
  };

  const og = {
    title: safeGet("meta[property='og:title']"),
    desc: safeGet("meta[property='og:description']"),
    image: safeGet("meta[property='og:image']"),
    url: safeGet("meta[property='og:url']")
  };

  // The share image must actually load; 1200×630 is what Facebook/LinkedIn show large.
  let ogImg = null;
  if (/^https?:\/\//i.test(og.image)) ogImg = await probeImage(og.image);
  const ogIssues = [
    ...(!og.title ? ["og:title is missing"] : []),
    ...(!og.desc ? ["og:description is missing"] : []),
    ...(og.url && finalUrl && (() => { try { return new URL(og.url).hostname.replace(/^www\./, "") !== new URL(finalUrl).hostname.replace(/^www\./, ""); } catch { return true; } })()
      ? [`og:url points to another site (${og.url})`] : []),
  ];

  const twitter = {
    card: safeGet("meta[name='twitter:card']"),
    title: safeGet("meta[name='twitter:title']"),
    desc: safeGet("meta[name='twitter:description']")
  };

  const pixel = (() => {
    try {
      return $("script[src*='connect.facebook.net'], script:contains('fbq(')").length > 0;
    } catch {
      return false;
    }
  })();

  const find = rx => anchors.find(h => rx.test(h)) || null;

  // Social profiles declared in Schema.org (sameAs) tie the profiles to the brand for search engines.
  const sameAs = [];
  try {
    $("script[type='application/ld+json']").each((_, el) => {
      const walk = (n) => {
        if (!n || typeof n !== "object") return;
        if (Array.isArray(n)) return n.forEach(walk);
        if (n.sameAs) sameAs.push(...[].concat(n.sameAs).filter((x) => typeof x === "string"));
        Object.values(n).forEach(walk);
      };
      try { walk(JSON.parse($(el).contents().text())); } catch { /* invalid JSON-LD: ignore */ }
    });
  } catch { /* ignore */ }

  const profileHosts = (list) => new Set(list.map((x) => { try { return new URL(x).hostname.replace(/^(www|m)\./, ""); } catch { return ""; } }).filter((h) => /facebook|instagram|linkedin|youtube|twitter|x\.com|tiktok|pinterest/.test(h)));
  const onPage = profileHosts(anchors.filter((a) => /^https?:/i.test(a)));
  const inSchema = profileHosts(sameAs);
  const schemaOnly = [...inSchema].filter((h) => !onPage.has(h));
  const pageOnly = [...onPage].filter((h) => !inSchema.has(h));

  return {
    links: {
      facebook: find(/facebook\.com/i),
      instagram: find(/instagram\.com/i),
      twitter: find(/(twitter|x)\.com/i),
      linkedin: find(/linkedin\.com/i),
      youtube: find(/youtube\.com|youtu\.be/i),
      tiktok: find(/tiktok\.com/i),
      pinterest: find(/pinterest\./i)
    },
    ogImage: {
      present: !!og.image,
      url: og.image || null,
      absolute: /^https?:\/\//i.test(og.image),
      loads: ogImg ? ogImg.status === 200 && /^image\//i.test(ogImg.type) : false,
      width: ogImg?.size?.w ?? null,
      height: ogImg?.size?.h ?? null,
      small: !!(ogImg?.size && (ogImg.size.w < 600 || ogImg.size.h < 315)),
      // ok = a full URL that loads; size below 1200×630 is only a warning.
      ok: !!ogImg && ogImg.status === 200 && /^image\//i.test(ogImg.type),
      large: !!(ogImg?.size && ogImg.size.w >= 1200 && ogImg.size.h >= 630),
    },
    schemaSameAs: { present: sameAs.length > 0, links: [...new Set(sameAs)].slice(0, 10), schemaOnly, pageOnly },
    openGraph: { present: !!(og.title || og.desc || og.image), og, issues: ogIssues },
    twitterCards: { present: !!(twitter.card || twitter.title || twitter.desc), twitter },
    facebookPixel: { present: pixel }
  };
}
