"use client";
import { useState } from "react";
export function PrivateVideoPlayer({token,number}:{token:string;number:string|null}){
  const [code,setCode]=useState(""),[nonce,setNonce]=useState(""),[url,setUrl]=useState(""),[status,setStatus]=useState(""),[busy,setBusy]=useState(false);
  async function verify(start:boolean){
    setBusy(true);setStatus("");
    try{
      const res=await fetch("/api/founder/video-access",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(start?{token}:{token,nonce})});
      const body=await res.json() as {nonce?:string;code?:string;url?:string;pending?:boolean;message?:string};
      if(!res.ok)throw new Error(body.message??"Verification unavailable.");
      if(body.nonce&&body.code){setNonce(body.nonce);setCode(body.code);}
      else if(body.url)setUrl(body.url);
      else if(body.pending)setStatus("Waiting for your text. Send the code from the phone you enrolled with, then try again.");
    }catch(e){setStatus(e instanceof Error?e.message:"Could not verify.");}
    finally{setBusy(false);}
  }
  return <div className="mt-6 grid gap-4">
    {url?<video className="w-full rounded-sm bg-black" controls playsInline preload="metadata" src={url}>Your browser does not support video playback.</video>:<>
      <p>To keep your video private, verify using the phone you joined with. No account or password required.</p>
      {!code?<button className="min-h-12 bg-[#2f7d24] px-4 font-semibold" disabled={busy} onClick={()=>void verify(true)}>Verify my phone</button>:<>
        <p>Text <strong>VIDEO {code}</strong> to the Consumption Diet number from your enrolled phone.</p>
        {number&&<a className="min-h-12 bg-[#2f7d24] p-3 text-center font-semibold" href={"sms:"+number+"?&body="+encodeURIComponent("VIDEO "+code)}>Open Messages</a>}
        <button className="min-h-12 border border-white/30 px-4" disabled={busy} onClick={()=>void verify(false)}>I sent the text — play video</button>
        <button className="min-h-11 underline" disabled={busy} onClick={()=>void verify(true)}>Get a new code</button>
      </>}
    </>}
    {url&&<button className="min-h-11 underline" disabled={busy} onClick={()=>void verify(false)}>Refresh playback</button>}
    <p role="status" className="text-sm text-white/75">{status}</p>
  </div>;
}
