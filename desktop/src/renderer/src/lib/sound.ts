import type { SoundId } from "@west/shared/core/types";

let audio: AudioContext | null = null;

function note(at: number, from: number, to: number, seconds: number, type: OscillatorType, volume: number) {
  const tone = audio!.createOscillator(), gain = audio!.createGain();
  tone.type = type;
  tone.frequency.setValueAtTime(from, at);
  tone.frequency.exponentialRampToValueAtTime(to, at + seconds * 0.6);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  tone.connect(gain).connect(audio!.destination);
  tone.start(at);
  tone.stop(at + seconds);
}

/** Small sounds made on the spot, so there are no files to load. */
export function play(sound: SoundId): void {
  if (sound === "off") return;
  audio ??= new AudioContext();
  const now = audio.currentTime + 0.01;
  if (sound === "pop") note(now, 320, 760, 0.13, "sine", 0.22);
  if (sound === "marimba") [523.25, 659.25, 783.99].forEach((f, i) => { note(now + i * 0.075, f, f, 0.32, "sine", 0.18); note(now + i * 0.075, f * 4, f * 4, 0.07, "sine", 0.05); });
  if (sound === "bell") [1046.5, 1396.9].forEach((f, i) => { note(now + i * 0.09, f, f, 0.9, "sine", 0.1); note(now + i * 0.09, f * 2.76, f * 2.76, 0.4, "sine", 0.03); });
}
