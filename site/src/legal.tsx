import { Logo } from "@west/shared/art/Logo";
import type { OWNER } from "@west/shared/core/owner";
import type { ReactNode } from "react";

type Owner = typeof OWNER;
/** Change this whenever the words below change. */
const UPDATED = "December 22, 2026";
const Out = ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>;
const Mail = ({ owner }: { owner: Owner }) => <a href={`mailto:${owner.email}`}>{owner.email}</a>;

interface Doc { title: string; about: string; body: (owner: Owner) => ReactNode }

export const DOCS = {
  privacy: {
    title: "Privacy policy",
    about: "What West keeps, what it sends, to whom, and how to delete it.",
    body: owner => (
      <>
        <p className="lead">West does its work on your computer. We run a small server for the free AI, and it doesn't keep what you write or say.</p>
        <h2>Who we are</h2>
        <p>West is run by {owner.name}, based in {owner.country}. We are responsible for the data described here. Write to <Mail owner={owner} /> about anything on this page.</p>
        <h2>What stays on your computer</h2>
        <p>Your tasks, reply drafts, meeting notes, chat, activity list and settings are in a file on your computer, locked with a key from your computer's keychain. Your sign-ins and API keys are locked the same way. We can't see any of it.</p>
        <h2>What is sent out</h2>
        <table>
          <thead><tr><th scope="col">When</th><th scope="col">What</th><th scope="col">Who gets it</th></tr></thead>
          <tbody>
            <tr><th scope="row">You use West's free AI</th><td>The text that request needs, such as one email or your notes, your first name and your language</td><td>Our server, run on Cloudflare. It isn't stored after the answer.</td></tr>
            <tr><th scope="row">You use your own AI</th><td>The same text</td><td>The company you chose: Anthropic, OpenAI, Google, xAI or OpenCode, or a server you entered yourself. Their privacy policy applies. It doesn't pass through us. AI that runs on your own computer, such as Ollama, keeps the text there unless you pick one of its cloud models.</td></tr>
            <tr><th scope="row">West joins a call</th><td>The call's sound, in short pieces</td><td>Our server, run on Cloudflare, which turns it into text and sends it back. Neither the sound nor the text is stored there.</td></tr>
            <tr><th scope="row">You connect an account</th><td>Requests to read your email, calendar, Notion or Linear, and replies you click Send on</td><td>Straight from your computer to that company, not through us</td></tr>
            <tr><th scope="row">You have West get an AI app for you</th><td>Your IP address, when it's downloaded and once a day after that to look for a newer one</td><td>npm, where the companies publish their apps. You can turn the daily check off in Settings.</td></tr>
            <tr><th scope="row">West looks for a new version</th><td>Your IP address. Nothing about you or your work.</td><td>GitHub, a few times a day. You can turn this off in Settings.</td></tr>
            <tr><th scope="row">You download West</th><td>Your IP address and browser type</td><td>Cloudflare and GitHub, which host the website and the files</td></tr>
          </tbody>
        </table>
        <p>Cloudflare <Out to="https://developers.cloudflare.com/workers-ai/platform/data-usage/">says</Out> it doesn't keep what its AI reads or writes for us and doesn't train AI with it.</p>
        <h2>What our server keeps</h2>
        <ul>
          <li>A scrambled ID for your copy of West, your plan, and how much AI and listening time you used each month. We need this to run the plans. It is deleted after about a year, or when you delete everything in the app.</li>
          <li>A scrambled form of your IP address, to stop abuse. It changes every day and is deleted after about two days.</li>
          <li>Technical logs of requests, which can include your IP address. Cloudflare deletes them after 7 days. What you write or say is never in them.</li>
        </ul>
        <p>The website counts visits with Cloudflare Web Analytics, which doesn't use cookies or follow you to other sites.</p>
        <h2>What we never do</h2>
        <p>We don't sell or share your data for advertising, show ads, or train AI with your data.</p>
        <h2>Gmail</h2>
        <p>If you sign in with Google, West reads your mail to draft replies and answer your questions, and sends a reply only when you click Send. West's use of information received from Google APIs follows the <Out to="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</Out>, including the Limited Use requirements.</p>
        <h2>Why we may use your data</h2>
        <p>If you are in the EU or UK: to give you what you asked for (our contract with you), to keep the service safe and working (our legitimate interest), and with your consent when you connect an account or send West into a call. You can take consent back by disconnecting. Cloudflare may process data in other countries under standard contract terms.</p>
        <h2>Other people in your calls and emails</h2>
        <p>West's name in a call always says that it's an AI. You are responsible for telling people that it takes notes and for getting their agreement where the law asks for it.</p>
        <h2>Your rights</h2>
        <p>You can delete everything in West under Settings, Your data. That also deletes what our server has about you. Depending on where you live you can also ask us for a copy of your data, to correct it, or to stop using it. Write to <Mail owner={owner} /> and we'll answer within 30 days. We can't look you up by name, so we may ask you to send the request from the app's computer. You can also complain to your data protection authority.</p>
        <h2>Children</h2>
        <p>West is for people who are 16 or older. We don't knowingly collect data from anyone younger. If you think we have, tell us and we'll delete it.</p>
        <h2>Changes</h2>
        <p>If we change something important, the app or the website will say so before it applies.</p>
      </>
    ),
  },
  terms: {
    title: "Terms of service",
    about: "The rules for using West.",
    body: owner => (
      <>
        <p className="lead">By using West you agree to these terms. If you don't agree, please don't use it.</p>
        <h2>Who can use West</h2>
        <p>You need to be at least 16. If you use West for a company, you need to be allowed to agree for it.</p>
        <h2>What West does</h2>
        <p>West drafts email replies, sorts notes, keeps a task list, answers questions from accounts you connect and can sit in calls to take notes. It is an early version and will change.</p>
        <h2>AI makes mistakes</h2>
        <p>Read what West writes before you use it. It can be wrong or leave things out. Don't rely on it for medical, legal or financial decisions.</p>
        <h2>Your part</h2>
        <ul>
          <li>Only connect accounts that are yours or that you're allowed to use.</li>
          <li>Before West joins a call, tell the people in it, and get their agreement where the law asks for it.</li>
          <li>Follow the rules of the services you connect, including your own AI plan, Google Meet and Zoom.</li>
          <li>Don't use West to break the law, harass people, send spam, or get around its limits.</li>
          <li>Don't put patient information into West unless Health information mode is on and you have the agreements you need. See <a href="/health">West and HIPAA</a>.</li>
        </ul>
        <h2>What is yours</h2>
        <p>Your text and files stay yours, and so does what West writes for you, as far as the law allows. We only use them to give you the answer you asked for. West's name, logo and artwork are ours. The app contains <a href="/licenses.txt">open source software</a> under its own licenses.</p>
        <h2>Plans and paying</h2>
        <p>The Free plan costs nothing. Paid plans aren't open yet. When they open, you will see the full price, any tax, and when it renews before you pay. Cancelling will be as easy as signing up. See our <a href="/refunds">refund policy</a>.</p>
        <h2>Ending it</h2>
        <p>You can stop any time: delete everything in Settings and remove the app. We can stop someone who breaks these terms or puts others at risk.</p>
        <h2>If something goes wrong</h2>
        <p>We provide West as it is and can't promise that it always works or is always right. As far as the law allows, we aren't responsible for indirect losses such as lost profit or data, and our total responsibility is limited to what you paid us in the last 12 months, or 50 US dollars if that is more. Nothing here limits rights that the law says can't be limited, such as your rights as a consumer.</p>
        <h2>Law</h2>
        <p>The laws of {owner.country}, and of the state where West's owner lives, apply. If you are a consumer, you also keep the protection of the law where you live.</p>
        <h2>Contact</h2>
        <p>West is run by {owner.name}, based in {owner.country}. Write to <Mail owner={owner} />.</p>
      </>
    ),
  },
  refunds: {
    title: "Refund policy",
    about: "Your money back within 14 days.",
    body: owner => (
      <>
        <p className="lead">If a paid plan isn't for you, ask within 14 days of paying and you get all of it back. You don't have to say why.</p>
        <p>Paid plans aren't open yet, so nobody has been charged. This applies from the day they open.</p>
        <h2>How to ask</h2>
        <p>Write to <Mail owner={owner} /> from the address on your receipt. We send the money back to the card you paid with within 10 days.</p>
        <h2>After 14 days</h2>
        <p>You can cancel any time and keep your plan until the end of the time you paid for. If West was broken for you and we couldn't fix it, write to us anyway.</p>
        <h2>Renewals</h2>
        <p>If a plan renewed and you didn't mean it to, ask within 14 days of the renewal and you get that payment back.</p>
        <p>This is on top of any rights the law gives you.</p>
      </>
    ),
  },
  cookies: {
    title: "Cookie policy",
    about: "This website doesn't set cookies.",
    body: owner => (
      <>
        <p className="lead">This website doesn't set cookies and doesn't track you, so there is no cookie banner to click away.</p>
        <h2>What it remembers</h2>
        <p>If you change the language or the look, your browser remembers two words: <code>lang</code> and <code>look</code>. They stay in your browser, are never sent to us, and are only there because you asked for them. Clearing this site's data in your browser removes them.</p>
        <h2>Counting visits</h2>
        <p>Cloudflare Web Analytics counts visits without cookies and without recognizing you on other sites.</p>
        <h2>If this changes</h2>
        <p>If we ever add something that needs your consent, it stays off until you say yes. Questions go to <Mail owner={owner} />.</p>
      </>
    ),
  },
  health: {
    title: "West and HIPAA",
    about: "What West does for people who work with patient information, and what they still have to do.",
    body: owner => (
      <>
        <p className="lead">No app can make you HIPAA compliant by itself, and West doesn't claim to. Health information mode keeps patient information away from us, so that you only need agreements with companies that sign them.</p>
        <h2>What the mode does</h2>
        <ul>
          <li>West's own AI and call listening are off, so patient information never reaches our server.</li>
          <li>Only Claude or OpenAI can be used, with your own API key, and only after you confirm that you have a signed agreement.</li>
          <li>Notion, Linear and joining calls are off.</li>
          <li>Finished mail, notes and chat are deleted after 30 days, unless you choose another time.</li>
          <li>You can save a list of every time West read an account or sent text to an AI. It never contains the text.</li>
          <li>Everything West keeps is locked with a key from your computer's keychain.</li>
        </ul>
        <h2>What you need to do first</h2>
        <ol>
          <li><b>Sign a business associate agreement (BAA) with your AI company.</b> <Out to="https://support.claude.com/en/articles/8114513-business-associate-agreements-baa-for-commercial-customers">Anthropic</Out> and <Out to="https://help.openai.com/en/articles/20001069-hipaa-eligible-products-and-functionality">OpenAI</Out> offer them for their APIs, with conditions such as not keeping your data. Personal Claude and ChatGPT plans aren't covered.</li>
          <li><b>Have a BAA with your email and calendar company.</b> Personal Gmail, iCloud and Outlook accounts don't come with one.</li>
          <li><b>Protect the computer.</b> Turn on disk encryption, use your own login and a strong password, and let the screen lock by itself.</li>
          <li><b>Do your own risk assessment</b> and add West to it. Ask your compliance officer or lawyer before you start.</li>
        </ol>
        <h2>Do you need a BAA with us?</h2>
        <p>The US health department <Out to="https://www.hhs.gov/hipaa/for-professionals/faq/256/is-software-vendor-business-associate/index.html">says</Out> that a software company that has no access to patient information isn't a business associate. With the mode on, West is built so that we have none. We don't sign BAAs today. If your rules ask for one, West isn't right for you yet.</p>
        <p>Don't send patient information to <Mail owner={owner} />. This page isn't legal advice.</p>
      </>
    ),
  },
} satisfies Record<string, Doc>;

export function Legal({ id, owner }: { id: keyof typeof DOCS; owner: Owner }) {
  const doc: Doc = DOCS[id];
  return (
    <div className="legal">
      <header><a className="brand" href="/"><Logo size={27} /></a></header>
      <main>
        <h1>{doc.title}</h1>
        <p className="legal-date">Last changed on {UPDATED}</p>
        {doc.body(owner)}
      </main>
      <footer className="foot"><LegalLinks /></footer>
    </div>
  );
}

export const Lost = () => (
  <div className="legal">
    <header><a className="brand" href="/"><Logo size={27} /></a></header>
    <main><h1>This page doesn't exist</h1><p><a href="/">Go to West's home page</a></p></main>
    <footer className="foot"><LegalLinks /></footer>
  </div>
);

export const LegalLinks = () => <nav aria-label="Legal">{(Object.keys(DOCS) as (keyof typeof DOCS)[]).map(id => <a key={id} href={`/${id}`}>{DOCS[id].title}</a>)}<a href="/licenses.txt">Open source</a></nav>;
