export function getStringConfigList(config:Record<string,unknown>,key:string):string[]{
 const value=config[key];
 return Array.isArray(value)?[...new Set(value.filter((item):item is string=>typeof item==="string"&&item.length>0))]:[];
}
export function isAutomodExempt(input:{
 channelId:string;
 roleIds:readonly string[];
 allowedChannels:readonly string[];
 allowedRoles:readonly string[];
}):boolean{
 return input.allowedChannels.includes(input.channelId)||input.roleIds.some(roleId=>input.allowedRoles.includes(roleId));
}
