import { COLORS } from "@west/shared/core/bots";
import { bot } from "./bot.js";
import { openKeys } from "./keys.js";

const $ = selector => document.querySelector(selector), $$ = selector => [...document.querySelectorAll(selector)];
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = ms => new Promise(done => setTimeout(done, calm ? 0 : ms));
const el = (name, values = {}, ...inside) => { const node = Object.assign(document.createElement(name), values); node.append(...inside); return node; };

/* ---------- Downloads: one click gets the right file. A phone goes to both buttons. ---------- */
const agent = navigator.userAgent, system = /Windows/.test(agent) ? "windows" : /Macintosh/.test(agent) && navigator.maxTouchPoints < 2 ? "mac" : null;
if (system) for (const link of $$("[data-get]")) link.href = $(`[data-os="${system}"]`).href;
if (system === "windows") for (const link of $$("[data-os]")) { const first = link.dataset.os === "windows"; link.classList.toggle("btn-ink", first); link.classList.toggle("btn-soft", !first); if (first) link.parentNode.prepend(link); }

/* ---------- The chat at the top. The words are samples; the looks and the rules are the app's. ---------- */
const CREW = {
  Fern: { texture: "speckle", shape: "star", color: "green" },
  Brick: { texture: "crinkly", shape: "soft", color: "pink" },
  Pip: { texture: "chrome", shape: "pill", color: "blue" },
};
const TALKS = [
  { ask: "Should we launch on Thursday?", say: [["Fern", "Thursday works. Your calendar is clear after 1 PM."], ["Brick", "It doesn’t. Nobody has written the refund page, and that’s the first thing people will look for."], ["Pip", "Brick’s right. Dana asked about refunds this morning and is still waiting.", "Write the refund page"]] },
  { ask: "Can I take Friday off?", say: [["Fern", "Yes, if the Halden call moves. It’s the only thing on Friday."], ["Brick", "You still have three big tasks open. Finish one before you pack."], ["Pip", "Halden already asked for another day, so moving it is easy.", "Move the Halden call"]] },
  { ask: "Is my pitch any good?", say: [["Brick", "The first page is about you. Start with their problem."], ["Fern", "You present on Tuesday at 10. Monday afternoon is free to fix it."], ["Pip", "They emailed two questions about price. The pitch answers neither.", "Add the price to the pitch"]] },
];
$("#crew").append(...Object.values(CREW).map(look => bot(look)));
/** The side of the window, as in the app: each bot with the last thing it said. */
const side = (name, words, ...looks) => { const last = el("small", { textContent: words }); $("#bots-side").append(el("li", { className: looks.length > 1 ? "on" : "" }, el("span", {}, ...looks.map(look => bot(look))), el("div", {}, el("b", { textContent: name }), last))); return last; };
const latest = side("Crew", "Fern, Brick and Pip", ...Object.values(CREW));
side("Fern", "Your afternoon is clear.", CREW.Fern); side("Brick", "I’d cut the second half.", CREW.Brick); side("Pip", "Two people are waiting.", CREW.Pip);
const chat = $("#chat"), typed = $("#typed"), send = $("#send"), board = $("#board");
let keys = null, turn = 0, letters = 0, answering = false, auto = true;

const say = (name, inside) => {
  const words = el("div", {}, el("span", { className: "who", textContent: name }), inside), row = el("li", {}, bot(CREW[name]), words);
  row.style.setProperty("--bot", COLORS[CREW[name].color]); return row;
};
chat.append(say("Brick", el("p", { className: "bubble theirs", textContent: "Ask us something you’re unsure about." })));
const trim = () => { while (chat.children.length > 1 && chat.firstChild.getBoundingClientRect().top < chat.getBoundingClientRect().top) chat.firstChild.remove(); };
async function answer() {
  if (answering) return;
  const { ask, say: lines } = TALKS[turn % TALKS.length];
  answering = send.disabled = true; auto = false; typed.textContent = ""; typed.dataset.hint = "The crew is answering"; letters = 0; turn++;
  chat.replaceChildren(el("li", { className: "me" }, el("p", { className: "bubble mine", textContent: ask })));
  for (const [name, words, task] of lines) {
    await wait(350);
    const bubble = el("p", { className: "bubble theirs" }, el("span", { className: "dots" }, el("i"), el("i"), el("i"))), row = say(name, bubble);
    if (!calm) { chat.append(row); trim(); await wait(850); }
    bubble.textContent = latest.textContent = words; if (calm) chat.append(row);
    if (task) { const add = el("button", { type: "button", textContent: "Add" }); add.setAttribute("aria-label", `Add to the list: ${task}`); add.onclick = () => { add.textContent = "Added"; add.disabled = true; }; row.lastChild.append(el("div", { className: "offer" }, el("span", { textContent: task }), add)); }
    trim();
  }
  answering = send.disabled = false; typed.dataset.hint = system ? "Hit any keys on your keyboard" : "Tap the keys below";
}
const CODES = { " ": "Space", "?": "Slash", ".": "Period", ",": "Comma" };
const codeOf = letter => CODES[letter] ?? (/[a-z]/i.test(letter) ? `Key${letter.toUpperCase()}` : "");
/** Any key writes the next letter of the question, so nobody has to think of one. */
function type(code) {
  const { ask } = TALKS[turn % TALKS.length];
  if (answering) { keys?.hit(board, code ?? ""); return; }
  keys?.hit(board, code ?? codeOf(ask[letters]));
  if (code === "Backspace") { letters = Math.max(0, letters - 1); typed.textContent = ask.slice(0, letters); return; }
  if (code === "Enter" && letters) { void answer(); return; }
  letters++; typed.textContent = ask.slice(0, letters);
  if (letters >= ask.length) { answering = true; setTimeout(() => { keys?.hit(board, "Enter", 1.5); answering = false; void answer(); }, calm ? 0 : 420); }
}
send.onclick = () => { keys?.hit(board, "Enter", 1.5); void answer(); };

