export const SNOWBALL_UPGRADES={pockets:100,shovel:150,aim:200,warmth:125} as const;
export function calculateHitChance(aimLevel:number):number{return Math.min(0.85,Math.max(0.1,0.5+aimLevel*0.05));}
export function calculateUpgradeCost(base:number,level:number):number{return Math.floor(base*(1+level*0.75));}
export function rollSnowballHit(random=Math.random(),aimLevel=0):boolean{return random<calculateHitChance(aimLevel);}
export function snowballCapacity(pocketsLevel:number):number{return 20+Math.max(0,pocketsLevel)*10;}
export function snowballCollectCooldown(warmthLevel:number):number{return Math.max(15_000,60_000-Math.max(0,warmthLevel)*5_000);}
export function snowballCollectAmount(shovelLevel:number,remainingCapacity:number):number{return Math.max(0,Math.min(3+Math.max(0,shovelLevel),remainingCapacity));}
