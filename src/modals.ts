import {
  AbstractInputSuggest,
  App,
  Menu,
  Modal,
  Notice,
  setIcon,
  TFile,
} from "obsidian";
import { PersonRepository } from "./person-repository";
import type {
  KnownSettings,
  FieldDefinition,
  PersonDraft,
  PersonRecord,
} from "./types";
import { IDENTITY_FIELD_KEYS } from "./types";
import {
  asStringArray,
  BIRTHDAY_MONTHS,
  buildBirthday,
  buildPhoneNumber,
  formatTagLabel,
  formatValue,
  isEditableUnknown,
  isEmptyValue,
  normalizeBirthday,
  normalizeISODate,
  normalizeTagValue,
  normalizeTaxonomyValue,
  parseBirthday,
  parsePhoneNumber,
  resolvePersonName,
  stripTagPrefix,
} from "./utils";

const IDENTITY_FIELDS = new Set<string>(IDENTITY_FIELD_KEYS);

interface PersonFormOptions {
  app: App;
  repository: PersonRepository;
  settings: () => KnownSettings;
  saveSettings: () => Promise<void>;
  file?: TFile;
  person?: PersonRecord;
  onCreated?: (file: TFile) => void | Promise<void>;
  onSaved?: (file: TFile) => void | Promise<void>;
}

export class PersonFormModal extends Modal {
  private readonly repository: PersonRepository;
  private readonly settingsProvider: () => KnownSettings;
  private readonly saveSettingsCallback: () => Promise<void>;
  private file?: TFile;
  private person?: PersonRecord;
  private readonly draft: PersonDraft = { properties: {}, notes: [], body: "" };
  private visibleKeys = new Set<string>();
  private initialBody = "";
  private statusEl?: HTMLElement;
  private readonly invalidFields = new Set<string>();
  private readonly onCreated?: (file: TFile) => void | Promise<void>;
  private readonly onSaved?: (file: TFile) => void | Promise<void>;

  constructor(options: PersonFormOptions) {
    super(options.app);
    this.repository = options.repository;
    this.settingsProvider = options.settings;
    this.saveSettingsCallback = options.saveSettings;
    this.file = options.file;
    this.person = options.person;
    this.onCreated = options.onCreated;
    this.onSaved = options.onSaved;
    if (this.person) this.draft.properties = { ...this.person.properties };
  }

  async onOpen(): Promise<void> {
    this.modalEl.addClass("known-modal");
    this.setTitle(this.file ? `Edit ${this.person?.name ?? "person"}` : "Create person");
    if (this.file) {
      this.initialBody = await this.repository.getBody(this.file);
      if (this.settingsProvider().notesMode === "structured") {
        this.draft.notes = await this.repository.getNotes(this.file);
      } else {
        this.draft.body = this.initialBody;
      }
    }
    this.resetVisibleFields();
    this.render();
  }

  onClose(): void {
    this.contentEl.empty();
  }

  private resetVisibleFields(): void {
    const properties = this.draft.properties;
    this.visibleKeys = new Set(
      this.settingsProvider().fields
        .filter((field) => field.enabled && (field.defaultVisible || !isEmptyValue(properties[field.key])))
        .map((field) => field.key),
    );
  }

