import { cookies } from "next/headers";
import { config,staffActor,STAFF_COOKIE } from "../../../lib/staff-auth";
const reply=(data:object,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
export async function POST(request:Request) {
  if(request.headers.get("origin")!==new URL(request.url).origin) return reply({error:"Invalid origin"},403);
  if(Number(request.headers.get("content-length")||0)>2048) return reply({error:"Invalid request"},400);
  try {
    const body=await request.text();
    if(body.length>2048) return reply({error:"Invalid request"},400);
    const input=JSON.parse(body);
    const {base,key}=config();
    const jar=await cookies();
    if(input?.operation==="logout"){
      const token=jar.get(STAFF_COOKIE)?.value;
      jar.delete(STAFF_COOKIE);
      if(token) await fetch(new URL("/auth/v1/logout?scope=local",base),{method:"POST",headers:{apikey:key,Authorization:"Bearer "+token},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(5000)}).catch(()=>null);
      return reply({ok:true});
    }
    const email=typeof input?.email==="string"?input.email.trim().toLowerCase():"";
    if(email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply({error:"Enter a valid email address."},400);
    const headers={apikey:key,"Content-Type":"application/json"};
    if(input.operation==="send"){
      const r=await fetch(new URL("/auth/v1/otp",base),{method:"POST",headers,body:JSON.stringify({email,create_user:false}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
      if(r.status===429) return reply({error:"Please wait before requesting another code."},429);
      return reply({ok:true});
    }
    if(input.operation!=="verify" || typeof input.code!=="string" || !/^\d{6,10}$/.test(input.code)) return reply({error:"Enter the one-time code."},400);
    const r=await fetch(new URL("/auth/v1/verify",base),{method:"POST",headers,body:JSON.stringify({email,token:input.code,type:"email"}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
    if(!r.ok) return reply({error:"The code is invalid or expired."},403);
    const data=await r.json();
    if(typeof data.access_token!=="string" || !await staffActor(data.access_token)) return reply({error:"This account is not authorised."},403);
    jar.set(STAFF_COOKIE,data.access_token,{httpOnly:true,secure:true,sameSite:"strict",path:"/",maxAge:Math.min(3600,Math.max(1,Number(data.expires_in)||3600))});
    return reply({ok:true});
  }catch{return reply({error:"Sign-in temporarily unavailable."},503);}
}
