import { dashboardSession } from "../../../lib/auth";
import { createHash, timingSafeEqual } from "node:crypto";

const emailPattern = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;
const hash = (value: string) => createHash("sha256").update(value).digest();

function config() {
  const apiKey = process.env.RESEND_API_KEY?.trim() ?? "";
  const recipient = process.env.RESEND_TEST_RECIPIENT?.trim().toLowerCase() ?? "";
  const passphrase = process.env.EMAIL_SEND_PASSPHRASE ?? "";
  const from = process.env.RESEND_FROM_EMAIL?.trim() || "AI Monetisation Intelligence <onboarding@resend.dev>";
  return { apiKey, recipient, passphrase, from,
    configured: Boolean(apiKey && emailPattern.test(recipient) && passphrase.length >= 24) };
}

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET() {
  const session=await dashboardSession();
  if (!session || session.role!=="operator") return reply({configured:false},403);
  return reply({ configured: config().configured });
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return reply({ error: "Open the dashboard to review and send the email." }, 403);
  }
  const session=await dashboardSession();
  if (!session || session.role!=="operator") return reply({error:"Operator role required."},403);
  const settings = config();
  if (!settings.configured) return reply({ error: "Email sending has not been configured." }, 503);

  const input = await request.json().catch(() => null);
  if (typeof input?.passphrase !== "string" || input.passphrase.length > 256 ||
      !timingSafeEqual(hash(input.passphrase), hash(settings.passphrase))) {
    return reply({ error: "Check the send passphrase." }, 403);
  }

  const to = typeof input.recipient === "string" ? input.recipient.trim().toLowerCase() : "";
  const subject = typeof input.subject === "string" ? input.subject.trim() : "";
  const text = typeof input.body === "string" ? input.body.trim() : "";
  if (to !== settings.recipient) return reply({ error: "Use the recipient permitted by your email setup." }, 400);
  if (input.confirmed !== true || !subject || subject.length > 180 || /[\r\n]/.test(subject) || !text || text.length > 5000) {
    return reply({ error: "Review and confirm a subject and message within the stated limits." }, 400);
  }

  const message = JSON.stringify({ from: settings.from, to: [to], subject, text });
  try {
    const result = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + settings.apiKey, "Content-Type": "application/json",
        "Idempotency-Key": "contextual-email/" + hash(message).toString("hex") },
      body: message,
      signal: AbortSignal.timeout(8000),
    });
    if (!result.ok) {
      if (result.status === 409 || result.status >= 500) {
        return reply({ error: "Resend did not confirm acceptance. Check its activity before trying again." }, 502);
      }
      return reply({ error: "Resend did not accept the email. Check the sender, recipient and account settings." }, 502);
    }
    const data = await result.json();
    if (typeof data.id !== "string" || !data.id) throw new Error("Missing Resend message ID");
    return reply({ id: data.id });
  } catch {
    return reply({ error: "Resend did not confirm acceptance. Check its activity before trying again." }, 502);
  }
}