  private render(): void {
    const { contentEl } = this;
    contentEl.empty();

    const intro = contentEl.createDiv({ cls: "known-form-intro" });
    intro.createEl("p", {
      text: this.file
        ? "Changes save when you leave a field. Keep at least one identity: name, full name, or nickname."
        : "Fill at least one identity field: name, full name, or nickname. Only filled fields are written to Markdown.",
    });
    const introActions = intro.createDiv({ cls: "known-form-intro-actions" });
    this.statusEl = introActions.createSpan({ cls: "known-save-status", text: this.file ? "Saved" : "Not created" });
    const addButton = introActions.createEl("button", {
      cls: "known-add-field-button",
      text: "Add field",
      attr: { type: "button" },
    });
    addButton.addEventListener("click", (event) => this.showAddFieldMenu(event));

    const fieldsEl = contentEl.createDiv({ cls: "known-form-fields" });
    for (const field of this.activeFields()) this.renderField(fieldsEl, field);

    this.renderUnknownProperties(contentEl);
    this.renderNotesEditor(contentEl);

    const footer = contentEl.createDiv({ cls: "known-modal-footer" });
    const closeButton = footer.createEl("button", { text: this.file ? "Done" : "Cancel", attr: { type: "button" } });
    closeButton.addEventListener("click", () => this.close());
    if (!this.file) {
      const createButton = footer.createEl("button", {
        cls: "mod-cta",
        text: "Create",
        attr: { type: "button" },
      });
      createButton.addEventListener("click", () => void this.createPerson(createButton));
    }
  }

  private activeFields(): FieldDefinition[] {
    return this.settingsProvider().fields.filter((field) => field.enabled && this.visibleKeys.has(field.key));
  }

  private renderField(container: HTMLElement, field: FieldDefinition): void {
    const row = container.createDiv({ cls: "known-form-field" });
    const label = row.createEl("label", { text: field.label });
    if (IDENTITY_FIELDS.has(field.key)) {
      label.createSpan({
        text: " *",
        cls: "known-required",
        attr: { title: "At least one identity field is required" },
      });
    }
    const current = this.draft.properties[field.key];

    if (field.key === "birthday") {
      this.renderBirthdayField(row, label, field, current);
      return;
    }

    if (field.key === "phone") {
      this.renderPhoneField(row, label, field, current);
      return;
    }

    if (field.multiple) {
      this.renderMultiValueField(row, label, field, current);
      return;
    }

    if (field.kind === "boolean") {
      const input = row.createEl("input", { type: "checkbox" });
      input.checked = current === true;
      label.htmlFor = input.id = `known-field-${field.key}`;
      input.addEventListener("change", () => void this.commitField(field, input.checked));
      return;
    }

    if (field.kind === "select") {
      const select = row.createEl("select");
      select.createEl("option", { value: "", text: "—" });
      for (const option of field.options ?? []) select.createEl("option", { value: option, text: option });
      select.value = typeof current === "string" ? current : "";
      label.htmlFor = select.id = `known-field-${field.key}`;
      select.addEventListener("change", () => void this.commitField(field, select.value));
      return;
    }

    const useTextarea = field.kind === "textarea";
    const input = useTextarea ? row.createEl("textarea") : row.createEl("input");
    input.id = `known-field-${field.key}`;
    label.htmlFor = input.id;
    if (input instanceof HTMLTextAreaElement) input.rows = 4;
    if (input instanceof HTMLInputElement) {
      input.type = field.kind === "number" ? "number" : field.key === "email" ? "email" : "text";
    }
    input.value = formatValue(current);
    input.placeholder = placeholderFor(field);
    if (field.key === "photo" && input instanceof HTMLInputElement) new ImageSuggest(this.app, input);
    input.addEventListener("blur", () => void this.commitField(field, input.value, input));
  }

