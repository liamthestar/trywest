// A stand-in for West's free AI, for driving the app without a network.
import { createServer } from "node:http";

const ANSWERS = {
  mail: text => ({
    needsReply: !text.includes("newsletter"),
    reply: text.includes("lunch") || text.includes("Lunch") ? "Hey Tom,\n\nGreat to hear from you. [Tuesday or Wednesday] works for me, around noon?\n\nLiam" : "Hi,\n\nThanks for flagging this. I'll check it today and send you a corrected version before Thursday.\n\nLiam",
    why: text.includes("invoice") ? "Wants invoice 2041 corrected" : text.includes("unch next") ? "Wants to meet for lunch" : "Wants the launch checklist reviewed",
  }),
  notes: () => ({
    title: "Launch planning", summary: "The team agreed to launch on Thursday if the pricing page is ready. Refund wording still needs a decision.",
    good: ["The checklist is nearly done", "Design and support agree on the flow"], decisions: ["Launch on Thursday", "Dana owns support replies"],
    actions: [{ title: "Rewrite the refund wording", size: "normal" }, { title: "Send Priya the pricing page", size: "quick" }], unclear: ["Who approves the final page?"],
  }),
  // Looks once, then answers from what it found, as the real one is asked to.
  chat: (text, { chat }) => {
    const question = chat.trim().split("\n").at(-1), about = word => question.toLowerCase().includes(word);
    if (!text) return { look: about("today") ? { tool: "calendar.list", input: { days: 1 } } : about("email") ? { tool: "mail.search", input: { days: 14 } } : { tool: "west.notes", input: {} } };
    const id = /^id: (\S+)\nFrom: Dana/m.exec(text)?.[1];
    if (about("today")) return { say: `You have one thing today: ${/: (.+)$/m.exec(text)?.[1] ?? "nothing"}.`, tasks: [], reply: null };
    if (about("email")) return { say: "Dana is waiting. The total on invoice 2041 should be 1,240 €, and it's needed before Thursday.", tasks: [{ title: "Correct invoice 2041", size: "quick" }], reply: id ? { id, text: "Hi Dana,\n\nThanks for spotting that. I'll send the corrected invoice today.\n\nLiam" } : null };
    return { say: "You decided to launch on Thursday.", tasks: [], reply: null };
  },
  reply: () => ({ replies: ["That works for me. I can have the first version ready by Wednesday.", "What would you need to see from us to feel good about Thursday?"] }),
};

export function startFakeApi({ limited = () => false, onHeard = () => {} } = {}) {
  const server = createServer((request, response) => {
    const parts = [];
    request.on("data", chunk => { parts.push(chunk); });
    request.on("end", () => {
      const answer = (status, value) => { response.writeHead(status, { "content-type": "application/json" }); response.end(JSON.stringify(value)); };
      if (request.url === "/api/device" && request.method === "POST") return answer(200, { token: "test-device" });
      if (request.headers.authorization !== "Bearer test-device") return answer(401, {});
      if (limited()) return answer(402, {});
      if (request.url === "/api/usage") return answer(200, { plan: "free", used: 900, limit: 150000, heard: 720, heardLimit: 3600, heardOwn: 0 });
      if (request.method === "DELETE") return answer(200, { deleted: true });
      if (request.url === "/api/hear") { onHeard(Buffer.concat(parts)); return answer(200, { text: "Let's ship the new pricing page on Thursday. Dana will rewrite the refund wording." }); }
      const { feature, text, ...more } = JSON.parse(Buffer.concat(parts).toString());
      setTimeout(() => answer(200, { text: JSON.stringify(ANSWERS[feature](text, more)), tokens: 900 }), 120);
    });
  });
  return new Promise(resolve => server.listen(0, "127.0.0.1", () => resolve({ url: `http://127.0.0.1:${server.address().port}`, stop: () => server.close() })));
}
