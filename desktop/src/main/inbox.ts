import { hasGap, addressOf } from "./mail";
import { newId } from "@west/shared/core/state";
import type { Draft } from "@west/shared/core/types";
import type { Ai } from "./ai";
import type { Gmail } from "./gmail";
import { WestError } from "./problem";
import type { Store } from "./store";

/** Made-up emails for trying West out. */
const SAMPLES = [
  { from: "Priya Raman", subject: "Launch checklist", body: "Hi,\n\nCan you look over the launch checklist before Thursday? I'm mostly worried about the pricing page and the refund wording. If you think we need another day, tell me now and I'll move the announcement.\n\nThanks,\nPriya" },
  { from: "Tom Becker", subject: "Lunch next week?", body: "Hey! I'm in town Tuesday and Wednesday next week. Would love to catch up and hear how the new job is going. Lunch on one of those days?\n\nTom" },
  { from: "Dana Ortiz", subject: "Question about invoice 2041", body: "Hello,\n\nWe received invoice 2041 but it lists 14 licenses and we only have 12 people on the team. Could you check and send a corrected one? We'd like to pay it this week.\n\nBest,\nDana Ortiz" },
];

export class Inbox {
  #checking: Promise<{ added: number }> | null = null;

  constructor(private store: Store, private ai: Ai, private gmail: Gmail) {}

  /** Drafts a reply to each new email from a person. Two checks at once share one run. */
  check(): Promise<{ added: number }> {
    return (this.#checking ??= this.#check().finally(() => { this.#checking = null; }));
  }

  async #check(): Promise<{ added: number }> {
    const seen = new Set(this.store.state.drafts.map(draft => draft.messageId).filter(id => id !== undefined));
    let added = 0;
    for (const mail of await this.gmail.unread(seen)) {
      const base = { id: newId(Date.now()), origin: "gmail" as const, from: mail.from, replyTo: mail.replyTo, subject: mail.subject, receivedAt: mail.receivedAt, threadId: mail.threadId, messageId: mail.id, references: mail.messageHeader };
      const answer = mail.automated || !mail.replyTo ? null : await this.ai.ask("mail", `From: ${mail.from}\nSubject: ${mail.subject}\n\n${mail.body}`);
      const wanted = answer?.needsReply === true;
      // Mail that needs nothing is remembered without its text, so it isn't read again.
      this.store.act({ type: "draft/add", drafts: [{ ...base, body: wanted ? mail.body : "", reply: answer?.reply ?? "", why: answer?.why ?? "", status: wanted ? "waiting" : "skipped" }] });
      if (wanted) added++;
    }
    return { added };
  }

  async fromText(email: string): Promise<Draft | null> {
    const answer = await this.ai.ask("mail", email);
    if (!answer.needsReply) return null;
    const line = (name: string) => new RegExp(`^${name}:[ \\t]*(.+)$`, "im").exec(email.slice(0, 2000))?.[1]?.trim() ?? "";
    const draft: Draft = { id: newId(Date.now()), origin: "pasted", from: line("from").replace(/\s*<[^>]*>/, ""), replyTo: "", subject: line("subject"), body: email.trim(), receivedAt: Date.now(), reply: answer.reply, why: answer.why, status: "waiting" };
    this.store.act({ type: "draft/add", drafts: [draft] });
    return draft;
  }

  async samples(): Promise<{ added: number }> {
    const answers = await Promise.all(SAMPLES.map(sample => this.ai.ask("mail", `From: ${sample.from}\nSubject: ${sample.subject}\n\n${sample.body}`)));
    const now = Date.now();
    const drafts = SAMPLES.map((sample, i): Draft => ({ ...sample, id: newId(now), origin: "sample", replyTo: "", receivedAt: now, reply: answers[i]!.reply, why: answers[i]!.why, status: "waiting" })).filter(draft => draft.reply);
    this.store.act({ type: "draft/add", drafts });
    return { added: drafts.length };
  }

  /** Runs only when the person clicks Send. */
  async send(id: string): Promise<null> {
    const draft = this.store.state.drafts.find(d => d.id === id);
    if (!draft || draft.origin !== "gmail" || draft.status !== "waiting" || !draft.reply.trim() || hasGap(draft.reply) || !addressOf(draft.replyTo)) throw new WestError({ code: "send" });
    // Marked first, so a second click can't send it twice. Put back if it fails.
    this.store.act({ type: "draft/status", id, status: "sent" });
    try {
      await this.gmail.send({ replyTo: draft.replyTo, subject: draft.subject, reply: draft.reply, threadId: draft.threadId, messageHeader: draft.references });
      return null;
    } catch (error) {
      this.store.act({ type: "draft/status", id, status: "waiting" });
      throw error;
    }
  }
}
