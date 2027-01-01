type Site = { fetch(request: Request): Promise<Response> };
export type Env = { ASSETS: Site; SITE: Site };

/** The same rules west-site puts on every page. */
const RULES = {
  "content-security-policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; media-src 'self'; connect-src 'self'; manifest-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  "strict-transport-security": "max-age=63072000",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
};
const OURS = /^\/($|landing\.(css|js)$|fonts\/)/;

export default {
  /** The home page and its own files. Everything else is west-site's, and goes there untouched. */
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!OURS.test(url.pathname) || !["GET", "HEAD"].includes(request.method)) return env.SITE.fetch(request);
    if (url.protocol === "http:" && url.hostname === "trywest.app") return Response.redirect(`https://trywest.app${url.pathname}${url.search}`, 301);
    const found = await env.ASSETS.fetch(request);
    if (found.status >= 400) return env.SITE.fetch(request);
    const answer = new Response(found.body, found);
    for (const [name, value] of Object.entries(RULES)) answer.headers.set(name, value);
    return answer;
  },
};
