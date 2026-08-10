import {
  App,
  Modal,
  Notice,
  Plugin,
  PluginSettingTab,
  Setting,
} from "obsidian";
import type { SettingDefinition, SettingDefinitionItem } from "obsidian";
import { AVATAR_SHAPES, type KnownSettings, type FieldDefinition, type FieldKind } from "./types";
import { toPropertyKey } from "./utils";

export type KnownSettingsHost = Plugin & {
  config: KnownSettings;
  saveSettings(): Promise<void>;
  rebuildIndex(): Promise<void>;
  synchronizeTaxonomy(): Promise<void>;
};

export class KnownSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly host: KnownSettingsHost) {
    super(app, host);
  }

  getSettingDefinitions(): SettingDefinitionItem[] {
    this.containerEl.addClass("known-settings");
    return [
      {
        type: "group",
        heading: "People storage",
        items: [
          {
            name: "People folder",
            desc: "Known indexes person notes in this folder and its subfolders. Existing notes are not moved.",
            aliases: ["contacts folder", "storage folder"],
            control: {
              type: "text",
              key: "peopleFolder",
              placeholder: "People",
              validate: (value) => value.trim().replace(/^\/+|\/+$/g, "") ? undefined : "Choose a folder name.",
            },
          },
        ],
      },
      {
        type: "group",
        heading: "Profile appearance",
        items: [
          {
            name: "Photo shape",
            desc: "Applied to photos and initials in the directory and person profiles.",
            control: {
              type: "dropdown",
              key: "avatarShape",
              defaultValue: "circle",
              options: {
                circle: "Circle",
                square: "Square",
                rounded: "Rounded rectangle",
                rectangle: "Rectangle",
                oval: "Oval",
              },
            },
          },
          {
            name: "Default directory sort",
            aliases: ["people order", "contact sorting"],
            control: {
              type: "dropdown",
              key: "defaultSort",
              defaultValue: "name-asc",
              options: {
                "name-asc": "Name (ascending)",
                "name-desc": "Name (descending)",
                modified: "Recently modified",
                birthday: "Upcoming birthday",
                favorite: "Favorites first",
                "last-contact": "Recently contacted",
              },
            },
          },
          {
            name: "Empty birthday",
            desc: "Choose whether profiles omit an unknown birthday or show an unavailable value.",
            control: {
              type: "dropdown",
              key: "emptyBirthdayDisplay",
              defaultValue: "hide",
              options: { hide: "Hide the property", na: "Show unavailable" },
            },
          },
        ],
      },
      {
        type: "group",
        heading: "Editing",
        items: [
          {
            name: "Notes editor",
            desc: "Structured mode owns the notes section. Markdown mode edits the complete body below frontmatter.",
            control: {
              type: "dropdown",
              key: "notesMode",
              defaultValue: "structured",
              options: { structured: "Structured bullets", markdown: "Full Markdown" },
            },
          },
          {
            name: "When a name changes",
            desc: "Controls whether the Markdown filename follows the display name.",
            aliases: ["rename note", "filename"],
            control: {
              type: "dropdown",
              key: "renameBehavior",
              defaultValue: "manual",
              options: {
                manual: "Rename only from menu",
                automatic: "Always rename automatically",
                prompt: "Ask each time",
              },
            },
          },
          {
            name: "Relation and location tags",
            desc: "Mirror relation and location values into Obsidian’s tags property for search and graph grouping.",
            aliases: ["taxonomy tags", "graph tags"],
            control: { type: "toggle", key: "syncTaxonomyTags", defaultValue: true },
          },
        ],
      },
      {
        type: "group",
        heading: "Profile fields",
        cls: "known-field-settings",
        items: [
          {
            name: "Field catalogue",
            desc: "Enable, reorder, and choose which fields appear immediately in person forms. Built-in YAML keys remain fixed.",
            aliases: ["profile properties", "YAML fields"],
          },
          ...this.getFieldDefinitions(),
          {
            name: "Custom fields",
            desc: "Add a Markdown property to every person form’s field catalogue.",
            aliases: ["custom property", "YAML property"],
            render: (setting) => this.addCustomFieldButton(setting),
          },
        ],
      },
      {
        name: "About Known",
        desc: "Known is made by @nameiskyro.",
        aliases: ["author", "credits"],
      },
    ];
  }

  getControlValue(key: string): unknown {
    return key in this.host.config ? this.host.config[key as keyof KnownSettings] : undefined;
  }

  async setControlValue(key: string, value: unknown): Promise<void> {
    let rebuildIndex = false;
    let synchronizeTaxonomy = false;

    switch (key) {
      case "peopleFolder": {
        if (typeof value !== "string") return;
        const folder = value.trim().replace(/^\/+|\/+$/g, "");
        if (!folder) return;
        this.host.config.peopleFolder = folder;
        rebuildIndex = true;
        break;
      }
      case "avatarShape":
        if (!isOneOf(value, AVATAR_SHAPES)) return;
        this.host.config.avatarShape = value;
        break;
      case "defaultSort":
        if (!isOneOf(value, DIRECTORY_SORTS)) return;
        this.host.config.defaultSort = value;
        break;
      case "emptyBirthdayDisplay":
        if (!isOneOf(value, EMPTY_BIRTHDAY_DISPLAYS)) return;
        this.host.config.emptyBirthdayDisplay = value;
        break;
      case "notesMode":
        if (!isOneOf(value, NOTES_MODES)) return;
        this.host.config.notesMode = value;
        break;
      case "renameBehavior":
        if (!isOneOf(value, RENAME_BEHAVIORS)) return;
        this.host.config.renameBehavior = value;
        break;
      case "syncTaxonomyTags":
        if (typeof value !== "boolean") return;
        this.host.config.syncTaxonomyTags = value;
        synchronizeTaxonomy = value;
        break;
      default:
        return;
    }

    await this.host.saveSettings();
    if (rebuildIndex) await this.host.rebuildIndex();
    if (synchronizeTaxonomy) await this.host.synchronizeTaxonomy();
  }

  display(): void {
    this.renderLegacySettings();
  }

  private renderLegacySettings(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.addClass("known-settings");

    new Setting(containerEl).setName("People storage").setHeading();
    new Setting(containerEl)
      .setName("People folder")
      .setDesc("Known indexes person notes in this folder and its subfolders. Existing notes are not moved.")
      .addText((text) =>
        text
          .setPlaceholder("People")
          .setValue(this.host.config.peopleFolder)
          .onChange(async (value) => {
            const trimmed = value.trim().replace(/^\/+|\/+$/g, "");
            if (!trimmed) return;
            this.host.config.peopleFolder = trimmed;
            await this.host.saveSettings();
            await this.host.rebuildIndex();
          }),
      );

    new Setting(containerEl).setName("Profile appearance").setHeading();
    new Setting(containerEl)
      .setName("Photo shape")
      .setDesc("Applied to photos and initials in the directory and person profiles.")
      .addDropdown((dropdown) =>
        dropdown
          .addOption("circle", "Circle")
          .addOption("square", "Square")
          .addOption("rounded", "Rounded rectangle")
          .addOption("rectangle", "Rectangle")
          .addOption("oval", "Oval")
          .setValue(this.host.config.avatarShape)
          .onChange(async (value) => {
            this.host.config.avatarShape = value as KnownSettings["avatarShape"];
            await this.host.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Default directory sort")
      .addDropdown((dropdown) =>
        dropdown
          .addOption("name-asc", "Name (ascending)")
          .addOption("name-desc", "Name (descending)")
          .addOption("modified", "Recently modified")
          .addOption("birthday", "Upcoming birthday")
          .addOption("favorite", "Favorites first")
          .addOption("last-contact", "Recently contacted")
          .setValue(this.host.config.defaultSort)
          .onChange(async (value) => {
            this.host.config.defaultSort = value as KnownSettings["defaultSort"];
            await this.host.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Empty birthday")
      .setDesc("Choose whether profiles omit an unknown birthday or show an unavailable value.")
      .addDropdown((dropdown) =>
        dropdown
          .addOption("hide", "Hide the property")
          .addOption("na", "Show unavailable")
          .setValue(this.host.config.emptyBirthdayDisplay)
          .onChange(async (value) => {
            this.host.config.emptyBirthdayDisplay = value as KnownSettings["emptyBirthdayDisplay"];
            await this.host.saveSettings();
          }),
      );

    new Setting(containerEl).setName("Editing").setHeading();
    new Setting(containerEl)
      .setName("Notes editor")
      .setDesc("Structured mode owns the notes section. Markdown mode edits the complete body below frontmatter.")
      .addDropdown((dropdown) =>
        dropdown
          .addOption("structured", "Structured bullets")
          .addOption("markdown", "Full Markdown")
          .setValue(this.host.config.notesMode)
          .onChange(async (value) => {
            this.host.config.notesMode = value as KnownSettings["notesMode"];
            await this.host.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("When a name changes")
      .setDesc("Controls whether the Markdown filename follows the display name.")
      .addDropdown((dropdown) =>
        dropdown
          .addOption("manual", "Rename only from menu")
          .addOption("automatic", "Always rename automatically")
          .addOption("prompt", "Ask each time")
          .setValue(this.host.config.renameBehavior)
          .onChange(async (value) => {
            this.host.config.renameBehavior = value as KnownSettings["renameBehavior"];
            await this.host.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName("Relation and location tags")
      .setDesc("Mirror relation and location values into Obsidian’s tags property for search and graph grouping.")
      .addToggle((toggle) =>
        toggle.setValue(this.host.config.syncTaxonomyTags).onChange(async (value) => {
          this.host.config.syncTaxonomyTags = value;
          await this.host.saveSettings();
          if (value) await this.host.synchronizeTaxonomy();
        }),
      );

    new Setting(containerEl).setName("Profile fields").setHeading();
    containerEl.createEl("p", {
      cls: "setting-item-description known-settings-description",
      text: "Enable, reorder, and choose which fields appear immediately in person forms. Built-in YAML keys remain fixed.",
    });

    const fieldList = containerEl.createDiv({ cls: "known-field-settings" });
    this.renderFieldList(fieldList);
    const add = new Setting(containerEl)
      .setName("Custom fields")
      .setDesc("Add a Markdown property to every person form’s field catalogue.");
    this.addCustomFieldButton(add);

    const footer = containerEl.createEl("p", { cls: "setting-item-description known-settings-footer" });
    footer.appendText("Known is made by ");
    footer.createEl("a", {
      text: "@nameiskyro",
      href: "https://github.com/NameIsKyro",
      attr: { target: "_blank", rel: "noopener" },
    });
    footer.appendText(".");
  }

  private getFieldDefinitions(): SettingDefinition[] {
    return this.host.config.fields.map((field, index) => ({
      name: field.label,
      desc: `${field.key} · ${describeField(field)}`,
      aliases: [field.key],
      render: (setting) => this.addFieldControls(setting, field, index),
    }));
  }

  private renderFieldList(container: HTMLElement): void {
    for (const [index, field] of this.host.config.fields.entries()) {
      const row = new Setting(container)
        .setName(field.label)
        .setDesc(`${field.key} · ${describeField(field)}`);
      this.addFieldControls(row, field, index);
    }
  }

  private addFieldControls(row: Setting, field: FieldDefinition, index: number): void {
    row.settingEl.dataset.fieldKey = field.key;
    row.addText((text) =>
      text.setPlaceholder("Label").setValue(field.label).onChange((value) => {
        if (!value.trim()) return;
        field.label = value.trim();
        void this.host.saveSettings();
      }),
    );
    row.addToggle((toggle) =>
      toggle.setTooltip("Enabled").setValue(field.enabled).onChange((value) => {
        if (field.key === "name" && !value) {
          toggle.setValue(true);
          new Notice("Name is required and cannot be disabled.");
          return;
        }
        field.enabled = value;
        void this.host.saveSettings();
      }),
    );
    row.addToggle((toggle) =>
      toggle.setTooltip("Shown by default").setValue(field.defaultVisible).onChange((value) => {
        field.defaultVisible = value;
        void this.host.saveSettings();
      }),
    );
    row.addExtraButton((button) =>
      button.setIcon("chevron-up").setTooltip("Move up").setDisabled(index === 0).onClick(() => {
        void this.moveField(index, index - 1);
      }),
    );
    row.addExtraButton((button) =>
      button
        .setIcon("chevron-down")
        .setTooltip("Move down")
        .setDisabled(index === this.host.config.fields.length - 1)
        .onClick(() => {
          void this.moveField(index, index + 1);
        }),
    );

    if (!field.builtIn) {
      row.addExtraButton((button) =>
        button.setIcon("trash-2").setTooltip("Remove custom field").onClick(() => {
          void this.removeField(index);
        }),
      );
    }
  }

  private addCustomFieldButton(setting: Setting): void {
    setting.settingEl.addClass("known-add-custom-setting");
    setting.addButton((button) =>
      button.setButtonText("Add custom field").setCta().onClick(() => {
        new CustomFieldModal(this.app, this.host.config, async (field) => {
          this.host.config.fields.push(field);
          await this.host.saveSettings();
          this.refreshSettings();
        }).open();
      }),
    );
  }

  private async moveField(from: number, to: number): Promise<void> {
    move(this.host.config.fields, from, to);
    await this.host.saveSettings();
    this.refreshSettings();
  }

  private async removeField(index: number): Promise<void> {
    this.host.config.fields.splice(index, 1);
    await this.host.saveSettings();
    this.refreshSettings();
  }

  private refreshSettings(): void {
    const update = Reflect.get(this, "update") as unknown;
    if (typeof update === "function") update.call(this);
    else this.renderLegacySettings();
  }
}

class CustomFieldModal extends Modal {
  private label = "";
  private key = "";
  private keyEdited = false;
  private kind: FieldKind = "text";
  private multiple = false;
  private defaultVisible = false;
  private options = "";

  constructor(
    app: App,
    private readonly settings: KnownSettings,
    private readonly onSubmit: (field: FieldDefinition) => Promise<void>,
  ) {
    super(app);
  }

  onOpen(): void {
    this.setTitle("Add custom field");
    new Setting(this.contentEl).setName("Label").addText((text) =>
      text.onChange((value) => {
        this.label = value.trim();
        if (!this.keyEdited) {
          this.key = toPropertyKey(value);
          const keyInput = this.contentEl.querySelector<HTMLInputElement>("[data-known-custom-key]");
          if (keyInput) keyInput.value = this.key;
        }
      }),
    );
    const keySetting = new Setting(this.contentEl)
      .setName("YAML key")
      .setDesc("Lowercase letters, numbers, hyphens, and underscores.")
      .addText((text) =>
        text.setValue(this.key).onChange((value) => {
          this.keyEdited = true;
          this.key = toPropertyKey(value);
        }),
      );
    keySetting.controlEl.querySelector("input")?.setAttribute("data-known-custom-key", "true");
    new Setting(this.contentEl).setName("Field type").addDropdown((dropdown) =>
      dropdown
        .addOption("text", "Text")
        .addOption("textarea", "Long text")
        .addOption("number", "Number")
        .addOption("boolean", "Toggle")
        .addOption("date", "Date")
        .addOption("link", "Link")
        .addOption("select", "Select")
        .onChange((value) => {
          this.kind = value as FieldKind;
        }),
    );
    new Setting(this.contentEl)
      .setName("Repeatable")
      .setDesc("Store multiple entries as a YAML list.")
      .addToggle((toggle) => toggle.onChange((value) => (this.multiple = value)));
    new Setting(this.contentEl)
      .setName("Shown by default")
      .addToggle((toggle) => toggle.onChange((value) => (this.defaultVisible = value)));
    new Setting(this.contentEl)
      .setName("Select choices")
      .setDesc("Optional comma-separated choices, used only for select fields.")
      .addText((text) => text.onChange((value) => (this.options = value)));

    const footer = this.contentEl.createDiv({ cls: "known-modal-footer" });
    footer.createEl("button", { text: "Cancel" }).addEventListener("click", () => this.close());
    footer.createEl("button", { cls: "mod-cta", text: "Add field" }).addEventListener("click", () => void this.submit());
  }

  private async submit(): Promise<void> {
    if (!this.label || !this.key) {
      new Notice("Label and YAML key are required.");
      return;
    }
    if (this.settings.fields.some((field) => field.key === this.key) || ["type", "position"].includes(this.key)) {
      new Notice("That YAML key is already in use.");
      return;
    }
    if (this.kind === "boolean") this.multiple = false;
    await this.onSubmit({
      key: this.key,
      label: this.label,
      kind: this.kind,
      multiple: this.multiple,
      enabled: true,
      defaultVisible: this.defaultVisible,
      builtIn: false,
      options: this.kind === "select" ? this.options.split(",").map((option) => option.trim()).filter(Boolean) : undefined,
    });
    this.close();
  }
}

function describeField(field: FieldDefinition): string {
  const kind = field.kind === "textarea" ? "long text" : field.kind;
  return field.multiple ? `${kind} list` : kind;
}

function move<T>(items: T[], from: number, to: number): void {
  if (to < 0 || to >= items.length) return;
  const [item] = items.splice(from, 1);
  items.splice(to, 0, item);
}

const DIRECTORY_SORTS = ["name-asc", "name-desc", "modified", "birthday", "favorite", "last-contact"] as const;
const EMPTY_BIRTHDAY_DISPLAYS = ["hide", "na"] as const;
const NOTES_MODES = ["structured", "markdown"] as const;
const RENAME_BEHAVIORS = ["manual", "automatic", "prompt"] as const;

function isOneOf<T extends string>(value: unknown, options: readonly T[]): value is T {
  return typeof value === "string" && (options as readonly string[]).includes(value);
}
