import { IDENTITY_FIELD_KEYS, type DirectorySort, type PersonRecord } from "./types";

const FULL_BIRTHDAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const YEARLESS_BIRTHDAY = /^--(\d{2})-(\d{2})$/;
export const BIRTHDAY_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const CALLING_CODES = new Set([
  "1", "7", "20", "27", "30", "31", "32", "33", "34", "36", "39", "40", "41", "43", "44", "45", "46", "47", "48", "49",
  "51", "52", "53", "54", "55", "56", "57", "58", "60", "61", "62", "63", "64", "65", "66", "81", "82", "84", "86", "90", "91", "92", "93", "94", "95", "98",
  "211", "212", "213", "216", "218", "220", "221", "222", "223", "224", "225", "226", "227", "228", "229", "230", "231", "232", "233", "234", "235", "236", "237", "238", "239", "240", "241", "242", "243", "244", "245", "246", "248", "249", "250", "251", "252", "253", "254", "255", "256", "257", "258", "260", "261", "262", "263", "264", "265", "266", "267", "268", "269", "290", "291", "297", "298", "299",
  "350", "351", "352", "353", "354", "355", "356", "357", "358", "359", "370", "371", "372", "373", "374", "375", "376", "377", "378", "379", "380", "381", "382", "383", "385", "386", "387", "389",
  "420", "421", "423", "500", "501", "502", "503", "504", "505", "506", "507", "508", "509", "590", "591", "592", "593", "594", "595", "596", "597", "598", "599",
  "670", "672", "673", "674", "675", "676", "677", "678", "679", "680", "681", "682", "683", "685", "686", "687", "688", "689", "690", "691", "692",
  "850", "852", "853", "855", "856", "880", "886", "960", "961", "962", "963", "964", "965", "966", "967", "968", "970", "971", "972", "973", "974", "975", "976", "977", "992", "993", "994", "995", "996", "998",
]);

export interface BirthdayParts {
  day: string;
  month: string;
  year: string;
}

export interface PhoneParts {
  countryCode: string;
  nationalNumber: string;
}

export function calculateAge(birthday: unknown, today = new Date()): number | null {
  const match = (typeof birthday === "string" ? birthday : "").match(FULL_BIRTHDAY);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidDateParts(year, month, day)) return null;

  let age = today.getFullYear() - year;
  const currentMonth = today.getMonth() + 1;
  if (currentMonth < month || (currentMonth === month && today.getDate() < day)) age -= 1;
  return age >= 0 ? age : null;
}

export function normalizeBirthday(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return "";

  const full = trimmed.match(FULL_BIRTHDAY);
  if (full) {
    const [year, month, day] = [Number(full[1]), Number(full[2]), Number(full[3])];
    return isValidDateParts(year, month, day) ? trimmed : null;
  }

  const yearless = trimmed.match(YEARLESS_BIRTHDAY);
  if (!yearless) return null;
  const month = Number(yearless[1]);
  const day = Number(yearless[2]);
  return isValidMonthDay(month, day) ? trimmed : null;
}

export function normalizeISODate(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const match = trimmed.match(FULL_BIRTHDAY);
  if (!match) return null;
  return isValidDateParts(Number(match[1]), Number(match[2]), Number(match[3])) ? trimmed : null;
}

export function parseBirthday(value: unknown): BirthdayParts {
  if (typeof value !== "string") return { day: "", month: "", year: "" };
  const full = value.match(FULL_BIRTHDAY);
  if (full) return { day: full[3], month: full[2], year: full[1] };
  const partial = value.match(YEARLESS_BIRTHDAY);
  if (partial) return { day: partial[2], month: partial[1], year: "" };
  return { day: "", month: "", year: "" };
}

export function buildBirthday(parts: BirthdayParts): string | null {
  const day = digitsOnly(parts.day);
  const month = digitsOnly(parts.month);
  const year = digitsOnly(parts.year);
  if (!day && !month && !year) return "";
  if (!day || !month) return null;
  const paddedDay = day.padStart(2, "0");
  const paddedMonth = month.padStart(2, "0");
  return normalizeBirthday(year ? `${year}-${paddedMonth}-${paddedDay}` : `--${paddedMonth}-${paddedDay}`);
}

export function formatBirthday(value: unknown, today = new Date()): string | null {
  const parts = parseBirthday(value);
  if (!parts.day || !parts.month) return null;
  const day = Number(parts.day);
  const month = Number(parts.month);
  const base = `${ordinal(day)} ${BIRTHDAY_MONTHS[month - 1]}`;
  if (!parts.year) return base;
  const next = nextBirthdayTimestamp(value, today);
  if (!Number.isFinite(next)) return base;
  const turning = new Date(next).getFullYear() - Number(parts.year);
  return `${base} (Turning ${turning})`;
}

