import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { OAuthClientInformationMixed, OAuthTokens } from "@modelcontextprotocol/sdk/shared/auth.js";
import { randomBytes } from "node:crypto";
import { WestError } from "../problem";
import type { Secrets } from "../secrets";
import { signInCode } from "./loopback";

export type ToolSite = "notion" | "linear";
export const SITES: Record<ToolSite, { name: string; url: string }> = {
  notion: { name: "Notion", url: "https://mcp.notion.com/mcp" },
  linear: { name: "Linear", url: "https://mcp.linear.app/mcp" },
};
export interface Tool { name: string; about: string; input: string }
/** Sign-in needs the same address every time, because the company remembers it. */
const PORT = 47_823;

/** Looks, never touches: a tool has to say it only reads, or be named like one that does and not say otherwise. */
export const onlyReads = (tool: { name: string; annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean } }) =>
  tool.annotations?.readOnlyHint ?? (!tool.annotations?.destructiveHint && /^(?:[a-z]+[-_])?(search|fetch|get|list|query)(?:[-_]|$)/i.test(tool.name));

interface Kept { client?: OAuthClientInformationMixed; tokens?: OAuthTokens }

/** Notion and Linear through each company's own server for assistants. The person signs in on the company's page. */
export class ToolSites {
  #open = new Map<ToolSite, Client>();
  #tools = new Map<ToolSite, Tool[]>();

  constructor(private secrets: Secrets, private openPage: (url: string) => void, private sites = SITES) {}

  #kept(site: ToolSite): Kept { try { return JSON.parse(this.secrets.get(`site-${site}`) ?? "{}") as Kept; } catch { return {}; } }
  #keep(site: ToolSite, next: Kept): void { this.secrets.set(`site-${site}`, JSON.stringify({ ...this.#kept(site), ...next })); }
  connected(site: ToolSite): boolean { return Boolean(this.#kept(site).tokens); }

  #provider(site: ToolSite, signIn?: { state: string; redirect: string }): OAuthClientProvider {
    let verifier = "";
    return {
      redirectUrl: signIn?.redirect ?? `http://127.0.0.1:${PORT}`,
      clientMetadata: { client_name: "West", client_uri: "https://trywest.app", redirect_uris: [`http://127.0.0.1:${PORT}`], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" },
      state: () => signIn?.state ?? "",
      clientInformation: () => this.#kept(site).client,
      saveClientInformation: client => this.#keep(site, { client }),
      tokens: () => this.#kept(site).tokens,
      saveTokens: tokens => this.#keep(site, { tokens }),
      // Only a click on Connect may open a page. In the middle of a chat it means the sign-in ran out.
      redirectToAuthorization: url => { if (!signIn) throw new WestError({ code: "signin", name: this.sites[site].name }); this.openPage(url.href); },
      saveCodeVerifier: value => { verifier = value; },
      codeVerifier: () => verifier,
    };
  }

  async connect(site: ToolSite): Promise<void> {
    await this.disconnect(site);
    const state = randomBytes(24).toString("base64url");
    let transport: StreamableHTTPClientTransport | undefined;
    const { code } = await signInCode(state, async redirect => {
      transport = new StreamableHTTPClientTransport(new URL(this.sites[site].url), { authProvider: this.#provider(site, { state, redirect }) });
      try { await new Client({ name: "West", version: "1" }).connect(transport); } catch (error) {
        // Being sent to sign in is how this starts.
        if ((error as Error).name !== "UnauthorizedError" && !(error as Error).message.includes("Unauthorized")) throw error;
      }
    }, PORT);
    await transport!.finishAuth(code);
    await transport!.close();
    await this.tools(site);
  }

  async disconnect(site: ToolSite): Promise<void> {
    await this.#open.get(site)?.close().catch(() => {});
    this.#open.delete(site); this.#tools.delete(site);
    this.secrets.set(`site-${site}`, null);
  }

  async #client(site: ToolSite): Promise<Client> {
    const open = this.#open.get(site);
    if (open) return open;
    const client = new Client({ name: "West", version: "1" });
    client.onclose = () => { this.#open.delete(site); };
    await client.connect(new StreamableHTTPClientTransport(new URL(this.sites[site].url), { authProvider: this.#provider(site) }));
    this.#open.set(site, client);
    return client;
  }

  async tools(site: ToolSite): Promise<Tool[]> {
    const known = this.#tools.get(site);
    if (known) return known;
    const { tools } = await (await this.#client(site)).listTools(undefined, { timeout: 30_000 });
    const reading = tools.filter(onlyReads).slice(0, 12).map(tool => ({
      name: tool.name, about: (tool.description ?? "").replace(/\s+/g, " ").slice(0, 160),
      input: Object.entries(tool.inputSchema.properties ?? {}).slice(0, 8).map(([name, value]) => `${name}${tool.inputSchema.required?.includes(name) ? "" : "?"}: ${(value as { type?: string }).type ?? "any"}`).join(", "),
    }));
    this.#tools.set(site, reading);
    return reading;
  }

  async use(site: ToolSite, name: string, input: Record<string, unknown>): Promise<string> {
    // Checked again here, so an answer can't name a tool that changes things.
    if (!(await this.tools(site)).some(tool => tool.name === name)) throw new Error("not a reading tool");
    const result = await (await this.#client(site)).callTool({ name, arguments: input }, undefined, { timeout: 45_000 });
    return (result.content as { type: string; text?: string }[]).filter(part => part.type === "text").map(part => part.text).join("\n");
  }
}
