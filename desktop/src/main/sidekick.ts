import { findWords, type Word } from "@west/shared/core/place";
import type { Problem, SidekickAction, SidekickState } from "../bridge";
import type { Ai } from "./ai";
import type { Chat } from "./chat";
import { attempt, WestError } from "./problem";
import type { Store } from "./store";

/** What the sidekick needs from the computer. */
export interface Desk {
  follow(): void;
  leave(): void;
  picture(): Promise<{ image: string; words: Promise<Word[][]> }>;
  mayListen(): Promise<boolean>;
  openPermission(what: "mic" | "screen"): void;
}
interface Hooks { show(state: SidekickState): void; finish(): void; active(on: boolean): void }

const QUIET: SidekickState = { status: "off", call: false, open: false, said: "", answer: null, step: -1, inChat: false, problem: null, turn: 0 };

/**
 * The part of West you talk to. You speak, he takes one picture of the screen, answers out loud and draws on it.
 * He looks only when asked and can't click or type.
 */
export class Sidekick {
  #state = QUIET;
  #before: string[] = [];

  constructor(private store: Store, private ai: Pick<Ai, "ask" | "hear">, private chat: Pick<Chat, "say">, private desk: Desk, private hooks: Hooks) {}

  get state(): SidekickState { return this.#state; }

  #set(patch: Partial<SidekickState>): void {
    const before = this.#state;
    this.#state = { ...before, ...patch };
    const busy = this.#state.status !== "off", drawn = busy || Boolean(this.#state.open && this.#state.answer?.points.length);
    if (drawn) this.desk.follow(); else this.desk.leave();
    if (busy !== (before.status !== "off")) this.hooks.active(busy);
    this.hooks.show(this.#state);
  }

  do(action: SidekickAction): void {
    const { status, call, problem } = this.#state;
    switch (action) {
      // The same key starts, sends, and interrupts.
      case "talk": if (status === "listening") this.hooks.finish(); else void this.#listen(call); return;
      case "call": if (call) this.#rest(); else void this.#listen(true); return;
      case "stop": this.#rest(); return;
      case "close": if (this.#state.open || status !== "off") this.#set({ ...QUIET, turn: this.#state.turn + 1 }); return;
      case "done": if (status === "talking") { if (call) void this.#listen(true); else this.#set({ status: "off" }); } return;
      case "allow": if (problem?.code === "mic" || problem?.code === "screen") this.desk.openPermission(problem.code); return;
    }
  }

  /** Stops, and leaves the answer up to read. */
  #rest(): void { this.#set({ status: "off", call: false, turn: this.#state.turn + 1 }); }

  fail(problem: Problem): void { this.#set({ status: "off", call: false, problem, open: true }); }

  /** Forgets what was said. Nothing of it was written down. */
  forget(): void { this.#before = []; this.do("close"); }

  async #listen(call: boolean): Promise<void> {
    const turn = this.#state.turn + 1;
    this.#set({ turn, call, open: true, problem: null });
    if (!(await this.desk.mayListen())) { if (this.#state.turn === turn) this.fail({ code: "mic" }); return; }
    if (this.#state.turn === turn) this.#set({ status: "listening", said: "", answer: null, step: -1, inChat: false });
  }

  step(step: number): void {
    const { status, answer } = this.#state;
    if (status === "talking" && step >= -1 && step < (answer?.points.length ?? 0)) this.#set({ step });
  }

  async said(words: Uint8Array | string | null): Promise<void> {
    const typed = typeof words === "string";
    // Typing works any time. Sound only counts while West is listening.
    if (!typed && this.#state.status !== "listening") return;
    if (words === null || words.length === 0) { this.#rest(); return; }
    const turn = this.#state.turn + 1;
    this.#set({ turn, status: "thinking", open: true, problem: null, answer: null, step: -1, inChat: false, said: typed ? words.trim().slice(0, 2000) : "" });
    const still = () => this.#state.turn === turn;
    const result = await attempt("ai", async () => {
      // Both at once: the picture should show what was there when they stopped talking.
      const [{ image, words: written }, heard] = await Promise.all([this.desk.picture(), typed ? words : this.ai.hear(words)]);
      const said = heard.trim().slice(0, 2000);
      if (!said) throw new WestError({ code: "unheard" });
      if (!still()) return;
      this.#set({ said });
      const { name, mood } = this.store.state.settings;
      this.#before = [...this.#before, `${name || "User"}: ${said}`].slice(-8);
      let answer = await this.ai.ask("screen", "", { chat: this.#before.join("\n"), mood, image });
      if (answer.points.length) {
        const lines = await written;
        answer = { ...answer, points: answer.points.map(point => ({ ...point, box: findWords(point.see, lines, point.box) ?? point.box })) };
      }
      if (!still()) return;
      const inChat = answer.accounts;
      if (inChat) {
        const from = this.store.state.chat.length;
        await this.chat.say(said);
        const last = this.store.state.chat.slice(from).findLast(message => message.who === "west");
        if (!last) throw new WestError({ code: "busy" });
        answer = { accounts: true, say: last.text, points: [], tasks: [] };
        if (!still()) return;
      }
      this.#before = [...this.#before, `West: ${[answer.say, ...answer.points.map(point => point.say)].join(" ")}`].slice(-8);
      this.#set({ status: "talking", answer, inChat, step: -1 });
    });
    if (!result.ok && still()) this.fail(result.problem);
  }
}