  private renderMultiValueField(
    row: HTMLElement,
    label: HTMLLabelElement,
    field: FieldDefinition,
    current: unknown,
  ): void {
    const editor = row.createDiv({
      cls: "known-token-editor",
      attr: { "aria-label": field.label },
    });
    const inputId = `known-field-${field.key}`;
    label.htmlFor = inputId;
    let values = asStringArray(current);

    const save = async (next: string[]): Promise<void> => {
      await this.commitField(field, next);
      values = asStringArray(this.draft.properties[field.key]);
      draw();
    };

    const draw = (): void => {
      editor.empty();
      for (const [index, value] of values.entries()) {
        const chip = editor.createDiv({ cls: "known-token" });
        chip.createSpan({ text: displayMultiValue(field, value) });
        const remove = chip.createEl("button", {
          cls: "known-token-remove clickable-icon",
          attr: { type: "button", "aria-label": `Remove ${displayMultiValue(field, value)}` },
        });
        setIcon(remove, "x");
        remove.addEventListener("click", () => void save(values.filter((_, itemIndex) => itemIndex !== index)));
      }

      const add = editor.createEl("button", {
        cls: "known-token-add",
        attr: { type: "button", "aria-label": `Add ${field.label.toLocaleLowerCase()}` },
      });
      setIcon(add.createSpan(), "plus");
      add.createSpan({ text: addValueLabel(field) });
      add.addEventListener("click", () => beginInput(add));
    };

    const beginInput = (add: HTMLButtonElement): void => {
      add.hide();
      const input = field.kind === "select"
        ? createMultiSelect(editor, field)
        : editor.createEl("input", {
          type: field.key === "email" ? "email" : field.kind === "link" ? "url" : "text",
          cls: "known-token-input",
          placeholder: multiValuePlaceholder(field),
          attr: { "aria-label": `New ${field.label.toLocaleLowerCase()}` },
        });
      input.id = inputId;
      let finished = false;
      const finish = async (accept: boolean): Promise<void> => {
        if (finished) return;
        finished = true;
        const raw = input.value.trim();
        if (!accept || !raw) {
          draw();
          return;
        }
        try {
          const normalized = asStringArray(this.normalizeFieldValue(field, [...values, raw]));
          const unique = uniqueValues(normalized);
          if (unique.length === values.length) new Notice(`${field.label} already contains that value.`);
          await save(unique);
        } catch (error) {
          new Notice(errorMessage(error));
          finished = false;
          input.addClass("is-invalid");
          input.focus();
        }
      };
      input.addEventListener("keydown", (event) => {
        const keyboardEvent = event as KeyboardEvent;
        if (keyboardEvent.key === "Enter") {
          keyboardEvent.preventDefault();
          void finish(true);
        } else if (keyboardEvent.key === "Escape") {
          keyboardEvent.preventDefault();
          void finish(false);
        }
      });
      input.addEventListener("blur", () => void finish(true));
      if (input instanceof HTMLSelectElement) input.addEventListener("change", () => void finish(true));
      input.focus();
    };

    draw();
  }

  private renderBirthdayField(
    row: HTMLElement,
    label: HTMLLabelElement,
    field: FieldDefinition,
    current: unknown,
  ): void {
    label.htmlFor = "known-birthday-day";
    const parts = parseBirthday(current);
    const controls = row.createDiv({ cls: "known-birthday-inputs" });
    const day = controls.createEl("input", {
      type: "number",
      placeholder: "DD",
      attr: { min: "1", max: "31", inputmode: "numeric", "aria-label": "Birthday day" },
    });
    day.id = "known-birthday-day";
    day.value = parts.day ? Number(parts.day).toString() : "";
    const month = controls.createEl("select", { attr: { "aria-label": "Birthday month" } });
    month.createEl("option", { value: "", text: "Month" });
    for (const [index, name] of BIRTHDAY_MONTHS.entries()) {
      month.createEl("option", { value: String(index + 1), text: name });
    }
    month.value = parts.month ? Number(parts.month).toString() : "";
    const year = controls.createEl("input", {
      type: "number",
      placeholder: "YYYY (optional)",
      attr: { min: "1", max: "9999", inputmode: "numeric", "aria-label": "Birthday year" },
    });
    year.value = parts.year;
    row.createEl("small", { text: "Year is optional. Day and month are required together." });

    const updateDraft = (): string | null => {
      const value = buildBirthday({ day: day.value, month: month.value, year: year.value });
      controls.toggleClass("is-invalid", value === null);
      if (value === null) this.invalidFields.add(field.key);
      else {
        this.invalidFields.delete(field.key);
        this.draft.properties[field.key] = value;
      }
      return value;
    };
    for (const input of [day, month, year]) input.addEventListener("input", updateDraft);
    controls.addEventListener("focusout", () => {
      window.setTimeout(() => {
        if (controls.contains(controls.ownerDocument.activeElement)) return;
        const value = updateDraft();
        if (value === null) {
          new Notice("Birthday needs both a valid day and month. The year may be blank.");
          return;
        }
        void this.commitField(field, value);
      }, 0);
    });
  }

