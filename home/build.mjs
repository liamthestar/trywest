// Puts the finished home page in dist. With --preview, links to the rest of the site point at trywest.app, so the page works from anywhere.
import { execFileSync } from "node:child_process";
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), dist = join(here, "dist");
const cli = createRequire(import.meta.url).resolve("@tailwindcss/cli/package.json");
rmSync(dist, { recursive: true, force: true });
cpSync(join(here, "public"), dist, { recursive: true });
writeFileSync(join(dist, "landing.js"), ["relief.js", "landing.js"].map(name => readFileSync(join(here, "src", name), "utf8")).join("\n"));
execFileSync(process.execPath, [join(dirname(cli), "dist/index.mjs"), "-i", join(here, "src/landing.css"), "-o", join(dist, "landing.css"), "--minify"], { stdio: "inherit" });
const page = readFileSync(join(here, "index.html"), "utf8");
writeFileSync(join(dist, "index.html"), process.argv.includes("--preview") ? page.replace(/href="\/(?!\/)/g, 'href="https://trywest.app/').replace("</title>", '</title>\n<meta name="claude:search" content="Preview of the landing page for West, a service that watches web pages and gives several AIs one shared memory. Has a clickable demo, memory cards, pricing with a monthly and yearly switch, and questions. Warm stone background, serif headlines and orange clay pictures.">') : page);
