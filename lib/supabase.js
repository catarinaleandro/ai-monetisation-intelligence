import "server-only";
const numeric = (v) => typeof v==="number" && Number.isFinite(v);
const str = v=>typeof v==="string" && v.length>0;
const date = v=>str(v)&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v));
const keys = ["activeUsers","requests","allowanceEncounters","revenueCents","servingCostCents","mrrCents","paidAccounts","mrrAddedCents","mrrLostCents","allowanceAccounts","upgradePrompts"];
const model = m=>m&&str(m.id)&&str(m.name)&&["requests","computeUnits","costCents"].every(k=>numeric(m[k]));
const cohort = r=>r&&date(r.month)&&["planId","planName","segment"].every(k=>str(r[k]))&&keys.every(k=>numeric(r[k]))&&Array.isArray(r.models)&&r.models.every(model);
const conversion = r=>r&&date(r.month)&&str(r.segment)&&typeof r.complete==="boolean"&&["signups","earlyConversions","limitAccounts","otherAccounts","limitConversions","otherConversions","plus","pro","team"].every(k=>r[k]==null||numeric(r[k]));
const record = r=>r&&str(r.id)&&str(r.plan)&&str(r.segment)&&["requests","cost_cents"].every(k=>numeric(r[k]));
async function getSyntheticReport(functionName) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    console.error("Missing Supabase dashboard configuration.");
    return null;
  }

  try {
    const response = await fetch(new URL("/rest/v1/rpc/" + functionName, url), {
      headers: { apikey: key, Accept: "application/json" },
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(9000),
    });

    if (!response.ok) {
      console.error("Supabase overview request failed with status", response.status);
      return null;
    }

    const data = await response.json();
    if (data?.synthetic !== true || !Array.isArray(data.rows) || !(functionName==="ai_monetisation_conversion" ? date(data.observedThrough)&&data.rows.every(conversion) : data.rows.every(cohort))) {
      console.error("Supabase overview returned an unexpected dataset.");
      return null;
    }

    return data;
  } catch (error) {
    console.error("Supabase overview request failed:", error.name);
    return null;
  }
}

export async function getDashboard() {
  return (await getSyntheticReport("ai_monetisation_dashboard_v2"))?.rows ?? null;
}

export async function getConversion() {
  return getSyntheticReport("ai_monetisation_conversion");
}

export async function getAccountRecords({ month, plan, segment, search, sort, page, account }) {
  const url = process.env.SUPABASE_URL;
  const apikey = process.env.SUPABASE_PUBLISHABLE_KEY;
  const key = process.env.DASHBOARD_WORKFLOW_KEY;
  if (!url || !apikey || !key) return null;

  try {
    const response = await fetch(new URL("/rest/v1/rpc/ai_monetisation_account_records", url), {
      method: "POST",
      headers: { apikey, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        p_key: key, p_month: month || null, p_plan: plan, p_segment: segment,
        p_search: search, p_order: sort, p_page: page, p_account: account,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(9000),
    });
    if (!response.ok) {
      console.error("Account detail request failed with status", response.status);
      return null;
    }
    const data = await response.json();
    return data?.synthetic === true && date(data.month) && Array.isArray(data.rows) && data.rows.every(record) && data.totals && ["accounts","active","requests","cost_cents"].every(k=>numeric(data.totals[k])) && (!data.selected || (record(data.selected)&&Array.isArray(data.selected.models)&&data.selected.models.every(m=>m&&str(m.id)&&str(m.model)&&["requests","units","cost_usd"].every(k=>numeric(m[k]))))) ? data : null;
  } catch (error) {
    console.error("Account detail request failed:", error.name);
    return null;
  }
}
