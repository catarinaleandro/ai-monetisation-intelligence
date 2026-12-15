import { createHash, timingSafeEqual } from "node:crypto";
import { reportByMonth, type Cohort } from "../../../lib/dashboard";
import { getDashboard } from "../../../lib/supabase";
import { authenticatedRpc, dashboardSession } from "../../../lib/auth";
import { exactReceipt } from "../../../lib/action-reconciliation.mjs";

const repository = "catarinaleandro/ai-monetisation-intelligence";
const monthPattern = /^\d{4}-(0[1-9]|1[0-2])-01$/;
const hash = (value: string) => createHash("sha256").update(value).digest();
type Scope = { month: string; plan: string; segment: string };
type Receipt = { reserved?: boolean; url?: string; conflict?: boolean; share?: number; version?: number; state?: string; authorized?: boolean; completed?: boolean };

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function scopeFrom(input: Partial<Scope> | null): Scope | null {
  if (typeof input?.month !== "string" || !monthPattern.test(input.month) ||
      typeof input.plan !== "string" || input.plan.length > 100 ||
      typeof input.segment !== "string" || input.segment.length > 100) return null;
  return { month: input.month, plan: input.plan, segment: input.segment };
}

function allowedByPassphrase(value: unknown) {
  const secret = process.env.SESSION3_ACTION_PASSPHRASE ?? "";
  return secret.length >= 24 && typeof value === "string" && value.length <= 256 &&
    timingSafeEqual(hash(secret), hash(value));
}

async function database(operation: string, payload: object): Promise<Receipt> {
  const key=process.env.ACTION_WRITE_KEY;
  if (!key) throw new Error("Missing storage configuration");
  const result=await authenticatedRpc("ai_monetisation_action_secure",{p_key:key,p_operation:operation,p_payload:payload});
  if (!result.ok) throw new Error("Action storage unavailable");
  return result.json();
}

type Provider = {
  destination: string;
  inspect: string;
  endpoint: string;
  headers: Record<string, string>;
  payload: (title: string, body: string) => object;
  validUrl: (url: string) => boolean;
};

