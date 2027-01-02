// Puts the finished home page in dist. With --preview, links to the rest of the site point at trywest.app, so the page works from anywhere.
import { execFileSync } from "node:child_process";
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "rolldown";

const here = dirname(fileURLToPath(import.meta.url)), dist = join(here, "dist");
const cli = createRequire(import.meta.url).resolve("@tailwindcss/cli/package.json");
rmSync(dist, { recursive: true, force: true });
cpSync(join(here, "public"), dist, { recursive: true });
await build({ input: join(here, "src/landing.js"), resolve: { alias: { "@west/shared": join(here, "../shared/src") } }, output: { file: join(dist, "landing.js"), format: "esm", minify: true }, logLevel: "warn" });
execFileSync(process.execPath, [join(dirname(cli), "dist/index.mjs"), "-i", join(here, "src/landing.css"), "-o", join(dist, "landing.css"), "--minify"], { stdio: "inherit" });
// A logo is written as <!--logo:name--> and comes from src/logos.
const page = readFileSync(join(here, "index.html"), "utf8").replace(/<!--logo:([\w-]+)-->/g, (_, name) => readFileSync(join(here, "src/logos", `${name}.svg`), "utf8").replace(/<title>.*?<\/title>/, "").replace(/ style="[^"]*"/, "").replace("<svg", '<svg aria-hidden="true"').trim());
writeFileSync(join(dist, "index.html"), process.argv.includes("--preview") ? page.replace(/href="\/(?!\/)/g, 'href="https://trywest.app/').replace("</title>", '</title>\n<meta name="claude:search" content="Preview of the landing page for West, a desktop app where you make a few AI bots and let them argue in one chat. A 3D keyboard with colored contour lines types into the demo, and the plans are 3D keycaps.">') : page);