export function parsePhoneNumber(value: unknown): PhoneParts {
  if (typeof value !== "string") return { countryCode: "", nationalNumber: "" };
  const trimmed = value.trim();
  const digits = digitsOnly(trimmed);
  if (!digits) return { countryCode: "", nationalNumber: "" };
  if (!trimmed.startsWith("+")) {
    return { countryCode: "", nationalNumber: digits.replace(/^0/, "") };
  }
  for (const length of [3, 2, 1]) {
    const code = digits.slice(0, length);
    if (CALLING_CODES.has(code) && digits.length > length) {
      return { countryCode: code, nationalNumber: digits.slice(length) };
    }
  }
  const fallbackLength = Math.min(3, Math.max(1, digits.length - 1));
  return { countryCode: digits.slice(0, fallbackLength), nationalNumber: digits.slice(fallbackLength) };
}

export function buildPhoneNumber(parts: PhoneParts): string | null {
  const countryCode = digitsOnly(parts.countryCode);
  const nationalNumber = digitsOnly(parts.nationalNumber).replace(/^0+/, "");
  if (!countryCode && !nationalNumber) return "";
  if (!nationalNumber || countryCode.length > 3) return null;
  return countryCode ? `+${countryCode}${nationalNumber}` : `0${nationalNumber}`;
}

export function normalizeTaxonomyValue(value: string): string {
  const withoutHash = value.trim().replace(/^#+/, "");
  if (!withoutHash) return "";
  const slug = withoutHash
    .normalize("NFKC")
    .replace(/\s+/g, "-")
    .replace(/[^\p{L}\p{N}_/-]+/gu, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^[-/]+|[-/]+$/g, "");
  return slug ? `#${slug}` : "";
}

export function normalizeTagValue(value: string): string {
  const withoutHash = value.trim().replace(/^#+/, "");
  if (!withoutHash) return "";
  return withoutHash
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^\p{L}\p{N}_/-]+/gu, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^[-/]+|[-/]+$/g, "");
}

export function formatTagLabel(value: string): string {
  return stripTagPrefix(value).replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
}

