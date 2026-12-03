const joins=new Map<string,number[]>(),raidUntil=new Map<string,number>();
export type RaidResult={count:number;triggered:boolean;active:boolean;until:number};
export function recordJoin(guildId:string,now=Date.now(),threshold=8,windowMs=10_000):RaidResult{
 const recent=(joins.get(guildId)??[]).filter(time=>now-time<windowMs);recent.push(now);joins.set(guildId,recent);
 const wasActive=(raidUntil.get(guildId)??0)>now,triggered=recent.length>=threshold&&!wasActive;
 if(triggered)raidUntil.set(guildId,now+5*60_000);
 const until=raidUntil.get(guildId)??0;
 if(joins.size>5_000){for(const[id,times]of joins)if(!times.length||now-times[times.length-1]!>windowMs*3)joins.delete(id);}
 if(raidUntil.size>5_000){for(const[id,end]of raidUntil)if(end<=now)raidUntil.delete(id);}
 while(joins.size>5_000){const oldest=joins.keys().next().value as string|undefined;if(!oldest)break;joins.delete(oldest);}
 while(raidUntil.size>5_000){const oldest=raidUntil.keys().next().value as string|undefined;if(!oldest)break;raidUntil.delete(oldest);}
 return{count:recent.length,triggered,active:until>now,until};
}
export function clearRaidState():void{joins.clear();raidUntil.clear();}
