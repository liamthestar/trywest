import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { ToolSites } from "../src/main/connect/tools";

/** A company's server with its own sign-in, built from the official kit. */
const asked: string[] = [];
let challenge = "", origin = "", live = "token-1";
const http = createServer((request, response) => {
  const url = new URL(request.url!, origin);
  const json = (status: number, value: unknown, headers = {}) => { response.writeHead(status, { "content-type": "application/json", ...headers }); response.end(JSON.stringify(value)); };
  let body = "";
  request.on("data", chunk => { body += chunk; });
  request.on("end", async () => {
    if (url.pathname.startsWith("/.well-known/oauth-protected-resource")) return json(200, { resource: `${origin}/mcp`, authorization_servers: [origin] });
    if (url.pathname.startsWith("/.well-known/oauth-authorization-server")) return json(200, { issuer: origin, authorization_endpoint: `${origin}/authorize`, token_endpoint: `${origin}/token`, registration_endpoint: `${origin}/register`, response_types_supported: ["code"], code_challenge_methods_supported: ["S256"], token_endpoint_auth_methods_supported: ["none"] });
    if (url.pathname === "/register") return json(201, { ...JSON.parse(body), client_id: "west-client" });
    if (url.pathname === "/token") {
      const sent = new URLSearchParams(body);
      if (sent.get("grant_type") === "refresh_token") return sent.get("refresh_token") === "refresh" ? json(200, { access_token: live, token_type: "Bearer", refresh_token: "refresh" }) : json(400, { error: "invalid_grant" });
      const right = createHash("sha256").update(sent.get("code_verifier") ?? "").digest("base64url") === challenge && sent.get("code") === "yes";
      return right ? json(200, { access_token: live, token_type: "Bearer", refresh_token: "refresh" }) : json(400, { error: "invalid_grant" });
    }
    if (request.headers.authorization !== `Bearer ${live}`) return json(401, { error: "invalid_token" }, { "www-authenticate": `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource"` });
    const server = new Server({ name: "notes", version: "1" }, { capabilities: { tools: {} } });
    server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [
      { name: "notion-search", description: "Finds pages", inputSchema: { type: "object" as const, properties: { query: { type: "string" } }, required: ["query"] } },
      { name: "notion-delete-page", description: "Deletes", inputSchema: { type: "object" as const } },
    ] }));
    server.setRequestHandler(CallToolRequestSchema, async ({ params }) => { asked.push(params.name); return { content: [{ type: "text" as const, text: `Found: ${String(params.arguments?.query)}` }] }; });
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    await server.connect(transport as never);
    await transport.handleRequest(request, response, body ? JSON.parse(body) : undefined);
  });
});
beforeAll(async () => { await new Promise<void>(done => http.listen(0, "127.0.0.1", done)); origin = `http://127.0.0.1:${(http.address() as AddressInfo).port}`; });
afterAll(() => { http.closeAllConnections(); http.close(); });

it("signs in on the company's page, reads, and can't delete", async () => {
  const kept = new Map<string, string>(), secrets = { get: (name: string) => kept.get(name) ?? null, set: (name: string, value: string | null) => { if (value) kept.set(name, value); else kept.delete(name); } };
  // Stands in for the person's browser: they click Allow, and the company sends them back.
  const open = vi.fn((address: string) => {
    const { searchParams: q } = new URL(address);
    challenge = q.get("code_challenge")!;
    const back = new URL(q.get("redirect_uri")!);
    // Someone else's answer comes first and must be ignored.
    void fetch(`${back.href}?code=evil&state=wrong`).then(() => fetch(`${back.href}?code=yes&state=${q.get("state")}`));
  });
  const place = { notion: { name: "Notion", url: `${origin}/mcp` }, linear: { name: "Linear", url: `${origin}/mcp` } };
  const sites = new ToolSites(secrets as never, open, place);
  await sites.connect("notion");
  expect(open).toHaveBeenCalledOnce();
  expect(sites.connected("notion")).toBe(true);
  expect((await sites.tools("notion")).map(tool => tool.name)).toEqual(["notion-search"]);
  expect(await sites.use("notion", "notion-search", { query: "launch" })).toBe("Found: launch");
  await expect(sites.use("notion", "notion-delete-page", {})).rejects.toThrow();
  expect(asked).toEqual(["notion-search"]);

  // Next morning the sign-in has run out: West renews it without opening a page.
  live = "token-2";
  const later = new ToolSites(secrets as never, open, place);
  expect(await later.use("notion", "notion-search", { query: "again" })).toBe("Found: again");
  expect(open).toHaveBeenCalledOnce();

  await later.disconnect("notion");
  expect(kept.size).toBe(0);
});
