export function isHoneypotChannel(channelId:string,protectedChannelId:string|null):boolean{
 return protectedChannelId!==null&&protectedChannelId.length>0&&channelId===protectedChannelId;
}