  private renderPhoneField(
    row: HTMLElement,
    label: HTMLLabelElement,
    field: FieldDefinition,
    current: unknown,
  ): void {
    const editor = row.createDiv({ cls: "known-phone-editor" });
    label.htmlFor = "known-phone-country-0";
    const initial = asStringArray(current).map(parsePhoneNumber);
    const renderRows = (parts: Array<{ countryCode: string; nationalNumber: string }>): void => {
      editor.empty();
      const rows = parts.length ? parts : [{ countryCode: "", nationalNumber: "" }];
      for (const [index, phone] of rows.entries()) {
        const phoneRow = editor.createDiv({ cls: "known-phone-row" });
        phoneRow.createSpan({ cls: "known-phone-plus", text: "+" });
        const country = phoneRow.createEl("input", {
          type: "text",
          placeholder: "Code",
          attr: {
            maxlength: "3",
            inputmode: "numeric",
            "aria-label": `Country calling code ${index + 1}`,
          },
        });
        country.id = `known-phone-country-${index}`;
        country.value = phone.countryCode;
        const number = phoneRow.createEl("input", {
          type: "tel",
          placeholder: "Phone number",
          attr: { "aria-label": `Phone number ${index + 1}` },
        });
        number.value = phone.nationalNumber;
        const remove = phoneRow.createEl("button", {
          cls: "clickable-icon",
          attr: { type: "button", "aria-label": `Remove phone number ${index + 1}` },
        });
        setIcon(remove, "x");
        remove.addEventListener("click", () => {
          const next = this.readPhoneRows(editor).filter((_, rowIndex) => rowIndex !== index);
          renderRows(next);
          void this.commitPhoneField(field, editor);
        });
      }
      const add = editor.createEl("button", { cls: "known-add-phone", text: "Add number", attr: { type: "button" } });
      add.addEventListener("click", () => renderRows([...this.readPhoneRows(editor), { countryCode: "", nationalNumber: "" }]));
    };
    renderRows(initial);
    row.createEl("small", { text: "Leave the country code blank to save the number with a leading 0." });

    editor.addEventListener("input", () => this.updatePhoneDraft(field, editor));
    editor.addEventListener("focusout", () => {
      window.setTimeout(() => {
        if (editor.contains(editor.ownerDocument.activeElement)) return;
        void this.commitPhoneField(field, editor);
      }, 0);
    });
  }

  private readPhoneRows(editor: HTMLElement): Array<{ countryCode: string; nationalNumber: string }> {
    return Array.from(editor.querySelectorAll(".known-phone-row")).map((phoneRow) => {
      const inputs = phoneRow.querySelectorAll("input");
      return { countryCode: inputs[0]?.value ?? "", nationalNumber: inputs[1]?.value ?? "" };
    });
  }

  private updatePhoneDraft(field: FieldDefinition, editor: HTMLElement): string[] | null {
    const values: string[] = [];
    let invalid = false;
    for (const parts of this.readPhoneRows(editor)) {
      const value = buildPhoneNumber(parts);
      if (value === null) invalid = true;
      else if (value) values.push(value);
    }
    editor.toggleClass("is-invalid", invalid);
    if (invalid) this.invalidFields.add(field.key);
    else {
      this.invalidFields.delete(field.key);
      this.draft.properties[field.key] = values;
    }
    return invalid ? null : values;
  }

