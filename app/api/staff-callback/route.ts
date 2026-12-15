import { cookies } from "next/headers";
import { config,staffActor,STAFF_COOKIE } from "../../../lib/staff-auth";
export async function GET(request:Request) {
 const url=new URL(request.url),jar=await cookies(), verifier=jar.get("ami-staff-pkce")?.value;
 const code=url.searchParams.get("code");
 const redirect=(path:string)=>new Response(null,{status:303,headers:{Location:new URL(path,url.origin).href,"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
 const fail=()=>redirect("/staff?error=1");
 if(!verifier || !code || code.length>512) return fail();
 jar.set("ami-staff-pkce","",{httpOnly:true,secure:true,sameSite:"lax",path:"/api/staff-callback",maxAge:0});
 try {
  const {base,key}=config();
  const r=await fetch(new URL("/auth/v1/token?grant_type=pkce",base),{method:"POST",headers:{apikey:key,"Content-Type":"application/json"},body:JSON.stringify({auth_code:code,code_verifier:verifier}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
  if(!r.ok)return fail();
  const data=await r.json();
  if(typeof data.access_token!=="string" || !await staffActor(data.access_token))return fail();
  jar.set(STAFF_COOKIE,data.access_token,{httpOnly:true,secure:true,sameSite:"lax",path:"/",maxAge:Math.min(3600,Math.max(1,Number(data.expires_in)||3600))});
  return redirect("/usage?month=2026-11-01&plan=PLUS&segment=enterprise#save-routing-assumption");
 }catch{return fail();}
}
