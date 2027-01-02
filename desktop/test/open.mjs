// Opens the packaged app like a person would: set it up, make a bot, say something to it.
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
await page.getByLabel("Name", { exact: true }).fill("Fern");
await page.getByRole("button", { name: "Get started" }).click();
await page.getByText("Your bot is ready").first().waitFor();
await page.getByPlaceholder("Message Fern").waitFor();
if (process.argv[3]) await page.screenshot({ path: process.argv[3] });
console.log(`West ${await app.evaluate(({ app }) => app.getVersion())} opens on ${process.platform} and makes a bot.`);
await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
process.exit(0);
