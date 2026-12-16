import { boundedJson, quota } from "../../../lib/security";
import { cookies } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import { config,STAFF_COOKIE } from "../../../lib/staff-auth";
const reply=(data:object,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
const callback="https://ai-monetisation-intelligence.vercel.app/api/staff-callback";
export async function POST(request:Request) {
 if(request.headers.get("origin")!==new URL(request.url).origin) return reply({error:"Invalid origin"},403);
 if(Number(request.headers.get("content-length")||0)>2048) return reply({error:"Invalid request"},400);
 try{
  const input=await boundedJson(request,2048); if(!input)return reply({error:"Invalid request"},400);
  const {base,key}=config(),jar=await cookies();
  if(input?.operation==="logout"){
   const token=jar.get(STAFF_COOKIE)?.value;jar.delete(STAFF_COOKIE);
   if(token) await fetch(new URL("/auth/v1/logout?scope=local",base),{method:"POST",headers:{apikey:key,Authorization:"Bearer "+token},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(5000)}).catch(()=>null);
   return reply({ok:true});
  }
  const limited=await quota(request.headers,"staff-login"); if(limited)return limited;
  const email=typeof input?.email==="string"?input.email.trim().toLowerCase():"";
  if(input?.operation!=="send" || email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply({error:"Enter a valid email address."},400);
  const verifier=randomBytes(32).toString("base64url");
  const challenge=createHash("sha256").update(verifier).digest("base64url");
  const url=new URL("/auth/v1/otp",base);url.searchParams.set("redirect_to",callback);
  const r=await fetch(url,{method:"POST",headers:{apikey:key,"Content-Type":"application/json"},body:JSON.stringify({email,create_user:false,code_challenge:challenge,code_challenge_method:"s256"}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
  if(r.status===429) return reply({error:"Please wait before requesting another link."},429);
  if(!r.ok)return reply({error:"Sign-in link could not be sent. Check account eligibility and try later."},400);
  jar.set("ami-staff-pkce",verifier,{httpOnly:true,secure:true,sameSite:"lax",path:"/api/staff-callback",maxAge:600});
  return reply({ok:true});
 }catch{return reply({error:"Sign-in temporarily unavailable."},503);}
}
