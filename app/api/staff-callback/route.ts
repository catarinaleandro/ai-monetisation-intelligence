import { cookies } from "next/headers";
import { config,staffActor,STAFF_COOKIE,RECOVERY_COOKIE,tokenCookie } from "../../../lib/staff-auth";
export async function GET(request:Request) {
 const url=new URL(request.url),jar=await cookies(), stored=jar.get("ami-staff-pkce")?.value;
 const code=url.searchParams.get("code");
 const redirect=(path:string)=>new Response(null,{status:303,headers:{Location:new URL(path,url.origin).href,"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
 const fail=()=>redirect("/staff?error=1");
 const match=stored?.match(/^(login|recover)\.([A-Za-z0-9_-]{43})$/);
 if(!match || !code || code.length>512)return fail();
 const [,purpose,verifier]=match;
 jar.set("ami-staff-pkce","",{httpOnly:true,secure:true,sameSite:"lax",path:"/api/staff-callback",maxAge:0});
 try {
  const {base,key}=config();
  const r=await fetch(new URL("/auth/v1/token?grant_type=pkce",base),{method:"POST",headers:{apikey:key,"Content-Type":"application/json"},body:JSON.stringify({auth_code:code,code_verifier:verifier}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
  if(!r.ok)return fail();
  const data=await r.json();
  if(typeof data.access_token!=="string" || !await staffActor(data.access_token))return fail();
  if(purpose==="recover"){
   jar.delete(STAFF_COOKIE);
   jar.set(RECOVERY_COOKIE,data.access_token,tokenCookie(data.expires_in,600));
   return redirect("/staff");
  }
  jar.set(STAFF_COOKIE,data.access_token,tokenCookie(data.expires_in));
  jar.delete(RECOVERY_COOKIE);
  return redirect("/staff");
 }catch{return fail();}
}
