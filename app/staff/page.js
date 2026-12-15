"use client";
import {useState} from "react";
export default function StaffSignIn(){
 const [email,setEmail]=useState(""),[code,setCode]=useState(""),[sent,setSent]=useState(false),[busy,setBusy]=useState(false),[note,setNote]=useState("");
 async function run(operation){
  setBusy(true);setNote("");
  try{
   const response=await fetch("/api/staff-auth",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({operation,email,code})});
   const data=await response.json();
   if(!response.ok)throw new Error(data.error);
   if(operation==="send"){setSent(true);setNote("If your email is eligible, check your inbox for a one-time code.");}
   else window.location.assign(operation==="verify"?"/usage?month=2026-11-01&plan=PLUS&segment=enterprise#save-routing-assumption":"/");
  }catch(e){setNote(e.message||"Please try again.");}
  finally{setBusy(false);}
 }
 return <main className="shell"><section className="panel" style={{maxWidth:480,margin:"8vh auto",padding:28}}>
 <h1>Staff sign-in</h1><p>Public reports do not need a login. Staff must sign in to save assumptions and approve actions.</p>
 <form className="email-review" onSubmit={e=>{e.preventDefault();run(sent?"verify":"send")}}>
 <label>Email<input type="email" required autoComplete="email" value={email} onChange={e=>{setEmail(e.target.value);setSent(false);setCode("");}} /></label>
 {sent&&<label>One-time code<input autoComplete="one-time-code" inputMode="numeric" required value={code} onChange={e=>setCode(e.target.value)} /></label>}
 <button type="submit" disabled={busy}>{sent?"Sign in":"Send sign-in code"}</button>
 {sent&&<button type="button" disabled={busy} onClick={()=>run("send")}>Resend code</button>}
 </form><p role="status">{note}</p><button type="button" disabled={busy} onClick={()=>run("logout")}>Sign out</button><p><a href="/">Back to public dashboard</a></p>
 </section></main>;
}
