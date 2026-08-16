import {
  App,
  Modal,
  Notice,
  Plugin,
  PluginSettingTab,
  Setting,
} from "obsidian";
import type { KnownSettings, FieldDefinition, FieldKind } from "./types";
import { CORE_DEFAULT_FIELD_KEYS } from "./types";
import { toPropertyKey } from "./utils";

export type KnownSettingsHost = Plugin & {
  config: KnownSettings;
  saveSettings(): Promise<void>;
  rebuildIndex(): Promise<void>;
  synchronizeTaxonomy(): Promise<void>;
};

type SettingsSection = "general" | "defaults" | "fields" | "tags";

const CORE_DEFAULT_FIELDS = new Set<string>(CORE_DEFAULT_FIELD_KEYS);

export class KnownSettingTab extends PluginSettingTab {
  private activeSection: SettingsSection = "general";

  constructor(app: App, private readonly host: KnownSettingsHost) {
    super(app, host);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.addClass("known-settings");

    this.renderNavigation(containerEl);
    const page = containerEl.createDiv({ cls: "known-settings-page" });

    if (this.activeSection === "general") this.renderGeneral(page);
    else if (this.activeSection === "defaults") this.renderDefaults(page);
    else if (this.activeSection === "fields") this.renderFields(page);
    else this.renderTags(page);

    this.renderFooter(containerEl);
  }

  private renderNavigation(container: HTMLElement): void {
    const navigation = container.createDiv({ cls: "known-settings-tabs", attr: { role: "tablist" } });
    const tabs: Array<{ id: SettingsSection; label: string }> = [
      { id: "general", label: "General" },
      { id: "defaults", label: "Default person" },
      { id: "fields", label: "Fields" },
      { id: "tags", label: "Tags" },
    ];
    for (const tab of tabs) {
      const button = navigation.createEl("button", {
        cls: `known-settings-tab${this.activeSection === tab.id ? " is-active" : ""}`,
        text: tab.label,
        attr: {
          type: "button",
          role: "tab",
          "aria-selected": String(this.activeSection === tab.id),
        },
      });
      button.addEventListener("click", () => {
        this.activeSection = tab.id;
        this.display();
      });
    }
  }

  private renderGeneral(container: HTMLElement): void {

    new Setting(container).setName("People storage").setHeading();
    new Setting(container)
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

    new Setting(container).setName("Profile appearance").setHeading();
    new Setting(container)
      .setName("Photo shape")
      .setDesc("Applied to photos and initials in the directory and person profiles.")
      .addDropdown((dropdown) =>
        dropdown
          .addOption("circle", "Circle")
          .addOption("square", "Square")
          .addOption("rounded", "Rounded rectangle")
          .addOption("rectangle", "Rectangle")
          .addOption("oval", "Oval")
          .addOption("hexagon", "Hexagon")
          .setValue(this.host.config.avatarShape)
          .onChange(async (value) => {
            this.host.config.avatarShape = value as KnownSettings["avatarShape"];
            await this.host.saveSettings();
          }),
      );

    new Setting(container)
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

    new Setting(container)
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

    new Setting(container).setName("Editing").setHeading();
    new Setting(container)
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

    new Setting(container)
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

  }

  private renderTags(container: HTMLElement): void {
    new Setting(container).setName("Tag behavior").setHeading();
    container.createEl("p", {
      cls: "setting-item-description known-settings-description",
      text: "Enter ordinary words as tags. They are normalized for Markdown while remaining readable in profiles.",
    });
    new Setting(container)
      .setName("Relation and location tags")
      .setDesc("Mirror relation and location values into Obsidian’s tags property for search and graph grouping.")
      .addToggle((toggle) =>
        toggle.setValue(this.host.config.syncTaxonomyTags).onChange(async (value) => {
          this.host.config.syncTaxonomyTags = value;
          await this.host.saveSettings();
          if (value) await this.host.synchronizeTaxonomy();
        }),
      );

  }

