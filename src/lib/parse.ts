/** Small, dependency-free parsers for money, durations and dates. */

export interface Money {
  text: string;
  index: number;
  amount: number;
  currency: string;
}

export interface Duration {
  text: string;
  index: number;
  days: number;
}

export interface FoundDate {
  text: string;
  index: number;
  iso: string;
  /** True when a numeric date such as 03/04/2026 could be read two ways. */
  ambiguous: boolean;
}

const CURRENCY = "S\\$|US\\$|A\\$|HK\\$|NT\\$|\\$|SGD|USD|EUR|GBP|AUD|MYR|INR|HKD|RM|Rs\\.?|₹|€|£";
const CODE = "SGD|USD|EUR|GBP|AUD|MYR|INR|HKD";
const NUMBER = "\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?";
const MULTIPLIER = "(?:\\s?(million|mil|thousand|lakhs?|crores?|m|k)\\b)?";

const CURRENCY_CODES: Record<string, string> = {
  "S$": "SGD",
  "US$": "USD",
  "A$": "AUD",
  "HK$": "HKD",
  "NT$": "TWD",
  RM: "MYR",
  RS: "INR",
  "RS.": "INR",
  "₹": "INR",
  "€": "EUR",
  "£": "GBP",
};

function multiplierValue(word: string | undefined): number {
  switch ((word ?? "").toLowerCase()) {
    case "million":
    case "mil":
    case "m":
      return 1_000_000;
    case "thousand":
    case "k":
      return 1_000;
    case "lakh":
    case "lakhs":
      return 100_000;
    case "crore":
    case "crores":
      return 10_000_000;
    default:
      return 1;
  }
}

export function normaliseCurrency(raw: string): string {
  const key = raw.toUpperCase();
  return CURRENCY_CODES[key] ?? CURRENCY_CODES[raw] ?? (raw === "$" ? "$" : key);
}

/** Finds every currency amount in the text, in order of appearance. */
export function parseAmounts(text: string): Money[] {
  const found: Money[] = [];
  const prefixed = new RegExp(`(?<![A-Za-z])(${CURRENCY})\\s?(${NUMBER})${MULTIPLIER}`, "gi");
  for (const match of text.matchAll(prefixed)) {
    const amount = Number(match[2].replace(/,/g, "")) * multiplierValue(match[3]);
    if (Number.isFinite(amount)) {
      found.push({ text: match[0], index: match.index, amount, currency: normaliseCurrency(match[1]) });
    }
  }
  const suffixed = new RegExp(`(?<![\\w$.,])(${NUMBER})${MULTIPLIER}\\s?(${CODE})\\b`, "gi");
  for (const match of text.matchAll(suffixed)) {
    const amount = Number(match[1].replace(/,/g, "")) * multiplierValue(match[2]);
    if (Number.isFinite(amount)) {
      found.push({ text: match[0], index: match.index, amount, currency: normaliseCurrency(match[3]) });
    }
  }
  found.sort((a, b) => a.index - b.index);
  const result: Money[] = [];
  for (const item of found) {
    const last = result[result.length - 1];
    if (last && item.index < last.index + last.text.length) continue;
    result.push(item);
  }
  return result;
}

export function formatMoney(amount: number, currency: string): string {
  const digits = Number.isInteger(amount) ? 0 : 2;
  const number = amount.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: 2 });
  return currency === "$" ? `$${number}` : `${currency} ${number}`;
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  fifteen: 15,
  eighteen: 18,
  twenty: 20,
  "twenty-four": 24,
  thirty: 30,
  "thirty-six": 36,
  forty: 40,
  "forty-five": 45,
  sixty: 60,
  ninety: 90,
};

const UNIT_DAYS: Record<string, number> = { day: 1, week: 7, month: 30, year: 365 };

const WORD_ALTERNATIVES = Object.keys(NUMBER_WORDS)
  .sort((a, b) => b.length - a.length)
  .join("|");

/** Finds the first duration such as "30 days", "twelve (12) months" or "2-year". */
export function parseDuration(text: string): Duration | null {
  const pattern = new RegExp(
    `(?<![\\w.$,])(\\d+|${WORD_ALTERNATIVES})(?:\\s*\\(\\d+\\))?[\\s-]*(?:business |working |calendar )?(day|week|month|year)s?\\b`,
    "i",
  );
  const match = pattern.exec(text);
  if (!match) return null;
  const rawCount = match[1].toLowerCase();
  const count = /^\d+$/.test(rawCount) ? Number(rawCount) : NUMBER_WORDS[rawCount];
  if (!Number.isFinite(count)) return null;
  return {
    text: match[0],
    index: match.index,
    days: count * UNIT_DAYS[match[2].toLowerCase()],
  };
}

export function formatDuration(days: number): string {
  if (days === 0) return "None";
  if (days % 365 === 0) return `${days / 365} year${days === 365 ? "" : "s"}`;
  if (days % 30 === 0) return `${days / 30} month${days === 30 ? "" : "s"}`;
  if (days % 7 === 0) return `${days / 7} week${days === 7 ? "" : "s"}`;
  return `${days} day${days === 1 ? "" : "s"}`;
}

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

const MONTH_PATTERN =
  "Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?";

function monthNumber(name: string): number {
  return MONTHS[name.slice(0, 3).toLowerCase()];
}

function toIso(year: number, month: number, day: number): string | null {
  if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Finds calendar dates. Numeric dates are read day-first unless the month would be invalid. */
export function parseDates(text: string): FoundDate[] {
  const found: FoundDate[] = [];
  const push = (match: RegExpExecArray, iso: string | null, ambiguous = false) => {
    if (iso) found.push({ text: match[0], index: match.index, iso, ambiguous });
  };

  for (const m of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) {
    push(m, toIso(Number(m[1]), Number(m[2]), Number(m[3])));
  }
  for (const m of text.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/g)) {
    const first = Number(m[1]);
    const second = Number(m[2]);
    const year = Number(m[3]);
    if (second > 12 && first <= 12) {
      push(m, toIso(year, first, second));
    } else {
      push(m, toIso(year, second, first), first <= 12 && second <= 12 && first !== second);
    }
  }
  const dayMonth = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?[\\s-]+(?:of\\s+)?(${MONTH_PATTERN})\\.?,?\\s+(\\d{4})\\b`, "gi");
  for (const m of text.matchAll(dayMonth)) {
    push(m, toIso(Number(m[3]), monthNumber(m[2]), Number(m[1])));
  }
  const monthDay = new RegExp(`\\b(${MONTH_PATTERN})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, "gi");
  for (const m of text.matchAll(monthDay)) {
    push(m, toIso(Number(m[3]), monthNumber(m[1]), Number(m[2])));
  }

  found.sort((a, b) => a.index - b.index);
  const result: FoundDate[] = [];
  for (const item of found) {
    const last = result[result.length - 1];
    if (last && item.index < last.index + last.text.length) continue;
    result.push(item);
  }
  return result;
}

export function todayIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysIso(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

/** Whole days from `fromIso` to `toIsoDate` (negative when the date is in the past). */
export function daysBetween(fromIso: string, toIsoDate: string): number {
  const [fy, fm, fd] = fromIso.split("-").map(Number);
  const [ty, tm, td] = toIsoDate.split("-").map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatIsoDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return iso;
  return `${Number(match[3])} ${MONTH_NAMES[Number(match[2]) - 1]} ${match[1]}`;
}
