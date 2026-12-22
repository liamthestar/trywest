import { LEGAL_READY, OWNER } from "@west/shared/core/owner";
import { readFileSync, writeFileSync } from "node:fs";
import { renderToString } from "react-dom/server";
import { DOCS, Legal } from "./legal";
import { Page } from "./Page";

// Puts the English page into the HTML, so it shows before any script runs.
const at = (name: string) => new URL(`../dist/${name}`, import.meta.url);
const html = readFileSync(at("index.html"), "utf8");
writeFileSync(at("index.html"), html.replace("<!--page-->", () => renderToString(<Page />)));

// The policies are plain pages without scripts. To look at them before the owner is known: LEGAL_PREVIEW=yes npm run build
const preview = process.env.LEGAL_PREVIEW === "yes", owner = LEGAL_READY ? OWNER : { name: "[your name or company]", country: "[your country]", email: "[contact email]" };
if (LEGAL_READY || preview) {
  for (const id of Object.keys(DOCS) as (keyof typeof DOCS)[]) {
    const { title, about } = DOCS[id];
    writeFileSync(at(`${id}.html`), html
      .replace("<!--page-->", () => renderToString(<Legal id={id} owner={owner} />))
      .replace(/<script type="module"[^>]*><\/script>/, "")
      .replace(/<link rel="modulepreload"[^>]*>/g, "")
      .replace(/<title>[^<]*/, `<title>${title} | West`)
      .replace(/(<meta (?:name="description"|property="og:description") content=")[^"]*/g, `$1${about}`)
      .replace(/(<meta property="og:title" content=")[^"]*/, `$1${title} | West`));
  }
}
