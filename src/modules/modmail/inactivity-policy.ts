const DAY_MS=24*60*60*1000;
export type InactivityAction="warn"|"close"|null;
export function getInactivityAction(lastActivityAt:number,now:number):InactivityAction{
 const elapsed=now-lastActivityAt;
 if(elapsed>=4*DAY_MS)return "close";
 if(elapsed>=3*DAY_MS)return "warn";
 return null;
}
