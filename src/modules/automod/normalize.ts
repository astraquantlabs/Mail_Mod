const CONFUSABLES:Record<string,string>={а:"a",е:"e",о:"o",р:"p",с:"c",х:"x",у:"y",і:"i",ј:"j",к:"k",м:"m",т:"t",в:"b",н:"h",ѕ:"s",α:"a",ε:"e",ο:"o",ρ:"p",χ:"x",υ:"u",ι:"i",κ:"k",τ:"t"};
export function normalizeForModeration(input:string):string{
 return input.normalize("NFKC").replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/gu,"").toLowerCase()
  .replace(/[аерсхуіјкмтвнѕαεορχυικτ]/gu,char=>CONFUSABLES[char]??char)
  .normalize("NFD").replace(/\p{M}/gu,"").replace(/0/gu,"o").replace(/[@4]/gu,"a").replace(/[1!|]/gu,"i")
  .replace(/3/gu,"e").replace(/[5$]/gu,"s").replace(/[7+]/gu,"t")
  .replace(/[^\p{L}\p{N}]+/gu," ").replace(/(.)\1{2,}/gu,"$1$1").trim().replace(/\s+/gu," ");
}
