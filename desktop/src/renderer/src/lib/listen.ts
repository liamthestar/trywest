import { useEffect } from "react";

const PIECE = 20_000;
/** Below this, a piece is silence and isn't sent anywhere. */
const LOUD = 0.012;

/** Turns the call's sound into short pieces and hands each to the main process, which has it written down. */
async function listen(): Promise<() => Promise<void>> {
  // The main process answers this with West's seat only, never with the screen.
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
  for (const track of stream.getVideoTracks()) track.enabled = false;
  const sound = new MediaStream(stream.getAudioTracks());
  const context = new AudioContext(), meter = context.createAnalyser();
  context.createMediaStreamSource(sound).connect(meter);
  const wave = new Float32Array(meter.fftSize);
  let loudest = 0, stopped = false, recorder: MediaRecorder, timer = 0, last: Promise<void> = Promise.resolve();
  const watch = window.setInterval(() => { meter.getFloatTimeDomainData(wave); for (const value of wave) loudest = Math.max(loudest, Math.abs(value)); }, 100);
  const record = () => {
    loudest = 0;
    const mine = new MediaRecorder(sound, { mimeType: "audio/webm;codecs=opus", audioBitsPerSecond: 32_000 });
    recorder = mine;
    mine.ondataavailable = event => {
      if (loudest < LOUD || event.data.size === 0) return;
      const before = last;
      last = event.data.arrayBuffer().then(async piece => { await before; await window.west.heard(piece); }).catch(() => {});
    };
    mine.onstop = () => { if (!stopped) record(); };
    mine.start();
    timer = window.setTimeout(() => mine.stop(), PIECE);
  };
  record();
  return async () => {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer); clearInterval(watch);
    await new Promise<void>(resolve => { recorder.addEventListener("stop", () => setTimeout(resolve, 0), { once: true }); if (recorder.state === "inactive") resolve(); else recorder.stop(); });
    for (const track of stream.getTracks()) track.stop();
    await context.close();
    await last;
  };
}

declare global { interface Window { westListen?: () => Promise<boolean>; westFinish?: () => Promise<void> } }

/** The main process starts and ends listening, since only it knows whether West has a seat. */
export function useListening() {
  useEffect(() => {
    let stop: (() => Promise<void>) | null = null;
    window.westListen = async () => { stop ??= await listen(); return true; };
    window.westFinish = async () => { const end = stop; stop = null; await end?.(); };
    return () => { void window.westFinish?.(); delete window.westListen; delete window.westFinish; };
  }, []);
}
