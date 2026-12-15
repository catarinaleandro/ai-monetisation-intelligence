import { authenticatedRpc } from "./auth";

async function getSyntheticReport(report) {
  try {
    const res=await authenticatedRpc("ai_monetisation_report",{p_report:report},undefined,9000);
    if (!res.ok) return null;
    const data=await res.json();
    return data?.synthetic===true && Array.isArray(data.rows) ? data : null;
  } catch { return null; }
}

export async function getDashboard() {
  return (await getSyntheticReport("dashboard"))?.rows ?? null;
}
export async function getConversion() {
  return getSyntheticReport("conversion");
}

export async function getAccountRecords({month,plan,segment,search,sort,page,account}) {
  try {
    const res=await authenticatedRpc("ai_monetisation_records_secure",{
      p_month:month||null,p_plan:plan,p_segment:segment,p_search:search,
      p_order:sort,p_page:page,p_account:account,
    },undefined,9000);
    if (!res.ok) return null;
    const data=await res.json();
    return data?.synthetic===true && Array.isArray(data.rows) && data.totals ? data : null;
  } catch { return null; }
}
