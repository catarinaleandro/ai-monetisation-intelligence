import { cookies } from "next/headers";

export const ACCESS_COOKIE = "ami-access";
export type DashboardRole = "viewer" | "reviewer" | "operator" | "auditor";
export type DashboardSession = { userId: string; role: DashboardRole; token: string };
const roles = new Set(["viewer", "reviewer", "operator", "auditor"]);

export function config() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Missing database configuration");
  const base = new URL(url);
  if (base.protocol !== "https:" && process.env.NODE_ENV === "production") throw new Error("Insecure database configuration");
  return { base, key };
}

export async function authToken() {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  return token && token.length <= 4096 ? token : null;
}

export async function authenticatedRpc(name: string, payload: object, token?: string | null, timeout = 6000): Promise<Response> {
  const jwt = token ?? await authToken();
  if (!jwt) return new Response(null, { status: 401 });
  const { base, key } = config();
  return fetch(new URL("/rest/v1/rpc/" + name, base), {
    method: "POST", headers: { apikey: key, Authorization: "Bearer " + jwt, "Content-Type": "application/json" },
    body: JSON.stringify(payload), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(timeout),
  });
}

export async function dashboardSession(token?: string): Promise<DashboardSession | null> {
  const jwt = token ?? await authToken();
  if (!jwt) return null;
  try {
    const res = await authenticatedRpc("ai_monetisation_access", {}, jwt);
    if (!res.ok) return null;
    const data = await res.json();
    if (typeof data?.userId !== "string" || !roles.has(data?.role)) return null;
    return { userId: data.userId, role: data.role as DashboardRole, token: jwt };
  } catch {
    return null;
  }
}

export function sameOrigin(request: Request) {
  return request.headers.get("origin") === new URL(request.url).origin;
}
