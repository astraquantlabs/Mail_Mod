export function splitAnnouncementBody(body: string, maxLength = 4_000): string[] {
  if (!Number.isInteger(maxLength) || maxLength < 1) throw new RangeError("maxLength must be a positive integer");
  if (body.length === 0) return [""];
  const chunks: string[] = [];
  let remaining = body;
  while (remaining.length > maxLength) {
    const window = remaining.slice(0, maxLength + 1);
    let boundary = window.lastIndexOf("\n");
    if (boundary < 0) boundary = Math.max(window.lastIndexOf(" "), window.lastIndexOf("\t"));
    if (boundary < 0) throw new Error("A single word exceeds the Components V2 text limit; add a line break or shorten it.");
    const end = boundary + 1;
    chunks.push(remaining.slice(0, end));
    remaining = remaining.slice(end);
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}

export function decodeEscapedNewlines(input: string): string {
  return input.replace(/\\r\\n/gu, "\n").replace(/\\n/gu, "\n").replace(/\\t/gu, "\t");
}

export function parseAccentColor(input: string | null | undefined): number | null {
  if (!input) return null;
  const normalized = input.trim().replace(/^#/u, "");
  return /^[0-9a-fA-F]{6}$/u.test(normalized) ? Number.parseInt(normalized, 16) : null;
}

export function validateBannerUrl(input: string | null | undefined): string | null {
  if (!input) return null;
  try {
    const url = new URL(input.trim());
    if (url.protocol !== "https:" || !url.hostname || url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function splitAnnouncementSections(body: string): string[] {
  return body.split(/^\s*---\s*$/mu).map(section => section.trim()).filter(Boolean);
}
