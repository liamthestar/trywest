import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { simpleParser } from "mailparser";
import { describe, expect, it, vi } from "vitest";
import { readShim } from "../src/main/ai/find";
import { Inbox } from "../src/main/inbox";
import { addressOf, cleanBody, hasGap, mailFrom, makeReply, readMessage, type Mail } from "../src/main/mail";
import { meetingEvent } from "../src/main/meeting";
import { Store } from "../src/main/store";

const file = () => join(mkdtempSync(join(tmpdir(), "west-")), "west.json");
const b64 = (text: string) => Buffer.from(text).toString("base64url");
const message = (headers: Record<string, string>, body = "Hello") => ({ id: "m1", threadId: "t1", internalDate: "1000", payload: { mimeType: "text/plain", headers: Object.entries(headers).map(([name, value]) => ({ name, value })), body: { data: b64(body) } } });

describe("who a reply goes to", () => {
  it("finds one plain address", () => {
    expect(addressOf("Sam Lee <sam@example.com>")).toBe("sam@example.com");
    expect(addressOf("sam@example.com")).toBe("sam@example.com");
  });
  it("refuses anything unclear", () => {
    for (const bad of ["", "Sam", "a@b.com, c@d.com", "x <a@b.com> <c@d.com>", "a@b.com\r\nBcc: c@d.com", "<a@b>"]) expect(addressOf(bad)).toBe("");
  });
  it("can't be tricked into adding people or headers", () => {
    const raw = makeReply({ replyTo: "sam@example.com", subject: "Hi\r\nBcc: spy@example.com", reply: "Yes", messageHeader: "<1@x>\r\nBcc: spy@example.com" });
    expect(raw.split("\r\n").filter(line => /^bcc/i.test(line))).toEqual([]);
    expect(raw).not.toContain("In-Reply-To");
    expect(() => makeReply({ replyTo: "a@b.com, c@d.com", subject: "", reply: "" })).toThrow();
  });
});

describe("the reply that is sent", () => {
  it("keeps every language intact", () => {
    const subject = "会議の件について確認させてください、よろしくお願いします 🙂", reply = "Größe geändert.\nTeşekkürler";
    const raw = makeReply({ replyTo: "a@b.com", subject, reply, messageHeader: "<1@x>" });
    const [head, body] = raw.split("\r\n\r\n");
    expect(Buffer.from(body!, "base64").toString()).toBe("Größe geändert.\r\nTeşekkürler");
    const words = [...head!.matchAll(/=\?UTF-8\?B\?([^?]+)\?=/g)];
    expect(words.map(word => Buffer.from(word[1]!, "base64").toString()).join("")).toBe(`Re: ${subject}`);
    expect(words.every(word => word[0].length <= 75)).toBe(true);
    expect(head).toContain("In-Reply-To: <1@x>");
  });
});

describe("reading mail", () => {
  it("prefers Reply-To and drops the quoted conversation", () => {
    const mail = readMessage(message({ From: '"Sam Lee" <sam@example.com>', "Reply-To": "team@example.com", Subject: "Hi" }, "Can we talk?\r\n\r\nOn Monday Liam wrote:\r\n> old\r\n> older"));
    expect(mail).toMatchObject({ from: "Sam Lee", replyTo: "team@example.com", body: "Can we talk?", automated: false });
  });
  it("knows mail from machines", () => {
    expect(readMessage(message({ From: "News <hi@shop.com>", "List-Unsubscribe": "<x>" })).automated).toBe(true);
    expect(readMessage(message({ From: "no-reply@bank.com" })).automated).toBe(true);
    expect(readMessage(message({ From: "noreen@bank.com", "Auto-Submitted": "no" })).automated).toBe(false);
  });
  it("reads HTML mail as text", () => {
    const mail = readMessage({ ...message({ From: "a@b.com" }), payload: { mimeType: "multipart/alternative", headers: [], parts: [{ mimeType: "text/html", body: { data: b64("<style>p{}</style><p>Hi&nbsp;there</p><p>Tom &amp; Jo</p>") } }] } });
    expect(mail.body).toBe("Hi there\nTom & Jo");
  });
  it("keeps a mail that is only a quote", () => expect(cleanBody("> hi")).toBe("> hi"));
  it("spots gaps", () => { expect(hasGap("See you [day]")).toBe(true); expect(hasGap("See you Friday")).toBe(false); });
});

describe("email made to cause trouble", () => {
  const read = (html: string | null, text: string | null = null) => mailFrom({ id: "1", threadId: "", receivedAt: 0, from: "a@b.com", replyTo: "", subject: "x", messageHeader: "", text, html, listed: false, autoSubmitted: "", precedence: "" }).body;
  it("reads the words and leaves out code, styles and comments", () => {
    expect(read('<HEAD><title>no</title></HEAD><style>p{}</style><!-- <b>hidden</b> --><p>İki &amp; <b>üç</b></P>4<br/>5<script>alert("1")</script >&nbsp;end')).toBe("İki & üç\n4\n5 end");
    expect(read("1 < 2, she said")).toBe("1 < 2, she said");
    expect(read("a <script>b")).toBe("a b");
  });
  it("is read quickly, whatever is in it", async () => {
    const started = Date.now();
    for (const piece of ["<", "<br", "<style ", "<script>", "<!--", "</p", "<div>", "&", "\n", " ", " \n", ">\n", "\r", "<style></style"]) {
      const long = piece.repeat(400_000 / piece.length);
      read(long); read(null, long);
      await simpleParser(Buffer.from(`From: a@b.com\r\nContent-Type: text/html\r\n\r\n${long}`), { skipHtmlToText: true, skipTextToHtml: true, skipImageLinks: true });
    }
    expect(Date.now() - started).toBeLessThan(8000);
  }, 60_000);
});

