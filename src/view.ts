import {
  Component,
  ItemView,
  MarkdownRenderer,
  Menu,
  Notice,
  setIcon,
  TFile,
  WorkspaceLeaf,
  type ViewStateResult,
} from "obsidian";
import { confirmAction, PersonFormModal, RenamePersonModal } from "./modals";
import { PersonRepository } from "./person-repository";
import type { DirectorySort, KnownSettings, KnownViewState, FieldDefinition, PersonRecord } from "./types";
import {
  asStringArray,
  formatBirthday,
  formatTagLabel,
  formatValue,
  initialsFor,
  isEmptyValue,
  personMatches,
  sortPeople,
  stripTagPrefix,
} from "./utils";

export const KNOWN_VIEW_TYPE = "known-people-view";

export interface KnownViewHost {
  repository: PersonRepository;
  config: KnownSettings;
  saveSettings(): Promise<void>;
  openDirectory(): Promise<void>;
  openPerson(path: string): Promise<void>;
  refreshViews(): void;
}

export class KnownView extends ItemView {
  private state: KnownViewState = { mode: "directory" };
  private query = "";
  private sort: DirectorySort;
  private relationFilter = "";
  private companyFilter = "";
  private tagFilter = "";
  private renderComponent?: Component;

  constructor(leaf: WorkspaceLeaf, private readonly host: KnownViewHost) {
    super(leaf);
    this.sort = host.config.defaultSort;
    this.navigation = true;
    this.icon = "users";
  }

  getViewType(): string {
    return KNOWN_VIEW_TYPE;
  }

  getDisplayText(): string {
    if (this.state.mode === "profile" && this.state.file) {
      return this.host.repository.get(this.state.file)?.name ?? "Person";
    }
    return "People";
  }

  getState(): Record<string, unknown> {
    return { ...this.state };
  }

  async setState(state: unknown, result: ViewStateResult): Promise<void> {
    const next = asViewState(state);
    this.state = next;
    if (next.mode === "directory") this.relationFilter = next.relation ?? "";
    await super.setState(state, result);
    await this.render();
  }

  protected async onOpen(): Promise<void> {
    this.contentEl.addClass("known-view");
    await this.render();
  }

  protected async onClose(): Promise<void> {
    this.renderComponent?.unload();
    this.renderComponent = undefined;
  }

  refresh(): void {
    void this.render();
  }

  private async render(): Promise<void> {
    this.renderComponent?.unload();
    this.renderComponent = new Component();
    this.renderComponent.load();
    this.contentEl.empty();

    if (this.state.mode === "profile" && this.state.file) {
      const person = this.host.repository.get(this.state.file);
      const file = this.host.repository.fileFor(this.state.file);
      if (person && file) {
        await this.renderProfile(person, file);
        return;
      }
      this.state = { mode: "directory" };
    }
    this.renderDirectory();
  }

  private renderDirectory(): void {
    const header = this.contentEl.createDiv({ cls: "known-directory-header" });
    const titleBlock = header.createDiv();
    titleBlock.createEl("p", { text: "KNOWN", cls: "known-eyebrow" });
    titleBlock.createEl("h1", { text: "People" });
    titleBlock.createEl("p", {
      text: `${this.host.repository.list().length} ${this.host.repository.list().length === 1 ? "person" : "people"} in ${this.host.repository.folderPath}`,
      cls: "known-subtitle",
    });
    const addButton = header.createEl("button", { cls: "mod-cta known-primary-button", attr: { type: "button" } });
    setIcon(addButton, "user-plus");
    addButton.createSpan({ text: "Add person" });
    addButton.addEventListener("click", () => this.openCreateModal());

    const controls = this.contentEl.createDiv({ cls: "known-directory-controls" });
    const searchWrap = controls.createDiv({ cls: "known-search" });
    setIcon(searchWrap.createSpan(), "search");
    const search = searchWrap.createEl("input", {
      type: "search",
      placeholder: "Search people",
      attr: { "aria-label": "Search people" },
    });
    search.value = this.query;
    search.addEventListener("input", () => {
      this.query = search.value;
      this.renderCards();
    });

    const select = controls.createEl("select", { attr: { "aria-label": "Sort people" } });
    addOption(select, "name-asc", "Name (ascending)");
    addOption(select, "name-desc", "Name (descending)");
    addOption(select, "modified", "Recently modified");
    addOption(select, "birthday", "Upcoming birthday");
    addOption(select, "favorite", "Favorites first");
    addOption(select, "last-contact", "Recently contacted");
    select.value = this.sort;
    select.addEventListener("change", () => {
      this.sort = select.value as KnownSettings["defaultSort"];
      this.renderCards();
    });

    this.renderFilters();

    this.contentEl.createDiv({ cls: "known-directory-results" });
    this.renderCards();
  }

