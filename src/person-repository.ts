import {
  App,
  normalizePath,
  stringifyYaml,
  TFile,
  TFolder,
} from "obsidian";
import { readStructuredNotes, replaceDocumentBody, splitDocument, writeStructuredNotes } from "./markdown";
import type { KnownSettings, PersonDraft, PersonRecord } from "./types";
import {
  asStringArray,
  chooseAvailablePath,
  isEmptyValue,
  isPathInFolder,
  normalizeTaxonomyValue,
  normalizeTagValue,
  sanitizeFileName,
} from "./utils";

export class PersonRepository {
  private readonly people = new Map<string, PersonRecord>();

  constructor(
    private readonly app: App,
    private readonly settings: () => KnownSettings,
    private readonly onChange: () => void,
  ) {}

  async rebuild(): Promise<void> {
    this.people.clear();
    const folderPath = this.folderPath;
    const folder = this.app.vault.getFolderByPath(folderPath);
    if (folder) {
      for (const file of markdownFilesUnder(folder)) this.refreshFile(file, false);
    }
    this.onChange();
  }

  refreshFile(file: TFile, notify = true): void {
    if (file.extension !== "md" || !isPathInFolder(file.path, this.folderPath)) {
      this.people.delete(file.path);
      if (notify) this.onChange();
      return;
    }

    const properties = this.frontmatterFor(file);
    if (properties.type !== "person" || typeof properties.name !== "string" || !properties.name.trim()) {
      this.people.delete(file.path);
    } else {
      this.people.set(file.path, {
        path: file.path,
        basename: file.basename,
        name: properties.name.trim(),
        properties,
        mtime: file.stat.mtime,
      });
    }
    if (notify) this.onChange();
  }

  removePath(path: string): void {
    if (this.people.delete(path)) this.onChange();
  }

  renamePath(oldPath: string, file: TFile): void {
    this.people.delete(oldPath);
    this.refreshFile(file);
  }

  list(): PersonRecord[] {
    return [...this.people.values()];
  }

  get(path: string): PersonRecord | null {
    return this.people.get(path) ?? null;
  }

  isPersonFile(file: TFile | null): file is TFile {
    return Boolean(file && this.people.has(file.path));
  }

  canAdopt(file: TFile | null): file is TFile {
    return Boolean(
      file &&
      file.extension === "md" &&
      isPathInFolder(file.path, this.folderPath) &&
      !this.people.has(file.path),
    );
  }

  fileFor(path: string): TFile | null {
    return this.app.vault.getFileByPath(path);
  }

  async create(draft: PersonDraft): Promise<TFile> {
    const name = typeof draft.properties.name === "string" ? draft.properties.name.trim() : "";
    if (!name) throw new Error("Name is required.");

    await this.ensurePeopleFolder();
    const properties = prepareTaxonomyProperties(
      compactProperties({ ...draft.properties, type: "person", name }),
      this.settings().syncTaxonomyTags,
    );
    const existing = new Set(this.app.vault.getMarkdownFiles().map((file) => file.path.toLocaleLowerCase()));
    const path = chooseAvailablePath(this.folderPath, name, existing);
    const body = this.settings().notesMode === "structured"
      ? writeStructuredNotes("", draft.notes)
      : draft.body;
    const yaml = stringifyYaml(properties).trimEnd();
    const content = `---\n${yaml}\n---\n${body.trim() ? `\n${body.trim()}\n` : ""}`;
    const file = await this.app.vault.create(path, content);
    this.people.set(file.path, {
      path: file.path,
      basename: file.basename,
      name,
      properties,
      mtime: file.stat.mtime,
    });
    this.onChange();
    return file;
  }

  async adopt(file: TFile): Promise<void> {
    if (!this.canAdopt(file)) throw new Error(`Move the note into ${this.folderPath} before adding it to Known.`);
    let properties: Record<string, unknown> = {};
    await this.app.fileManager.processFrontMatter(file, (frontmatter) => {
      const data = frontmatter as Record<string, unknown>;
      data.type = "person";
      if (typeof data.name !== "string" || !data.name.trim()) data.name = file.basename;
      properties = prepareTaxonomyProperties(data, this.settings().syncTaxonomyTags);
      replaceProperties(data, properties);
    });
    const name = typeof properties.name === "string" ? properties.name.trim() : file.basename;
    this.people.set(file.path, {
      path: file.path,
      basename: file.basename,
      name,
      properties,
      mtime: Date.now(),
    });
    this.onChange();
  }

