import "server-only";

export async function visitorLog(params: object) {
  const { SUPABASE_URL, VISITOR_LOG_SUPABASE_SECRET } = process.env;
  if (!SUPABASE_URL || !VISITOR_LOG_SUPABASE_SECRET) {
    throw new Error("Missing visitor log configuration");
  }
  const response = await fetch(new URL("/rest/v1/rpc/ai_monetisation_visitor_log", SUPABASE_URL), {
    method: "POST",
    headers: { apikey: VISITOR_LOG_SUPABASE_SECRET, "Content-Type": "application/json" },
    body: JSON.stringify(params),
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error("Visitor log request failed");
  return response.json();
}
