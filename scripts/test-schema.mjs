// Self-check for the schema rules in audit/tech.js: serves a page with known schema problems and asserts each is reported.
// Run: node scripts/test-schema.mjs
import http from "node:http";
import assert from "node:assert/strict";
import * as cheerio from "cheerio";
import { tech } from "../audit/tech.js";

const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
const page = `<html><head>
${ld({ "@context": "https://schema.org", "@type": "Plumber", name: "Acme Plumbing", logo: "/l.png", url: "https://other-site.com/",
  telephone: "+1 555-123-9999", address: { "@type": "PostalAddress", streetAddress: "42 Hidden Lane" }, sameAs: ["https://facebook.com/acme"] })}
${ld({ "@context": "https://schema.org", "@type": "Product", name: "Pipe" })}
${ld({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: [{ "@type": "Question", name: "Q?" }] })}
${ld({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [] })}
<script type="application/ld+json">{ broken json </script>
</head><body><h1>Acme</h1><p>Call us at 555-000-1111. Visit 1 Main Street.</p></body></html>`;

const server = http.createServer((req, res) => {
  if (req.url === "/") { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return res.end(page); }
  res.writeHead(404); res.end();
}).listen(0);
const url = `http://127.0.0.1:${server.address().port}/`;

try {
  const r = await tech({ $: cheerio.load(page), html: page, headers: {}, finalUrl: url, resources: [] });
  const issues = r.schemaOrg.issues.join(" | ");
  console.log(issues);
  for (const expect of [
    /invalid JSON/, /missing: openingHours/, /url points to other-site\.com/,
    /Phone number in the schema is not shown/, /Street address in the schema is not shown/,
    /Product needs/, /FAQPage has questions without/, /BreadcrumbList has no items/,
  ]) assert.match(issues, expect);
  assert.equal(r.schemaOrg.optimized, false);
  console.log("schema self-check: all 8 rules fire ✓");
} finally {
  server.close();
}
