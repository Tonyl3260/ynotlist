/**
 * Requests to other people's websites, for scripts/update-leaks.ts: only what
 * their robots.txt allows, one at a time, with a pause in between. A refusal
 * is never retried or worked around: it throws BlockedError.
 */
const USER_AGENT = "OnePieceCardCatalog/1.0.0";
const GAP_MS = 2000;

/** The site said no, or wants a login. */
export class BlockedError extends Error {}

interface Group {
  agents: string[];
  rules: { allow: boolean; path: string }[];
}

/** Whether a robots.txt lets us read a path. The longest matching rule wins, and Allow wins a tie. */
export function isAllowed(robots: string, path: string, agent = USER_AGENT): boolean {
  const groups: Group[] = [];
  let inAgents = false;
  for (const line of robots.split(/\r?\n/)) {
    const [, key, value] = line.replace(/#.*/, "").match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/) ?? [];
    if (!key) continue;
    if (/^user-agent$/i.test(key)) {
      if (!inAgents) groups.push({ agents: [], rules: [] });
      groups.at(-1)!.agents.push(value.toLowerCase());
      inAgents = true;
    } else if (/^(dis)?allow$/i.test(key)) {
      inAgents = false;
      // An empty Disallow allows everything.
      if (value) groups.at(-1)?.rules.push({ allow: /^allow$/i.test(key), path: value });
    }
  }
  const name = agent.split("/")[0].toLowerCase();
  const own = groups.filter((g) => g.agents.includes(name));
  const rules = (own.length > 0 ? own : groups.filter((g) => g.agents.includes("*"))).flatMap((g) => g.rules);
  const matches = (rule: string) => {
    const pattern = rule.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\$(?!$)/g, "\\$");
    return new RegExp(`^${pattern}`).test(path);
  };
  const best = rules
    .filter((r) => matches(r.path))
    .sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow))[0];
  return best?.allow ?? true;
}

let last = 0;
async function request(url: string): Promise<Response> {
  await new Promise((resolve) => setTimeout(resolve, Math.max(0, last + GAP_MS - Date.now())));
  try {
    return await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(30_000) });
  } catch (err) {
    throw new Error(`${url} didn't answer (${err instanceof Error ? err.message : err})`);
  } finally {
    last = Date.now();
  }
}

/** Each site's robots.txt, read once per run. */
const robotsFiles = new Map<string, string>();

/** Any answer but a refusal comes back, including a 404. */
export async function politeFetch(url: string): Promise<Response> {
  const { origin, pathname, search } = new URL(url);
  let robots = robotsFiles.get(origin);
  if (robots === undefined) {
    const res = await request(`${origin}/robots.txt`);
    // Without one, everything is allowed. A server error doesn't say either way.
    if (res.status >= 500) throw new Error(`${origin}/robots.txt: ${res.status}`);
    robots = res.ok ? await res.text() : "";
    robotsFiles.set(origin, robots);
  }
  if (!isAllowed(robots, pathname + search)) throw new BlockedError(`robots.txt on ${origin} doesn't allow reading ${pathname}`);
  const res = await request(url);
  if ([401, 403, 429].includes(res.status)) throw new BlockedError(`${url} refused the request: ${res.status}`);
  if (res.redirected && /\/(log-?in|sign-?in|auth)\b/i.test(new URL(res.url).pathname)) throw new BlockedError(`${url} needs a login`);
  return res;
}
