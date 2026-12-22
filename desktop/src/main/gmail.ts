import { shell } from "electron";
import { createHash, randomBytes } from "node:crypto";
import { GOOGLE } from "./config";
import { signInCode } from "./connect/loopback";
import { makeReply, readMessage, type GmailMessage, type Mail } from "./mail";
import type { MailSearch } from "./connect/email";
import { WestError } from "./problem";
import type { Secrets } from "./secrets";

const API = "https://gmail.googleapis.com/gmail/v1/users/me";
const SCOPE = "https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send";
const REFRESH = "gmail-refresh";
/** Unread, recent, and addressed to a person. Gmail's own sorting removes most newsletters. */
const SEARCH = "in:inbox is:unread newer_than:3d -category:promotions -category:social -category:updates -category:forums";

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
    const { code, redirect } = await signInCode(state, back => {
      const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      url.search = new URLSearchParams({
        client_id: GOOGLE.clientId!, redirect_uri: back, response_type: "code", scope: SCOPE, state, access_type: "offline", prompt: "consent",
        code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256",
      }).toString();
      void shell.openExternal(url.href);
    });
    const tokens = await this.#token({ grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: redirect });
    if (!tokens.refresh_token) throw new Error("no refresh token");
    this.secrets.set(REFRESH, tokens.refresh_token);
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

  /** The newest mail that matches, newest first. */
  async search({ words, from, days }: MailSearch): Promise<Mail[]> {
    const quoted = (value: string) => `"${value.replace(/["\\]/g, " ")}"`;
    const query = [`newer_than:${days}d`, from && `from:${quoted(from)}`, words && quoted(words)].filter(Boolean).join(" ");
    const { messages = [] } = await this.#call<{ messages?: { id: string }[] }>(`/messages?maxResults=8&q=${encodeURIComponent(query)}`);
    return (await Promise.all(messages.map(message => this.read(message.id)))).filter(mail => mail !== null);
  }

  async read(id: string): Promise<Mail | null> {
    return /^[\w-]{1,64}$/.test(id) ? readMessage(await this.#call<GmailMessage>(`/messages/${id}?format=full`)) : null;
  }

  /** Forgets the account here and takes West's access away at Google. */
  async disconnect(): Promise<void> {
    const token = this.secrets.get(REFRESH);
    this.secrets.set(REFRESH, null);
    this.#access = null;
    if (token) await fetch("https://oauth2.googleapis.com/revoke", { method: "POST", body: new URLSearchParams({ token }), signal: AbortSignal.timeout(15_000) }).catch(() => {});
  }

  async send(mail: { replyTo: string; subject: string; reply: string; threadId?: string; messageHeader?: string }): Promise<void> {
    await this.#call("/messages/send", { raw: Buffer.from(makeReply(mail)).toString("base64url"), threadId: mail.threadId });
  }
}

