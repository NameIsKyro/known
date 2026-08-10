export type BuiltInFieldKey =
  | "name"
  | "full-name"
  | "aliases"
  | "nickname"
  | "pronouns"
  | "birthday"
  | "last-contact"
  | "phone"
  | "email"
  | "website"
  | "social"
  | "address"
  | "tags"
  | "relation"
  | "location"
  | "company"
  | "occupation"
  | "met"
  | "favorite"
  | "photo";

export type FieldKind =
  | "text"
  | "textarea"
  | "number"
  | "boolean"
  | "date"
  | "link"
  | "select";

export interface FieldDefinition {
  key: string;
  label: string;
  kind: FieldKind;
  multiple: boolean;
  enabled: boolean;
  defaultVisible: boolean;
  builtIn: boolean;
  options?: string[];
}

export const AVATAR_SHAPES = ["circle", "square", "rounded", "rectangle", "oval"] as const;
export type AvatarShape = typeof AVATAR_SHAPES[number];

export type NotesMode = "structured" | "markdown";
export type RenameBehavior = "manual" | "automatic" | "prompt";
export type EmptyBirthdayDisplay = "hide" | "na";
export type DirectorySort =
  | "name-asc"
  | "name-desc"
  | "modified"
  | "birthday"
  | "favorite"
  | "last-contact";

export interface KnownSettings {
  peopleFolder: string;
  avatarShape: AvatarShape;
  notesMode: NotesMode;
  renameBehavior: RenameBehavior;
  emptyBirthdayDisplay: EmptyBirthdayDisplay;
  syncTaxonomyTags: boolean;
  defaultSort: DirectorySort;
  fields: FieldDefinition[];
}

export interface PersonRecord {
  path: string;
  basename: string;
  name: string;
  properties: Record<string, unknown>;
  mtime: number;
}

export interface PersonDraft {
  properties: Record<string, unknown>;
  notes: string[];
  body: string;
}

export interface KnownViewState {
  mode: "directory" | "profile";
  file?: string;
  relation?: string;
}

export const BUILT_IN_KEYS: readonly BuiltInFieldKey[] = [
  "name",
  "full-name",
  "aliases",
  "nickname",
  "pronouns",
  "birthday",
  "last-contact",
  "phone",
  "email",
  "website",
  "social",
  "address",
  "tags",
  "relation",
  "location",
  "company",
  "occupation",
  "met",
  "favorite",
  "photo",
];

export const DEFAULT_FIELDS: FieldDefinition[] = [
  field("name", "Name", "text", false, true),
  field("full-name", "Full name", "text", false, true),
  field("nickname", "Nickname", "text", false, true),
  field("pronouns", "Pronouns", "text", false, false),
  field("aliases", "Aliases", "text", true, true),
  field("relation", "Relation", "text", true, true),
  field("favorite", "Favorite", "boolean", false, true),
  field("birthday", "Birthday", "date", false, true),
  field("last-contact", "Last contact", "date", false, true),
  field("phone", "Phone", "text", true, true),
  field("email", "Email", "text", true, true),
  field("website", "Website", "link", false, false),
  field("social", "Social profiles", "link", true, false),
  field("photo", "Photo", "link", false, true),
  field("address", "Address", "textarea", false, false),
  field("tags", "Tags", "text", true, false),
  field("location", "Location", "text", false, false),
  field("company", "Company", "text", false, false),
  field("occupation", "Occupation", "text", false, false),
  field("met", "How we met", "textarea", false, false),
];

function field(
  key: BuiltInFieldKey,
  label: string,
  kind: FieldKind,
  multiple: boolean,
  defaultVisible: boolean,
): FieldDefinition {
  return {
    key,
    label,
    kind,
    multiple,
    enabled: true,
    defaultVisible,
    builtIn: true,
  };
}

export const DEFAULT_SETTINGS: KnownSettings = {
  peopleFolder: "People",
  avatarShape: "circle",
  notesMode: "structured",
  renameBehavior: "manual",
  emptyBirthdayDisplay: "hide",
  syncTaxonomyTags: true,
  defaultSort: "name-asc",
  fields: DEFAULT_FIELDS,
};

export function normalizeAvatarShape(value: unknown): AvatarShape {
  if (value === "hexagon") return "rounded";
  return typeof value === "string" && (AVATAR_SHAPES as readonly string[]).includes(value)
    ? value as AvatarShape
    : "circle";
}