let deskSeen = true;
new IntersectionObserver(([entry]) => { deskSeen = entry.isIntersecting; }, { threshold: .15 }).observe($("#desk"));
addEventListener("keydown", event => {
  if (!deskSeen || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
  const on = document.activeElement, busy = on && on !== document.body && on.matches("a, button, input, textarea, select, summary");
  if (event.key.length !== 1 && !["Backspace", "Enter"].includes(event.key)) return;
  // Space scrolls and buttons need their own keys, unless someone is in the middle of typing.
  if ((event.key === " " && !letters) || (busy && (event.key === " " || event.key === "Enter"))) return;
  event.preventDefault(); auto = false; type(event.code);
});

/* ---------- Bot maker ---------- */
const JOBS = {
  "Find the weak spot": "You’d be up at 3 AM six days a week. Sell at one Saturday market first, then decide.",
  "Plan my day": "Your evenings are free on Tuesday and Thursday. Use those for a business plan before you quit.",
  "Watch my email": "The landlord wrote back about the shop on Tuesday. They’re still waiting for your answer.",
};
const NAMES = { plain: "Plain", crinkly: "Crinkly", speckle: "Speckle", chrome: "Chrome", bubble: "Bubble wrap", round: "Circle", soft: "Soft square", pill: "Pill", triangle: "Triangle", hexagon: "Hexagon", star: "Star" };
const look = { texture: "bubble", shape: "star", color: "pink" }, star = bot(look, "Your bot");
let job = "Find the weak spot";
$("#star").append(star);
const PICKS = { job: Object.keys(JOBS), texture: ["bubble", "crinkly", "chrome", "speckle", "plain"], shape: ["star", "round", "soft", "pill", "triangle", "hexagon"], color: ["pink", "blue", "green", "purple", "orange", "red", "teal", "gray"] };
const dress = () => {
  star.dress(look); $(".maker").style.setProperty("--bot", COLORS[look.color]);
  for (const box of $$("[data-pick]")) for (const key of box.children) key.setAttribute("aria-pressed", String(key.value === (box.dataset.pick === "job" ? job : look[box.dataset.pick])));
};
const SHAPE = { star: "M12 2.500l2.900 5.900 6.500.9-4.700 4.600 1.100 6.500L12 17.300l-5.800 3.100 1.100-6.500L2.600 9.300l6.500-.9z", round: "M12 3a9 9 0 100 18 9 9 0 000-18z", soft: "M8 3.500h8A4.500 4.500 0 0120.500 8v8a4.500 4.500 0 01-4.500 4.500H8A4.500 4.500 0 013.500 16V8A4.500 4.500 0 018 3.500z", pill: "M8 7h8a5 5 0 010 10H8A5 5 0 018 7z", triangle: "M10.300 4.500a2 2 0 013.400 0l7 12a2 2 0 01-1.700 3H5a2 2 0 01-1.700-3z", hexagon: "M7.500 4h9l4.500 8-4.500 8h-9L3 12z" };
for (const box of $$("[data-pick]")) {
  const kind = box.dataset.pick;
  box.append(...PICKS[kind].map(value => {
    const key = el("button", { type: "button", value });
    if (kind === "color") { key.className = "icon"; key.append(el("i")); key.style.setProperty("--c", COLORS[value]); key.setAttribute("aria-label", value[0].toUpperCase() + value.slice(1)); }
    else if (kind === "shape") { key.className = "icon"; key.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${SHAPE[value]}"/></svg>`; key.setAttribute("aria-label", NAMES[value]); }
    else key.textContent = NAMES[value] ?? value;
    key.onclick = () => { if (kind === "job") { job = value; $("#opinion").textContent = JOBS[job]; } else look[kind] = value; dress(); };
    return key;
  }));
}
$("#opinion").textContent = JOBS[job]; dress();

/* ---------- The call ---------- */
const call = $("#call"), heard = [...$("#heard").children], hang = $("#hang");
let left = 760, listening = 0;
const listen = () => { clearInterval(listening); if (calm) return; heard.forEach((row, i) => row.classList.toggle("later", i > 0)); let next = 1; listening = setInterval(() => { if (next < heard.length) heard[next++].classList.remove("later"); else clearInterval(listening); }, 1500); };
if (!calm) heard.forEach((row, i) => row.classList.toggle("later", i > 0));
new IntersectionObserver(([entry], watch) => { if (entry.isIntersecting) { watch.disconnect(); listen(); } }, { threshold: .4 }).observe(call);
setInterval(() => { if (call.dataset.state !== "on") return; left = left > 1 ? left - 1 : 760; $("#clock").textContent = `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`; }, 1000);
hang.onclick = () => {
  const ended = call.dataset.state === "on"; call.dataset.state = ended ? "off" : "on";
  $("#heard").hidden = ended; $("#notes").hidden = !ended; $("#call-says").textContent = ended ? "Your notes are ready" : "West is taking notes"; hang.textContent = ended ? "Play it again" : "End call";
  if (!ended) { const add = $("[data-add]"); add.textContent = "Add"; add.disabled = false; listen(); }
};
$("[data-add]").onclick = event => { event.target.textContent = "Added"; event.target.disabled = true; };

/* ---------- The one key that sends ---------- */
const big = $("#bigsend"), letter = $("#letter");
big.onclick = () => { const back = "sent" in letter.dataset; if (back) delete letter.dataset.sent; else letter.dataset.sent = ""; $("#sent").textContent = back ? "Draft, waiting for you" : "Sent, because you pressed it"; big.setAttribute("aria-label", back ? "Send the sample reply" : "Put the sample reply back"); };

/* ---------- Keys ---------- */
for (const plan of $$(".plan-key")) plan.dataset.price = plan.querySelector("canvas").dataset.name;
keys = await openKeys();
if (keys) {
  const lean = (node, event) => { const box = node.getBoundingClientRect(); keys.lean(node, ((event.clientX - box.left) / box.width) * 2 - 1, ((event.clientY - box.top) / box.height) * 2 - 1); };
  for (const node of $$("canvas[data-keys=board]")) {
    // The keyboard at the top stands in front of the window, so it only takes what lands on a key.
    const ground = node === board ? $("#desk") : node, over = event => event.target.closest("button") ? null : keys.find(node, event);
    ground.addEventListener("pointermove", event => { if (event.pointerType !== "mouse") return; lean(node, event); ground.style.cursor = over(event)?.code ? "pointer" : ""; });
    ground.addEventListener("click", event => { const key = over(event); if (!key?.code) return; if (node === board) { auto = false; type(key.code); } else keys.hit(node, key.code); });
  }
  for (const button of [big, ...$$(".plan-key")]) {
    const node = button.querySelector("canvas"), down = () => keys.hold(node, true), up = () => keys.hold(node, false);
    button.addEventListener("pointermove", event => { if (event.pointerType === "mouse") lean(node, event); });
    button.addEventListener("pointerdown", down); for (const name of ["pointerup", "pointerleave", "pointercancel", "keyup", "blur"]) button.addEventListener(name, up);
    button.addEventListener("keydown", event => { if (["Enter", " "].includes(event.key) && !event.repeat) down(); });
  }
  // The last keyboard types by itself while it's on screen.
  let ending = false; new IntersectionObserver(([entry]) => { ending = entry.isIntersecting; }, { threshold: .3 }).observe($("#board2"));
  const words = "hello west "; let at = 0; setInterval(() => { if (ending && !keys.paused) keys.hit($("#board2"), codeOf(words[at++ % words.length]), .9); }, 420);
}
const pause = $("#still"), stop = on => { keys?.pause(on); pause.setAttribute("aria-pressed", String(on)); pause.textContent = on ? "Play motion" : "Pause motion"; document.getAnimations().forEach(one => { if (one instanceof CSSAnimation) { if (on) one.pause(); else one.play(); } }); };
pause.onclick = () => stop(pause.getAttribute("aria-pressed") !== "true"); if (calm || !keys) pause.hidden = true;

// The first question types itself. A visitor who starts typing takes over.
if (calm) void answer();
else (async () => { await wait(700); const { ask } = TALKS[0]; while (auto && letters < ask.length) { type(); await wait(ask[letters] === " " ? 95 : 65); } })();