  private renderCards(): void {
    const results = this.contentEl.querySelector<HTMLElement>(".known-directory-results");
    if (!results) return;
    results.empty();

    const people = sortPeople(
      this.host.repository.list().filter((person) => personMatches(person, this.query) && this.matchesFilters(person)),
      this.sort,
    );
    results.createEl("p", {
      cls: "known-results-count",
      text: `${people.length} ${people.length === 1 ? "person" : "people"}`,
    });
    if (!people.length) {
      const empty = results.createDiv({ cls: "known-empty-state" });
      setIcon(empty.createSpan(), this.query ? "search" : "users");
      empty.createEl("h2", { text: this.query ? "No people found" : "No people yet" });
      empty.createEl("p", {
        text: this.query
          ? "Try another name, company, relation, email, or phone number."
          : "Create your first person profile. It will remain an ordinary Markdown note.",
      });
      if (!this.query) {
        const button = empty.createEl("button", { cls: "mod-cta", text: "Create person" });
        button.addEventListener("click", () => this.openCreateModal());
      }
      return;
    }

    const grid = results.createDiv({ cls: "known-person-grid" });
    for (const person of people) {
      const card = grid.createDiv({
        cls: "known-person-card",
        attr: { role: "button", tabindex: "0", "aria-label": `Open ${person.name}` },
      });
      if (person.properties.favorite === true) {
        const favorite = card.createSpan({ cls: "known-card-favorite", attr: { "aria-label": "Favorite" } });
        setIcon(favorite, "star");
      }
      this.renderAvatar(card, person, "card");
      const details = card.createDiv({ cls: "known-card-details" });
      details.createEl("h2", { text: person.name });
      const subtitle = cardSubtitle(person);
      if (subtitle) details.createEl("p", { text: subtitle });
      const relation = displayTaxonomyValues(person.properties.relation);
      if (relation.length) {
        const chips = details.createDiv({ cls: "known-chip-row" });
        for (const value of relation.slice(0, 2)) this.renderRelationChip(chips, value);
      }
      const lastContact = formatValue(person.properties["last-contact"]);
      if (lastContact) details.createEl("small", { cls: "known-card-last-contact", text: `Last contact ${lastContact}` });
      card.addEventListener("click", () => void this.navigate({ mode: "profile", file: person.path }));
      card.addEventListener("keydown", (event) => {
        if (event.target !== card) return;
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        void this.navigate({ mode: "profile", file: person.path });
      });
    }
  }

  private async renderProfile(person: PersonRecord, file: TFile): Promise<void> {
    const header = this.contentEl.createDiv({ cls: "known-profile-toolbar" });
    const back = header.createEl("button", {
      cls: "clickable-icon",
      attr: { type: "button", "aria-label": "Back to people" },
    });
    setIcon(back, "arrow-left");
    back.addEventListener("click", () => void this.navigate({ mode: "directory" }));
    header.createSpan({ text: "People", cls: "known-toolbar-title" });
    const actions = header.createDiv({ cls: "known-profile-actions" });
    const favorite = actions.createEl("button", {
      cls: `clickable-icon known-favorite-toggle${person.properties.favorite === true ? " is-active" : ""}`,
      attr: {
        type: "button",
        "aria-label": person.properties.favorite === true ? "Remove from favorites" : "Add to favorites",
      },
    });
    setIcon(favorite, "star");
    favorite.addEventListener("click", async () => {
      await this.host.repository.updateProperty(file, "favorite", person.properties.favorite !== true);
      this.refresh();
    });
    const edit = actions.createEl("button", { text: "Edit", attr: { type: "button" } });
    edit.addEventListener("click", () => this.openEditModal(file, person));
    const more = actions.createEl("button", {
      cls: "clickable-icon",
      attr: { type: "button", "aria-label": "More options" },
    });
    setIcon(more, "ellipsis");
    more.addEventListener("click", (event) => this.showProfileMenu(event, person, file));

    const hero = this.contentEl.createDiv({ cls: "known-profile-hero" });
    this.renderAvatar(hero, person, "profile");
    const identity = hero.createDiv({ cls: "known-profile-identity" });
    identity.createEl("p", { text: "Person profile", cls: "known-eyebrow" });
    identity.createEl("h1", { text: person.name });
    const fullName = formatValue(person.properties["full-name"]);
    if (fullName && fullName !== person.name) identity.createEl("p", { text: fullName, cls: "known-full-name" });
    const relation = displayTaxonomyValues(person.properties.relation);
    if (relation.length) {
      const chips = identity.createDiv({ cls: "known-chip-row" });
      for (const value of relation) this.renderRelationChip(chips, value);
    }
    this.renderQuickActions(identity, person);

    this.renderProperties(person);
    const body = await this.host.repository.getBody(file);
    if (body.trim()) {
      const notes = this.contentEl.createDiv({ cls: "known-profile-notes" });
      await MarkdownRenderer.render(this.app, body, notes, person.path, this.renderComponent ?? this);
    } else {
      const emptyNotes = this.contentEl.createDiv({ cls: "known-profile-notes known-empty-notes" });
      emptyNotes.createEl("h2", { text: "Notes" });
      emptyNotes.createEl("p", { text: "No notes yet." });
    }
  }

