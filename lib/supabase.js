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
