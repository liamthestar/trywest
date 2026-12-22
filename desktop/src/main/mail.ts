/** Reading and writing email, with no network in it. */
export interface GmailPart { mimeType?: string; headers?: { name: string; value: string }[]; body?: { data?: string }; parts?: GmailPart[] }
export interface GmailMessage { id: string; threadId: string; internalDate: string; payload?: GmailPart }

export interface Mail {
  id: string;
  threadId: string;
  /** The email's own Message-ID, which keeps a reply in its conversation. */
  messageHeader: string;
  from: string;
  replyTo: string;
  subject: string;
  body: string;
  receivedAt: number;
  automated: boolean;
}

const ADDRESS = /^[^\s@<>()[\],;:"\\]+@[^\s@<>()[\],;:"\\]+\.[^\s@<>()[\],;:"\\]+$/;

/** The address out of `Sam Lee <sam@example.com>`, or nothing if there isn't exactly one good one. */
export function addressOf(value: string): string {
  const inside = [...value.matchAll(/<([^<>]*)>/g)].map(match => match[1]!.trim());
  const found = inside.length ? inside : value.split(",").map(part => part.trim());
  return found.length === 1 && ADDRESS.test(found[0]!) ? found[0]! : "";
}

const textOf = (part: GmailPart, type: string): string | null => {
  if (part.mimeType === type && part.body?.data) return Buffer.from(part.body.data, "base64url").toString("utf8");
  for (const child of part.parts ?? []) {
    const text = textOf(child, type);
    if (text) return text;
  }
  return null;
};

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", "#39": "'" };
const plain = (html: string) =>
  html
    .replace(/<(style|script|head)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<br\s*\/?>|<\/(?:p|div|tr|li|h\d)\s*>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#39|\w+);/g, (whole, name: string) => ENTITIES[name] ?? whole);

/** Drops the quoted conversation under a reply and tidies the space. */
export function cleanBody(text: string): string {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const quote = lines.findIndex((line, i) => /^>/.test(line) && lines.slice(i, i + 3).every(next => /^>|^\s*$/.test(next)));
  const kept = quote > 0 ? lines.slice(0, /wrote:\s*$|schrieb|escribió|escreveu|yazdı|:\s*$/.test(lines[quote - 1]!) ? quote - 1 : quote) : lines;
  return kept.join("\n").replace(/[ \t\u00a0]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, 20_000);
}

export function readMessage(message: GmailMessage): Mail {
  const payload = message.payload ?? {};
  const header = (name: string) => payload.headers?.find(h => h.name.toLowerCase() === name)?.value ?? "";
  const from = header("from");
  const automated =
    Boolean(header("list-unsubscribe") || header("list-id")) ||
    /^(?!no$)./i.test(header("auto-submitted")) ||
    /^(bulk|list|junk)$/i.test(header("precedence")) ||
    /^(no-?reply|do-?not-?reply|notifications?|mailer-daemon)([+@._-]|$)/i.test(addressOf(from));
  return {
    id: message.id,
    threadId: message.threadId,
    messageHeader: header("message-id"),
    from: from.replace(/\s*<[^>]*>\s*$/, "").replace(/^"|"$/g, "") || addressOf(from),
    replyTo: addressOf(header("reply-to") || from),
    subject: header("subject"),
    body: cleanBody(textOf(payload, "text/plain") ?? plain(textOf(payload, "text/html") ?? "")),
    receivedAt: Number(message.internalDate) || Date.now(),
    automated,
  };
}

/** One header line can never become two. */
const oneLine = (value: string) => value.replace(/[\r\n\0]+/g, " ").trim();
const encoded = (value: string) => {
  const clean = oneLine(value);
  if (/^[\x20-\x7e]*$/.test(clean)) return clean;
  // Each encoded word may be 75 characters at most, and must not split a character.
  const words: string[] = [];
  let part = "";
  for (const char of clean) {
    if (Buffer.byteLength(part + char) > 42) { words.push(part); part = ""; }
    part += char;
  }
  return [...words, part].map(word => `=?UTF-8?B?${Buffer.from(word).toString("base64")}?=`).join("\r\n ");
};

export function makeReply({ replyTo, subject, reply, messageHeader }: { replyTo: string; subject: string; reply: string; messageHeader?: string }): string {
  const to = addressOf(replyTo);
  if (!to) throw new Error("No good address to send to");
  const id = /^<[^\s<>]+>$/.test(messageHeader ?? "") ? messageHeader : undefined;
  return [
    `To: ${to}`,
    `Subject: ${encoded(/^re:/i.test(subject.trim()) ? subject : `Re: ${subject}`)}`,
    ...(id ? [`In-Reply-To: ${id}`, `References: ${id}`] : []),
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    Buffer.from(reply.replace(/\r\n?|\n/g, "\r\n")).toString("base64").replace(/.{76}/g, "$&\r\n"),
  ].join("\r\n");
}

/** A gap West left for the person, such as [day that works]. */
export const hasGap = (reply: string) => /\[[^\]\n]{1,80}\]/.test(reply);
