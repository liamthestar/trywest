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
console.log(`West ${await app.evaluate(({ app }) => app.getVersion())} opens on ${process.platform} and finishes a task.`);
await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
process.exit(0);
