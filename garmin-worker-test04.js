// GymTrack Test 04 - Cloudflare Worker (module syntax). No secrets in this file.
const ORIGIN = "https://alexsalv2-ops.github.io";
const GARMIN = "https://personal.connectapi.garmin.com";
const MAX_BYTES = 12 * 1024 * 1024;
async function boundedBody(response) {
  if (!response.body) throw new Error("Missing body");
  const reader = response.body.getReader(); let chunks=[], size=0;
  try { while(true){ const {done,value}=await reader.read(); if(done)break; size+=value.byteLength; if(size>MAX_BYTES){await reader.cancel();throw new Error("File too large");} chunks.push(value); } }
  finally { reader.releaseLock(); }
  const bytes=new Uint8Array(size);let p=0;for(const chunk of chunks){bytes.set(chunk,p);p+=chunk.length;}return bytes;
}
export default {
 async fetch(request, env) {
  const origin=request.headers.get("Origin"), path=new URL(request.url).pathname;
  const headers={"Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Authorization, Content-Type","X-Content-Type-Options":"nosniff"};
  if(origin===ORIGIN)headers["Access-Control-Allow-Origin"]=ORIGIN;
  const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
  if(request.method==="GET")return reply({status:"GymTrack Worker Online",test04:true});
  if(origin!==ORIGIN)return reply({error:"Access denied"},403);
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(request.method!=="POST")return reply({error:"Method not allowed"},405);
  if(path!=="/"&&path!=="/test04")return reply({error:"Unknown endpoint"},404);
  if(!env.GARMIN_API_KEY||!env.GYMTRACK_ACCESS_KEY||env.GYMTRACK_ACCESS_KEY.length<32)return reply({error:"Secrets not configured"},503);
  if(request.headers.get("Authorization")!=="Bearer "+env.GYMTRACK_ACCESS_KEY)return reply({error:"Unauthorized"},401);
  let phase="Authentication";
  try {
   const auth=await fetch(GARMIN+"/personalapitoken-service/personal-api/personal-api-key/token",{method:"POST",redirect:"manual",headers:{Authorization:"ApiKey "+env.GARMIN_API_KEY,Accept:"*/*"}});
   if(!auth.ok)return reply({phase,garminStatus:auth.status},502);
   const token=(await auth.text()).trim();
   if(!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token))return reply({phase,error:"Invalid token response"},502);
   phase="Activities";
   const res=await fetch(GARMIN+"/activitylist-service/activities/search/activities?start=0&limit="+(path==="/test04"?"20":"5"),{redirect:"manual",headers:{Authorization:"Bearer "+token,Accept:"application/json"}});
   if(!res.ok)return reply({phase,garminStatus:res.status},502);
   const data=await res.json();
   if(path==="/")return reply({status:"Connected",activities:data});
   const list=Array.isArray(data)?data:Array.isArray(data.activities)?data.activities:Array.isArray(data.data)?data.data:[];
   const strength=list.filter(a=>/pesi|strength|weight_training|allenamento di forza/i.test(String(a.activityType?.typeKey||"")+" "+String(a.activityName||""))).sort((a,b)=>String(b.startTimeLocal||b.startTimeGMT||"").localeCompare(String(a.startTimeLocal||a.startTimeGMT||"")));
   const activity=strength[0],id=String(activity?.activityId||"");
   if(!/^[1-9]\d{0,19}$/.test(id))return reply({phase,error:"No recent strength activity found"},404);
   phase="FIT download";
   const file=await fetch(GARMIN+"/download-service/files/activity/"+id,{redirect:"manual",headers:{Authorization:"Bearer "+token,Accept:"application/zip, application/x-zip-compressed, application/octet-stream"}});
   if(!file.ok)return reply({phase,garminStatus:file.status},502);
   const bytes=await boundedBody(file),zip=bytes.length>=4&&bytes[0]===80&&bytes[1]===75&&bytes[2]===3&&bytes[3]===4,fit=bytes.length>=12&&String.fromCharCode(...bytes.slice(8,12))===".FIT";
   if(!zip&&!fit)return reply({phase,error:"Unrecognized file format"},502);
   return new Response(bytes,{status:200,headers:{...headers,"Content-Type":zip?"application/zip":"application/octet-stream","Content-Disposition":"attachment; filename=GymTrack-activity."+(zip?"zip":"fit")}});
  }catch{return reply({phase,error:"Garmin connection failed or file unavailable"},502);}
 }
};
