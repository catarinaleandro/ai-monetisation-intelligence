"use client";
import {useEffect,useState} from "react";
export default function StaffSignIn(){
 const [email,setEmail]=useState(""),[busy,setBusy]=useState(false),[note,setNote]=useState("");
 useEffect(()=>{if(new URLSearchParams(window.location.search).has("error"))setNote("Sign-in link expired or was opened in a different browser. Request a new link and open it in this browser.");},[]);
 async function run(operation){
  setBusy(true);setNote("");
  try{
   const response=await fetch("/api/staff-auth",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({operation,email})});
   const data=await response.json();
   if(!response.ok)throw new Error(data.error);
   if(operation==="send")setNote("Check your email for the sign-in link. Open it in this same browser within 10 minutes.");
   else window.location.assign("/");
  }catch(e){setNote(e.message||"Please try again.");}
  finally{setBusy(false);}
 }
 return <main className="shell"><section className="panel" style={{maxWidth:480,margin:"8vh auto",padding:28}}>
 <h1>Staff sign-in</h1><p>Public reports do not need a login. Staff must sign in to save assumptions and approve actions.</p>
 <form className="email-review" onSubmit={e=>{e.preventDefault();run("send")}}>
 <label>Email<input type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} /></label>
 <button type="submit" disabled={busy}>Send sign-in link</button>
 </form><p role="status">{note}</p><button type="button" disabled={busy} onClick={()=>run("logout")}>Sign out</button><p><a href="/">Back to public dashboard</a></p>
 </section></main>;
}
