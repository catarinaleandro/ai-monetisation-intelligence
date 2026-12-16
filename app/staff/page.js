"use client";
import {useEffect,useState} from "react";
export default function StaffSignIn(){
 const [email,setEmail]=useState(""),[password,setPassword]=useState(""),[confirmPassword,setConfirmPassword]=useState(""),[busy,setBusy]=useState(false),[note,setNote]=useState(""),[session,setSession]=useState(null),[method,setMethod]=useState("password");
 async function refresh(){
  try{
   const r=await fetch("/api/staff-auth",{cache:"no-store"});if(!r.ok)throw new Error();
   setSession(await r.json());
  }catch{setSession({signedIn:false,recovery:false});setNote("Unable to check staff session. Try again.");}
 }
 useEffect(()=>{if(new URLSearchParams(window.location.search).has("error")||window.location.hash.includes("error="))setNote("Email link could not be verified. Request a fresh reset email and open it in the same browser.");refresh();},[]);
 async function run(operation){
  setBusy(true);setNote("");
  try{
   const response=await fetch("/api/staff-auth",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({operation,email,...(operation==="password"||operation==="set-password"?{password}:{}),...(operation==="set-password"?{confirmPassword}:{})})});
   const data=await response.json();
   if(!response.ok)throw new Error(data.error);
   if(operation==="send"||operation==="recover")setNote("If the account is eligible, check your email. Open the newest link in this same browser within 10 minutes. Wait at least one minute before resending.");
   else {
    setPassword("");setConfirmPassword("");
    await refresh();
    setNote(operation==="set-password"?"Password saved. Sign in with your new password.":operation==="logout"?"Signed out.":"");
    setMethod("password");
   }
  }catch(e){setNote(e.message||"Please try again.");}
  finally{setBusy(false);}
 }
 return <main className="shell"><section className="panel" style={{maxWidth:480,margin:"8vh auto",padding:28}}>
 <h1>Staff access</h1><p>Public reports do not need a login. Only verified staff can save assumptions and approve actions.</p>
 {!session?<p role="status">Checking staff session…</p>:session.recovery?<form className="email-review" onSubmit={e=>{e.preventDefault();run("set-password")}}>
 <h2>Set your password</h2><p>Choose a unique password with at least 12 characters.</p>
 <label>New password<input type="password" required minLength={12} maxLength={256} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
 <label>Confirm password<input type="password" required minLength={12} maxLength={256} autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)}/></label>
 <button type="submit" disabled={busy||password!==confirmPassword}>Save password</button>
 </form>:session.signedIn?<><p role="status"><strong>Signed in as verified staff.</strong> You can now approve and save actions.</p>
 <p><a href="/actions?month=2026-10-01&plan=PLUS&segment=enterprise">Open action review (October · Plus · Enterprise)</a></p>
 <p><a href="/usage?month=2026-11-01&plan=PLUS&segment=enterprise#save-routing-assumption">Open routing assumptions</a></p>
 <button type="button" disabled={busy} onClick={()=>run("logout")}>Sign out</button></>:<>
 <form className="email-review" onSubmit={e=>{e.preventDefault();run(method)}}>
 <h2>{method==="recover"?"Set or reset password":method==="send"?"Email sign-in link":"Sign in"}</h2>
 <label>Email<input type="email" required maxLength={254} autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>
 {method==="password"&&<label>Password<input type="password" required maxLength={256} autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>}
 <button type="submit" disabled={busy}>{method==="recover"?"Send password reset email":method==="send"?"Send sign-in link":"Sign in"}</button>
 </form>
 <p>{method!=="password"&&<button type="button" disabled={busy} onClick={()=>setMethod("password")}>Use password</button>}{" "}{method!=="recover"&&<button type="button" disabled={busy} onClick={()=>setMethod("recover")}>Set or reset password</button>}{" "}{method!=="send"&&<button type="button" disabled={busy} onClick={()=>setMethod("send")}>Use email link</button>}</p>
 </>}
 <p role="status">{note}</p><p><a href="/">Back to public dashboard</a></p>
 </section></main>;
}