  private async commitPhoneField(field: FieldDefinition, editor: HTMLElement): Promise<void> {
    const values = this.updatePhoneDraft(field, editor);
    if (values === null) {
      new Notice("Each phone row needs a number and a country code of no more than three digits.");
      return;
    }
    await this.commitField(field, values);
  }

  private async commitField(field: FieldDefinition, raw: unknown, input?: HTMLInputElement | HTMLTextAreaElement): Promise<void> {
    const previous = this.draft.properties[field.key];
    try {
      const value = this.normalizeFieldValue(field, raw);
      this.draft.properties[field.key] = value;
      input?.removeClass("is-invalid");
      if (!this.file) return;

      this.setStatus("Saving…", "saving");
      const oldName = this.person?.name;
      await this.repository.updateProperty(this.file, field.key, value);
      this.person = this.repository.get(this.file.path) ?? this.person;
      const newName = this.person?.name;
      if (IDENTITY_FIELDS.has(field.key) && newName && newName !== oldName) {
        await this.applyRenamePolicy(newName);
        this.person = this.repository.get(this.file.path) ?? this.person;
      }
      this.setStatus("Saved", "saved");
      await this.onSaved?.(this.file);
    } catch (error) {
      if (previous === undefined) delete this.draft.properties[field.key];
      else this.draft.properties[field.key] = previous;
      if (input) input.value = formatValue(previous);
      input?.addClass("is-invalid");
      this.setStatus("Could not save", "error");
      new Notice(errorMessage(error));
    }
  }

  private normalizeFieldValue(field: FieldDefinition, raw: unknown): unknown {
    if (field.kind === "boolean") return raw === true;
    if (field.multiple) {
      const values = asStringArray(raw);
      if (field.key === "relation" && this.settingsProvider().syncTaxonomyTags) {
        return uniqueValues(values.map(normalizeTaxonomyValue).filter(Boolean));
      }
      if (field.key === "tags") return uniqueValues(values.map(normalizeTagValue).filter(Boolean));
      return uniqueValues(values);
    }
    const text = typeof raw === "string" ? raw.trim() : typeof raw === "number" ? raw.toString() : "";
    if (!text) return "";
    if (field.kind === "number") {
      const number = Number(text);
      if (!Number.isFinite(number)) throw new Error(`${field.label} must be a number.`);
      return number;
    }
    if (field.key === "birthday") {
      const birthday = normalizeBirthday(text);
      if (birthday === null) throw new Error("Use YYYY-MM-DD or --MM-DD for a birthday.");
      return birthday;
    }
    if (field.kind === "date") {
      const date = normalizeISODate(text);
      if (date === null) throw new Error(`${field.label} must use YYYY-MM-DD.`);
      return date;
    }
    if (field.key === "photo") return this.normalizePhoto(text);
    if (field.key === "location" && this.settingsProvider().syncTaxonomyTags) return normalizeTaxonomyValue(text);
    return text;
  }

