import { describe, expect, it } from "vitest";
import worker from "../worker/index";

const env = {
  ASSETS: { fetch: async (request: Request) => new Response("home", { status: request.url.includes("missing") ? 404 : 200 }) },
  SITE: { fetch: async (request: Request) => new Response(`site ${request.method} ${new URL(request.url).pathname}`) },
};
const get = async (path: string, init?: RequestInit) => worker.fetch(new Request(new URL(path, "https://trywest.app"), init), env);

describe("the home page's Worker", () => {
  it("serves the home page and its files, with the site's rules", async () => {
    for (const path of ["/", "/?ref=x", "/landing.css", "/landing.js", "/fonts/inter.woff2"]) {
      const answer = await get(path);
      expect(await answer.text()).toBe("home");
      expect(answer.headers.get("content-security-policy")).toContain("default-src 'none'");
    }
  });
  it("leaves everything else to west-site", async () => {
    for (const path of ["/app", "/setup", "/style.css", "/art/dawn.webp", "/index.html", "/fonts/missing.woff2"]) expect(await (await get(path)).text()).toBe(`site GET ${path}`);
    expect(await (await get("/w/list", { method: "POST", body: "{}" })).text()).toBe("site POST /w/list");
  });
  it("sends http to https", async () => {
    const answer = await get("http://trywest.app/?ref=x");
    expect([answer.status, answer.headers.get("location")]).toEqual([301, "https://trywest.app/?ref=x"]);
  });
});
