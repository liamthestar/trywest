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
    const mark = new Path2D("M57 12.8 45.2 50.4 32 21.5 18.8 50.4 12.1 29.2"), dot = new Path2D("M12.9 12.8a6 6 0 1 1-12 0a6 6 0 1 1 12 0Z");
    const draw = () => {
      const t = (performance.now() - born) / 1000;
      c.fillStyle = "#f4f4f5"; c.fillRect(0, 0, 1280, 720);
      // Every six seconds the logo hops.
      const beat = t % 6, up = beat < 0.9 ? Math.sin((beat / 0.9) * Math.PI) : 0;
      const squash = beat < 0.12 || (beat > 0.86 && beat < 1.1) ? 0.05 : 0;
      const arrive = Math.min(1, t / 0.7), pop = 1 - Math.pow(1 - arrive, 3) * Math.cos(arrive * 7);
      c.save();
      c.translate(640, 320 - up * 34); c.rotate(-0.05 * up); c.scale(4.6 * pop * (1 + squash), 4.6 * pop * (1 - squash)); c.translate(-32, -32);
      c.strokeStyle = c.fillStyle = "#e2601f"; c.lineWidth = 11.4; c.lineCap = c.lineJoin = "round"; c.stroke(mark); c.fill(dot);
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
