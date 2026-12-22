import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

const page = (text: string) => `<!doctype html><meta charset="utf-8"><title>West</title><body style="font:500 20px system-ui;display:grid;place-items:center;height:90vh;color:#111113">${text}</body>`;

/**
 * A page on this computer that a company's sign-in sends the person back to, with a one-time code.
 * Only an answer with the state we made up counts.
 */
export async function signInCode(state: string, begin: (redirect: string) => Promise<void> | void, port = 0): Promise<{ code: string; redirect: string }> {
  const server = createServer();
  await new Promise<void>((resolve, reject) => { server.once("error", reject); server.listen(port, "127.0.0.1", resolve); });
  const redirect = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  let timer: NodeJS.Timeout | undefined;
  try {
    const code = new Promise<string>((resolve, reject) => {
      timer = setTimeout(() => reject(new Error("nobody signed in")), 300_000);
      server.on("request", (request, response) => {
        const params = new URL(request.url ?? "/", redirect).searchParams, ours = params.get("state") === state;
        response.writeHead(ours ? 200 : 404, { "content-type": "text/html; charset=utf-8", connection: "close" });
        response.end(ours ? page("You can close this tab and go back to West.") : undefined);
        if (!ours) return;
        const answer = params.get("code");
        if (answer) resolve(answer);
        else reject(new Error(params.get("error") ?? "no code"));
      });
    });
    code.catch(() => {});
    await begin(redirect);
    return { code: await code, redirect };
  } finally { clearTimeout(timer); server.close(); }
}