  private renderProperties(person: PersonRecord): void {
    const excluded = new Set(["type", "position", "name", "full-name", "photo", "favorite"]);
    const fieldsByKey = new Map(this.host.config.fields.map((field) => [field.key, field]));
    const orderedKeys = [
      ...this.host.config.fields.map((field) => field.key),
      ...Object.keys(person.properties).filter((key) => !fieldsByKey.has(key)),
    ];
    const keys = [...new Set(orderedKeys)].filter((key) => {
      if (excluded.has(key)) return false;
      if (key === "birthday" && this.host.config.emptyBirthdayDisplay === "na") return true;
      return !isEmptyValue(person.properties[key]);
    });
    if (!keys.length) return;

    const section = this.contentEl.createDiv({ cls: "known-properties" });
    for (const key of keys) {
      const value = person.properties[key];
      const field = fieldsByKey.get(key);
      const row = section.createDiv({ cls: "known-property" });
      row.createDiv({ cls: "known-property-label", text: field?.label ?? humanize(key) });
      const valueEl = row.createDiv({ cls: "known-property-value" });
      this.renderPropertyValue(valueEl, key, value, field, person.path);
    }
  }

  private renderPropertyValue(
    container: HTMLElement,
    key: string,
    value: unknown,
    field: FieldDefinition | undefined,
    sourcePath: string,
  ): void {
    if (key === "birthday") {
      container.createSpan({ text: formatBirthday(value) ?? "N/A" });
      return;
    }

    if (key === "aliases") {
      const chips = container.createDiv({ cls: "known-chip-row known-chip-row--property" });
      for (const alias of asStringArray(value)) chips.createSpan({ cls: "known-chip", text: alias });
      return;
    }

    if (key === "tags") {
      const chips = container.createDiv({ cls: "known-chip-row known-chip-row--property" });
      for (const tag of asStringArray(value)) {
        chips.createSpan({ cls: "known-chip known-chip--tag", text: formatTagLabel(tag) });
      }
      return;
    }

    if (key === "relation") {
      const chips = container.createDiv({ cls: "known-chip-row known-chip-row--property" });
      for (const relation of displayTaxonomyValues(value)) this.renderRelationChip(chips, relation);
      return;
    }

    const values = Array.isArray(value) ? value : [value];
    for (const item of values) {
      const rawText = formatValue(item);
      const text = key === "location" ? formatTagLabel(rawText) : rawText;
      if (!text) continue;
      if (key === "email") {
        container.createEl("a", { text, href: `mailto:${text}` });
      } else if (key === "phone") {
        container.createEl("a", { text, href: `tel:${text.replace(/[^+\d]/g, "")}` });
      } else if (/^https:\/\//i.test(text)) {
        container.createEl("a", { text, href: text, attr: { rel: "noopener" } });
      } else if (/^!?\[\[.+\]\]$/.test(text) || field?.kind === "link") {
        void MarkdownRenderer.render(this.app, text, container, sourcePath, this.renderComponent ?? this);
      } else {
        container.createSpan({ text });
      }
    }
  }

