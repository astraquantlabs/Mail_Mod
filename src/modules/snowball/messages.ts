export type SnowballMessageKind="hit"|"miss"|"collect";
export const SNOWBALL_MESSAGES=await Bun.file(new URL("../../../data/snowball-messages.json",import.meta.url)).json() as Record<SnowballMessageKind,string[]>;
export function pickSnowballMessage(kind:SnowballMessageKind,random:()=>number=Math.random):string{
 const options=SNOWBALL_MESSAGES[kind];
 if(!options.length)throw new Error("Snowball message catalogue is empty: "+kind);
 const value=random();
 const index=Math.min(options.length-1,Math.max(0,Math.floor((Number.isFinite(value)?value:0)*options.length)));
 return options[index]!;
}
