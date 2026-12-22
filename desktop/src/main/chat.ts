import { MAX_INPUT } from "@west/shared/core/prompts";
import { newId } from "@west/shared/core/state";
import type { ChatMessage } from "@west/shared/core/types";
import type { Ai } from "./ai";
import type { Connections } from "./connect";
import type { Mail } from "./mail";
import { WestError } from "./problem";
import type { Store } from "./store";

/** How many times West may look something up before it has to answer. */
const LOOKS = 5;

/** Answers questions by looking in the person's own accounts. It reads and offers. The person does the rest with a click. */
export class Chat {
  #busy = false;

  constructor(private store: Store, private ai: Ai, private connections: Connections, private looking: (where: string) => void) {}

  async say(words: string): Promise<null> {
    const text = words.trim().slice(0, 4000);
    if (!text || this.#busy) return null;
    this.#busy = true;
    try {
      this.store.act({ type: "chat/add", message: { id: newId(Date.now()), at: Date.now(), who: "you", text } });
      const { name } = this.store.state.settings;
      const chat = this.store.state.chat.slice(-12).map(m => `${m.who === "you" ? name || "User" : "West"}: ${m.text}`).join("\n");
      const tools = await this.connections.tools(new Date());
      const found: string[] = [], looked: string[] = [], asked = new Set<string>(), mails = new Map<string, Mail>();
      for (let i = 0; ; i++) {
        const last = i === LOOKS;
        // The newest finds matter most when it gets long.
        const material = found.join("\n\n").slice(-(MAX_INPUT - 200));
        const answer = await this.ai.ask("chat", material + (last ? "\n\nThat was the last lookup. Answer now with say." : ""), { chat, tools });
        if ("say" in answer) {
          this.store.act({ type: "chat/add", message: this.#message(answer, [...new Set(looked)], mails) });
          return null;
        }
        if (last) throw new WestError({ code: "read" });
        const { tool, input } = answer.look, key = JSON.stringify([tool, input]);
        if (asked.has(key)) { found.push(`${key}: already looked up, see above.`); continue; }
        asked.add(key);
        this.looking(tool.split(".")[0]!);
        try {
          const result = await this.connections.look(tool, input);
          if (result.where) looked.push(result.where);
          for (const mail of result.mails) mails.set(mail.id, mail);
          found.push(`${tool} ${JSON.stringify(input)}\n${result.found}`);
        } catch (error) {
          console.error("[west] look:", tool, error instanceof Error ? error.message : "failed");
          found.push(`${tool} didn't answer. Tell the person that this account couldn't be reached.`);
        }
      }
    } finally { this.#busy = false; this.looking(""); }
  }

  #message(answer: { say: string; tasks: { title: string; size: "quick" | "normal" | "big" }[]; reply: { id: string; text: string } | null }, looked: string[], mails: Map<string, Mail>): ChatMessage {
    const now = Date.now(), box = this.connections.mail();
    // A reply can only go to someone who wrote, at the address their email gave.
    const mail = answer.reply ? mails.get(answer.reply.id) : undefined;
    const reply = mail?.replyTo && box ? {
      taken: false,
      draft: { id: newId(now), origin: box.kind, from: mail.from, replyTo: mail.replyTo, subject: mail.subject, body: mail.body, receivedAt: mail.receivedAt, reply: answer.reply!.text, why: mail.subject, status: "waiting" as const, threadId: mail.threadId || undefined, messageId: `chat-${newId(now)}`, references: mail.messageHeader },
    } : undefined;
    return { id: newId(now), at: now, who: "west", text: answer.say, ...(looked.length ? { looked } : {}), ...(answer.tasks.length ? { tasks: answer.tasks.map(task => ({ ...task, added: false })) } : {}), ...(reply ? { reply } : {}) };
  }
}
