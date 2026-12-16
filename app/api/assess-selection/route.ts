import { boundedJson, quota, sameOrigin, validMonth, reject } from "../../../lib/security";
import { createHmac } from "node:crypto";
import { assessmentCookie, assessmentId, ownerDigest } from "../../../lib/saved-assessment";

const plans = new Set(["Free", "Plus", "Pro", "Team"]);
const segments = new Set(["Enterprise", "Professional", "Small business", "Student"]);

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reject("Invalid origin.",403);
  const limited = await quota(request.headers,"n8n"); if(limited)return limited;
  const input = await boundedJson(request);
  const month = input?.month;
  const plan = input?.plan;
  const segment = input?.segment;
  if (typeof month !== "string" || !validMonth(month) ||
      (plan !== null && !plans.has(plan)) || (segment !== null && !segments.has(segment))) {
    return Response.json({ error: "Select a reporting month, plan and segment." }, { status: 400 });
  }

  try {
    const base = new URL(process.env.N8N_WELCOME_WEBHOOK_URL ?? "");
    const secret = process.env.N8N_WEBHOOK_SECRET;
    if (base.protocol !== "https:" || !secret) throw new Error("Invalid webhook configuration");
    const save = input.save === true;
    if(typeof input.save !== "boolean" || (save && (typeof input.requestId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.requestId)))) return reject("Invalid save request.",400);
    const ownerToken = save ? createHmac("sha256",secret).update(JSON.stringify([input.requestId,month,plan,segment])).digest("hex") : null;
    const response = await fetch(new URL(save ? "/webhook/dashboard-guide-save" : "/webhook/dashboard-guide", base), {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Webhook-Secret": secret },
      body: JSON.stringify({ month, plan, segment, ...(ownerToken ? { ownerDigest: ownerDigest(ownerToken) } : {}) }),
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error("Assessment request failed");
    const result = await response.json();
    if (ownerToken) {
      if (typeof result?.id !== "string" || !assessmentId.test(result.id)) throw new Error("No saved result ID");
      return Response.json({ id: result.id }, {
        headers: {
          "Cache-Control": "private, no-store",
          "Set-Cookie": `${assessmentCookie(result.id)}=${ownerToken}; Path=/api/assess-selection/saved; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`,
        },
      });
    }
    if (!["R1", "R2"].includes(result?.ruleId) ||
        !["complete", "needs_input"].includes(result?.result) ||
        typeof result?.evidence !== "string" || !result.evidence.trim() || result.evidence.length>3000) {
      throw new Error("Assessment unavailable");
    }
    return Response.json({ ruleId: result.ruleId, result: result.result, evidence: result.evidence });
  } catch {
    return Response.json({ error: "The guide assessment is unavailable. Please try again." }, { status: 502 });
  }
}
