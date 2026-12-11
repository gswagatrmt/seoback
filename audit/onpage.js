// ✅ correct for ESM
import * as cheerio from "cheerio";


/**
 * Extract keyword consistency info similar to HOTH-style report.
 * Looks only at visible text and checks keywords in title/meta/headings.
 */
function checkKeywordConsistency(html) {
  const $ = cheerio.load(html);

  // Remove non-visible or irrelevant elements
  $("script, style, noscript, svg, iframe, meta, link").remove();

  const visibleText = $("body").text().replace(/\s+/g, " ").trim().toLowerCase();

  const title = ($("title").text() || "").toLowerCase();
  const metaDescription = ($("meta[name='description']").attr("content") || "").toLowerCase();
  const headings = $("h1, h2, h3, h4, h5, h6")
    .map((_, el) => $(el).text())
    .get()
    .join(" ")
    .toLowerCase();

  // Basic stopword filter
  const stop = new Set([
    "the","and","to","of","in","a","is","for","on","by","with","it","this","that",
    "at","from","as","an","be","are","or","your","we","you","our","their"
  ]);

  // Tokenize words
  const words = visibleText
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !stop.has(w));

  // Single-word counts
  const wordCounts = {};
  for (const w of words) {
    wordCounts[w] = (wordCounts[w] || 0) + 1;
  }

  // Two-word phrase counts
  const phraseCounts = {};
  for (let i = 0; i < words.length - 1; i++) {
    const a = words[i], b = words[i + 1];
    if (!stop.has(a) && !stop.has(b)) {
      const phrase = `${a} ${b}`;
      phraseCounts[phrase] = (phraseCounts[phrase] || 0) + 1;
    }
  }

  // Top results
  const topWords = Object.entries(wordCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  const topPhrases = Object.entries(phraseCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  const keywordTable = topWords.map(([word, freq]) => ({
    keyword: word,
    inTitle: title.includes(word),
    inMeta: metaDescription.includes(word),
    inHeadings: headings.includes(word),
    frequency: freq
  }));

  const phraseTable = topPhrases.map(([phrase, freq]) => ({
    phrase,
    inTitle: title.includes(phrase),
    inMeta: metaDescription.includes(phrase),
    inHeadings: headings.includes(phrase),
    frequency: freq
  }));

  return { keywords: keywordTable, phrases: phraseTable };
}

/**
 * Main On-Page audit
 */
export async function onpage(base) {
  const { $, finalUrl, headers, html } = base;

  const title = $("title").first().text().trim();
  const metaDesc = $("meta[name='description']").attr("content")?.trim() || "";
  // Collect all H1 headings
const allH1 = $("h1")
  .map((_, el) => $(el).text().trim())
  .get()
  .filter(Boolean);

const headings = {
  h1: allH1.length,
  h2: $("h2").length,
  h3: $("h3").length,
  h4: $("h4").length,
  h5: $("h5").length,
  h6: $("h6").length,
  allH1, // store all H1s
};

  const lang = $("html").attr("lang") || "";
  const hreflang = $("link[rel='alternate'][hreflang]")
    .map((_, el) => $(el).attr("hreflang"))
    .get();

  // Visible body word count (content amount)
  const bodyText = $("body").text().replace(/\s+/g, " ").trim();
  const words = bodyText.split(" ").filter(Boolean);
  const wordCount = words.length;

  // alt="" is correct for decorative images; only a missing attribute counts.
  const altMissing = $("img").filter((_, el) => $(el).attr("alt") === undefined).length;
  const altDecorative = $("img").filter((_, el) => $(el).attr("alt") === "").length;
  // Alt text that is a file name or a generic word helps nobody.
  const altPoor = $("img").map((_, el) => ($(el).attr("alt") || "").trim()).get()
    .filter((a) => a && (/\.(jpe?g|png|webp|gif|svg|avif)$/i.test(a) || /^(img|dsc|image|photo|screenshot)[-_ ]?\d+/i.test(a) || /^(image|photo|picture|img|logo|icon|banner)$/i.test(a)));

  /* ---- Heading order: skipped levels and empty headings ---- */
  const seq = $("h1, h2, h3, h4, h5, h6").map((_, el) => ({ level: +el.tagName[1], text: $(el).text().trim() })).get();
  const skipped = [];
  for (let i = 1; i < seq.length; i++) {
    if (seq[i].level > seq[i - 1].level + 1) skipped.push(`H${seq[i - 1].level} → H${seq[i].level}`);
  }
  const emptyHeadings = seq.filter((x) => !x.text).length;

  /* ---- Main keyword placement: top phrase (or word) in title, H1 and opening text ---- */
  const kc = checkKeywordConsistency(html || $.html());
  // The page's target keyword is unknown, so take the most frequent phrase/word that the title also uses;
  // if the title uses none of them, the top phrase is reported as missing from the title.
  const candidates = [...kc.phrases.filter((p) => p.frequency >= 2).map((p) => p.phrase), ...kc.keywords.map((k) => k.keyword)];
  // Compare words only, so "Plumbing & HVAC" matches "plumbing hvac".
  const wordsOf = (t) => ` ${String(t).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
  const has = (text, kw) => wordsOf(text).includes(wordsOf(kw));
  const mainKeyword = candidates.find((c) => has(title, c)) || candidates[0] || "";
  const firstPara = $("main p, article p, body p").filter((_, el) => $(el).text().trim().split(/\s+/).length >= 8).first().text();
  const h1Text = allH1[0] || "";
  const keywordPlacement = mainKeyword ? {
    keyword: mainKeyword,
    inTitle: has(title, mainKeyword),
    inH1: has(h1Text, mainKeyword),
    inFirstParagraph: has(firstPara, mainKeyword),
  } : null;

  /* ---- Links: internal vs external, links in body copy, vague anchor text ---- */
  const host = new URL(finalUrl).hostname.replace(/^www\./, "");
  let internal = 0, external = 0, inBody = 0;
  const generic = [], empty = [];
  const GENERIC = /^(click here|here|read more|more|learn more|this|link|click|go|details|continue|this page)$/i;
  $("a[href]").each((_, el) => {
    const href = ($(el).attr("href") || "").trim();
    if (!href || /^(#|mailto:|tel:|javascript:)/i.test(href)) return;
    let url; try { url = new URL(href, finalUrl); } catch { return; }
    const isInternal = url.hostname.replace(/^www\./, "") === host;
    isInternal ? internal++ : external++;
    if (isInternal && !$(el).closest("nav, header, footer, aside, [role='navigation'], .menu, .elementor-nav-menu").length) inBody++;
    const label = ($(el).text() || "").replace(/\s+/g, " ").trim() || $(el).attr("aria-label") || $(el).attr("title") || $(el).find("img[alt]").attr("alt") || "";
    if (!label.trim()) empty.push(url.toString());
    else if (GENERIC.test(label.trim())) generic.push(label.trim());
  });
  const links = { internal, external, inBody, generic: generic.length, genericExamples: [...new Set(generic)].slice(0, 5), empty: empty.length };

  /* ---- Trust signals visible on the page ---- */
  const linkTexts = $("a").map((_, el) => `${$(el).text()} ${$(el).attr("href") || ""}`.toLowerCase()).get().join(" | ");
  const pageText = $("body").text().toLowerCase();
  const trust = {
    phone: $("a[href^='tel:']").length > 0 || /\(?\b\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b/.test(pageText),
    email: $("a[href^='mailto:']").length > 0,
    address: /\b\d{1,5}\s+\w+(\s\w+)*\s(st|street|ave|avenue|rd|road|blvd|boulevard|dr|drive|ln|lane|way|ct|court|suite)\b/i.test(pageText) || $("[itemprop='address'], address").length > 0,
    about: /about/.test(linkTexts),
    contact: /contact/.test(linkTexts),
    privacy: /privacy/.test(linkTexts),
  };

  // Robots/noindex
  const metaRobots = $("meta[name='robots']").attr("content")?.toLowerCase() || "";
  const headerRobots = (headers["x-robots-tag"] || "").toLowerCase();
  const noindexMeta = /noindex/i.test(metaRobots);
  const noindexHeader = /noindex/i.test(headerRobots);

  const serpPreview = { title, url: finalUrl, description: metaDesc };

  // === Keyword Consistency ===
  const keywordConsistency = kc;

  return {
    title: {
      value: title,
      length: title.length,
      ok: title.length >= 40 && title.length <= 60
    },
    metaDescription: {
      sameAsTitle: !!metaDesc && metaDesc.toLowerCase() === title.toLowerCase(),
      value: metaDesc,
      length: metaDesc.length,
      ok: metaDesc.length >= 130 && metaDesc.length <= 160
    },
    headingUsage: {
      h1Present: allH1.length > 0, h1Values: allH1, levels: headings,
      h1SameAsTitle: !!allH1[0] && allH1[0].toLowerCase() === title.toLowerCase(),
    },
    keywordConsistency, // <-- full keyword/phrase analysis
    contentAmount: { wordCount, thin: wordCount < 500 },
    altAttributes: { missing: altMissing, total: $("img").length, decorative: altDecorative, poor: altPoor.length, poorExamples: altPoor.slice(0, 3) },
    lang: { value: lang, present: !!lang, valid: /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/i.test(lang) },
    hreflang: { values: hreflang, present: hreflang.length > 0, xDefault: hreflang.includes("x-default") },
    headingOrder: { skipped: [...new Set(skipped)].slice(0, 5), empty: emptyHeadings },
    keywordPlacement,
    links,
    trust: { ...trust, count: Object.values(trust).filter(Boolean).length },
    serpPreview,
    noindex: { meta: noindexMeta, header: noindexHeader, blocked: noindexMeta || noindexHeader }
  };
}
