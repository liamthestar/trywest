import { useEffect, useRef, useState } from "react";
import type { SidekickState } from "../../../bridge";

export function useSidekick(): SidekickState | null {
  const [state, setState] = useState<SidekickState | null>(null);
  useEffect(() => {
    const stop = window.west.onSidekick(setState);
    void window.west.sidekick().then(first => setState(now => now ?? first));
    return stop;
  }, []);
  return state;
}

/** Louder than this is somebody talking. */
const LOUD = 0.02;
const PAUSE = 1_500, NOBODY = 9_000, LONGEST = 60_000;

/** Records until the person stops talking, then hands the sound over. Level is 0 to 1, for the little meter. */
export function useMicrophone(turn: number | null, onLevel: (level: number) => void) {
  const level = useRef(onLevel);
  level.current = onLevel;
  useEffect(() => {
    if (turn === null) return;
    let over = false, end = () => { over = true; };
    void (async () => {
      let stream: MediaStream;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch { if (!over) window.west.sidekickNoMic(); return; }
      const close = () => { for (const track of stream.getTracks()) track.stop(); };
      if (over) { close(); return; }
      const context = new AudioContext(), meter = context.createAnalyser(), wave = new Float32Array(meter.fftSize), began = Date.now();
      context.createMediaStreamSource(stream).connect(meter);
      const recorder = new MediaRecorder(stream, { mimeType: "audio/webm;codecs=opus", audioBitsPerSecond: 32_000 }), parts: Blob[] = [];
      let spoke = 0, first = 0, send = false;
      recorder.ondataavailable = event => { parts.push(event.data); };
      recorder.onstop = () => {
        clearInterval(watch); close(); void context.close(); level.current(0);
        if (!send) return;
        if (!spoke) window.west.sidekickSaid(null);
        else void new Blob(parts).arrayBuffer().then(sound => window.west.sidekickSaid(sound));
      };
      const finish = () => { if (recorder.state === "inactive") return; send = true; recorder.stop(); };
      const watch = setInterval(() => {
        meter.getFloatTimeDomainData(wave);
        const loud = Math.sqrt(wave.reduce((sum, value) => sum + value * value, 0) / wave.length), now = Date.now();
        level.current(Math.min(1, loud * 9));
        if (loud > LOUD) { first ||= now; if (now - first > 150) spoke = now; }
        if (spoke ? now - spoke > PAUSE : now - began > NOBODY) finish();
        if (now - began > LONGEST) finish();
      }, 60);
      const stop = window.west.onSidekickFinish(finish);
      end = () => { over = true; stop(); if (recorder.state !== "inactive") recorder.stop(); };
      recorder.start();
    })();
    return () => end();
  }, [turn]);
}

let speaker: AudioContext | null = null;

/** Says one line and resolves when it's over. Without a voice it waits as long as reading takes. */
async function say(line: string, sound: Promise<ArrayBuffer | null>, lang: string, voice: boolean, signal: AbortSignal): Promise<void> {
  const until = (start: (done: () => void) => () => void) => new Promise<void>(resolve => {
    if (signal.aborted) { resolve(); return; }
    let stop = () => {};
    const done = () => { signal.removeEventListener("abort", cancel); resolve(); };
    const cancel = () => { stop(); done(); };
    signal.addEventListener("abort", cancel, { once: true });
    stop = start(done);
  });
  const read = () => until(done => { const timer = setTimeout(done, 1200 + line.length * 45); return () => clearTimeout(timer); });
  if (!voice) return read();
  const data = await sound;
  if (signal.aborted) return;
  if (data) {
    speaker ??= new AudioContext();
    const context = speaker, buffer = await context.decodeAudioData(data).catch(() => null);
    if (buffer) return until(done => {
      const source = context.createBufferSource();
      source.buffer = buffer; source.connect(context.destination); source.onended = done; source.start();
      return () => source.stop();
    });
  }
  // Only voices that live on this computer: others would send the words to their maker.
  const own = speechSynthesis.getVoices().filter(v => v.localService && v.lang.toLowerCase().startsWith(lang));
  if (!own.length) return read();
  return until(done => {
    const words = new SpeechSynthesisUtterance(line);
    words.voice = own.find(v => v.default) ?? own[0]!; words.lang = words.voice.lang; words.onend = done; words.onerror = done;
    speechSynthesis.speak(words);
    return () => speechSynthesis.cancel();
  });
}

/** Talks through the answer, one place at a time. */
export function useTalking(state: SidekickState | null, lang: string, voice: boolean) {
  const turn = state?.status === "talking" ? state.turn : null, answer = state?.answer ?? null;
  const settings = useRef({ lang, voice });
  settings.current = { lang, voice };
  useEffect(() => {
    if (turn === null || !answer) return;
    const stop = new AbortController(), { lang, voice } = settings.current;
    void (async () => {
      const lines = [answer.say, ...answer.points.map(point => point.say)];
      const fetchLine = (i: number) => { const line = lines[i]; return voice && line ? window.west.sidekickVoice(line).catch(() => null) : Promise.resolve(null); };
      let next = fetchLine(0);
      for (const [i, line] of lines.entries()) {
        const sound = next;
        // The next line is fetched while this one plays, so there is no gap.
        next = sound.then(() => (stop.signal.aborted ? null : fetchLine(i + 1)));
        if (i > 0) window.west.sidekickStep(i - 1);
        await say(line, sound, lang, voice, stop.signal);
        if (stop.signal.aborted) return;
      }
      window.west.sidekickDo("done");
    })();
    return () => stop.abort();
    // One answer is said once, whatever else changes meanwhile.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn]);
}
