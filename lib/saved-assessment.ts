import "server-only";
import { createHash } from "node:crypto";

export const assessmentId = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
export const assessmentCookie = (id: string) => "assessment_" + id.toLowerCase();
export const ownerDigest = (token: string) => createHash("sha256").update(token).digest("hex");

export async function readSavedAssessment(id: string, token: string) {
  const { SUPABASE_URL, VISITOR_LOG_SUPABASE_SECRET } = process.env;
  if (!SUPABASE_URL || !VISITOR_LOG_SUPABASE_SECRET) throw new Error("Missing assessment storage configuration");
  const response = await fetch(new URL("/rest/v1/rpc/ai_monetisation_read_assessment", SUPABASE_URL), {
    method: "POST",
    headers: { apikey: VISITOR_LOG_SUPABASE_SECRET, "Content-Type": "application/json" },
    body: JSON.stringify({ p_id: id, p_owner_digest: ownerDigest(token) }),
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error("Assessment read failed");
  return response.json();
}
