import { recordModelUsage } from "../../../lib/ai-usage.mjs";
import { boundedJson, quota, sameOrigin, validMonth, reject } from "../../../lib/security";
import { unstable_cache } from "next/cache";
import { marginChange, previousMonth, reportByMonth, segmentLabel, type Cohort, type MonthReport } from "../../../lib/dashboard";
import { getDashboard } from "../../../lib/supabase";

const model = "gemini-3.1-flash-lite";
const monthPattern = /^\d{4}-(0[1-9]|1[0-2])-01$/;

type GeminiResponse = {
  usageMetadata?: unknown;
  candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
};

const generateExplanation = unstable_cache(async (facts: string) => {
  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
      signal: AbortSignal.timeout(12000),
      cache: "no-store",
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: [
          "Choose the best emphasis for the contribution margin explanation. Output only one of revenue, cost, margin. Do not output numbers or prose.",
        ].join(" ") }] },
        contents: [{ role: "user", parts: [{ text: facts }] }],
        generationConfig: { maxOutputTokens: 512, thinkingConfig: { thinkingLevel: "MINIMAL" } },
      }),
    },
  );

  if (!response.ok) {
    console.warn("Gemini explanation request failed with status", response.status);
    throw new Error("Gemini request failed");
  }

  const data = await response.json() as GeminiResponse;
  recordModelUsage("explain-margin","gemini",data.usageMetadata);
  const candidate = data.candidates?.[0];
  const explanation = candidate?.content?.parts?.filter(part => !part.thought)
    .map(part => part.text ?? "").join("").trim();
  if (candidate?.finishReason !== "STOP" || !explanation) throw new Error("Gemini response incomplete");
  return explanation;
}, ["synthetic-contribution-margin", model, "2"], { revalidate: 21600 });

function period(row: MonthReport | undefined, month: string) {
  return {
    month,
    currency: "USD",
    estimatedSubscriptionRevenue: row?.revenue ?? null,
    estimatedAiServingCost: row?.servingCost ?? null,
    contributionMarginPct: row?.margin ?? null,
  };
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reject("Invalid origin.",403);
  const limited = await quota(request.headers,"ai"); if(limited)return limited;
  const origin = request.headers.get("origin");
  if (!sameOrigin(request)) {
    return Response.json({ error: "Open the dashboard to request an explanation." }, { status: 403 });
  }

  const input = await boundedJson(request);
  const { month, plan, segment } = input ?? {};
  if (typeof month !== "string" || !validMonth(month) ||
      typeof plan !== "string" || plan.length > 100 ||
      typeof segment !== "string" || segment.length > 100) {
    return Response.json({ error: "Choose a valid month, plan and segment." }, { status: 400 });
  }

  if (!process.env.GEMINI_API_KEY?.trim()) {
    return Response.json({ error: "AI explanations are temporarily unavailable." }, { status: 503 });
  }

  const rows: Cohort[] | null = await getDashboard();
  if (!rows) return Response.json({ error: "Could not load the figures. Try again." }, { status: 503 });

  const reports = reportByMonth(rows, plan, segment);
  const current = reports.find(row => row.month === month);
  if (!current) return Response.json({ error: "No figures match these filters." }, { status: 404 });

  const priorMonth = previousMonth(month);
  const prior = reports.find(row => row.month === priorMonth);
  const facts = JSON.stringify({
    synthetic: true,
    subscriptionPlan: plan ? current.plans[0].name : "All plans",
    customerSegment: segment ? segmentLabel(segment) : "All segments",
    current: period(current, month),
    previous: period(prior, priorMonth),
    changePercentagePoints: marginChange(current.margin, prior?.margin),
  });

  try {
    const emphasis = await generateExplanation(facts).catch(() => "margin");
    const money=(n:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(n);
    const margin=current.margin===null?"undefined":current.margin.toFixed(2)+"%";
    const change=marginChange(current.margin,prior?.margin);
    const summary="Contribution margin for "+month.slice(0,7)+" is "+margin+(change===null?".":", "+(change>=0?"+":"")+change.toFixed(2)+" percentage points versus the previous month.");
    const revenue="Estimated revenue: "+money(current.revenue)+(prior?" versus "+money(prior.revenue):"")+". Other financial figures are synthetic.";
    const cost="Estimated AI serving cost: "+money(current.servingCost)+(prior?" versus "+money(prior.servingCost):"") +".";
    const explanation=summary+" "+(emphasis.trim().toLowerCase()==="cost"?cost+" "+revenue:revenue+" "+cost);
    return Response.json({ explanation }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Could not generate an explanation. Try again." }, { status: 502 });
  }
}
