# Security policy

## Supported versions

Security fixes are provided for the latest released version of Known.

## Reporting a vulnerability

Do not open a public issue for a vulnerability or include real contact data in a report. Use GitHub's **Report a vulnerability** private security-advisory form for this repository. Include the affected version, impact, reproduction steps, and a minimal sanitized example.

You should receive an acknowledgement within seven days. Please allow time for a fix and coordinated release before public disclosure.

## Data and network behavior

Known reads and writes Markdown files only inside the active Obsidian vault. It does not use telemetry, accounts, or a remote database. HTTPS profile photos are fetched by Obsidian from the URL stored by the user when that profile is displayed.
