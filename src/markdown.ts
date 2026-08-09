export interface DocumentParts {
  prefix: string;
  body: string;
}

export function splitDocument(content: string): DocumentParts {
  const normalized = content.replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) return { prefix: "", body: normalized };

  const closingPattern = /^---[\t ]*$/gm;
  closingPattern.lastIndex = 4;
  const closing = closingPattern.exec(normalized);
  if (!closing) return { prefix: "", body: normalized };
  const closingLineEnd = normalized.indexOf("\n", closing.index + closing[0].length);
  if (closingLineEnd < 0) return { prefix: normalized, body: "" };
  return {
    prefix: normalized.slice(0, closingLineEnd + 1),
    body: normalized.slice(closingLineEnd + 1),
  };
}

export function replaceDocumentBody(content: string, body: string): string {
  const { prefix } = splitDocument(content);
  const cleanBody = normalizeBody(body);
  if (!prefix) return cleanBody;
  return cleanBody ? `${prefix}\n${cleanBody}` : prefix.trimEnd() + "\n";
}

export function readStructuredNotes(body: string): string[] {
  const section = findNotesSection(body);
  if (!section) return [];
  return section.content
    .split("\n")
    .map((line) => line.match(/^\s*[-*+]\s+(.+?)\s*$/)?.[1] ?? "")
    .filter(Boolean);
}

export function writeStructuredNotes(body: string, notes: string[]): string {
  const cleanedNotes = notes.map(cleanNote).filter(Boolean);
  const section = findNotesSection(body);
  const before = section ? body.slice(0, section.start) : body;
  const after = section ? body.slice(section.end) : "";
  const block = cleanedNotes.length
    ? `## Notes\n\n${cleanedNotes.map((note) => `- ${note}`).join("\n")}`
    : "";
  return joinBodyParts(before, block, after);
}

function findNotesSection(body: string): { start: number; end: number; content: string } | null {
  const heading = /^##\s+Notes\s*$/gim;
  const match = heading.exec(body);
  if (!match) return null;

  const contentStart = match.index + match[0].length;
  const remainder = body.slice(contentStart);
  const nextHeading = /^#{1,2}\s+.+$/m.exec(remainder);
  const end = nextHeading ? contentStart + nextHeading.index : body.length;
  return { start: match.index, end, content: body.slice(contentStart, end) };
}

function cleanNote(note: string): string {
  return note.replace(/\r?\n+/g, " ").trim();
}

function joinBodyParts(...parts: string[]): string {
  return parts
    .map((part) => part.trim())
    .filter(Boolean)
    .join("\n\n")
    .concat(parts.some((part) => part.trim()) ? "\n" : "");
}

function normalizeBody(body: string): string {
  const trimmed = body.replace(/\r\n/g, "\n").trim();
  return trimmed ? `${trimmed}\n` : "";
}
