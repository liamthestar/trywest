// Lets an old West update itself to the one that was just built, on a real Mac or Windows computer.
// node desktop/test/update.mjs <old program> <new zip or exe> <new version> [picture]
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { basename, resolve } from "node:path";
import { _electron } from "playwright";

const [program, file, version, picture] = process.argv.slice(2);
const mac = process.platform === "darwin", app = resolve(program, "../../..");
const server = createServer((request, response) => {
  if (request.url !== "/latest") { createReadStream(file).pipe(response); return; }
  response.end(JSON.stringify({ tag_name: `v${version}`, assets: [{ name: basename(file), state: "uploaded", size: statSync(file).size, digest: `sha256:${createHash("sha256").update(readFileSync(file)).digest("hex")}`, browser_download_url: `${url}/file` }] }));
});
await new Promise(done => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}`;
const powershell = command => execFileSync("powershell", ["-NoProfile", "-Command", command], { encoding: "utf8" }).trim();
const installed = () => { try { return mac ? execFileSync("plutil", ["-extract", "CFBundleShortVersionString", "raw", `${app}/Contents/Info.plist`], { encoding: "utf8" }).trim() : powershell(`(Get-Item '${program}').VersionInfo.ProductVersion`); } catch { return "missing"; } };
const running = () => mac ? spawnSync("pgrep", ["-f", `${app}/Contents/MacOS/West`]).status === 0 : powershell("@(Get-Process West -ErrorAction SilentlyContinue).Count") !== "0";
const until = async (what, check, seconds) => { for (let i = 0; i < seconds; i++) { if (check()) return; await new Promise(done => setTimeout(done, 1000)); } throw new Error(`${what} didn't happen. Installed: ${installed()}, running: ${running()}`); };

console.log(`Before: ${installed()}`);
const west = await _electron.launch({ executablePath: program, env: { ...process.env, WEST_UPDATE_URL: url }, locale: "en-US", timeout: 60_000 });
west.process().stderr.on("data", data => { if (String(data).includes("[west]")) console.log(String(data).trim()); });
const page = await west.firstWindow();
page.setDefaultTimeout(30_000);
await page.getByRole("button", { name: "Next" }).click();
await page.getByLabel("Your name").fill("Sam");
await page.getByRole("button", { name: "Next" }).click();
await page.getByRole("button", { name: "Let's go" }).click();
await page.getByLabel("Name", { exact: true }).fill("Still here");
await page.getByRole("button", { name: "Get started" }).click();
await page.getByRole("button", { name: "Sam", exact: true }).click();
await page.getByRole("button", { name: "Settings", exact: true }).click();
await page.getByRole("button", { name: "Check for updates" }).click().catch(() => {});
await page.getByRole("button", { name: "Restart to update" }).first().waitFor({ timeout: 90_000 });
const closed = new Promise(done => west.process().once("exit", done));
await page.getByRole("button", { name: "Restart to update" }).first().click();
await Promise.race([closed, new Promise((_, fail) => setTimeout(() => fail(new Error("West didn't close")), 60_000))]);
try {
  await until("The new version", () => installed().startsWith(version), 90);
  await until("Opening again", running, 60);
  await new Promise(done => setTimeout(done, 8000));
  if (!running()) throw new Error("The new version closed again");
  console.log(`After: ${installed()}, open again.`);
} finally {
  if (picture && mac) spawnSync("screencapture", ["-x", picture]);
  if (picture && !mac) powershell(`Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object System.Drawing.Bitmap $b.Width,$b.Height; [System.Drawing.Graphics]::FromImage($i).CopyFromScreen(0,0,0,0,$i.Size); $i.Save('${resolve(picture)}')`);
  if (mac) spawnSync("pkill", ["-f", `${app}/Contents/MacOS/West`]); else powershell("Stop-Process -Name West -Force -ErrorAction SilentlyContinue");
}
await until("Closing", () => !running(), 20);
const again = await _electron.launch({ executablePath: program, locale: "en-US", timeout: 60_000 });
const next = await again.firstWindow();
await next.getByText("Still here").first().waitFor({ timeout: 30_000 });
console.log(`The bot is still there in ${await again.evaluate(({ app }) => app.getVersion())}.`);
await again.evaluate(({ app }) => app.exit(0)).catch(() => {});
process.exit(0);
