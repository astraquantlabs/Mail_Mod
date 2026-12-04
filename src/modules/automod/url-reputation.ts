export type ReputationFinding={rule:"malicious_url";score:number;reason:string};
type FetchLike=(input:string|URL|Request,init?:RequestInit)=>Promise<Response>;
export async function checkUrlReputation(input:{apiKey:string;urls:string[];fetcher?:FetchLike;timeoutMs?:number}):Promise<ReputationFinding[]>{
 const urls=[...new Set(input.urls)].slice(0,5);if(!urls.length)return [];
 const fetcher=input.fetcher??fetch,controller=new AbortController(),timer=setTimeout(()=>controller.abort(),input.timeoutMs??2_500);
 try{
  const response=await fetcher("https://safebrowsing.googleapis.com/v4/threatMatches:find?key="+encodeURIComponent(input.apiKey),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({client:{clientId:"programming-bot",clientVersion:"0.1.0"},threatInfo:{threatTypes:["MALWARE","SOCIAL_ENGINEERING","UNWANTED_SOFTWARE","POTENTIALLY_HARMFUL_APPLICATION"],platformTypes:["ANY_PLATFORM"],threatEntryTypes:["URL"],threatEntries:urls.map(url=>({url}))}}),signal:controller.signal});
  if(!response.ok)throw new Error("Safe Browsing returned HTTP "+response.status);
  const payload=await response.json() as {matches?:Array<{threatType?:string}>};if(!payload.matches?.length)return [];
  const types=[...new Set(payload.matches.map(match=>match.threatType??"THREAT"))].slice(0,4);
  return [{rule:"malicious_url",score:100,reason:"Google Safe Browsing matched a threat: "+types.join(", ")}];
 }finally{clearTimeout(timer);}
}