  private renderRelationChip(container: HTMLElement, relation: string): void {
    const chip = container.createEl("button", {
      cls: "known-chip known-chip--interactive",
      text: relation,
      attr: { type: "button", "aria-label": `Show everyone related as ${relation}` },
    });
    chip.addEventListener("click", (event) => {
      event.stopPropagation();
      void this.navigate({ mode: "directory", relation });
    });
  }

  private renderAvatar(container: HTMLElement, person: PersonRecord, size: "card" | "profile"): void {
    const wrapper = container.createDiv({
      cls: `known-avatar known-avatar--${size} known-avatar--${this.host.config.avatarShape}`,
      attr: { "aria-label": `${person.name} profile photo` },
    });
    const fallback = wrapper.createSpan({ text: initialsFor(person.name) });
    const source = this.host.repository.resolvePhoto(person);
    if (!source) return;
    const image = wrapper.createEl("img", { attr: { src: source, alt: "" } });
    image.addEventListener("load", () => fallback.addClass("is-hidden"));
    image.addEventListener("error", () => image.remove());
  }

  private renderFilters(): void {
    const controls = this.contentEl.createDiv({ cls: "known-filter-row" });
    const people = this.host.repository.list();
    this.renderFilterSelect(controls, "All relations", valuesFor(people, "relation"), this.relationFilter, (value) => {
      this.relationFilter = value;
    }, formatTagLabel);
    this.renderFilterSelect(controls, "All companies", valuesFor(people, "company"), this.companyFilter, (value) => {
      this.companyFilter = value;
    });
    this.renderFilterSelect(controls, "All tags", valuesFor(people, "tags"), this.tagFilter, (value) => {
      this.tagFilter = value;
    }, formatTagLabel);
    if (this.relationFilter || this.companyFilter || this.tagFilter) {
      const clear = controls.createEl("button", { text: "Clear filters", attr: { type: "button" } });
      clear.addEventListener("click", () => {
        this.relationFilter = "";
        this.companyFilter = "";
        this.tagFilter = "";
        void this.render();
      });
    }
    if (!controls.childElementCount) controls.remove();
  }

  private renderFilterSelect(
    container: HTMLElement,
    label: string,
    values: string[],
    selected: string,
    onChange: (value: string) => void,
    labelFor: (value: string) => string = (value) => value,
  ): void {
    if (!values.length) return;
    const select = container.createEl("select", { attr: { "aria-label": label } });
    addOption(select, "", label);
    for (const value of values) addOption(select, value, labelFor(value));
    select.value = selected;
    select.addEventListener("change", () => {
      onChange(select.value);
      void this.render();
    });
  }

  private matchesFilters(person: PersonRecord): boolean {
    return (
      matchesProperty(person, "relation", this.relationFilter) &&
      matchesProperty(person, "company", this.companyFilter) &&
      matchesProperty(person, "tags", this.tagFilter)
    );
  }

