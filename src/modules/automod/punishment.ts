export type AutomodPunishment={strikes:number;timeoutMs:number};
export function calculateAutomodPunishment(strikes:number):AutomodPunishment{
 const safe=Math.max(0,Math.floor(strikes));
 return{strikes:safe,timeoutMs:safe>=5?30*60_000:safe>=3?5*60_000:0};
}