function provider(kind: string): Provider | null {
  if (kind === "trello") {
    const { TRELLO_API_KEY: key, TRELLO_API_TOKEN: token, TRELLO_LIST_ID: list } = process.env;
    if (!key || !token || !list || !/^[a-f0-9]{24}$/i.test(list) ||
        !/^[a-z0-9_-]+$/i.test(key) || !/^[a-z0-9_-]+$/i.test(token)) return null;
    return {
      destination: "Trello list " + list,
      inspect: "https://api.trello.com/1/lists/" + list + "?fields=name,closed",
      endpoint: "https://api.trello.com/1/cards",
      headers: { Authorization: 'OAuth oauth_consumer_key="' + key + '", oauth_token="' + token + '"' },
      payload: (title: string, body: string) => ({ idList: list, name: title, desc: body }),
      validUrl: (url: string) => /^https:\/\/trello\.com\/c\/[A-Za-z0-9]+(?:\/[^\s]*)?$/.test(url),
    };
  }
  if (kind === "github" && process.env.GITHUB_ISSUES_TOKEN) {
    const base = "https://api.github.com/repos/" + repository;
    return {
      destination: repository,
      inspect: base,
      endpoint: base + "/issues",
      headers: { Authorization: "Bearer " + process.env.GITHUB_ISSUES_TOKEN, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
      payload: (title: string, body: string) => ({ title, body }),
      validUrl: (url: string) => url.startsWith("https://github.com/" + repository + "/issues/") && /\/issues\/\d+$/.test(url),
    };
  }
  return null;
}

async function findPublished(kind:string,settings:Provider,reference:string):Promise<string|null> {
  if (kind==="github") {
    const url=new URL("https://api.github.com/search/issues");
    url.searchParams.set("q","repo:"+repository+" is:issue in:body "+reference);
    url.searchParams.set("per_page","100");
    const res=await fetch(url,{headers:settings.headers,cache:"no-store",signal:AbortSignal.timeout(7000)});
    if (!res.ok) return null;
    const data=await res.json();
    return exactReceipt(data?.items,"body","html_url",reference,settings.validUrl);
  }
  if (kind==="trello") {
    const list=process.env.TRELLO_LIST_ID;
    if (!list || !/^[a-f0-9]{24}$/i.test(list)) return null;
    const url=new URL("https://api.trello.com/1/lists/"+list+"/cards");
    url.searchParams.set("filter","all"); url.searchParams.set("fields","desc,url");
    const res=await fetch(url,{headers:settings.headers,cache:"no-store",signal:AbortSignal.timeout(7000)});
    if (!res.ok) return null;
    const data=await res.json();
    return exactReceipt(data,"desc","url",reference,settings.validUrl);
  }
  return null;
}

export async function GET(request: Request) {
  const session=await dashboardSession();
  if (!session) return reply({error:"Sign in to continue."},401);
  if (session.role!=="operator") return reply({error:"Operator role required."},403);
  try { await database("authorize",{}); } catch { return reply({error:"Action access unavailable."},503); }
  const q = new URL(request.url).searchParams;
  const kind = q.get("kind") ?? "";
  if (kind === "scenario") {
    const scope = scopeFrom({ month: q.get("month") ?? "", plan: q.get("plan") ?? "", segment: q.get("segment") ?? "" });
    if (!scope) return reply({ error: "Choose a valid reporting scope." }, 400);
    try { return reply(await database("read", scope)); }
    catch { return reply({ error: "Saved assumptions could not be loaded." }, 503); }
  }
  if (kind !== "trello" && kind !== "github") return reply({ error: "Choose a valid action." }, 400);
  const settings = provider(kind);
  if (!settings) return reply({ connected: false, destination: kind === "github" ? repository : null });
  try {
    const result = await fetch(settings.inspect, { headers: settings.headers, cache: "no-store", signal: AbortSignal.timeout(5000) });
    const info = await result.json();
    return reply({
      connected: result.ok && (kind === "github" ? info.has_issues === true : info.closed === false),
      destination: result.ok && kind === "trello" && typeof info.name === "string" ? info.name + " · " + settings.destination : settings.destination,
    });
  } catch { return reply({ connected: false, destination: settings.destination }); }
}

export async function POST(request: Request) {
  const origin = new URL(request.url).origin;
  if (request.headers.get("origin") !== origin) return reply({ error: "Review this action in the dashboard." }, 403);
  const session=await dashboardSession();
  if (!session) return reply({error:"Sign in to continue."},401);
  if (session.role!=="operator") return reply({error:"Operator role required."},403);
  const input = await request.json().catch(() => null);
  if (!allowedByPassphrase(input?.passphrase) || input?.confirmed !== true) {
    return reply({ error: "Review the action and enter the Session 3 action passphrase." }, 403);
  }
  const scope = scopeFrom(input);
  if (!scope) return reply({ error: "Choose a valid reporting scope." }, 400);
  const kind = input.kind;
  if (kind !== "scenario" && kind !== "trello" && kind !== "github") return reply({ error: "Choose a valid action." }, 400);

  try {
    await database("authorize",{});
    const rows: Cohort[] | null = await getDashboard();
    const current = rows && reportByMonth(rows, scope.plan, scope.segment).find(row => row.month === scope.month);
    if (!current) return reply({ error: "The selected reported cohort could not be verified." }, 422);
    if (kind === "scenario") {
      const reason = typeof input.reason === "string" ? input.reason.trim() : "";
      if (!Number.isInteger(input.share) || input.share < 0 || input.share > 100 ||
          !Number.isInteger(input.version) || input.version < 0 || reason.length < 10 || reason.length > 500) {
        return reply({ error: "Use a whole percentage from 0 to 100 and explain the change." }, 400);
      }
      const saved = await database("save", { ...scope, share: input.share, version: input.version, reason });
      return saved.conflict ? reply({ error: "That value is unchanged or another save occurred. Load the current value and review again." }, 409) : reply(saved);
    }

    const settings = provider(kind);
    if (!settings) return reply({ error: "Configure the provider and fixed destination first." }, 503);
    const title = typeof input.title === "string" ? input.title.trim() : "";
    const details = typeof input.details === "string" ? input.details.trim() : "";
    if (!title || title.length > 150 || !details || details.length > 4000) return reply({ error: "Enter a title and description." }, 400);

    const marker = hash(JSON.stringify([kind, settings.destination, scope, title, details])).toString("hex");
    const reference = marker;
    const saved = await database("reserve", { destination: settings.destination, marker });
    if (!saved.reserved) {
      if (saved.state==="completed" && saved.url && settings.validUrl(saved.url)) return reply({url:saved.url,reference,existing:true});
      if (saved.state==="uncertain") {
        // Reconcile only positive matches. A missing or delayed provider result never authorizes a duplicate POST.
        try {
          const url=await findPublished(kind,settings,reference);
          if (url) {
            const completed=await database("finish",{marker,url});
            if (completed.completed) return reply({url,reference,existing:true});
          }
        } catch { /* The persisted receipt stays uncertain. */ }
      }
      return reply({error:"Action pending, unconfirmed, or owned by another operator. Retry the same reviewed request to reconcile; do not create a duplicate. Reference "+reference},409);
    }

    const params = new URLSearchParams({ month: scope.month, plan: scope.plan, segment: scope.segment });
    const source = new URL("/usage?" + params, origin);
    const body = details + "\n\nSource (synthetic data): " + source.href + "\nAction reference: " + reference;
    try {
      const result = await fetch(settings.endpoint, {
        method: "POST", headers: { ...settings.headers, "Content-Type": "application/json" },
        body: JSON.stringify(settings.payload(title, body)), signal: AbortSignal.timeout(8000),
      });
      if ([400, 401, 403, 404, 422].includes(result.status)) {
        await database("reject", { marker });
        return reply({ error: "The provider rejected the request. Check the setup and review the action again." }, 502);
      }
      if (!result.ok) throw new Error("Provider outcome uncertain");
      const info = await result.json();
      const url = typeof info.html_url === "string" ? info.html_url : info.url;
      if (typeof url !== "string" || !settings.validUrl(url)) throw new Error("No valid destination URL was returned");
      const completed=await database("finish",{marker,url});
      if (!completed.completed) throw new Error("Receipt completion not confirmed");
      return reply({url,reference});
    } catch {
      try { await database("uncertain",{marker}); } catch { /* Pending reservations age into uncertain. */ }
      return reply({ error: "Creation could not be confirmed. Search the destination for reference " + reference + " before trying again." }, 502);
    }
  } catch {
    return reply({ error: "The action could not be confirmed. Reload the scenario or check the destination before trying again." }, 503);
  }
}
