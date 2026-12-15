import { createHash } from "node:crypto";
import { authenticatedRpc, dashboardSession, sameOrigin } from "../../../lib/auth";
import { previousMonth, reportByMonth, segmentLabel, type Cohort } from "../../../lib/dashboard";
import { getDashboard } from "../../../lib/supabase";
import { activeUserDropThresholdPct, compareActiveUsers, type Workflow } from "../../../lib/workflow";
import { proposeAction } from "../../../lib/workflow-model";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const monthPattern = /^\d{4}-(0[1-9]|1[0-2])-01$/;

async function database(token: string, demo: boolean, operation: string, payload: object): Promise<Workflow & { conflict?: boolean }> {
  const key=process.env.WORKFLOW_WRITE_KEY;
  if (!key) throw new Error("Workflow configuration missing");
  const response=await authenticatedRpc("ai_monetisation_workflow_secure",{p_key:key,p_demo:demo,p_operation:operation,p_payload:payload},token);
  if (!response.ok) throw new Error("Workflow database returned "+response.status);
  return response.json();
}

function json(data: object, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "Open the dashboard to review actions." }, 403);

  const session=await dashboardSession();
  if (!session) return json({error:"Sign in to continue."},401);
  if (!["reviewer","operator"].includes(session.role)) return json({error:"A reviewer role is required."},403);
  if (Number(request.headers.get("content-length")??0)>8192) return json({error:"Request too large."},413);
  const input=await request.json().catch(()=>null);
  if (!input || typeof input!=="object") return json({error:"Invalid workflow request."},400);
  const demo=input.demo===true;

  try {
    if (input.operation === "decide") {
      const { id, decision } = input;
      if (typeof id !== "string" || !uuidPattern.test(id) ||
        (decision !== "approved" && decision !== "rejected")) {
        return json({ error: "Choose a valid action." }, 400);
      }
      const saved = await database(session.token,demo,"decide",{id,decision});
      return saved.conflict ? json({ error: "This suggestion has already been reviewed. Reload the card." }, 409) : json(saved);
    }

    const { month, plan, segment } = input;
    if (input.operation !== "check" || typeof month !== "string" || !monthPattern.test(month) ||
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
    let result=await database(session.token,demo,"read",{scopeKey});
    if (comparison?.triggered && !result.proposal) {
      const proposal = await proposeAction(evidence);
      result = await database(session.token,demo,"propose",{scopeKey,scopeLabel,...proposal});
    }
    return json({ ...result, comparison });
  } catch (error) {
    console.warn("Dashboard workflow failed:", error instanceof Error ? error.message : "unknown error");
    return json({ error: "The suggestions workflow is temporarily unavailable. Try again." }, 502);
  }
}
