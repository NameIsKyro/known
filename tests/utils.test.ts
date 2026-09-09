import { describe, expect, it } from "vitest";
import type { PersonRecord } from "../src/types";
import {
  asStringArray,
  buildBirthday,
  buildPhoneNumber,
  calculateAge,
  chooseAvailablePath,
  ensureIdentityFieldConfiguration,
  filterFolderPaths,
  formatBirthday,
  formatTagLabel,
  initialsFor,
  isPathInFolder,
  nextBirthdayTimestamp,
  normalizeBirthday,
  normalizeISODate,
  normalizeTagValue,
  normalizeTaxonomyValue,
  parseBirthday,
  parsePhoneNumber,
  personMatches,
  resolvePersonName,
  sanitizeFileName,
  sortPeople,
  stripTagPrefix,
  toPropertyKey,
} from "../src/utils";

describe("birthdays", () => {
  it("calculates age before and on a birthday", () => {
    expect(calculateAge("1990-08-10", new Date(2026, 7, 9))).toBe(35);
    expect(calculateAge("1990-08-10", new Date(2026, 7, 10))).toBe(36);
  });

  it("does not derive an age without a year", () => {
    expect(calculateAge("--08-10", new Date(2026, 7, 10))).toBeNull();
  });

  it("accepts full and yearless dates and rejects invalid dates", () => {
    expect(normalizeBirthday("1815-12-10")).toBe("1815-12-10");
    expect(normalizeBirthday("--02-29")).toBe("--02-29");
    expect(normalizeBirthday("2025-02-29")).toBeNull();
    expect(normalizeBirthday("02-29")).toBeNull();
  });

  it("validates ordinary ISO dates", () => {
    expect(normalizeISODate("2026-08-09")).toBe("2026-08-09");
    expect(normalizeISODate("2026-02-30")).toBeNull();
    expect(normalizeISODate("09/08/2026")).toBeNull();
  });

  it("uses March 1 for a leap-day birthday in a non-leap year", () => {
    const timestamp = nextBirthdayTimestamp("--02-29", new Date(2025, 1, 28));
    expect(new Date(timestamp)).toEqual(new Date(2025, 2, 1));
  });

  it("builds birthdays from separate day, month, and optional year boxes", () => {
    expect(buildBirthday({ day: "25", month: "8", year: "" })).toBe("--08-25");
    expect(buildBirthday({ day: "25", month: "8", year: "2000" })).toBe("2000-08-25");
    expect(buildBirthday({ day: "", month: "", year: "" })).toBe("");
    expect(buildBirthday({ day: "31", month: "2", year: "" })).toBeNull();
    expect(parseBirthday("--08-25")).toEqual({ day: "25", month: "08", year: "" });
  });

  it("formats yearless and full birthdays for profiles", () => {
    expect(formatBirthday("--08-25", new Date(2026, 7, 9))).toBe("25th August");
    expect(formatBirthday("2000-08-25", new Date(2026, 7, 9))).toBe("25th August (Turning 26)");
    expect(formatBirthday("2000-08-25", new Date(2026, 7, 26))).toBe("25th August (Turning 27)");
  });
});

describe("person identity", () => {
  it("resolves the first populated identity in name, full-name, nickname order", () => {
    expect(
      resolvePersonName({
        name: "  Ada  ",
        "full-name": "Ada Lovelace",
        nickname: "Enchantress of Numbers",
      }),
    ).toBe("Ada");

    expect(
      resolvePersonName({
        name: "   ",
        "full-name": "  Ada Lovelace  ",
        nickname: "Ada",
      }),
    ).toBe("Ada Lovelace");

    expect(resolvePersonName({ nickname: "  Ada  " })).toBe("Ada");
    expect(resolvePersonName({ name: "", "full-name": [], nickname: null })).toBeNull();
  });

  it("keeps at least one identity field enabled and visible", () => {
    const fields = [
      { key: "name", enabled: false, defaultVisible: false },
      { key: "full-name", enabled: false, defaultVisible: false },
      { key: "nickname", enabled: false, defaultVisible: false },
      { key: "email", enabled: true, defaultVisible: true },
    ];

    ensureIdentityFieldConfiguration(fields);

    expect(fields[0]).toMatchObject({ key: "name", enabled: true, defaultVisible: true });
    expect(fields.slice(1)).toEqual([
      { key: "full-name", enabled: false, defaultVisible: false },
      { key: "nickname", enabled: false, defaultVisible: false },
      { key: "email", enabled: true, defaultVisible: true },
    ]);
  });
});

