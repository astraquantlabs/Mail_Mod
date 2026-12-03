type CacheEntry={value:unknown;expiresAt:number};
type FetchLike=(input:RequestInfo|URL,init?:RequestInit)=>Promise<Response>;
const cache=new Map<string,CacheEntry>(),CACHE_LIMIT=200,CACHE_TTL=30_000;
export async function fetchJson<T>(url:string,timeoutMs=5_000,request:FetchLike=fetch):Promise<T>{
 const parsed=new URL(url);if(parsed.protocol!=="https:")throw new Error("Only HTTPS API endpoints are allowed.");
 const cached=cache.get(url);if(cached&&cached.expiresAt>Date.now()){cache.delete(url);cache.set(url,cached);return cached.value as T;}
 if(cached)cache.delete(url);
 const headers:Record<string,string>={"User-Agent":"ProgrammingBot/1.0","Accept":"application/json"};
 const token=process.env.GITHUB_TOKEN;if(parsed.hostname==="api.github.com"&&token)headers.Authorization="Bearer "+token;
 const response=await request(parsed,{headers,signal:AbortSignal.timeout(timeoutMs),redirect:"error"});
 if(!response.ok)throw new Error("External API returned HTTP "+response.status);
 const body=await response.text();if(body.length>500_000)throw new Error("API response too large.");
 let value:T;try{value=JSON.parse(body) as T;}catch{throw new Error("External API returned invalid JSON.");}
 while(cache.size>=CACHE_LIMIT)cache.delete(cache.keys().next().value as string);
 cache.set(url,{value,expiresAt:Date.now()+CACHE_TTL});return value;
}
export function clearApiCache():void{cache.clear();}