  private normalizePhoto(value: string): string {
    if (/^https:\/\//i.test(value) || /^!?\[\[.+\]\]$/.test(value)) return value.replace(/^!/, "");
    const file = this.app.vault.getFileByPath(value);
    if (file && isImage(file)) return `[[${file.path}]]`;
    throw new Error("Photo must be an HTTPS URL, vault image path, or wiki-link.");
  }

  private async applyRenamePolicy(name: string): Promise<void> {
    if (!this.file) return;
    const behavior = this.settingsProvider().renameBehavior;
    if (behavior === "manual") return;
    if (behavior === "prompt") {
      const confirmed = await confirmAction(
        this.app,
        "Rename person note?",
        `Rename “${this.file.basename}” to match “${name}”?`,
        "Rename",
      );
      if (!confirmed) return;
    }
    this.file = await this.repository.rename(this.file, name);
  }

  private showAddFieldMenu(event: MouseEvent): void {
    const available = this.settingsProvider().fields.filter((field) => field.enabled && !this.visibleKeys.has(field.key));
    const menu = new Menu();
    if (!available.length) {
      menu.addItem((item) => item.setTitle("No more configured fields").setDisabled(true));
    } else {
      for (const field of available) {
        menu.addItem((item) =>
          item.setTitle(field.label).onClick(() => {
            this.visibleKeys.add(field.key);
            this.render();
            this.contentEl.querySelector<HTMLElement>(`#known-field-${CSS.escape(field.key)}`)?.focus();
          }),
        );
      }
    }
    menu.showAtMouseEvent(event);
  }

  private renderUnknownProperties(container: HTMLElement): void {
    const known = new Set(["type", "position", ...this.settingsProvider().fields.map((field) => field.key)]);
    const unknown = Object.entries(this.draft.properties).filter(([key]) => !known.has(key));
    if (!unknown.length) return;

    const section = container.createDiv({ cls: "known-other-properties" });
    section.createEl("h3", { text: "Other properties" });
    for (const [key, value] of unknown) {
      const row = section.createDiv({ cls: "known-form-field known-other-property" });
      row.createEl("label", { text: key });
      if (isEditableUnknown(value)) {
        const input = row.createEl("textarea");
        input.rows = 2;
        input.value = Array.isArray(value) ? value.join("\n") : formatValue(value);
        input.addEventListener("blur", () => {
          const next = Array.isArray(value) ? asStringArray(input.value) : coerceUnknown(input.value, value);
          void this.commitUnknown(key, next, input);
        });
        const promote = row.createEl("button", { text: "Add to fields", attr: { type: "button" } });
        promote.addEventListener("click", () => void this.promoteUnknown(key, value));
      } else {
        row.createEl("pre", { text: formatValue(value) });
        row.createEl("small", { text: "Nested properties are preserved but edited in Markdown." });
      }
    }
  }

  private async commitUnknown(key: string, value: unknown, input: HTMLTextAreaElement): Promise<void> {
    this.draft.properties[key] = value;
    if (!this.file) return;
    try {
      this.setStatus("Saving…", "saving");
      await this.repository.updateProperty(this.file, key, value);
      input.removeClass("is-invalid");
      this.setStatus("Saved", "saved");
    } catch (error) {
      input.addClass("is-invalid");
      this.setStatus("Could not save", "error");
      new Notice(errorMessage(error));
    }
  }

  private async promoteUnknown(key: string, value: unknown): Promise<void> {
    const settings = this.settingsProvider();
    if (settings.fields.some((field) => field.key === key)) return;
    settings.fields.push({
      key,
      label: humanize(key),
      kind: typeof value === "boolean" ? "boolean" : typeof value === "number" ? "number" : "text",
      multiple: Array.isArray(value),
      enabled: true,
      defaultVisible: false,
      builtIn: false,
    });
    await this.saveSettingsCallback();
    this.visibleKeys.add(key);
    this.render();
    new Notice(`${humanize(key)} added to Known fields.`);
  }

  private renderNotesEditor(container: HTMLElement): void {
    const section = container.createDiv({ cls: "known-notes-editor" });
    section.createEl("h3", { text: "Notes" });
    const textarea = section.createEl("textarea");
    textarea.rows = 8;
    const structured = this.settingsProvider().notesMode === "structured";
    textarea.placeholder = structured ? "One bullet per line" : "Markdown below the frontmatter";
    textarea.value = structured ? this.draft.notes.join("\n") : this.draft.body;

    if (!this.file) {
      textarea.addEventListener("input", () => {
        if (structured) this.draft.notes = textarea.value.split("\n").map((line) => line.replace(/^\s*[-*+]\s*/, "").trim()).filter(Boolean);
        else this.draft.body = textarea.value;
      });
      return;
    }

    textarea.addEventListener("blur", () => void this.saveNotes(textarea, structured));
  }

  private async saveNotes(textarea: HTMLTextAreaElement, structured: boolean): Promise<void> {
    if (!this.file) return;
    try {
      this.setStatus("Saving…", "saving");
      if (structured) {
        const notes = textarea.value
          .split("\n")
          .map((line) => line.replace(/^\s*[-*+]\s*/, "").trim())
          .filter(Boolean);
        await this.repository.updateNotes(this.file, notes);
        this.draft.notes = notes;
      } else {
        const result = await this.repository.updateBody(this.file, textarea.value, this.initialBody);
        if (result === "conflict") {
          const choice = await chooseBodyConflict(this.app);
          if (choice === "reload") {
            this.initialBody = await this.repository.getBody(this.file);
            textarea.value = this.initialBody;
            this.setStatus("Reloaded external changes", "saved");
            return;
          }
          if (choice === "overwrite") await this.repository.updateBody(this.file, textarea.value);
          else {
            this.setStatus("Not saved", "error");
            return;
          }
        }
        this.initialBody = await this.repository.getBody(this.file);
        this.draft.body = textarea.value;
      }
      textarea.removeClass("is-invalid");
      this.setStatus("Saved", "saved");
      await this.onSaved?.(this.file);
    } catch (error) {
      textarea.addClass("is-invalid");
      this.setStatus("Could not save", "error");
      new Notice(errorMessage(error));
    }
  }

  private async createPerson(button: HTMLButtonElement): Promise<void> {
    try {
      if (!resolvePersonName(this.draft.properties)) throw new Error("Add a name, full name, or nickname.");
      if (this.invalidFields.size) throw new Error("Fix the highlighted birthday or phone fields before creating this person.");
      button.disabled = true;
      this.setStatus("Creating…", "saving");
      const file = await this.repository.create(this.draft);
      this.file = file;
      this.setStatus("Created", "saved");
      await this.onCreated?.(file);
      this.close();
    } catch (error) {
      button.disabled = false;
      this.setStatus("Could not create", "error");
      new Notice(errorMessage(error));
    }
  }

  private setStatus(text: string, state: "saving" | "saved" | "error"): void {
    if (!this.statusEl) return;
    this.statusEl.setText(text);
    this.statusEl.dataset.state = state;
  }
}

export class RenamePersonModal extends Modal {
  constructor(
    app: App,
    private readonly currentName: string,
    private readonly onSubmit: (name: string) => Promise<void>,
  ) {
    super(app);
  }

