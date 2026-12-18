import { boundedJson, quota, sameOrigin, validMonth, reject } from "../../../lib/security";
export async function POST(request: Request) {
  if (!sameOrigin(request)) return reject("Invalid origin.",403);
  const limited = await quota(request.headers,"n8n"); if(limited)return limited;
  const input = await boundedJson(request);
  const name = typeof input?.name === "string" ? input.name.trim().normalize("NFC") : "";
  const id = input?.submissionId;
  if (!name || [...name].length > 120 || /[\u0000-\u001f\u007f]/u.test(name) ||
      typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return Response.json({ error: "Enter a name of 1 to 120 characters." }, { status: 400 });
  }
  try {
    const url = new URL(process.env.N8N_WELCOME_WEBHOOK_URL ?? "");
    const secret = process.env.N8N_WEBHOOK_SECRET;
    if (!secret || url.protocol !== "https:" || !url.pathname.startsWith("/webhook/")) {
      throw new Error("Missing n8n welcome configuration");
    }
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Webhook-Secret": secret },
      body: JSON.stringify({ name, submissionId: id }),
      redirect: "error",
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error("n8n welcome request failed");
    const result = await response.json();
    if (result?.message !== `Welcome to AI Monetisation Intelligence, ${name}!`) {
      throw new Error("Unexpected n8n welcome response");
    }
    return Response.json({ message: result.message }, {
      headers: { "Set-Cookie": "dashboard_welcomed=1; Path=/; HttpOnly; Secure; SameSite=Lax" },
    });
  } catch {
    return Response.json({ error: "We couldn’t save your entry. Please try again." }, { status: 503 });
  }
}
