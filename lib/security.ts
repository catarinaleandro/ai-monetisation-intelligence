import "server-only";
import { createHmac } from "node:crypto";
export const validMonth = (value: unknown): value is string => typeof value === "string" && /^(19|20|21)\d{2}-(0[1-9]|1[0-2])-01$/.test(value);
export const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const reject = (message:string,status:number) => Response.json({error:message},{status,headers:{"Cache-Control":"no-store",...(status===429?{"Retry-After":"60"}:{})}});
export function sameOrigin(request:Request) { return request.headers.get("origin")===new URL(request.url).origin; }
export async function boundedJson(request:Request,max=16384):Promise<any> {
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type")||"")) return null;
 const size=Number(request.headers.get("content-length")??0);
 if(!Number.isFinite(size)||size<0||size>max||!request.body) return null;
 const reader=request.body.getReader();let total=0;const decoder=new TextDecoder("utf-8",{fatal:true});let text="";
 try { for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;
  if(total>max){await reader.cancel();return null;}text+=decoder.decode(value,{stream:true});}
  text+=decoder.decode();const body=JSON.parse(text);return body && typeof body==="object" && !Array.isArray(body)?body:null;
 }catch{return null;}finally{reader.releaseLock();}
}
export async function quota(headers:Headers,scope:string,actor?:string):Promise<Response|null>{
 try {
  const key=process.env.DASHBOARD_WORKFLOW_KEY,base=process.env.SUPABASE_URL,api=process.env.SUPABASE_PUBLISHABLE_KEY;
  if(!key||!base||!api||new URL(base).protocol!=="https:")throw new Error("Missing quota config");
  // Vercel overwrites x-vercel-forwarded-for; absent address shares a conservative bucket.
  const ip=(headers.get("x-vercel-forwarded-for")||"unknown").slice(0,128);
  const client=createHmac("sha256",key).update(actor?"actor:"+actor:"ip:"+ip).digest("hex");
  const res=await fetch(new URL("/rest/v1/rpc/ami_api_quota",base),{
    method:"POST",headers:{apikey:api,"Content-Type":"application/json"},
    body:JSON.stringify({p_key:key,p_scope:scope,p_client:client}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(3000)
  });
  if(!res.ok)throw new Error("Quota unavailable");
  return await res.json()===true?null:reject("Too many requests. Please wait and try again.",429);
 }catch{return reject("This feature is temporarily unavailable. Please try again.",503);}
}
