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
  reply: () => ({ replies: ["That works for me. I can have the first version ready by Wednesday.", "What would you need to see from us to feel good about Thursday?"] }),
};

export function startFakeApi({ limited = () => false } = {}) {
  const server = createServer((request, response) => {
    let body = "";
    request.on("data", chunk => { body += chunk; });
    request.on("end", () => {
      const answer = (status, value) => { response.writeHead(status, { "content-type": "application/json" }); response.end(JSON.stringify(value)); };
      if (request.url === "/api/device") return answer(200, { token: "test-device" });
      if (request.headers.authorization !== "Bearer test-device") return answer(401, {});
      if (limited()) return answer(402, {});
      const { feature, text } = JSON.parse(body);
      setTimeout(() => answer(200, { text: JSON.stringify(ANSWERS[feature](text)), tokens: 900 }), 120);
    });
  });
  return new Promise(resolve => server.listen(0, "127.0.0.1", () => resolve({ url: `http://127.0.0.1:${server.address().port}`, stop: () => server.close() })));
}
