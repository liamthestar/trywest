import { contextBridge } from "electron";

/** Runs in the call's page before anything else does. The page gets a camera that shows West's logo and a silent microphone. */
const seat = JSON.parse(decodeURIComponent(process.argv.find(arg => arg.startsWith("--west-seat="))!.slice(12))) as { name: string; line: string };

contextBridge.executeInMainWorld({
  args: [seat.name, seat.line],
  func: (name: string, line: string) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1280; canvas.height = 720;
    const c = canvas.getContext("2d")!;
    const born = performance.now();
    /** A box with its own four corners, as the logo's CSS draws it. */
    const box = (x: number, y: number, w: number, h: number, bottomRight: [number, number], bottomLeft: [number, number]) => {
      c.moveTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w, y + h - bottomRight[1]);
      c.ellipse(x + w - bottomRight[0], y + h - bottomRight[1], bottomRight[0], bottomRight[1], 0, 0, Math.PI / 2);
      c.lineTo(x + bottomLeft[0], y + h);
      c.ellipse(x + bottomLeft[0], y + h - bottomLeft[1], bottomLeft[0], bottomLeft[1], 0, Math.PI / 2, Math.PI);
      c.closePath();
    };
    const turned = (x: number, y: number, degrees: number, draw: () => void) => { c.save(); c.translate(x, y); c.rotate((degrees * Math.PI) / 180); c.translate(-x, -y); c.beginPath(); draw(); c.fill(); c.restore(); };
    const draw = () => {
      const t = (performance.now() - born) / 1000;
      c.fillStyle = "#f4f4f5"; c.fillRect(0, 0, 1280, 720);
      // Every six seconds the logo hops, and its sun dips and comes back up.
      const beat = t % 6, up = beat < 0.9 ? Math.sin((beat / 0.9) * Math.PI) : 0;
      const squash = beat < 0.12 || (beat > 0.86 && beat < 1.1) ? 0.05 : 0;
      const arrive = Math.min(1, t / 0.7), pop = 1 - Math.pow(1 - arrive, 3) * Math.cos(arrive * 7);
      const sun = 0.23 + 0.1 * Math.max(0, Math.sin(((t % 6) - 2.4) / 1.6 * Math.PI)) * (beat > 2.4 && beat < 4 ? 1 : 0);
      c.save();
      c.translate(640, 330 - up * 34); c.rotate(-0.05 * up); c.scale(300 * pop * (1 + squash), 300 * pop * (1 - squash)); c.translate(-0.5, -0.385);
      c.fillStyle = "#ff7a1a"; c.beginPath(); c.arc(0.265, sun, 0.207, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#111113";
      turned(0.275, 0.52, -5, () => box(-0.01, 0.29, 0.57, 0.46, [0.28, 0.36], [0.25, 0.31]));
      turned(0.715, 0.38, 3, () => box(0.43, 0.01, 0.57, 0.74, [0.28, 0.33], [0.3, 0.4]));
      // The gap in the U starts above it, so no edge is left across the top.
      c.fillStyle = "#f4f4f5";
      turned(0.715, 0.38, 3, () => box(0.61, -0.02, 0.225, 0.57, [0.112, 0.13], [0.112, 0.2]));
      c.restore();
      c.textAlign = "center"; c.fillStyle = "#111113"; c.font = "600 46px system-ui, sans-serif"; c.fillText(name, 640, 560, 1160);
      c.fillStyle = "#5c5c64"; c.font = "400 32px system-ui, sans-serif"; c.fillText(line, 640, 612, 1160);
    };
    draw();
    // A timer, because animation frames stop while a window is covered.
    setInterval(draw, 1000 / 15);

    let quiet: AudioContext | null = null;
    const named = (track: MediaStreamTrack, id: string, label: string) => {
      const settings = track.getSettings.bind(track);
      track.getSettings = () => ({ ...settings(), deviceId: id, groupId: "west" });
      track.applyConstraints = async () => {};
      Object.defineProperty(track, "label", { value: label });
      return track;
    };
    const devices = navigator.mediaDevices;
    devices.getUserMedia = async (wants?: MediaStreamConstraints) => {
      const stream = new MediaStream();
      if (wants?.video) stream.addTrack(named(canvas.captureStream(15).getVideoTracks()[0]!, "west-camera", "West"));
      if (wants?.audio) {
        quiet ??= new AudioContext();
        stream.addTrack(named(quiet.createMediaStreamDestination().stream.getAudioTracks()[0]!, "west-microphone", "West (silent)"));
      }
      return stream;
    };
    devices.enumerateDevices = async () => (["videoinput", "audioinput", "audiooutput"] as const).map((kind, i) => {
      const device = { kind, deviceId: ["west-camera", "west-microphone", "default"][i]!, groupId: "west", label: ["West", "West (silent)", "Default"][i]! };
      return { ...device, toJSON: () => device } as MediaDeviceInfo;
    });
  },
});

/** Types the name and asks to come in. If a page has changed, the window is open and the person can click instead. */
const type = (input: HTMLInputElement, value: string) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
};
const JOIN = /^(ask to join|join now|join)$/i;
let tries = 0;
const helper = setInterval(() => {
  if (++tries > 180) return clearInterval(helper);
  const input = document.querySelector<HTMLInputElement>('#input-for-name, input[aria-label="Your name" i], input[placeholder="Your name" i]');
  if (!input) return;
  if (input.value !== seat.name) { type(input, seat.name); return; }
  const button = [...document.querySelectorAll<HTMLButtonElement>("button")].find(b => JOIN.test((b.textContent ?? "").trim()) && !b.disabled && b.getAttribute("aria-disabled") !== "true");
  if (!button) return;
  clearInterval(helper);
  button.click();
}, 1000);
