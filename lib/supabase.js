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
    if (data.synthetic !== true || !Array.isArray(data.rows)) {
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
    return data?.synthetic === true && Array.isArray(data.rows) && data.totals ? data : null;
  } catch (error) {
    console.error("Account detail request failed:", error.name);
    return null;
  }
}
