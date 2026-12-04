import type { Attachment } from "discord.js";
export type ModerationFinding={rule:string;score:number;reason:string};
type FetchLike=(input:string|URL|Request,init?:RequestInit)=>Promise<Response>;
const ENDPOINT="https://api.openai.com/v1/moderations";
export async function moderateWithOpenAI(input:{apiKey:string;text:string;images?:Attachment[];fetcher?:FetchLike;timeoutMs?:number}):Promise<ModerationFinding[]>{
 const text=input.text.slice(0,8_000),images=(input.images??[]).filter(a=>a.contentType?.startsWith("image/")).slice(0,3);
 if(!text.trim()&&!images.length)return [];
 const content:Array<Record<string,unknown>>=[];if(text.trim())content.push({type:"text",text});
 for(const image of images)content.push({type:"image_url",image_url:{url:image.url}});
 const fetcher=input.fetcher??fetch,controller=new AbortController(),timer=setTimeout(()=>controller.abort(),input.timeoutMs??2_500);
 try{
  const response=await fetcher(ENDPOINT,{method:"POST",headers:{Authorization:"Bearer "+input.apiKey,"Content-Type":"application/json"},body:JSON.stringify({model:"omni-moderation-latest",input:[{role:"user",content}]}),signal:controller.signal});
  if(!response.ok)throw new Error("OpenAI moderation returned HTTP "+response.status);
  const payload=await response.json() as {results?:Array<{flagged?:boolean;categories?:Record<string,boolean>}>};
  const result=payload.results?.[0];if(!result?.flagged)return [];
  const categories=Object.entries(result.categories??{}).filter(([,flagged])=>flagged).map(([name])=>name).slice(0,8);
  return [{rule:"ai_moderation",score:45,reason:"External moderation flagged: "+(categories.join(", ")||"policy category")}];
 }finally{clearTimeout(timer);}
}
