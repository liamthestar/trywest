import { shell } from "electron";
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { GOOGLE } from "./config";
import { makeReply, readMessage, type GmailMessage, type Mail } from "./mail";
import { WestError } from "./problem";
import type { Secrets } from "./secrets";

const API = "https://gmail.googleapis.com/gmail/v1/users/me";
const SCOPE = "https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send";
const REFRESH = "gmail-refresh";
/** Unread, recent, and addressed to a person. Gmail's own sorting removes most newsletters. */
const SEARCH = "in:inbox is:unread newer_than:3d -category:promotions -category:social -category:updates -category:forums";

const page = (text: string) => `<!doctype html><meta charset="utf-8"><title>West</title><body style="font:500 20px system-ui;display:grid;place-items:center;height:90vh;color:#111113">${text}</body>`;

export class Gmail {
  #access: { token: string; until: number } | null = null;

  constructor(private secrets: Secrets) {}

  get status() {
    return !GOOGLE.clientId ? "off" as const : this.secrets.get(REFRESH) ? "connected" as const : "disconnected" as const;
  }

  /** Google's sign-in for desktop apps: the browser does the login and hands a one-time code back to this computer. */
  async connect(): Promise<void> {
    if (!GOOGLE.clientId) throw new WestError({ code: "mail" });
    const verifier = randomBytes(48).toString("base64url");
    const state = randomBytes(24).toString("base64url");
    const server = createServer();
    await new Promise<void>((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
    const redirect = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      const code = await new Promise<string>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("nobody signed in")), 300_000);
        server.on("request", (request, response) => {
          const params = new URL(request.url ?? "/", redirect).searchParams;
          const ours = params.get("state") === state;
          response.writeHead(ours ? 200 : 404, { "content-type": "text/html; charset=utf-8", connection: "close" });
          if (!ours) { response.end(); return; }
          response.end(page("You can close this tab and go back to West."));
          clearTimeout(timer);
          const answer = params.get("code");
          if (answer) resolve(answer);
          else reject(new Error(params.get("error") ?? "no code"));
        });
        const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
        url.search = new URLSearchParams({
          client_id: GOOGLE.clientId!, redirect_uri: redirect, response_type: "code", scope: SCOPE, state, access_type: "offline", prompt: "consent",
          code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256",
        }).toString();
        void shell.openExternal(url.href);
      });
      const tokens = await this.#token({ grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: redirect });
      if (!tokens.refresh_token) throw new Error("no refresh token");
      this.secrets.set(REFRESH, tokens.refresh_token);
    } finally {
      server.close();
    }
  }

  async #token(fields: Record<string, string>): Promise<{ access_token: string; expires_in: number; refresh_token?: string }> {
    const body = new URLSearchParams({ client_id: GOOGLE.clientId!, ...(GOOGLE.clientSecret ? { client_secret: GOOGLE.clientSecret } : {}), ...fields });
    const response = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body, signal: AbortSignal.timeout(20_000) });
    const data = (await response.json()) as { access_token: string; expires_in: number; refresh_token?: string; error?: string };
    if (data.error === "invalid_grant") {
      // The person took access away, or it ran out.
      this.secrets.set(REFRESH, null);
      throw new WestError({ code: "signin", name: "Gmail" });
    }
    if (!response.ok) throw new Error(`Google answered ${response.status}`);
    this.#access = { token: data.access_token, until: Date.now() + (data.expires_in - 60) * 1000 };
    return data;
  }

  async #call<T>(path: string, body?: unknown): Promise<T> {
    const refresh = this.secrets.get(REFRESH);
    if (!refresh) throw new WestError({ code: "signin", name: "Gmail" });
    if (!this.#access || this.#access.until < Date.now()) await this.#token({ grant_type: "refresh_token", refresh_token: refresh });
    const response = await fetch(`${API}${path}`, {
      method: body ? "POST" : "GET",
      headers: { authorization: `Bearer ${this.#access!.token}`, ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error(`Gmail answered ${response.status}`);
    return (await response.json()) as T;
  }

  /** New mail from people, oldest first. Skips anything already seen. */
  async unread(seen: ReadonlySet<string>): Promise<Mail[]> {
    const { messages = [] } = await this.#call<{ messages?: { id: string }[] }>(`/messages?maxResults=15&q=${encodeURIComponent(SEARCH)}`);
    const fresh = messages.filter(message => !seen.has(message.id));
    const full = await Promise.all(fresh.map(message => this.#call<GmailMessage>(`/messages/${message.id}?format=full`)));
    return full.map(readMessage).sort((a, b) => a.receivedAt - b.receivedAt);
  }

  async send(mail: { replyTo: string; subject: string; reply: string; threadId?: string; messageHeader?: string }): Promise<void> {
    await this.#call("/messages/send", { raw: Buffer.from(makeReply(mail)).toString("base64url"), threadId: mail.threadId });
  }
}

