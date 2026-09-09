# Changelog

All notable changes to Known are documented here. Versions follow semantic versioning.

## 1.4.0 — 2026-09-09

### Added

- Autocomplete for the People folder setting, with case-insensitive matching across existing vault folders.
- Keyboard and pointer selection for folder suggestions while preserving support for typed new folder paths.
- Unit coverage for identity resolution, identity-field settings safeguards, and folder suggestion matching.

### Changed

- A person may now be identified by any one of `name`, `full-name`, or `nickname`.
- Display names and generated filenames resolve in `name` → `full-name` → `nickname` priority without copying fallback values into `name`.
- Existing person notes using any supported identity are indexed and displayed in Known.
- Live editing prevents removal of the final populated identity while allowing any individual identity property to be cleared when another remains.
- Name, full name, and nickname can each be enabled, hidden, or shown by default; Known only enforces that at least one identity field remains enabled and visible.
- Every non-identity field is now fully optional in the field and Default person settings.
- Changing the People folder now saves and reindexes on suggestion selection or field blur instead of on every keystroke.

### Compatibility

- Existing notes that use `name` continue to work unchanged.

## 1.3.0 — 2026-08-13

### Added

- Inline chip editors for aliases, relations, tags, email addresses, social profiles, and repeatable custom fields.
- Add and remove controls for repeatable values, with Enter, Escape, blur, and keyboard-focus support.
- Profile tag pills styled consistently with relationship chips.
- Tabbed settings navigation with General, Default person, Fields, and Tags pages.
- A dedicated Default person page for choosing which optional fields initially appear in person forms.
- Automatic settings migration for the new default-field configuration.

### Changed

- Human-readable tags such as `Human Person` are saved as the valid lowercase Markdown tag `human-person` and displayed as `human person` inside Known.
- Normalized tags remain searchable using either their stored hyphenated form or readable spaced form.
- Relations are displayed with readable spacing while retaining their Markdown-compatible representation.
- Tags are now a core default field for new people.
- Phone and last contact remain available but are hidden from new-person forms by default.
- The Add field action now appears at the top-right of the person form.

### Compatibility

- Existing Markdown profiles remain compatible and are not rewritten merely by installing this update.

## 1.2.1 — 2026-08-10

### Documentation

- Renamed `UPDATES.md` to `DEVELOPMENT.md` to make the document’s purpose clearer.
- Expanded the future-development roadmap with proposals for international phone presentation, removable optional fields, structured addresses, regional defaults, automatic tags, stronger validation, custom notes sections, people groups, and reorganized settings.

### Runtime

- No plugin behavior changed in this release.

## 1.2.0 — 2026-08-09

### Added

- Structured phone editor with an optional international calling-code box and local-number box.
- Three-part birthday editor for day, month, and optional year.
- Human-friendly birthday display with ordinal dates and the age a person is turning.
- Configurable N/A display for missing birthdays.
- Clickable relationship chips that open the directory already filtered to that relationship.
- Tag-backed relationships and locations for Obsidian tag search and graph grouping.
- Alias chips in person profiles.
- Contextual ribbon opening that replaces the active person Markdown tab instead of opening another tab.
- Initial developer roadmap, now maintained in `DEVELOPMENT.md`.

### Changed

- Public author branding now uses the GitHub identity [@NameIsKyro](https://github.com/NameIsKyro).
- Relation filtering and tag normalization are case-insensitive.

## 1.0.1 — 2026-08-09

### Added

- Searchable and sortable people directory with responsive cards.
- Relation, company, and tag filters.
- Favorites, recent-contact tracking, favorite/recent-contact sorting, and quick favorite toggles.
- Person profiles with configurable photos, derived ages, quick email/call/website actions, and rendered Markdown notes.
- Create and edit forms with save-on-blur status, optional fields, custom fields, and external body-change conflict handling.
- Structured bullet notes and full Markdown body modes.
- Configurable people folder, avatar shape, field ordering, default fields, directory sort, and filename rename policy.
- Commands to open Known, create a person, open the active person, adopt an existing note, and toggle favorites.
- GitHub CI, release automation, dependency updates, release validation, issue forms, and contribution/security documentation.

### Safety

- Unknown frontmatter properties and unrelated Markdown sections are preserved.
- Deletion uses Obsidian's configured trash.
- No telemetry, accounts, external database, or bundled runtime dependencies.