  private renderDefaults(container: HTMLElement): void {
    new Setting(container).setName("Default person").setHeading();
    container.createEl("p", {
      cls: "setting-item-description known-settings-description",
      text: "Choose which fields appear when creating a person. Phone and last contact remain available but are hidden by default.",
    });
    const list = container.createDiv({ cls: "known-default-field-settings" });
    for (const field of this.host.config.fields.filter((candidate) => candidate.enabled)) {
      const locked = CORE_DEFAULT_FIELDS.has(field.key);
      const setting = new Setting(list)
        .setName(field.label)
        .setDesc(locked ? "Core field · always shown" : `${field.key} · ${describeField(field)}`)
        .addToggle((toggle) => {
          toggle
            .setValue(locked || field.defaultVisible)
            .setDisabled(locked)
            .onChange(async (value) => {
              field.defaultVisible = value;
              await this.host.saveSettings();
            });
        });
      if (locked) setting.settingEl.addClass("known-default-field--locked");
    }
  }

  private renderFields(container: HTMLElement): void {
    new Setting(container).setName("Profile fields").setHeading();
    container.createEl("p", {
      cls: "setting-item-description known-settings-description",
      text: "Enable, reorder, and relabel fields. Choose initial form fields from the separate defaults page. Built-in YAML keys remain fixed.",
    });

    const fieldList = container.createDiv({ cls: "known-field-settings" });
    this.renderFieldList(fieldList);
    const add = new Setting(container)
      .setName("Custom fields")
      .setDesc("Add a Markdown property to every person form’s field catalogue.")
      .addButton((button) =>
        button.setButtonText("Add custom field").setCta().onClick(() => {
          new CustomFieldModal(this.app, this.host.config, async (field) => {
            this.host.config.fields.push(field);
            await this.host.saveSettings();
            this.display();
          }).open();
        }),
      );
    add.settingEl.addClass("known-add-custom-setting");
  }

  private renderFooter(container: HTMLElement): void {
    const footer = container.createEl("p", { cls: "setting-item-description known-settings-footer" });
    footer.appendText("Known is made by ");
    footer.createEl("a", {
      text: "@nameiskyro",
      href: "https://github.com/NameIsKyro",
      attr: { target: "_blank", rel: "noopener" },
    });
    footer.appendText(".");
  }

  private renderFieldList(container: HTMLElement): void {
    for (const [index, field] of this.host.config.fields.entries()) {
      const row = new Setting(container)
        .setName(field.label)
        .setDesc(`${field.key} · ${describeField(field)}`)
        .addText((text) =>
          text.setPlaceholder("Label").setValue(field.label).onChange(async (value) => {
            if (!value.trim()) return;
            field.label = value.trim();
            await this.host.saveSettings();
          }),
        )
        .addToggle((toggle) =>
          toggle.setTooltip("Enabled").setValue(field.enabled).onChange(async (value) => {
            if (CORE_DEFAULT_FIELDS.has(field.key) && !value) {
              toggle.setValue(true);
              new Notice(`${field.label} is a core person field and cannot be disabled.`);
              return;
            }
            field.enabled = value;
            await this.host.saveSettings();
          }),
        )
        .addExtraButton((button) =>
          button.setIcon("chevron-up").setTooltip("Move up").setDisabled(index === 0).onClick(async () => {
            move(this.host.config.fields, index, index - 1);
            await this.host.saveSettings();
            this.display();
          }),
        )
        .addExtraButton((button) =>
          button
            .setIcon("chevron-down")
            .setTooltip("Move down")
            .setDisabled(index === this.host.config.fields.length - 1)
            .onClick(async () => {
              move(this.host.config.fields, index, index + 1);
              await this.host.saveSettings();
              this.display();
            }),
        );
      row.settingEl.dataset.fieldKey = field.key;

      if (!field.builtIn) {
        row.addExtraButton((button) =>
          button.setIcon("trash-2").setTooltip("Remove custom field").onClick(async () => {
            this.host.config.fields.splice(index, 1);
            await this.host.saveSettings();
            this.display();
          }),
        );
      }
    }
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
