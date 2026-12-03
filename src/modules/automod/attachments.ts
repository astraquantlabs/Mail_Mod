export type AttachmentRisk={rule:"dangerous_attachment"|"suspicious_script_attachment";score:number;reason:string};
const BLOCKED_EXTENSIONS=new Set([".exe",".dll",".scr",".bat",".cmd",".com",".msi",".apk"]);
const REVIEW_EXTENSIONS=new Set([".ps1",".vbs",".js",".jar",".sh"]);
export function detectAttachmentRisk(filename:string):AttachmentRisk|null{
 const normalized=filename.trim().toLowerCase();
 const dot=normalized.lastIndexOf(".");
 if(dot<=0)return null;
 const extension=normalized.slice(dot);
 if(BLOCKED_EXTENSIONS.has(extension))return{rule:"dangerous_attachment",score:95,reason:"Potentially executable attachment."};
 if(REVIEW_EXTENSIONS.has(extension))return{rule:"suspicious_script_attachment",score:35,reason:"Script or package attachment should be reviewed before opening."};
 return null;
}
