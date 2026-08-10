# Changelog

All notable changes to Known are documented here. Versions follow semantic versioning.

## 1.2.1 — 2026-08-10

### Documentation

- Renamed `UPDATES.md` to `DEVELOPMENT.md` to make the document’s purpose clearer.
- Expanded the future-development roadmap with proposals for international phone presentation, removable optional fields, structured addresses, regional defaults, automatic tags, stronger validation, custom notes sections, people groups, and reorganized settings.

### Runtime

- Added searchable declarative settings for Obsidian 1.13 and later while retaining the existing settings screen for older supported versions.
- Made rename and favorite click handlers explicitly void-safe and added user-facing failure handling.
- Retired the partially supported hexagon photo shape; existing hexagon selections migrate to rounded rectangles.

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
