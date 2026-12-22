import type { BrowserWindow, WebContents } from "electron";

/** Gives the meeting bar the sound of West's seat, and nothing else on this computer. */
export async function listenTo(bar: BrowserWindow, seat: WebContents): Promise<void> {
  const place = bar.webContents.session;
  let asked = false;
  place.setDisplayMediaRequestHandler((request, answer) => {
    const ours = asked && request.frame === bar.webContents.mainFrame && !seat.isDestroyed();
    asked = false;
    if (ours) answer({ video: seat.mainFrame, audio: seat.mainFrame });
    else answer({});
  });
  // The page has just loaded, so its listener may need a moment.
  for (let tries = 0; tries < 20; tries++) {
    asked = true;
    // Counts as a click, which the browser asks for before it shares sound.
    if (await bar.webContents.executeJavaScript("window.westListen ? window.westListen() : false", true)) return;
    await new Promise(done => setTimeout(done, 250));
  }
  throw new Error("the bar isn't ready");
}
