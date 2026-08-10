# Known development roadmap

This document describes features being considered or planned for future versions of Known. These items are proposals, not functionality included in the current release, and their design, priority, and release order may change during development.

## Calendar, events, and reminders

- Add a calendar view for upcoming birthdays.
- Support optional namedays and other person-specific events.
- Provide birthday and event notifications with user-configurable timing.

## Flexible profiles and templates

- Add more custom input slots for information that is not covered by the built-in fields.
- Support custom templates for different types of people.
- Allow each template to define its own default fields and profile layout.
- Support optional custom notes sections, such as `Personality`, `Information`, or `History`, while retaining `Notes` as the only default section.
- Add a dedicated classification field, provisionally named **Groups**, for broad groupings such as friends, mentors, actors, or other user-defined collections.

## International phone presentation

- Associate recognized country calling codes with country metadata and optionally display an indicator before the calling code, such as `🇬🇧 +44`.
- Provide configurable country-indicator formats:
  - ISO country code, such as `GB`.
  - Compact country flag, such as `🇬🇧`.
  - Both flag and country code, with a configurable order such as `GB 🇬🇧` or `🇬🇧 GB`.
- Reject alphabetic characters and other invalid phone-number input while continuing to allow appropriate dialing characters and formatting.
- Extend phone entries with a type such as personal, work, home, or other.
- Keep the existing **Add phone number** workflow, then allow the user to choose the number type, enter or inherit a country code, and enter the local number.
- Optionally derive the default calling code and country indicator from the user’s configured region. This behavior should be disabled by default.
- When no international calling code is supplied, continue using the region-appropriate domestic prefix, such as `0` where applicable.

## Faster person creation and field management

- Add a removable-field control to nonessential fields in the person form. The control should appear as a subtle `×` beside the field label on hover or keyboard focus, fade when inactive, and remain stable and clickable while the pointer moves toward it.
- Return removed fields to the **Add field** menu immediately so they can be restored without reopening the form.
- Keep the primary profile fields readily available: name, full name, nickname, relation, birthday, photo, and tags. Only the display name remains required; the other primary fields may be left empty.
- Do not show the quick-removal control for those primary fields, even when an optional primary field is empty.
- Move the **Add field** action to the top-right of the form for quicker access.
- Make tags visible in the default new-person form, including both automatically generated and manually entered tags.

## Structured addresses and regional formats

- Add an optional structured location editor launched through an **Add address** or **Add location** action.
- Let each address be labelled, for example home, work, or another user-defined type.
- Provide structured address fields such as house or building number, street, city, region, and postal code.
- Allow a default country or region to be selected in settings, with an optional per-person override, and use it to determine appropriate terminology and formatting, such as **postcode** in the United Kingdom and **ZIP code** in the United States.
- Optionally derive location tags from structured address data, such as `#bristol` from the city field.
- Reuse the configured regional preference for phone-number defaults when that separate option is enabled.

## Automatic tags

- Keep all generated tags and taxonomy values lowercase while preserving intentional capitalization in aliases and display names.
- Allow every automatic-tagging rule to be enabled or disabled independently in settings.
- Continue supporting manual custom tags alongside generated tags.
- Consider the following optional tag rules:
  - Age and birth month, such as `#age-25` and `#born-in-sept`.
  - City or area, such as `#london` or `#bristol`.
  - Country inferred from a phone number or regional setting, such as `#uk`.
  - How people met, such as `#met-at-work`.
  - Repeated values in suitable fields, such as a shared company tag when enough people work for the same organization.
- Make repeated-value thresholds configurable. The default could require at least three matching people, while advanced settings would allow the user to choose a comparison rule and threshold, such as at least three, more than one, or exactly one.
- Recalculate generated tags safely when source information changes, without removing unrelated manual tags.

## Information validation

- Require birth years to contain exactly four digits and represent a plausible year.
- Reject birth years that would make the person more than 120 years old or place their birth date in the future.
- Ask for confirmation when an entered birth date indicates an age greater than 100 years.
- Validate complete dates, including month lengths and leap years.
- Prevent letters from being saved in phone numbers and provide clear inline feedback for invalid values.

## Settings organization

- Introduce a top-level settings navigation menu to separate major configuration areas.
- Proposed sections include **General**, **Tags**, **People**, **Person defaults**, and **Advanced**.
- Keep commonly used controls easy to find while placing thresholds, regional inference, and automatic-tag details in the appropriate specialized sections.

Suggestions and contributions are welcome through the GitHub repository maintained by [@NameIsKyro](https://github.com/NameIsKyro).
