const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
/** Shows new words, and lets them settle in. */
const put = (node, words) => { node.textContent = words; node.classList.remove("fresh"); void node.offsetWidth; node.classList.add("fresh"); };

/* ---------- The demo at the top. All of it is sample data. ---------- */
const SCENES = {
  price: {
    pic: "clay-desk", alt: "A grey desk with a lamp", title: "Grey desk", was: "$240", now: "$189", chip: "↓ $51", spoken: "Down $51", time: "8:30 AM",
    yes: "Help me decide", no: "Keep watching",
    ask: {
      Claude: "That’s $11 under your budget. Keep it or wait for less?",
      ChatGPT: "It was $240 and now it’s $189, so it fits your $200. Take it, or wait?",
      Gemini: "It’s grey, under 140 cm and $11 under your budget. Want to take it?",
      Grok: "$51 off and under budget. Holding out for less, or is this the one?",
    },
    done: "It fits. You said $200, grey and under 140 cm.",
    wait: "Okay. I’ll keep checking every 30 minutes.",
  },
  listing: {
    pic: "clay-flat", alt: "A small block of flats", title: "Park View, two beds", now: "$1,780", chip: "New", time: "2:30 PM",
    yes: "Draft a message", no: "Not this one",
    ask: {
      Claude: "This one has the balcony you wanted. Draft a message to the agent?",
      ChatGPT: "Two beds and a balcony, like you asked. Shall I write to the agent for you to send?",
      Gemini: "This matches your list: two beds, a balcony. Want a message ready to send?",
      Grok: "Balcony, two beds, listed just now. Want a message before someone else writes one?",
    },
    done: "“Hello, is the Park View flat still available? I could visit on Thursday after 5.” The draft is in your chat. You send it.",
    wait: "Okay. I’ll keep checking for new ones.",
  },
  brief: {
    pic: "dawn-1000", alt: "Sunrise over green hills", title: "Tuesday", now: "3 things", chip: "Ready", time: "8:00 AM",
    yes: "Draft the reply", no: "I’ll reply",
    ask: {
      Claude: "Three meetings, the first at 10:00. The desk fell to $189. A client is waiting for a reply. Shall I draft it?",
      ChatGPT: "You have three meetings from 10:00, a cheaper desk and one client waiting. Want me to start on the reply?",
      Gemini: "First meeting at 10:00, two more after. The desk is $189 now. A client needs an answer. Draft one?",
      Grok: "Three meetings, one cheaper desk, one client waiting. Start with the client?",
    },
    done: "“Thanks for waiting. The new dates work for us. I’ll send the updated plan by Friday.” The draft is in your chat. You send it.",
    wait: "Done. The next brief is tomorrow at 8:00.",
  },
};
const MOODS = { ask: ["clay-waiting", "Waiting for you"], done: ["clay-success", "Finished"], wait: ["clay-listening", "Still watching"] };

