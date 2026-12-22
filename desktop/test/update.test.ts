import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UpdateState } from "../src/bridge";
import { canOpen } from "../src/main/store";
import { isNewer, readRelease, Updater } from "../src/main/update";

const RELEASES = "https://github.com/liamthestar/trywest/releases/download/";
const asset = (more = {}) => ({ name: "West-windows.exe", state: "uploaded", size: 10, digest: `sha256:${"a".repeat(64)}`, browser_download_url: `${RELEASES}v1.2.3/West-windows.exe`, ...more });

describe("which version is newer", () => {
  it("compares numbers, not letters", () => {
    expect(isNewer("0.10.0", "0.9.9")).toBe(true);
    expect(isNewer("1.0.0", "0.9.9")).toBe(true);
    expect(isNewer("0.3.0", "0.3.0")).toBe(false);
    expect(isNewer("0.2.9", "0.3.0")).toBe(false);
  });
});

describe("reading a release", () => {
  it("finds the file for this computer", () => expect(readRelease({ tag_name: "v1.2.3", assets: [asset()] }, "win32")).toMatchObject({ version: "1.2.3", sha256: "a".repeat(64) }));
  it("waits while the file isn't there, isn't finished or can't be checked", () => {
    for (const assets of [[], [asset({ state: "starter" })], [asset({ digest: null })], [asset({ size: 9e9 })], [asset({ name: "West-mac.zip" })]]) expect(readRelease({ tag_name: "v1.2.3", assets }, "win32")).toBeNull();
    for (const answer of [null, {}, { tag_name: "v1.2.3" }, { tag_name: "latest", assets: [asset()] }, { tag_name: "v1.2.3/../x", assets: [asset()] }]) expect(readRelease(answer, "win32")).toBeNull();
    expect(readRelease({ tag_name: "v1.2.3", assets: [asset()] }, "linux")).toBeNull();
  });
  it("only takes files from West's own releases", () => {
    for (const url of ["https://evil.example/West-windows.exe", "http://github.com/liamthestar/trywest/releases/download/x", "https://github.com/other/trywest/releases/download/x"]) expect(readRelease({ tag_name: "v1.2.3", assets: [asset({ browser_download_url: url })] }, "win32")).toBeNull();
  });
});

// On this computer the "installer" is a small script, started the same way as the real one.
describe.skipIf(process.platform === "win32")("updating", () => {
  let server: Server, url: string, folder: string, body: string, digest: string, tag: string, broken: boolean, downloads: number, states: UpdateState["status"][];
  const make = (version = "0.3.0") => new Updater({ version, platform: "win32", folder: join(folder, "updates"), source: `${url}/latest`, files: `${url}/`, program: "/x/West.exe", onChange: state => states.push(state.status) });
  beforeEach(async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    folder = mkdtempSync(join(tmpdir(), "west-update-")); states = []; downloads = 0; broken = false; tag = "v0.4.0";
    body = `#!/bin/sh\necho "$@" > ${join(folder, "ran")}\n`; digest = createHash("sha256").update(body).digest("hex");
    server = createServer((request, response) => {
      if (broken) { response.writeHead(503); response.end(); return; }
      if (request.url === "/latest") { response.end(JSON.stringify({ tag_name: tag, assets: [asset({ size: body.length, digest: `sha256:${digest}`, browser_download_url: `${url}/file` })] })); return; }
      downloads++; response.end(body);
    });
    await new Promise<void>(done => server.listen(0, "127.0.0.1", done));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterEach(() => { server.close(); vi.restoreAllMocks(); });

  it("downloads, keeps it over a restart, and starts the installer", async () => {
    expect(await make().check()).toEqual({ version: "0.3.0", status: "ready", next: "0.4.0" });
    expect(states).toEqual(["loading", "ready"]);
    const later = make();
    await later.restore();
    expect(later.state).toMatchObject({ status: "ready", next: "0.4.0" });
    expect(later.tried).toBe(false);
    expect(await later.install()).toBe(true);
    await vi.waitFor(() => expect(readFileSync(join(folder, "ran"), "utf8")).toBe("--updated /S --force-run\n"));
    expect(later.tried).toBe(true);
  });
  it("doesn't download the same version twice", async () => { const updater = make(); await updater.check(); await updater.check(); expect(downloads).toBe(1); });
  it("leaves the newest version alone", async () => { tag = "v0.3.0"; expect((await make().check()).status).toBe("none"); tag = "v0.1.0"; expect((await make().check()).status).toBe("none"); expect(downloads).toBe(0); });
  it("refuses a file that doesn't match its fingerprint", async () => {
    digest = "0".repeat(64);
    const updater = make();
    expect((await updater.check()).status).toBe("failed");
    expect(await updater.install()).toBe(false);
    expect(existsSync(join(folder, "updates/West-windows.exe"))).toBe(false);
  });
  it("refuses a file that was changed after the download", async () => {
    const updater = make();
    await updater.check();
    writeFileSync(join(folder, "updates/West-windows.exe"), "something else");
    expect(await updater.install()).toBe(false);
    expect(updater.state.status).toBe("manual");
    const later = make(); await later.restore();
    expect(later.state.status).toBe("none");
  });
  it("keeps a waiting version when GitHub can't be reached", async () => { const updater = make(); await updater.check(); broken = true; expect((await updater.check()).status).toBe("ready"); });
  it("says when it couldn't look", async () => { broken = true; expect((await make().check()).status).toBe("failed"); });
  it("clears the download once the new version runs", async () => { await make().check(); await make("0.4.0").restore(); expect(existsSync(join(folder, "updates"))).toBe(false); });
});

describe("a locked file", () => {
  const at = (text: string) => { const path = join(mkdtempSync(join(tmpdir(), "west-")), "west.json"); writeFileSync(path, text); return path; };
  const seal = { close: (text: string) => text, open: (text: string) => { if (text === "bad") throw new Error("no key"); return text; } };
  it("is only a problem when its key is missing", () => {
    expect(canOpen("/nowhere/west.json", null)).toBe(true);
    expect(canOpen(at("{}"), null)).toBe(true);
    expect(canOpen(at("west1:{}"), seal)).toBe(true);
    expect(canOpen(at("west1:{}"), null)).toBe(false);
    expect(canOpen(at("west1:bad"), seal)).toBe(false);
  });
});
