import { recordModelUsage } from "../../../lib/ai-usage.mjs";
import { resolveIntent } from "../../../lib/kpi-intent.mjs";
import { boundedJson, quota, sameOrigin, validMonth, reject } from "../../../lib/security";
import { reportByMonth, previousMonth, type MonthReport, type Cohort } from "../../../lib/dashboard";
import { getDashboard } from "../../../lib/supabase";

type Turn = { role: "user" | "assistant"; text: string };

const scopeReply = "I can only answer questions about the dashboard KPIs in the selected synthetic dataset.";
const instructions = "Classify the question about the selected synthetic dashboard scope. Return ONLY a JSON object with metric (margin,revenue,mrr,paidAccounts,servingCost,contribution,activeUsers,requests,allowanceEncounters,allowanceAccounts,upgradePrompts,unsupported), month (reporting month YYYY-MM-01), and compare (boolean). The selected month is default. Use prior user turns only to resolve follow-ups. For a different plan or segment, forecast, unrelated requests, or unsupported questions, return metric unsupported. Handle misspellings and multilingual questions. Contribution margin (including margen de contribución and margem de contribuição) means the percentage metric margin, not contribution dollars. If the KPI or period is unclear, return unsupported. Do not produce numbers, calculations or prose.";
function isTurn(value: unknown): value is Turn {
  if (!value || typeof value !== "object") return false;
  const turn = value as Partial<Turn>;
  return (turn.role === "user" || turn.role === "assistant") &&
    typeof turn.text === "string" && turn.text.trim().length > 0 && turn.text.length <= 1200;
}

async function askModel(data: string) {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const signal = AbortSignal.timeout(14000);

  if (groqKey) {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + groqKey },
      signal,
      body: JSON.stringify({
        model: "openai/gpt-oss-20b",
        messages: [{ role: "system", content: instructions }, { role: "user", content: data }],
        max_completion_tokens: 700,
        reasoning_effort: "low", response_format:{type:"json_object"},
      }),
    });
    if (!response.ok) throw new Error("Groq returned " + response.status);
    const result = await response.json();
    recordModelUsage("ask-data","groq",result.usage);
    const choice = result.choices?.[0];
    if (choice?.finish_reason !== "stop") throw new Error("Incomplete Groq answer");
    return choice.message?.content;
  }

  if (!geminiKey) return null;
  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey },
    signal,
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: instructions }] },
      contents: [{ parts: [{ text: data }] }],
      generationConfig: { responseMimeType:"application/json", temperature: 0.1, maxOutputTokens: 512, thinkingConfig: { thinkingLevel: "MINIMAL" } },
    }),
  });
  if (!response.ok) throw new Error("Gemini returned " + response.status);
  const result = await response.json();
  recordModelUsage("ask-data","gemini",result.usageMetadata);
  const candidate = result.candidates?.[0];
  if (candidate?.finishReason !== "STOP") throw new Error("Incomplete Gemini answer");
  return candidate.content?.parts?.filter((part: { thought?: boolean }) => !part.thought)
    .map((part: { text?: string }) => part.text ?? "").join("");
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reject("Invalid origin.",403);
  const limited = await quota(request.headers,"ai"); if(limited)return limited;
  const origin = request.headers.get("origin");
  if (!sameOrigin(request)) {
    return Response.json({ error: "Open the dashboard to ask a question." }, { status: 403 });
  }

  const input = await boundedJson(request);
  const { month, plan, segment, question, history } = input ?? {};
  if (typeof month !== "string" || !validMonth(month) ||
      typeof plan !== "string" || plan.length > 100 ||
      typeof segment !== "string" || segment.length > 100 ||
      typeof question !== "string" || !question.trim() || question.length > 400 ||
      !Array.isArray(history) || history.length > 3 || !history.every(isTurn)) {
    return Response.json({ error: "Enter a question of up to 400 characters." }, { status: 400 });
  }

  const rows: Cohort[] | null = await getDashboard();
  if (!rows) return Response.json({ error: "Could not load the dashboard figures. Try again." }, { status: 503 });
  const reports = reportByMonth(rows, plan, segment);
  const current = reports.find(row => row.month === month);
  if (!current) return Response.json({ error: "No data matches these dashboard filters." }, { status: 404 });

  const data = JSON.stringify({
    synthetic: true,
    selectedMonth: month,
    subscriptionPlan: plan ? current.plans[0].name : "All plans",
    customerSegment: segment || "All segments",
    availableMonths: reports.map(row=>row.month),
    conversation: history.filter((turn:Turn)=>turn.role==="user"),
    question: question.trim(),
  });

  try {
    const raw=await askModel(data);
    if(typeof raw!=="string")return reject("Chat is temporarily unavailable.",503);
    let intent;try{intent=JSON.parse(raw);}catch{return reject("Could not classify the question. Try a KPI question.",502);}
    const answer=verifiedAnswer(resolveIntent(intent,question,history,month),reports);
    return Response.json({answer},{headers:{"Cache-Control":"no-store"}});
  } catch {
    return Response.json({ error: "Could not answer the question. Try again." }, { status: 502 });
  }
}

const metricLabels = {
 margin:"Contribution margin",revenue:"Estimated subscription revenue",mrr:"Month-end MRR",paidAccounts:"Paid accounts",
 servingCost:"Estimated AI serving cost",contribution:"Simplified contribution",activeUsers:"Monthly active AI users",
 requests:"AI requests",allowanceEncounters:"Allowance encounters",allowanceAccounts:"Accounts reaching allowance",upgradePrompts:"Upgrade prompts"
} as const;
function verifiedAnswer(intent:any,reports:MonthReport[]){
 if(!intent || typeof intent.metric!=="string" || !Object.hasOwn(metricLabels,intent.metric) || !validMonth(intent.month) || typeof intent.compare!=="boolean")return scopeReply;
 const metric=intent.metric as keyof typeof metricLabels;
 const report=reports.find(r=>r.month===intent.month);
 if(!report)return "No figures match that reporting month in the selected scope.";
 const value=report[metric];if(value===null)return metricLabels[metric]+" is undefined for "+report.month.slice(0,7)+".";
 const currency=["revenue","mrr","servingCost","contribution"].includes(metric);
 const format=(v:number)=>metric==="margin"?v.toFixed(2)+"%":currency?new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(v):new Intl.NumberFormat("en-US").format(v);
 let answer=metricLabels[metric]+" for "+report.month.slice(0,7)+" was "+format(value)+".";
 if(intent.compare){const prior=reports.find(r=>r.month===previousMonth(report.month));const old=prior?.[metric];if(old==null)return answer+" A prior-month comparison is unavailable.";
 const change=value-old;answer+=" Previous month: "+format(old)+"; "+(change===0?"unchanged":(change>0?"up ":"down ")+(metric==="margin"?Math.abs(change).toFixed(2)+" percentage points":format(Math.abs(change))))+".";}
 return answer;
}