{
  const tabs = $$("#demo [role=tab]"), bots = $$("#demo .bot");
  let scene = "price", bot = "Claude", step = "ask";
  const draw = (focus = false) => {
    const s = SCENES[scene], [mood, status] = MOODS[step], own = step !== "wait";
    tabs.forEach(tab => { const on = tab.dataset.scene === scene; tab.setAttribute("aria-selected", on); tab.tabIndex = on ? 0 : -1; if (on) $("#demo-panel").setAttribute("aria-labelledby", tab.id); });
    bots.forEach(pill => pill.setAttribute("aria-pressed", pill.textContent === bot));
    const pic = $("#demo-pic"); if (!pic.src.endsWith(`/${s.pic}.webp`)) { pic.src = `art/${s.pic}.webp`; pic.alt = s.alt; }
    $("#demo-title").textContent = s.title; $("#demo-time").textContent = s.time;
    $("#demo-was").hidden = !s.was; $("#demo-was s").textContent = s.was ?? "";
    $("#demo-now").textContent = s.now; $("#demo-chip").textContent = s.chip; $("#demo-chip-spoken").textContent = s.spoken ?? "";
    const face = $("#demo-west"); if (!face.src.endsWith(`/${mood}.webp`)) face.src = `art/${mood}.webp`;
    $("#demo-status").textContent = status; $("#demo-status").dataset.tone = step;
    $("#demo-by").textContent = own ? `West, with ${bot}` : "West";
    put($("#demo-say"), step === "ask" ? s.ask[bot] : s[step]);
    $("#demo-go").hidden = step !== "ask"; $("#demo-over").hidden = step === "ask";
    $("#demo-yes").textContent = s.yes; $("#demo-no").textContent = s.no;
    if (focus) $("#demo-say").focus({ preventScroll: true });
  };
  const map = relief.of("demo-map"), ground = { price: "free", listing: "listing", brief: "dawn" };
  const choose = tab => { scene = tab.dataset.scene; step = "ask"; draw(); map?.paint(ground[scene]); };
  tabs.forEach((tab, i) => {
    tab.onclick = () => choose(tab);
    tab.onkeydown = event => {
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[event.key];
      if (to === undefined) return;
      event.preventDefault(); const next = tabs.at(to % tabs.length); choose(next); next.focus();
    };
  });
  bots.forEach(pill => { pill.onclick = () => { bot = pill.textContent; step = "ask"; draw(); }; });
  $("#demo-yes").onclick = () => { step = "done"; draw(true); };
  $("#demo-no").onclick = () => { step = "wait"; draw(true); };
  $("#demo-again").onclick = () => { step = "ask"; draw(true); };
  // The other pictures are fetched once someone shows interest, so switching doesn't flash.
  $("#demo").addEventListener("pointerenter", () => ["clay-success", "clay-listening", "clay-flat", "dawn-1000"].forEach(name => { new Image().src = `art/${name}.webp`; }), { once: true });
}

/* ---------- Small buttons that answer when pressed. ---------- */
$$("[data-on]").forEach(button => {
  const off = button.textContent;
  button.onclick = () => { const on = button.getAttribute("aria-pressed") !== "true"; button.setAttribute("aria-pressed", on); button.textContent = on ? button.dataset.on : off; };
});

/* ---------- Shared memory: change a line, delete it, bring it back. ---------- */
{
  const list = $("#facts"), undo = $("#facts-undo"), note = $("#facts-note"), count = $("#facts-count");
  let gone = null;
  const recount = () => { const n = list.children.length; count.textContent = n === 1 ? "1 thing" : `${n} things`; };
  const finish = (fact, keep) => {
    const input = fact.querySelector("input"); if (!input) return;
    const text = fact.querySelector(".text"), words = input.value.trim(), changed = keep && words && words !== text.textContent;
    if (changed) { text.textContent = words; fact.querySelector(".by").textContent = "Changed by you"; note.textContent = "Changed. Every bot reads the new line."; }
    input.remove(); text.hidden = false;
  };
  list.addEventListener("click", event => {
    const button = event.target.closest("button"), fact = event.target.closest(".fact"); if (!button) return;
    if (button.dataset.do === "edit") {
      if (fact.querySelector("input")) return finish(fact, true);
      const text = fact.querySelector(".text"), input = Object.assign(document.createElement("input"), { value: text.textContent, maxLength: 80, className: "w-full rounded-lg border border-ink/20 bg-page px-2 py-1 text-[16px]" });
      input.setAttribute("aria-label", "Change this line");
      input.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); finish(fact, true); } if (e.key === "Escape") finish(fact, false); if (e.key === "Enter" || e.key === "Escape") button.focus(); };
      input.onblur = () => setTimeout(() => finish(fact, true), 120);
      text.hidden = true; text.after(input); input.select();
    } else {
      gone = { fact, before: fact.nextElementSibling }; fact.remove(); recount();
      note.textContent = "Deleted. No bot can read it now."; undo.hidden = false; undo.focus();
    }
  });
  undo.onclick = () => { list.insertBefore(gone.fact, gone.before?.isConnected ? gone.before : null); undo.hidden = true; note.textContent = "It’s back."; recount(); };
}