describe("phone numbers", () => {
  it("builds international numbers from country and national boxes", () => {
    expect(buildPhoneNumber({ countryCode: "44", nationalNumber: "020 7123 4567" })).toBe("+442071234567");
    expect(parsePhoneNumber("+44 20 7123 4567")).toEqual({ countryCode: "44", nationalNumber: "2071234567" });
  });

  it("uses a leading zero when the country code is blank", () => {
    expect(buildPhoneNumber({ countryCode: "", nationalNumber: "20 7123 4567" })).toBe("02071234567");
    expect(parsePhoneNumber("020 7123 4567")).toEqual({ countryCode: "", nationalNumber: "2071234567" });
  });

  it("rejects incomplete and overlong calling-code rows", () => {
    expect(buildPhoneNumber({ countryCode: "44", nationalNumber: "" })).toBeNull();
    expect(buildPhoneNumber({ countryCode: "1234", nationalNumber: "555" })).toBeNull();
    expect(buildPhoneNumber({ countryCode: "", nationalNumber: "" })).toBe("");
  });
});

describe("paths and values", () => {
  it("sanitizes filenames while preserving readable spaces", () => {
    expect(sanitizeFileName("  Ada / Lovelace?  ")).toBe("Ada - Lovelace-");
  });

  it("adds a numbered suffix for collisions", () => {
    const existing = new Set(["people/ada.md", "people/ada (2).md"]);
    expect(chooseAvailablePath("People", "Ada", existing)).toBe("People/Ada (3).md");
  });

  it("checks folder membership without prefix collisions", () => {
    expect(isPathInFolder("People/Ada.md", "People")).toBe(true);
    expect(isPathInFolder("People-Archive/Ada.md", "People")).toBe(false);
  });

  it("filters vault folders case-insensitively with prefix matches first", () => {
    const folders = ["Archive/People", "Contacts/Work", "People", "People/Family"];
    expect(filterFolderPaths(folders, "people")).toEqual([
      "People",
      "People/Family",
      "Archive/People",
    ]);
    expect(filterFolderPaths(folders, "work")).toEqual(["Contacts/Work"]);
    expect(filterFolderPaths(folders, "")).toEqual([
      "Archive/People",
      "Contacts/Work",
      "People",
      "People/Family",
    ]);
  });

  it("normalizes repeatable values and custom keys", () => {
    expect(asStringArray("friend, colleague\nneighbor")).toEqual(["friend", "colleague", "neighbor"]);
    expect(toPropertyKey("Favourite Café")).toBe("favourite-caf");
  });

  it("builds useful initials", () => {
    expect(initialsFor("Ada Lovelace")).toBe("AL");
    expect(initialsFor("Plato")).toBe("PL");
  });

  it("normalizes taxonomy values while hiding tag markers in the UI", () => {
    expect(normalizeTaxonomyValue("  Close Friend ")).toBe("#Close-Friend");
    expect(normalizeTaxonomyValue("#family")).toBe("#family");
    expect(stripTagPrefix("#London")).toBe("London");
  });

  it("normalizes human-readable tags and restores readable labels", () => {
    expect(normalizeTagValue("  Human Person  ")).toBe("human-person");
    expect(normalizeTagValue("#North London")).toBe("north-london");
    expect(normalizeTagValue("Design & Media")).toBe("design-media");
    expect(formatTagLabel("human-person")).toBe("human person");
    expect(formatTagLabel("#north_london")).toBe("north london");
  });
});

describe("directory search and sort", () => {
  const people: PersonRecord[] = [
    person("People/Grace.md", "Grace Hopper", { company: "US Navy", birthday: "1906-12-09", "last-contact": "2026-01-01" }, 10),
    person("People/Ada.md", "Ada Lovelace", { aliases: ["Augusta"], birthday: "1815-12-10", favorite: true, "last-contact": "2026-08-01" }, 20),
  ];

  it("searches configured identity and contact fields", () => {
    expect(personMatches(people[0], "navy")).toBe(true);
    expect(personMatches(people[1], "augusta")).toBe(true);
    expect(personMatches(people[1], "hopper")).toBe(false);
  });

  it("searches normalized tags using human-readable spacing", () => {
    const tagged = person("People/Sam.md", "Sam", { tags: ["human-person", "north-london"] }, 30);
    expect(personMatches(tagged, "human person")).toBe(true);
    expect(personMatches(tagged, "north london")).toBe(true);
  });

  it("sorts by name and modification time", () => {
    expect(sortPeople(people, "name-asc").map((item) => item.name)).toEqual(["Ada Lovelace", "Grace Hopper"]);
    expect(sortPeople(people, "modified").map((item) => item.name)).toEqual(["Ada Lovelace", "Grace Hopper"]);
  });

  it("sorts favorites first and last contact newest first", () => {
    expect(sortPeople([...people].reverse(), "favorite").map((item) => item.name)).toEqual(["Ada Lovelace", "Grace Hopper"]);
    expect(sortPeople([...people].reverse(), "last-contact").map((item) => item.name)).toEqual(["Ada Lovelace", "Grace Hopper"]);
  });
});

function person(path: string, name: string, properties: Record<string, unknown>, mtime: number): PersonRecord {
  return { path, basename: name, name, properties: { type: "person", name, ...properties }, mtime };
}
