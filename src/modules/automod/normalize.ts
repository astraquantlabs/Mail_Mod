export function normalizeForModeration(input: string): string {
  return input.normalize("NFKC")
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/gu, "")
    .toLowerCase()
    .normalize("NFD").replace(/\p{M}/gu, "")
    .replace(/[0@]/gu, "o").replace(/[1!|]/gu, "i")
    .replace(/[3]/gu, "e").replace(/[4@]/gu, "a")
    .replace(/[5$]/gu, "s").replace(/[7+]/gu, "t")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/(.)\1{2,}/gu, "$1$1")
    .trim().replace(/\s+/gu, " ");
}