  onOpen(): void {
    this.setTitle("Rename person note");
    const input = this.contentEl.createEl("input", { type: "text", value: this.currentName });
    input.addClass("known-prompt-input");
    const footer = this.contentEl.createDiv({ cls: "known-modal-footer" });
    footer.createEl("button", { text: "Cancel" }).addEventListener("click", () => this.close());
    const rename = footer.createEl("button", { cls: "mod-cta", text: "Rename" });
    rename.addEventListener("click", async () => {
      const value = input.value.trim();
      if (!value) return;
      try {
        await this.onSubmit(value);
        this.close();
      } catch (error) {
        new Notice(errorMessage(error));
      }
    });
    window.setTimeout(() => input.select(), 0);
  }
}

export function confirmAction(
  app: App,
  title: string,
  message: string,
  confirmText: string,
  warning = false,
): Promise<boolean> {
  return new Promise((resolve) => {
    const modal = new ChoiceModal(app, title, message, [
      { label: "Cancel", value: false },
      { label: confirmText, value: true, warning },
    ], resolve);
    modal.open();
  });
}

function chooseBodyConflict(app: App): Promise<"reload" | "overwrite" | "cancel"> {
  return new Promise((resolve) => {
    const modal = new ChoiceModal(
      app,
      "This note changed outside Known",
      "Reload the newer Markdown, or overwrite it with the text currently in this editor.",
      [
        { label: "Cancel", value: "cancel" as const },
        { label: "Reload", value: "reload" as const },
        { label: "Overwrite", value: "overwrite" as const, warning: true },
      ],
      resolve,
    );
    modal.open();
  });
}

class ChoiceModal<T> extends Modal {
  private resolved = false;

