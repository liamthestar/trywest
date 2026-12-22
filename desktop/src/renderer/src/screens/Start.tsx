import { Scene } from "@west/shared/art/Scene";
import { West } from "@west/shared/art/West";
import { Press } from "@west/shared/ui/Press";
import { TextField } from "@west/shared/ui/uilib/text-field/text-field";
import { useState } from "react";
import { useWest } from "../lib/west";
import { Connect } from "../parts/Connect";
import { Trip } from "../parts/Trip";

/** The first minute: where we are, what to call you, and who does the thinking. */
export function Start() {
  const { state, t } = useWest();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(state.settings.name);
  const finish = () => window.west.act({ type: "settings", patch: { onboarded: true } });
  return (
    <main className="start">
      <div className="start-sky"><Scene place="newyork" /></div>
      <form
        className="start-card"
        onSubmit={event => {
          event.preventDefault();
          if (step === 1) window.west.act({ type: "settings", patch: { name: name.trim() } });
          if (step === 2) finish(); else setStep(step + 1);
        }}
      >
        <West className="start-west" size={step === 2 ? 110 : 150} mood={step === 1 && name.trim() ? "cheer" : "happy"} />
        {step === 0 && <><h1 className="words">{t("start.where")}</h1><Trip /></>}
        {step === 1 && <div className="words"><h1>{t("start.hi")}</h1><p>{t("start.what")}</p><TextField label={t("set.name")} size="lg" value={name} onChange={event => setName(event.target.value)} maxLength={60} autoFocus autoComplete="given-name" /></div>}
        {step === 2 && <div className="words"><h1>{t("start.brain")}</h1><Connect /></div>}
        <footer className="row words">
          <span className="steps" aria-hidden="true">{[0, 1, 2].map(i => <i key={i} data-on={i <= step || undefined} />)}</span>
          {step > 0 && <button type="button" className="link" onClick={() => setStep(step - 1)}>{t("start.back")}</button>}
          <Press type="submit">{t(step === 2 ? "start.go" : "start.next")}</Press>
        </footer>
      </form>
    </main>
  );
}
