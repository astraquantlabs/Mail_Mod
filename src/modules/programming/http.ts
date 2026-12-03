export async function fetchJson<T>(url: string, timeoutMs = 5_000): Promise<T> {
 const parsed=new URL(url); if(parsed.protocol!=="https:") throw new Error("Only HTTPS API endpoints are allowed.");
 const response=await fetch(parsed,{headers:{"User-Agent":"ProgrammingBot/1.0","Accept":"application/json"},signal:AbortSignal.timeout(timeoutMs),redirect:"error"});
 if(!response.ok) throw new Error("External API returned HTTP "+response.status);
 const body=await response.text(); if(body.length>500_000) throw new Error("API response too large.");
 return JSON.parse(body) as T;
}