  constructor(
    app: App,
    private readonly heading: string,
    private readonly message: string,
    private readonly choices: Array<{ label: string; value: T; warning?: boolean }>,
    private readonly resolve: (value: T) => void,
  ) {
    super(app);
  }

  onOpen(): void {
    this.setTitle(this.heading);
    this.contentEl.createEl("p", { text: this.message });
    const footer = this.contentEl.createDiv({ cls: "known-modal-footer" });
    for (const choice of this.choices) {
      const button = footer.createEl("button", { text: choice.label });
      if (choice.warning) button.addClass("mod-warning");
      button.addEventListener("click", () => {
        this.resolved = true;
        this.resolve(choice.value);
        this.close();
      });
    }
  }

  onClose(): void {
    if (!this.resolved) this.resolve(this.choices[0].value);
    this.contentEl.empty();
  }
}

class ImageSuggest extends AbstractInputSuggest<TFile> {
  protected getSuggestions(query: string): TFile[] {
    const needle = query.replace(/^!?\[\[/, "").toLocaleLowerCase();
    return this.app.vault
      .getFiles()
      .filter(isImage)
      .filter((file) => file.path.toLocaleLowerCase().includes(needle))
      .slice(0, 50);
  }

  renderSuggestion(file: TFile, el: HTMLElement): void {
    el.createDiv({ text: file.name });
    el.createEl("small", { text: file.parent?.path ?? "" });
  }

  selectSuggestion(file: TFile): void {
    this.setValue(`[[${file.path}]]`);
    this.close();
  }
}

function placeholderFor(field: FieldDefinition): string {
  if (field.key === "birthday") return "YYYY-MM-DD or --MM-DD";
  if (field.kind === "date") return "YYYY-MM-DD";
  if (field.key === "photo") return "[[Photos/Name.jpg]] or https://…";
  if (field.multiple) return "One value per line";
  return "";
}

function createMultiSelect(container: HTMLElement, field: FieldDefinition): HTMLSelectElement {
  const select = container.createEl("select", { cls: "known-token-input" });
  select.createEl("option", { value: "", text: "Choose a value" });
  for (const option of field.options ?? []) select.createEl("option", { value: option, text: option });
  return select;
}

function displayMultiValue(field: FieldDefinition, value: string): string {
  if (field.key === "tags") return formatTagLabel(value);
  if (field.key === "relation") return formatTagLabel(stripTagPrefix(value));
  return value;
}

function addValueLabel(field: FieldDefinition): string {
  const labels: Record<string, string> = {
    aliases: "Add alias",
    relation: "Add relation",
    tags: "Add tag",
    email: "Add email",
    social: "Add profile",
  };
  return labels[field.key] ?? `Add ${field.label.toLocaleLowerCase().replace(/s$/, "")}`;
}

function multiValuePlaceholder(field: FieldDefinition): string {
  if (field.key === "tags") return "Human person";
  if (field.key === "relation") return "Friend";
  if (field.key === "aliases") return "Alias";
  return field.label;
}

function uniqueValues(values: string[]): string[] {
  const seen = new Set<string>();
  return values.filter((value) => {
    const key = value.toLocaleLowerCase();
    if (!value || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function isImage(file: TFile): boolean {
  return ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "avif"].includes(file.extension.toLocaleLowerCase());
}

function coerceUnknown(input: string, previous: unknown): unknown {
  const trimmed = input.trim();
  if (!trimmed) return "";
  if (typeof previous === "boolean") return trimmed.toLocaleLowerCase() === "true";
  if (typeof previous === "number") {
    const number = Number(trimmed);
    return Number.isFinite(number) ? number : previous;
  }
  return trimmed;
}

function humanize(key: string): string {
  return key.replace(/[-_]+/g, " ").replace(/^./, (character) => character.toLocaleUpperCase());
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
