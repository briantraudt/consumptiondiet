"use client";
import {useState} from "react";
export function PrivateVideoUpload({onUploaded,onBusy}:{onUploaded:(path:string)=>void;onBusy:(busy:boolean)=>void}){
  const [status,setStatus]=useState("");const [busy,setBusy]=useState(false);
  async function upload(file:File){
    setBusy(true);onBusy(true);setStatus("Uploading private video...");
    try{
      const prep=await fetch("/api/admin/founder/video",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({type:file.type,size:file.size})});
      const result=await prep.json() as {url?:string;path?:string;message?:string};
      if(!prep.ok||!result.url||!result.path)throw new Error(result.message??"Upload unavailable.");
      const response=await fetch(result.url,{method:"PUT",headers:{"Content-Type":file.type},body:file});
      if(!response.ok)throw new Error("Upload failed. Select the video again.");
      onUploaded(result.path);setStatus("Video uploaded. Save your message to attach it.");
    }catch(e){setStatus(e instanceof Error?e.message:"Upload failed.");}
    finally{setBusy(false);onBusy(false);}
  }
  return <div className="grid gap-2">
    <label className="grid gap-2 text-sm font-semibold">Record a video or choose a video file
      <input type="file" accept="video/mp4,video/quicktime,video/webm" capture="user" disabled={busy} className="min-h-12 w-full text-sm" onChange={e=>{const file=e.target.files?.[0];if(file)void upload(file);}}/>
    </label>
    <p className="text-xs text-white/70">Short MP4, MOV or WebM, up to 50 MB. On supported phones, opens the camera. Keep personal or medical details out of videos.</p>
    <p role="status" className="text-sm">{status}</p>
  </div>;
}