/* ---------- A bot asks first. ---------- */
{
  const answers = { yes: ["clay-success-240", "Scout is watching it now. You can stop it whenever you like."], no: ["clay-idle-240", "Okay. Scout won’t watch that page."] };
  const say = answer => {
    const [pic, words] = answers[answer] ?? ["clay-waiting-240", "Scout wants to look out for a lower price."];
    $("#ask-pic").src = `art/${pic}.webp`; put($("#ask-say"), words);
    $("#ask-go").hidden = Boolean(answer); $("#ask-back").hidden = !answer; (answer ? $("#ask-back") : $("#ask-yes")).focus();
  };
  $("#ask-yes").onclick = () => say("yes"); $("#ask-no").onclick = () => say("no"); $("#ask-back").onclick = () => say("");
}

/* ---------- Prices, and the list for the plans that aren't open. ---------- */
$$("[data-pay]").forEach(button => {
  button.onclick = () => {
    const yearly = button.dataset.pay === "year";
    for (const view of relief.views.values()) if ("price" in view.canvas.dataset) view.jump(yearly ? 5 : 3);
    $$("[data-pay]").forEach(other => other.setAttribute("aria-pressed", other === button));
    $$("[data-month]").forEach(price => put(price, yearly ? price.dataset.year : price.dataset.month));
    $$("[data-per]").forEach(per => { per.textContent = yearly ? "a year, planned" : "a month, planned"; });
  };
});
$$("[data-plan]").forEach(button => {
  button.onclick = () => { $("#plan").value = button.dataset.plan; $("#join").scrollIntoView({ block: "center" }); $("#email").focus({ preventScroll: true }); };
});
$("#join").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget, status = $("#join-status"), button = form.querySelector("[type=submit]");
  button.disabled = true; status.textContent = "Saving…";
  try {
    const answer = await fetch("/w/list", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: $("#email").value, plan: $("#plan").value }) });
    const said = await answer.json();
    status.textContent = answer.ok ? "You’re on the list. We’ll email you once, when it opens." : said.error;
    if (answer.ok) form.reset();
  } catch { status.textContent = "That didn’t send. Check your connection and try again."; }
  button.disabled = false;
});

/* ---------- The menu on phones closes once a link is used. ---------- */
$("#menu").addEventListener("click", event => { if (event.target.closest("a")) $("#menu").hidePopover(); });

/* ---------- The ground beside the four steps: bare, then colored, then it moves, then it settles. ---------- */
{
  const ground = relief.of("how-ground"), steps = $$(".step"), looks = [
    { mono: 1, peak: 0, rise: .8, turn: .5 }, { mono: 0, peak: 0, rise: .8, turn: 1.2 }, { mono: 0, peak: 1, rise: 1.05, turn: 2.1 }, { mono: 0, peak: .55, rise: .85, turn: 2.9 },
  ];
  const show = now => { steps.forEach((step, i) => step.classList.toggle("now", i === now)); if (ground) { Object.assign(ground.goal, looks[now]); if (now === 2) ground.jump(3); relief.wake(); } };
  show(0);
  const watch = new IntersectionObserver(all => { for (const one of all) if (one.isIntersecting) show(Number(one.target.dataset.step)); }, { rootMargin: "-55% 0px -44% 0px" });
  steps.forEach(step => watch.observe(step));
}

/* ---------- Anyone can stop the motion. ---------- */
{
  const button = $("#still"), tell = () => { button.setAttribute("aria-pressed", relief.paused); button.textContent = relief.paused ? "Play motion" : "Pause motion"; };
  button.onclick = () => { relief.pause(!relief.paused); tell(); }; tell();
}
