import { cookies } from "next/headers";
import { ACCESS_COOKIE, authToken, config, sameOrigin } from "../../../lib/auth";
export async function POST(request:Request) {
  if (!sameOrigin(request)) return new Response(null,{status:403});
  const token=await authToken();
  if (token) try {
    const {base,key}=config();
    await fetch(new URL("/auth/v1/logout?scope=local",base),{
      method:"POST",headers:{apikey:key,Authorization:"Bearer "+token},cache:"no-store",signal:AbortSignal.timeout(5000),
    });
  } catch { /* Always clear the local cookie; access tokens expire shortly. */ }
  (await cookies()).delete(ACCESS_COOKIE);
  return Response.redirect(new URL("/sign-in",request.url),303);
}
