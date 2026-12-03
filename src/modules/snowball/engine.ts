export const SNOWBALL_UPGRADES={pockets:100,shovel:150,aim:200,warmth:125} as const;
export function calculateHitChance(aimLevel:number):number{return Math.min(0.85,Math.max(0.1,0.5+aimLevel*0.05));}
export function calculateUpgradeCost(base:number,level:number):number{return Math.floor(base*(1+level*0.75));}
export function rollSnowballHit(random=Math.random(),aimLevel=0):boolean{return random<calculateHitChance(aimLevel);}
