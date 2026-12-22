// Writes the licenses of the open source software inside a build. Usage: node licenses.mjs <file> <package>...
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const [out, ...start] = process.argv.slice(2), found = new Map();
const folderOf = (name, from) => { for (let at = from; ; at = dirname(at)) { const folder = join(at, "node_modules", name); if (existsSync(join(folder, "package.json"))) return folder; if (at === dirname(at)) return null; } };
const add = (name, from) => {
  const folder = folderOf(name, from);
  if (!folder || found.has(folder)) return;
  const info = JSON.parse(readFileSync(join(folder, "package.json"), "utf8"));
  const files = readdirSync(folder).filter(file => /^(licen[cs]e|copying|notice)/i.test(file));
  if (!info.license && !files.length) throw new Error(`${name} has no license`);
  found.set(folder, `${info.name} ${info.version}\nLicense: ${info.license ?? "see below"}\nSource: https://www.npmjs.com/package/${info.name}/v/${info.version}\n\n${files.map(file => readFileSync(join(folder, file), "utf8").trim()).join("\n\n")}`);
  for (const next of Object.keys(info.dependencies ?? {})) add(next, folder);
};
for (const name of start) add(name, process.cwd());
const uilib = readFileSync(join(import.meta.dirname, "shared/src/ui/uilib/LICENSE"), "utf8").trim();
writeFileSync(out, ["West contains this open source software.", `UI Library (https://uilibrary.dev)\n\n${uilib}`, ...[...found.values()].sort()].join(`\n\n${"-".repeat(72)}\n\n`) + "\n");
console.log(`${found.size + 1} licenses in ${out}`);