  async updateProperty(file: TFile, key: string, value: unknown): Promise<void> {
    if (key === "type") return;
    if (key === "name" && (typeof value !== "string" || !value.trim())) {
      throw new Error("Name is required.");
    }

    let properties: Record<string, unknown> = {};
    await this.app.fileManager.processFrontMatter(file, (frontmatter) => {
      const data = frontmatter as Record<string, unknown>;
      const oldTaxonomyTags = taxonomyTagNames(data);
      const normalizedValue = normalizeTaxonomyProperty(key, value, this.settings().syncTaxonomyTags);
      if (isEmptyValue(normalizedValue)) delete data[key];
      else data[key] = normalizedValue;
      data.type = "person";
      if (key === "name" && typeof normalizedValue === "string") data.name = normalizedValue.trim();
      if (this.settings().syncTaxonomyTags) synchronizeTaxonomyTags(data, oldTaxonomyTags);
      properties = compactProperties(data);
    });

    const current = this.people.get(file.path);
    if (current) {
      this.people.set(file.path, {
        ...current,
        name: typeof properties.name === "string" ? properties.name.trim() : current.name,
        properties,
        mtime: Date.now(),
      });
    }
    this.onChange();
  }

  async synchronizeTaxonomy(): Promise<void> {
    for (const person of this.list()) {
      const file = this.fileFor(person.path);
      if (!file) continue;
      let properties: Record<string, unknown> = {};
      await this.app.fileManager.processFrontMatter(file, (frontmatter) => {
        const data = frontmatter as Record<string, unknown>;
        properties = prepareTaxonomyProperties(data, true);
        replaceProperties(data, properties);
      });
      this.people.set(file.path, {
        ...person,
        properties,
        mtime: Date.now(),
      });
    }
    this.onChange();
  }

  async getBody(file: TFile): Promise<string> {
    const content = await this.app.vault.cachedRead(file);
    return splitDocument(content).body;
  }

  async getNotes(file: TFile): Promise<string[]> {
    return readStructuredNotes(await this.getBody(file));
  }

  async updateNotes(file: TFile, notes: string[]): Promise<void> {
    await this.app.vault.process(file, (content) => {
      const body = splitDocument(content).body;
      return replaceDocumentBody(content, writeStructuredNotes(body, notes));
    });
    this.touch(file);
  }

  async updateBody(file: TFile, body: string, expectedBody?: string): Promise<"saved" | "conflict"> {
    let conflict = false;
    await this.app.vault.process(file, (content) => {
      const currentBody = splitDocument(content).body;
      if (expectedBody !== undefined && currentBody !== expectedBody) {
        conflict = true;
        return content;
      }
      return replaceDocumentBody(content, body);
    });
    if (!conflict) this.touch(file);
    return conflict ? "conflict" : "saved";
  }

  async rename(file: TFile, requestedName: string): Promise<TFile> {
    const parentPath = file.parent?.path === "/" ? "" : file.parent?.path ?? this.folderPath;
    const baseName = sanitizeFileName(requestedName);
    const existing = new Set(
      this.app.vault
        .getMarkdownFiles()
        .filter((candidate) => candidate.path !== file.path)
        .map((candidate) => candidate.path.toLocaleLowerCase()),
    );
    const target = chooseAvailablePath(parentPath, baseName, existing);
    const oldPath = file.path;
    await this.app.fileManager.renameFile(file, normalizePath(target));
    this.renamePath(oldPath, file);
    return file;
  }

  async trash(file: TFile): Promise<void> {
    await this.app.fileManager.trashFile(file);
    this.removePath(file.path);
  }

