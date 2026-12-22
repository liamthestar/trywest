export interface Call { app: "meet" | "zoom"; url: string }

/** Finds a Google Meet or Zoom link, even in the middle of a pasted invitation. Anything else is refused. */
export function readCall(text: string): Call | null {
  for (const raw of text.slice(0, 20_000).match(/(?:https?:\/\/)?[a-z0-9.-]+\.(?:com|us)\/[^\s<>"']+/gi) ?? []) {
    // In a sentence, a link often ends with a comma or a bracket.
    const found = raw.replace(/[.,;:!?)\]]+$/, "");
    let url: URL;
    try { url = new URL(/^https?:/i.test(found) ? found : `https://${found}`); } catch { continue; }
    if (url.username || url.port) continue;
    if (url.hostname === "meet.google.com") {
      const code = /^\/([a-z]{3}-[a-z]{4}-[a-z]{3})\/?$/i.exec(url.pathname)?.[1];
      if (code) return { app: "meet", url: `https://meet.google.com/${code.toLowerCase()}?hl=en` };
    }
    if (/(^|\.)zoom\.us$/.test(url.hostname)) {
      const id = /^\/(?:j|s|w|wc\/join|wc)\/(\d{9,12})(?:\/|$)/.exec(url.pathname)?.[1];
      const pass = /^[\w.-]{1,200}$/.exec(url.searchParams.get("pwd") ?? "")?.[0];
      if (id) return { app: "zoom", url: `https://app.zoom.us/wc/join/${id}${pass ? `?pwd=${pass}` : ""}` };
    }
  }
  return null;
}

/** What everyone in the call sees. It always says that West is an AI. */
export const seatName = (name: string) => (name.trim() ? `West, ${name.trim().slice(0, 30)}'s AI assistant` : "West, AI assistant");

/** Pages West's seat may open. Everything else is blocked, so a link inside a meeting can't take it anywhere. */
export const seatMayOpen = (address: string): boolean => {
  try {
    const { protocol, hostname } = new URL(address);
    return protocol === "https:" && (hostname === "meet.google.com" || /(^|\.)zoom\.us$/.test(hostname));
  } catch { return false; }
};
