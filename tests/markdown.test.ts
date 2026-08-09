import { describe, expect, it } from "vitest";
import {
  readStructuredNotes,
  replaceDocumentBody,
  splitDocument,
  writeStructuredNotes,
} from "../src/markdown";

const DOCUMENT = `---
type: person
name: Ada
custom-property: preserved
---

## Notes

- First note
- Second note

## Research

Handwritten content.
`;

describe("Markdown document handling", () => {
  it("separates frontmatter from the body", () => {
    const parts = splitDocument(DOCUMENT);
    expect(parts.prefix).toContain("custom-property: preserved");
    expect(parts.body).toContain("## Notes");
  });

  it("reads structured bullets", () => {
    expect(readStructuredNotes(splitDocument(DOCUMENT).body)).toEqual(["First note", "Second note"]);
  });

  it("replaces only the Notes section", () => {
    const body = writeStructuredNotes(splitDocument(DOCUMENT).body, ["Updated", "Another"]);
    expect(body).toContain("- Updated\n- Another");
    expect(body).toContain("## Research\n\nHandwritten content.");
    expect(body).not.toContain("First note");
  });

  it("removes an empty managed Notes section and preserves other sections", () => {
    const body = writeStructuredNotes(splitDocument(DOCUMENT).body, []);
    expect(body).not.toContain("## Notes");
    expect(body).toContain("## Research");
  });

  it("replaces the body without changing YAML", () => {
    const updated = replaceDocumentBody(DOCUMENT, "## Notes\n\n- New\n");
    expect(updated).toContain("custom-property: preserved");
    expect(updated).toContain("- New");
    expect(updated).not.toContain("Handwritten content.");
  });

  it("handles a Markdown file without frontmatter", () => {
    expect(replaceDocumentBody("# Old\n", "# New\n")).toBe("# New\n");
  });

  it("does not mistake YAML text containing dashes for the closing fence", () => {
    const source = `---\nname: Ada\nsummary: before---after\n---\n\nBody\n`;
    const parts = splitDocument(source);
    expect(parts.prefix).toContain("summary: before---after");
    expect(parts.body).toBe("\nBody\n");
  });
});
