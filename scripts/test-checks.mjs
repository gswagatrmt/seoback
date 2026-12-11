// Self-check for the deeper Technical rules and the image-size reader. Run: node scripts/test-checks.mjs
import http from "node:http";
import assert from "node:assert/strict";
import * as cheerio from "cheerio";
import { tech } from "../audit/tech.js";
import { imageSize } from "../audit/deepChecks.js";

// imageSize: hand-built PNG and GIF headers
const png = Buffer.alloc(24); png.write("\x89PNG", 0, "latin1"); png.writeUInt32BE(1200, 16); png.writeUInt32BE(630, 20);
assert.deepEqual(imageSize(png), { w: 1200, h: 630 });
const gif = Buffer.alloc(24); gif.write("GIF89a", 0); gif.writeUInt16LE(64, 6); gif.writeUInt16LE(32, 8);
assert.deepEqual(imageSize(gif), { w: 64, h: 32 });

let base;
const page = () => `<html><head><link rel="canonical" href="${base}/other"><link rel="canonical" href="${base}/other">
<meta name="viewport" content="width=device-width, user-scalable=no"><meta name="robots" content="nofollow"></head>
<body><a href="/old">Old</a><a href="/gone">Gone</a></body></html>`;
const routes = {
  "/": () => [200, page()],
  "/robots.txt": () => [200, "User-agent: googlebot\nUser-agent: *\nDisallow: /\nDisallow: /wp-content/\n"],
  "/sitemap.xml": () => [200, `<sitemapindex><sitemap><loc>${base}/s1.xml</loc></sitemap></sitemapindex>`],
  "/s1.xml": () => [200, `<urlset><url><loc>${base}/old</loc></url><url><loc>${base}/gone</loc></url></urlset>`],
  "/old": () => [301, "", { location: "/new" }],
  "/new": () => [200, "ok"],
  "/other": () => [200, "ok"],
};
const server = http.createServer((req, res) => {
  const r = routes[req.url];
  if (!r) { res.writeHead(404); return res.end(); }
  const [status, body, headers = {}] = r();
  res.writeHead(status, { "content-type": req.url.endsWith(".xml") ? "application/xml" : "text/html", ...headers });
  res.end(body);
}).listen(0);
base = `http://127.0.0.1:${server.address().port}`;

try {
  const html = page();
  const t = await tech({ $: cheerio.load(html), html, headers: {}, finalUrl: `${base}/`, resources: [] });
  assert.equal(t.robots.blocksAll, true, "Disallow: / for * (group shared with googlebot)");
  assert.deepEqual(t.robots.blockedResources, ["/wp-content/"]);
  assert.equal(t.sitemap.childSitemaps, 1);
  assert.equal(t.sitemap.urlCount, 2, "URLs counted across the index, not the child sitemaps");
  assert.equal(t.sitemap.listsThisPage, false);
  assert.equal(t.sitemap.badUrls.length, 2, "redirect + 404 in the sample");
  assert.equal(t.canonical.selfReferencing, false);
  assert.ok(t.canonical.issues.some((i) => /2 canonical tags/.test(i)));
  assert.equal(t.viewport.blocksZoom, true);
  assert.equal(t.noindex.nofollow, true);
  assert.equal(t.brokenLinks.brokenCount, 1);
  assert.equal(t.brokenLinks.redirectedInternalCount, 1);
  assert.equal(t.httpsRedirect.ok, false, "plain http site");
  console.log("checks self-test: all rules fire ✓");
} finally {
  server.close();
}
