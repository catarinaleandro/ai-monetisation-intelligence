import { boundedJson, quota, sameOrigin } from "../../../lib/security";
import { cookies } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import { config, staffActor, staffSession, STAFF_COOKIE, RECOVERY_COOKIE, tokenCookie } from "../../../lib/staff-auth";

const reply=(data:object,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store",...(status===429?{"Retry-After":"60"}:{})}});
const callback="https://ai-monetisation-intelligence.vercel.app/api/staff-callback";
const validEmail=(v:string)=>v.length<=254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
export async function GET() {
 const jar=await cookies();
 const recovery=jar.get(RECOVERY_COOKIE)?.value;
 return reply({signedIn:!!await staffSession(), recovery:!!(recovery&&await staffActor(recovery))});
}
export async function POST(request:Request) {
 if(!sameOrigin(request)) return reply({error:"Invalid origin"},403);
 try {
  const input=await boundedJson(request,4096); if(!input)return reply({error:"Invalid request"},400);
  const {base,key}=config(),jar=await cookies();
  const logout=async(token:string|undefined)=>{
   if(token) await fetch(new URL("/auth/v1/logout?scope=local",base),{method:"POST",headers:{apikey:key,Authorization:"Bearer "+token},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(5000)}).catch(()=>null);
  };
  if(input.operation==="logout"){
   await logout(jar.get(STAFF_COOKIE)?.value);await logout(jar.get(RECOVERY_COOKIE)?.value);
   jar.delete(STAFF_COOKIE);jar.delete(RECOVERY_COOKIE);
   return reply({ok:true});
  }
  const limited=await quota(request.headers,"staff-login"); if(limited)return limited;
  const password=typeof input.password==="string"?input.password:"";
  if(input.operation==="set-password"){
   const recovery=jar.get(RECOVERY_COOKIE)?.value;
   if(!recovery || !await staffActor(recovery))return reply({error:"Password reset session expired. Request a new reset email."},401);
   if(password.length<12 || password.length>256 || password!==input.confirmPassword)return reply({error:"Use at least 12 characters and enter the same password twice."},400);
   const r=await fetch(new URL("/auth/v1/user",base),{method:"PUT",headers:{apikey:key,Authorization:"Bearer "+recovery,"Content-Type":"application/json"},body:JSON.stringify({password}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
   if(!r.ok)return reply({error:"Password could not be updated. Choose a different strong password or request a new reset."},400);
   await logout(recovery);jar.delete(RECOVERY_COOKIE);
   return reply({ok:true});
  }
  const email=typeof input.email==="string"?input.email.trim().toLowerCase():"";
  if(!validEmail(email))return reply({error:"Enter a valid email address."},400);
  if(input.operation==="password"){
   if(!password || password.length>256)return reply({error:"Enter your password."},400);
   const r=await fetch(new URL("/auth/v1/token?grant_type=password",base),{method:"POST",headers:{apikey:key,"Content-Type":"application/json"},body:JSON.stringify({email,password}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
   if(r.status===429)return reply({error:"Too many sign-in attempts. Wait a minute and try again."},429);
   if(!r.ok)return reply({error:"Sign-in failed. Check your email and password."},401);
   const data=await r.json();
   if(typeof data.access_token!=="string" || !await staffActor(data.access_token)){await logout(data.access_token);return reply({error:"Sign-in failed. Check your email and password."},401);}
   jar.set(STAFF_COOKIE,data.access_token,tokenCookie(data.expires_in));
   jar.delete(RECOVERY_COOKIE);
   return reply({ok:true});
  }
  if(input.operation!=="send" && input.operation!=="recover")return reply({error:"Invalid operation."},400);
  const recovery=input.operation==="recover";
  const verifier=randomBytes(32).toString("base64url");
  const challenge=createHash("sha256").update(verifier).digest("base64url");
  const url=new URL(recovery?"/auth/v1/recover":"/auth/v1/otp",base);url.searchParams.set("redirect_to",callback);
  const r=await fetch(url,{method:"POST",headers:{apikey:key,"Content-Type":"application/json"},body:JSON.stringify({email,...(recovery?{}:{create_user:false}),code_challenge:challenge,code_challenge_method:"s256"}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
  if(r.status===429)return reply({error:"Please wait one minute before requesting another email."},429);
  if(!r.ok)return reply({error:"Email could not be sent. Try again later."},400);
  jar.set("ami-staff-pkce",(recovery?"recover":"login")+"."+verifier,{httpOnly:true,secure:true,sameSite:"lax",path:"/api/staff-callback",maxAge:600});
  return reply({ok:true});
 }catch{return reply({error:"Sign-in temporarily unavailable."},503);}
}
