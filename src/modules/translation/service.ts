import { createHash } from "node:crypto";
import { reserveTranslationUsage,releaseTranslationUsage } from "../../database/repositories/translation-usage";
import type { LanguageCode } from "../../database/repositories/user-preferences";
type CacheEntry={value:string;expiresAt:number};
type ProviderResponse={responseStatus?:number;responseData?:{translatedText?:string}};
type FetchLike=(input:RequestInfo|URL,init?:RequestInit)=>Promise<Response>;
const cache=new Map<string,CacheEntry>();
const CACHE_LIMIT=500,CACHE_TTL_MS=60*60*1000,MAX_TEXT_LENGTH=800,PROVIDER_INTERVAL_MS=1_000;
let nextProviderRequestAt=0;
export class TranslationError extends Error{constructor(message:string){super(message);this.name="TranslationError";}}
function cacheKey(text:string,target:LanguageCode):string{return createHash("sha256").update(target).update("\0").update(text).digest("hex");}
function readCache(key:string):string|undefined{
 const entry=cache.get(key);if(!entry)return undefined;if(entry.expiresAt<=Date.now()){cache.delete(key);return undefined;}cache.delete(key);cache.set(key,entry);return entry.value;
}
function writeCache(key:string,value:string):void{
 cache.delete(key);if(cache.size>=CACHE_LIMIT){const oldest=cache.keys().next().value as string|undefined;if(oldest)cache.delete(oldest);}cache.set(key,{value,expiresAt:Date.now()+CACHE_TTL_MS});
}
export async function translateText(userId:string,input:string,target:LanguageCode,request:FetchLike=fetch):Promise<string>{
 const text=input.trim();if(!text)throw new TranslationError("There is no text to translate.");
 if(text.length>MAX_TEXT_LENGTH)throw new TranslationError("This text is too long to translate (800 characters maximum).");
 if(target==="en")return text;
 const key=cacheKey(text,target),cached=readCache(key);if(cached)return cached;
 const now=Date.now();if(now<nextProviderRequestAt)throw new TranslationError("Translation is temporarily rate-limited. Wait a moment and try again.");
 if(!reserveTranslationUsage(userId,text.length))throw new TranslationError("The free translation allowance is currently exhausted. Try again tomorrow.");
 nextProviderRequestAt=now+PROVIDER_INTERVAL_MS;
 try{
  const url=new URL("https://api.mymemory.translated.net/get");url.searchParams.set("q",text);url.searchParams.set("langpair","en|"+target);
  const response=await request(url,{method:"GET",signal:AbortSignal.timeout(4_500)});
  if(!response.ok)throw new TranslationError("The translation service returned an error.");
  const raw=await response.text();if(raw.length>20_000)throw new TranslationError("The translation service returned an oversized response.");
  let payload:ProviderResponse;try{payload=JSON.parse(raw) as ProviderResponse;}catch{throw new TranslationError("The translation service returned an invalid response.");}
  const translated=payload.responseData?.translatedText?.trim();
  if(payload.responseStatus!==200||!translated)throw new TranslationError("No translation was available for this text.");
  writeCache(key,translated);return translated;
 }catch(error){
  releaseTranslationUsage(userId,text.length);
  if(error instanceof TranslationError)throw error;
  throw new TranslationError("The translation service timed out or is unavailable.");
 }
}
