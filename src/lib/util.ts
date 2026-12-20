export function newId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  const bytes = new Uint8Array(16);
  if (c && typeof c.getRandomValues === "function") c.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Locates an excerpt in the source text, tolerating differences in whitespace and line breaks. */
export function findExcerpt(rawText: string, excerpt: string): { start: number; end: number } | null {
  const trimmed = excerpt.trim();
  if (!trimmed) return null;
  const direct = rawText.indexOf(trimmed);
  if (direct >= 0) return { start: direct, end: direct + trimmed.length };
  const pattern = trimmed.split(/\s+/).map(escapeRegExp).join("\\s+");
  const match = new RegExp(pattern).exec(rawText);
  return match ? { start: match.index, end: match.index + match[0].length } : null;
}

const STOP_WORDS = new Set([
  "the", "a", "an", "of", "and", "or", "for", "to", "in", "on", "by", "is", "are", "be", "any", "all",
  "from", "with", "this", "that", "we", "will", "not", "no", "as", "at",
]);

export function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/[\s-]+/)
    .filter((word) => word.length > 2 && !STOP_WORDS.has(word))
    .map((word) => (word.length > 4 ? word.replace(/(ing|ed|es|s)$/, "") : word));
}

export function jaccard(a: string, b: string): number {
  const left = new Set(tokens(a));
  const right = new Set(tokens(b));
  if (left.size === 0 || right.size === 0) return 0;
  let shared = 0;
  for (const word of left) if (right.has(word)) shared += 1;
  return shared / (left.size + right.size - shared);
}
