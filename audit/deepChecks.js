// Network helpers for the deeper checks (redirects, certificate, images, caching).
// Every helper catches its own errors and returns null/"unknown" so one slow site never fails the audit.
import got from "got";
import tls from "node:tls";

const UA = "Mozilla/5.0 (compatible; RankMeTopBot/1.0; +https://rankmetop.net)";
const opts = (extra = {}) => ({
  timeout: { request: 8000 },
  throwHttpErrors: false,
  followRedirect: false,
  https: { rejectUnauthorized: false },
  headers: { "user-agent": UA },
  ...extra,
});

// Follows redirects by hand so every hop and its status code is visible.
export async function redirectChain(startUrl, maxHops = 6) {
  const chain = [];
  let url = startUrl;
  try {
    for (let i = 0; i <= maxHops; i++) {
      const res = await got.head(url, opts());
      chain.push({ url, status: res.statusCode });
      const loc = res.headers.location;
      if (res.statusCode < 300 || res.statusCode >= 400 || !loc) break;
      const next = new URL(loc, url).toString();
      if (chain.some((c) => c.url === next)) { chain.push({ url: next, status: "loop" }); break; }
      url = next;
    }
  } catch {
    chain.push({ url, status: 0 });
  }
  return chain;
}

// Certificate expiry and hostname match, straight from the TLS handshake.
export function certInfo(host) {
  return new Promise((resolve) => {
    const sock = tls.connect({ host, port: 443, servername: host, rejectUnauthorized: false, timeout: 8000 }, () => {
      const c = sock.getPeerCertificate();
      sock.end();
      if (!c?.valid_to) return resolve(null);
      const daysLeft = Math.floor((new Date(c.valid_to) - Date.now()) / 86400000);
      const nameOk = !tls.checkServerIdentity(host, c);
      resolve({ daysLeft, validTo: c.valid_to, nameOk, issuer: c.issuer?.O || c.issuer?.CN || "" });
    });
    sock.on("error", () => resolve(null));
    sock.on("timeout", () => { sock.destroy(); resolve(null); });
  });
}

// Status of a URL after redirects (HEAD, GET fallback). 0 = unreachable.
export async function finalStatus(url) {
  try {
    let res = await got.head(url, opts({ followRedirect: true }));
    if (res.statusCode >= 400) res = await got.get(url, opts({ followRedirect: true }));
    return { status: res.statusCode, redirected: (res.redirectUrls?.length || 0) > 0, headers: res.headers };
  } catch {
    return { status: 0, redirected: false, headers: {} };
  }
}

// Width/height from the first bytes of a PNG, GIF, JPEG or WebP file (no image library needed).
export function imageSize(buf) {
  if (!buf || buf.length < 24) return null;
  if (buf.toString("ascii", 1, 4) === "PNG") return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  if (buf.toString("ascii", 0, 3) === "GIF") return { w: buf.readUInt16LE(6), h: buf.readUInt16LE(8) };
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
    const kind = buf.toString("ascii", 12, 16);
    if (kind === "VP8X") return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
    if (kind === "VP8 ") return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
    if (kind === "VP8L") { const b = buf.readUInt32LE(21); return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 }; }
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      // SOF0–SOF15 except DHT(C4), JPG(C8), DAC(CC) carry the frame size.
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) };
      }
      i += 2 + buf.readUInt16BE(i + 2);
    }
  }
  return null;
}

// Downloads an image (max ~2 MB) and returns its status, byte size, type and dimensions.
export async function probeImage(url) {
  try {
    const res = await got.get(url, opts({ followRedirect: true, responseType: "buffer", timeout: { request: 10000 } }));
    const body = res.body || Buffer.alloc(0);
    return {
      status: res.statusCode,
      bytes: Number(res.headers["content-length"]) || body.length,
      type: res.headers["content-type"] || "",
      cacheControl: res.headers["cache-control"] || "",
      size: imageSize(body),
    };
  } catch {
    return { status: 0, bytes: 0, type: "", cacheControl: "", size: null };
  }
}

// max-age in seconds from a Cache-Control header (null = no max-age).
export const maxAge = (cc = "") => {
  const m = /max-age=(\d+)/i.exec(cc);
  return m ? Number(m[1]) : null;
};
