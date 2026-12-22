import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { readAnswer } from "@west/shared/core/prompts";
import { findWords, type Word } from "@west/shared/core/place";
import type { ScreenAnswer } from "@west/shared/core/screen";
import { Sidekick } from "../src/main/sidekick";
import { Store } from "../src/main/store";
import { draw } from "../src/renderer/src/lib/draw";

const point = { see: "i <= orders.length", box: { left: 100, top: 200, right: 400, bottom: 230 }, mark: "squiggle" as const, label: "Off by one", say: "So close.", fix: "Use <." };
const answer: ScreenAnswer = { accounts: false, say: "Oh. You shipped this.", points: [point], tasks: [] };
const words: Word[][] = [];
const sound = new Uint8Array([1, 2, 3]);

const setup = (reply: ScreenAnswer = answer, heard = "Review this") => {
  const store = new Store(join(mkdtempSync(join(tmpdir(), "west-")), "west.json"));
  const ask = vi.fn(async (..._: unknown[]) => reply), hear = vi.fn(async () => heard), finish = vi.fn(), active = vi.fn();
  const say = vi.fn(async () => { store.act({ type: "chat/add", message: { id: "1", at: 1, who: "west", text: "Dana is waiting." } }); return null; });
  const desk = { follow: vi.fn(), leave: vi.fn(), picture: vi.fn(async () => ({ image: "cGlj", words: Promise.resolve(words) })), mayListen: vi.fn(async () => true), openPermission: vi.fn() };
  return { store, ask, hear, say, desk, finish, active, side: new Sidekick(store, { ask, hear } as never, { say }, desk, { show: () => {}, finish, active }) };
};
const listening = async (side: Sidekick) => { side.do("talk"); await vi.waitFor(() => expect(side.state.status).toBe("listening")); };

describe("the sidekick", () => {
  it("listens, looks once, answers and rests", async () => {
    const { side, ask, desk, active, finish } = setup();
    await listening(side);
    desk.leave.mockClear();
    side.do("talk");
    expect(finish).toHaveBeenCalledOnce();
    expect(desk.picture).not.toHaveBeenCalled();
    await side.said(sound);
    expect(desk.picture).toHaveBeenCalledOnce();
    expect(ask).toHaveBeenCalledWith("screen", "", { chat: "User: Review this", mood: "passive", image: "cGlj" });
    expect(side.state).toMatchObject({ status: "talking", said: "Review this", step: -1, answer });
    side.step(0); side.step(5);
    expect(side.state.step).toBe(0);
    side.do("done");
    // The marks stay up to read, and Escape is free again.
    expect(side.state).toMatchObject({ status: "off", open: true, answer });
    expect(desk.leave).not.toHaveBeenCalled();
    expect(active.mock.calls).toEqual([[true], [false]]);
    side.do("close");
    expect(side.state).toMatchObject({ open: false, answer: null });
    expect(desk.leave).toHaveBeenCalled();
  });
  it("keeps listening in a call until it's hung up", async () => {
    const { side } = setup();
    side.do("call");
    await vi.waitFor(() => expect(side.state.status).toBe("listening"));
    await side.said(sound);
    side.do("done");
    await vi.waitFor(() => expect(side.state).toMatchObject({ status: "listening", call: true }));
    side.do("call");
    expect(side.state).toMatchObject({ status: "off", call: false });
  });
  it("drops an answer nobody is waiting for", async () => {
    const { side, ask } = setup();
    let send = (_: ScreenAnswer) => {};
    ask.mockImplementation(() => new Promise(resolve => { send = resolve; }));
    await listening(side);
    const asked = side.said(sound);
    await vi.waitFor(() => expect(ask).toHaveBeenCalled());
    side.do("close");
    send(answer);
    await asked;
    expect(side.state).toMatchObject({ status: "off", answer: null });
  });
  it("leaves mail and calendar questions to the chat", async () => {
    const { side, say } = setup({ accounts: true, say: "", points: [], tasks: [] });
    await side.said("Any mail from Dana?");
    expect(say).toHaveBeenCalledWith("Any mail from Dana?");
    expect(side.state).toMatchObject({ status: "talking", inChat: true, answer: { say: "Dana is waiting.", points: [] } });
  });
  it("takes no picture without a question, and says what is missing", async () => {
    const { side, desk, ask } = setup(answer, " ");
    await side.said(sound);
    expect(desk.picture).not.toHaveBeenCalled();
    await listening(side);
    await side.said(null);
    expect(desk.picture).not.toHaveBeenCalled();
    await listening(side);
    await side.said(sound);
    expect(side.state.problem).toEqual({ code: "unheard" });
    expect(ask).not.toHaveBeenCalled();
    desk.mayListen.mockResolvedValue(false);
    side.do("talk");
    await vi.waitFor(() => expect(side.state.problem).toEqual({ code: "mic" }));
    side.do("allow");
    expect(desk.openPermission).toHaveBeenCalledWith("mic");
  });
  it("saves nothing that was said or seen", async () => {
    const { side, store } = setup();
    await side.said("my secret plan");
    expect(JSON.stringify(store.state)).not.toMatch(/secret plan|cGlj|shipped this/);
  });
});

