import { cookies } from "next/headers";
import { ACCESS_COOKIE, config, dashboardSession, sameOrigin } from "../../../lib/auth";

export async function POST(request: Request) {
  const fail = () => Response.redirect(new URL("/sign-in?error=1", request.url), 303);
  if (!sameOrigin(request)) return new Response(null,{status:403});
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > 8192) return fail();
  try {
    const input = await request.formData();
    const email = input.get("email"), password = input.get("password");
    if (typeof email !== "string" || email.length > 254 || typeof password !== "string" || password.length > 512) return fail();
    const { base, key } = config();
    const res = await fetch(new URL("/auth/v1/token?grant_type=password", base), {
      method:"POST", headers:{apikey:key,"Content-Type":"application/json"},
      body:JSON.stringify({email,password}), cache:"no-store",redirect:"error",signal:AbortSignal.timeout(6000),
    });
    if (!res.ok) return fail();
    const data = await res.json();
    if (typeof data?.access_token !== "string" || data.access_token.length>4096 || !await dashboardSession(data.access_token)) return fail();
    (await cookies()).set(ACCESS_COOKIE,data.access_token,{
      httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/",
      maxAge:Math.min(3600,Math.max(1, Number(data.expires_in)||3600)),
    });
    return Response.redirect(new URL("/",request.url),303);
  } catch { return fail(); }
}