  resolvePhoto(person: PersonRecord): string | null {
    const raw = person.properties.photo;
    if (typeof raw !== "string" || !raw.trim()) return null;
    const value = raw.trim();
    if (/^https:\/\//i.test(value)) return value;

    const link = value
      .replace(/^!?\[\[/, "")
      .replace(/\]\]$/, "")
      .split("|")[0]
      .trim();
    const target = this.app.metadataCache.getFirstLinkpathDest(link, person.path);
    if (!target || !isImageFile(target)) return null;
    return this.app.vault.getResourcePath(target);
  }

  get folderPath(): string {
    return normalizePath(this.settings().peopleFolder.trim().replace(/^\/+|\/+$/g, "") || "People");
  }

  private frontmatterFor(file: TFile): Record<string, unknown> {
    const source = this.app.metadataCache.getFileCache(file)?.frontmatter;
    if (!source) return {};
    const properties: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(source)) {
      if (key !== "position") properties[key] = value;
    }
    return properties;
  }

  private async ensurePeopleFolder(): Promise<void> {
    const parts = this.folderPath.split("/").filter(Boolean);
    let current = "";
    for (const part of parts) {
      current = current ? `${current}/${part}` : part;
      const existing = this.app.vault.getAbstractFileByPath(current);
      if (existing && !(existing instanceof TFolder)) throw new Error(`${current} is not a folder.`);
      if (!existing) await this.app.vault.createFolder(current);
    }
  }

  private touch(file: TFile): void {
    const current = this.people.get(file.path);
    if (current) this.people.set(file.path, { ...current, mtime: Date.now() });
    this.onChange();
  }
}

function prepareTaxonomyProperties(
  source: Record<string, unknown>,
  synchronizeTags: boolean,
): Record<string, unknown> {
  const properties = compactProperties(source);
  if (!synchronizeTags) return properties;
  properties.relation = normalizeTaxonomyProperty("relation", properties.relation, true);
  properties.location = normalizeTaxonomyProperty("location", properties.location, true);
  if (isEmptyValue(properties.relation)) delete properties.relation;
  if (isEmptyValue(properties.location)) delete properties.location;
  synchronizeTaxonomyTags(properties, []);
  return properties;
}

function normalizeTaxonomyProperty(key: string, value: unknown, enabled: boolean): unknown {
  if (!enabled) return value;
  if (key === "relation") return asStringArray(value).map(normalizeTaxonomyValue).filter(Boolean);
  if (key === "location") {
    if (Array.isArray(value)) return asStringArray(value).map(normalizeTaxonomyValue).filter(Boolean);
    return typeof value === "string" ? normalizeTaxonomyValue(value) : value;
  }
  if (key === "tags") return asStringArray(value).map(normalizeTagValue).filter(Boolean);
  return value;
}

function taxonomyTagNames(properties: Record<string, unknown>): string[] {
  const values = [
    ...asStringArray(properties.relation),
    ...asStringArray(properties.location),
  ];
  return uniqueCaseInsensitive(values.map(normalizeTagValue).filter(Boolean));
}

function synchronizeTaxonomyTags(properties: Record<string, unknown>, previous: string[]): void {
  const oldKeys = new Set(previous.map((value) => value.toLocaleLowerCase()));
  const retained = asStringArray(properties.tags)
    .map(normalizeTagValue)
    .filter(Boolean)
    .filter((value) => !oldKeys.has(value.toLocaleLowerCase()));
  const tags = uniqueCaseInsensitive([...retained, ...taxonomyTagNames(properties)]);
  if (tags.length) properties.tags = tags;
  else delete properties.tags;
}

function uniqueCaseInsensitive(values: string[]): string[] {
  const seen = new Set<string>();
  return values.filter((value) => {
    const key = value.toLocaleLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function replaceProperties(target: Record<string, unknown>, source: Record<string, unknown>): void {
  for (const key of Object.keys(target)) delete target[key];
  Object.assign(target, source);
}

function markdownFilesUnder(folder: TFolder): TFile[] {
  const files: TFile[] = [];
  for (const child of folder.children) {
    if (child instanceof TFolder) files.push(...markdownFilesUnder(child));
    else if (child instanceof TFile && child.extension === "md") files.push(child);
  }
  return files;
}

function compactProperties(properties: Record<string, unknown>): Record<string, unknown> {
  const compacted: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(properties)) {
    if (!isEmptyValue(value)) compacted[key] = value;
  }
  return compacted;
}

function isImageFile(file: TFile): boolean {
  return ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "avif"].includes(file.extension.toLocaleLowerCase());
}
