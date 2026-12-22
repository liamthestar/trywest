// Opens the packaged app like a person would: set it up, add a task, finish it.
// Needs Playwright: node desktop/test/open.mjs <path to the app>
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron } from "playwright";

const app = await _electron.launch({ executablePath: process.argv[2], args: [`--user-data-dir=${mkdtempSync(join(tmpdir(), "west-"))}`, ...(process.platform === "linux" ? ["--no-sandbox"] : [])], locale: "en-US" });
const page = await app.firstWindow();
page.setDefaultTimeout(20_000);
await page.getByText("Where are we?").waitFor();
await page.getByRole("button", { name: "Next" }).click();
await page.getByLabel("Your name").fill("Sam");
await page.getByRole("button", { name: "Next" }).click();
await page.getByRole("button", { name: "Let's go" }).click();
await page.getByPlaceholder("Add a task").fill("Open West");
await page.getByPlaceholder("Add a task").press("Enter");
await page.getByRole("checkbox", { name: "Finish: Open West" }).click();
await page.getByText("10 points", { exact: true }).waitFor();
if (process.argv[3]) await page.screenshot({ path: process.argv[3] });
// The sidekick reads words off pictures with files that sit beside the app. Without them his marks land in the wrong place, and nothing else would say so.
const read = await app.evaluate(async ({ app }, picture) => {
  const { createRequire } = process.getBuiltinModule("module"), { dirname, join } = process.getBuiltinModule("path");
  const { resolve } = createRequire(join(app.getAppPath(), "out/main/index.js")), beside = path => path.replace(/app\.asar(?=[\\/])/, "app.asar.unpacked");
  const reader = createRequire(join(app.getAppPath(), "out/main/index.js"))("tesseract.js");
  const worker = await reader.createWorker("eng", 1, { workerPath: beside(join(dirname(resolve("tesseract.js/package.json")), "src/worker-script/node/index.js")), langPath: beside(join(dirname(resolve("@tesseract.js-data/eng/package.json")), "4.0.0_best_int")), cacheMethod: "none" });
  const { data } = await worker.recognize(Buffer.from(picture, "base64"));
  await worker.terminate();
  return data.text;
}, (await page.screenshot()).toString("base64"));
if (!read.includes("Settings")) throw new Error(`The reader saw: ${read}`);
console.log(`West ${await app.evaluate(({ app }) => app.getVersion())} opens on ${process.platform} and finishes a task.`);
await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
process.exit(0);