  private renderQuickActions(container: HTMLElement, person: PersonRecord): void {
    const email = asStringArray(person.properties.email)[0];
    const phone = asStringArray(person.properties.phone)[0];
    const website = formatValue(person.properties.website);
    if (!email && !phone && !/^https:\/\//i.test(website)) return;
    const actions = container.createDiv({ cls: "known-quick-actions" });
    if (email) createQuickAction(actions, `mailto:${email}`, "mail", "Email");
    if (phone) createQuickAction(actions, `tel:${phone.replace(/[^+\d]/g, "")}`, "phone", "Call");
    if (/^https:\/\//i.test(website)) createQuickAction(actions, website, "globe", "Website");
  }

  private showProfileMenu(event: MouseEvent, person: PersonRecord, file: TFile): void {
    const menu = new Menu();
    menu.addItem((item) => item.setTitle("Open Markdown").setIcon("file-text").onClick(() => void this.openMarkdown(file)));
    menu.addItem((item) => item.setTitle("Copy link").setIcon("copy").onClick(() => void this.copyLink(file)));
    menu.addItem((item) =>
      item.setTitle("Reveal in file explorer").setIcon("folder-open").onClick(() => {
        this.app.workspace.trigger("reveal-in-navigation", file);
      }),
    );
    menu.addSeparator();
    menu.addItem((item) =>
      item.setTitle("Rename note").setIcon("edit-3").onClick(() => {
        new RenamePersonModal(this.app, file.basename, async (name) => {
          const renamed = await this.host.repository.rename(file, name);
          await this.navigate({ mode: "profile", file: renamed.path });
        }).open();
      }),
    );
    menu.addItem((item) =>
      item.setTitle("Delete person").setIcon("trash-2").setWarning(true).onClick(() => void this.deletePerson(person, file)),
    );
    menu.showAtMouseEvent(event);
  }

  private async deletePerson(person: PersonRecord, file: TFile): Promise<void> {
    const confirmed = await confirmAction(
      this.app,
      `Delete ${person.name}?`,
      `“${file.path}” will be moved to Obsidian’s configured trash.`,
      "Delete",
      true,
    );
    if (!confirmed) return;
    await this.host.repository.trash(file);
    new Notice(`${person.name} moved to trash.`);
    await this.navigate({ mode: "directory" });
  }

  private async openMarkdown(file: TFile): Promise<void> {
    const leaf = this.app.workspace.getLeaf("tab");
    await leaf.openFile(file);
    await this.app.workspace.revealLeaf(leaf);
  }

  private async copyLink(file: TFile): Promise<void> {
    const link = this.app.fileManager.generateMarkdownLink(file, "");
    try {
      await navigator.clipboard.writeText(link);
      new Notice("Person link copied.");
    } catch {
      new Notice(`Could not access the clipboard. Link: ${link}`);
    }
  }

  private openCreateModal(): void {
    new PersonFormModal({
      app: this.app,
      repository: this.host.repository,
      settings: () => this.host.config,
      saveSettings: () => this.host.saveSettings(),
      onCreated: (file) => this.host.openPerson(file.path),
    }).open();
  }

  private openEditModal(file: TFile, person: PersonRecord): void {
    new PersonFormModal({
      app: this.app,
      repository: this.host.repository,
      settings: () => this.host.config,
      saveSettings: () => this.host.saveSettings(),
      file,
      person,
      onSaved: () => this.host.refreshViews(),
    }).open();
  }

  private async navigate(state: KnownViewState): Promise<void> {
    this.state = state;
    await this.leaf.setViewState({ type: KNOWN_VIEW_TYPE, state: { ...state }, active: true });
  }
}

function asViewState(state: unknown): KnownViewState {
  if (!state || typeof state !== "object") return { mode: "directory" };
  const record = state as Record<string, unknown>;
  if (record.mode === "profile" && typeof record.file === "string") return { mode: "profile", file: record.file };
  return {
    mode: "directory",
    relation: typeof record.relation === "string" ? stripTagPrefix(record.relation) : undefined,
  };
}

function cardSubtitle(person: PersonRecord): string {
  const occupation = formatValue(person.properties.occupation);
  const company = formatValue(person.properties.company);
  if (occupation && company) return `${occupation} · ${company}`;
  return occupation || company || formatValue(person.properties.nickname);
}

function addOption(select: HTMLSelectElement, value: string, label: string): void {
  select.createEl("option", { value, text: label });
}

function humanize(key: string): string {
  return key.replace(/[-_]+/g, " ").replace(/^./, (character) => character.toLocaleUpperCase());
}

function valuesFor(people: PersonRecord[], key: string): string[] {
  const values = new Map<string, string>();
  for (const person of people) {
    for (const raw of asStringArray(person.properties[key])) {
      const value = stripTagPrefix(raw);
      if (value) values.set(value.toLocaleLowerCase(), value);
    }
  }
  return [...values.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}

function matchesProperty(person: PersonRecord, key: string, filter: string): boolean {
  if (!filter) return true;
  return asStringArray(person.properties[key]).some(
    (value) => formatTagLabel(value).localeCompare(formatTagLabel(filter), undefined, { sensitivity: "base" }) === 0,
  );
}

function displayTaxonomyValues(value: unknown): string[] {
  return asStringArray(value).map(formatTagLabel).filter(Boolean);
}

function createQuickAction(container: HTMLElement, href: string, icon: string, label: string): void {
  const link = container.createEl("a", {
    cls: "known-quick-action",
    href,
    attr: { "aria-label": label, rel: "noopener" },
  });
  setIcon(link.createSpan(), icon);
  link.createSpan({ text: label });
}
