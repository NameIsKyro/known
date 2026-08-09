# Contributing to Known

Thanks for helping improve Known.

## Development setup

1. Install Node.js 20 or newer.
2. Run `npm ci`.
3. Run `npm run dev` while developing.
4. Copy or symlink the repository into `<vault>/.obsidian/plugins/known` for manual testing.
5. Run `npm run check` before opening a pull request.

## Design constraints

- Markdown files are the source of truth; features must remain useful when Known is disabled.
- Never discard unknown YAML properties or unrelated Markdown sections.
- Use public Obsidian APIs and keep desktop/mobile compatibility.
- Do not add telemetry or network services.
- Keep release runtime dependencies at zero unless there is a compelling, reviewed reason.
- New behavior needs focused tests and user documentation.

## Pull requests

Keep changes focused. Explain the user problem, data-format impact, compatibility considerations, and manual verification performed. Do not include real personal data in fixtures, logs, or screenshots.

Maintainers may request changes before merging. By contributing, you agree that your contribution is licensed under the repository's MIT license.
