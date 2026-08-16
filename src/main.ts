import {
  MarkdownView,
  Notice,
  Plugin,
  TFile,
  type WorkspaceLeaf,
} from "obsidian";
import { PersonFormModal } from "./modals";
import { PersonRepository } from "./person-repository";
import { KnownSettingTab, type KnownSettingsHost } from "./settings";
import {
  DEFAULT_FIELDS,
  DEFAULT_SETTINGS,
  CORE_DEFAULT_FIELD_KEYS,
  type KnownSettings,
  type KnownViewState,
  type FieldDefinition,
} from "./types";
import {
  KNOWN_VIEW_TYPE,
  KnownView,
  type KnownViewHost,
} from "./view";

export default class KnownPlugin extends Plugin implements KnownViewHost, KnownSettingsHost {
  config: KnownSettings = cloneDefaults();
  repository!: PersonRepository;

  async onload(): Promise<void> {
    await this.loadSettings();
    this.repository = new PersonRepository(this.app, () => this.config, () => this.refreshViews());

    this.registerView(KNOWN_VIEW_TYPE, (leaf) => new KnownView(leaf, this));
    this.addRibbonIcon("users", "Open people", () => void this.openContextual());
    this.addCommand({
      id: "open-people",
      name: "Open people",
      callback: () => void this.openContextual(),
    });
    this.addCommand({
      id: "create-person",
      name: "Create person",
      callback: () => this.createPerson(),
    });
    this.addCommand({
      id: "add-current-note",
      name: "Add current note",
      checkCallback: (checking) => {
        const file = this.activeMarkdownFile();
        const available = this.repository.canAdopt(file);
        if (!checking && available && file) void this.adoptCurrentNote(file);
        return available;
      },
    });
    this.addCommand({
      id: "open-current-person",
      name: "Open current person",
      checkCallback: (checking) => {
        const view = this.activeMarkdownView();
        const file = view?.file ?? null;
        const available = this.repository.isPersonFile(file);
        if (!checking && available && file && view) {
          void this.activateView({ mode: "profile", file: file.path }, view.leaf);
        }
        return available;
      },
    });
    this.addCommand({
      id: "toggle-current-favorite",
      name: "Toggle favorite for current person",
      checkCallback: (checking) => {
        const file = this.activeMarkdownFile();
        const available = this.repository.isPersonFile(file);
        if (!checking && available && file) void this.toggleFavorite(file);
        return available;
      },
    });
    this.addSettingTab(new KnownSettingTab(this.app, this));

    this.app.workspace.onLayoutReady(() => {
      this.registerEvent(this.app.metadataCache.on("changed", (file) => this.repository.refreshFile(file)));
      this.registerEvent(this.app.vault.on("delete", (file) => this.repository.removePath(file.path)));
      this.registerEvent(this.app.vault.on("rename", (file, oldPath) => {
        if (file instanceof TFile) this.repository.renamePath(oldPath, file);
        else this.repository.removePath(oldPath);
      }));
      void this.repository.rebuild();
    });
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.config);
    this.refreshViews();
  }

  async rebuildIndex(): Promise<void> {
    await this.repository.rebuild();
  }

  async synchronizeTaxonomy(): Promise<void> {
    await this.repository.synchronizeTaxonomy();
  }

  async openDirectory(): Promise<void> {
    await this.activateView({ mode: "directory" });
  }

  async openPerson(path: string): Promise<void> {
    await this.activateView({ mode: "profile", file: path });
  }

  refreshViews(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(KNOWN_VIEW_TYPE)) {
      if (leaf.view instanceof KnownView) leaf.view.refresh();
    }
  }

  private async loadSettings(): Promise<void> {
    const loaded = (await this.loadData()) as Partial<KnownSettings> | null;
    const defaults = cloneDefaults();
    if (!loaded) {
      this.config = defaults;
      return;
    }
    const loadedFields = Array.isArray(loaded.fields) ? loaded.fields : [];
    const known = new Set(loadedFields.map((field) => field.key));
    const missingDefaults = defaults.fields.filter((field) => !known.has(field.key));
    const fields = [...loadedFields.map(normalizeField), ...missingDefaults];
    const needsDefaultMigration = (loaded.settingsVersion ?? 1) < 2;
    if (needsDefaultMigration) {
      for (const field of fields) {
        if (field.key === "tags") field.defaultVisible = true;
        if (field.key === "phone" || field.key === "last-contact") field.defaultVisible = false;
      }
    }
    const coreDefaults = new Set<string>(CORE_DEFAULT_FIELD_KEYS);
    for (const field of fields) {
      if (coreDefaults.has(field.key)) {
        field.enabled = true;
        field.defaultVisible = true;
      }
    }
    this.config = {
      ...defaults,
      ...loaded,
      settingsVersion: defaults.settingsVersion,
      fields,
    };
    if (needsDefaultMigration) await this.saveData(this.config);
  }

  private async openContextual(): Promise<void> {
    const view = this.activeMarkdownView();
    const active = view?.file ?? null;
    if (this.repository.isPersonFile(active) && view) {
      await this.activateView({ mode: "profile", file: active.path }, view.leaf);
    }
    else await this.openDirectory();
  }

  private activeMarkdownView(): MarkdownView | null {
    return this.app.workspace.getActiveViewOfType(MarkdownView);
  }

  private activeMarkdownFile(): TFile | null {
    return this.activeMarkdownView()?.file ?? null;
  }

  private createPerson(): void {
    new PersonFormModal({
      app: this.app,
      repository: this.repository,
      settings: () => this.config,
      saveSettings: () => this.saveSettings(),
      onCreated: (file) => this.openPerson(file.path),
    }).open();
  }

  private async adoptCurrentNote(file: TFile): Promise<void> {
    try {
      await this.repository.adopt(file);
      new Notice(`${file.basename} added to Known.`);
      await this.openPerson(file.path);
    } catch (error) {
      new Notice(error instanceof Error ? error.message : String(error));
    }
  }

  private async toggleFavorite(file: TFile): Promise<void> {
    const person = this.repository.get(file.path);
    if (!person) return;
    const favorite = person.properties.favorite !== true;
    await this.repository.updateProperty(file, "favorite", favorite);
    new Notice(favorite ? `${person.name} added to favorites.` : `${person.name} removed from favorites.`);
  }

  private async activateView(state: KnownViewState, preferredLeaf?: WorkspaceLeaf): Promise<void> {
    let leaf: WorkspaceLeaf | undefined = preferredLeaf ?? this.app.workspace.getLeavesOfType(KNOWN_VIEW_TYPE)[0];
    if (!leaf) leaf = this.app.workspace.getLeaf("tab");
    await leaf.setViewState({ type: KNOWN_VIEW_TYPE, state: { ...state }, active: true });
    await this.app.workspace.revealLeaf(leaf);
  }
}

function cloneDefaults(): KnownSettings {
  return {
    ...DEFAULT_SETTINGS,
    fields: DEFAULT_FIELDS.map((field) => ({ ...field, options: field.options ? [...field.options] : undefined })),
  };
}

function normalizeField(field: FieldDefinition): FieldDefinition {
  const builtIn = DEFAULT_FIELDS.some((candidate) => candidate.key === field.key);
  const core = (CORE_DEFAULT_FIELD_KEYS as readonly string[]).includes(field.key);
  return {
    key: String(field.key),
    label: String(field.label || field.key),
    kind: field.kind ?? "text",
    multiple: Boolean(field.multiple),
    enabled: core ? true : field.enabled !== false,
    defaultVisible: core ? true : Boolean(field.defaultVisible),
    builtIn: builtIn || Boolean(field.builtIn),
    options: Array.isArray(field.options) ? field.options.map(String) : undefined,
  };
}
