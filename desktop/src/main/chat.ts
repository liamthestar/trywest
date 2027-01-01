import { called, TEAM, teamOf } from "@west/shared/core/bots";
import { MAX_INPUT } from "@west/shared/core/prompts";
import { newId } from "@west/shared/core/state";
import type { Bot, ChatMessage } from "@west/shared/core/types";
import type { Looking } from "../bridge";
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

  constructor(private store: Store, private ai: Ai, private connections: Connections, private looking: (now: Looking | null) => void) {}

  /** thread is a bot's id, or the team. West answers when it's empty. */
  async say(words: string, thread = ""): Promise<null> {
    const text = words.trim().slice(0, 4000), { state } = this.store;
    if (!text || this.#busy) return null;
    const members = teamOf(state), bots: (Bot | undefined)[] = !thread ? [undefined] : thread === TEAM ? called(text, members) : state.bots.filter(bot => bot.id === thread);
    if (!bots.length) return null;
    this.#busy = true;
    try {
      this.store.act({ type: "chat/add", message: { id: newId(Date.now()), at: Date.now(), who: "you", text, ...(thread ? { thread } : {}) } });
      let failed: unknown = null;
      // One after another, so each bot reads what the ones before it said.
      for (const bot of bots) {
        this.looking({ thread, bot: bot?.id ?? "", where: "" });
        try { await this.#answer(thread, bot, members); } catch (error) {
          failed ??= error;
          // The rest would only hit the same limit.
          if (error instanceof WestError && error.problem.code === "limit") break;
        }
      }
      if (failed) throw failed;
      return null;
    } finally { this.#busy = false; this.looking(null); }
  }

  async #answer(thread: string, bot: Bot | undefined, members: readonly Bot[]): Promise<void> {
    const { name } = this.store.state.settings;
    const others = thread === TEAM ? members.filter(member => member !== bot).map(member => member.name) : undefined;
    const chat = this.store.state.chat.filter(m => (m.thread ?? "") === thread).slice(-12).map(m => `${m.who === "you" ? name || "User" : m.by?.name ?? "West"}: ${m.text}`).join("\n");
    const tools = await this.connections.tools(new Date());
    const found: string[] = [], looked: string[] = [], asked = new Set<string>(), mails = new Map<string, Mail>();
    for (let i = 0; ; i++) {
      const last = i === LOOKS;
      // The newest finds matter most when it gets long.
      const material = found.join("\n\n").slice(-(MAX_INPUT - 200));
      const answer = await this.ai.ask("chat", material + (last ? "\n\nThat was the last lookup. Answer now with say." : ""), { chat, tools, bot, others });
      if ("say" in answer) {
        this.store.act({ type: "chat/add", message: { ...this.#message(answer, [...new Set(looked)], mails), ...(thread ? { thread } : {}), ...(bot ? { by: { id: bot.id, name: bot.name } } : {}) } });
        return;
      }
      if (last) throw new WestError({ code: "read" });
      const { tool, input } = answer.look, key = JSON.stringify([tool, input]);
      if (asked.has(key)) { found.push(`${key}: already looked up, see above.`); continue; }
      asked.add(key);
      this.looking({ thread, bot: bot?.id ?? "", where: tool.split(".")[0]! });
      try {
        const result = await this.connections.look(tool, input);
        if (result.where) looked.push(result.where);
        for (const mail of result.mails) mails.set(mail.id, mail);
        found.push(`${tool} ${JSON.stringify(input)}\n${result.found}`);
      } catch (error) {
        console.error("[west] look:", tool, error instanceof Error ? error.message : "failed");
        found.push(`${tool} didn't answer. Tell the person that this account couldn't be reached.`);
      }
      this.looking({ thread, bot: bot?.id ?? "", where: "" });
    }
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
