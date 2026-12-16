import "server-only";
import { cookies } from "next/headers";
export const STAFF_COOKIE="ami-staff";
export const RECOVERY_COOKIE="ami-staff-recovery";
export function tokenCookie(expires:unknown,maxAge=3600) {
 return {httpOnly:true,secure:true,sameSite:"lax" as const,path:"/",maxAge:Math.min(maxAge,Math.max(1,Number(expires)||3600))};
}
export function config() {
  const base=process.env.SUPABASE_URL, key=process.env.SUPABASE_PUBLISHABLE_KEY;
  if(!base || !key || new URL(base).protocol!=="https:") throw new Error("Missing auth configuration");
  return {base,key};
}
export async function staffActor(token:string) {
  if(!token || token.length>4000) return null;
  try {
    const {base,key}=config();
    const r=await fetch(new URL("/rest/v1/rpc/ami_staff_actor",base),{method:"POST",headers:{apikey:key,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:"{}",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(6000)});
    if(!r.ok) return null;
    const actor=await r.json();
    return typeof actor==="string" && /^[0-9a-f-]{36}$/.test(actor)?actor:null;
  } catch { return null; }
}
export async function staffSession() {
  const token=(await cookies()).get(STAFF_COOKIE)?.value;
  if(!token) return null;
  const actor=await staffActor(token);
  return actor?{actor,token}:null;
}