describe("reading what the AI saw", () => {
  const read = (points: unknown) => readAnswer("screen", JSON.stringify({ accounts: false, say: "Hm.", points }))?.points;
  it("turns the AI's order into a place, and fixes one that is upside down", () => {
    expect(read([{ box_2d: [200, 100, 230, 400], mark: "circle", label: "Here", say: "", fix: "" }])).toEqual([{ see: "", box: point.box, mark: "circle", label: "Here", say: "Here", fix: "" }]);
    expect(read([{ box_2d: [230, 400, 200, 100], label: "Here" }])![0]!.box).toEqual(point.box);
  });
  it("skips places it can't point at", () => {
    for (const box_2d of [undefined, [1, 2, 3], ["1", 2, 3, 4], [0, 0, 1000, 1000], [5, 5, 5, 5], [2000, 2000, 3000, 3000]]) expect(read([{ box_2d, label: "x", say: "y" }])).toEqual([]);
  });
  it("reads an answer with a bracket too many, as the free AI sometimes writes", () => {
    const raw = '```json\n{"accounts": false, "say": "Oh, impressive.", "points": [{"see": "WHERE email", "box_2d": [261, 233, 278, 556], "mark": "squiggle", "label": "SQL injection", "say": "Bold.", "fix": ""}]} , "tasks": []}\n```';
    expect(readAnswer("screen", raw)).toMatchObject({ say: "Oh, impressive.", points: [{ label: "SQL injection" }], tasks: [] });
  });
  it("needs something to say", () => {
    expect(readAnswer("screen", '{"points":[]}')).toBeNull();
    expect(readAnswer("screen", '{"accounts":true}')).toMatchObject({ accounts: true, points: [] });
  });
});

describe("finding the words the AI means", () => {
  // As read off a real picture of an editor: one line per 26 points, a word per 80.
  const page = ["8 \"SELECT * FROM orders WHERE email = '\" + reg.query.email", "10 let total = 0;", "11 for (let i = 0; i <= orders.length; i++) {", "12 total += orders[i].price;", "30 let total = 0;"];
  const lines = page.map((line, row) => line.split(" ").map((text, i): Word => ({ text, box: { left: i * 80, top: row * 26, right: i * 80 + 70, bottom: row * 26 + 16 } })));
  const near = (row: number) => ({ left: 100, top: row * 26, right: 300, bottom: row * 26 + 16 });
  it("moves a mark that is a line off onto its words", () => {
    expect(findWords("i <= orders.length", lines, near(1))).toEqual({ left: 480, top: 52, right: 710, bottom: 68, end: 870 });
  });
  it("forgives a letter that was misread, on either side", () => expect(findWords("email = '' + req.query.email", lines, near(2))?.top).toBe(0));
  it("takes the nearest when the words are there twice", () => {
    expect(findWords("let total = 0;", lines, near(0))?.top).toBe(26);
    expect(findWords("let total = 0;", lines, near(4))?.top).toBe(104);
  });
  it("leaves the guess alone when the words aren't there", () => {
    for (const see of ["", "ab", "a red button", "日本語"]) expect(findWords(see, lines, near(1))).toBeNull();
    expect(findWords("let total = 0;", [], near(1))).toBeNull();
  });
});

describe("drawing", () => {
  const screen = { width: 1440, height: 900 };
  it.each(["squiggle", "underline", "circle", "arrow"] as const)("keeps a %s near its place and on the screen", mark => {
    for (const box of [point.box, { left: 0, top: 0, right: 40, bottom: 20 }, { left: 940, top: 960, right: 1000, bottom: 1000 }]) {
      const { strokes, label, spot } = draw(box, mark, screen);
      expect(strokes.join("")).not.toContain("NaN");
      expect(strokes.length).toBeGreaterThan(0);
      for (const at of [label, spot]) { expect(at.x).toBeGreaterThanOrEqual(0); expect(at.x).toBeLessThan(screen.width); expect(at.y).toBeGreaterThanOrEqual(0); expect(at.y).toBeLessThan(screen.height); }
    }
  });
});