export function stripTagPrefix(value: string): string {
  return value.replace(/^#+/, "");
}

export function tagName(value: string): string {
  return stripTagPrefix(value).trim();
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

function ordinal(day: number): string {
  const remainder100 = day % 100;
  if (remainder100 >= 11 && remainder100 <= 13) return `${day}th`;
  if (day % 10 === 1) return `${day}st`;
  if (day % 10 === 2) return `${day}nd`;
  if (day % 10 === 3) return `${day}rd`;
  return `${day}th`;
}

function isValidDateParts(year: number, month: number, day: number): boolean {
  const candidate = new Date(year, month - 1, day);
  return (
    candidate.getFullYear() === year &&
    candidate.getMonth() === month - 1 &&
    candidate.getDate() === day
  );
}

function isValidMonthDay(month: number, day: number): boolean {
  if (month === 2 && day === 29) return true;
  return isValidDateParts(2001, month, day);
}

export function nextBirthdayTimestamp(birthday: unknown, today = new Date()): number {
  const raw = typeof birthday === "string" ? birthday : "";
  const full = raw.match(FULL_BIRTHDAY);
  const partial = raw.match(YEARLESS_BIRTHDAY);
  const match = full ?? partial;
  if (!match) return Number.POSITIVE_INFINITY;

  const month = Number(full ? full[2] : partial?.[1]);
  const day = Number(full ? full[3] : partial?.[2]);
  if (!isValidMonthDay(month, day)) return Number.POSITIVE_INFINITY;

  let year = today.getFullYear();
  let candidate = birthdayInYear(year, month, day);
  const startOfToday = new Date(year, today.getMonth(), today.getDate()).getTime();
  if (candidate.getTime() < startOfToday) candidate = birthdayInYear(year + 1, month, day);
  return candidate.getTime();
}

function birthdayInYear(year: number, month: number, day: number): Date {
  if (month === 2 && day === 29 && !isLeapYear(year)) return new Date(year, 2, 1);
  return new Date(year, month - 1, day);
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

export function sanitizeFileName(name: string): string {
  const sanitized = name
    .replace(/[\\/:*?"<>|#[\]^]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/[. ]+$/g, "")
    .trim();
  return sanitized || "Untitled person";
}

export function chooseAvailablePath(folder: string, name: string, existing: Set<string>): string {
  const safeName = sanitizeFileName(name);
  const prefix = folder ? `${folder}/` : "";
  let candidate = `${prefix}${safeName}.md`;
  let suffix = 2;
  while (existing.has(candidate.toLocaleLowerCase())) {
    candidate = `${prefix}${safeName} (${suffix}).md`;
    suffix += 1;
  }
  return candidate;
}

export function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toLocaleUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toLocaleUpperCase();
}

export function resolvePersonName(properties: Record<string, unknown>): string | null {
  for (const key of IDENTITY_FIELD_KEYS) {
    const value = properties[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

export function ensureIdentityFieldConfiguration<T extends { key: string; enabled: boolean; defaultVisible: boolean }>(
  fields: T[],
): void {
  const identities = fields.filter((field) => (IDENTITY_FIELD_KEYS as readonly string[]).includes(field.key));
  if (!identities.length) return;
  let enabled = identities.filter((field) => field.enabled);
  if (!enabled.length) {
    identities[0].enabled = true;
    enabled = [identities[0]];
  }
  if (!enabled.some((field) => field.defaultVisible)) enabled[0].defaultVisible = true;
}

export function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map(stringFromScalar).filter((item): item is string => item !== null).map((item) => item.trim()).filter(Boolean);
  }
  if (typeof value === "string") {
    return value.split(/\r?\n|,/).map((item) => item.trim()).filter(Boolean);
  }
  if (value === null || value === undefined || value === "") return [];
  const scalar = stringFromScalar(value);
  return scalar === null ? [] : [scalar];
}

export function isEmptyValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0 || value.every(isEmptyValue);
  return false;
}

export function isEditableUnknown(value: unknown): boolean {
  return (
    value === null ||
    value === undefined ||
    ["string", "number", "boolean"].includes(typeof value) ||
    (Array.isArray(value) && value.every((item) => ["string", "number", "boolean"].includes(typeof item)))
  );
}

export function formatValue(value: unknown): string {
  if (Array.isArray(value)) return value.map(formatValue).filter(Boolean).join(", ");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return JSON.stringify(value) ?? "";
  return stringFromScalar(value) ?? "";
}

function stringFromScalar(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (typeof value === "number") return value.toString();
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "boolean") return value ? "true" : "false";
  return null;
}

export function personMatches(person: PersonRecord, query: string): boolean {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return true;
  const keys = [
    "name",
    "full-name",
    "aliases",
    "nickname",
    "pronouns",
    "relation",
    "company",
    "occupation",
    "email",
    "phone",
    "website",
    "social",
    "location",
    "tags",
    "met",
  ];
  return keys.some((key) => {
    const raw = formatValue(person.properties[key]).toLocaleLowerCase();
    if (raw.includes(needle)) return true;
    if (key !== "tags" && key !== "relation" && key !== "location") return false;
    return asStringArray(person.properties[key]).some((value) =>
      formatTagLabel(value).toLocaleLowerCase().includes(needle),
    );
  });
}

export function sortPeople(people: PersonRecord[], sort: DirectorySort, today = new Date()): PersonRecord[] {
  const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });
  return [...people].sort((a, b) => {
    if (sort === "name-desc") return collator.compare(b.name, a.name);
    if (sort === "modified") return b.mtime - a.mtime || collator.compare(a.name, b.name);
    if (sort === "favorite") {
      const delta = Number(b.properties.favorite === true) - Number(a.properties.favorite === true);
      return delta || collator.compare(a.name, b.name);
    }
    if (sort === "last-contact") {
      const delta = dateTimestamp(b.properties["last-contact"]) - dateTimestamp(a.properties["last-contact"]);
      return delta || collator.compare(a.name, b.name);
    }
    if (sort === "birthday") {
      const delta = nextBirthdayTimestamp(a.properties.birthday, today) - nextBirthdayTimestamp(b.properties.birthday, today);
      return delta || collator.compare(a.name, b.name);
    }
    return collator.compare(a.name, b.name);
  });
}

function dateTimestamp(value: unknown): number {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return 0;
  const timestamp = new Date(`${value}T00:00:00`).getTime();
  return Number.isFinite(timestamp) ? timestamp : 0;
}

export function isPathInFolder(path: string, folder: string): boolean {
  const normalizedFolder = folder.replace(/^\/+|\/+$/g, "");
  return normalizedFolder ? path.startsWith(`${normalizedFolder}/`) : !path.includes("/");
}

export function filterFolderPaths(paths: string[], query: string): string[] {
  const needle = query.trim().toLocaleLowerCase();
  const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });
  return paths
    .filter((path) => !needle || path.toLocaleLowerCase().includes(needle))
    .sort((a, b) => {
      if (needle) {
        const aPrefix = a.toLocaleLowerCase().startsWith(needle);
        const bPrefix = b.toLocaleLowerCase().startsWith(needle);
        if (aPrefix !== bPrefix) return aPrefix ? -1 : 1;
      }
      return collator.compare(a, b);
    });
}

export function toPropertyKey(input: string): string {
  return input
    .trim()
    .toLocaleLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
