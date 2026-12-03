export function normalizeSnippetName(value:string|undefined):string|null{
 const name=value?.trim().toLowerCase()??"";
 return /^[a-z0-9_-]{1,32}$/u.test(name)?name:null;
}