describe("the inbox", () => {
  const mail = (id: string, more: Partial<Mail> = {}): Mail => ({ id, threadId: "t", messageHeader: "<1@x>", from: "Sam", replyTo: "sam@example.com", subject: "Hi", body: "Can we talk?", receivedAt: 1, automated: false, ...more });
  const setup = (mails: Mail[], answer = { needsReply: true, reply: "Sure, Friday works.", why: "Wants to talk" }) => {
    const store = new Store(file());
    const ask = vi.fn(async () => answer), send = vi.fn(async () => {});
    const gmail = { unread: vi.fn(async (seen: ReadonlySet<string>) => mails.filter(m => !seen.has(m.id))), send };
    return { store, ask, send, inbox: new Inbox(store, { ask } as never, { mail: () => ({ box: gmail, kind: "gmail", name: "Gmail" }) } as never) };
  };
  it("drafts for people, never for machines, and reads each mail once", async () => {
    const { store, ask, inbox } = setup([mail("1"), mail("2", { automated: true })]);
    expect(await inbox.check()).toEqual({ added: 1 });
    expect(await inbox.check()).toEqual({ added: 0 });
    expect(ask).toHaveBeenCalledTimes(1);
    expect(store.state.drafts.find(d => d.messageId === "2")).toMatchObject({ status: "skipped", body: "" });
  });
  it("shares one run between two checks", async () => {
    const { ask, inbox } = setup([mail("1")]);
    await Promise.all([inbox.check(), inbox.check()]);
    expect(ask).toHaveBeenCalledTimes(1);
  });
  it("sends nothing by itself, and only once when asked twice", async () => {
    const { store, send, inbox } = setup([mail("1")]);
    await inbox.check();
    expect(send).not.toHaveBeenCalled();
    const id = store.state.drafts[0]!.id;
    const results = await Promise.allSettled([inbox.send(id), inbox.send(id)]);
    expect(results.map(r => r.status)).toEqual(["fulfilled", "rejected"]);
    expect(send).toHaveBeenCalledTimes(1);
  });
  it("won't send with a gap or without an address", async () => {
    for (const [more, reply] of [[{}, "See you [day]"], [{ replyTo: "" }, "Fine"]] as const) {
      const { store, send, inbox } = setup([mail("1", more)], { needsReply: true, reply, why: "" });
      await inbox.check();
      await expect(inbox.send(store.state.drafts[0]!.id)).rejects.toThrow();
      expect(send).not.toHaveBeenCalled();
    }
  });
  it("puts the reply back when sending fails", async () => {
    const { store, send, inbox } = setup([mail("1")]);
    await inbox.check();
    send.mockRejectedValueOnce(new Error("offline"));
    await expect(inbox.send(store.state.drafts[0]!.id)).rejects.toThrow("offline");
    expect(store.state.drafts[0]!.status).toBe("waiting");
  });
});

describe("running AI apps on Windows", () => {
  it("goes past the .cmd file, so no shell is used", () => {
    expect(readShim('@ECHO off\r\n"%_prog%"  "%dp0%\\node_modules\\@openai\\codex\\bin\\codex.js" %*', "/npm")).toEqual({ file: "node", before: [join("/npm", "node_modules", "@openai", "codex", "bin", "codex.js")] });
    expect(readShim('"%~dp0\\grok.exe" %*', "/npm")).toEqual({ file: join("/npm", "grok.exe"), before: [] });
    expect(readShim("start something", "/npm")).toBeNull();
  });
});

describe("meetings", () => {
  const meeting = (minutes: number, warned = false) => ({ title: "", startedAt: 0, endsAt: minutes * 60_000, quiet: { mail: true, nudges: true, panel: true }, helper: false, warned }) as never;
  it("warns once, five minutes before", () => {
    expect(meetingEvent(meeting(30), 24 * 60_000)).toBeNull();
    expect(meetingEvent(meeting(30), 25 * 60_000)).toBe("warn");
    expect(meetingEvent(meeting(30, true), 26 * 60_000)).toBeNull();
    expect(meetingEvent(meeting(5), 60_000)).toBeNull();
  });
  it("ends on time, even after the computer slept", () => {
    expect(meetingEvent(meeting(30), 30 * 60_000)).toBe("end");
    expect(meetingEvent(meeting(30), 9 * 3_600_000)).toBe("end");
  });
});

describe("what West remembers", () => {
  it("survives a restart", () => {
    const path = file();
    new Store(path).act({ type: "task/add", title: "Call Sam", size: "quick" });
    expect(new Store(path).state.tasks[0]!.title).toBe("Call Sam");
  });
  it("keeps a damaged file instead of wiping it", () => {
    const path = file();
    writeFileSync(path, "{half");
    expect(new Store(path).state.tasks).toEqual([]);
    const copy = readdirSync(join(path, "..")).find(name => name.includes("damaged"))!;
    expect(readFileSync(join(path, "..", copy), "utf8")).toBe("{half");
  });
});
