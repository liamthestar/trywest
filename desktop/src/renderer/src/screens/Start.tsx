import { Logo } from "@west/shared/art/Logo";
import { LEGAL_READY } from "@west/shared/core/owner";
import { Press } from "@west/shared/ui/Press";
import { Switch } from "@west/shared/ui/uilib/switch/switch";
import { TextField } from "@west/shared/ui/uilib/text-field/text-field";
import { useState } from "react";
import { useWest } from "../lib/west";
import { Connect } from "../parts/Connect";
import { LanguageMenu } from "../parts/LanguageMenu";

/** The first minute: where we are, what to call you, and who does the thinking. */
export function Start() {
  const { state, t } = useWest();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(state.settings.name);
  const finish = () => window.west.act({ type: "settings", patch: { onboarded: true } });
  return (
    <main className="start">
      <form
        className="start-card"
        onSubmit={event => {
          event.preventDefault();
          if (step === 1) window.west.act({ type: "settings", patch: { name: name.trim() } });
          if (step === 2) finish(); else setStep(step + 1);
        }}
      >
        <div className="start-logo"><Logo bare size={step === 2 ? 48 : 64} /></div>
        {step === 0 && <><h1 className="words">{t("start.where")}</h1><LanguageMenu /></>}
        {step === 1 && <div className="words"><h1>{t("start.hi")}</h1><p>{t("start.what")}</p><TextField label={t("set.name")} size="lg" value={name} onChange={event => setName(event.target.value)} maxLength={60} autoFocus autoComplete="given-name" /></div>}
        {step === 2 && <div className="words"><h1>{t("start.brain")}</h1><Connect /><Switch checked={state.settings.openAtLogin} onCheckedChange={openAtLogin => window.west.act({ type: "settings", patch: { openAtLogin } })}>{t("set.login")}</Switch></div>}
        <footer className="row words">
          <span className="steps" aria-hidden="true">{[0, 1, 2].map(i => <i key={i} data-on={i <= step || undefined} />)}</span>
          {step > 0 && <button type="button" className="link" onClick={() => setStep(step - 1)}>{t("start.back")}</button>}
          <Press type="submit">{t(step === 2 ? "start.go" : "start.next")}</Press>
        </footer>
        {step === 2 && LEGAL_READY && <p className="start-legal words">{t("legal.agree", { terms: "\u0001", privacy: "\u0002" }).split(/([\u0001\u0002])/).map((part, i) => part === "\u0001" || part === "\u0002" ? <button key={i} type="button" className="link inline" onClick={() => window.west.openLegal(part === "\u0001" ? "terms" : "privacy")}>{t(part === "\u0001" ? "legal.terms" : "legal.privacy")}</button> : part)}</p>}
      </form>
    </main>
  );
}
