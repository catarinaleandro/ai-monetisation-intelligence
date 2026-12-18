import { boundedJson, quota, sameOrigin, validMonth, reject } from "../../../lib/security";
import { staffSession } from "../../../lib/staff-auth";
import { createHash } from "node:crypto";
import { previousMonth, reportByMonth, segmentLabel, type Cohort } from "../../../lib/dashboard";
import { getDashboard } from "../../../lib/supabase";
import { activeUserDropThresholdPct, compareActiveUsers, type Workflow } from "../../../lib/workflow";
import { proposeAction } from "../../../lib/workflow-model";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const monthPattern = /^\d{4}-(0[1-9]|1[0-2])-01$/;

async function database(browser: string, operation: string, payload: object, token: string): Promise<Workflow & { conflict?: boolean }> {
  const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, DASHBOARD_WORKFLOW_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY || !DASHBOARD_WORKFLOW_KEY) throw new Error("Workflow configuration missing");
  const response = await fetch(new URL("/rest/v1/rpc/ai_monetisation_workflow", SUPABASE_URL), {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_PUBLISHABLE_KEY, Authorization:"Bearer "+token },
    body: JSON.stringify({ p_key: DASHBOARD_WORKFLOW_KEY, p_browser: browser, p_operation: operation, p_payload: payload }),
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("Workflow database returned " + response.status);
  return response.json();
}

function json(data: object, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reject("Invalid origin.",403);
  const limited = await quota(request.headers,"staff-action"); if(limited)return limited;
  const origin = request.headers.get("origin");
  if (origin !== new URL(request.url).origin) return json({ error: "Open the dashboard to review actions." }, 403);

  const input = await boundedJson(request);
  if (!input || typeof input !== "object") return json({ error: "Invalid workflow request." }, 400);

  const demo = input.demo === true;
  const staff=await staffSession();
  const digest=staff?createHash("md5").update(staff.actor+ (demo?":demo":":live")).digest("hex"):null;
  const browser=digest?digest.replace(/^(........)(....)(....)(....)(............)$/,"$1-$2-$3-$4-$5"):null;

  try {
    if (input.operation === "decide") {
      const { id, decision } = input;
      if(!staff) return json({error:"Staff sign-in required. Open /staff."},401);
      if (!browser || typeof id !== "string" || !uuidPattern.test(id) ||
        (decision !== "approved" && decision !== "rejected")) {
        return json({ error: "Choose a valid action." }, 400);
      }
      const saved = await database(browser, "decide", { id, decision, reviewer: staff.actor },staff.token);
      return saved.conflict ? json({ error: "This suggestion has already been reviewed. Reload the card." }, 409) : json(saved);
    }

    const { month, plan, segment } = input;
    if (input.operation !== "check" || typeof month !== "string" || !validMonth(month) ||
      typeof plan !== "string" || plan.length > 100 || typeof segment !== "string" || segment.length > 100) {
      return json({ error: "Choose a valid reporting month, plan and segment." }, 400);
    }

    const rows: Cohort[] | null = await getDashboard();
    if (!rows) return json({ error: "Could not load the dashboard figures." }, 503);
    const reports = reportByMonth(rows, plan, segment);
    const current = reports.find(row => row.month === month);
    const prior = reports.find(row => row.month === previousMonth(month));
    const scopeLabel = [(demo ? "Demo · " : "") + month.slice(0, 7), plan ? current?.plans[0]?.name ?? plan : "All plans",
      segment ? segmentLabel(segment) : "All segments"].join(" · ");
    const comparison = compareActiveUsers(current?.activeUsers, prior?.activeUsers);
    const evidence = {
      metric: "Monthly active AI users", month, previousMonth: prior?.month, plan, segment, scopeLabel,
      synthetic: true, thresholdPct: activeUserDropThresholdPct, comparison,
    };
    const scopeKey = createHash("sha256").update(JSON.stringify(evidence)).digest("hex");
    if(!staff || !browser) return json({proposal:null,deliveries:[],audit:[],comparison,staff:false});
    const workspace=browser;
    let result=await database(workspace,"read",{scopeKey},staff.token);
    if (comparison?.triggered && !result.proposal) {
      const aiLimited=await quota(request.headers,"ai",staff.actor); if(aiLimited)return aiLimited;
      const proposal = await proposeAction(evidence);
      result = await database(workspace, "propose", { scopeKey, scopeLabel, ...proposal },staff.token);
    }
    return json({ ...result, comparison, staff:true });
  } catch (error) {
    console.warn("Dashboard workflow failed:", error instanceof Error ? error.message : "unknown error");
    return json({ error: "The suggestions workflow is temporarily unavailable. Try again." }, 502);
  }
}
