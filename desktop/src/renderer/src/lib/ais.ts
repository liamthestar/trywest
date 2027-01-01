import { PROVIDERS } from "@west/shared/core/bots";
import type { ProviderId } from "@west/shared/core/types";
import { useCallback, useEffect, useState } from "react";
import type { Connections, ModelChoice } from "../../../bridge";

/** What each AI is called. Claude, OpenAI and Grok can be used through an app or with a key, so those say which. */
export const AI_NAMES: Record<ProviderId, string> = { west: "West", claude: "Claude", codex: "ChatGPT", grok: "Grok", opencode: "OpenCode", ollama: "Ollama", lmstudio: "LM Studio", custom: "Your server", "anthropic-key": "Claude API", "openai-key": "OpenAI API", "gemini-key": "Gemini API", "xai-key": "Grok API" };

/** What is connected right now. Looked up again when the window comes back, because someone may have just installed something. */
export function useConnections() {
  const [status, setStatus] = useState<Connections | null>(null);
  const refresh = useCallback(() => { void window.west.connections().then(setStatus); }, []);
  useEffect(() => {
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);
  return { status, setStatus, refresh };
}

export const isReady = (id: ProviderId, status: Connections | null): boolean =>
  id === "west" || (status !== null && ((status.apps as Record<string, string>)[id] === "ready" || (status.local as Record<string, boolean>)[id] === true || (status.keys as Record<string, boolean>)[id] === true));
export const readyAis = (status: Connections | null) => PROVIDERS.filter(id => isReady(id, status));

/** The models one AI offers. Empty while they load and when there's nothing to choose. */
export function useModels(id: ProviderId, ready: boolean): ModelChoice[] {
  const [found, setFound] = useState<{ id: ProviderId; list: ModelChoice[] } | null>(null);
  useEffect(() => {
    let here = true;
    if (ready) void window.west.models(id).then(list => { if (here) setFound({ id, list }); }, () => {});
    return () => { here = false; };
  }, [id, ready]);
  return found?.id === id ? found.list : [];
}
