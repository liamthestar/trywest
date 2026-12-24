import { LEGAL_READY, OWNER } from "@west/shared/core/owner";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { DOCS, Legal, Lost } from "./legal";
import { Page } from "./Page";

// Puts the English page into the HTML, so it shows before any script runs.
const at = (name: string) => new URL(`../dist/${name}`, import.meta.url);
const html = readFileSync(at("index.html"), "utf8");
writeFileSync(at("index.html"), html.replace("<!--page-->", () => renderToString(<Page />)));

/** A page without scripts, except the one that picks light or dark. */
const plain = (title: string, about: string, page: ReactNode) => html
  .replace("<!--page-->", () => renderToString(page))
  .replace(/<script type="module"[^>]*><\/script>/, "")
  .replace(/<link rel="modulepreload"[^>]*>/g, "")
  .replace(/<title>[^<]*/, `<title>${title} | West`)
  .replace(/(<meta (?:name="description"|property="og:description") content=")[^"]*/g, `$1${about}`)
  .replace(/(<meta property="og:title" content=")[^"]*/, `$1${title} | West`);

// The policies are plain pages without scripts. To look at them before the owner is known: LEGAL_PREVIEW=yes npm run build
const preview = process.env.LEGAL_PREVIEW === "yes", owner = LEGAL_READY ? OWNER : { name: "[your name or company]", country: "[your country]", email: "[contact email]" };
if (LEGAL_READY || preview) {
  for (const id of Object.keys(DOCS) as (keyof typeof DOCS)[]) {
    const { title, about } = DOCS[id];
    writeFileSync(at(`${id}.html`), plain(title, about, <Legal id={id} owner={owner} />));
  }
}
writeFileSync(at("404.html"), plain("Page not found", "This page doesn't exist.", <Lost />));

// Only West's own code may run on the site. The one script inside the page is named by its fingerprint, so an added one won't run.
const inside = [...html.matchAll(/<script>([^]*?)<\/script>/g)].map(match => `'sha256-${createHash("sha256").update(match[1]!).digest("base64")}'`);
const policy = [
  "default-src 'none'",
  // Cloudflare adds its visit counter, which the privacy policy names.
  `script-src 'self' ${inside.join(" ")} https://static.cloudflareinsights.com`,
  "style-src 'self' 'unsafe-inline'", "img-src 'self' data:", "font-src 'self' data:",
  "connect-src 'self' https://cloudflareinsights.com",
  "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'", "upgrade-insecure-requests",
].join("; ");
writeFileSync(at("_headers"), `/*
  Content-Security-Policy: ${policy}
  Strict-Transport-Security: max-age=63072000; includeSubDomains
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  Cross-Origin-Opener-Policy: same-origin
`);
